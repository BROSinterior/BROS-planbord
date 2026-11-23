-- =====================================================================
--  BROS Planbord — databasescript 071: arbeiders (eigen werkportaal), uren ter goedkeuring, kastickets (v1.80)
--  - Nieuwe rol 'arbeider': een werknemer van BROS met een eigen login op het werkportaal (arbeider/). Hij ziet enkel de
--    projecten waaraan hij gekoppeld is of waarin hij een taak heeft: zijn taken (timing, geplande uren), de planning,
--    het werfadres en de klantgegevens, de plannen, en de werfpunten en naservicepunten die hem toegewezen zijn.
--    GEEN meetstaten, prijzen, facturatie of documenten.
--  - werk_uren: per taak bevestigt of past hij de uren aan en dient ze in; BROS keurt goed (dan komen ze in Uren) of
--    stuurt terug met een opmerking.
--  - kastickets: foto van het ticket, bedrag, project, betaald privé of met de kaart van BROS. Na goedkeuring mailt het
--    Drive-script het ticket naar Yuki (bros@yukiworks.be); privé betaald staat als "terug te betalen" tot BROS het afvinkt.
--  - aan_klantinfo: klantgegevens (naam, telefoon, e-mail) en werfadres voor aannemers (tabblad Info).
--  Vereist schema 70. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 70 then
    raise exception 'Voer eerst de scripts tot en met 070 uit.';
  end if;
end $$;

-- ---------- 1. rol ----------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('beheer', 'medewerker', 'klant', 'aannemer', 'verwerker', 'arbeider'));

create or replace function public.is_arbeider()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'arbeider' and active from public.profiles where id = auth.uid()), false)
$$;

