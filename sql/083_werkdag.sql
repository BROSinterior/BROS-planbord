-- =====================================================================
--  BROS Planbord — databasescript 083: werkdag van de arbeider, betaalwijzen, vennootschappen (v1.95)
--  - vennootschappen: BROS en BIGr (aannemingsvennootschap). Elke arbeider valt onder één vennootschap; zijn goedgekeurde
--    uitgaven gaan naar de Yuki-inbox van die vennootschap. De inbox vul je in het Planbord in (Meer ▾ › Arbeiders).
--  - profiles: vennootschap en agenda_email (het Google-adres waarmee de arbeider de agenda "BROS - uitvoeringen" ziet).
--    Enkel een beheerder wijzigt ze.
--  - kastickets: zeven betaalwijzen (op rekening, overschrijving, bankkaart, kredietkaart, tankkaart, contant uit de kas
--    — telkens van de vennootschap — en privé). Enkel privé is "terug te betalen". De vennootschap wordt bij het indienen vastgelegd.
--  - werk_uren: soort 'werk' of 'rijtijd' (rijtijd per project, komt na goedkeuring in Uren met "Rijtijd").
--  - werk_dagen: per arbeider per dag de kilometers, een opmerking en "dag afgesloten". De herinnering (agenda 17:30,
--    mail 20:00) stopt zodra de dag afgesloten is.
--  - taken: uitvoering_event_id / uitvoering_hash — het Drive-script zet de taken van arbeiders in de agenda.
--  Vereist schema 82. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 82 then
    raise exception 'Voer eerst de scripts tot en met 082 uit.';
  end if;
end $$;

