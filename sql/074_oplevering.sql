-- =====================================================================
--  BROS Planbord — databasescript 074: voorlopige oplevering (v1.85)
--  - opleveringen: per project één of meer opleveringen (volledig project of een deel). Een concept wordt aangevuld tijdens
--    de rondgang; het besluit is "zonder opmerkingen", "met opmerkingen" of "uitgesteld" (met reden en nieuwe datum).
--    Optioneel een betalingsafspraak (saldo, inhouding gekoppeld aan punten, vervaldag, afspraak voor de rest).
--  - De opleverpunten zijn gewone werfpunten (vaststellingen) met oplevering_id: zelfde taken, plannen, foto's en meldflow
--    van de aannemer. Nieuw: een nummer per oplevering (opl_nr), "In uitvoering" (gestart_op), terugzetten met opmerking.
--  - Ondertekenen (oplevering_ondertekenen): op het scherm door klant en BROS, op afstand in het klantenportaal
--    (oplevering_klant_akkoord) of met een genoteerde weigering. Tijdstip van de server, login, IP-adres en browser
--    worden vastgelegd. Vanaf dan liggen het PV en zijn punten vast: enkel de opvolging wijzigt nog.
--  - oplevering_documenten: elke pdf (PV, PV van uitstel, aanvulling, bevestiging) met zijn SHA-256, in de private opslag
--    'opleveringen'. Een document kan niet meer wijzigen of verdwijnen. De klant bevestigt de ontvangst in het portaal.
--  - oplevering_log: wie deed wat en wanneer (oplevering en punten), enkel toevoegen.
--  - Een ondertekende oplevering van het volledige project (niet uitgesteld, niet geweigerd) vult de datum van de
--    voorlopige oplevering van het project in: de naservice en de termijn tot de definitieve oplevering starten.
--  - De aannemer ziet enkel zijn eigen punten (aan_vaststellingen), nooit het PV of de betalingsafspraak.
--  Vereist schema 73. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 73 then
    raise exception 'Voer eerst de scripts tot en met 073 uit.';
  end if;
end $$;

