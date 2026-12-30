-- =====================================================================
--  BROS Planbord — databasescript 084: facturatie per vennootschap (v1.96, pakket B stap 1)
--  - project_lot_vennootschap: per project per lot wie factureert (BROS of BIGr). Geen rij = BROS.
--  - vorderingen.vennootschap: een vordering hoort bij één vennootschap en bevat enkel loten van die vennootschap
--    (bewaakt door triggers). Een lot dat al in een vordering staat, kan niet meer van vennootschap wisselen.
--  - yuki_facturen.vennootschap: factuurnummers zijn uniek per vennootschap (BROS 2027-001 en BIGr 2027-001 kunnen naast
--    elkaar bestaan). Koppelen (yuki_koppel) enkel binnen dezelfde vennootschap.
--  Vereist schema 83. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 83 then
    raise exception 'Voer eerst de scripts tot en met 083 uit.';
  end if;
end $$;

-- ---------- 1. wie factureert welk lot ----------
create table if not exists public.project_lot_vennootschap (
  project_id    uuid not null references public.projecten(id) on delete cascade,
  lot           int not null references public.loten(nr) on update cascade,
  vennootschap  text not null references public.vennootschappen(code) on update cascade,
  updated_at    timestamptz not null default now(),
  primary key (project_id, lot)
);
alter table public.project_lot_vennootschap enable row level security;
drop policy if exists plv_intern on public.project_lot_vennootschap;
create policy plv_intern on public.project_lot_vennootschap for all to authenticated using ((select public.is_intern())) with check ((select public.is_intern()));
revoke all on public.project_lot_vennootschap from anon;
grant select, insert, update, delete on public.project_lot_vennootschap to authenticated;

create or replace function public.lot_vennootschap(p_project uuid, p_lot int)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select vennootschap from public.project_lot_vennootschap where project_id = p_project and lot = p_lot), 'bros')
$$;
revoke all on function public.lot_vennootschap(uuid, int) from public, anon;
grant execute on function public.lot_vennootschap(uuid, int) to authenticated;

-- ---------- 2. vorderingen per vennootschap ----------
alter table public.vorderingen add column if not exists vennootschap text not null default 'bros';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'vorderingen_vennootschap_fk') then
    alter table public.vorderingen add constraint vorderingen_vennootschap_fk foreign key (vennootschap) references public.vennootschappen(code) on update cascade;
  end if;
end $$;

-- een regel (lot of post) hoort bij een lot van dezelfde vennootschap als de vordering
create or replace function public.vordering_regel_vennootschap()
returns trigger language plpgsql security definer set search_path = public as $$
declare v public.vorderingen; v_lot text;
begin
  select * into v from public.vorderingen where id = new.vordering_id;
  if v.id is null then return new; end if;
  v_lot := public.lot_vennootschap(v.project_id, new.lot);
  if v_lot <> v.vennootschap then
    raise exception 'Lot % wordt gefactureerd door % — deze vordering is van %.', new.lot,
      (select naam from public.vennootschappen where code = v_lot), (select naam from public.vennootschappen where code = v.vennootschap);
  end if;
  return new;
end $$;
drop trigger if exists vordering_regel_vennootschap on public.vordering_regels;
create trigger vordering_regel_vennootschap before insert or update of lot, vordering_id on public.vordering_regels for each row execute function public.vordering_regel_vennootschap();

-- de vennootschap van een vordering wijzigen kan enkel zolang ze opgemaakt is en niet naar Yuki ging, en enkel als de loten passen
create or replace function public.vordering_vennootschap_wissel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.vennootschap is distinct from old.vennootschap then
    if old.status <> 'opgemaakt' or old.yuki_verstuurd_op is not null or coalesce(btrim(old.factuurnummer), '') <> '' then
      raise exception 'De vennootschap van een verzonden factuur verandert niet meer.';
    end if;
    if exists (select 1 from public.vordering_regels r where r.vordering_id = new.id and public.lot_vennootschap(new.project_id, r.lot) <> new.vennootschap) then
      raise exception 'Deze vordering bevat loten van een andere vennootschap.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists vordering_vennootschap_wissel on public.vorderingen;
create trigger vordering_vennootschap_wissel before update of vennootschap on public.vorderingen for each row execute function public.vordering_vennootschap_wissel();

