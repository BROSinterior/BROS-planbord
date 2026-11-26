-- =====================================================================
--  BROS Planbord — databasescript 072: grondplannen per verdieping in de A3-presentatie (v1.81)
--  Bij Renders van een project laadt het team per verdieping één grondplan op (pdf of afbeelding): render_beelden
--  soort 'grondplan', kolom verdieping, in de opslag 'renders' onder <project>/grondplan/<bestand>. Een nieuw plan voor
--  dezelfde verdieping vervangt het vorige. Een A3-presentatie met de optie "Grondplannen per verdieping" legt de plannen
--  vast (grondplan_ids) en de verwerkingscomputer ordent dan per verdieping (-1, 0, +1 …): grondplan, stalenborden,
--  renders. Er wordt nooit een beeld gegenereerd (geen kosten).
--  Vereist schema 71. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 71 then
    raise exception 'Voer eerst de scripts tot en met 071 uit.';
  end if;
end $$;

-- ---------- 1. grondplan als soort beeld, met de verdieping ----------
alter table public.render_beelden add column if not exists verdieping text not null default '';
alter table public.render_beelden drop constraint if exists render_beelden_soort_check;
alter table public.render_beelden add constraint render_beelden_soort_check check (soort in ('ontwerp', 'sfeer', 'render', 'stalenbord', 'achtergrond', 'eigen', 'grondplan'));
create unique index if not exists render_beelden_grondplan_uq on public.render_beelden (project_id, lower(trim(verdieping))) where soort = 'grondplan';

alter table public.render_presentaties add column if not exists grondplannen boolean not null default false;
alter table public.render_presentaties add column if not exists grondplan_ids uuid[] not null default '{}';
alter table public.render_presentaties drop constraint if exists render_presentaties_grondplannen;
alter table public.render_presentaties add constraint render_presentaties_grondplannen check (cardinality(grondplan_ids) <= 12);

