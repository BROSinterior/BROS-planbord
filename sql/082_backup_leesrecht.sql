-- =====================================================================
--  BROS Planbord — databasescript 082: leesrecht van de back-uprol op de accounts (v1.94.1)
--  Supabase laat de rol postgres geen rechten geven op het schema auth (de accounts). Daardoor kon pg_dump
--  auth.users niet lezen ("permission denied for schema auth"). De ingebouwde PostgreSQL-rol pg_read_all_data
--  geeft leesrecht op alle tabellen en schema's en NOOIT schrijfrecht. Op 17/12/2026 met de hand toegekend in de
--  SQL Editor; dit script legt dat vast, zodat het na een herstel naar een nieuw project vanzelf terugkomt.
--  Lukt het toekennen niet (rechten), dan geeft het script een melding en wijzigt het niets anders.
--  Vereist schema 81. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 81 then
    raise exception 'Voer eerst de scripts tot en met 081 uit.';
  end if;
end $$;

do $$ begin
  if not pg_has_role('bros_backup', 'pg_read_all_data', 'member') then
    begin
      execute 'grant pg_read_all_data to bros_backup';
    exception when insufficient_privilege then
      raise notice 'pg_read_all_data kon niet toegekend worden (rechten) — voer "grant pg_read_all_data to bros_backup;" uit in de SQL Editor van Supabase.';
    end;
  end if;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(82, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft true | true | 82 terug (lid van pg_read_all_data, leesrecht op de accounts, schemaversie)
select pg_has_role('bros_backup', 'pg_read_all_data', 'member') as leest_alles,
       has_schema_privilege('bros_backup', 'auth', 'usage') as accounts,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
