-- =====================================================================
--  BROS Planbord — databasescript 089: urenstaat per taak van een arbeider (regie) (v2.1)
--  - taak_posten: een taak gekoppeld aan één of meer posten van de meetstaat (taakformulier), om de gewerkte uren
--    te vergelijken met de prijs in de meetstaat.
--  - urenstaten: wat beheer besliste over de uren van een afgewerkte taak — gevorderd als meerwerk in regie, of
--    afgehandeld zonder vorderen — met een bevroren kopie van de cijfers. Enkel beheer (bevat prijzen).
--  - instellingen 'regie': uurprijs voor de klant (70 € excl. btw) en het btw-percentage op de kastickets (21 %).
--  Vereist schema 88. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 88 then
    raise exception 'Voer eerst de scripts tot en met 088 uit.';
  end if;
end $$;

create table if not exists public.taak_posten (
  id          uuid primary key default gen_random_uuid(),
  taak_id     uuid not null references public.taken(id) on delete cascade,
  ms_post_id  uuid not null references public.meetstaat_posten(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (taak_id, ms_post_id)
);
create index if not exists taak_posten_post_idx on public.taak_posten(ms_post_id);
alter table public.taak_posten enable row level security;
drop policy if exists taak_posten_intern on public.taak_posten;
create policy taak_posten_intern on public.taak_posten for all to authenticated using ((select public.is_intern())) with check ((select public.is_intern()));
grant select, insert, update, delete on public.taak_posten to authenticated;

create table if not exists public.urenstaten (
  id               uuid primary key default gen_random_uuid(),
  taak_id          uuid not null unique references public.taken(id) on delete cascade,
  project_id       uuid not null references public.projecten(id) on delete cascade,
  status           text not null check (status in ('gevorderd', 'afgehandeld')),
  uurprijs         numeric(8,2) not null check (uurprijs >= 0),
  uren             numeric(8,2) not null default 0,
  rijtijd          numeric(8,2) not null default 0,
  uitgaven_excl    numeric(10,2) not null default 0,
  bedrag           numeric(12,2) not null default 0,     -- (uren + rijtijd) × uurprijs + uitgaven excl. btw
  meetstaat_bedrag numeric(12,2),                        -- klantprijs van de gekoppelde posten (ter vergelijking)
  ms_post_ids      uuid[] not null default '{}',         -- de meerwerkposten in regie die werden aangemaakt
  detail           jsonb not null default '{}'::jsonb,   -- per dag en de meegerekende kastickets
  notitie          text not null default '',
  beslist_door     uuid references public.profiles(id) on delete set null default auth.uid(),
  beslist_op       timestamptz not null default now()
);
create index if not exists urenstaten_project_idx on public.urenstaten(project_id);
alter table public.urenstaten enable row level security;
drop policy if exists urenstaten_beheer on public.urenstaten;
create policy urenstaten_beheer on public.urenstaten for all to authenticated using ((select public.is_beheer())) with check ((select public.is_beheer()));
grant select, insert, update, delete on public.urenstaten to authenticated;

insert into public.instellingen (key, value) values ('regie', '{"uurprijs": 70, "btw_tickets": 21}'::jsonb) on conflict (key) do nothing;

do $$ declare t text; begin
  foreach t in array array['taak_posten', 'urenstaten'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    execute format('drop trigger if exists pb_wijz on public.%I', t);
    execute format('create trigger pb_wijz after insert or update or delete on public.%I for each row execute function public.pb_wijziging(%L, %L)', t, t, 'id');
  end loop;
end $$;

-- leesregel voor de nachtelijke back-up (script 080) — ook voor de tabellen van 086 en 088 (inzet, afwezigheden, gebruik)
do $$ begin
  if to_regprocedure('public.backup_rechten()') is not null then perform public.backup_rechten(); end if;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(89, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 70 | 89 terug (tabellen, uurprijs, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('taak_posten', 'urenstaten') and table_type = 'BASE TABLE')::int as tabellen,
       (select (value->>'uurprijs')::int from public.instellingen where key = 'regie') as uurprijs,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
