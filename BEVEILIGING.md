# Beveiliging van het BROS Planbord

Hoe het Planbord beschermd is, hoe dat elke testronde opnieuw aangevallen wordt, en wat je doet als er toch iets misloopt.
(Dit bestand staat in een publieke repository: het beschrijft maatregelen en werkwijzen, geen wachtwoorden of open punten.)

## 1. Lagen

| Laag | Maatregel |
|---|---|
| Databank | Rijbeveiliging (RLS) op elke tabel; klanten, aannemers en arbeiders lezen enkel via eigen views van hun eigen project. Kostprijzen, marges en interne uren enkel voor beheer. Geen enkele functie uitvoerbaar zonder login. |
| Logins | Wachtwoord + **tweestapsverificatie** (authenticator-app) voor het team, verplicht te maken in Instellingen. Zonder code geeft de databank het team niets (aal2). |
| Browser | **Content-Security-Policy**: enkel scripts van het Planbord zelf, geen inline JavaScript, geen scripts van CDN's (alle bibliotheken staan in `vendor/`). Ingevoerde tekst wordt overal ontsmet (`esc`, `safeUrl`). Geen weergave in een frame van een andere site. |
| Drive-script | Elke teamactie controleert het token bij Supabase, de rol en (als het verplicht is) de tweede stap. Portaalacties per login beperkt in aantal. |
| AI-assistent | Leest het dossier van de klant met het token van de klant (kan dus nooit een ander dossier zien). Dossier en eerdere berichten zijn gegevens, geen opdrachten; verborgen stuurtekens worden verwijderd; per login max. 5 vragen per minuut en 60 per dag. |
| Opslag | Privé-buckets met regels per project; bestandsnamen met cryptografische willekeur. |
| Bewaking | **Beveiligingslogboek** (nieuwe teamaccounts, rollen, e-mailadressen, tweestapsverificatie, Drive-koppeling) en elk uur het **inbraakalarm** per mail: ook bij massaal verwijderen, veel wachtwoordherstel, aanmelden vanaf veel plaatsen, een verwijderde tweede stap of een account dat zichzelf aanmaakte. |
| Herstel | Elke nacht een versleutelde back-up op de Mac mini (zie `backup/LEESMIJ.md` en `backup/HERSTEL.md`). |

## 2. Zo wordt het aangevallen (elke testronde, enkel testdatabank)

- `tests/t220_aanval.py` — **aanvalsbank**: vult automatisch een slachtofferdossier in elke tabel met een project, en valt het aan als anoniem, klant, aannemer en arbeider van een ander project: lezen (alle tabellen en views), schrijven (wijzigen, wissen, toevoegen), elke databankfunctie met de id's van het slachtoffer (daarna md5-vergelijking van elke rij), rechten opdrijven, vervalste tokens, opslag, tweestapsverificatie, geheimen in de bestanden. De test controleert zichzelf: hij moet een bewust geplant lek vinden.
- `tests/t221_xss.py` — **XSS-gif**: zet HTML-gif in elk tekstveld en `javascript:`-links in elk linkveld, opent elk scherm, tabblad, formulier en portaal, en kijkt of het gif ergens als echte HTML of als script opduikt. Ook deze test moet een bewust geplant lek vinden.
- `tests/t222_mfa.py` en `tests/t222_gs.js` — tweestapsverificatie in de browser en in het Drive-script, en het inbraakalarm.

Een nieuwe tabel, view of functie valt automatisch mee onder de aanvallen.

## 3. Bij een vermoeden van inbraak

1. **Login blokkeren**: Planbord › Mensen › Team (inactief) of Supabase › Authentication › gebruiker › *Ban user*.
2. **Sleutels vervangen** als ze mogelijk uitlekten: Supabase › Project Settings › API Keys (nieuwe secret key, oude intrekken) → nieuwe waarde in de scripteigenschappen van het Drive-script en in de Edge Function-secrets; Drive-secret in Instellingen wijzigen.
3. **Tweestapsverificatie verplicht** zetten (Instellingen) als dat nog niet zo was.
4. **Schade nakijken**: Instellingen › Beveiligingslogboek; Supabase › Logs (Auth, API).
5. **Herstellen**: `backup/HERSTEL.md` (database, bestanden, Drive).
6. Bij persoonsgegevens: binnen 72 uur melden bij de Gegevensbeschermingsautoriteit als het risico niet onbestaand is.

## 4. Telefoon kwijt (tweestapsverificatie)

- Een teamlid: de beheerder verwijdert zijn tweede stap in Supabase › Authentication › gebruiker › *MFA factors*; daarna stelt hij ze opnieuw in.
- De beheerder zelf: in Supabase › SQL Editor `update public.instellingen set value = '{"verplicht": false}' where key = 'mfa';`, factor verwijderen zoals hierboven, opnieuw instellen, opnieuw verplicht maken.
