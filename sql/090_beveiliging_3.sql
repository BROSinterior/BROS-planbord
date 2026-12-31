-- =====================================================================
--  BROS Planbord — databasescript 090: beveiliging 3 (v2.2)
--  1. Tweestapsverificatie (MFA) voor het team: staat instellingen 'mfa' {"verplicht": true}, dan geeft is_intern() en
--     is_beheer() enkel nog toegang met een login die de tweede stap deed (aal2). Een gestolen wachtwoord alleen volstaat
--     dan niet meer. Aanzetten kan enkel wie zelf al met tweestapsverificatie is ingelogd (geen buitensluiten).
--     Noodgeval (telefoon kwijt): in Supabase › SQL Editor
--        update public.instellingen set value = '{"verplicht": false}' where key = 'mfa';
--  2. Beveiligingslogboek (beveiliging_log): elke wijziging van rol, actief, e-mail van een profiel, een nieuw teamaccount
--     en elke wijziging aan de instellingen 'mfa' en 'drive' — met wie het deed. Enkel beheer leest; niemand schrijft.
--  3. pb_wijzigingen onthoudt wie (door) — voor het alarm bij massaal verwijderen.
--  4. beveiliging_signalen(uren): samenvatting voor het inbraakalarm van het Drive-script (enkel de service-sleutel).
--  5. Geen enkele databankfunctie nog uitvoerbaar voor een anonieme bezoeker.
--  6. Leesregel voor de nachtelijke back-up op de nieuwe tabel.
--  Vereist schema 89. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 89 then
    raise exception 'Voer eerst de scripts tot en met 089 uit.';
  end if;
end $$;

-- ---------- 1. tweestapsverificatie ----------
insert into public.instellingen (key, value) values ('mfa', '{"verplicht": false}'::jsonb) on conflict (key) do nothing;

create or replace function public.mfa_aal()
returns text language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '')
$$;
create or replace function public.mfa_verplicht()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value->>'verplicht')::boolean from public.instellingen where key = 'mfa'), false)
$$;
create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = public as $$
  select not public.mfa_verplicht() or public.mfa_aal() = 'aal2'
$$;
create or replace function public.is_intern()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('beheer','medewerker') and active from public.profiles where id = auth.uid()), false) and public.mfa_ok()
$$;
create or replace function public.is_beheer()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'beheer' and active from public.profiles where id = auth.uid()), false) and public.mfa_ok()
$$;
-- aanzetten enkel met een aal2-login (anders sluit je jezelf buiten); de service-sleutel (zonder gebruiker) mag altijd
create or replace function public.mfa_instelling_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.key = 'mfa' and coalesce((new.value->>'verplicht')::boolean, false) and auth.uid() is not null and public.mfa_aal() <> 'aal2' then
    raise exception 'Zet eerst zelf tweestapsverificatie aan en log opnieuw in met je code, voor je ze voor het hele team verplicht maakt.';
  end if;
  return new;
end $$;
-- wie van het team heeft tweestapsverificatie al ingesteld? (enkel beheer; Supabase bewaart dat in auth.mfa_factors)
create or replace function public.mfa_overzicht()
returns table (naam text, email text, rol text, ingesteld boolean) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_beheer() then return; end if;
  if to_regclass('auth.mfa_factors') is null then
    return query select p.name, p.email, p.role, null::boolean from public.profiles p where p.role in ('beheer', 'medewerker') and p.active order by p.name;
  else
    return query execute $q$ select p.name, p.email, p.role, exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status::text = 'verified')
      from public.profiles p where p.role in ('beheer', 'medewerker') and p.active order by p.name $q$;
  end if;
end $$;
revoke all on function public.mfa_overzicht() from public, anon;
grant execute on function public.mfa_aal(), public.mfa_verplicht(), public.mfa_ok(), public.mfa_overzicht() to authenticated, service_role;
drop trigger if exists mfa_instelling_guard on public.instellingen;
create trigger mfa_instelling_guard before insert or update on public.instellingen for each row execute function public.mfa_instelling_guard();