-- ---------- 2. opslag: het team mag ook onder <project>/grondplan/ opladen (en een niet-geregistreerd bestand weer weghalen) ----------
create or replace function public.rd_bestand_weg_ok(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_intern() and split_part(p_name, '/', 2) in ('ontwerp', 'sfeer', 'achtergrond', 'eigen', 'grondplan') and not exists (select 1 from public.render_beelden b where b.pad = p_name)
$$;
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    execute 'drop policy if exists renders_insert on storage.objects';
    execute $p$create policy renders_insert on storage.objects for insert to authenticated with check (
      bucket_id = 'renders' and split_part(name, '/', 4) = '' and (
        (split_part(name, '/', 2) in ('ontwerp', 'sfeer', 'achtergrond', 'eigen', 'grondplan') and public.rd_project_ok(public.rd_pad_project(name)))
        or (split_part(name, '/', 2) in ('render', 'stalenbord', 'presentatie') and public.rd_job_pad_ok(name))))$p$;
  end if;
end $$;

-- ---------- 3. grondplan registreren (na het opladen naar renders/<project>/grondplan/…) — vervangt het plan van die verdieping ----------
-- Geeft het nieuwe beeld terug en, in het veld 'vorig_pad', het pad van het vervangen bestand (het Planbord haalt dat weg).
create or replace function public.render_grondplan_bewaar(p_project uuid, p_pad text, p_naam text, p_mime text, p_grootte bigint, p_sha256 text,
                                                          p_breedte int, p_hoogte int, p_verdieping text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.render_beelden; oud public.render_beelden; v_verd text := left(trim(coalesce(p_verdieping, '')), 60);
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  if not exists (select 1 from public.projecten where id = p_project) then raise exception 'Project niet gevonden.'; end if;
  if v_verd = '' then raise exception 'Kies de verdieping.'; end if;
  if coalesce(p_pad, '') not like p_project::text || '/grondplan/%' or split_part(p_pad, '/', 4) <> '' then raise exception 'Ongeldig pad voor het plan.'; end if;
  if p_mime not in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp') then raise exception 'Enkel PDF, PNG, JPEG of WebP.'; end if;
  if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'Plan zonder controlegetal.'; end if;
  if not public.rd_object_ok(p_pad, p_grootte) then raise exception 'Het plan staat (nog) niet volledig in de opslag. Probeer opnieuw.'; end if;
  select * into b from public.render_beelden where pad = p_pad;
  if b.id is not null then return to_jsonb(b) || jsonb_build_object('vorig_pad', null); end if;   -- dezelfde upload opnieuw bevestigd
  select * into oud from public.render_beelden where project_id = p_project and soort = 'grondplan' and lower(trim(verdieping)) = lower(v_verd) for update;
  if oud.id is not null then delete from public.render_beelden where id = oud.id; end if;
  insert into public.render_beelden (project_id, soort, verdieping, naam, pad, mime, grootte, breedte, hoogte, sha256)
  values (p_project, 'grondplan', v_verd, left(coalesce(nullif(trim(p_naam), ''), 'grondplan'), 200), p_pad, p_mime, p_grootte, p_breedte, p_hoogte, p_sha256)
  returning * into b;
  return to_jsonb(b) || jsonb_build_object('vorig_pad', oud.pad);
end $$;

-- grondplan verwijderen (een presentatie in de wachtrij die het plan gebruikt, blijft het bestand nodig hebben)
create or replace function public.render_grondplan_weg(p_beeld uuid)
returns text language plpgsql security definer set search_path = public as $$
declare b public.render_beelden;
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  select * into b from public.render_beelden where id = p_beeld and soort = 'grondplan';
  if b.id is null then raise exception 'Plan niet gevonden.'; end if;
  if exists (select 1 from public.render_presentaties r where r.status in ('wachtrij', 'bezig') and b.id = any(r.grondplan_ids)) then
    raise exception 'Dit plan zit in een presentatie die nog gemaakt wordt. Wacht tot ze klaar is.'; end if;
  delete from public.render_beelden where id = b.id;
  return b.pad;
end $$;

-- ---------- 4. presentatie: optie "Grondplannen per verdieping" (zelfde regels als render_presentatie_maak uit script 063, + de plannen) ----------
-- Een aparte naam: zo blijft render_presentatie_maak (script 063) ongewijzigd en kan dat script opnieuw uitgevoerd worden
-- zonder twee functies met dezelfde naam (dan kan de databank niet kiezen).
create or replace function public.render_presentatie_nieuw(p_project uuid, p_klant text, p_versie text, p_datum date, p_liggend boolean, p_render_ids uuid[],
                                                          p_stalenborden boolean default false, p_grondplannen boolean default false)
returns public.render_presentaties language plpgsql security definer set search_path = public as $$
declare r public.render_presentaties; sb uuid[] := '{}'; gp uuid[] := '{}';
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  if length(trim(coalesce(p_klant, ''))) = 0 or length(p_klant) > 100 then raise exception 'Vul de klantnaam in (max. 100 tekens).'; end if;
  if length(trim(coalesce(p_versie, ''))) = 0 or length(p_versie) > 40 then raise exception 'Vul de ontwerpversie in (max. 40 tekens).'; end if;
  if p_datum is null then raise exception 'Kies een datum.'; end if;
  if coalesce(cardinality(p_render_ids), 0) = 0 or cardinality(p_render_ids) > 40 then raise exception 'Kies 1 tot 40 beelden.'; end if;
  if (select count(distinct x) from unnest(p_render_ids) x) <> cardinality(p_render_ids) then raise exception 'Elk beeld maar één keer.'; end if;
  if exists (select 1 from unnest(p_render_ids) x where not exists (select 1 from public.render_beelden b where b.id = x and b.project_id = p_project and b.soort in ('render', 'ontwerp', 'eigen'))) then
    raise exception 'Kies enkel renders, ontwerpen of eigen beelden van dit project.'; end if;
  if coalesce(p_stalenborden, false) then
    -- per ruimte van de gekozen beelden (volgorde van eerste voorkomen) de nu geselecteerde stalenbordversie — vastgelegd
    select coalesce(array_agg(s.id order by k.eerste), '{}') into sb
    from (select lower(trim(b.ruimte)) as sleutel, min(array_position(p_render_ids, b.id)) as eerste
          from public.render_beelden b where b.id = any(p_render_ids) and trim(b.ruimte) <> '' group by 1) k
    join public.render_beelden s on s.project_id = p_project and s.soort = 'stalenbord' and s.geselecteerd and lower(trim(s.ruimte)) = k.sleutel;
  end if;
  if coalesce(p_grondplannen, false) then
    select coalesce(array_agg(b.id order by b.verdieping), '{}') into gp from public.render_beelden b where b.project_id = p_project and b.soort = 'grondplan';
    if cardinality(gp) = 0 then raise exception 'Er zijn nog geen grondplannen opgeladen voor dit project.'; end if;
  end if;
  insert into public.render_presentaties (project_id, klant, versie, datum, liggend, render_ids, stalenborden, stalenbord_ids, grondplannen, grondplan_ids)
  values (p_project, trim(p_klant), trim(p_versie), p_datum, coalesce(p_liggend, false), p_render_ids, coalesce(p_stalenborden, false), sb,
          coalesce(p_grondplannen, false), gp) returning * into r;
  return r;
end $$;

-- ---------- 5. de verwerkingscomputer: plannen en de verdieping van elke ruimte mee (zelfde definitie als script 056, + 1.81) ----------
create or replace function public.presentatie_claim(p_naam text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.render_presentaties; p public.projecten; r record;
begin
  if not public.is_verwerker() then raise exception 'Geen verwerkingscomputer.'; end if;
  for r in select * from public.render_presentaties where status = 'bezig' and lease_tot < now() for update skip locked loop
    update public.render_presentaties set status = case when r.pogingen >= r.max_pogingen then 'mislukt' else 'wachtrij' end, worker = null, worker_user = null, lease_tot = null,
           fout = case when r.pogingen >= r.max_pogingen then 'De presentatie werd ' || r.pogingen || ' keer onderbroken. Probeer opnieuw.' else 'Onderbroken — wordt hervat.' end where id = r.id;
  end loop;
  -- stalenborden enkel naar een verwerkingscomputer die het paginatype kent (1.60+), grondplannen enkel naar 1.81+
  select * into o from public.render_presentaties x where x.status = 'wachtrij'
    and (cardinality(x.stalenbord_ids) = 0 or exists (select 1 from public.verwerker_status v where v.naam = left(p_naam, 60) and v.user_id = auth.uid() and v.info->>'stalenborden' = 'true'))
    and (cardinality(x.grondplan_ids) = 0 or exists (select 1 from public.verwerker_status v where v.naam = left(p_naam, 60) and v.user_id = auth.uid() and v.info->>'grondplannen' = 'true'))
    order by x.created_at limit 1 for update skip locked;
  if o.id is null then return null; end if;
  update public.render_presentaties set status = 'bezig', worker = left(p_naam, 60), worker_user = auth.uid(), claim = gen_random_uuid(), lease_tot = now() + interval '10 minutes',
         pogingen = pogingen + 1, fout = '' where id = o.id returning * into o;
  select * into p from public.projecten where id = o.project_id;
  return jsonb_build_object(
    'job', jsonb_build_object('id', o.id, 'claim', o.claim, 'soort', 'presentatie', 'poging', o.pogingen),
    'presentatie', jsonb_build_object('id', o.id, 'klant', o.klant, 'versie', o.versie, 'datum', o.datum, 'liggend', o.liggend, 'stalenborden', o.stalenborden, 'grondplannen', o.grondplannen),
    'beelden', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'pad', b.pad, 'mime', b.mime, 'sha256', b.sha256, 'ruimte', b.ruimte) order by array_position(o.render_ids, b.id))
                         from public.render_beelden b where b.id = any(o.render_ids) and b.project_id = o.project_id), '[]'::jsonb),
    'stalenborden', case when o.stalenborden then coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'pad', b.pad, 'mime', b.mime, 'sha256', b.sha256, 'ruimte', b.ruimte, 'versie', b.versie,
                                            'legende', coalesce(x.legende, true), 'materialen', coalesce(x.materialen, '[]'::jsonb)) order by array_position(o.stalenbord_ids, b.id))
        from public.render_beelden b left join public.render_opdrachten x on x.id = b.opdracht_id
        where b.id = any(o.stalenbord_ids) and b.project_id = o.project_id and b.soort = 'stalenbord'), '[]'::jsonb) else '[]'::jsonb end,
    'grondplannen', case when o.grondplannen then coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'pad', b.pad, 'mime', b.mime, 'sha256', b.sha256, 'verdieping', b.verdieping) order by array_position(o.grondplan_ids, b.id))
        from public.render_beelden b where b.id = any(o.grondplan_ids) and b.project_id = o.project_id and b.soort = 'grondplan'), '[]'::jsonb) else '[]'::jsonb end,
    'ruimtes', coalesce((select jsonb_agg(jsonb_build_object('naam', rr.naam, 'verdieping', rr.verdieping)) from public.render_ruimtes rr where rr.project_id = o.project_id), '[]'::jsonb),
    'project', jsonb_build_object('id', p.id, 'nummer', p.nummer, 'klant', p.klant, 'naam', p.naam, 'drive', coalesce(p.drive_folder_id, '') <> ''));
end $$;

-- ---------- rechten (bewust geen rechten_herstellen(), zie script 060) ----------
do $$ declare f text; begin
  foreach f in array array['render_grondplan_bewaar(uuid, text, text, text, bigint, text, integer, integer, text)', 'render_grondplan_weg(uuid)',
                           'render_presentatie_nieuw(uuid, text, text, date, boolean, uuid[], boolean, boolean)', 'rd_bestand_weg_ok(text)', 'presentatie_claim(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';   -- de functies controleren zelf de rol
  end loop;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(72, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 2 | 3 | 72 terug (soort 'grondplan' toegelaten, kolommen grondplannen + grondplan_ids, de drie nieuwe functies, schemaversie)
select (select count(*) from pg_constraint where conname = 'render_beelden_soort_check' and pg_get_constraintdef(oid) like '%grondplan%')::int as soort,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'render_presentaties' and column_name in ('grondplannen', 'grondplan_ids'))::int as kolommen,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('render_grondplan_bewaar', 'render_grondplan_weg', 'render_presentatie_nieuw'))::int as functies,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
