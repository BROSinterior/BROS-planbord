-- =====================================================================
--  BROS Planbord — databasescript 085: vragen en klachten meteen doorgeven aan een aannemer (v1.97)
--  - voorstel_doorgeven: een vraag of klacht (taak_voorstellen: van de klant via de assistent, of van een aannemer)
--    gaat als werfpunt naar een aannemer (met omschrijving en deadline). Is het project voorlopig opgeleverd, dan wordt
--    het een naservicepunt dat meteen aan de aannemer toegewezen is.
--  - De aannemer volgt het op in zijn portaal (opgelost melden met foto, BROS controleert). De klant die het meldde, ziet
--    het punt en de stand in zijn portaal, zonder de naam van de aannemer.
--  - Optioneel meteen een antwoord aan wie de vraag stelde (zoals voorstel_beantwoord).
--  Vereist schema 84. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 84 then
    raise exception 'Voer eerst de scripts tot en met 084 uit.';
  end if;
end $$;

alter table public.taak_voorstellen add column if not exists vaststelling_id uuid references public.vaststellingen(id) on delete set null;
alter table public.taak_voorstellen add column if not exists naservice_id uuid references public.naservice_punten(id) on delete set null;
alter table public.taak_voorstellen add column if not exists doorgegeven_aan uuid references public.contacten(id) on delete set null;

-- naservice: de naam van de uitvoerder kan voor de klant verborgen blijven (punten die vanuit een klacht doorgegeven werden)
alter table public.naservice_punten add column if not exists uitvoerder_verborgen boolean not null default false;
create or replace view public.klant_naservice_punten as
  select n.id, n.project_id, n.nr, n.titel, n.omschrijving, n.ruimte, n.fotos, n.bron, n.ontvangen_op, n.status, n.gepland_op, n.opgelost_op, n.afgesloten_op,
         (n.gemeld_door is not null and n.gemeld_door in (select public.mijn_contacten())) as door_mij,
         case when n.uitvoerder_verborgen then null else (select coalesce(nullif(c.naam, ''), c.bedrijf) from public.contacten c where c.id = n.contact_id) end as uitvoerder
  from public.naservice_punten n
  where n.project_id in (select public.klant_projecten()) and n.klant_zichtbaar;

create or replace function public.voorstel_doorgeven(p_id uuid, p_contact uuid, p_titel text default null, p_omschrijving text default null,
                                                     p_deadline date default null, p_antwoord text default null)
returns public.taak_voorstellen language plpgsql security definer set search_path = public as $$
declare v public.taak_voorstellen; c public.contacten; p public.projecten; v_klant uuid; v_titel text; v_oms text; v_ant text := left(trim(coalesce(p_antwoord, '')), 4000);
        v_vs uuid; v_ns uuid; v_naam text; v_gesprek uuid;