-- projecten die BROS aan een arbeider koppelt (naast de projecten waarin hij een taak heeft)
create table if not exists public.project_arbeiders (
  project_id uuid not null references public.projecten(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
alter table public.project_arbeiders enable row level security;
drop policy if exists pa_intern on public.project_arbeiders;
create policy pa_intern on public.project_arbeiders for all to authenticated using ((select public.is_intern())) with check ((select public.is_intern()));
drop policy if exists pa_eigen on public.project_arbeiders;
create policy pa_eigen on public.project_arbeiders for select to authenticated using (user_id = auth.uid());
revoke all on public.project_arbeiders from anon;
grant select, insert, update, delete on public.project_arbeiders to authenticated;

create or replace function public.arbeider_projecten()
returns setof uuid language sql stable security definer set search_path = public as $$
  select pa.project_id from public.project_arbeiders pa where pa.user_id = auth.uid() and public.is_arbeider()
  union
  select t.project_id from public.taken t where t.assignee = auth.uid() and public.is_arbeider()
$$;

-- ---------- 2. uren ter goedkeuring ----------
create table if not exists public.werk_uren (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  project_id     uuid not null references public.projecten(id) on delete cascade,
  taak_id        uuid references public.taken(id) on delete set null,
  datum          date not null,
  uren           numeric(5,2) not null check (uren > 0 and uren <= 24),
  gepland        numeric(8,2),                          -- de geplande uren van de taak op het moment van indienen (ter vergelijking)
  tijd_van       time,
  tijd_tot       time,
  opmerking      text not null default '',
  taak_klaar     boolean not null default false,        -- de arbeider meldt dat de taak af is
  status         text not null default 'ingediend' check (status in ('ingediend', 'goedgekeurd', 'teruggestuurd')),
  reden          text not null default '',              -- bij terugsturen, of een aanpassing door BROS
  beoordeeld_door uuid references public.profiles(id) on delete set null,
  beoordeeld_op  timestamptz,
  uren_id        uuid references public.uren(id) on delete set null,   -- de regel in Uren na goedkeuring
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists werk_uren_status_idx on public.werk_uren (status, datum);
create index if not exists werk_uren_user_idx on public.werk_uren (user_id, datum);
alter table public.werk_uren enable row level security;
drop policy if exists wu_intern on public.werk_uren;
create policy wu_intern on public.werk_uren for select to authenticated using ((select public.is_intern()));
drop policy if exists wu_eigen on public.werk_uren;
create policy wu_eigen on public.werk_uren for select to authenticated using (user_id = auth.uid());
revoke all on public.werk_uren from anon;
grant select on public.werk_uren to authenticated;   -- schrijven enkel via de functies hieronder

create or replace function public.werk_uren_indienen(p_taak uuid, p_datum date, p_uren numeric, p_opmerking text default '', p_van time default null, p_tot time default null, p_project uuid default null, p_klaar boolean default false, p_id uuid default null)
returns public.werk_uren language plpgsql security definer set search_path = public as $$
declare t public.taken; w public.werk_uren; v_project uuid;
begin
  if not public.is_arbeider() then raise exception 'Enkel een arbeider dient zo uren in.'; end if;
  if p_datum is null or p_datum > current_date then raise exception 'Kies een datum (vandaag of vroeger).'; end if;
  if p_datum < current_date - 62 then raise exception 'Uren van meer dan twee maanden geleden geef je door aan BROS.'; end if;
  if p_uren is null or p_uren <= 0 or p_uren > 24 then raise exception 'Vul het aantal uren in (tussen 0 en 24).'; end if;
  if p_taak is not null then
    select * into t from public.taken where id = p_taak;
    if t.id is null or t.assignee is distinct from auth.uid() then raise exception 'Deze taak is niet aan jou toegewezen.'; end if;
    v_project := t.project_id;
  else
    if p_project is null or p_project not in (select public.arbeider_projecten()) then raise exception 'Kies een taak of een project.'; end if;
    v_project := p_project;
  end if;
  if p_id is not null then   -- aanpassen (zolang BROS niet goedkeurde)
    select * into w from public.werk_uren where id = p_id for update;
    if w.id is null or w.user_id <> auth.uid() then raise exception 'Niet gevonden.'; end if;
    if w.status = 'goedgekeurd' then raise exception 'Deze uren zijn al goedgekeurd: vraag BROS om een aanpassing.'; end if;
    update public.werk_uren set taak_id = p_taak, project_id = v_project, datum = p_datum, uren = round(p_uren, 2), tijd_van = p_van, tijd_tot = p_tot,
           opmerking = left(trim(coalesce(p_opmerking, '')), 1000), taak_klaar = coalesce(p_klaar, false), status = 'ingediend', updated_at = now(),
           reden = '', beoordeeld_door = null, beoordeeld_op = null,
           gepland = case when p_taak is not null then t.uren_gepland end
     where id = p_id returning * into w;
    return w;
  end if;
  if (select count(*) from public.werk_uren where user_id = auth.uid() and created_at > now() - interval '1 day') >= 60 then raise exception 'Te veel regels op één dag — neem contact op met BROS.'; end if;
  insert into public.werk_uren (user_id, project_id, taak_id, datum, uren, gepland, tijd_van, tijd_tot, opmerking, taak_klaar)
  values (auth.uid(), v_project, p_taak, p_datum, round(p_uren, 2), case when p_taak is not null then t.uren_gepland end, p_van, p_tot, left(trim(coalesce(p_opmerking, '')), 1000), coalesce(p_klaar, false))
  returning * into w;
  return w;
end $$;
create or replace function public.werk_uren_intrekken(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.werk_uren where id = p_id and user_id = auth.uid() and status <> 'goedgekeurd' and public.is_arbeider();
  if not found then raise exception 'Deze uren kunnen niet meer ingetrokken worden.'; end if;
end $$;
-- BROS: goedkeuren (eventueel met een aangepast aantal uren) of terugsturen
create or replace function public.werk_uren_beoordeel(p_id uuid, p_ok boolean, p_reden text default '', p_uren numeric default null)
returns public.werk_uren language plpgsql security definer set search_path = public as $$
declare w public.werk_uren; v_uren numeric; v_uid uuid; v_reden text := left(trim(coalesce(p_reden, '')), 1000);
begin
  if not public.is_beheer() then raise exception 'Enkel een beheerder keurt uren van arbeiders goed.'; end if;
  select * into w from public.werk_uren where id = p_id for update;
  if w.id is null then raise exception 'Niet gevonden.'; end if;
  if w.status <> 'ingediend' then raise exception 'Deze uren werden al beoordeeld.'; end if;
  if not p_ok then
    if length(v_reden) < 3 then raise exception 'Schrijf kort waarom je de uren terugstuurt (de arbeider ziet dit).'; end if;
    update public.werk_uren set status = 'teruggestuurd', reden = v_reden, beoordeeld_door = auth.uid(), beoordeeld_op = now(), updated_at = now() where id = p_id returning * into w;
    return w;
  end if;
  v_uren := coalesce(p_uren, w.uren);
  if v_uren <= 0 or v_uren > 24 then raise exception 'Ongeldig aantal uren.'; end if;
  if v_uren <> w.uren and v_reden = '' then v_reden := 'Aangepast door BROS van ' || replace(trim_scale(w.uren)::text, '.', ',') || ' u naar ' || replace(trim_scale(v_uren)::text, '.', ',') || ' u'; end if;
  insert into public.uren (taak_id, project_id, user_id, datum, uren, notitie, tijd_van, tijd_tot)
  values (w.taak_id, w.project_id, w.user_id, w.datum, round(v_uren, 2), left(trim(w.opmerking), 500), w.tijd_van, w.tijd_tot)
  returning id into v_uid;
  update public.werk_uren set status = 'goedgekeurd', uren = round(v_uren, 2), reden = v_reden, beoordeeld_door = auth.uid(), beoordeeld_op = now(), uren_id = v_uid, updated_at = now()
   where id = p_id returning * into w;
  if w.taak_klaar and w.taak_id is not null then update public.taken set status = 'done', updated_at = now() where id = w.taak_id and status <> 'done'; end if;
  return w;
end $$;
revoke all on function public.werk_uren_indienen(uuid, date, numeric, text, time, time, uuid, boolean, uuid), public.werk_uren_intrekken(uuid), public.werk_uren_beoordeel(uuid, boolean, text, numeric) from public, anon;
grant execute on function public.werk_uren_indienen(uuid, date, numeric, text, time, time, uuid, boolean, uuid), public.werk_uren_intrekken(uuid), public.werk_uren_beoordeel(uuid, boolean, text, numeric) to authenticated;

-- ---------- 3. kastickets ----------
create table if not exists public.kastickets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  project_id     uuid references public.projecten(id) on delete set null,
  datum          date not null,
  winkel         text not null default '',
  omschrijving   text not null default '',
  bedrag         numeric(10,2) not null check (bedrag > 0),
  betaald        text not null check (betaald in ('prive', 'bros_kaart')),
  fotos          jsonb not null default '[]'::jsonb,     -- [{path}] in de opslag 'kastickets' (privé: <user>/<bestand>.jpg)
  status         text not null default 'ingediend' check (status in ('ingediend', 'goedgekeurd', 'afgekeurd')),
  reden          text not null default '',
  beoordeeld_door uuid references public.profiles(id) on delete set null,
  beoordeeld_op  timestamptz,
  gemaild_op     timestamptz,                            -- naar Yuki (Drive-script)
  gemaild_naar   text not null default '',
  terugbetaald_op timestamptz,
  terugbetaald_door uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists kastickets_status_idx on public.kastickets (status, created_at);
alter table public.kastickets enable row level security;
drop policy if exists kt_intern on public.kastickets;
create policy kt_intern on public.kastickets for select to authenticated using ((select public.is_intern()));
drop policy if exists kt_eigen on public.kastickets;
create policy kt_eigen on public.kastickets for select to authenticated using (user_id = auth.uid());
revoke all on public.kastickets from anon;
grant select on public.kastickets to authenticated;

create or replace function public.kasticket_indienen(p_datum date, p_bedrag numeric, p_betaald text, p_fotos jsonb, p_winkel text default '', p_omschrijving text default '', p_project uuid default null)
returns public.kastickets language plpgsql security definer set search_path = public as $$
declare k public.kastickets; f jsonb;
begin
  if not (public.is_arbeider() or public.is_intern()) then raise exception 'Geen toegang.'; end if;
  if p_datum is null or p_datum > current_date then raise exception 'Kies de datum van het ticket.'; end if;
  if p_bedrag is null or p_bedrag <= 0 or p_bedrag > 10000 then raise exception 'Vul het bedrag in (incl. btw).'; end if;
  if p_betaald not in ('prive', 'bros_kaart') then raise exception 'Duid aan hoe je betaalde.'; end if;
  if jsonb_typeof(p_fotos) <> 'array' or jsonb_array_length(p_fotos) < 1 or jsonb_array_length(p_fotos) > 4 then raise exception 'Voeg een foto van het ticket toe (max. 4).'; end if;
  for f in select * from jsonb_array_elements(p_fotos) loop
    if coalesce(f->>'path', '') not like auth.uid()::text || '/%' or (f->>'path') ~ '\.\.' or split_part(f->>'path', '/', 3) <> '' then raise exception 'Ongeldige foto.'; end if;
  end loop;
  if p_project is not null and not (p_project in (select public.arbeider_projecten()) or public.is_intern()) then raise exception 'Kies een van je projecten.'; end if;
  if (select count(*) from public.kastickets where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'Te veel tickets op één dag.'; end if;
  insert into public.kastickets (user_id, project_id, datum, winkel, omschrijving, bedrag, betaald, fotos)
  values (auth.uid(), p_project, p_datum, left(trim(coalesce(p_winkel, '')), 120), left(trim(coalesce(p_omschrijving, '')), 1000), round(p_bedrag, 2), p_betaald,
          (select jsonb_agg(jsonb_build_object('path', x->>'path')) from jsonb_array_elements(p_fotos) x))
  returning * into k;
  return k;
end $$;
create or replace function public.kasticket_intrekken(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.kastickets where id = p_id and user_id = auth.uid() and status = 'ingediend';
  if not found then raise exception 'Dit ticket kan niet meer ingetrokken worden.'; end if;
end $$;
create or replace function public.kasticket_beoordeel(p_id uuid, p_ok boolean, p_reden text default '')
returns public.kastickets language plpgsql security definer set search_path = public as $$
declare k public.kastickets;
begin
  if not public.is_beheer() then raise exception 'Enkel een beheerder keurt kastickets goed.'; end if;
  select * into k from public.kastickets where id = p_id for update;
  if k.id is null then raise exception 'Niet gevonden.'; end if;
  if k.status <> 'ingediend' then raise exception 'Dit ticket werd al beoordeeld.'; end if;
  if not p_ok and length(trim(coalesce(p_reden, ''))) < 3 then raise exception 'Schrijf kort waarom (de arbeider ziet dit).'; end if;
  update public.kastickets set status = case when p_ok then 'goedgekeurd' else 'afgekeurd' end, reden = left(trim(coalesce(p_reden, '')), 1000),
         beoordeeld_door = auth.uid(), beoordeeld_op = now() where id = p_id returning * into k;
  return k;
end $$;
create or replace function public.kasticket_terugbetaald(p_id uuid, p_terug boolean default true)
returns public.kastickets language plpgsql security definer set search_path = public as $$
declare k public.kastickets;
begin
  if not public.is_beheer() then raise exception 'Enkel een beheerder.'; end if;
  update public.kastickets set terugbetaald_op = case when p_terug then now() end, terugbetaald_door = case when p_terug then auth.uid() end
   where id = p_id and status = 'goedgekeurd' and betaald = 'prive' returning * into k;
  if k.id is null then raise exception 'Enkel een goedgekeurd ticket dat privé betaald werd.'; end if;
  return k;
end $$;
revoke all on function public.kasticket_indienen(date, numeric, text, jsonb, text, text, uuid), public.kasticket_intrekken(uuid), public.kasticket_beoordeel(uuid, boolean, text), public.kasticket_terugbetaald(uuid, boolean) from public, anon;
grant execute on function public.kasticket_indienen(date, numeric, text, jsonb, text, text, uuid), public.kasticket_intrekken(uuid), public.kasticket_beoordeel(uuid, boolean, text), public.kasticket_terugbetaald(uuid, boolean) to authenticated;

-- opslag: privé map per persoon (jpg); lezen: de eigenaar en het team
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('kastickets', 'kastickets', false) on conflict (id) do update set public = false;
    if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
      update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg'] where id = 'kastickets';
    end if;
    execute 'drop policy if exists kastickets_insert on storage.objects';
    execute 'drop policy if exists kastickets_read on storage.objects';
    execute $p$create policy kastickets_insert on storage.objects for insert to authenticated with check (
      bucket_id = 'kastickets' and lower(name) like '%.jpg' and split_part(name, '/', 3) = '' and split_part(name, '/', 2) <> ''
      and split_part(name, '/', 1) = auth.uid()::text and (public.is_arbeider() or public.is_intern()))$p$;
    execute $p$create policy kastickets_read on storage.objects for select to authenticated using (
      bucket_id = 'kastickets' and (split_part(name, '/', 1) = auth.uid()::text or public.is_intern()))$p$;
    -- werffoto's van de arbeider (werfpunten, naservice): <eigen project>/arbeider/<bestand>.jpg (zelfde regel als script 043, + arbeider)
    execute 'drop policy if exists werf_insert on storage.objects';
    execute $p$create policy werf_insert on storage.objects for insert to authenticated with check (
      bucket_id = 'werf' and (
        public.is_intern()
        or (public.is_aannemer()
            and split_part(name, '/', 1) in (select public.aannemer_projecten()::text)
            and split_part(name, '/', 2) in (select v.id::text from public.vaststellingen v where v.contact_id in (select public.mijn_contacten()) and not v.te_beoordelen)
            and split_part(name, '/', 4) = '' and lower(name) like '%.jpg')
        or (public.is_aannemer()
            and split_part(name, '/', 1) in (select public.aannemer_projecten()::text)
            and split_part(name, '/', 2) = 'aannemer'
            and split_part(name, '/', 4) = '' and lower(name) like '%.jpg')
        or (public.is_klant()
            and split_part(name, '/', 1) in (select public.klant_projecten()::text)
            and split_part(name, '/', 2) = 'klant'
            and split_part(name, '/', 4) = '' and lower(name) like '%.jpg')
        or (public.is_arbeider()
            and split_part(name, '/', 1) in (select public.arbeider_projecten()::text)
            and split_part(name, '/', 2) = 'arbeider'
            and split_part(name, '/', 4) = '' and lower(name) like '%.jpg')))$p$;
  end if;
end $$;

-- ---------- 4. werfpunten en naservice voor de arbeider ----------
-- werfpunt dat aan hem toegewezen is (verantwoordelijke = zijn login): als opgelost melden, met foto's
create or replace function public.arbeider_werfpunt_opgelost(p_id uuid, p_opmerking text default '', p_fotos jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v public.vaststellingen; nieuw jsonb := '[]'::jsonb; f jsonb; v_naam text;
begin
  if not public.is_arbeider() then raise exception 'Geen toegang.'; end if;
  select coalesce(nullif(name, ''), email) into v_naam from public.profiles where id = auth.uid();
  select * into v from public.vaststellingen where id = p_id for update;
  if v.id is null or v.assignee is distinct from auth.uid() or v.te_beoordelen then raise exception 'Dit punt is niet aan jou toegewezen.'; end if;
  if v.status <> 'open' then raise exception 'Dit punt staat niet meer open.'; end if;
  if not public.fotos_geldig(p_fotos, v.project_id || '/arbeider/') or jsonb_array_length(coalesce(p_fotos, '[]'::jsonb)) > 10 then raise exception 'Ongeldige foto.'; end if;
  for f in select * from jsonb_array_elements(coalesce(p_fotos, '[]'::jsonb)) loop
    continue when exists (select 1 from jsonb_array_elements(v.opgelost_fotos) o where o->>'path' = f->>'path');   -- dezelfde foto niet dubbel
    nieuw := nieuw || jsonb_build_array(jsonb_build_object('path', f->>'path', 'url', f->>'url', 'w', f->'w', 'h', f->'h', 'op', now(), 'door', 'arbeider'));
  end loop;
  update public.vaststellingen set status = 'opgelost', opgelost_op = now(), opgelost_door = auth.uid(),
         opmerking = case when trim(coalesce(p_opmerking, '')) = '' then opmerking else public.werfpunt_regel(opmerking, v_naam, left(trim(p_opmerking), 2000)) end, opgelost_fotos = opgelost_fotos || nieuw, updated_at = now()
   where id = p_id;
end $$;
revoke all on function public.arbeider_werfpunt_opgelost(uuid, text, jsonb) from public, anon;
grant execute on function public.arbeider_werfpunt_opgelost(uuid, text, jsonb) to authenticated;

-- naservice: een punt kan ook aan een arbeider (zijn login) toegewezen worden
alter table public.naservice_punten add column if not exists arbeider_id uuid references public.profiles(id) on delete set null;
alter table public.naservice_gebeurtenissen drop constraint if exists naservice_gebeurtenissen_door_rol_check;
alter table public.naservice_gebeurtenissen add constraint naservice_gebeurtenissen_door_rol_check check (door_rol in ('bros', 'klant', 'aannemer', 'systeem', 'arbeider'));
create or replace function public.ns_wie(out naam text, out rol text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then naam := 'Planbord'; rol := 'systeem'; return; end if;
  if public.is_intern() then rol := 'bros'; elsif public.is_arbeider() then rol := 'arbeider'; elsif public.is_aannemer() then rol := 'aannemer'; elsif public.is_klant() then rol := 'klant'; else rol := 'systeem'; end if;
  if rol in ('klant', 'aannemer') then
    select coalesce(nullif(c.contactpersoon, ''), c.naam) into naam from public.contacten c where c.id in (select public.mijn_contacten()) order by c.naam limit 1;
  end if;
  if coalesce(naam, '') = '' then select coalesce(nullif(p.name, ''), p.email) into naam from public.profiles p where p.id = auth.uid(); end if;
  naam := coalesce(naam, '');
end $$;
-- naservice_actie (script 069) met de arbeider erbij: toewijzen aan een arbeider (p_contact = zijn login) en zijn acties
create or replace function public.naservice_actie(p_punt uuid, p_actie text, p_tekst text default '', p_datum date default null, p_contact uuid default null,
                                                  p_fotos jsonb default '[]'::jsonb, p_klant boolean default true, p_aannemer boolean default true, p_op timestamptz default null)
returns public.naservice_punten language plpgsql security definer set search_path = public as $$
declare n public.naservice_punten; w record; v_soort text; v_tekst text := left(trim(coalesce(p_tekst, '')), 4000); v_melden boolean := true;
        v_klant boolean := coalesce(p_klant, true); v_aan boolean := coalesce(p_aannemer, true); v_op timestamptz := now(); v_naam text; v_arb boolean;
begin
  select * into n from public.naservice_punten where id = p_punt for update;
  if n.id is null then raise exception 'Naservicepunt niet gevonden.'; end if;
  select * into w from public.ns_wie();
  if w.rol = 'bros' then null;
  elsif w.rol = 'klant' then
    if n.project_id not in (select public.klant_projecten()) or not n.klant_zichtbaar then raise exception 'Geen toegang.'; end if;
    if p_actie <> 'bericht' then raise exception 'Je kan enkel een bericht of foto toevoegen.'; end if;
    if not public.fotos_geldig(p_fotos, n.project_id || '/klant/') then raise exception 'Ongeldige foto''s.'; end if;
    v_klant := true; v_aan := false;
  elsif w.rol in ('aannemer', 'arbeider') then
    if (case when w.rol = 'arbeider' then n.arbeider_id is distinct from auth.uid() else (n.contact_id is null or n.contact_id not in (select public.mijn_contacten())) end)
       or n.status in ('ontvangen', 'geweigerd') then raise exception 'Dit punt is niet aan jou toegewezen.'; end if;
    if p_actie not in ('ingepland', 'opgelost', 'bericht') then raise exception 'Een aannemer kan een datum inplannen, het punt als opgelost melden of een bericht sturen.'; end if;
    if not public.fotos_geldig(p_fotos, n.project_id || '/' || w.rol || '/') then raise exception 'Ongeldige foto''s.'; end if;
    v_aan := true; if p_actie = 'bericht' then v_klant := false; end if;
  else raise exception 'Geen toegang.';
  end if;
  if w.rol = 'bros' and not public.fotos_geldig(p_fotos, n.project_id || '/') then raise exception 'Ongeldige foto''s.'; end if;
  if jsonb_array_length(coalesce(p_fotos, '[]'::jsonb)) > 10 then raise exception 'Maximaal 10 foto''s.'; end if;
  perform set_config('naservice.actie', '1', true);
  v_soort := p_actie;
  if p_actie = 'aanvaard' then
    if n.status <> 'ontvangen' then raise exception 'Dit punt werd al beoordeeld.'; end if;
    update public.naservice_punten set status = 'aanvaard' where id = n.id returning * into n;
    if v_tekst = '' then v_tekst := 'Aanvaard als naservice'; end if;
  elsif p_actie = 'geweigerd' then
    if n.status in ('afgesloten', 'geweigerd') then raise exception 'Dit punt is al afgesloten.'; end if;
    if length(v_tekst) < 3 then raise exception 'Leg kort uit waarom dit niet onder de naservice valt (de klant ziet dit).'; end if;
    update public.naservice_punten set status = 'geweigerd', afgesloten_op = now() where id = n.id returning * into n;
  elsif p_actie = 'toewijzen' then
    if n.status in ('afgesloten', 'geweigerd') then raise exception 'Dit punt is afgesloten — heropen het eerst.'; end if;
    v_arb := exists (select 1 from public.profiles where id = p_contact and role = 'arbeider' and active);
    if v_arb then   -- 1.80: aan een arbeider van BROS (zijn login)
      select name into v_naam from public.profiles where id = p_contact;
      insert into public.project_arbeiders (project_id, user_id) values (n.project_id, p_contact) on conflict do nothing;
      update public.naservice_punten set arbeider_id = p_contact, contact_id = null, status = case when status = 'ontvangen' then 'aanvaard' else status end where id = n.id returning * into n;
    else
      if p_contact is null or not exists (select 1 from public.contacten c where c.id = p_contact and c.soort <> 'klant') then raise exception 'Kies een aannemer.'; end if;
      if not exists (select 1 from public.project_contacten pc where pc.project_id = n.project_id and pc.contact_id = p_contact and pc.rol not in ('bouwheer', 'contactpersoon')) then
        insert into public.project_contacten (project_id, contact_id, rol) values (n.project_id, p_contact, 'aannemer');
      end if;
      select coalesce(nullif(c.naam, ''), c.bedrijf) into v_naam from public.contacten c where c.id = p_contact;
      update public.naservice_punten set contact_id = p_contact, arbeider_id = null, status = case when status = 'ontvangen' then 'aanvaard' else status end where id = n.id returning * into n;
    end if;
    v_soort := 'toegewezen'; v_tekst := 'Toegewezen aan ' || v_naam || case when v_tekst <> '' then E'\n' || v_tekst else '' end;
  elsif p_actie = 'ingepland' then
    if p_datum is null then raise exception 'Kies de datum van de herstelling.'; end if;
    if n.status in ('afgesloten', 'geweigerd') then raise exception 'Dit punt is afgesloten.'; end if;
    update public.naservice_punten set gepland_op = p_datum, status = case when status in ('ontvangen', 'aanvaard', 'ingepland') then 'ingepland' else status end where id = n.id returning * into n;
  elsif p_actie = 'opgelost' then
    if n.status in ('afgesloten', 'geweigerd', 'opgelost') then raise exception 'Dit punt staat niet meer open.'; end if;
    update public.naservice_punten set status = 'opgelost', opgelost_op = now() where id = n.id returning * into n;
  elsif p_actie = 'afgesloten' then
    if n.status in ('afgesloten', 'geweigerd') then raise exception 'Dit punt is al afgesloten.'; end if;
    update public.naservice_punten set status = 'afgesloten', afgesloten_op = now(), opgelost_op = coalesce(opgelost_op, now()) where id = n.id returning * into n;
  elsif p_actie = 'heropend' then
    if n.status not in ('opgelost', 'afgesloten', 'geweigerd') then raise exception 'Dit punt staat nog open.'; end if;
    if length(v_tekst) < 3 then raise exception 'Waarom wordt het punt heropend?'; end if;
    update public.naservice_punten set status = 'aanvaard', opgelost_op = null, afgesloten_op = null where id = n.id returning * into n;
  elsif p_actie = 'bericht' then
    if length(v_tekst) < 2 and jsonb_array_length(coalesce(p_fotos, '[]'::jsonb)) = 0 then raise exception 'Schrijf een bericht of voeg een foto toe.'; end if;
    v_melden := (w.rol <> 'bros') or v_klant or v_aan;
  elsif p_actie = 'registratie' and w.rol = 'bros' then
    if length(v_tekst) < 3 then raise exception 'Beschrijf de actie.'; end if;
    v_op := coalesce(p_op, now()); if v_op > now() + interval '1 hour' then raise exception 'Een geregistreerde actie kan niet in de toekomst liggen.'; end if;
    v_melden := false;
  else raise exception 'Onbekende actie.';
  end if;
  if w.rol = 'bros' and p_actie <> 'registratie' then v_op := now(); end if;
  insert into public.naservice_gebeurtenissen (project_id, punt_id, soort, tekst, fotos, datum, door_user, door_naam, door_rol, op, zichtbaar_klant, zichtbaar_aannemer, melden)
  values (n.project_id, n.id, v_soort, v_tekst, coalesce(p_fotos, '[]'::jsonb), case when p_actie = 'ingepland' then p_datum else null end, auth.uid(), w.naam, w.rol, v_op,
          v_klant and n.klant_zichtbaar, v_aan and (n.contact_id is not null or n.arbeider_id is not null), v_melden);
  perform set_config('naservice.actie', '', true);
  return n;
end $$;
revoke all on function public.naservice_actie(uuid, text, text, date, uuid, jsonb, boolean, boolean, timestamptz) from public, anon;
grant execute on function public.naservice_actie(uuid, text, text, date, uuid, jsonb, boolean, boolean, timestamptz) to authenticated;
-- de punt-trigger (script 069) beschermt ook de nieuwe kolom
create or replace function public.ns_punt_voor()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('ns:' || new.project_id));
    new.nr := coalesce((select max(nr) from public.naservice_punten where project_id = new.project_id), 0) + 1;
    if current_user in ('authenticated', 'anon') and coalesce(current_setting('naservice.actie', true), '') <> '1' then
      new.status := 'ontvangen'; new.contact_id := null; new.arbeider_id := null; new.gepland_op := null; new.opgelost_op := null; new.afgesloten_op := null;
    end if;
    new.titel := left(trim(new.titel), 160);
    if length(new.titel) < 3 then raise exception 'Geef het punt een korte titel.'; end if;
    if new.created_by is null then new.created_by := auth.uid(); end if;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') and coalesce(current_setting('naservice.actie', true), '') <> '1'
     and ((new.status, new.contact_id, new.arbeider_id, new.gepland_op, new.opgelost_op, new.afgesloten_op, new.nr, new.project_id, new.bron, new.ontvangen_op, new.gemeld_door)
          is distinct from (old.status, old.contact_id, old.arbeider_id, old.gepland_op, old.opgelost_op, old.afgesloten_op, old.nr, old.project_id, old.bron, old.ontvangen_op, old.gemeld_door)) then
    raise exception 'Status, aannemer, planning en ontvangst van een naservicepunt wijzig je met de knoppen (zo blijft de historiek volledig).';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------- 5. wat de arbeider ziet (enkel via deze views) ----------
create or replace view public.arb_projecten as
  select p.id, p.nummer, p.klant, p.naam, p.adres, p.postcode, p.gemeente, p.status, p.fase_nr, p.start, p.eind,
         p.contact, p.gsm1, p.gsm2, p.email1, p.email2,
         (select l.name from public.profiles l where l.id = p.lead) as lead_naam, (select l.email from public.profiles l where l.id = p.lead) as lead_email
  from public.projecten p where p.id in (select public.arbeider_projecten());
create or replace view public.arb_contacten as
  select pc.project_id, c.id, c.naam, c.bedrijf, c.contactpersoon, c.gsm, c.tel, c.email, pc.rol
  from public.project_contacten pc join public.contacten c on c.id = pc.contact_id
  where pc.project_id in (select public.arbeider_projecten()) and pc.rol in ('bouwheer', 'contactpersoon') and c.actief;
create or replace view public.arb_taken as
  select t.id, t.project_id, t.titel, t.notitie, t.fase_nr, t.start, t.eind, t.uren_gepland, t.status, t.vaststelling_id,
         t.afspraak, t.afspraak_van, t.afspraak_tot, t.afspraak_adres, t.updated_at
  from public.taken t where t.assignee = auth.uid() and public.is_arbeider();
create or replace view public.arb_planning as
  with fasen_van_project as (
    select t.project_id, t.fase_nr from public.taken t where t.fase_nr is not null
    union
    select kt.project_id, kt.fase_nr from public.klant_timing kt
  )
  select f.project_id, f.fase_nr,
         coalesce(kt.start, (select min(t.start) from public.taken t where t.project_id = f.project_id and t.fase_nr = f.fase_nr)) as start,
         coalesce(kt.eind,  (select max(t.eind)  from public.taken t where t.project_id = f.project_id and t.fase_nr = f.fase_nr)) as eind
  from fasen_van_project f left join public.klant_timing kt on kt.project_id = f.project_id and kt.fase_nr = f.fase_nr
  where f.project_id in (select public.arbeider_projecten());
create or replace view public.arb_werfplannen as
  select w.id, w.project_id, w.naam, w.url, w.w, w.h, w.volgorde from public.werfplannen w where w.project_id in (select public.arbeider_projecten());
create or replace view public.arb_werfpunten as
  select v.id, v.project_id, v.nr, v.titel, v.omschrijving, v.ruimte, v.prioriteit, v.deadline, v.status, v.fotos, v.opgelost_op, v.opgelost_fotos,
         v.plan_id, v.plan_x, v.plan_y, v.created_at
  from public.vaststellingen v where v.assignee = auth.uid() and not v.te_beoordelen and public.is_arbeider();
create or replace view public.arb_naservice_punten as
  select n.id, n.project_id, n.nr, n.titel, n.omschrijving, n.ruimte, n.fotos, n.ontvangen_op, n.status, n.prioriteit, n.gepland_op, n.opgelost_op, n.afgesloten_op
  from public.naservice_punten n where n.arbeider_id = auth.uid() and n.status not in ('ontvangen', 'geweigerd') and public.is_arbeider();
create or replace view public.arb_naservice_tijdlijn as
  select g.id, g.project_id, g.punt_id, g.soort, g.tekst, g.fotos, g.datum, g.door_naam, g.door_rol, g.op
  from public.naservice_gebeurtenissen g
  where g.zichtbaar_aannemer and public.is_arbeider() and g.punt_id in (select n.id from public.naservice_punten n where n.arbeider_id = auth.uid() and n.status not in ('ontvangen', 'geweigerd'));
-- klantgegevens en werfadres voor aannemers (tabblad Info van het aannemersportaal)
create or replace view public.aan_klantinfo as
  select p.id as project_id, p.klant, p.adres, p.postcode, p.gemeente, p.contact, p.gsm1, p.gsm2, p.email1, p.email2,
         (select l.name from public.profiles l where l.id = p.lead) as lead_naam, (select l.email from public.profiles l where l.id = p.lead) as lead_email,
         coalesce((select jsonb_agg(jsonb_build_object('naam', c.naam, 'bedrijf', c.bedrijf, 'contactpersoon', c.contactpersoon, 'gsm', c.gsm, 'tel', c.tel, 'email', c.email, 'rol', pc.rol) order by pc.rol, c.naam)
                     from public.project_contacten pc join public.contacten c on c.id = pc.contact_id
                    where pc.project_id = p.id and pc.rol in ('bouwheer', 'contactpersoon') and c.actief), '[]'::jsonb) as contacten
  from public.projecten p where p.id in (select public.aannemer_projecten());
revoke all on public.arb_projecten, public.arb_contacten, public.arb_taken, public.arb_planning, public.arb_werfplannen, public.arb_werfpunten,
              public.arb_naservice_punten, public.arb_naservice_tijdlijn, public.aan_klantinfo from anon;
grant select on public.arb_projecten, public.arb_contacten, public.arb_taken, public.arb_planning, public.arb_werfplannen, public.arb_werfpunten,
              public.arb_naservice_punten, public.arb_naservice_tijdlijn, public.aan_klantinfo to authenticated;

-- ---------- 6. live bijwerken ----------
do $$ declare t text; k text; begin
  foreach t in array array['project_arbeiders', 'werk_uren', 'kastickets'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    k := case when t = 'project_arbeiders' then '*' else 'id' end;
    execute format('drop trigger if exists pb_wijz on public.%I', t);
    execute format('create trigger pb_wijz after insert or update or delete on public.%I for each row execute function public.pb_wijziging(%L, %L)', t, t, k);
  end loop;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(71, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 3 | 8 | 1 | 71 terug (tabellen, views voor de arbeider, view klantinfo, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('project_arbeiders', 'werk_uren', 'kastickets') and table_type = 'BASE TABLE')::int as tabellen,
       (select count(*) from information_schema.views where table_schema = 'public' and table_name like 'arb\_%')::int as views,
       (select count(*) from information_schema.views where table_schema = 'public' and table_name = 'aan_klantinfo')::int as klantinfo,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
