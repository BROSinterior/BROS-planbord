-- =====================================================================
--  BROS Planbord — databasescript 087: elke ingeplande dag een eigen item in de agenda (v1.99)
--  - inzet.agenda_event_id / agenda_hash: het Drive-script zet per dag dat een arbeider ingepland is één item in de
--    agenda "BROS - uitvoeringen" (met de uren). Een taak zonder inzet blijft één item over de hele periode.
--  Vereist schema 86. Alleen toevoegingen; mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 86 then
    raise exception 'Voer eerst de scripts tot en met 086 uit.';
  end if;
end $$;

alter table public.inzet add column if not exists agenda_event_id text;
alter table public.inzet add column if not exists agenda_hash text;
-- het Drive-script bewaart enkel deze twee kolommen; een gewone wijziging (dag, uren, persoon) maakt het item opnieuw nodig
create or replace function public.inzet_voor()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.taak_id, new.user_id, new.datum, new.uren, new.notitie) is distinct from (old.taak_id, old.user_id, old.datum, old.uren, old.notitie) then new.updated_at := now(); end if;
  end if;
  if tg_op = 'INSERT' and new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(87, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 87 terug
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'inzet' and column_name in ('agenda_event_id', 'agenda_hash'))::int as kolommen,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;
