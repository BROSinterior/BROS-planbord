-- =====================================================================
--  BROS Planbord — databasescript 075: deelbetalingen van klantfacturen (v1.86)
--  - vordering_betalingen: per factuur (vordering) één of meer betalingen met datum en bedrag (incl. btw), bron
--    'manueel' (BROS) of 'yuki' (het Drive-script ziet het openstaande bedrag in Yuki dalen).
--  - Heeft een factuur betalingen, dan bepalen die alles: openstaand = factuurbedrag incl. btw − som van de betalingen;
--    volledig betaald → status 'betaald' met als datum de laatste betaling; anders 'verzonden' (deels betaald).
--    Zonder betalingen blijft alles zoals vroeger (status zelf kiezen, of 'betaald' via Yuki).
--  - Een factuur met deelbetalingen zelf op 'betaald' zetten: de rest wordt automatisch als betaling geregistreerd
--    (zo klopt de som altijd). Terug naar 'verzonden': die automatische restbetaling verdwijnt weer.
--  - Klantenportaal: het openstaande bedrag (klant_vorderingen.open_bedrag) en de betalingen (klant_vordering_betalingen).
--  Vereist schema 74. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 74 then
    raise exception 'Voer eerst de scripts tot en met 074 uit.';
  end if;
end $$;

