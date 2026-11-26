-- =====================================================================
--  BROS Planbord — databasescript 005: eenmalige import van de projecten uit de
--  Drive-map BROS/PROJECTEN (stand 14/09/2026).
--  Die import is gebeurd. De lijst met klantnamen is uit de (publieke) repository
--  verwijderd (privacy, 1.80): dit script doet niets meer en mag gerust opnieuw
--  uitgevoerd worden. Nieuwe projecten maak je aan in het Planbord.
-- =====================================================================

-- Controle
select count(*) as projecten_totaal from public.projecten;
