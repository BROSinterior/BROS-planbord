-- =====================================================================
--  BROS Planbord — databasescript 081: controle van de back-up enkel op wat telt (v1.92.1)
--  backup_controle() keek ook naar interne hulptabellen van Supabase in de schema's auth en storage (passkeys,
--  migraties, half afgewerkte uploads, analytics …). Die zijn van Supabase zelf, worden bij een nieuw project opnieuw
--  aangemaakt en zitten niet in de back-up. De controle kijkt nu enkel naar:
--    - alle tabellen in public (onze gegevens);
--    - auth.users en auth.identities (de accounts en hun inlogkoppelingen);
--    - storage.buckets en storage.objects (de buckets en de bestandslijst).
--  Wijzigt geen gegevens en geen rechten. Vereist schema 80. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 80 then
    raise exception 'Voer eerst de scripts tot en met 080 uit.';
  end if;
end $$;

-- de tabellen buiten public die de back-up meeneemt (zelfde lijst als backup/bros-backup.sh)
create or replace function public.backup_tabellen_extra()
returns text[] language sql immutable as $$
  select array['auth.users', 'auth.identities', 'storage.buckets', 'storage.objects']
$$;
revoke all on function public.backup_tabellen_extra() from public, anon;
grant execute on function public.backup_tabellen_extra() to bros_backup;

create or replace function public.backup_controle()
returns table (tabel text, probleem text) language sql stable set search_path = public as $$
  with b as (select rolbypassrls as bypass from pg_roles where rolname = 'bros_backup')
  select format('%I.%I', n.nspname, c.relname),
         case when not has_table_privilege('bros_backup', c.oid, 'select') then 'geen leesrecht'
              else 'rijbeveiliging zonder leesregel' end
  from pg_class c join pg_namespace n on n.oid = c.relnamespace, b
  where c.relkind in ('r', 'p')
    and (n.nspname = 'public' or format('%I.%I', n.nspname, c.relname) = any (public.backup_tabellen_extra()))
    and (not has_table_privilege('bros_backup', c.oid, 'select')
         or (c.relrowsecurity and not b.bypass
             and not exists (select 1 from pg_policies p where p.schemaname = n.nspname and p.tablename = c.relname and p.policyname = 'bros_backup_lezen')))
  union all   -- een tabel uit de lijst die (nog) niet bestaat, ook melden
  select t, 'bestaat niet' from unnest(public.backup_tabellen_extra()) t where to_regclass(t) is null
  order by 1
$$;
revoke all on function public.backup_controle() from public, anon, authenticated;
grant execute on function public.backup_controle() to bros_backup;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(81, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 0 | 81 terug (tabellen die de back-up niet kan lezen, schemaversie)
select (select count(*) from public.backup_controle())::int as onleesbaar,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
