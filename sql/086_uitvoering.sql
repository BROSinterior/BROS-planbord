-- =====================================================================
--  BROS Planbord — databasescript 086: uitvoeringsplanning, basis (v1.98)
--  - inzet: per arbeider per dag hoeveel uren hij aan een taak werkt (de planeenheid voor arbeiders). Een taak blijft een
--    periode met een totaal aantal uren; de inzet zegt op welke dagen hij er effectief staat.
--  - afwezigheden: verlof, ziek, opleiding … per persoon, en voor iedereen (user_id leeg): feestdagen, bouwverlof, weerverlet.
--    De Belgische feestdagen 2026–2028 staan er al in.
--  - aannemers bevestigen de datum van hun taak in hun portaal (aannemer_taak_bevestig): "datum OK" of "kan niet" met reden.
--    Een bevestiging geldt voor die datums: verschuift de taak, dan is ze opnieuw te bevestigen.
--  Vereist schema 85. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 85 then
    raise exception 'Voer eerst de scripts tot en met 085 uit.';
  end if;
end $$;

-- ---------- 1. inzet per dag ----------
create table if not exists public.inzet (
  id          uuid primary key default gen_random_uuid(),
  taak_id     uuid not null references public.taken(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  datum       date not null,
  uren        numeric(4,2) not null check (uren > 0 and uren <= 14),
  notitie     text not null default '',
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (taak_id, user_id, datum)
);
create index if not exists inzet_datum_idx on public.inzet (datum, user_id);
alter table public.inzet enable row level security;
drop policy if exists inzet_intern on public.inzet;
create policy inzet_intern on public.inzet for all to authenticated using ((select public.is_intern())) with check ((select public.is_intern()));
drop policy if exists inzet_eigen on public.inzet;
create policy inzet_eigen on public.inzet for select to authenticated using (user_id = auth.uid());
revoke all on public.inzet from anon;
grant select, insert, update, delete on public.inzet to authenticated;
create or replace function public.inzet_voor()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  if tg_op = 'INSERT' and new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists inzet_voor on public.inzet;
create trigger inzet_voor before insert or update on public.inzet for each row execute function public.inzet_voor();

-- ---------- 2. afwezigheden (en feestdagen voor iedereen) ----------
create table if not exists public.afwezigheden (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete cascade,   -- leeg = iedereen (feestdag, bouwverlof, weerverlet)
  van         date not null,
  tot         date not null,
  soort       text not null check (soort in ('verlof', 'ziek', 'opleiding', 'weerverlet', 'feestdag', 'bouwverlof', 'andere')),
  notitie     text not null default '',
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (tot >= van and tot - van <= 366)
);
create index if not exists afwezigheden_periode_idx on public.afwezigheden (van, tot);
create unique index if not exists afwezigheden_feestdag_uniek on public.afwezigheden (van, soort) where user_id is null and soort = 'feestdag';
alter table public.afwezigheden enable row level security;
drop policy if exists afw_intern on public.afwezigheden;
create policy afw_intern on public.afwezigheden for all to authenticated using ((select public.is_intern())) with check ((select public.is_intern()));
drop policy if exists afw_eigen on public.afwezigheden;
create policy afw_eigen on public.afwezigheden for select to authenticated using (user_id = auth.uid() or (user_id is null and public.is_arbeider()));
revoke all on public.afwezigheden from anon;
grant select, insert, update, delete on public.afwezigheden to authenticated;

-- Belgische wettelijke feestdagen (Pasen volgens de Gregoriaanse rekenwijze)
create or replace function public.be_feestdagen(p_jaar int)
returns table (datum date, naam text) language plpgsql immutable as $$
declare a int := p_jaar % 19; b int := p_jaar / 100; c int := p_jaar % 100; d int; e int; f int; g int; h int; i int; k int; l int; m int; maand int; dag int; pasen date;
begin
  d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  maand := (h + l - 7 * m + 114) / 31; dag := ((h + l - 7 * m + 114) % 31) + 1; pasen := make_date(p_jaar, maand, dag);
  return query values (make_date(p_jaar, 1, 1), 'Nieuwjaar'), (pasen + 1, 'Paasmaandag'), (make_date(p_jaar, 5, 1), 'Dag van de Arbeid'),
    (pasen + 39, 'O.-L.-H.-Hemelvaart'), (pasen + 50, 'Pinkstermaandag'), (make_date(p_jaar, 7, 21), 'Nationale feestdag'),
    (make_date(p_jaar, 8, 15), 'O.-L.-V.-Hemelvaart'), (make_date(p_jaar, 11, 1), 'Allerheiligen'), (make_date(p_jaar, 11, 11), 'Wapenstilstand'),
    (make_date(p_jaar, 12, 25), 'Kerstmis');
end $$;
insert into public.afwezigheden (user_id, van, tot, soort, notitie)
  select null, f.datum, f.datum, 'feestdag', f.naam from generate_series(2026, 2028) j, public.be_feestdagen(j) f
  on conflict do nothing;

-- ---------- 3. aannemers bevestigen hun datum ----------
alter table public.taken add column if not exists aannemer_bevestiging text not null default '';
alter table public.taken add column if not exists aannemer_bevestigd_start date;
alter table public.taken add column if not exists aannemer_bevestigd_eind date;
alter table public.taken add column if not exists aannemer_bevestigd_op timestamptz;
alter table public.taken add column if not exists aannemer_reden text not null default '';
alter table public.taken add column if not exists aannemer_gemeld text not null default '';   -- Drive-script: voor welke datums de aannemer al gemaild werd
alter table public.taken drop constraint if exists taken_aannemer_bevestiging_check;
alter table public.taken add constraint taken_aannemer_bevestiging_check check (aannemer_bevestiging in ('', 'ok', 'nee'));

create or replace function public.aannemer_taak_bevestig(p_taak uuid, p_ok boolean, p_reden text default '')
returns void language plpgsql security definer set search_path = public as $$
declare t public.taken; v_reden text := left(trim(coalesce(p_reden, '')), 1000);
begin
  if not public.is_aannemer() then raise exception 'Geen toegang.'; end if;
  select * into t from public.taken where id = p_taak for update;
  if t.id is null or t.contact_id is null or t.contact_id not in (select public.mijn_contacten()) then raise exception 'Deze taak is niet voor jou.'; end if;
  if t.start is null and t.eind is null then raise exception 'Deze taak heeft nog geen datum.'; end if;
  if not coalesce(p_ok, false) and length(v_reden) < 3 then raise exception 'Schrijf kort waarom de datum niet past (en wanneer wel).'; end if;
  update public.taken set aannemer_bevestiging = case when coalesce(p_ok, false) then 'ok' else 'nee' end, aannemer_bevestigd_start = t.start, aannemer_bevestigd_eind = t.eind,
         aannemer_bevestigd_op = now(), aannemer_reden = case when coalesce(p_ok, false) then '' else v_reden end
   where id = p_taak;
end $$;
revoke all on function public.aannemer_taak_bevestig(uuid, boolean, text) from public, anon;
grant execute on function public.aannemer_taak_bevestig(uuid, boolean, text) to authenticated;

-- de aannemer ziet in zijn portaal ook de startdatum en zijn bevestiging (kolommen achteraan, script 025)
create or replace view public.aan_taken as
  select t.id, t.project_id, t.titel, t.eind, t.status, t.notitie_id, n.titel as notitie_titel, t.vaststelling_id, t.updated_at,
         t.start, t.aannemer_bevestiging, t.aannemer_bevestigd_start, t.aannemer_bevestigd_eind, t.aannemer_reden
  from public.taken t
  left join public.notities n on n.id = t.notitie_id
  where t.contact_id in (select public.mijn_contacten()) and t.project_id in (select public.aannemer_projecten());

-- ---------- 4. live bijwerken ----------
do $$ declare t text; begin
  foreach t in array array['inzet', 'afwezigheden'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    execute format('drop trigger if exists pb_wijz on public.%I', t);
    execute format('create trigger pb_wijz after insert or update or delete on public.%I for each row execute function public.pb_wijziging(%L, %L)', t, t, 'id');
  end loop;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(86, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 30 | 1 | 86 terug (tabellen, feestdagen 2026–2028, bevestigfunctie, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('inzet', 'afwezigheden') and table_type = 'BASE TABLE')::int as tabellen,
       (select count(*) from public.afwezigheden where user_id is null and soort = 'feestdag' and van between '2026-01-01' and '2028-12-31')::int as feestdagen,
       (select count(*) from pg_proc where proname = 'aannemer_taak_bevestig')::int as bevestigen,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