-- ---------- 1. vennootschappen ----------
create table if not exists public.vennootschappen (
  code        text primary key check (code ~ '^[a-z0-9_]{2,20}$'),
  naam        text not null check (length(trim(naam)) between 2 and 80),
  yuki_inbox  text not null default '' check (yuki_inbox = '' or yuki_inbox ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  actief      boolean not null default true,
  volgorde    int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- BROS: leeg = de Yuki-inbox van het Drive-script (scripteigenschap YUKI_INBOX). BIGr: inbox in te vullen in het Planbord.
insert into public.vennootschappen (code, naam, volgorde) values ('bros', 'BROS', 1), ('bigr', 'BIGr', 2) on conflict (code) do nothing;
alter table public.vennootschappen enable row level security;
drop policy if exists vn_lezen on public.vennootschappen;
create policy vn_lezen on public.vennootschappen for select to authenticated using ((select public.is_intern()));
drop policy if exists vn_beheer on public.vennootschappen;
create policy vn_beheer on public.vennootschappen for update to authenticated using ((select public.is_beheer())) with check ((select public.is_beheer()));
revoke all on public.vennootschappen from anon;
revoke insert, delete on public.vennootschappen from authenticated;
grant select, update on public.vennootschappen to authenticated;

-- ---------- 2. profiel van de arbeider ----------
alter table public.profiles add column if not exists vennootschap text not null default 'bros';
alter table public.profiles add column if not exists agenda_email text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_vennootschap_fk') then
    alter table public.profiles add constraint profiles_vennootschap_fk foreign key (vennootschap) references public.vennootschappen(code) on update cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_agenda_email_check') then
    alter table public.profiles add constraint profiles_agenda_email_check check (agenda_email = '' or agenda_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
  end if;
end $$;
-- script 022 + 083: rol, actief, e-mail, vennootschap en agenda-adres enkel door beheer
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_beheer()
     and (new.role, new.active, new.email, new.vennootschap, new.agenda_email) is distinct from (old.role, old.active, old.email, old.vennootschap, old.agenda_email) then
    raise exception 'Alleen een beheerder mag rol, actief, e-mail of vennootschap van een profiel wijzigen.';
  end if;
  return new;
end $$;

-- ---------- 3. kastickets: betaalwijzen en vennootschap ----------
alter table public.kastickets drop constraint if exists kastickets_betaald_check;
alter table public.kastickets add constraint kastickets_betaald_check
  check (betaald in ('op_rekening', 'overschrijving', 'bankkaart', 'kredietkaart', 'tankkaart', 'kas', 'prive', 'bros_kaart'));   -- bros_kaart: tickets van vóór 1.95
alter table public.kastickets add column if not exists vennootschap text references public.vennootschappen(code) on update cascade;
update public.kastickets set vennootschap = 'bros' where vennootschap is null;
create index if not exists kastickets_user_datum_idx on public.kastickets (user_id, datum);

create or replace function public.kasticket_indienen(p_datum date, p_bedrag numeric, p_betaald text, p_fotos jsonb, p_winkel text default '', p_omschrijving text default '', p_project uuid default null)
returns public.kastickets language plpgsql security definer set search_path = public as $$
declare k public.kastickets; f jsonb; v_vn text;
begin
  if not (public.is_arbeider() or public.is_intern()) then raise exception 'Geen toegang.'; end if;
  if p_datum is null or p_datum > current_date then raise exception 'Kies de datum van het ticket.'; end if;
  if p_bedrag is null or p_bedrag <= 0 or p_bedrag > 10000 then raise exception 'Vul het bedrag in (incl. btw).'; end if;
  if p_betaald is null or p_betaald not in ('op_rekening', 'overschrijving', 'bankkaart', 'kredietkaart', 'tankkaart', 'kas', 'prive', 'bros_kaart') then raise exception 'Duid aan hoe je betaalde.'; end if;
  if jsonb_typeof(p_fotos) <> 'array' or jsonb_array_length(p_fotos) < 1 or jsonb_array_length(p_fotos) > 4 then raise exception 'Voeg een foto van het ticket toe (max. 4).'; end if;
  for f in select * from jsonb_array_elements(p_fotos) loop
    if coalesce(f->>'path', '') not like auth.uid()::text || '/%' or (f->>'path') ~ '\.\.' or split_part(f->>'path', '/', 3) <> '' then raise exception 'Ongeldige foto.'; end if;
  end loop;
  if p_project is not null and not (p_project in (select public.arbeider_projecten()) or public.is_intern()) then raise exception 'Kies een van je projecten.'; end if;
  if (select count(*) from public.kastickets where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'Te veel tickets op één dag.'; end if;
  select coalesce(vennootschap, 'bros') into v_vn from public.profiles where id = auth.uid();
  insert into public.kastickets (user_id, project_id, datum, winkel, omschrijving, bedrag, betaald, fotos, vennootschap)
  values (auth.uid(), p_project, p_datum, left(trim(coalesce(p_winkel, '')), 120), left(trim(coalesce(p_omschrijving, '')), 1000), round(p_bedrag, 2), p_betaald,
          (select jsonb_agg(jsonb_build_object('path', x->>'path')) from jsonb_array_elements(p_fotos) x), coalesce(v_vn, 'bros'))
  returning * into k;
  return k;
end $$;
revoke all on function public.kasticket_indienen(date, numeric, text, jsonb, text, text, uuid) from public, anon;
grant execute on function public.kasticket_indienen(date, numeric, text, jsonb, text, text, uuid) to authenticated;

-- ---------- 4. uren: werk of rijtijd ----------
alter table public.werk_uren add column if not exists soort text not null default 'werk';
alter table public.werk_uren drop constraint if exists werk_uren_soort_check;
alter table public.werk_uren add constraint werk_uren_soort_check check (soort in ('werk', 'rijtijd'));

drop function if exists public.werk_uren_indienen(uuid, date, numeric, text, time, time, uuid, boolean, uuid);
create or replace function public.werk_uren_indienen(p_taak uuid, p_datum date, p_uren numeric, p_opmerking text default '', p_van time default null, p_tot time default null,
                                                     p_project uuid default null, p_klaar boolean default false, p_id uuid default null, p_soort text default 'werk')
returns public.werk_uren language plpgsql security definer set search_path = public as $$
declare t public.taken; w public.werk_uren; v_project uuid; v_soort text := coalesce(nullif(p_soort, ''), 'werk'); v_taak uuid := p_taak;
begin
  if not public.is_arbeider() then raise exception 'Enkel een arbeider dient zo uren in.'; end if;
  if v_soort not in ('werk', 'rijtijd') then raise exception 'Onbekende soort uren.'; end if;
  if p_datum is null or p_datum > current_date then raise exception 'Kies een datum (vandaag of vroeger).'; end if;
  if p_datum < current_date - 62 then raise exception 'Uren van meer dan twee maanden geleden geef je door aan BROS.'; end if;
  if p_uren is null or p_uren <= 0 or p_uren > 24 then raise exception 'Vul het aantal uren in (tussen 0 en 24).'; end if;
  if v_soort = 'rijtijd' then
    if p_uren > 12 then raise exception 'Rijtijd: hooguit 12 uur op een dag.'; end if;
    v_taak := null;   -- rijtijd hoort bij een project, niet bij een taak
  end if;
  if v_taak is not null then
    select * into t from public.taken where id = v_taak;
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
    update public.werk_uren set taak_id = v_taak, project_id = v_project, datum = p_datum, uren = round(p_uren, 2), tijd_van = p_van, tijd_tot = p_tot,
           opmerking = left(trim(coalesce(p_opmerking, '')), 1000), taak_klaar = coalesce(p_klaar, false) and v_soort = 'werk', status = 'ingediend', updated_at = now(),
           reden = '', beoordeeld_door = null, beoordeeld_op = null, soort = v_soort,
           gepland = case when v_taak is not null then t.uren_gepland end
     where id = p_id returning * into w;
    return w;
  end if;
  if (select count(*) from public.werk_uren where user_id = auth.uid() and created_at > now() - interval '1 day') >= 60 then raise exception 'Te veel regels op één dag — neem contact op met BROS.'; end if;
  insert into public.werk_uren (user_id, project_id, taak_id, datum, uren, gepland, tijd_van, tijd_tot, opmerking, taak_klaar, soort)
  values (auth.uid(), v_project, v_taak, p_datum, round(p_uren, 2), case when v_taak is not null then t.uren_gepland end, p_van, p_tot, left(trim(coalesce(p_opmerking, '')), 1000),
          coalesce(p_klaar, false) and v_soort = 'werk', v_soort)
  returning * into w;
  return w;
end $$;

-- BROS keurt goed: rijtijd komt in Uren met "Rijtijd" vooraan in de notitie
create or replace function public.werk_uren_beoordeel(p_id uuid, p_ok boolean, p_reden text default '', p_uren numeric default null)
returns public.werk_uren language plpgsql security definer set search_path = public as $$
declare w public.werk_uren; v_uren numeric; v_uid uuid; v_reden text := left(trim(coalesce(p_reden, '')), 1000); v_notitie text;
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
  v_notitie := case when w.soort = 'rijtijd' then trim('Rijtijd ' || trim(w.opmerking)) else trim(w.opmerking) end;
  insert into public.uren (taak_id, project_id, user_id, datum, uren, notitie, tijd_van, tijd_tot)
  values (w.taak_id, w.project_id, w.user_id, w.datum, round(v_uren, 2), left(v_notitie, 500), w.tijd_van, w.tijd_tot)
  returning id into v_uid;
  update public.werk_uren set status = 'goedgekeurd', uren = round(v_uren, 2), reden = v_reden, beoordeeld_door = auth.uid(), beoordeeld_op = now(), uren_id = v_uid, updated_at = now()
   where id = p_id returning * into w;
  if w.taak_klaar and w.taak_id is not null and w.soort = 'werk' then update public.taken set status = 'done', updated_at = now() where id = w.taak_id and status <> 'done'; end if;
  return w;
end $$;
revoke all on function public.werk_uren_indienen(uuid, date, numeric, text, time, time, uuid, boolean, uuid, text), public.werk_uren_beoordeel(uuid, boolean, text, numeric) from public, anon;
grant execute on function public.werk_uren_indienen(uuid, date, numeric, text, time, time, uuid, boolean, uuid, text), public.werk_uren_beoordeel(uuid, boolean, text, numeric) to authenticated;

-- ---------- 5. werkdag: kilometers en "dag afgesloten" ----------
create table if not exists public.werk_dagen (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  datum          date not null,
  km             numeric(7,1) check (km is null or (km >= 0 and km <= 2000)),
  traject        text not null default '',
  opmerking      text not null default '',
  geen_uitgaven  boolean not null default false,
  afgesloten_op  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, datum)
);
create index if not exists werk_dagen_datum_idx on public.werk_dagen (datum);
alter table public.werk_dagen enable row level security;
drop policy if exists wd_intern on public.werk_dagen;
create policy wd_intern on public.werk_dagen for select to authenticated using ((select public.is_intern()));
drop policy if exists wd_eigen on public.werk_dagen;
create policy wd_eigen on public.werk_dagen for select to authenticated using (user_id = auth.uid());
revoke all on public.werk_dagen from anon;
revoke insert, update, delete on public.werk_dagen from authenticated;
grant select on public.werk_dagen to authenticated;   -- schrijven enkel via de functies hieronder

create or replace function public.werkdag_afsluiten(p_datum date, p_km numeric default null, p_traject text default '', p_opmerking text default '', p_geen_uitgaven boolean default false)
returns public.werk_dagen language plpgsql security definer set search_path = public as $$
declare d public.werk_dagen; v_opm text := left(trim(coalesce(p_opmerking, '')), 1000);
begin
  if not public.is_arbeider() then raise exception 'Enkel een arbeider sluit zo een dag af.'; end if;
  if p_datum is null or p_datum > current_date then raise exception 'Kies een dag (vandaag of vroeger).'; end if;
  if p_datum < current_date - 62 then raise exception 'Dagen van meer dan twee maanden geleden geef je door aan BROS.'; end if;
  if p_km is not null and (p_km < 0 or p_km > 2000) then raise exception 'Kilometers: tussen 0 en 2000.'; end if;
  if not exists (select 1 from public.werk_uren where user_id = auth.uid() and datum = p_datum and status <> 'teruggestuurd') and length(v_opm) < 3 then
    raise exception 'Geef eerst je uren in, of schrijf bij opmerking waarom je niet werkte (bv. verlof of ziek).';
  end if;
  if not exists (select 1 from public.kastickets where user_id = auth.uid() and datum = p_datum and status <> 'afgekeurd') and not coalesce(p_geen_uitgaven, false) then
    raise exception 'Voeg je uitgaven toe, of duid aan dat je vandaag geen uitgaven had.';
  end if;
  insert into public.werk_dagen (user_id, datum, km, traject, opmerking, geen_uitgaven, afgesloten_op)
  values (auth.uid(), p_datum, round(p_km, 1), left(trim(coalesce(p_traject, '')), 300), v_opm, coalesce(p_geen_uitgaven, false), now())
  on conflict (user_id, datum) do update set km = excluded.km, traject = excluded.traject, opmerking = excluded.opmerking, geen_uitgaven = excluded.geen_uitgaven,
                                             afgesloten_op = now(), updated_at = now()
  returning * into d;
  return d;
end $$;
create or replace function public.werkdag_heropenen(p_datum date)
returns public.werk_dagen language plpgsql security definer set search_path = public as $$
declare d public.werk_dagen;
begin
  if not public.is_arbeider() then raise exception 'Geen toegang.'; end if;
  update public.werk_dagen set afgesloten_op = null, updated_at = now() where user_id = auth.uid() and datum = p_datum returning * into d;
  if d.user_id is null then raise exception 'Deze dag was niet afgesloten.'; end if;
  return d;
end $$;
revoke all on function public.werkdag_afsluiten(date, numeric, text, text, boolean), public.werkdag_heropenen(date) from public, anon;
grant execute on function public.werkdag_afsluiten(date, numeric, text, text, boolean), public.werkdag_heropenen(date) to authenticated;

-- ---------- 6. taken van arbeiders in de agenda "BROS - uitvoeringen" (Drive-script) ----------
alter table public.taken add column if not exists uitvoering_event_id text;
alter table public.taken add column if not exists uitvoering_hash text;

-- ---------- 7. live bijwerken ----------
do $$ declare t text; k text; begin
  foreach t in array array['werk_dagen', 'vennootschappen'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
    k := case when t = 'werk_dagen' then '*' else 'code' end;
    execute format('drop trigger if exists pb_wijz on public.%I', t);
    execute format('create trigger pb_wijz after insert or update or delete on public.%I for each row execute function public.pb_wijziging(%L, %L)', t, t, k);
  end loop;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(83, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 2 | 8 | 83 terug (nieuwe tabellen, vennootschappen BROS en BIGr, betaalwijzen incl. de oude "kaart BROS", schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('werk_dagen', 'vennootschappen') and table_type = 'BASE TABLE')::int as tabellen,
       (select count(*) from public.vennootschappen where code in ('bros', 'bigr'))::int as vennootschappen,
       (select count(*) from pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''[a-z_]+''', 'g') where c.conname = 'kastickets_betaald_check')::int as betaalwijzen,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
