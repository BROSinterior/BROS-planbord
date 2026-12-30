-- =====================================================================
--  BROS Planbord — databasescript 088: gebruiksmeting (v2.0)
--  - gebruik: per teamlid, per dag en per scherm hoe vaak het geopend werd. Enkel het team (is_intern) telt mee;
--    enkel beheer ziet de cijfers (Instellingen › Gebruik). Bedoeld om na 2–3 weken te zien wat niemand gebruikt.
--  - gebruik_tel(scherm): +1 voor jezelf vandaag (geen rechtstreeks schrijven in de tabel).
--  - Wat ouder is dan 180 dagen ruimt gebruik_tel zelf op.
--  Vereist schema 87. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 87 then
    raise exception 'Voer eerst de scripts tot en met 087 uit.';
  end if;
end $$;

create table if not exists public.gebruik (
  user_id uuid not null references public.profiles(id) on delete cascade,
  dag     date not null default current_date,
  scherm  text not null check (length(scherm) between 1 and 60),
  aantal  int  not null default 1 check (aantal >= 0),
  laatst  timestamptz not null default now(),
  primary key (user_id, dag, scherm)
);
alter table public.gebruik enable row level security;
drop policy if exists gebruik_beheer on public.gebruik;
create policy gebruik_beheer on public.gebruik for select to authenticated using ((select public.is_beheer()));
revoke insert, update, delete on public.gebruik from authenticated, anon;
grant select on public.gebruik to authenticated;

create or replace function public.gebruik_tel(p_scherm text)
returns void language plpgsql security definer set search_path = public as $$
declare s text := left(regexp_replace(coalesce(p_scherm, ''), '[^a-z0-9:_-]', '', 'g'), 60);
begin
  if auth.uid() is null or not public.is_intern() or s = '' then return; end if;
  insert into public.gebruik (user_id, dag, scherm) values (auth.uid(), current_date, s)
    on conflict (user_id, dag, scherm) do update set aantal = public.gebruik.aantal + 1, laatst = now();
  if random() < 0.01 then delete from public.gebruik where dag < current_date - 180; end if;
end $$;
revoke all on function public.gebruik_tel(text) from public, anon;
grant execute on function public.gebruik_tel(text) to authenticated;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(88, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 1 | 88 terug
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'gebruik')::int as tabel,
       (select count(*) from pg_proc where proname = 'gebruik_tel')::int as functie,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