-- ---------- 1. opleveringen ----------
create table if not exists public.opleveringen (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projecten(id) on delete cascade,
  nr            int not null default 0,                         -- O1, O2 … per project
  omvang        text not null default 'volledig' check (omvang in ('volledig', 'deel')),
  omvang_tekst  text not null default '',                       -- bij een deeloplevering: welke ruimtes of werken
  datum         date not null default current_date,
  uur           text not null default '',
  aanwezigen    jsonb not null default '[]'::jsonb,             -- [{naam, hoedanigheid}]
  algemeen      text not null default '',                       -- algemene opmerkingen
  besluit       text check (besluit in ('zonder', 'met', 'uitgesteld')),
  uitstel_reden text not null default '',
  nieuwe_datum  date,
  vorige_id     uuid references public.opleveringen(id) on delete set null,   -- vervolg op een uitgestelde oplevering
  breyne        boolean not null default false,                 -- Woningbouwwet (Wet Breyne) van toepassing
  betaling      jsonb,                                          -- null = geen afspraak; {saldo, inhouding, punten[], vervaldag, rest, bron}
  status        text not null default 'concept' check (status in ('concept', 'ter_ondertekening', 'getekend', 'bevestigd')),
  klant_teken   jsonb,                                          -- {wijze: scherm|portaal|geweigerd, naam, hoedanigheid, datum, png, reden, op, email, ip, agent}
  bros_teken    jsonb,                                          -- {naam, hoedanigheid, datum, png, op, door, email, ip, agent}
  teksten       jsonb,                                          -- de vaste teksten zoals ze in het PV staan (bevroren bij het ondertekenen)
  inhoud_sha    text not null default '',                       -- vingerafdruk van de inhoud (de "documentcode" in het PV)
  getekend_op   timestamptz,
  getekend_door uuid references public.profiles(id),
  bevestigd_op  timestamptz,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists opleveringen_project_idx on public.opleveringen(project_id, nr);
alter table public.opleveringen enable row level security;
drop policy if exists opl_intern on public.opleveringen;
create policy opl_intern on public.opleveringen for all to authenticated using (public.is_intern()) with check (public.is_intern());
drop trigger if exists opleveringen_touch on public.opleveringen;
create trigger opleveringen_touch before update on public.opleveringen for each row execute function public.touch_updated_at();

create or replace function public.opl_nummer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.nr is null or new.nr <= 0 or exists (select 1 from public.opleveringen o where o.project_id = new.project_id and o.nr = new.nr and o.id <> new.id) then
    select coalesce(max(nr), 0) + 1 into new.nr from public.opleveringen where project_id = new.project_id;
  end if;
  return new;
end $$;
drop trigger if exists opleveringen_nr on public.opleveringen;
create trigger opleveringen_nr before insert on public.opleveringen for each row execute function public.opl_nummer();

-- ---------- 2. documenten (pdf's) en logboek ----------
create table if not exists public.oplevering_documenten (
  id              uuid primary key default gen_random_uuid(),
  oplevering_id   uuid not null references public.opleveringen(id) on delete restrict,
  project_id      uuid not null references public.projecten(id) on delete restrict,
  soort           text not null check (soort in ('pv', 'uitstel', 'aanvulling', 'bevestiging')),
  nr              int not null default 0,                       -- aanvulling 1, 2 …; 0 voor de andere
  pad             text not null,                                -- in de opslag 'opleveringen': <project>/<oplevering>/<naam>.pdf
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  grootte         bigint,
  inhoud_sha      text not null default '',
  punten          uuid[] not null default '{}',                 -- de punten die in dit document staan
  drive_id        text,
  drive_url       text,
  gemaild_op      timestamptz,
  gemaild_naar    text[] not null default '{}',
  ontvangen_op    timestamptz,                                  -- ontvangstbevestiging door de klant (portaal)
  ontvangen_naam  text not null default '',
  ontvangen_email text not null default '',
  ontvangen_ip    text not null default '',
  ontvangen_agent text not null default '',
  herinnerd_op    timestamptz,
  created_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  unique (oplevering_id, soort, nr)
);
create index if not exists oplevering_documenten_project_idx on public.oplevering_documenten(project_id);
alter table public.oplevering_documenten enable row level security;
drop policy if exists od_lees on public.oplevering_documenten;
drop policy if exists od_nieuw on public.oplevering_documenten;
drop policy if exists od_bij on public.oplevering_documenten;
create policy od_lees on public.oplevering_documenten for select to authenticated using (public.is_intern());
create policy od_nieuw on public.oplevering_documenten for insert to authenticated with check (public.is_intern());
create policy od_bij on public.oplevering_documenten for update to authenticated using (public.is_intern()) with check (public.is_intern());

create table if not exists public.oplevering_log (
  id              bigserial primary key,
  oplevering_id   uuid references public.opleveringen(id) on delete cascade,
  project_id      uuid not null,
  vaststelling_id uuid,
  actie           text not null,
  details         text not null default '',
  door            uuid,
  door_naam       text not null default '',
  door_rol        text not null default '',
  op              timestamptz not null default now()
);
create index if not exists oplevering_log_opl_idx on public.oplevering_log(oplevering_id, op);
alter table public.oplevering_log enable row level security;
drop policy if exists ol_lees on public.oplevering_log;
create policy ol_lees on public.oplevering_log for select to authenticated using (public.is_intern());

revoke all on public.opleveringen, public.oplevering_documenten, public.oplevering_log from anon;
revoke all on public.oplevering_documenten, public.oplevering_log from authenticated;
grant select, insert, update, delete on public.opleveringen to authenticated;
grant select, insert, update on public.oplevering_documenten to authenticated;   -- verwijderen kan niet (trigger)
grant select on public.oplevering_log to authenticated;                           -- schrijven enkel via de triggers
revoke all on sequence public.oplevering_log_id_seq from anon, authenticated;

create or replace function public.opl_log(p_opl uuid, p_project uuid, p_punt uuid, p_actie text, p_details text)
returns void language plpgsql security definer set search_path = public as $$
declare w record;
begin
  select * into w from public.ns_wie();
  insert into public.oplevering_log (oplevering_id, project_id, vaststelling_id, actie, details, door, door_naam, door_rol)
  values (p_opl, p_project, p_punt, p_actie, left(coalesce(p_details, ''), 2000), auth.uid(), coalesce(w.naam, ''), coalesce(w.rol, 'systeem'));
end $$;

-- ---------- 3. opleverpunten = werfpunten met een oplevering ----------
alter table public.vaststellingen
  add column if not exists oplevering_id   uuid references public.opleveringen(id) on delete cascade,
  add column if not exists opl_nr          int,                  -- nummer binnen de oplevering
  add column if not exists aanvulling      int not null default 0,  -- 0 = in het PV, n = nagekomen in aanvulling n
  add column if not exists gestart_op      timestamptz,          -- "In uitvoering"
  add column if not exists teruggezet      int not null default 0,
  add column if not exists teruggezet_op   timestamptz,
  add column if not exists afgesloten_op   timestamptz,
  add column if not exists afgesloten_door uuid references public.profiles(id);
create index if not exists vaststellingen_oplevering_idx on public.vaststellingen(oplevering_id, aanvulling, opl_nr) where oplevering_id is not null;

create or replace function public.opl_status_label(p_status text, p_gestart timestamptz)
returns text language sql immutable set search_path = public as $$
  select case p_status when 'open' then case when p_gestart is not null then 'In uitvoering' else 'Open' end
                       when 'opgelost' then 'Klaar gemeld' when 'gecontroleerd' then 'Afgewerkt' when 'vervallen' then 'Vervallen' else p_status end
$$;

-- ligt dit punt vast? (in een ondertekend PV, of in een aanvulling waarvan het document al bestaat)
create or replace function public.opl_punt_vast(p_opl uuid, p_aanvulling int)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_opl is null then false
              when coalesce(p_aanvulling, 0) = 0 then exists (select 1 from public.opleveringen o where o.id = p_opl and o.status <> 'concept')
              else exists (select 1 from public.oplevering_documenten d where d.oplevering_id = p_opl and d.soort = 'aanvulling' and d.nr = p_aanvulling) end
$$;
-- ziet de klant/aannemer dit punt al? (pas na het ondertekenen, een nagekomen punt pas in zijn aanvulling)
create or replace function public.opl_punt_zichtbaar(p_opl uuid, p_aanvulling int)
returns boolean language sql stable security definer set search_path = public as $$
  select p_opl is null or (exists (select 1 from public.opleveringen o where o.id = p_opl and o.status <> 'concept') and public.opl_punt_vast(p_opl, p_aanvulling))
$$;

create or replace function public.opl_punt_voor()
returns trigger language plpgsql set search_path = public as $$
declare o public.opleveringen; app boolean := current_user in ('authenticated', 'anon', 'service_role'); n int;
begin
  if tg_op = 'INSERT' then
    if new.oplevering_id is null then return new; end if;
    select * into o from public.opleveringen where id = new.oplevering_id;
    if o.id is null or o.project_id <> new.project_id then raise exception 'Dit punt hoort niet bij deze oplevering.'; end if;
    if o.status = 'concept' then new.aanvulling := 0;
    else
      if o.besluit = 'uitgesteld' then raise exception 'De oplevering is uitgesteld: noteer de punten bij de nieuwe oplevering.'; end if;
      if coalesce(new.aanvulling, 0) = 0 then raise exception 'Deze oplevering is al ondertekend: een nagekomen punt komt in een aanvulling.'; end if;
      select coalesce(max(nr), 0) into n from public.oplevering_documenten where oplevering_id = o.id and soort = 'aanvulling';
      if new.aanvulling <> n + 1 then raise exception 'Een nagekomen punt komt in de volgende aanvulling (nr %).', n + 1; end if;
    end if;
    if new.opl_nr is null or new.opl_nr <= 0 or exists (select 1 from public.vaststellingen v where v.oplevering_id = new.oplevering_id and v.opl_nr = new.opl_nr and v.id <> new.id) then
      select coalesce(max(opl_nr), 0) + 1 into new.opl_nr from public.vaststellingen where oplevering_id = new.oplevering_id;
    end if;
    new.te_beoordelen := false; new.klant_zichtbaar := true;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.oplevering_id is not null and public.opl_punt_vast(old.oplevering_id, old.aanvulling) then
      raise exception 'Dit punt staat in een ondertekend document van de oplevering en blijft bewaard. Zet het op Vervallen als het niet meer nodig is.';
    end if;
    return old;
  end if;
  -- UPDATE
  if old.oplevering_id is null and new.oplevering_id is null then return new; end if;
  if app and old.oplevering_id is not null and public.opl_punt_vast(old.oplevering_id, old.aanvulling)
     and (new.oplevering_id, new.project_id, new.aanvulling, new.opl_nr, new.titel, new.omschrijving, new.ruimte, new.fotos::text, new.plan_id, new.plan_x, new.plan_y, new.lot)
         is distinct from (old.oplevering_id, old.project_id, old.aanvulling, old.opl_nr, old.titel, old.omschrijving, old.ruimte, old.fotos::text, old.plan_id, old.plan_x, old.plan_y, old.lot) then
    raise exception 'Dit punt staat in een ondertekend document van de oplevering: omschrijving, ruimte, foto''s en plaats op het plan liggen vast. Uitvoerder, streefdatum en opvolging kan je wel aanpassen.';
  end if;
  if app and old.oplevering_id is null and new.oplevering_id is not null then raise exception 'Een bestaand werfpunt kan niet achteraf aan een oplevering gehangen worden.'; end if;
  if app and old.oplevering_id is not null and new.oplevering_id is distinct from old.oplevering_id then raise exception 'Een opleverpunt kan niet naar een andere oplevering.'; end if;
  -- klaar melden door de aannemer of een arbeider: altijd met een (nieuwe) foto
  if new.oplevering_id is not null and new.status = 'opgelost' and old.status is distinct from 'opgelost' and (public.is_aannemer() or public.is_arbeider())
     and not exists (select 1 from jsonb_array_elements(coalesce(new.opgelost_fotos, '[]'::jsonb)) f
                     where coalesce((f->>'op')::timestamptz, now()) > coalesce(new.teruggezet_op, '-infinity'::timestamptz)) then
    raise exception 'Voeg een foto toe van het afgewerkte punt: een opleverpunt meld je altijd klaar met een foto.';
  end if;
  if new.status = 'open' and old.status <> 'open' then new.afgesloten_op := null; new.afgesloten_door := null; end if;
  return new;
end $$;
drop trigger if exists vaststellingen_opl_voor on public.vaststellingen;
create trigger vaststellingen_opl_voor before insert or update or delete on public.vaststellingen for each row execute function public.opl_punt_voor();

-- logboek per punt
create or replace function public.opl_punt_na()
returns trigger language plpgsql security definer set search_path = public as $$
declare d text[] := '{}'; actie text := 'punt gewijzigd'; wie text; nwie text; la text;
begin
  if tg_op = 'INSERT' then
    if new.oplevering_id is null then return null; end if;
    perform public.opl_log(new.oplevering_id, new.project_id, new.id, case when new.aanvulling > 0 then 'nagekomen punt' else 'punt toegevoegd' end,
      '#' || new.opl_nr || ' ' || coalesce(nullif(new.titel, ''), left(new.omschrijving, 120)) || coalesce(' · ' || nullif(new.ruimte, ''), ''));
    return null;
  end if;
  if tg_op = 'DELETE' then
    if old.oplevering_id is null or not exists (select 1 from public.opleveringen where id = old.oplevering_id) then return null; end if;
    perform public.opl_log(old.oplevering_id, old.project_id, old.id, 'punt verwijderd', '#' || old.opl_nr || ' ' || coalesce(nullif(old.titel, ''), left(old.omschrijving, 120)));
    return null;
  end if;
  if new.oplevering_id is null then return null; end if;
  if new.status is distinct from old.status or (new.gestart_op is null) <> (old.gestart_op is null) then
    actie := 'status'; d := d || (public.opl_status_label(old.status, old.gestart_op) || ' → ' || public.opl_status_label(new.status, new.gestart_op));
    if new.teruggezet > old.teruggezet then actie := 'teruggezet'; end if;
  end if;
  if (new.contact_id, new.assignee) is distinct from (old.contact_id, old.assignee) then
    select coalesce((select naam from public.contacten where id = old.contact_id), (select name from public.profiles where id = old.assignee), '—') into wie;
    select coalesce((select naam from public.contacten where id = new.contact_id), (select name from public.profiles where id = new.assignee), '—') into nwie;
    d := d || ('uitvoerder ' || wie || ' → ' || nwie);
  end if;
  if new.deadline is distinct from old.deadline then
    d := d || ('streefdatum ' || coalesce(to_char(old.deadline, 'DD/MM/YYYY'), '—') || ' → ' || coalesce(to_char(new.deadline, 'DD/MM/YYYY'), '—'));
  end if;
  if (new.titel, new.omschrijving, new.ruimte) is distinct from (old.titel, old.omschrijving, old.ruimte) then d := d || 'omschrijving of ruimte aangepast'::text; end if;
  if jsonb_array_length(coalesce(new.fotos, '[]')) <> jsonb_array_length(coalesce(old.fotos, '[]')) then
    d := d || ('foto''s ' || jsonb_array_length(coalesce(old.fotos, '[]')) || ' → ' || jsonb_array_length(coalesce(new.fotos, '[]')));
  end if;
  if jsonb_array_length(coalesce(new.opgelost_fotos, '[]')) > jsonb_array_length(coalesce(old.opgelost_fotos, '[]')) then
    d := d || ((jsonb_array_length(new.opgelost_fotos) - jsonb_array_length(coalesce(old.opgelost_fotos, '[]'))) || ' foto(''s) bij de afwerking')::text;
  end if;
  if new.opmerking is distinct from old.opmerking then
    la := regexp_replace(split_part(coalesce(new.opmerking, ''), E'\n', array_length(string_to_array(coalesce(new.opmerking, ''), E'\n'), 1)), '^\d\d/\d\d \d\d:\d\d · ', '');
    d := d || ('opmerking: ' || left(coalesce(la, ''), 300));
  end if;
  if (new.plan_id, new.plan_x, new.plan_y) is distinct from (old.plan_id, old.plan_x, old.plan_y) then d := d || 'plaats op het plan'::text; end if;
  if array_length(d, 1) is null then return null; end if;
  perform public.opl_log(new.oplevering_id, new.project_id, new.id, actie, '#' || new.opl_nr || ' · ' || array_to_string(d, ' · '));
  return null;
end $$;
drop trigger if exists vaststellingen_opl_na on public.vaststellingen;
create trigger vaststellingen_opl_na after insert or update or delete on public.vaststellingen for each row execute function public.opl_punt_na();

-- taak ↔ werfpunt: "In uitvoering" (gestart_op) wordt de taakstatus 'bezig' (en omgekeerd). Verder zoals script 035/018.
create or replace function public.vaststelling_taak()
returns trigger language plpgsql security definer set search_path = public as $$
declare t_id uuid; t_status text; p_fase int; v_titel text;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  select id into t_id from public.taken where vaststelling_id = new.id limit 1;
  v_titel := 'V-' || lpad(new.nr::text, 3, '0') || ' · ' || coalesce(nullif(trim(new.titel), ''), left(regexp_replace(coalesce(new.omschrijving, ''), '\s+', ' ', 'g'), 120));
  t_status := case when new.status in ('opgelost', 'gecontroleerd', 'vervallen') then 'done' when new.gestart_op is not null then 'busy' else 'todo' end;
  if (new.contact_id is null and new.assignee is null) or new.te_beoordelen then
    if t_id is not null then delete from public.taken where id = t_id and status <> 'done'; end if;
    return new;
  end if;
  if t_id is null then
    select fase_nr into p_fase from public.projecten where id = new.project_id;
    insert into public.taken (project_id, titel, fase_nr, assignee, contact_id, status, start, eind, uren_gepland, notitie, volgorde, vaststelling_id)
    values (new.project_id, v_titel, p_fase, new.assignee, new.contact_id, t_status, null, new.deadline, 0, coalesce(new.ruimte, ''), 9500 + coalesce(new.nr, 0), new.id);
  else
    update public.taken set titel = v_titel, assignee = new.assignee, contact_id = new.contact_id, status = t_status, eind = new.deadline,
      notitie = coalesce(nullif(new.ruimte, ''), notitie), updated_at = now()
    where id = t_id;
  end if;
  return new;
end $$;
drop trigger if exists vaststellingen_taak on public.vaststellingen;
create trigger vaststellingen_taak after insert or update of titel, omschrijving, ruimte, contact_id, assignee, deadline, status, nr, te_beoordelen, gestart_op on public.vaststellingen
  for each row execute function public.vaststelling_taak();

create or replace function public.taak_vaststelling()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 or new.vaststelling_id is null or new.status = old.status then return new; end if;
  if new.status = 'done' then
    update public.vaststellingen set status = 'opgelost', opgelost_op = coalesce(opgelost_op, now()), opgelost_door = coalesce(opgelost_door, auth.uid()), updated_at = now()
      where id = new.vaststelling_id and status = 'open';
  elsif old.status = 'done' then
    update public.vaststellingen set status = 'open', opgelost_op = null, opgelost_door = null, gestart_op = case when new.status = 'busy' then coalesce(gestart_op, now()) else null end, updated_at = now()
      where id = new.vaststelling_id and status in ('opgelost', 'gecontroleerd');
  elsif new.status = 'busy' then
    update public.vaststellingen set gestart_op = coalesce(gestart_op, now()), updated_at = now() where id = new.vaststelling_id and status = 'open';
  elsif new.status = 'todo' and old.status = 'busy' then
    update public.vaststellingen set gestart_op = null, updated_at = now() where id = new.vaststelling_id and status = 'open';
  end if;
  return new;
end $$;
drop trigger if exists taken_vaststelling on public.taken;
create trigger taken_vaststelling after update of status on public.taken for each row execute function public.taak_vaststelling();

-- ---------- 4. de oplevering zelf: vast na het ondertekenen, logboek, gevolgen voor het project ----------
create or replace function public.opl_voor()
returns trigger language plpgsql set search_path = public as $$
declare app boolean := current_user in ('authenticated', 'anon', 'service_role');
begin
  if tg_op = 'DELETE' then
    if old.status <> 'concept' then raise exception 'Een ondertekende oplevering blijft bewaard als bewijs en kan niet verwijderd worden.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if app and (new.status <> 'concept' or new.klant_teken is not null or new.bros_teken is not null or new.getekend_op is not null) then
      raise exception 'Een nieuwe oplevering is altijd eerst een concept.';
    end if;
    if new.vorige_id is not null and not exists (select 1 from public.opleveringen o where o.id = new.vorige_id and o.project_id = new.project_id and o.besluit = 'uitgesteld' and o.status <> 'concept') then
      raise exception 'Een vervolg hoort bij een ondertekende, uitgestelde oplevering van hetzelfde project.';
    end if;
    new.created_by := coalesce(new.created_by, auth.uid());
    return new;
  end if;
  if not app then return new; end if;
  if new.status is distinct from old.status then
    raise exception 'De status van een oplevering wijzigt enkel door ondertekenen of bevestigen.';
  end if;
  if old.status <> 'concept' and (new.project_id, new.nr, new.omvang, new.omvang_tekst, new.datum, new.uur, new.aanwezigen::text, new.algemeen, new.besluit, new.uitstel_reden,
       new.nieuwe_datum, new.vorige_id, new.breyne, new.betaling::text, new.klant_teken::text, new.bros_teken::text, new.teksten::text, new.inhoud_sha, new.getekend_op, new.getekend_door, new.bevestigd_op)
     is distinct from (old.project_id, old.nr, old.omvang, old.omvang_tekst, old.datum, old.uur, old.aanwezigen::text, old.algemeen, old.besluit, old.uitstel_reden,
       old.nieuwe_datum, old.vorige_id, old.breyne, old.betaling::text, old.klant_teken::text, old.bros_teken::text, old.teksten::text, old.inhoud_sha, old.getekend_op, old.getekend_door, old.bevestigd_op) then
    raise exception 'Deze oplevering is ondertekend en ligt vast. Nagekomen punten noteer je in een aanvulling.';
  end if;
  if old.status = 'concept' and (new.klant_teken, new.bros_teken, new.getekend_op, new.teksten, new.inhoud_sha, new.bevestigd_op)
     is distinct from (old.klant_teken, old.bros_teken, old.getekend_op, old.teksten, old.inhoud_sha, old.bevestigd_op) then
    raise exception 'Handtekeningen worden enkel vastgelegd via Ondertekenen.';
  end if;
  return new;
end $$;
drop trigger if exists opleveringen_voor on public.opleveringen;
create trigger opleveringen_voor before insert or update or delete on public.opleveringen for each row execute function public.opl_voor();

create or replace function public.opl_na()
returns trigger language plpgsql security definer set search_path = public as $$
declare d text[] := '{}'; wijze text;
begin
  if tg_op = 'INSERT' then
    perform public.opl_log(new.id, new.project_id, null, 'oplevering aangemaakt',
      'O' || new.nr || ' · ' || case when new.omvang = 'deel' then 'deeloplevering' || coalesce(': ' || nullif(new.omvang_tekst, ''), '') else 'volledig project' end
      || ' · ' || to_char(new.datum, 'DD/MM/YYYY') || case when new.vorige_id is not null then ' · vervolg op een uitgestelde oplevering' else '' end);
    return null;
  end if;
  if tg_op = 'DELETE' then return null; end if;
  if new.status is distinct from old.status then
    wijze := coalesce(new.klant_teken->>'wijze', '');
    if new.status = 'ter_ondertekening' then
      perform public.opl_log(new.id, new.project_id, null, 'ondertekend door BROS', 'getekend door ' || coalesce(new.bros_teken->>'naam', '') || ' · ter goedkeuring aan de klant in het portaal');
    elsif new.status = 'getekend' then
      perform public.opl_log(new.id, new.project_id, null, case when wijze = 'geweigerd' then 'klant weigerde te tekenen' else 'ondertekend' end,
        case wijze when 'scherm' then 'op het scherm door ' || coalesce(new.klant_teken->>'naam', '') || ' (' || coalesce(new.klant_teken->>'hoedanigheid', '') || ') en ' || coalesce(new.bros_teken->>'naam', '') || ' (BROS)'
                   when 'portaal' then 'goedgekeurd in het klantenportaal door ' || coalesce(new.klant_teken->>'naam', '') || ' (' || coalesce(new.klant_teken->>'email', '') || ', IP ' || coalesce(nullif(new.klant_teken->>'ip', ''), 'onbekend') || ')'
                   else 'reden: ' || coalesce(new.klant_teken->>'reden', '') || ' · getekend door ' || coalesce(new.bros_teken->>'naam', '') || ' (BROS)' end
        || ' · besluit: ' || case new.besluit when 'zonder' then 'voorlopig opgeleverd zonder opmerkingen' when 'met' then 'voorlopig opgeleverd met opmerkingen' else 'oplevering uitgesteld' end);
      -- volledig project, opgeleverd (niet uitgesteld, niet geweigerd): de voorlopige oplevering van het project → naservice
      if new.omvang = 'volledig' and new.besluit in ('zonder', 'met') and wijze in ('scherm', 'portaal') then
        update public.projecten set voorlopig_opgeleverd_op = new.datum, updated_at = now() where id = new.project_id and voorlopig_opgeleverd_op is null;
      end if;
    elsif new.status = 'bevestigd' then
      perform public.opl_log(new.id, new.project_id, null, 'bevestiging', 'alle punten afgewerkt' || case when coalesce((new.betaling->>'inhouding')::numeric, 0) > 0 then ' · inhouding vrij te geven' else '' end);
    end if;
    return null;
  end if;
  if new.status = 'concept' then
    if new.besluit is distinct from old.besluit then d := d || ('besluit: ' || coalesce(case new.besluit when 'zonder' then 'zonder opmerkingen' when 'met' then 'met opmerkingen' when 'uitgesteld' then 'uitgesteld' end, '—')); end if;
    if new.betaling::text is distinct from old.betaling::text then d := d || case when new.betaling is null then 'betalingsafspraak weggehaald' else 'betalingsafspraak aangepast' end; end if;
    if (new.omvang, new.omvang_tekst, new.datum) is distinct from (old.omvang, old.omvang_tekst, old.datum) then d := d || 'omvang of datum aangepast'::text; end if;
    if array_length(d, 1) is not null then perform public.opl_log(new.id, new.project_id, null, 'concept', array_to_string(d, ' · ')); end if;
  end if;
  return null;
end $$;
drop trigger if exists opleveringen_na on public.opleveringen;
create trigger opleveringen_na after insert or update on public.opleveringen for each row execute function public.opl_na();

-- ---------- 5. documenten liggen vast ----------
create or replace function public.opl_doc_voor()
returns trigger language plpgsql set search_path = public as $$
declare o public.opleveringen; app boolean := current_user in ('authenticated', 'anon', 'service_role'); n int;
begin
  if tg_op = 'DELETE' then raise exception 'Een document van een oplevering blijft altijd bewaard.'; end if;
  if tg_op = 'INSERT' then
    select * into o from public.opleveringen where id = new.oplevering_id for update;
    if o.id is null or o.project_id <> new.project_id then raise exception 'Document en oplevering horen niet bij elkaar.'; end if;
    if new.pad not like new.project_id || '/' || new.oplevering_id || '/%.pdf' or new.pad ~ '\.\.' then raise exception 'Ongeldige plaats voor het document.'; end if;
    if new.soort in ('pv', 'uitstel') then
      if o.status not in ('ter_ondertekening', 'getekend', 'bevestigd') then raise exception 'Het PV kan pas na het ondertekenen bewaard worden.'; end if;
      if (new.soort = 'uitstel') <> (o.besluit = 'uitgesteld') then raise exception 'Dit soort document past niet bij het besluit van de oplevering.'; end if;
      new.nr := 0;
    elsif new.soort = 'aanvulling' then
      if o.status not in ('getekend', 'bevestigd') or o.besluit = 'uitgesteld' then raise exception 'Een aanvulling hoort bij een ondertekende oplevering.'; end if;
      select coalesce(max(nr), 0) into n from public.oplevering_documenten where oplevering_id = o.id and soort = 'aanvulling';
      if new.nr <> n + 1 then raise exception 'Dit is aanvulling %.', n + 1; end if;
      if not exists (select 1 from public.vaststellingen v where v.oplevering_id = o.id and v.aanvulling = new.nr) then raise exception 'Er zijn geen nagekomen punten voor deze aanvulling.'; end if;
    else   -- bevestiging
      if o.status <> 'bevestigd' then raise exception 'Een bevestiging hoort bij een bevestigde oplevering.'; end if;
      new.nr := 0;
    end if;
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.ontvangen_op := null; new.ontvangen_naam := ''; new.ontvangen_email := ''; new.ontvangen_ip := ''; new.ontvangen_agent := '';
    return new;
  end if;
  if app and ((new.oplevering_id, new.project_id, new.soort, new.nr, new.pad, new.sha256, new.grootte, new.inhoud_sha, new.punten::text, new.created_by, new.created_at,
              new.ontvangen_op, new.ontvangen_naam, new.ontvangen_email, new.ontvangen_ip, new.ontvangen_agent)
             is distinct from (old.oplevering_id, old.project_id, old.soort, old.nr, old.pad, old.sha256, old.grootte, old.inhoud_sha, old.punten::text, old.created_by, old.created_at,
              old.ontvangen_op, old.ontvangen_naam, old.ontvangen_email, old.ontvangen_ip, old.ontvangen_agent)
             or (old.drive_id is not null and new.drive_id is distinct from old.drive_id)) then
    raise exception 'Een document van een oplevering kan niet meer wijzigen.';
  end if;
  return new;
end $$;
drop trigger if exists oplevering_documenten_voor on public.oplevering_documenten;
create trigger oplevering_documenten_voor before insert or update or delete on public.oplevering_documenten for each row execute function public.opl_doc_voor();

create or replace function public.opl_doc_na()
returns trigger language plpgsql security definer set search_path = public as $$
declare naam text;
begin
  naam := case new.soort when 'pv' then 'proces-verbaal' when 'uitstel' then 'PV van uitstel' when 'aanvulling' then 'aanvulling ' || new.nr else 'bevestiging' end;
  if tg_op = 'INSERT' then
    perform public.opl_log(new.oplevering_id, new.project_id, null, 'document', naam || ' bewaard · SHA-256 ' || new.sha256);
  elsif new.ontvangen_op is not null and old.ontvangen_op is null then
    perform public.opl_log(new.oplevering_id, new.project_id, null, 'ontvangen', naam || ' ontvangen door ' || new.ontvangen_naam || coalesce(' (' || nullif(new.ontvangen_email, '') || ')', ''));
  elsif new.gemaild_op is not null and new.gemaild_op is distinct from old.gemaild_op then
    perform public.opl_log(new.oplevering_id, new.project_id, null, 'gemaild', naam || ' gemaild naar ' || coalesce(nullif(array_to_string(new.gemaild_naar, ', '), ''), '—'));
  end if;
  return null;
end $$;
drop trigger if exists oplevering_documenten_na on public.oplevering_documenten;
create trigger oplevering_documenten_na after insert or update on public.oplevering_documenten for each row execute function public.opl_doc_na();

-- ---------- 6. ondertekenen, akkoord op afstand, ontvangst, opvolging en bevestiging ----------
create or replace function public.opl_hdr(out ip text, out agent text)
language plpgsql stable set search_path = public as $$
declare hdr json;
begin
  hdr := nullif(current_setting('request.headers', true), '')::json;
  ip := coalesce(left(trim(coalesce(nullif(hdr->>'cf-connecting-ip', ''), nullif(hdr->>'x-real-ip', ''), split_part(hdr->>'x-forwarded-for', ',', 1), '')), 64), '');
  agent := coalesce(left(coalesce(hdr->>'user-agent', ''), 300), '');
end $$;

create or replace function public.opl_teken_ok(p jsonb, p_wat text)
returns jsonb language plpgsql immutable set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Handtekening van % ontbreekt.', p_wat; end if;
  if length(btrim(coalesce(p->>'naam', ''))) < 2 then raise exception 'Vul de naam in van %.', p_wat; end if;
  if length(btrim(coalesce(p->>'hoedanigheid', ''))) < 2 then raise exception 'Vul de hoedanigheid in van %.', p_wat; end if;
  if coalesce(p->>'png', '') !~ '^data:image/png;base64,[A-Za-z0-9+/=]{200,}$' or length(p->>'png') > 300000 then raise exception 'De handtekening van % ontbreekt.', p_wat; end if;
  return jsonb_build_object('naam', left(btrim(p->>'naam'), 120), 'hoedanigheid', left(btrim(p->>'hoedanigheid'), 120),
                            'datum', coalesce(nullif(p->>'datum', ''), to_char(current_date, 'YYYY-MM-DD')), 'png', p->>'png');
end $$;

create or replace function public.oplevering_ondertekenen(p_id uuid, p_wijze text, p_klant jsonb, p_bros jsonb, p_teksten jsonb, p_inhoud_sha text)
returns public.opleveringen language plpgsql security definer set search_path = public as $$
declare o public.opleveringen; h record; v_email text; k jsonb; b jsonb; n int; bt jsonb; pt uuid;
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  select * into o from public.opleveringen where id = p_id for update;
  if o.id is null then raise exception 'Oplevering niet gevonden.'; end if;
  if o.status <> 'concept' then raise exception 'Deze oplevering is al ondertekend.'; end if;
  if p_wijze not in ('scherm', 'portaal', 'geweigerd') then raise exception 'Onbekende manier van ondertekenen.'; end if;
  if o.besluit is null then raise exception 'Kies eerst het besluit (zonder opmerkingen, met opmerkingen of uitgesteld).'; end if;
  if o.omvang = 'deel' and length(btrim(o.omvang_tekst)) < 3 then raise exception 'Omschrijf welk deel van de werken opgeleverd wordt.'; end if;
  select count(*) into n from public.vaststellingen where oplevering_id = o.id and status <> 'vervallen';
  if o.besluit = 'met' and n = 0 then raise exception 'Er staan nog geen punten op de lijst: kies "zonder opmerkingen" of voeg de punten toe.'; end if;
  if o.besluit = 'zonder' and n > 0 then raise exception 'Er staan % punt(en) op de lijst: kies "met opmerkingen".', n; end if;
  if o.besluit = 'uitgesteld' then
    if length(btrim(o.uitstel_reden)) < 3 then raise exception 'Vul de reden van het uitstel in.'; end if;
    if o.nieuwe_datum is null then raise exception 'Vul de nieuwe datum voor de oplevering in.'; end if;
    if o.betaling is not null then raise exception 'Bij een uitgestelde oplevering hoort geen betalingsafspraak.'; end if;
  end if;
  bt := o.betaling;
  if bt is not null then
    if coalesce((bt->>'saldo')::numeric, 0) <= 0 then raise exception 'Vul het saldo (incl. btw) van de betalingsafspraak in.'; end if;
    if coalesce((bt->>'inhouding')::numeric, 0) < 0 or coalesce((bt->>'inhouding')::numeric, 0) > (bt->>'saldo')::numeric then raise exception 'De inhouding moet tussen 0 en het saldo liggen.'; end if;
    if coalesce((bt->>'inhouding')::numeric, 0) > 0 and jsonb_array_length(coalesce(bt->'punten', '[]')) = 0 then raise exception 'Duid aan op welke punten de inhouding slaat.'; end if;
    for pt in select (x)::uuid from jsonb_array_elements_text(coalesce(bt->'punten', '[]')) x loop
      if not exists (select 1 from public.vaststellingen where id = pt and oplevering_id = o.id and status <> 'vervallen') then raise exception 'De inhouding verwijst naar een punt dat niet (meer) op deze oplevering staat.'; end if;
    end loop;
  end if;
  if exists (select 1 from public.vaststellingen where oplevering_id = o.id and status <> 'vervallen' and jsonb_array_length(coalesce(fotos, '[]')) = 0 and coalesce(nullif(btrim(titel), ''), nullif(btrim(omschrijving), '')) is null) then
    raise exception 'Een punt heeft nog geen omschrijving.';
  end if;
  select * into h from public.opl_hdr();
  select email into v_email from auth.users where id = auth.uid();
  b := public.opl_teken_ok(p_bros, 'BROS') || jsonb_build_object('op', now(), 'door', auth.uid(), 'email', coalesce(v_email, ''), 'ip', h.ip, 'agent', h.agent);
  if p_wijze = 'scherm' then
    k := public.opl_teken_ok(p_klant, 'de klant') || jsonb_build_object('wijze', 'scherm', 'op', now(), 'ip', h.ip, 'agent', h.agent);
  elsif p_wijze = 'geweigerd' then
    if length(btrim(coalesce(p_klant->>'reden', ''))) < 3 then raise exception 'Noteer waarom de klant niet tekent.'; end if;
    k := jsonb_build_object('wijze', 'geweigerd', 'naam', left(btrim(coalesce(p_klant->>'naam', '')), 120), 'reden', left(btrim(p_klant->>'reden'), 1000), 'op', now());
  else
    if not exists (select 1 from public.project_contacten pc join public.contacten c on c.id = pc.contact_id
                   where pc.project_id = o.project_id and pc.rol in ('bouwheer', 'contactpersoon') and c.user_id is not null and c.actief) then
      raise exception 'Niemand van de klant heeft een login voor het portaal: laat de klant hier tekenen of geef eerst toegang tot het portaal.';
    end if;
    k := null;
  end if;
  update public.opleveringen
     set status = case when p_wijze = 'portaal' then 'ter_ondertekening' else 'getekend' end,
         klant_teken = k, bros_teken = b, getekend_door = auth.uid(),
         getekend_op = case when p_wijze = 'portaal' then null else now() end,
         teksten = coalesce(p_teksten, '{}'::jsonb), inhoud_sha = left(coalesce(p_inhoud_sha, ''), 64)
   where id = p_id returning * into o;
  return o;
end $$;

create or replace function public.oplevering_klant_akkoord(p_id uuid, p_naam text, p_hoedanigheid text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.opleveringen; h record; v_email text; d public.oplevering_documenten;
begin
  select * into o from public.opleveringen where id = p_id for update;
  if o.id is null or not public.is_klant() or o.project_id not in (select public.klant_projecten()) then raise exception 'Geen toegang.'; end if;
  if o.status <> 'ter_ondertekening' then raise exception 'Dit proces-verbaal wacht niet (meer) op je goedkeuring.'; end if;
  if length(btrim(coalesce(p_naam, ''))) < 2 then raise exception 'Vul je naam in.'; end if;
  if length(btrim(coalesce(p_hoedanigheid, ''))) < 2 then raise exception 'Vul in als wat je tekent (bv. eigenaar, bouwheer, zaakvoerder).'; end if;
  select * into d from public.oplevering_documenten where oplevering_id = o.id and soort in ('pv', 'uitstel') limit 1;
  if d.id is null then raise exception 'Het proces-verbaal is nog niet klaar. Probeer het zo opnieuw.'; end if;
  select * into h from public.opl_hdr();
  select email into v_email from auth.users where id = auth.uid();
  update public.opleveringen
     set klant_teken = jsonb_build_object('wijze', 'portaal', 'naam', left(btrim(p_naam), 120), 'hoedanigheid', left(btrim(p_hoedanigheid), 120), 'datum', to_char(current_date, 'YYYY-MM-DD'),
                                          'op', now(), 'door', auth.uid(), 'email', coalesce(v_email, ''), 'ip', h.ip, 'agent', h.agent, 'sha256', d.sha256),
         status = 'getekend', getekend_op = now()
   where id = p_id returning * into o;
  -- de goedkeuring geldt ook als ontvangst van dat document
  update public.oplevering_documenten set ontvangen_op = now(), ontvangen_naam = left(btrim(p_naam), 120), ontvangen_email = coalesce(v_email, ''), ontvangen_ip = h.ip, ontvangen_agent = h.agent
   where id = d.id and ontvangen_op is null;
  return jsonb_build_object('ok', true, 'getekend_op', o.getekend_op, 'sha256', d.sha256);
end $$;

create or replace function public.oplevering_doc_ontvangen(p_doc uuid, p_naam text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.oplevering_documenten; h record; v_email text; v_naam text;
begin
  select * into d from public.oplevering_documenten where id = p_doc for update;
  if d.id is null or not public.is_klant() or d.project_id not in (select public.klant_projecten()) then raise exception 'Geen toegang.'; end if;
  if d.ontvangen_op is not null then return jsonb_build_object('ok', true, 'al', true); end if;
  select * into h from public.opl_hdr();
  select email into v_email from auth.users where id = auth.uid();
  v_naam := coalesce(nullif(btrim(p_naam), ''), (select coalesce(nullif(c.contactpersoon, ''), c.naam) from public.contacten c where c.id in (select public.mijn_contacten()) order by c.naam limit 1), v_email, '');
  update public.oplevering_documenten set ontvangen_op = now(), ontvangen_naam = left(v_naam, 120), ontvangen_email = coalesce(v_email, ''), ontvangen_ip = h.ip, ontvangen_agent = h.agent where id = p_doc;
  return jsonb_build_object('ok', true);
end $$;

-- BROS sluit een punt af (afgewerkt) of zet het terug (met opmerking voor de uitvoerder)
create or replace function public.opleverpunt_beslis(p_id uuid, p_akkoord boolean, p_opmerking text default '')
returns public.vaststellingen language plpgsql security definer set search_path = public as $$
declare v public.vaststellingen; o public.opleveringen; v_naam text;
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  select * into v from public.vaststellingen where id = p_id for update;
  if v.id is null or v.oplevering_id is null then raise exception 'Opleverpunt niet gevonden.'; end if;
  select * into o from public.opleveringen where id = v.oplevering_id;
  if o.status not in ('getekend', 'bevestigd') then raise exception 'Punten volg je op na het ondertekenen van de oplevering.'; end if;
  if not public.opl_punt_vast(v.oplevering_id, v.aanvulling) then raise exception 'Maak eerst de aanvulling op met dit nagekomen punt.'; end if;
  select coalesce(nullif(name, ''), email) into v_naam from public.profiles where id = auth.uid();
  if p_akkoord then
    if v.status not in ('open', 'opgelost') then raise exception 'Dit punt is al %.', lower(public.opl_status_label(v.status, v.gestart_op)); end if;
    update public.vaststellingen set status = 'gecontroleerd', afgesloten_op = now(), afgesloten_door = auth.uid(),
           opgelost_op = coalesce(opgelost_op, now()), opgelost_door = coalesce(opgelost_door, auth.uid()),
           opmerking = case when length(btrim(coalesce(p_opmerking, ''))) >= 2 then public.werfpunt_regel(opmerking, 'BROS (' || coalesce(v_naam, 'team') || ')', 'Afgewerkt: ' || btrim(p_opmerking)) else opmerking end,
           updated_at = now()
     where id = p_id returning * into v;
  else
    if v.status <> 'opgelost' then raise exception 'Enkel een punt dat klaar gemeld is, kan je terugzetten.'; end if;
    if length(btrim(coalesce(p_opmerking, ''))) < 3 then raise exception 'Schrijf voor de uitvoerder wat er nog niet in orde is.'; end if;
    update public.vaststellingen set status = 'open', opgelost_op = null, opgelost_door = null, gestart_op = null,
           teruggezet = teruggezet + 1, teruggezet_op = now(),
           opmerking = public.werfpunt_regel(opmerking, 'BROS (' || coalesce(v_naam, 'team') || ')', 'Teruggezet: ' || btrim(p_opmerking)), updated_at = now()
     where id = p_id returning * into v;
  end if;
  return v;
end $$;

-- de uitvoerder (aannemer, arbeider of iemand van het team) start met een punt: "In uitvoering"
create or replace function public.opleverpunt_gestart(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.vaststellingen;
begin
  select * into v from public.vaststellingen where id = p_id for update;
  if v.id is null or v.oplevering_id is null then raise exception 'Opleverpunt niet gevonden.'; end if;
  if not (public.is_intern()
          or (public.is_aannemer() and v.contact_id in (select public.mijn_contacten()) and v.project_id in (select public.aannemer_projecten()))
          or (public.is_arbeider() and v.assignee = auth.uid())) then raise exception 'Dit punt is niet aan jou toegewezen.'; end if;
  if not public.opl_punt_zichtbaar(v.oplevering_id, v.aanvulling) then raise exception 'Dit punt is nog niet vrijgegeven.'; end if;
  if v.status <> 'open' then raise exception 'Dit punt staat niet meer open.'; end if;
  if v.gestart_op is null then update public.vaststellingen set gestart_op = now(), updated_at = now() where id = p_id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- alle punten afgewerkt: de oplevering bevestigen (daarna maakt het Planbord de bevestiging met de vrijgave van de inhouding)
create or replace function public.oplevering_bevestigen(p_id uuid)
returns public.opleveringen language plpgsql security definer set search_path = public as $$
declare o public.opleveringen; n int; inh numeric; lead uuid; fase int;
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  select * into o from public.opleveringen where id = p_id for update;
  if o.id is null then raise exception 'Oplevering niet gevonden.'; end if;
  if o.status <> 'getekend' then raise exception 'Enkel een ondertekende oplevering die nog niet bevestigd is, kan je bevestigen.'; end if;
  if o.besluit <> 'met' then raise exception 'Enkel een oplevering met opmerkingen krijgt een bevestiging.'; end if;
  if coalesce(o.klant_teken->>'wijze', '') = 'geweigerd' then raise exception 'De klant tekende dit PV niet: regel eerst de oplevering.'; end if;
  select count(*) into n from public.vaststellingen where oplevering_id = o.id and status not in ('gecontroleerd', 'vervallen');
  if n > 0 then raise exception 'Er staan nog % punt(en) open.', n; end if;
  if exists (select 1 from public.vaststellingen where oplevering_id = o.id and aanvulling > 0 and not public.opl_punt_vast(o.id, aanvulling)) then
    raise exception 'Er zijn nagekomen punten die nog niet in een aanvulling staan.';
  end if;
  update public.opleveringen set status = 'bevestigd', bevestigd_op = now() where id = p_id returning * into o;
  inh := coalesce((o.betaling->>'inhouding')::numeric, 0);
  if inh > 0 then   -- voorstel in Facturatie: een taak voor de projectverantwoordelijke (niets automatisch gefactureerd)
    select p.lead, p.fase_nr into lead, fase from public.projecten p where p.id = o.project_id;
    insert into public.taken (project_id, titel, fase_nr, assignee, status, start, eind, uren_gepland, notitie, volgorde)
    values (o.project_id, 'Inhouding € ' || replace(to_char(inh, 'FM999999990.00'), '.', ',') || ' vrijgeven en factureren (oplevering O' || o.nr || ')', fase, lead, 'todo', null, current_date + 7, 0,
            'Alle opleverpunten zijn afgewerkt. Afspraak voor de rest: ' || coalesce(nullif(o.betaling->>'rest', ''), '—'), 9900);
  end if;
  return o;
end $$;

-- ---------- 7. klantenportaal en aannemersportaal ----------
create or replace view public.klant_opleveringen as
  select o.id, o.project_id, o.nr, o.omvang, o.omvang_tekst, o.datum, o.uur, o.aanwezigen, o.besluit, o.uitstel_reden, o.nieuwe_datum, o.vorige_id, o.breyne,
         o.betaling, o.status, o.getekend_op, o.bevestigd_op,
         case when o.klant_teken is null then null else o.klant_teken - 'png' - 'agent' - 'door' end as klant_teken,
         o.bros_teken->>'naam' as bros_naam, o.bros_teken->>'hoedanigheid' as bros_hoedanigheid
  from public.opleveringen o
  where o.status <> 'concept' and o.project_id in (select public.klant_projecten());
create or replace view public.klant_oplevering_documenten as
  select d.id, d.oplevering_id, d.project_id, d.soort, d.nr, d.pad, d.sha256, d.created_at, d.ontvangen_op, d.ontvangen_naam
  from public.oplevering_documenten d
  where d.project_id in (select public.klant_projecten());
create or replace view public.klant_opleverpunten as
  select v.id, v.oplevering_id, v.project_id, v.opl_nr, v.aanvulling, v.titel, v.omschrijving, v.ruimte, v.status, v.gestart_op, v.deadline, v.fotos,
         case when v.status = 'gecontroleerd' then v.opgelost_fotos else '[]'::jsonb end as opgelost_fotos, v.afgesloten_op,
         coalesce((select c.naam from public.contacten c where c.id = v.contact_id), (select p.name from public.profiles p where p.id = v.assignee), '') as uitvoerder,
         v.updated_at
  from public.vaststellingen v
  where v.oplevering_id is not null and v.project_id in (select public.klant_projecten()) and public.opl_punt_zichtbaar(v.oplevering_id, v.aanvulling);

-- aannemer: zelfde kolommen als script 044, nieuwe achteraan; een opleverpunt pas na het ondertekenen (of in zijn aanvulling)
create or replace view public.aan_vaststellingen as
  select v.id, v.project_id, v.bezoek_id, v.nr, v.titel, v.omschrijving, v.ruimte, v.lot, v.contact_id, v.prioriteit, v.deadline, v.status,
         v.fotos, v.opgelost_op, v.opgelost_fotos, v.opmerking, v.plan_id, v.plan_x, v.plan_y, v.created_at, v.updated_at,
         (select datum from public.werfbezoeken b where b.id = v.bezoek_id) as bezoek_datum,
         v.te_beoordelen, (v.gemeld_door_aannemer is not null and v.gemeld_door_aannemer in (select public.mijn_contacten())) as door_mij,
         case when v.gemeld_door_aannemer in (select public.mijn_contacten()) then v.bros_antwoord else '' end as bros_antwoord,
         case when v.gemeld_door_aannemer in (select public.mijn_contacten()) then v.beantwoord_op end as beantwoord_op,
         case when v.gemeld_door_aannemer in (select public.mijn_contacten()) then coalesce((select name from public.profiles p where p.id = v.beantwoord_door), '') else '' end as beantwoord_naam,
         (v.contact_id in (select public.mijn_contacten()) and not v.te_beoordelen) as aan_mij,
         (v.oplevering_id is not null) as opleverpunt, v.gestart_op, v.teruggezet
  from public.vaststellingen v
  where v.project_id in (select public.aannemer_projecten())
    and ((v.contact_id in (select public.mijn_contacten()) and not v.te_beoordelen)
         or v.gemeld_door_aannemer in (select public.mijn_contacten()))
    and public.opl_punt_zichtbaar(v.oplevering_id, v.aanvulling);

revoke all on public.klant_opleveringen, public.klant_oplevering_documenten, public.klant_opleverpunten, public.aan_vaststellingen from anon;
grant select on public.klant_opleveringen, public.klant_oplevering_documenten, public.klant_opleverpunten, public.aan_vaststellingen to authenticated;

-- ---------- 8. opslag 'opleveringen' (privé): enkel toevoegen, nooit overschrijven of verwijderen ----------
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('opleveringen', 'opleveringen', false) on conflict (id) do update set public = false;
    if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
      update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['application/pdf'] where id = 'opleveringen';
    end if;
    execute 'drop policy if exists opleveringen_insert on storage.objects';
    execute 'drop policy if exists opleveringen_read on storage.objects';
    execute $p$create policy opleveringen_insert on storage.objects for insert to authenticated with check (
      bucket_id = 'opleveringen' and public.is_intern() and lower(name) like '%.pdf' and split_part(name, '/', 3) <> '' and split_part(name, '/', 4) = '' and name !~ '\.\.')$p$;
    execute $p$create policy opleveringen_read on storage.objects for select to authenticated using (
      bucket_id = 'opleveringen' and (public.is_intern() or split_part(name, '/', 1) in (select x::text from public.klant_projecten() x)))$p$;
  end if;
end $$;

-- ---------- 9. vaste teksten (aanpasbaar in het Planbord; nog te laten nakijken door de advocaat) ----------
insert into public.instellingen (key, value) values ('oplevering', jsonb_build_object(
  'concept', true,
  'zonder', 'De partijen stellen vast dat de werken voltooid zijn. De opdrachtgever aanvaardt ze voorlopig, zonder opmerkingen. Deze voorlopige oplevering geldt niet als aanvaarding van verborgen gebreken. De definitieve oplevering volgt na afloop van de termijn van {termijn} maanden.',
  'met', 'De partijen stellen vast dat de werken voltooid zijn. De opdrachtgever aanvaardt ze voorlopig, onder voorbehoud van de opmerkingen in dit proces-verbaal. BROS laat elk punt herstellen binnen de vermelde termijn. Deze voorlopige oplevering geldt niet als aanvaarding van verborgen gebreken. De definitieve oplevering volgt na afloop van de termijn van {termijn} maanden.',
  'uitstel', 'De partijen stellen vast dat de werken op deze datum niet voorlopig opgeleverd kunnen worden, om de reden hieronder. De oplevering wordt uitgesteld tot de nieuwe datum. Dit proces-verbaal geldt niet als oplevering of aanvaarding van de werken.',
  'deel', 'Deze oplevering betreft enkel het deel van de werken dat hieronder omschreven is. De andere werken worden later opgeleverd.',
  'breyne', 'Op deze opdracht is de Woningbouwwet (Wet Breyne) van toepassing. De definitieve oplevering vindt ten vroegste één jaar na deze voorlopige oplevering plaats.',
  'mandaat', 'Wie tekent voor de opdrachtgever, verklaart te handelen in naam en voor rekening van alle opdrachtgevers.',
  'betaling', 'Het saldo is betaalbaar volgens de afspraak hieronder. Het ingehouden bedrag wordt betaald zodra de gekoppelde punten afgewerkt zijn en BROS dat schriftelijk bevestigd heeft.',
  'weigering', 'De opdrachtgever weigerde dit proces-verbaal te ondertekenen, om de reden hierboven. BROS bezorgt het proces-verbaal aan de opdrachtgever.',
  'inhouding_max_pct', 10))
on conflict (key) do nothing;

-- ---------- 10. live bijwerken en rechten ----------
do $$ declare t text; begin
  foreach t in array array['opleveringen', 'oplevering_documenten'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    execute format('drop trigger if exists pb_wijz on public.%I', t);
    execute format('create trigger pb_wijz after insert or update or delete on public.%I for each row execute function public.pb_wijziging(%L, %L)', t, t, 'id');
    execute format('drop trigger if exists %I on public.%I', t || '_portaal_ping', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.portaal_ping(%L)', t || '_portaal_ping', t, 'project_id');
  end loop;
end $$;

do $$ begin
  revoke all on function public.opl_nummer(), public.opl_punt_voor(), public.opl_punt_na(), public.opl_voor(), public.opl_na(), public.opl_doc_voor(), public.opl_doc_na() from public, anon, authenticated;
  revoke all on function public.opl_log(uuid, uuid, uuid, text, text), public.opl_hdr(), public.opl_teken_ok(jsonb, text) from public, anon, authenticated;
  revoke all on function public.opl_punt_vast(uuid, int), public.opl_punt_zichtbaar(uuid, int), public.opl_status_label(text, timestamptz) from public, anon;
  grant execute on function public.opl_punt_vast(uuid, int), public.opl_punt_zichtbaar(uuid, int), public.opl_status_label(text, timestamptz) to authenticated;   -- nodig in de views
  revoke all on function public.vaststelling_taak(), public.taak_vaststelling() from public, anon, authenticated;
  revoke all on function public.oplevering_ondertekenen(uuid, text, jsonb, jsonb, jsonb, text), public.oplevering_klant_akkoord(uuid, text, text), public.oplevering_doc_ontvangen(uuid, text),
                         public.opleverpunt_beslis(uuid, boolean, text), public.opleverpunt_gestart(uuid), public.oplevering_bevestigen(uuid) from public, anon;
  grant execute on function public.oplevering_ondertekenen(uuid, text, jsonb, jsonb, jsonb, text), public.oplevering_klant_akkoord(uuid, text, text), public.oplevering_doc_ontvangen(uuid, text),
                         public.opleverpunt_beslis(uuid, boolean, text), public.opleverpunt_gestart(uuid), public.oplevering_bevestigen(uuid) to authenticated;   -- de functies controleren zelf de rol
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(74, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 3 | 5 | 4 | 74 terug (tabellen, nieuwe kolommen bij de werfpunten, portaal-views, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('opleveringen', 'oplevering_documenten', 'oplevering_log') and table_type = 'BASE TABLE')::int as tabellen,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'vaststellingen' and column_name in ('oplevering_id', 'opl_nr', 'aanvulling', 'gestart_op', 'teruggezet'))::int as kolommen,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name in ('klant_opleveringen', 'klant_oplevering_documenten', 'klant_opleverpunten') and column_name = 'id')::int
         + (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'aan_vaststellingen' and column_name = 'opleverpunt')::int as views,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
