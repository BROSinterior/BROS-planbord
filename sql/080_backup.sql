-- =====================================================================
--  BROS Planbord — databasescript 080: nachtelijke back-up op de Mac mini (v1.92, continuïteit fase 2)
--  - backup_meld(ok, info): de back-up op de Mac mini (login van de verwerkingscomputer) meldt elke nacht zijn
--    resultaat in instellingen 'backup_macmini' (laatste poging, laatste geslaagde, korte samenvatting, nooit geheimen).
--    Het Planbord toont beheerders een waarschuwing als er te lang geen geslaagde back-up was; het Drive-script mailt.
--  - rol bros_backup: ENKEL LEZEN, voor pg_dump vanaf de Mac mini. Wordt zonder login en zonder wachtwoord aangemaakt.
--    Het wachtwoord zet je zelf in de SQL Editor (zie backup/LEESMIJ.md) — nooit in dit bestand of in de repository.
--    Mag de rol de rijbeveiliging niet omzeilen (bypassrls), dan krijgt ze per tabel een leesregel 'bros_backup_lezen'.
--  - backup_controle(): welke tabellen bros_backup NIET volledig kan lezen (de back-up meldt die als onvolledig).
--  Wijzigt geen bestaande gegevens. Vereist schema 79. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 79 then
    raise exception 'Voer eerst de scripts tot en met 079 uit.';
  end if;
end $$;

-- ---------- 1. melding van de nachtelijke back-up ----------
create or replace function public.backup_meld(p_ok boolean, p_info jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; nu timestamptz := now();
begin
  if not (public.is_verwerker() or public.is_beheer()) then raise exception 'Enkel de verwerkingscomputer of een beheerder kan een back-up melden.'; end if;
  if length(coalesce(p_info, '{}'::jsonb)::text) > 20000 then raise exception 'Melding te groot.'; end if;
  select value into v from public.instellingen where key = 'backup_macmini';
  v := coalesce(v, '{}'::jsonb) || jsonb_build_object('laatste_poging', nu, 'ok', coalesce(p_ok, false), 'info', coalesce(p_info, '{}'::jsonb));
  if coalesce(p_ok, false) then v := v || jsonb_build_object('laatste_ok', nu); end if;
  insert into public.instellingen (key, value, updated_at) values ('backup_macmini', v, nu)
  on conflict (key) do update set value = excluded.value, updated_at = nu;
  return jsonb_build_object('ok', true, 'nu', nu);
end $$;
revoke all on function public.backup_meld(boolean, jsonb) from public, anon;
grant execute on function public.backup_meld(boolean, jsonb) to authenticated;

-- ---------- 2. leesrol voor pg_dump ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'bros_backup') then
    begin
      execute 'create role bros_backup nologin bypassrls';
    exception when insufficient_privilege or feature_not_supported then
      execute 'create role bros_backup nologin';   -- zonder bypassrls: leesregels per tabel (hieronder)
    end;
  end if;
end $$;
-- nooit schrijven, ook niet via een standaardrecht dat later bijkomt
alter role bros_backup set default_transaction_read_only = on;
-- tabellen die latere scripts aanmaken, zijn meteen leesbaar (een nieuwe tabel met rijbeveiliging krijgt zijn leesregel
-- via 'select public.backup_rechten();' — de nachtelijke back-up meldt het als dat vergeten is)
do $$ begin
  execute 'alter default privileges in schema public grant select on tables to bros_backup';
  execute 'alter default privileges in schema public grant select on sequences to bros_backup';
exception when others then null;
end $$;

create or replace function public.backup_rechten()
returns int language plpgsql set search_path = public as $$
declare r record; n int := 0; bypass boolean := (select rolbypassrls from pg_roles where rolname = 'bros_backup');
begin
  for r in select nspname from pg_namespace where nspname in ('public', 'auth', 'storage') loop
    begin execute format('grant usage on schema %I to bros_backup', r.nspname); exception when others then null; end;
  end loop;
  for r in select n.nspname, c.relname, c.relkind, c.relrowsecurity
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'auth', 'storage') and c.relkind in ('r', 'p', 'S', 'v', 'm') loop
    begin
      if not has_table_privilege('bros_backup', format('%I.%I', r.nspname, r.relname), 'select') then
        execute format('grant select on %I.%I to bros_backup', r.nspname, r.relname); n := n + 1;
      end if;
      if r.relrowsecurity and not bypass and r.relkind in ('r', 'p')
         and not exists (select 1 from pg_policies p where p.schemaname = r.nspname and p.tablename = r.relname and p.policyname = 'bros_backup_lezen') then
        execute format('create policy bros_backup_lezen on %I.%I for select to bros_backup using (true)', r.nspname, r.relname); n := n + 1;
      end if;
    exception when others then null;   -- wat niet lukt, meldt backup_controle() (de back-up wordt dan 'onvolledig')
    end;
  end loop;
  return n;
end $$;
revoke all on function public.backup_rechten() from public, anon, authenticated;
select public.backup_rechten() as rechten_gezet;

-- welke tabellen bros_backup niet (volledig) kan lezen — leeg = alles in orde
-- (1.92.1: script 081 beperkt de controle tot wat de back-up meeneemt; opnieuw uitvoeren van 080 overschrijft dat niet)
do $do$ begin
  if to_regprocedure('public.backup_tabellen_extra()') is null then
    execute $f$
create or replace function public.backup_controle()
returns table (tabel text, probleem text) language sql stable set search_path = public as $$
  with b as (select rolbypassrls as bypass from pg_roles where rolname = 'bros_backup')
  select format('%I.%I', n.nspname, c.relname),
         case when not has_table_privilege('bros_backup', c.oid, 'select') then 'geen leesrecht'
              else 'rijbeveiliging zonder leesregel' end
  from pg_class c join pg_namespace n on n.oid = c.relnamespace, b
  where n.nspname in ('public', 'auth', 'storage') and c.relkind in ('r', 'p')
    and (not has_table_privilege('bros_backup', c.oid, 'select')
         or (c.relrowsecurity and not b.bypass
             and not exists (select 1 from pg_policies p where p.schemaname = n.nspname and p.tablename = c.relname and p.policyname = 'bros_backup_lezen')))
  order by 1
$$
    $f$;
  end if;
end $do$;
revoke all on function public.backup_controle() from public, anon, authenticated;
grant execute on function public.backup_controle() to bros_backup;

-- ---------- 3. schemaversie ----------
update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(80, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 0 | 80 terug (de leesrol, tabellen die ze niet kan lezen, schemaversie).
-- Staat er bij het tweede getal iets anders dan 0: voer 'select * from public.backup_controle();' uit en bezorg het resultaat.
select (select count(*) from pg_roles where rolname = 'bros_backup')::int as leesrol,
       (select count(*) from public.backup_controle())::int as onleesbaar,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
