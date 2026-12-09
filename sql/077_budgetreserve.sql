-- =====================================================================
--  BROS Planbord — databasescript 077: budgetreserve per project (v1.89)
--  De onvoorziene kost wordt een budgetreserve: een bedrag naast de contractprijs dat nooit gefactureerd wordt, maar
--  verbruikt wordt door de meerwerken die de klant goedkeurt (minwerk geeft reserve terug). Wat op het einde niet
--  gebruikt is, betaalt de klant niet.
--  - projecten.reserve_pct: % van de contractprijs (excl. btw, zonder lot 21) — standaard 10 voor nieuwe projecten;
--  - projecten.reserve_bedrag: een vast bedrag (excl. btw) in plaats van het %;
--  beide leeg = geen reserve (bestaande projecten: BROS zet ze zelf aan, niets verandert ongemerkt voor de klant).
--  - klant_project: dezelfde kolommen als script 036, nieuw achteraan reserve_pct en reserve_bedrag.
--  Vereist schema 76. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 76 then
    raise exception 'Voer eerst de scripts tot en met 076 uit.';
  end if;
end $$;

alter table public.projecten add column if not exists reserve_pct numeric(5,2);
alter table public.projecten add column if not exists reserve_bedrag numeric(12,2);
alter table public.projecten alter column reserve_pct set default 10;   -- enkel voor nieuwe projecten (bestaande blijven leeg)
alter table public.projecten drop constraint if exists projecten_reserve_chk;
alter table public.projecten add constraint projecten_reserve_chk
  check ((reserve_pct is null or (reserve_pct >= 0 and reserve_pct <= 50)) and (reserve_bedrag is null or reserve_bedrag >= 0));

create or replace view public.klant_project as
  select p.id, p.nummer, p.klant, p.naam, p.adres, p.postcode, p.gemeente, p.status, p.fase_nr, p.start, p.eind, p.projecttype, p.btw_tarief,
         p.offerte_datum, p.contract_datum, p.opgeleverd_op, p.lead, p.assistent, p.dossier_klant,
         p.reserve_pct, p.reserve_bedrag
  from public.projecten p
  where p.id in (select public.klant_projecten());

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(77, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 2 | 77 terug (kolommen bij de projecten, kolommen in de klantview, schemaversie)
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'projecten' and column_name in ('reserve_pct', 'reserve_bedrag'))::int as projecten,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'klant_project' and column_name in ('reserve_pct', 'reserve_bedrag'))::int as klantview,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