-- een lot van vennootschap wisselen kan niet meer zodra het in een vordering van een andere vennootschap staat
create or replace function public.lot_vennootschap_wissel()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_pid uuid := coalesce(new.project_id, old.project_id); v_lot int := coalesce(new.lot, old.lot); v_nieuw text := case when tg_op = 'DELETE' then 'bros' else new.vennootschap end;
begin
  if tg_op = 'UPDATE' and (new.project_id, new.lot) is distinct from (old.project_id, old.lot) then raise exception 'Wijzig enkel de vennootschap.'; end if;
  if exists (select 1 from public.vordering_regels r join public.vorderingen v on v.id = r.vordering_id
              where v.project_id = v_pid and r.lot = v_lot and v.vennootschap <> v_nieuw) then
    raise exception 'Lot % staat al in een factuur van een andere vennootschap: het kan niet meer wisselen.', v_lot;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lot_vennootschap_wissel on public.project_lot_vennootschap;
create trigger lot_vennootschap_wissel before insert or update or delete on public.project_lot_vennootschap for each row execute function public.lot_vennootschap_wissel();

-- ---------- 3. Yuki-facturen per vennootschap ----------
alter table public.yuki_facturen add column if not exists vennootschap text not null default 'bros';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'yuki_facturen_vennootschap_fk') then
    alter table public.yuki_facturen add constraint yuki_facturen_vennootschap_fk foreign key (vennootschap) references public.vennootschappen(code) on update cascade;
  end if;
  if exists (select 1 from pg_constraint where conname = 'yuki_facturen_factuurnummer_key') then
    alter table public.yuki_facturen drop constraint yuki_facturen_factuurnummer_key;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'yuki_facturen_vn_nummer_key') then
    alter table public.yuki_facturen add constraint yuki_facturen_vn_nummer_key unique (vennootschap, factuurnummer);
  end if;
end $$;