-- ---------- 2. beveiligingslogboek ----------
create table if not exists public.beveiliging_log (
  id      bigserial primary key,
  ts      timestamptz not null default now(),
  door    uuid default auth.uid(),
  soort   text not null,
  wat     text not null default '',
  detail  jsonb not null default '{}'::jsonb
);
create index if not exists beveiliging_log_ts_idx on public.beveiliging_log(ts);
alter table public.beveiliging_log enable row level security;
drop policy if exists beveiliging_log_beheer on public.beveiliging_log;
create policy beveiliging_log_beheer on public.beveiliging_log for select to authenticated using ((select public.is_beheer()));
revoke insert, update, delete on public.beveiliging_log from authenticated, anon;
grant select on public.beveiliging_log to authenticated;

create or replace function public.bev_log_profiel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.role in ('beheer', 'medewerker', 'verwerker') then
      insert into public.beveiliging_log (soort, wat, detail) values ('nieuw_teamaccount', coalesce(new.email, new.id::text), jsonb_build_object('rol', new.role, 'id', new.id));
    end if;
  elsif new.role is distinct from old.role or new.active is distinct from old.active or new.email is distinct from old.email then
    insert into public.beveiliging_log (soort, wat, detail) values ('profiel_gewijzigd', coalesce(new.email, new.id::text),
      jsonb_build_object('id', new.id, 'rol', jsonb_build_array(old.role, new.role), 'actief', jsonb_build_array(old.active, new.active), 'email', jsonb_build_array(old.email, new.email)));
  end if;
  return null;
end $$;
drop trigger if exists bev_log_profiel on public.profiles;
create trigger bev_log_profiel after insert or update on public.profiles for each row execute function public.bev_log_profiel();

create or replace function public.bev_log_instelling()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.key, old.key) in ('mfa', 'drive') and (tg_op <> 'UPDATE' or new.value is distinct from old.value) then
    insert into public.beveiliging_log (soort, wat, detail) values ('instelling', coalesce(new.key, old.key),
      case when coalesce(new.key, old.key) = 'mfa' then jsonb_build_object('oud', old.value, 'nieuw', new.value) else jsonb_build_object('gewijzigd', true) end);   -- 'drive' bevat een secret: niet loggen
  end if;
  return null;
end $$;
drop trigger if exists bev_log_instelling on public.instellingen;
create trigger bev_log_instelling after insert or update or delete on public.instellingen for each row execute function public.bev_log_instelling();

-- ---------- 3. wie verwijderde (voor het alarm) ----------
alter table public.pb_wijzigingen add column if not exists door uuid default auth.uid();

-- ---------- 4. signalen voor het inbraakalarm (Drive-script, service-sleutel) ----------
create or replace function public.beveiliging_signalen(p_uren int default 2)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sinds timestamptz := now() - make_interval(hours => greatest(1, least(coalesce(p_uren, 2), 48))); uit jsonb := '{}'::jsonb; x jsonb;
begin
  -- rollen en accounts
  select coalesce(jsonb_agg(jsonb_build_object('ts', l.ts, 'soort', l.soort, 'wat', l.wat, 'detail', l.detail, 'door', p.email) order by l.ts), '[]'::jsonb) into x
    from public.beveiliging_log l left join public.profiles p on p.id = l.door where l.ts >= sinds;
  uit := uit || jsonb_build_object('log', x);
  -- massaal verwijderen (meer dan 150 rijen per persoon in de periode)
  select coalesce(jsonb_agg(jsonb_build_object('door', coalesce(p.email, w.door::text, 'onbekend'), 'aantal', w.n, 'tabellen', w.t)), '[]'::jsonb) into x
    from (select door, count(*) n, string_agg(distinct tabel, ', ') t from public.pb_wijzigingen where op = 'D' and ts >= sinds group by door having count(*) > 150) w
    left join public.profiles p on p.id = w.door;
  uit := uit || jsonb_build_object('massa_verwijderd', x);
  -- aanmeldingen (Supabase auth-logboek, als het er is)
  if to_regclass('auth.audit_log_entries') is not null then
    execute $q$
      select jsonb_build_object(
        'herstel', coalesce((select jsonb_agg(jsonb_build_object('wie', wie, 'aantal', n)) from (select coalesce(payload->>'actor_username', '?') wie, count(*) n from auth.audit_log_entries where created_at >= $1 and payload->>'action' = 'user_recovery_requested' group by 1 having count(*) >= 3) a), '[]'::jsonb),
        'ip', coalesce((select jsonb_agg(jsonb_build_object('wie', wie, 'ips', n)) from (select coalesce(payload->>'actor_username', '?') wie, count(distinct ip_address) n from auth.audit_log_entries where created_at >= $1 and payload->>'action' = 'login' group by 1 having count(distinct ip_address) >= 3) b), '[]'::jsonb),
        'mfa_weg', coalesce((select jsonb_agg(jsonb_build_object('wie', coalesce(payload->>'actor_username', '?'), 'ts', created_at)) from auth.audit_log_entries where created_at >= $1 and payload->>'action' in ('factor_deleted', 'factor_unenrolled')), '[]'::jsonb),
        'aanmelden_zelf', coalesce((select jsonb_agg(jsonb_build_object('wie', coalesce(payload->>'actor_username', '?'), 'ts', created_at)) from auth.audit_log_entries where created_at >= $1 and payload->>'action' = 'user_signedup'), '[]'::jsonb))
    $q$ into x using sinds;
    uit := uit || jsonb_build_object('auth', x);
  end if;
  uit := uit || jsonb_build_object('mfa_verplicht', public.mfa_verplicht(), 'sinds', sinds);
  return uit;