-- ---------- 1. de betalingen ----------
create table if not exists public.vordering_betalingen (
  id            uuid primary key default gen_random_uuid(),
  vordering_id  uuid not null references public.vorderingen(id) on delete cascade,
  project_id    uuid not null references public.projecten(id) on delete cascade,
  datum         date not null default ((now() at time zone 'Europe/Brussels')::date),
  bedrag        numeric(12,2) not null check (bedrag > 0),   -- incl. btw, zoals op de bank
  bron          text not null default 'manueel' check (bron in ('manueel', 'yuki')),
  automatisch   boolean not null default false,              -- de rest, geregistreerd toen de factuur op 'betaald' gezet werd
  opmerking     text not null default '',
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists vordering_betalingen_vordering_idx on public.vordering_betalingen(vordering_id, datum);
alter table public.vordering_betalingen enable row level security;
drop policy if exists vb_lees on public.vordering_betalingen;
drop policy if exists vb_nieuw on public.vordering_betalingen;
drop policy if exists vb_weg on public.vordering_betalingen;
create policy vb_lees on public.vordering_betalingen for select to authenticated using (public.is_intern());
create policy vb_nieuw on public.vordering_betalingen for insert to authenticated with check (public.is_beheer());
create policy vb_weg on public.vordering_betalingen for delete to authenticated using (public.is_beheer());
revoke all on public.vordering_betalingen from anon, authenticated;
grant select, insert, delete on public.vordering_betalingen to authenticated;   -- wijzigen = verwijderen en opnieuw ingeven

-- het factuurbedrag incl. btw (bevroren bij het verzenden)
create or replace function public.vord_incl(v public.vorderingen)
returns numeric language sql immutable as $$ select round(coalesce(v.bedrag_excl, 0) + coalesce(v.btw_bedrag, 0), 2) $$;

-- openstaand bedrag, status en betaaldatum volgens de betalingen
create or replace function public.vb_herreken(p_vid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.vorderingen; n int; som numeric; laatste date; incl numeric;
begin
  select * into v from public.vorderingen where id = p_vid for update;
  if v.id is null then return; end if;
  select count(*), coalesce(sum(bedrag), 0), max(datum) into n, som, laatste from public.vordering_betalingen where vordering_id = p_vid;
  incl := public.vord_incl(v);
  if n = 0 then   -- de laatste betaling verwijderd: de factuur staat weer open zoals vroeger
    update public.vorderingen set status = case when status = 'betaald' then 'verzonden' else status end, open_bedrag = null where id = p_vid;
  elsif som >= incl - 0.01 then
    update public.vorderingen set status = 'betaald', betaald_op = laatste, open_bedrag = 0 where id = p_vid;
  else
    update public.vorderingen set status = 'verzonden', open_bedrag = round(incl - som, 2) where id = p_vid;
  end if;
end $$;

create or replace function public.vb_voor()
returns trigger language plpgsql set search_path = public as $$
declare v public.vorderingen; som numeric; incl numeric;
begin
  if tg_op = 'DELETE' then return old; end if;
  select * into v from public.vorderingen where id = new.vordering_id for update;
  if v.id is null then raise exception 'Factuur niet gevonden.'; end if;
  new.project_id := v.project_id; new.created_by := coalesce(auth.uid(), new.created_by); new.opmerking := left(btrim(coalesce(new.opmerking, '')), 500);
  if v.status = 'opgemaakt' then raise exception 'Deze factuur is nog niet verzonden: een betaling registreer je pas na het verzenden.'; end if;
  if v.bedrag_excl is null or v.btw_bedrag is null then raise exception 'Het factuurbedrag (excl. btw en btw) ontbreekt nog: vul het eerst in bij de factuur.'; end if;
  incl := public.vord_incl(v);
  if incl <= 0 then raise exception 'Een creditnota krijgt geen betalingen.'; end if;
  select coalesce(sum(bedrag), 0) into som from public.vordering_betalingen where vordering_id = v.id;
  if v.status = 'betaald' and som = 0 and not new.automatisch then
    raise exception 'Deze factuur staat al op betaald. Zet ze eerst terug op verzonden als je deelbetalingen wil registreren.';
  end if;
  if new.bedrag > incl - som + 0.01 then
    raise exception 'Dat is meer dan het openstaande bedrag (€ %).', replace(to_char(greatest(incl - som, 0), 'FM999999990.00'), '.', ',');
  end if;
  return new;
end $$;
drop trigger if exists vordering_betalingen_voor on public.vordering_betalingen;
create trigger vordering_betalingen_voor before insert or delete on public.vordering_betalingen for each row execute function public.vb_voor();

create or replace function public.vb_na()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.vb_herreken(coalesce(new.vordering_id, old.vordering_id));
  return null;
end $$;
drop trigger if exists vordering_betalingen_na on public.vordering_betalingen;
create trigger vordering_betalingen_na after insert or delete on public.vordering_betalingen for each row execute function public.vb_na();

-- ---------- 2. de factuur zelf ----------
-- (zoals script 048) betaald gezet zonder datum → vandaag; terug naar verzonden → datum weg. Nieuw: met betalingen bepalen
-- die het openstaande bedrag (een rechtstreekse wijziging, bv. door de Yuki-controle, wordt dan genegeerd).
create or replace function public.vordering_betaald_op()
returns trigger language plpgsql set search_path = public as $$
declare met boolean := tg_op = 'UPDATE' and exists (select 1 from public.vordering_betalingen b where b.vordering_id = new.id);
begin
  if new.status = 'betaald' and new.betaald_op is null and (tg_op = 'INSERT' or old.status is distinct from 'betaald') then
    new.betaald_op := (now() at time zone 'Europe/Brussels')::date;
  end if;
  if new.status <> 'betaald' and tg_op = 'UPDATE' and old.status = 'betaald' then
    new.betaald_op := null; new.yuki_niet_open_sinds := null;
    if not met then new.open_bedrag := null; end if;
  end if;
  if new.status = 'betaald' then new.open_bedrag := 0; end if;
  if met and pg_trigger_depth() = 1 and new.status = old.status and new.open_bedrag is distinct from old.open_bedrag then new.open_bedrag := old.open_bedrag; end if;
  if met and new.status = 'opgemaakt' and old.status <> 'opgemaakt' then
    raise exception 'Deze factuur heeft betalingen: ze kan niet terug naar "op te maken". Verwijder eerst de betalingen.';
  end if;
  return new;
end $$;

-- (het Drive-script werkt als service_role: binnen deze security-definer-functie is current_user de eigenaar, dus de rol van de sessie)
-- zelf op betaald gezet → de rest als betaling; terug naar verzonden → die restbetaling weg; ander bedrag → herrekenen
create or replace function public.vordering_betalingen_volg()
returns trigger language plpgsql security definer set search_path = public as $$
declare som numeric; incl numeric;
begin
  if pg_trigger_depth() > 1 or not exists (select 1 from public.vordering_betalingen b where b.vordering_id = new.id) then return null; end if;
  select coalesce(sum(bedrag), 0) into som from public.vordering_betalingen where vordering_id = new.id;
  incl := public.vord_incl(new);
  if new.status = 'betaald' and old.status <> 'betaald' then
    if som < incl - 0.01 then
      insert into public.vordering_betalingen (vordering_id, project_id, datum, bedrag, bron, automatisch, opmerking)
      values (new.id, new.project_id, coalesce(new.betaald_op, (now() at time zone 'Europe/Brussels')::date), round(incl - som, 2),
              case when current_setting('role', true) = 'service_role' or coalesce(auth.role(), '') = 'service_role' then 'yuki' else 'manueel' end, true, 'rest betaald (factuur op betaald gezet)');
    end if;
  elsif old.status = 'betaald' and new.status <> 'betaald' then
    delete from public.vordering_betalingen where vordering_id = new.id and automatisch;
    select coalesce(sum(bedrag), 0) into som from public.vordering_betalingen where vordering_id = new.id;
    if som >= incl - 0.01 and som > 0 then raise exception 'Deze factuur is volgens de geregistreerde betalingen volledig betaald. Verwijder eerst een betaling.'; end if;
    perform public.vb_herreken(new.id);
  elsif (new.bedrag_excl, new.btw_bedrag) is distinct from (old.bedrag_excl, old.btw_bedrag) then
    perform public.vb_herreken(new.id);
  end if;
  return null;
end $$;
drop trigger if exists vorderingen_betalingen_volg on public.vorderingen;
create trigger vorderingen_betalingen_volg after update of status, bedrag_excl, btw_bedrag on public.vorderingen for each row execute function public.vordering_betalingen_volg();

-- ---------- 3. klantenportaal ----------
-- (zelfde kolommen als script 062, nieuw achteraan: het openstaande bedrag)
create or replace view public.klant_vorderingen as
  select v.id, v.project_id, v.nr, v.soort, v.omschrijving, v.datum, v.factuurnummer, v.bedrag_excl, v.status, v.btw_bedrag,
         v.mededeling, v.vervaldag, v.factuur_document,
         v.betaald_op,
         case when v.status = 'verzonden' and exists (select 1 from public.vordering_betalingen b where b.vordering_id = v.id) then v.open_bedrag end as open_bedrag
  from public.vorderingen v
  where v.status <> 'opgemaakt' and v.project_id in (select public.klant_projecten());
create or replace view public.klant_vordering_betalingen as
  select b.id, b.vordering_id, b.project_id, b.datum, b.bedrag
  from public.vordering_betalingen b
  where b.project_id in (select public.klant_projecten());
revoke all on public.klant_vorderingen, public.klant_vordering_betalingen from anon;
grant select on public.klant_vorderingen, public.klant_vordering_betalingen to authenticated;

-- ---------- 4. live bijwerken en rechten ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'vordering_betalingen') then
    alter publication supabase_realtime add table public.vordering_betalingen;
  end if;
  drop trigger if exists pb_wijz on public.vordering_betalingen;
  create trigger pb_wijz after insert or update or delete on public.vordering_betalingen for each row execute function public.pb_wijziging('vordering_betalingen', 'id');
  drop trigger if exists vordering_betalingen_portaal_ping on public.vordering_betalingen;
  create trigger vordering_betalingen_portaal_ping after insert or update or delete on public.vordering_betalingen for each row execute function public.portaal_ping('project_id');
  revoke all on function public.vb_herreken(uuid), public.vb_voor(), public.vb_na(), public.vordering_betalingen_volg(), public.vordering_betaald_op() from public, anon, authenticated;
  revoke all on function public.vord_incl(public.vorderingen) from public, anon;
  grant execute on function public.vord_incl(public.vorderingen) to authenticated;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(75, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 1 | 75 terug (tabel betalingen, klantview met het openstaande bedrag, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'vordering_betalingen' and table_type = 'BASE TABLE')::int as tabel,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'klant_vorderingen' and column_name = 'open_bedrag')::int as view,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
