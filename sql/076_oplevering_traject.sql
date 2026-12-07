-- =====================================================================
--  BROS Planbord — databasescript 076: het traject na de oplevering (v1.87)
--  - Projectstatus 'voorlopig' (Voorlopig opgeleverd) tussen Lopend en Afgerond (= Opgeleverd):
--      · voorlopige oplevering (ondertekend PV van het volledige project, of zelf aangevinkt in Naservice) → 'voorlopig';
--      · definitieve oplevering → 'afgerond'. Ongedaan maken zet de status terug.
--  - restpunten_af_op: de dag waarop alle opleverpunten (van ondertekende PV's met opmerkingen) afgewerkt zijn — zonder
--    opmerkingen meteen. Vanaf dan: financiële afsluiting (Drive-script) en fase Waarborgtermijn. Een nagekomen punt
--    maakt de datum weer leeg. De termijn tot de definitieve oplevering loopt altijd vanaf de voorlopige oplevering.
--  - Fasen 'Oplevering' en 'Waarborgtermijn' (achteraan, als ze nog niet bestaan) met standaardtaken; de projectfase
--    schuift vanzelf mee (mijlpalen in project_fase_bereken).
--  - Opvolging van opleverpunten bij aannemers (herinneringen rond de deadline), meldingen aan aannemers, beslissen
--    als de termijn verstreken is met nog open punten, en de tevredenheidsvraag in het klantenportaal.
--  Vereist schema 75. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 75 then
    raise exception 'Voer eerst de scripts tot en met 075 uit.';
  end if;
end $$;

-- ---------- 1. status en kolommen ----------
alter table public.projecten drop constraint if exists projecten_status_check;
alter table public.projecten add constraint projecten_status_check check (status in ('offerte','lopend','on_hold','voorlopig','afgerond','verloren'));
alter table public.projecten add column if not exists restpunten_af_op date;                -- alle opleverpunten afgewerkt
alter table public.projecten add column if not exists fin_check_op timestamptz;             -- financiële afsluiting gemeld (Drive-script)
alter table public.projecten add column if not exists fin_check jsonb;                      -- samenvatting van die controle
alter table public.projecten add column if not exists aannemers_voorlopig_op timestamptz;   -- aannemers verwittigd van de voorlopige oplevering
alter table public.projecten add column if not exists aannemers_definitief_op timestamptz;  -- … en van de definitieve
alter table public.projecten add column if not exists definitief_wacht_op timestamptz;      -- termijn verstreken met open punten: BROS beslist (gemeld)

alter table public.vaststellingen add column if not exists opl_herinnerd_op date;           -- laatste herinnering aan de aannemer
alter table public.vaststellingen add column if not exists opl_herinnering text not null default '';   -- 'voor' | 'dag' | 'na1' | 'na2' | 'na3'
alter table public.vaststellingen add column if not exists opl_escalatie_op timestamptz;    -- projectleider verwittigd (2× te laat)

alter table public.standaardtaken add column if not exists afspraak text;                   -- 'werf' | 'kantoor' | 'elders': nieuwe taak = afspraak ter plaatse
alter table public.standaardtaken drop constraint if exists standaardtaken_afspraak_check;
alter table public.standaardtaken add constraint standaardtaken_afspraak_check check (afspraak is null or afspraak in ('werf', 'kantoor', 'elders'));

-- ---------- 2. fasen Oplevering en Waarborgtermijn ----------
do $$ declare n int; begin
  if not exists (select 1 from public.fasen where lower(btrim(naam)) = 'oplevering') then
    select coalesce(max(nr), 0) + 1 into n from public.fasen;
    insert into public.fasen (nr, naam, actief) values (n, 'Oplevering', true);
    insert into public.standaardtaken (fase_nr, volgorde, titel, afspraak) values
      (n, 1, 'Oplevering ter plaatse (afspraak met de klant en de aannemers)', 'werf'),
      (n, 2, 'Restpunten opvolgen tot alles afgewerkt is', null),
      (n, 3, 'Financiële afsluiting: betalingen, inhouding en slotfactuur nakijken', null);
  end if;
  if not exists (select 1 from public.fasen where lower(btrim(naam)) = 'waarborgtermijn') then
    select coalesce(max(nr), 0) + 1 into n from public.fasen;
    insert into public.fasen (nr, naam, actief) values (n, 'Waarborgtermijn', true);
    insert into public.standaardtaken (fase_nr, volgorde, titel) values
      (n, 1, 'Naservice opvolgen tijdens de waarborgtermijn'),
      (n, 2, 'Definitieve oplevering');
  end if;
end $$;
create or replace function public.fase_van(p_naam text)
returns int language sql stable security definer set search_path = public as $$
  select nr from public.fasen where actief and lower(btrim(naam)) = lower(p_naam) order by nr limit 1
$$;

-- ---------- 3. de projectfase volgt ook de oplevering (zelfde berekening als script 060, plus 4 en 5) ----------
create or replace function public.project_fase_bereken(p_project uuid, out nr int, out reden text)
language plpgsql stable security definer set search_path = public as $$
declare t record; m int; v_ronde int; p record;
begin
  if pg_trigger_depth() = 0 and auth.uid() is not null and not public.is_intern() then raise exception 'Geen toegang.'; end if;
  nr := 0; reden := '';
  -- 1. werk: de verste actieve fase met een taak die bezig of klaar is
  select tk.fase_nr, tk.titel, tk.status into t
    from public.taken tk join public.fasen f on f.nr = tk.fase_nr and f.actief
   where tk.project_id = p_project and tk.status in ('busy', 'done')
     and tk.contact_id is null
   order by tk.fase_nr desc, tk.updated_at desc nulls last limit 1;
  if t.fase_nr is not null then
    nr := t.fase_nr;
    reden := 'taak „' || left(t.titel, 80) || '” ' || case when t.status = 'done' then 'klaar' else 'bezig' end;
  end if;
  -- 2. mijlpaal: overeenkomst goedgekeurd → minstens Opmeting
  if exists (select 1 from public.goedkeuringen where project_id = p_project and soort = 'overeenkomst' and status = 'akkoord') then
    select f.nr into m from public.fasen f where f.actief and f.naam ilike '%opmeting%' and f.naam not ilike '%maatwerk%'
     order by (lower(btrim(f.naam)) = 'opmeting') desc, f.nr limit 1;
    if m is not null and m > nr then nr := m; reden := 'overeenkomst goedgekeurd'; end if;
  end if;
  -- 3. mijlpaal: eerste ontwerpronde gepubliceerd → minstens Bespreking voorontwerp
  select min(r.nummer) into v_ronde from public.ontwerp_rondes r where r.project_id = p_project and r.status <> 'concept';
  if v_ronde is not null then
    select f.nr into m from public.fasen f where f.actief and f.naam ilike '%voorontwerp%' order by f.nr limit 1;
    if m is null then select min(f.nr) into m from public.fasen f where f.actief and f.naam ilike '%ontwerp%'; end if;
    if m is not null and m > nr then nr := m; reden := 'ontwerpronde V' || v_ronde || ' gepubliceerd'; end if;
  end if;
  -- 4. (076) mijlpaal: voorlopig opgeleverd → minstens Oplevering · 5. alle restpunten afgewerkt of definitief → Waarborgtermijn
  select pr.voorlopig_opgeleverd_op, pr.restpunten_af_op, pr.definitief_opgeleverd_op into p from public.projecten pr where pr.id = p_project;
  if p.voorlopig_opgeleverd_op is not null then
    m := public.fase_van('Oplevering');
    if m is not null and m > nr then nr := m; reden := 'voorlopig opgeleverd op ' || to_char(p.voorlopig_opgeleverd_op, 'DD/MM/YYYY'); end if;
    if p.restpunten_af_op is not null or p.definitief_opgeleverd_op is not null then
      m := public.fase_van('Waarborgtermijn');
      if m is not null and m > nr then nr := m; reden := case when p.definitief_opgeleverd_op is not null then 'definitief opgeleverd' else 'alle opleverpunten afgewerkt' end; end if;
    end if;
  end if;
end $$;

-- ---------- 4. status volgt de oplevering ----------
-- restpunten: open punten van ondertekende PV's met opmerkingen (afgewerkt = gecontroleerd; vervallen telt niet)
create or replace function public.opl_open_restpunten(p_project uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.vaststellingen v join public.opleveringen o on o.id = v.oplevering_id
   where v.project_id = p_project and o.status in ('getekend', 'bevestigd') and o.besluit = 'met' and coalesce(o.klant_teken->>'wijze', '') <> 'geweigerd'
     and v.status not in ('gecontroleerd', 'vervallen')
$$;
create or replace function public.projecten_opl_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- voorlopig opgeleverd
  if new.voorlopig_opgeleverd_op is not null and old.voorlopig_opgeleverd_op is null then
    if new.status in ('offerte', 'lopend', 'on_hold') and new.definitief_opgeleverd_op is null then new.status := 'voorlopig'; end if;
    if new.restpunten_af_op is null and public.opl_open_restpunten(new.id) = 0 then new.restpunten_af_op := (now() at time zone 'Europe/Brussels')::date; end if;
  elsif new.voorlopig_opgeleverd_op is null and old.voorlopig_opgeleverd_op is not null then
    if new.status = 'voorlopig' then new.status := 'lopend'; end if;
    new.restpunten_af_op := null; new.fin_check_op := null; new.definitief_wacht_op := null;
  end if;
  -- definitief opgeleverd
  if new.definitief_opgeleverd_op is not null and old.definitief_opgeleverd_op is null then
    if new.status in ('lopend', 'on_hold', 'voorlopig') then new.status := 'afgerond'; end if;
    new.definitief_wacht_op := null;
  elsif new.definitief_opgeleverd_op is null and old.definitief_opgeleverd_op is not null then
    if new.status = 'afgerond' then new.status := 'voorlopig'; end if;
  end if;
  -- langere termijn gekozen: opnieuw melden als hij weer verstrijkt
  if new.oplevering_termijn_maanden is distinct from old.oplevering_termijn_maanden then new.definitief_wacht_op := null; end if;
  return new;
end $$;
drop trigger if exists projecten_opl_status on public.projecten;
create trigger projecten_opl_status before update of voorlopig_opgeleverd_op, definitief_opgeleverd_op, oplevering_termijn_maanden on public.projecten
  for each row execute function public.projecten_opl_status();

create or replace function public.projecten_opl_fase()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.project_fase_auto(new.id);
  return null;
end $$;
drop trigger if exists projecten_opl_fase on public.projecten;
create trigger projecten_opl_fase after update of voorlopig_opgeleverd_op, restpunten_af_op, definitief_opgeleverd_op on public.projecten
  for each row execute function public.projecten_opl_fase();

-- een opleverpunt afgewerkt, nagekomen of geschrapt → restpunten herrekenen
create or replace function public.opl_restpunten_herreken(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.projecten; n int;
begin
  select * into p from public.projecten where id = p_project;
  if p.id is null or p.voorlopig_opgeleverd_op is null or p.definitief_opgeleverd_op is not null then return; end if;
  n := public.opl_open_restpunten(p_project);
  if n = 0 and p.restpunten_af_op is null then
    update public.projecten set restpunten_af_op = (now() at time zone 'Europe/Brussels')::date where id = p_project;
  elsif n > 0 and p.restpunten_af_op is not null then
    update public.projecten set restpunten_af_op = null where id = p_project;
  end if;
end $$;
create or replace function public.opl_restpunten_sig()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'opleveringen' then perform public.opl_restpunten_herreken(new.project_id); return null; end if;
  if coalesce(new.oplevering_id, old.oplevering_id) is null then return null; end if;
  perform public.opl_restpunten_herreken(coalesce(new.project_id, old.project_id));
  return null;
end $$;
drop trigger if exists vaststellingen_opl_restpunten on public.vaststellingen;
create trigger vaststellingen_opl_restpunten after insert or delete or update of status, oplevering_id on public.vaststellingen
  for each row execute function public.opl_restpunten_sig();
drop trigger if exists opleveringen_opl_restpunten on public.opleveringen;
create trigger opleveringen_opl_restpunten after update of status on public.opleveringen
  for each row when (new.status in ('getekend', 'bevestigd')) execute function public.opl_restpunten_sig();

-- ---------- 5. tevredenheid (klantenportaal, na het afwerken van de restpunten) ----------
create table if not exists public.klant_tevredenheid (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projecten(id) on delete cascade,
  user_id       uuid references auth.users(id) on delete set null,
  naam          text not null default '',
  totaal        int not null check (totaal between 1 and 5),
  communicatie  int check (communicatie between 1 and 5),
  afwerking     int check (afwerking between 1 and 5),
  opmerking     text not null default '',
  review_klik   timestamptz,
  gemeld_op     timestamptz,
  created_at    timestamptz not null default now(),
  unique (project_id, user_id)
);
alter table public.klant_tevredenheid enable row level security;
drop policy if exists kt_intern on public.klant_tevredenheid;
create policy kt_intern on public.klant_tevredenheid for select to authenticated using (public.is_intern());
revoke all on public.klant_tevredenheid from anon, authenticated;
grant select on public.klant_tevredenheid to authenticated;
create or replace view public.klant_mijn_tevredenheid as
  select t.id, t.project_id, t.totaal, t.communicatie, t.afwerking, t.opmerking, t.review_klik, t.created_at
  from public.klant_tevredenheid t where t.user_id = auth.uid() and t.project_id in (select public.klant_projecten());
revoke all on public.klant_mijn_tevredenheid from anon;
grant select on public.klant_mijn_tevredenheid to authenticated;

create or replace function public.klant_tevredenheid_geef(p_project uuid, p_totaal int, p_communicatie int, p_afwerking int, p_opmerking text)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.projecten; v_id uuid; v_naam text;
begin
  if auth.uid() is null or not public.is_klant() or p_project not in (select public.klant_projecten()) then raise exception 'Geen toegang.'; end if;
  select * into p from public.projecten where id = p_project;
  if p.restpunten_af_op is null and p.definitief_opgeleverd_op is null then raise exception 'De vragenlijst opent als alle opleverpunten afgewerkt zijn.'; end if;
  if p_totaal is null or p_totaal not between 1 and 5 then raise exception 'Kies een score van 1 tot 5.'; end if;
  select coalesce(nullif(c.contactpersoon, ''), c.naam) into v_naam from public.contacten c where c.user_id = auth.uid() and c.actief order by c.created_at limit 1;
  insert into public.klant_tevredenheid (project_id, user_id, naam, totaal, communicatie, afwerking, opmerking)
  values (p_project, auth.uid(), coalesce(v_naam, ''), p_totaal, nullif(p_communicatie, 0), nullif(p_afwerking, 0), left(btrim(coalesce(p_opmerking, '')), 2000))
  on conflict (project_id, user_id) do update set totaal = excluded.totaal, communicatie = excluded.communicatie, afwerking = excluded.afwerking, opmerking = excluded.opmerking, gemeld_op = null
  returning id into v_id;
  return v_id;
end $$;
create or replace function public.klant_tevredenheid_review(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_klant() then raise exception 'Geen toegang.'; end if;
  update public.klant_tevredenheid set review_klik = coalesce(review_klik, now()) where project_id = p_project and user_id = auth.uid();
end $$;
revoke all on function public.klant_tevredenheid_geef(uuid, int, int, int, text), public.klant_tevredenheid_review(uuid) from public, anon;
grant execute on function public.klant_tevredenheid_geef(uuid, int, int, int, text), public.klant_tevredenheid_review(uuid) to authenticated;

-- het portaal ziet of de restpunten afgewerkt zijn (zelfde kolommen als script 069, nieuw achteraan)
create or replace view public.klant_oplevering as
  select p.id as project_id, p.voorlopig_opgeleverd_op, p.oplevering_termijn_maanden,
         (p.voorlopig_opgeleverd_op + make_interval(months => p.oplevering_termijn_maanden))::date as definitief_gepland_op,
         p.definitief_opgeleverd_op, p.definitief_pv_document,
         p.restpunten_af_op
  from public.projecten p
  where p.id in (select public.klant_projecten()) and p.voorlopig_opgeleverd_op is not null;

-- ---------- 6. live bijwerken en rechten ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'klant_tevredenheid') then
    alter publication supabase_realtime add table public.klant_tevredenheid;
  end if;
  drop trigger if exists pb_wijz on public.klant_tevredenheid;
  create trigger pb_wijz after insert or update or delete on public.klant_tevredenheid for each row execute function public.pb_wijziging('klant_tevredenheid', 'id');
  revoke all on function public.projecten_opl_status(), public.projecten_opl_fase(), public.opl_restpunten_sig(), public.opl_restpunten_herreken(uuid) from public, anon, authenticated;
  revoke all on function public.opl_open_restpunten(uuid), public.fase_van(text) from public, anon;
  grant execute on function public.opl_open_restpunten(uuid), public.fase_van(text) to authenticated;
end $$;

-- ---------- 7. bestaande dossiers ----------
-- status volgens de oplevering; wat al voorbij is, wordt niet meer gemeld (geen golf mails bij het uitvoeren)
update public.projecten set status = 'voorlopig'
 where voorlopig_opgeleverd_op is not null and definitief_opgeleverd_op is null and status in ('lopend', 'on_hold', 'afgerond');
update public.projecten set status = 'afgerond'
 where definitief_opgeleverd_op is not null and status in ('lopend', 'on_hold', 'voorlopig');
update public.projecten set restpunten_af_op = coalesce(restpunten_af_op, (now() at time zone 'Europe/Brussels')::date), fin_check_op = coalesce(fin_check_op, now())
 where voorlopig_opgeleverd_op is not null and public.opl_open_restpunten(id) = 0;
update public.projecten set aannemers_voorlopig_op = coalesce(aannemers_voorlopig_op, now()) where voorlopig_opgeleverd_op is not null;
update public.projecten set aannemers_definitief_op = coalesce(aannemers_definitief_op, now()) where definitief_opgeleverd_op is not null;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(76, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 1 | 76 terug (fasen Oplevering + Waarborgtermijn, tabel tevredenheid, schemaversie)
select (select count(*) from public.fasen where lower(btrim(naam)) in ('oplevering', 'waarborgtermijn'))::int as fasen,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'klant_tevredenheid')::int as tevredenheid,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