begin
  if not public.is_intern() then raise exception 'Geen toegang.'; end if;
  select * into v from public.taak_voorstellen where id = p_id for update;
  if v.id is null then raise exception 'Vraag niet gevonden.'; end if;
  if v.status not in ('open', 'beantwoord') or v.taak_id is not null or v.vaststelling_id is not null or v.naservice_id is not null then
    raise exception 'Deze vraag werd al afgehandeld (taak, werfpunt of naservice).';
  end if;
  select * into c from public.contacten where id = p_contact;
  if c.id is null or c.soort = 'klant' or c.actief is false then raise exception 'Kies een aannemer.'; end if;
  select * into p from public.projecten where id = v.project_id;
  v_titel := left(coalesce(nullif(trim(p_titel), ''), nullif(trim(v.titel), ''), 'Melding'), 160);
  v_oms := left(coalesce(nullif(trim(p_omschrijving), ''), nullif(trim(v.vraag), ''), nullif(trim(v.omschrijving), ''), ''), 4000);
  -- wie meldde het: de klant (gesprek met de assistent) of de aannemer die de vraag stelde
  if v.bron = 'assistent' and v.bericht_id is not null then
    select g.contact_id into v_klant from public.assistent_berichten b join public.assistent_gesprekken g on g.id = b.gesprek_id where b.id = v.bericht_id;
  end if;
  -- de aannemer aan het project koppelen (zoals bij de naservice), zodat hij het in zijn portaal ziet
  if not exists (select 1 from public.project_contacten pc where pc.project_id = v.project_id and pc.contact_id = p_contact and pc.rol not in ('bouwheer', 'contactpersoon')) then
    insert into public.project_contacten (project_id, contact_id, rol) values (v.project_id, p_contact, 'aannemer');
  end if;
  if p.voorlopig_opgeleverd_op is not null then
    -- na de voorlopige oplevering: een naservicepunt, meteen toegewezen (de klant ziet het, zonder de naam van de aannemer)
    insert into public.naservice_punten (project_id, titel, omschrijving, bron, gemeld_door, status, klant_zichtbaar, uitvoerder_verborgen, created_by)
    values (v.project_id, v_titel, v_oms, case when v.bron = 'aannemer' then 'aannemer' else 'klant' end,
            case when v.bron = 'aannemer' then v.contact_id else v_klant end, 'ontvangen', v.bron <> 'aannemer', true, auth.uid())
    returning id into v_ns;
    perform public.naservice_actie(v_ns, 'toewijzen', 'Doorgegeven vanuit een ' || case when v.onderwerp = 'klacht' then 'klacht' else 'vraag' end
                                   || case when v.bron = 'aannemer' then ' van een aannemer' else ' van de klant' end || '.', null, p_contact, '[]'::jsonb, false, true);
  else
    insert into public.vaststellingen (project_id, titel, omschrijving, contact_id, deadline, prioriteit, status, te_beoordelen,
                                       gemeld_door_klant, gemeld_door_aannemer, created_by)
    values (v.project_id, v_titel, v_oms, p_contact, p_deadline, case when v.urgentie = 'hoog' or v.onderwerp = 'klacht' then 'hoog' else 'normaal' end, 'open', false,
            case when v.bron = 'assistent' then v_klant end, case when v.bron = 'aannemer' then v.contact_id end, auth.uid())
    returning id into v_vs;
  end if;
  update public.taak_voorstellen set status = 'bevestigd', vaststelling_id = v_vs, naservice_id = v_ns, doorgegeven_aan = p_contact,
         titel = v_titel, beoordeeld_door = auth.uid(), beoordeeld_op = now()
   where id = p_id;
  -- optioneel: meteen een antwoord aan wie de vraag stelde (zoals voorstel_beantwoord, script 042)
  if length(v_ant) >= 2 then
    select name into v_naam from public.profiles where id = auth.uid();
    update public.taak_voorstellen set bros_antwoord = v_ant, beantwoord_op = now(), beantwoord_door = auth.uid() where id = p_id;
    if v.bron = 'assistent' and v.bericht_id is not null then
      select gesprek_id into v_gesprek from public.assistent_berichten where id = v.bericht_id;
      if v_gesprek is not null then
        insert into public.assistent_berichten (gesprek_id, project_id, rol, tekst, afzender) values (v_gesprek, v.project_id, 'bros', v_ant, coalesce(v_naam, 'BROS'));
        update public.assistent_gesprekken set laatste_op = now() where id = v_gesprek;
      end if;
    end if;
  end if;
  select * into v from public.taak_voorstellen where id = p_id;
  return v;
end $$;
revoke all on function public.voorstel_doorgeven(uuid, uuid, text, text, date, text) from public, anon;
grant execute on function public.voorstel_doorgeven(uuid, uuid, text, text, date, text) to authenticated;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(85, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 3 | 1 | 85 terug (nieuwe kolommen op taak_voorstellen, functie, schemaversie)
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'taak_voorstellen' and column_name in ('vaststelling_id', 'naservice_id', 'doorgegeven_aan'))::int as kolommen,
       (select count(*) from pg_proc where proname = 'voorstel_doorgeven')::int as functie,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