end $$;
revoke all on function public.beveiliging_signalen(int) from public, anon, authenticated;
grant execute on function public.beveiliging_signalen(int) to service_role;

-- ---------- 5. geen functies voor anonieme bezoekers ----------
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute') loop
    begin
      execute format('grant execute on function %s to authenticated, service_role', r.f);   -- wie het via public had, houdt het
      execute format('revoke execute on function %s from public, anon', r.f);
    exception when others then null;
    end;
  end loop;
end $$;
revoke execute on function public.beveiliging_signalen(int) from authenticated;   -- (de lus hierboven mag dit niet teruggeven)
alter default privileges in schema public revoke execute on functions from anon, public;

-- ---------- 5b. functies die iets over een ander project prijsgaven (gevonden door de aanvalsbank, tests/t220_aanval.py) ----------
create or replace function public.opl_open_restpunten(p_project uuid)
returns integer language sql stable security definer set search_path to 'public' as $function$
  select case when auth.uid() is null or public.is_intern() or p_project in (select public.klant_projecten()) or p_project in (select public.aannemer_projecten()) or p_project in (select public.arbeider_projecten()) then (
    select count(*)::int from public.vaststellingen v join public.opleveringen o on o.id = v.oplevering_id
     where v.project_id = p_project and o.status in ('getekend', 'bevestigd') and o.besluit = 'met' and coalesce(o.klant_teken->>'wijze', '') <> 'geweigerd'
       and v.status not in ('gecontroleerd', 'vervallen')) else 0 end
$function$;
create or replace function public.lot_vennootschap(p_project uuid, p_lot integer)
returns text language sql stable security definer set search_path to 'public' as $function$
  select case when auth.uid() is null or public.is_intern() or p_project in (select public.klant_projecten()) or p_project in (select public.aannemer_projecten()) or p_project in (select public.arbeider_projecten())
    then coalesce((select vennootschap from public.project_lot_vennootschap where project_id = p_project and lot = p_lot), 'bros') else 'bros' end
$function$;
create or replace function public.pb_gebruik()
returns jsonb language sql stable security definer set search_path to 'public', 'storage' as $function$
  select case when auth.uid() is null or public.is_intern() then jsonb_build_object(
    'db', pg_database_size(current_database()),
    'storage', (select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0) from storage.objects),
    'bestanden', (select count(*) from storage.objects)) end
$function$;

-- ---------- 6. leesregel voor de nachtelijke back-up ----------
do $$ begin
  if to_regprocedure('public.backup_rechten()') is not null then perform public.backup_rechten(); end if;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(90, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 0 | f | 1 | 90 terug (functies voor anoniem, MFA verplicht, logboek, schemaversie)
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))::int as anoniem,
       public.mfa_verplicht() as mfa,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'beveiliging_log')::int as logboek,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
