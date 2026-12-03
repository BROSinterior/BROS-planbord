-- =====================================================================
--  BROS Planbord — databasescript 073: productietekeningen ter goedkeuring aan de klant (v1.84)
--  - goedkeuringen.soort 'productie': één pdf uit de projectmap (Plannen/PRODUCTIETEKENINGEN), bevroren in de private opslag
--    'overeenkomsten' met zijn vingerafdruk (SHA-256), zoals een overeenkomst. Per tekening één goedkeuring.
--  - De klant keurt goed in het portaal (tabblad Akkoord) met zijn naam en de knop "Akkoord voor productie". Vastgelegd:
--    naam, login, tijdstip, IP-adres en browser (goedkeuring_beslis). Een productietekening kan enkel goedgekeurd worden:
--    voor vragen neemt de klant contact op met BROS (geen opmerkingen in het portaal).
--  - Na het akkoord maakt het Planbord de goedgekeurde tekening (de pdf + een akkoordpagina) en zet ze in
--    Plannen/PRODUCTIETEKENINGEN/Goedgekeurd; de gekozen aannemer(s) krijgen ze per mail en in het aannemersportaal
--    (goedkeuring_aannemers, zoals goedgekeurd meerwerk sinds script 068) en bevestigen er de ontvangst.
--  - Het document van een voorgelegde productietekening ligt vast (zoals bij een overeenkomst).
--  Vereist schema 72. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 72 then
    raise exception 'Voer eerst de scripts tot en met 072 uit.';
  end if;
end $$;

-- ---------- 1. productie als soort goedkeuring ----------
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.goedkeuringen'::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ 'soort' loop
    execute format('alter table public.goedkeuringen drop constraint %I', c);
  end loop;
  alter table public.goedkeuringen add constraint goedkeuringen_soort_check check (soort in ('offerte', 'meerwerk', 'overeenkomst', 'productie'));
end $$;
create index if not exists goedkeuringen_document_idx on public.goedkeuringen(document_id) where document_id is not null;

-- ---------- 2. het document van een voorgelegde overeenkomst of productietekening ligt vast (verder zoals script 039) ----------
create or replace function public.overeenkomst_vast()
returns trigger language plpgsql set search_path = public as $$
declare app boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'DELETE' then
    if app and old.soort = 'overeenkomst' and exists (select 1 from public.goedkeuring_tekenaars where goedkeuring_id = old.id and status <> 'open') then
      raise exception 'Over deze overeenkomst werd al beslist: ze blijft bewaard als bewijs (je kan ze wel intrekken).';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if app and new.soort = 'overeenkomst' and new.status <> 'open' then raise exception 'Een nieuwe overeenkomst staat altijd eerst open.'; end if;
    if new.soort = 'productie' and (coalesce(new.bestand_path, '') = '' or length(coalesce(new.bestand_sha256, '')) <> 64) then
      raise exception 'Een productietekening heeft een vaste kopie van de pdf met zijn vingerafdruk nodig.';
    end if;
    return new;
  end if;
  if (old.soort in ('overeenkomst', 'productie') or new.soort in ('overeenkomst', 'productie')) and (app or current_user = 'service_role')   -- (enkel de SQL-editor mag dit nog)
     and (new.bestand_path, new.bestand_sha256, new.project_id, new.soort) is distinct from (old.bestand_path, old.bestand_sha256, old.project_id, old.soort) then
    raise exception 'Het document van een voorgelegde % kan niet meer wijzigen. Trek ze in en leg een nieuwe voor.', case when old.soort = 'productie' then 'productietekening' else 'overeenkomst' end;
  end if;
  if app and old.soort = 'overeenkomst' then
    if new.status is distinct from old.status and not (old.status = 'open' and new.status = 'ingetrokken') then
      raise exception 'De status van een overeenkomst wijzigt enkel door de goedkeuring in het portaal (of door intrekken).';
    end if;
    if (new.beslist_op, new.beslist_door, new.beslist_naam, new.beslist_email, new.opmerking, new.posten::text)
       is distinct from (old.beslist_op, old.beslist_door, old.beslist_naam, old.beslist_email, old.opmerking, old.posten::text)
       or (old.getekend_drive_id is not null and new.getekend_drive_id is distinct from old.getekend_drive_id) then
      raise exception 'De beslissing over een overeenkomst kan niet gewijzigd worden.';
    end if;
  end if;
  return new;
end $$;