-- yuki_koppel (script 062) + 084: enkel binnen dezelfde vennootschap, factuurnummer uniek per vennootschap
create or replace function public.yuki_koppel(p_yuki uuid, p_vordering uuid, p_bedrag_excl numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare y public.yuki_facturen; v public.vorderingen; v_excl numeric; v_patch_herinneren boolean;
begin
  if not public.is_beheer() then raise exception 'Enkel een beheerder kan facturen koppelen.'; end if;
  select * into y from public.yuki_facturen where id = p_yuki for update;
  if y.id is null then raise exception 'Yuki-factuur niet gevonden.'; end if;
  if y.resultaat = 'gekoppeld' and y.vordering_id is not null then raise exception 'Factuur % is al gekoppeld.', y.factuurnummer; end if;
  select * into v from public.vorderingen where id = p_vordering for update;
  if v.id is null then raise exception 'Vordering niet gevonden.'; end if;
  if v.vennootschap <> y.vennootschap then
    raise exception 'Factuur % is van %, de vordering van %.', y.factuurnummer,
      (select naam from public.vennootschappen where code = y.vennootschap), (select naam from public.vennootschappen where code = v.vennootschap);
  end if;
  if coalesce(btrim(v.factuurnummer), '') <> '' and btrim(v.factuurnummer) <> y.factuurnummer then
    raise exception 'Deze vordering heeft al factuurnummer %.', v.factuurnummer;
  end if;
  if exists (select 1 from public.vorderingen x where btrim(x.factuurnummer) = y.factuurnummer and x.vennootschap = y.vennootschap and x.id <> v.id) then
    raise exception 'Factuurnummer % staat al bij een andere vordering.', y.factuurnummer;
  end if;
  if y.totaal_incl is null or y.totaal_incl = 0 then
    raise exception 'Van factuur % is geen totaalbedrag gekend. Kijk ze na in Yuki en vul het factuurnummer en bedrag zelf in bij de facturatie van het project.', y.factuurnummer;
  end if;
  v_excl := coalesce(y.excl, p_bedrag_excl);
  if v_excl is null then raise exception 'Het bedrag excl. btw ontbreekt.'; end if;
  if v_excl = 0 or sign(v_excl) <> sign(y.totaal_incl) or abs(v_excl) > abs(y.totaal_incl) + 0.01 then
    raise exception 'Bedrag excl. btw (%) past niet bij het totaal van de factuur (%).', v_excl, y.totaal_incl;
  end if;
  v_patch_herinneren := not coalesce(v.status <> 'betaald' and coalesce(y.vervaldag, v.vervaldag) < current_date, false);   -- oude factuur: geen automatische herinneringen
  update public.vorderingen
     set factuurnummer = y.factuurnummer,
         datum = coalesce(y.datum, v.datum),
         bedrag_excl = round(v_excl, 2),
         btw_bedrag = round(y.totaal_incl - v_excl, 2),
         status = case when v.status = 'betaald' then 'betaald' else 'verzonden' end,
         mededeling = coalesce(y.mededeling, v.mededeling),
         vervaldag = coalesce(v.vervaldag, y.vervaldag),
         herinneren = v.herinneren and v_patch_herinneren
   where id = v.id;
  -- btw apart nog eens zetten: de trigger vordering_bevriezen (script 033) herrekent de btw als het bedrag wijzigt en de btw toevallig gelijk blijft
  update public.vorderingen set btw_bedrag = round(y.totaal_incl - v_excl, 2) where id = v.id and btw_bedrag is distinct from round(y.totaal_incl - v_excl, 2);
  update public.yuki_facturen
     set resultaat = 'gekoppeld', vordering_id = v.id, handmatig = true, genegeerd = false,
         gekoppeld_op = now(), gekoppeld_door = auth.uid(), updated_at = now()
   where id = y.id;
  return jsonb_build_object('vordering', v.id, 'project', v.project_id, 'bedrag_excl', round(v_excl, 2), 'pdf', y.pdf_drive_id is not null, 'herinneren_uit', not v_patch_herinneren);
end $$;
do $$ begin
  revoke all on function public.yuki_koppel(uuid, uuid, numeric) from public, anon;
  grant execute on function public.yuki_koppel(uuid, uuid, numeric) to authenticated;
end $$;

-- ---------- 4. betaalgegevens per vennootschap (BROS: Instellingen › Klantenportaal, zoals vroeger) ----------
alter table public.vennootschappen add column if not exists begunstigde text not null default '';
alter table public.vennootschappen add column if not exists iban text not null default '';
alter table public.vennootschappen add column if not exists bic text not null default '';
alter table public.vennootschappen add column if not exists btw_nummer text not null default '';
alter table public.vennootschappen add column if not exists adres text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'vennootschappen_iban_check') then
    alter table public.vennootschappen add constraint vennootschappen_iban_check check (iban = '' or replace(upper(iban), ' ', '') ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$');
  end if;
end $$;
-- de klant ziet bij een factuur van een andere vennootschap diens rekening (en nooit die van BROS). Een aparte view, zodat
-- klant_vorderingen (script 075) ongewijzigd blijft en oudere scripts opnieuw uitvoerbaar blijven.
create or replace view public.klant_vordering_betaalinfo as
  select v.id, v.vennootschap, vn.naam as vn_naam,
         case when v.vennootschap <> 'bros' then vn.begunstigde end as vn_begunstigde,
         case when v.vennootschap <> 'bros' then vn.iban end as vn_iban,
         case when v.vennootschap <> 'bros' then vn.bic end as vn_bic
  from public.vorderingen v left join public.vennootschappen vn on vn.code = v.vennootschap
  where v.status <> 'opgemaakt' and v.project_id in (select public.klant_projecten());
revoke all on public.klant_vordering_betaalinfo from anon;
grant select on public.klant_vordering_betaalinfo to authenticated;

-- ---------- 5. live bijwerken ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'project_lot_vennootschap') then
    alter publication supabase_realtime add table public.project_lot_vennootschap;
  end if;
  drop trigger if exists pb_wijz on public.project_lot_vennootschap;
  create trigger pb_wijz after insert or update or delete on public.project_lot_vennootschap for each row execute function public.pb_wijziging('project_lot_vennootschap', '*');
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(84, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 3 | 1 | 84 terug (nieuwe tabel, triggers, unieke sleutel per vennootschap, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'project_lot_vennootschap')::int as tabel,
       (select count(*) from pg_trigger where tgname in ('vordering_regel_vennootschap', 'vordering_vennootschap_wissel', 'lot_vennootschap_wissel'))::int as triggers,
       (select count(*) from pg_constraint where conname = 'yuki_facturen_vn_nummer_key')::int as uniek,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