-- ---------- 3. goedkeuren door de klant (zoals script 068); een productietekening kan enkel goedgekeurd worden ----------
create or replace function public.goedkeuring_beslis(p_id uuid, p_akkoord boolean, p_naam text, p_opmerking text default '')
returns public.goedkeuringen language plpgsql security definer set search_path = public as $$
declare g public.goedkeuringen; r jsonb; v_email text; hdr json; v_ip text; v_agent text;
begin
  select * into g from public.goedkeuringen where id = p_id for update;
  if g.id is null then raise exception 'Voorstel niet gevonden.'; end if;
  if not public.is_klant() or g.project_id not in (select public.klant_projecten()) then raise exception 'Geen toegang tot dit voorstel.'; end if;
  if g.soort = 'overeenkomst' then raise exception 'Een overeenkomst keur je goed met de code die je per mail krijgt.'; end if;
  if g.status <> 'open' then raise exception 'Dit voorstel is al beslist.'; end if;
  if g.geldig_tot is not null and g.geldig_tot < current_date then raise exception 'De termijn voor dit voorstel is verstreken (tot %). Vraag BROS om het opnieuw voor te leggen.', to_char(g.geldig_tot, 'DD/MM/YYYY'); end if;
  if g.soort = 'productie' then
    if not coalesce(p_akkoord, false) then raise exception 'Een productietekening keur je goed. Heb je een vraag of wil je iets aanpassen, neem dan contact op met BROS.'; end if;
    if length(btrim(coalesce(p_naam, ''))) < 2 then raise exception 'Vul je naam in.'; end if;
  end if;
  select email into v_email from auth.users where id = auth.uid();
  hdr := nullif(current_setting('request.headers', true), '')::json;
  v_ip := left(trim(coalesce(nullif(hdr->>'cf-connecting-ip', ''), nullif(hdr->>'x-real-ip', ''), split_part(hdr->>'x-forwarded-for', ',', 1), '')), 64);
  v_agent := left(coalesce(hdr->>'user-agent', ''), 300);
  update public.goedkeuringen
     set status = case when p_akkoord then 'akkoord' else 'geweigerd' end,
         beslist_op = now(), beslist_door = auth.uid(),
         beslist_naam = coalesce(nullif(trim(p_naam), ''), v_email, ''), beslist_email = coalesce(v_email, ''),
         opmerking = case when g.soort = 'productie' then '' else coalesce(p_opmerking, '') end, beslist_ip = coalesce(v_ip, ''), beslist_agent = coalesce(v_agent, '')
   where id = p_id returning * into g;
  if p_akkoord then
    for r in select * from jsonb_array_elements(g.posten) loop
      update public.meetstaat_posten
         set akkoord_op = now(), akkoord_goedkeuring = g.id,
             status = case when status = 'offerte' then 'akkoord' else status end,
             updated_at = now()
       where id = (r->>'id')::uuid and project_id = g.project_id and status <> 'vervallen';
    end loop;
  end if;
  return g;
end $$;

-- ---------- 4. de aannemer bevestigt de ontvangst (zoals script 068, ook voor een productietekening) ----------
create or replace function public.meerwerk_ontvangen(p_id uuid, p_naam text default '')
returns public.goedkeuring_aannemers language plpgsql security definer set search_path = public as $$
declare a public.goedkeuring_aannemers; g public.goedkeuringen; v_email text; hdr json; v_ip text; v_agent text;
begin
  select * into a from public.goedkeuring_aannemers where id = p_id for update;
  if a.id is null or not public.is_aannemer() or a.contact_id not in (select public.mijn_contacten()) then raise exception 'Niet gevonden.'; end if;
  select * into g from public.goedkeuringen where id = a.goedkeuring_id;
  if g.status <> 'akkoord' then
    raise exception '%', case when g.soort = 'productie' then 'Deze productietekening is niet (meer) goedgekeurd.' else 'Dit meer-/minderwerk is niet (meer) goedgekeurd.' end;
  end if;
  if a.gezien_op is not null then return a; end if;
  select email into v_email from auth.users where id = auth.uid();
  hdr := nullif(current_setting('request.headers', true), '')::json;
  v_ip := left(trim(coalesce(nullif(hdr->>'cf-connecting-ip', ''), nullif(hdr->>'x-real-ip', ''), split_part(hdr->>'x-forwarded-for', ',', 1), '')), 64);
  v_agent := left(coalesce(hdr->>'user-agent', ''), 300);
  update public.goedkeuring_aannemers
     set gezien_op = now(), gezien_naam = left(coalesce(nullif(trim(p_naam), ''), v_email, ''), 120), gezien_email = coalesce(v_email, ''),
         gezien_ip = coalesce(v_ip, ''), gezien_agent = coalesce(v_agent, '')
   where id = p_id returning * into a;
  return a;
end $$;
revoke all on function public.meerwerk_ontvangen(uuid, text) from public, anon;
grant execute on function public.meerwerk_ontvangen(uuid, text) to authenticated;

-- ---------- 5. aannemersportaal: goedgekeurd meerwerk én goedgekeurde productietekeningen (kolommen soort en bestand_naam erbij) ----------
create or replace view public.aan_meerwerk as
  select a.id, a.goedkeuring_id, g.project_id, g.titel, g.toelichting, g.status,
         (select coalesce(jsonb_agg(jsonb_build_object('code', x->>'code', 'omschrijving', x->>'omschrijving', 'locatie', x->>'locatie',
                 'hoeveelheid', x->'hoeveelheid', 'eenheid', x->>'eenheid', 'st', coalesce(x->>'status', x->>'st'), 'lot', x->'lot')), '[]'::jsonb)
            from jsonb_array_elements(g.posten) x) as posten,
         g.beslist_op, g.beslist_naam, g.bevestiging_document as document_id, g.geannuleerd_op,
         a.gemeld_op, a.gezien_op, a.gezien_naam,
         g.soort, g.bestand_naam, g.annuleer_reden
  from public.goedkeuring_aannemers a join public.goedkeuringen g on g.id = a.goedkeuring_id
  where a.contact_id in (select public.mijn_contacten()) and g.status in ('akkoord', 'geannuleerd') and g.soort in ('meerwerk', 'productie');
revoke all on public.aan_meerwerk from anon;
grant select on public.aan_meerwerk to authenticated;

do $$ begin
  revoke all on function public.overeenkomst_vast() from public, anon, authenticated;
  revoke all on function public.goedkeuring_beslis(uuid, boolean, text, text) from public, anon;
  grant execute on function public.goedkeuring_beslis(uuid, boolean, text, text) to authenticated;   -- de functie controleert zelf de rol
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(73, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 1 | 1 | 1 | 73 terug (soort 'productie' toegelaten, functie, aannemersview met soort, schemaversie)
select (select count(*) from pg_constraint where conname = 'goedkeuringen_soort_check' and pg_get_constraintdef(oid) like '%productie%')::int as soort,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'goedkeuring_beslis' and prosrc like '%productietekening%')::int as functie,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'aan_meerwerk' and column_name = 'soort')::int as view,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
