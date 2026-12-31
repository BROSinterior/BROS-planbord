# BROS Planbord

Interne projectapp van BROS: projecten, taken, planning (Gantt), urenregistratie en team.
Statische webapp (geen build-stap) op een Supabase-database.


> **Let op bij updates:** app.js en index.html bevatten de koppeling met de tekenmodule (tabblad Plannen, `tekenen.js`, `symbolen.js`, `vendor/dxf-parser.js`, `tk-`-acties). Werk altijd verder op de laatste versie in deze map en laat die regels staan. Kies het volgende vrije nummer voor een nieuw sql-script.

## Bestanden

| Bestand | Wat |
|---|---|
| `index.html` | de pagina (opmaak) |
| `app.js` | de kern: laden, live houden, schrijven, schermen, formulieren en acties |
| `meetstaat.js`, `werf.js`, `facturatie.js` | uit app.js gehaald (1.72): meetstaat en prijsvragen · notities, werf, werfverslagen en assistent · goedkeuringen en facturatie |
| `productie.js` | 1.84: productietekeningen ter goedkeuring aan de klant (Ontwerp › Productie, script 073) |
| `modules.js` | laadt de tekenmodule (+ Plan2CAD), Renders en de Excel-modules pas wanneer je ze opent (1.72) |
| `navigatie.js` | gsm-balk, projectgroepen, inklapbare uitleg (1.71); het menu Meer is sinds 2.0 vervangen door hubs.js |
| `beveiliging.js` | eerst geladen in elke pagina: geen frame van een andere site, `rndId()`, `data-herlaad`/`data-stop` (geen inline JavaScript door de CSP) (2.2) |
| `mfa.js` | tweestapsverificatie voor het team, beveiligingslogboek in Instellingen (2.2, script 090) |
| `regie.js` | urenstaat per taak van een arbeider: posten koppelen, uren × 70 € naast de meetstaat, vorderen als meerwerk in regie (2.1, script 089) |
| `hubs.js` | vijf vaste plekken (Vandaag, Projecten, Planning, Financieel, Mensen), projectcockpit Stand van zaken, wie is aan zet, gebruiksmeting, functiekaart, dagmail aan/uit (2.0, script 088) |
| `mijnwerk.js` | hoofdtabblad Mijn werk (1.73) |
| `naservice.js`, `naservice-weergave.js` | naservice: tabblad en overzicht in het Planbord; gedeelde weergave (lijn, stappen, historiek) voor Planbord en portalen (1.77) |
| `tests/` | de testsuite (databank, Planbord en portalen in een browser, Drive-script): `bash tests/alles.sh` — zie tests/README.md; GitHub draait ze bij elke push |
| `backup/` | nachtelijke, versleutelde back-up op de Mac mini (database, accounts, bestanden, Google Drive, Gmail, code) en het noodoverzicht zonder internet met maandelijkse hersteltest (1.92, script 080) — installeren: backup/LEESMIJ.md; bij een ramp: backup/HERSTEL.md |
| `deploy/` | `versie.sh` (versienummer overal) en `online-zetten.sh` (databasescripts en Drive-script, na jouw akkoord) — zie deploy/LEESMIJ.md |
| `config.js` | koppeling met de database — **hier de Project URL en anon-sleutel invullen** |
| `version.json` | versienummer (enkel de laatste versie); de app meldt een nieuwe versie aan wie ze open heeft |
| `CHANGELOG.md` | versiegeschiedenis (vanaf 1.48 niet meer in version.json) |
| `vendor/supabase-2.45.4.js` (+ `591.supabase.js`) | de Supabase-bibliotheek, zelf gehost (geen CDN nodig) |
| `sql/001_init.sql` … `sql/073_*.sql` | databasescripts, in volgorde uit te voeren (`versie_schema` in instellingen bewaakt de volgorde vanaf 022) |
| `drive/Code.gs` | Google Apps Script dat projectmappen aanmaakt/koppelt op Drive en de meetstaat-export wegschrijft (installatie: zie bovenaan dat bestand) |
| `drive/YukiArchief.gs` | klein Apps Script voor het account archief@bros.be: leest daar de Yuki-factuurmails en stuurt ze naar het Drive-script (v1.50.1, zie *Yuki-mails uit archief@bros.be*) |
| `agenda.js` | gedeeld (Planbord en portalen): agendabestand (.ics) en Google Agenda-link voor afspraken (script 041) |
| `afspraken.js` | Planbord: afspraak ter plaatse in het taakformulier, synchronisatie met de Google Agenda en de mails (script 041) |
| `meetstaat-export.js` | schrijft de meetstaat van een project in het Excel-sjabloon (zip/XML, opmaak en formules blijven intact) |
| `klant/` | het klantenportaal (index.html + portaal.js): alleen-lezen zicht van de bouwheer op zijn project |
| `werf/` | de werfmodus voor op de smartphone (vaststellingen met foto's, werkt ook zonder bereik; installeerbaar als app) — ook voor aannemers, beperkt tot hun eigen punten |
| `aannemer/` | het aannemersportaal (index.html + aannemer.js): werfpunten afwerken, plannen, verslagen, documenten, planning, prijsaanvragen, facturen, vragen aan BROS; `handleiding.json` = de handleiding (ook de bron van de hulp-assistent) |
| `arbeider/` | het werkportaal voor arbeiders van BROS (index.html + arbeider.js, script 071, 083): Mijn dag (uren, rijtijd, km, uitgaven, dag afsluiten), taken met werfadres en klant, werfpunten en naservice — geen prijzen |
| `arbeiders.js` | Planbord: Meer ▾ → Arbeiders (enkel beheer) — logins, projecten koppelen, uren en uitgaven goedkeuren, terugbetalingen, dagstaten, vennootschap en agenda per arbeider |
| `uitvoering.js` | Planbord: Meer ▾ → Uitvoering — planning per werf en per persoon (weekbord met slepen), Projecten (gepland ↔ gewerkt), controlelijst, inzet per dag, afwezigheden (scripts 086–087) |
| `info-weergave.js` | gedeelde weergave van het tabblad Info: werfadres (Google Maps, route), bellen en mailen |
| `af-beheer.js` | Planbord: facturen van aannemers opvolgen (Facturatie per project en tabblad Facturen › Aannemers, script 047) |
| `fin-planning.js` | Planbord: Rapporten › Financiële planning — jaarplanning, businessplan, pdf en Excel voor de bank (script 049, enkel beheer; projecten in/uit: script 050) |
| `vergaderingen.js` | Planbord: tabblad Vergaderingen per project (rechtstreeks opnemen met de microfoon (1.58) of een opname opladen, transcript, conceptverslag controleren, taken) en het overzicht van het interne project (script 051) |
| `verwerker/` | de verwerkingscomputer (Mac mini): `bros_verwerker.py`, `installeer.sh`, `LEESMIJ.md` (installatie, praktijktest, kosten, gegevensstromen); sinds 1.57 ook `plan2cad/` (Plan2CAD zonder venster, voor Plannen omzetten) |
| `renders.js` | Planbord: tabblad Renders per project — uploaden en renderen (OpenAI via de verwerkingscomputer), sfeerbibliotheek, materiaalafspraken per ruimte, vergelijken/goedkeuren, stalenborden per ruimte (script 056), A3-presentatie, Instellingen › Renders (script 055) |
| `plan2cad.js` | Planbord: Plannen omzetten met Plan2CAD — sleepvak bovenaan het tabblad Plannen, wachtrij, resultaten, schaal kiezen of kalibratie uit de tekenmodule overnemen (script 054) |
| `wacht.js` | Planbord: *Wacht op jou* bovenaan het Overzicht en het accountmenu onder je naam (v1.51) |
| `todo.js` | Planbord: to-do's per verantwoordelijke — één taak per persoon met de punten als checklist (notities, vergaderingen, taakformulier; script 059, v1.63) |
| `ontwerp.js` | Planbord: tabblad Ontwerp — ontwerprondes met documenten, publiceren, klantenfeedback met spelden beantwoorden, afspraken en het Budgetkompas (script 059, v1.63) |
| `klant/ontwerp.js` | klantenportaal: tabbladen Ontwerp (spelden, vragen, versturen, bevestigen) en Budget (wat als), checklists van to-do's (script 059, v1.63) |
| `deb-beheer.js` | Planbord: tabblad Facturen › Klanten — openstaande facturen, betalingen uit Yuki, betalingsherinneringen goedkeuren (script 048) |
| `supabase/functions/assistent/` | Edge Function van de AI-assistent (in Supabase te deployen, sleutel als secret) |
| `next/` | (later) testversie van een volgende update |

## In gebruik nemen (eenmalig)

1. **Supabase** → SQL Editor → inhoud van `sql/001_init.sql` plakken → Run. Onderaan moet `13 | 52` verschijnen.
2. **Supabase** → Authentication → Providers → Email: aan; *Confirm email* mag uit.
   Authentication → Settings: **"Allow new user signups" UIT** (alleen uitgenodigde mensen kunnen inloggen).
3. **Supabase** → Authentication → URL Configuration:
   Site URL = het adres van de app (bv. `https://brosinterior.github.io/BROS-planbord/`), en hetzelfde adres bij Redirect URLs.
4. **Supabase** → Authentication → Users → *Invite user*: eerst de beheerder (Phil), daarna de anderen.
   De eerste uitgenodigde gebruiker wordt automatisch beheerder.
   De genodigde klikt op *Accept invitation* in de mail, komt in de app en kiest daar een wachtwoord (sinds v1.10.1).
   Komt hij op een 404 terecht, dan klopt de Site URL uit stap 3 niet (hoofdletters!). Een uitnodigingslink is beperkt geldig;
   is ze vervallen, dan volstaat *Wachtwoord vergeten?* op het loginscherm (of in Supabase: *Send password recovery*).
   Wachtwoord kwijt → *Wachtwoord vergeten?* op het loginscherm; wachtwoord wijzigen → klik rechtsboven op je naam › *Wachtwoord wijzigen*.
5. `config.js` invullen met Project URL + anon public key (Settings → API).
6. **GitHub Desktop** → deze map publiceren als repository `BROS-planbord` → op github.com: Settings → Pages → Branch `main` / root → Save.
   Na een minuut staat de app op `https://brosinterior.github.io/BROS-planbord/` (let op: hoofdletters tellen mee).

## Updaten tijdens gebruik

- Code en gegevens staan los van elkaar: een nieuwe versie van de app raakt de database niet.
- Nieuwe versie = bestanden vervangen in deze map → GitHub Desktop → *Commit* → *Push*. Na ± 1 minuut staat ze online.
- `version.json` krijgt bij elke update een nieuw nummer; wie de app open heeft, ziet "nieuwe versie beschikbaar" en herlaadt wanneer het past.
- Bij elke update ook het `?v=…` achter de scripts in `index.html` gelijkzetten met het versienummer: `bash deploy/versie.sh 1.74.0 "omschrijving"` doet dat in één keer (samen met APP_VERSION en version.json). Ziet iemand toch een oude versie: ⌘⇧R (harde herlaad).
- Databasescripts en het Drive-script online zetten kan met `bash deploy/online-zetten.sh` op de Mac mini (na eenmalige installatie, zie deploy/LEESMIJ.md).
- Vóór het pushen: `bash tests/alles.sh` (of laat GitHub het doen bij de push — Actions › tests).
- Databasewijzigingen komen als genummerde scripts in `sql/` (002 … 015), altijd toevoegingen, nooit verwijderingen. Vóór elk script: Supabase → Database → Backups.
- Een volgende versie eerst testen: in de map `next/` zetten; die is bereikbaar op `…/BROS-planbord/next/` met dezelfde database.

## Rollen

- **Beheer**: projecten aanmaken/bewerken, forfaits en uurtarieven zien, medewerkers beheren, uren van iedereen bewerken.
- **Klant** en **aannemer**: externe logins voor het klantenportaal (`klant/`) en het aannemersportaal (`aannemer/`), gekoppeld aan een contact; ze lezen uitsluitend hun eigen views (`klant_*`, `aan_*`) en schrijven enkel via functies. Zie de secties hieronder.
- **Arbeider** (script 071): login voor het werkportaal (`arbeider/`). Hij ziet enkel zijn taken en gekoppelde projecten (views `arb_*`) en schrijft enkel via functies (`werk_uren_indienen`, `kasticket_indienen`, `arbeider_werfpunt_opgelost`, `naservice_actie`). Hij ziet geen meetstaten, prijzen of facturatie.
- **Medewerker**: projecten, taken, planning en meetstaat (met klantprijzen) zien; taken, meetstaatposten (omschrijving, hoeveelheid, status, locatie) en eigen uren bewerken; eigen profiel aanpassen. Geen kostprijzen, marges, richtprijzen, uurtarieven of interne kosten — sinds script 012 ook afgeschermd in de database (tabel `meetstaat_prijzen` en views `meetstaat_posten_v`, `loten_v`, `posten_v`). Een post uit de bibliotheek krijgt zijn richtprijs automatisch als kostprijs, ook als een medewerker ze toevoegt; beheer vult of corrigeert de prijzen daarna.

## Drive-koppeling (script 006 + drive/Code.gs)

1. Log in als brosburo@gmail.com op script.google.com → Nieuw project → plak `drive/Code.gs`.
2. Vul `CONFIG` in: een zelfgekozen SECRET en de map-ID's van `BROS/PROJECTEN` en `BROS/PROJECTEN/A SJABLOON` (het deel van de Drive-URL na `/folders/`).
3. Deploy → New deployment → Web app → Execute as **Me**, Who has access **Anyone** → Deploy → kopieer de Web app-URL.
4. In het Planbord: Instellingen → Drive-koppeling → URL + secret → Bewaren → "Verbinding testen".
5. Nieuwe projecten krijgen automatisch hun map (kopie van A SJABLOON, bestanden hernoemd met de klantnaam). Voor bestaande projecten: projectfiche → Dossier → "Bestaande map koppelen".
6. Mapnaam: het Planbord zoekt op de opgeslagen Drive-map (projectformulier), anders op de klantnaam; wordt die niet gevonden, dan probeert het ook een versie zonder koppeltekens en dubbele spaties. Het script herkent bovendien mappen die enkel in hoofdletters, spaties of leestekens verschillen (bv. "Delta - Daan" ↔ "Delta Daan"); bij meerdere kandidaten vraagt het om de exacte naam. Wijzig je de klantnaam vóór er een map gekoppeld is, dan volgt de Drive-map mee. Wijzig je de mapnaam zelf op Drive na koppeling, dan blijft de koppeling werken (ze loopt via de map-ID).
7. Wat het Dossier toont: alle bestanden van de projectmap (tot 8 niveaus diep), inclusief afbeeldingen (max. 60 per map, de recentste), zonder video's, SketchUp-backups (`~.skp`) en systeembestandjes. Lege mappen verschijnen niet.

## Meetstaat in het Planbord (script 007)

- Projectfiche → tabblad **Meetstaat**: "+ Lot toevoegen" zet een lot met zijn standaardposten klaar, "+ Post" kiest uit de bibliotheek of maakt een vrije post. Hoeveelheid, kostprijs, marge, locatie, btw en status vul je in de tabel in; totalen rekenen live. Volgorde wijzigen: sleep een post aan de greep ⋮⋮ vooraan de rij naar zijn plaats binnen het lot (op een touchscreen: pijltjes ▲▼); de nummers (lot.1, lot.2, …) en de groepskop volgen automatisch. Keuzelijst **Btw alles…** (beheer): zet de btw van alle posten van het project in één keer op 6 %, 21 % of 0 % (het btw-tarief op de projectfiche volgt mee; bevroren facturen veranderen niet). Knop **Per ruimte**: de posten van elk lot alfabetisch gegroepeerd per ruimte (kolom Locatie), met aantal en subtotaal per ruimte — enkel een weergave voor intern gebruik (per browser onthouden); nummering, export en portaal veranderen niet, en slepen kan in die weergave niet.
- Instellingen → **Postenbibliotheek**: loten (standaardmarge, standaard aan) en posten (standaard, groep, omschrijving, eenheid, richtprijs, btw, actief).
- Knop **Pdf**: de meetstaat als pdf — klantversie (verkoopprijzen, geen kost/marge) of interne versie (beheer), alle posten / enkel goedgekeurd, per lot of per ruimte, met inleiding en slottekst; wordt gedownload en optioneel in Documenten/Meetstaat van de Drive-map bewaard (verschijnt dan ook in het Dossier).
- "Exporteren naar Drive (Excel)" maakt `MEETSTAAT KLANT.xlsx` in Documenten/Meetstaat/DEF van de projectmap; de vorige versie verhuist naar Documenten/Meetstaat met haar datum vóór de naam (versielog), in het sjabloon uit A SJABLOON (formules, keuzelijsten en logo blijven intact; rijen worden ingevoegd als een lot meer dan 35 posten heeft). De klant krijgt enkel verkoopprijzen te zien.
- Vereist: `sql/007_meetstaat.sql` én de nieuwste `drive/Code.gs` (acties `template` en `put`).

## Facturatie (vorderingsstaat)
- **Nieuwe vordering per post** (v1.27): in het venster *+ Vordering* / *+ Meerwerkfactuur* kies je *Per post*. Alle posten staan in één tabel (bedrag, al gefactureerd %, invulveld, bedrag van deze factuur, live totaal). Je typt per post het % *in deze factuur* of het % *klaar in totaal* (dan trekt het Planbord het al gefactureerde af); het veld *alle* in een lotrij vult elke post van dat lot. Rood = meer dan wat nog openstaat. Posten van een lot met overal hetzelfde % worden één lot-%.

- Projectfiche → tabblad **Facturatie** (script 008): "+ Voorschot" (% op het contract, telt voor elk lot mee), "+ Vordering" (loten aanvinken; het resterende % wordt voorgesteld en is daarna per lot óf per post aanpasbaar — klap een lot open met ▸; een post-% overschrijft het lot-%), "+ Meerwerkfactuur" (op het meer-/minwerk, los van het contract) en "+ Slotfactuur" (alles tot 100 %).
- Op bedrag in plaats van op %: vul bij het aanmaken 'Bedrag excl. btw' in (of bij een voorschot 'Of een bedrag'); de percentages van de gekozen loten worden dan zo berekend dat de vordering precies op dat bedrag uitkomt en het wordt van de rest afgehouden — handig voor facturen die al verstuurd waren vóór de meetstaat in het Planbord stond. Bij een nog open vordering kan dat achteraf ook: factuurbedrag invullen → 'Percentages afleiden uit € …'. Is het bedrag groter dan wat nog openstaat, dan gaan de percentages naar het maximum en wordt het verschil gemeld.
- Per vordering: omschrijving, datum, Yuki-factuurnummer, berekend bedrag (excl./btw/incl.) en het factuurbedrag. Zet je de status op verzonden of betaald, dan wordt het bedrag bevroren (latere wijzigingen in de meetstaat veranderen de factuur niet meer) en toont het Planbord een verschil als factuur en berekening uiteenlopen.
- Onderaan staat het klantoverzicht (facturen, bedragen, status, nog te factureren) — dit wordt de basis voor het klantportaal. De Excel-export krijgt een tabblad VORDERINGSSTAAT met hetzelfde overzicht plus de percentages per lot en per post.

## Klantenportaal (script 011 + drive/Code.gs)

De bouwheer logt in op `…/BROS-planbord/klant/` met e-mail + wachtwoord en ziet alleen zijn eigen project(en), alleen-lezen: Welkom (status, "zo werkt het bij BROS" = de fasen, aanspreekpunt), Meetstaat met verkoopprijzen (geen kostprijs/marge), Facturatie (verzonden en betaalde facturen, nog te factureren), Planning per fase plus de uren van taken met de schakelaar Klant, gedeelde Documenten en Wie is wie. Bij het eerste bezoek: vuurwerk en "Welkom".

Hoe het afgeschermd is: klanten krijgen rol `klant`; alle interne tabellen zijn enkel leesbaar voor het team (`is_intern()`), klanten lezen via views `klant_*` die alleen de eigen projecten (bouwheer/contactpersoon in Contacten) en alleen klantvriendelijke kolommen bevatten. Een klant die op het Planbord inlogt, wordt naar het portaal gestuurd.

Activeren (eenmalig):
1. Supabase → SQL Editor → `sql/011_klantportaal.sql` → Run (moet `9` teruggeven).
2. Supabase → Authentication → URL Configuration → Redirect URLs: `https://brosinterior.github.io/BROS-planbord/klant/` toevoegen (naast de bestaande).
3. Drive-script: nieuwste `drive/Code.gs` plakken, in `PORTAAL.SERVICE_KEY` de **service_role**-sleutel zetten (Supabase → Project Settings → API → service_role; die sleutel hoort alleen in het script, nooit in de app of in git) → Deploy → Manage deployments → Version: New. Het script stuurt de uitnodigings- en herstelmails via Gmail, dus er is geen SMTP-instelling nodig in Supabase. Afzender = `PORTAAL.VAN` (archief@bros.be): daarvoor moet dat adres in de Gmail van brosburo@gmail.com ingesteld staan als alias (Gmail → Instellingen → Accounts en import → "E-mail verzenden als" → "Nog een e-mailadres toevoegen" → archief@bros.be → SMTP-server smtp.gmail.com, poort 587, TLS, gebruikersnaam archief@bros.be, wachtwoord = een **app-wachtwoord** van archief@bros.be (myaccount.google.com/apppasswords, vereist verificatie in 2 stappen); daarna de bevestigingscode uit de mailbox van archief@bros.be). Staat de alias er niet, dan vertrekt de mail van brosburo@gmail.com met archief@bros.be als antwoordadres. Controleren: in de scripteditor `portaalAliassen()` uitvoeren.
4. `config.js`: `driveScriptUrl` = de Web app-URL van het script (staat er al in); het portaal gebruikt die voor "Wachtwoord vergeten".
5. Instellingen → Klantenportaal: welkomtekst, inleiding werkwijze en contactblok nakijken. Team → Bewerken: functie, foto en korte biografie per medewerker (pagina Wie is wie).

Gebruik per project: projectfiche → Dossier → Contacten → bij de bouwheer "Portaal-toegang geven" (beheer). De klant krijgt een mail met een persoonlijke link, kiest een wachtwoord en is binnen. "Link opnieuw sturen" stuurt een nieuwe link (bv. wachtwoord kwijt). Documenten: schakelaar bij een bestand = delen met de klant (het bestand wordt dan "iedereen met de link mag lezen" op Drive; uitzetten draait dat terug). Uren: de schakelaar Klant bij een taak (Uren-tabblad) bepaalt welke uren de klant ziet. Facturen verschijnen pas bij status verzonden of betaald.

## Akkoord-knop (script 013)

- Meetstaat → **Ter goedkeuring voorleggen**: kies Offerte (alle posten in status Offerte) of Meerwerkvoorstel (meer-/minwerkposten), vink aan wat erin hoort, geef een titel, een toelichting en een datum 'Reageren vóór' (standaard 14 dagen; leeg = geen deadline). Na die datum kan de klant niet meer goedkeuren ("Termijn verstreken") en leg je het opnieuw voor. Het Planbord bewaart een bevroren kopie (posten, hoeveelheden, klantprijzen, totalen) in `goedkeuringen`; latere wijzigingen in de meetstaat raken het voorstel niet. De klant krijgt een mail (via het Drive-script) en ziet het voorstel in het portaal onder **Akkoord**.
- De klant keurt goed met zijn naam en een vinkje, of klikt "Ik heb een vraag / niet akkoord" met een opmerking. De beslissing loopt via de databasefunctie `goedkeuring_beslis()` (controleert dat het zijn project is en dat het voorstel nog open staat) en wordt vastgelegd met naam, e-mail en tijdstip.
- Bij akkoord: offerteposten → status Akkoord; alle posten uit het voorstel krijgen `akkoord_op` (vinkje "✓ klant dd/mm" in de meetstaat, ook in het portaal). BROS krijgt een melding op het rapportadres (info@bros.be), de klant een bevestiging met het overzicht. Bij "niet akkoord" blijven de posten ongewijzigd en staat de opmerking in het paneel **Goedkeuringen door de klant** op de meetstaat; van daaruit kan je intrekken of opnieuw voorleggen.
- Vereist `sql/013_goedkeuringen.sql` en het nieuwe `drive/Code.gs` (actie `gkmail`).

## Notities en verslagen (script 014)

> Sinds 1.63 (script 059) worden actiepunten per verantwoordelijke gebundeld tot één to-dotaak met een checklist — zie *Ontwerptraject, Budgetkompas en to-do's per verantwoordelijke*.

- Projectfiche → tabblad **Notities** (+ Notitie) en hoofdnavigatie **Notities** (alle projecten, zoeken, eigen open actiepunten). Soorten: vergadering, werfverslag, bespreking, feedback klant, notitie — elk met een sjabloon (aanwezig, besproken, beslissingen, afspraken, volgende stap) dat je met "Sjabloon invullen" in het verslag zet.
- Per notitie: datum, aanwezigen (vrije tekst), verslag, verantwoordelijken uit het team én uit de aan het project gekoppelde contacten (aannemers, architect, …), en **actiepunten**: elke regel wordt een taak op het project (wie, deadline, gekoppeld aan de notitie). In de notitie vink je ze af; in de takenlijst staat "📝 <verslag>" bij zo'n taak, en in het taakformulier kan je een taak aan een verslag koppelen. Bij een nieuwe notitie zie je de nog open actiepunten uit vorige verslagen.
- **Delen met de klant**: het verslag en zijn actiepunten (titel, wie, deadline, klaar/open) verschijnen in het portaal onder **Verslagen**; de klant krijgt een mail met het verslag (Drive-script, actie `notitiemail`). Interne opmerkingen horen dan niet in dat verslag — maak daarvoor een aparte notitie zonder deling.
- **Toewijzen aan de klant of een aannemer** (script 015): in het taakformulier en bij de actiepunten kies je onder "Klant en contacten van dit project" een contact in plaats van een teamlid (`taken.contact_id`). De klant ziet zijn actiepunten in het portaal (Welkom-banner, "Jouw actiepunten" onder Verslagen, ook zonder gedeeld verslag) en vinkt ze zelf af via `klant_taak_klaar()`; het Planbord toont de taak met naam en label klant/aannemer.
- Vereist `sql/014_notities.sql`, `sql/015_taken_klant.sql` en het nieuwe `drive/Code.gs`.

## Timing voor de klant (script 017)

- De klant ziet in het portaal onder Planning per fase een van–tot. Die volgt **automatisch** de taken van de fase (vroegste start → laatste einde), tenzij je de fase **vastzet**: projectfiche → tabblad **Planning**, paneel **Timing voor de klant** → Van/Tot invullen (of "Vastzetten" om de huidige taaktiming te bevriezen) en eventueel een toelichting. Een vastgezette fase schuift niet meer mee met de taken; ✕ wist ze en dan volgt ze weer de taken. Tabel `klant_timing` (enkel de vastgezette fasen), view `klant_planning`.
- **Timing delen met de klant** per taak: schakelaar in het taakformulier, of het vinkje in de lijst "Taken met gedeelde timing" onder het paneel. Zo'n taak verschijnt in de klantplanning als regel onder haar fase met titel, van–tot en status (gepland / bezig / klaar) — geen uren, geen wie. Standaard uit; in de takenlijst staat "timing → klant" bij zo'n taak. Kolom `taken.timing_klant`, view `klant_planning_taken`.
- Geen extra werk na het script: bestaande projecten tonen meteen dezelfde (automatische) planning als vroeger.

## AI-assistent in het klantenportaal (script 023 + Edge Function, v1.23)

De klant stelt in het portaal (tabblad **Vragen**) een vraag over zijn dossier; de assistent antwoordt uit de klant-views (verkoopprijzen, klantplanning, facturatie, gedeelde documenten en verslagen — nooit kostprijs, marge of interne notities) en maakt, als BROS iets moet doen, een **taakvoorstel**. Dat komt in het Planbord onder **Voorstellen** (teller in de kopbalk, ook per project onder Vragen) en wordt gemaild naar de verantwoordelijke; pas na Bevestigen (of Aanpassen en bevestigen) wordt het een taak. Weigeren sluit het af met een reden.

- **Waar het draait**: Supabase Edge Function `assistent` (`supabase/functions/assistent/index.ts`). De API-sleutel staat enkel daar als secret. De functie controleert het login-token van de klant, leest het dossier onder zijn rechten, roept het model aan en schrijft gesprek en voorstel met de service-sleutel. Tabellen: `assistent_gesprekken`, `assistent_berichten` (met tokens en geschatte kost), `taak_voorstellen`; RPC's `voorstel_bevestig` en `voorstel_weiger`; view `klant_assistent_berichten`; `projecten.assistent` (per project aan/uit, in het projectformulier).
- **Instellingen → AI-assistent**: aan/uit, model (OpenAI gpt-4o-mini standaard; ook Claude Haiku als `ANTHROPIC_API_KEY` als secret staat), plafond per project en globaal per maand (erboven geeft de assistent de vraag door zonder modeloproep en maakt meteen een voorstel), data uit de planning noemen of enkel de fase, begroeting, routering per onderwerp (planning, facturatie, ontwerp, documenten, klacht, overig; leeg = beheerder; klacht is altijd dringend). Verbruik van de maand met waarschuwing vanaf 80 %.
- **Mail**: Drive-script actie `assistentmail` (aangeroepen door de Edge Function) naar de voorgestelde verantwoordelijke, beheer in kopie, met link naar `…/BROS-planbord/#voorstellen`.
- **Installatie**: (1) `sql/023_assistent.sql` en `sql/024_assistent_portaal.sql` uitvoeren (024 maakt de instelling 'assistent' leesbaar voor de klant; zonder dat blijft het tabblad Vragen verborgen); (2) API-account op archief@bros.be bij OpenAI (platform.openai.com) met betaallimiet, sleutel aanmaken; (3) Supabase → Edge Functions → *Deploy a new function* → *Via editor*: naam `assistent` (een andere naam mag; zet dan de slug uit de URL bij Instellingen → AI-assistent → Functienaam), inhoud van `supabase/functions/assistent/index.ts` plakken, deployen; daarna bij de functie **Verify JWT with legacy secret uitzetten** (de functie controleert het token zelf) en onder *Secrets* `OPENAI_API_KEY` toevoegen; (4) `drive/Code.ingevuld.gs` opnieuw plakken en deployen; (5) pushen. Test eerst met Phil als klant op een testproject.
- **Privacy**: er gaan dossiergegevens van de klant naar de modelleverancier (API-gebruik wordt niet voor training gebruikt); vermeld dit in de privacyverklaring van het portaal. Per project uit te zetten.

## Tekenmodule — tabblad Plannen (script 030, v1.32.1)

Vervangt stap voor stap Vectorworks 2D voor de UV-plannen (bouwplan: Claude Doc "Bouwplan BROS Tekenmodule"). Code: `tekenen.js` (editor), `symbolen.js` (symbolenbibliotheek), `vendor/dxf-parser.js`. **Niet verwijderen bij updates** (zie de waarschuwing bovenaan).
- **Fase 1 — onderlegger:** plan toevoegen met een pdf (elke gekozen pagina wordt een plan; basisafbeelding 4800 px, bij inzoomen tekent pdf.js de zichtbare zone scherp uit het origineel), dxf (lijnen, polylijnen met bogen, cirkels, bogen, blokken, teksten, maten) of een afbeelding. Bestanden in de bucket `werf` onder `<project>/tekenen/`. Schaal: pdf → `s = breedte_pdf_mm / breedte_px × schaal`; dxf → `$INSUNITS`; scan/foto → kalibreren met twee punten (K).
- **Fase 2 — techniekenlaag (v1.32.0):**
  - *Symbolen* (S of het palet rechts): klik = plaatsen, klik en sleep = draaien (per 15°, ⌥ = vrij), ⌘L / ⌘⇧R = 90°, = = spiegelen. Wandsymbolen (stopcontact, schakelaar, applique …) vangen op de muren van een dxf-onderlegger en draaien mee naar de ruimte. Per symbool: kring (C0.1), hoogte (het label `H=…` verschijnt enkel als ze afwijkt van de standaardhoogte), label, status nieuw/bestaand (bestaand = blauw), laag. Het label sleep je los van het symbool.
  - *Tekst* (1) en *tekst met pijl* (⌥1: klik de pijlpunt, dan de tekst; pijl of punt). *Lijn* (2) en *polylijn* (5) met stijl: gewone lijn, KW, WW, afvoer (met diameter), LED-strip (met lengte), wachtbuis. *Schakelverbinding* (3): gebogen stippellijn van schakelaar naar lichtpunt. *Maatlijn* (N): twee punten en de afstand.
  - *Bewerken zoals in Vectorworks:* X selectie (kader: links→rechts = volledig erin, rechts→links = raakt), slepen = verplaatsen (⌥ = kopie), grepen op lijnen/maten/pijlen, ⌥= roteren (middelpunt, begin, eind), ⇧M verplaatsen met punten, ⌘M verplaatsen met X/Y, ⌘D dupliceren, ⌘C/⌘X/⌘V (⌘⌥V = op dezelfde plaats), ⌘⇧H/⌘⇧V spiegelen, ⌘F/⌘B volgorde, ⇧-pijltjes = 10 mm duwen, Tab = lengte en hoek intikken tijdens het tekenen, ⌘Z/⌘Y ongedaan maken/opnieuw, Shift = recht, ⌥ ingedrukt = niet vangen. Vangen op eindpunten en middelpunten (van de dxf én van getekende objecten). *Slimme hulplijnen* (v1.32.1, zoals de smart points van Vectorworks): elk grijppunt waar je over beweegt, wordt onthouden; kom je daarna horizontaal of verticaal in lijn met zo'n punt of met een punt van een object op het scherm, dan verschijnt een roze stippellijn en vang je op die lijn (ook op het kruispunt van twee lijnen) — bij plaatsen, tekenen, grepen en verplaatsen; ⌥ = uit, bij slepen ⌘ = uit. In Safari ⌃M in plaats van ⌘M. `?` in de editor toont alle sneltoetsen.
  - *Bewaren:* elk object is een rij in `plan_objecten` (wereld-mm; `geo` + `props`), bewaard per wijziging (± 0,7 s, met opnieuw proberen bij een netwerkfout). Collega's die hetzelfde plan open hebben, zien de wijzigingen live (realtime op `plan_objecten`).
  - *Bladen en pdf:* een blad is een combinatie van lagen op papier: standaard **Technieken** (alles), **ELEK** (elektro, verlichting) en **HVAC** (sanitair, HVAC), aan te passen en uit te breiden (+ Blad). Per blad: naam, bladtitel, papier A0–A4, legende (enkel wat op het blad staat, optioneel met aantallen), hoogteregel, kader verplaatsen. ⤓ Pdf maken = vectorpdf met titelblok en legende in de BROS-huisstijl van de plannen; een pdf-onderlegger gaat als vector mee (grijstinten en dekking blijven), een dxf als lijnen. Optie: ook bewaren in Drive › `Plannen/PDF` (en in Documenten). Bestandsnaam `ddmmjj_Klant_Blad.pdf`. De bladen staan in `tekenplannen.lagen.bladen` — geen nieuw sql-script.
  - *Aantallen:* het zijpaneel telt de symbolen (en meters leiding) op de zichtbare lagen — voorbereiding op fase 3 (koppeling met de meetstaat).
- **Tekenschaal:** symbolen en tekst zijn in papier-mm getekend en staan op het plan × de tekenschaal (1:50 → × 50), zoals in Vectorworks. Een andere tekenschaal maakt ze dus groter of kleiner op het plan.
- **Tabellen:** `tekenplannen` (onderlegger, kalibratie, lagen + bladen), `plan_objecten`, `plan_versies` (fase 3), `plan_symbolen` (38 symbolen met standaardhoogte; beheer kan naam, hoogte en actief aanpassen — de tekening zelf staat in `symbolen.js`).
- **Volgende stap (fase 3):** symbool ↔ meetstaatpost en telling naar de meetstaat, plan delen in het klantenportaal, versies.

## Aannemersportaal (script 025 + drive/Code.gs, v1.24)

Een aannemer, leverancier of studiebureau logt in op `…/BROS-planbord/aannemer/` met e-mail + wachtwoord (één login per contactpersoon) en ziet **alleen de projecten waaraan hij als contact gekoppeld is** (Dossier › Contacten, elke rol behalve bouwheer/contactpersoon) en de loten die daar bij hem staan. Nooit kostprijzen, marges, klantprijzen, uren of prijzen van andere aannemers.

Wat hij kan:
- **Werfpunten**: de vaststellingen die aan hem toegewezen zijn (foto's, ruimte, lot, deadline, pin op het plan). Hij meldt ze **opgelost met bewijsfoto** en/of opmerking (`aannemer_vaststelling_melden`); BROS zet ze daarna op gecontroleerd. De gekoppelde taak en de status in het Planbord lopen mee. Op de werf gebruikt hij dezelfde login in de **werfmodus** (`werf/`): enkel zijn punten, enkel opgelost melden en foto's toevoegen, ook zonder bereik.
- **Plannen** (alle werfplannen van het project, met zijn pins), **Documenten** (bestanden met de schakelaar *aannemers* in Dossier › Documenten — naast *klant*) en **Werfverslagen** (verslagen die naar zijn e-mailadres gemaild zijn, plus verslagen met de knop *Aannemers* in de lijst Werfverslagen).
- **Planning**: de fasen met de gedeelde timing en de taken met "timing delen" (zelfde als in het klantenportaal).
- **Prijsaanvragen**: BROS stuurt vanuit projectfiche › Meetstaat › *Prijsaanvragen* → *+ Prijsaanvraag* een aannemer de posten van één of meer loten (hoeveelheden en eenheden; de aannemer krijgt een mail, en als hij nog geen login heeft zit de uitnodiging erbij). *Reageren vóór* staat in de mail en in zijn portaal; vanaf script 028 stuurt het Drive-script elke week automatisch een herinnering zolang de aanvraag open staat (werkdagen vanaf 8 u, via de uurlijkse trigger van `digestInstall()`; na 4 herinneringen stopt het en mailt het de projectlead één keer). Indienen of *Afsluiten* stopt de herinneringen; de lijst toont hoe vaak er herinnerd is. Hij vult per post een eenheidsprijs en opmerking in (bewaard bij verlaten van het veld) en dient in; BROS krijgt een mail. *Vergelijken* zet de aanvragen naast elkaar en naast de huidige kostprijs (laagste prijs groen); *Overnemen* zet de ingevulde prijzen van die aannemer als kostprijs in `meetstaat_prijzen` (enkel beheer; de klantprijs volgt via de marge) en mailt de aannemer dat zijn prijzen weerhouden zijn. *Herinneren*, *Afsluiten* en verwijderen zitten in dezelfde lijst.
- **Vragen**: een vraag of melding voor BROS wordt een **taakvoorstel** met bron *aannemer* in de wachtrij Voorstellen (routering per onderwerp uit Instellingen → AI-assistent, klacht = dringend), met een mail naar de verantwoordelijke (antwoorden kan rechtstreeks per mail). Bevestigen maakt er een taak van; weigeren met een reden = het antwoord dat de aannemer in zijn portaal leest. Daaronder zijn actiepunten uit verslagen (afvinken).

Activeren (eenmalig):
1. Supabase → SQL Editor → `sql/025_aannemersportaal.sql` → Run (moet `11` teruggeven).
2. Supabase → Authentication → URL Configuration → Redirect URLs: `https://brosinterior.github.io/BROS-planbord/aannemer/` toevoegen.
3. Drive-script: nieuwste `drive/Code.gs` als `Code.ingevuld.gs` plakken (nieuwe acties `prijsaanvraagmail` en `voorstelmail`, `invite` met rol, `PORTAAL.URL_AANNEMER`) → Deploy → Manage deployments → Version: New.
4. Edge Function `assistent` opnieuw plakken (weigert nu aannemerslogins) en pushen.

Gebruik: Dossier › Contacten → bij een aannemer de knop **Aannemersportaal** (beheer) → hij krijgt een mail met een persoonlijke link. Instellingen → Klantenportaal toont wie toegang heeft (klant/aannemer). Een aannemer die op het Planbord of het klantenportaal inlogt, wordt doorgestuurd.

## Documenten per aannemer delen (script 053, v1.56)

Een document deel je niet meer met "de aannemers" van een project, maar **bewust met gekozen aannemers**. Een aannemer ziet in zijn portaal enkel de bestanden die met hém gedeeld zijn — niet met wie je ze nog deelt, en dus ook niet wie er nog aan het project werkt.

- Dossier › Documenten → bij een bestand de knop **aannemers** → vink de aannemers aan (Alles aanvinken / Niemand). Het aantal staat op de knop; met de muis erover zie je de namen.
- Wie later aan het project gekoppeld wordt, ziet de eerder gedeelde bestanden niet vanzelf. Koppel je een aannemer los van het project, dan vervallen zijn gedeelde bestanden van dat project.
- Meldingsmail: elke aannemer krijgt één gebundelde mail met enkel zijn eigen nieuwe bestanden.
- Bij de overstap blijft alles zoals het was: wat nu met "de aannemers" gedeeld is, wordt gedeeld met de aannemers die vandaag aan dat project gekoppeld zijn (zonder nieuwe mail). Kijk die lijst gerust na en vink uit wat een aannemer niet hoeft te zien.

Activeren: Supabase → SQL Editor → `sql/053_documenten_per_aannemer.sql` → Run (na 052; de controle toont tabel | deelacties | documenten | `53`). Daarna het nieuwe `drive/Code.gs` als `Code.ingevuld.gs` plakken en een nieuwe versie online zetten (meldingsmail per aannemer). Tot dat gebeurd is, vertrekt er geen documentenmail naar aannemers — nooit één met de bestanden van een ander.

## Marges zonder offerte van een aannemer (script 052, v1.55) — enkel beheer

Veel meetstaten zijn met klantprijzen uit Excel ingelezen: kostprijs = klantprijs, marge 0 %. Daardoor zag de financiële planning daar € 0 marge. Nu duid je per post of per lot aan of er een **offerte van een aannemer** achter zit en hoeveel **marge** BROS op de rest heeft.

- **De klantprijs verandert nooit.** De marge bepaalt enkel de *geraamde* kostprijs: kost = klantprijs / (1 + marge %) of klantprijs − marge in €. Die geraamde kost telt in de marge van de meetstaat (≈) en in de financiële planning.
- Meetstaat › knop **Marges** (beheer, niet in klantweergave): per lot een bron en een marge, per post een bron en een marge. Typ `25` (= 25 % op de kostprijs) of `€ 1.500` (bedrag; voor een lot evenredig verdeeld over de geraamde posten). Leeg = overerven: **post › lot › standaard van het project › algemene standaard** (Financiële planning › Uitgangspunten, 25 %).
- **Bron automatisch**: gegund via een prijsvraag of met een eigen kostprijs/marge (≠ 0 %) = offerte aannemer (de ingevulde kostprijs telt), en lot 21 (extra budget bouwheer) telt als doorgerekend zonder marge; al de rest = raming. Een marge groter dan de klantprijs geeft hoogstens kost 0; posten met klantprijs 0 krijgen geen marge. Per lot of post kan je dat omzetten (*Offerte aannemer* / *Geen offerte (raming)*).
- De standaardmarge van een project zet je bovenaan in Marges of in Financiële planning › project (veld *Standaardmarge zonder aannemersofferte*).
- Alleen beheer ziet of wijzigt dit (tabel `ms_raming`, RLS). Klanten, aannemers en medewerkers zien niets; de pdf/Excel voor de klant blijven ongewijzigd.

Activeren: Supabase → SQL Editor → `sql/052_marges_raming.sql` → Run (na 051; controle `1 | 1 | 52`). Optioneel: nieuw `drive/Code.gs` (neemt `ms_raming` mee in de wekelijkse back-up) als `Code.ingevuld.gs` plakken en een nieuwe versie deployen.

## Grondplannen per verdieping (script 072 + verwerkingscomputer, v1.81)

- Renders › **Grondplannen per verdieping**: per verdieping één plan (`render_beelden` soort `grondplan`, kolom `verdieping`, opslag `renders/<project>/grondplan/`). Opladen via `render_grondplan_bewaar` (vervangt het plan van dezelfde verdieping) en verwijderen via `render_grondplan_weg`.
- `render_presentatie_nieuw(…, p_grondplannen)` (zelfde regels als `render_presentatie_maak`) legt de plannen vast (`grondplan_ids`). `presentatie_claim` geeft de plannen en de verdieping per ruimte mee, maar enkel aan een verwerkingscomputer met `info.grondplannen` (1.81+).
- De verwerkingscomputer ordent per verdieping (`presentatie_volgorde_verdiepingen`): grondplan, stalenborden, renders. Volgorde: -1 kelder, 0 gelijkvloers, 1, 2 …, zolder, en achteraan wat geen verdieping heeft. De generator kent het paginatype `grondplan:spec.json` (pdf blijft vector).
- Activeren: `sql/072` uitvoeren (controle `1|2|3|72`), op de Mac mini de map bijwerken en `verwerker/installeer.sh` opnieuw uitvoeren, en pushen.

## Arbeiders en werkportaal (script 071 + drive/Code.gs, v1.80)

- Meer ▾ → **Arbeiders** (enkel beheer): "+ Arbeider" maakt een login via het Drive-script (actie `arbeiderlogin`, uitnodigingsmail met een link naar `arbeider/`). Daar koppel je ook projecten en stuur je de login opnieuw.
- **Uren**: tabel `werk_uren` met status ingediend, goedgekeurd of teruggestuurd. Een beheerder of medewerker keurt goed met `werk_uren_beoordeel`. Goedgekeurde uren komen in `uren`, en bij "taak is klaar" gaat de taak op afgewerkt.
- **Kastickets**: tabel `kastickets` met de foto in de privé opslag `kastickets/<arbeider>/…jpg`. Na goedkeuring (`kasticket_beoordeel`, enkel beheer) mailt het Drive-script de foto naar `YUKI_INBOX` (standaard bros@yukiworks.be). Dat gebeurt meteen (actie `kasticketmail`) en elk uur als vangnet. Privé betaalde tickets vink je af met `kasticket_terugbetaald`.
- **Tabblad Info** (Planbord, aannemersportaal via de view `aan_klantinfo`, werkportaal): werfadres met Google Maps en route, bellen (`tel:`) en mailen (`mailto:`).
- Activeren: `sql/071` uitvoeren (controle `3|8|1|71`), het nieuwe `drive/Code.gs` online zetten (nieuwe implementatie) en pushen. Voeg in Supabase → Authentication → URL Configuration → Redirect URLs ook `https://brosinterior.github.io/BROS-planbord/arbeider/` toe.

## Beveiliging (script 090 + mfa.js + beveiliging.js + drive/Code.gs, v2.2) — zie ook BEVEILIGING.md

- Tweestapsverificatie: `mfaPoort()` in `start()` vóór het laden (code vragen of, als `mfa_verplicht()`, laten instellen); `mfaAccount()` onder je naam; `vMfaPaneel()` en `vBeveiligingPaneel()` in Instellingen. Databank: `mfa_aal()`, `mfa_verplicht()`, `mfa_ok()`, `mfa_overzicht()`; `is_intern()`/`is_beheer()` vragen aal2 als het verplicht is; trigger `mfa_instelling_guard` (aanzetten enkel met aal2). Drive-script: `caller()` → `tokenAal()` en `mfaVerplichtGS()`.
- CSP-meta in elke HTML; `beveiliging.js` eerst geladen (frame-buster, `rndId()`, `data-herlaad`, `data-stop`, `window.__csp`). Nooit meer `onclick=`/inline `<script>` of scripts van een CDN — nieuwe bibliotheken in `vendor/`.
- `beveiliging_log` + triggers op `profiles` en `instellingen`; `beveiliging_signalen(uren)` (enkel service-sleutel) voor `beveiligingAlarm()` in het Drive-script.
- Testen: `tests/t220_aanval.py`, `tests/t221_xss.py`, `tests/t222_mfa.py`, `tests/t222_gs.js` (gedeelde opbouw: `tests/lib/slachtoffer.py`).
- Activeren: `sql/090` uitvoeren (controle `0|f|1|90`), het nieuwe `drive/Code.gs` online zetten, de Edge Function `assistent` opnieuw uitrollen, pushen. Daarna: tweestapsverificatie zelf instellen, opnieuw inloggen met code, verplicht zetten.

## Urenstaat per taak van een arbeider — regie (script 089 + regie.js, v2.1)

- `taak_posten` (taak ↔ `meetstaat_posten`, team): in het taakformulier via `rgVelden` / `rgNaBewaar`.
- `rgData(taak)`: werkuren (`werk_uren`, soort werk, niet teruggestuurd) per dag en per arbeider; rijtijd van die dag op dat project naar rato van de uren op de taak (rijtijd mét `taak_id` telt volledig); kastickets van dezelfde arbeider(s), hetzelfde project, tussen de eerste en laatste werkdag; `msBedrag` = klantprijs (`rowSigned`) van de gekoppelde posten en hun meer-/minwerk.
- Klaar om te bekijken (`rgTeBekijken`, enkel beheer): taak `done`, geen uren meer `ingediend`, nog geen rij in `urenstaten`. Verschijnt in Te behandelen (wacht.js, `wjFacturen`), in de cockpit (`cpOpen`) en in `rgPaneel` (Facturatie).
- `urenstaten` (enkel beheer, uniek per taak): `gevorderd` (met `ms_post_ids` van de aangemaakte meerwerkposten, groep "Regie", marge 0) of `afgehandeld`; `detail` = dagen, aangevinkte tickets, rijtijd aan/uit.
- Vorderen: `msInsert` (status meerwerk) en daarna `gkForm(pid, "meerwerk", ids)` — de derde parameter vinkt enkel die posten aan en laat de aannemerskeuze weg (eigen arbeiders).
- Uurprijs en btw op tickets: instellingen `regie` = `{"uurprijs": 70, "btw_tickets": 21}`.
- Activeren: `sql/089` uitvoeren (controle `2|70|89`), het nieuwe `drive/Code.gs` (back-uplijst) online zetten en pushen.

## Vijf vaste plekken, projectcockpit, gebruiksmeting en dagmail (script 088 + hubs.js + drive/Code.gs, v2.0)

- Hoofdbalk en gsm-balk: **Vandaag · Projecten · Planning · Financieel · Mensen** (`HUBS` in hubs.js). Elke plek heeft een rij tabbladen (`hubSub`) met de bestaande schermen (`S.view` ongewijzigd) en onthoudt het laatste tabblad (localStorage `bros.hub`).
  - Vandaag = `overzicht` (Te behandelen), `mijnwerk`, `uren`, `notities` · Projecten = `projecten`, `voorstellen`, `naservice` · Planning = `planning` (Fasen), `uitvoering` (Week), `taken` (Lijst) · Financieel = `aankoop` (beheer), `rapporten` · Mensen = `contacten`, `team`, `arbeiders` (beheer).
  - Het menu Meer verdwijnt (`navMeer` wordt niet meer getoond; `MEER_TABS` en `navMeerItems` blijven als bron voor wie wat ziet). Een nieuw scherm hoort in `HUBS` én in de functiekaart (`FUNCTIEKAART`).
- **Te behandelen** (wacht.js, id `wachtopjou`): de bestaande lijst plus naservice- en opleverpunten, reacties op het ontwerp, aannemer die een datum niet kan; beheer ook arbeiders te keuren en de controlelijst van de uitvoering. Groep "Wacht op klant of aannemer (te laat)" uit `cpOpen`. `tbTeller()` = het getal bij Vandaag.
- **Wie is aan zet**: `AANZET` / `azPill` (BROS aan zet · wacht op klant · wacht op aannemer). Kolom "Aan zet" in de projectenlijst (`cpAanZetCel`).
- **Projectcockpit** (`S.ptab = "cockpit"`, `vCockpit`): een ander project opent hierop. Fase, volgende stap, open punten per partij (`cpOpen`), financieel in het kort (beheer), de komende 2 weken. De groepen van tabbladen volgen `cpStand` (ontwerp → uitvoering → nazorg); in ontwerp geen Oplevering/Naservice.
- **Gebruiksmeting** (`gebruik`, `gebruik_tel(scherm)`): na elke render één telling per nieuw scherm (`gbNaRender`; projecttabbladen als `p:<tab>`). Enkel beheer leest; Instellingen › Gebruik (`vGebruikPaneel`) toont 30 dagen en wat niet geopend werd. Klant, aannemer en arbeider tellen niet mee; ouder dan 180 dagen wordt opgeruimd.
- **Functiekaart** (`S.view = "functiekaart"`, onder je naam en via "Wat staat waar?"): elke functie, voor welke rol, portalen en automatische mails; filter per rol.
- **Dagmail** (`dagmailTeam` in drive/Code.gs, vanuit `onderhoud`): elke werkdag vanaf 7 u één mail per actief teamlid met wat op hem of haar wacht; niets → geen mail. Medewerkers krijgen de meldingen van hun eigen projecten (lead). Aan/uit in Instellingen (instellingen `dagmail`). Proef: `dagmailProef()`.
- Activeren: `sql/088` uitvoeren (controle `1|1|88`), het nieuwe `drive/Code.gs` online zetten en pushen.

## Uitvoeringsplanning (script 086 + uitvoering.js + drive/Code.gs, v1.98)

- `inzet` (taak, persoon, dag, uren, uniek per taak/persoon/dag) is de planeenheid voor arbeiders. Een taak blijft een periode met een totaal aantal uren.
- `afwezigheden` met `user_id` leeg = iedereen (feestdag, bouwverlof, weerverlet). `be_feestdagen(jaar)` berekent de Belgische feestdagen; 2026–2028 zijn al ingevuld.
- `taken.aannemer_bevestiging` (`ok`/`nee`) met `aannemer_bevestigd_start/eind`: een bevestiging geldt enkel voor die datums. De aannemer bevestigt met `aannemer_taak_bevestig`; `aan_taken` toont start en bevestiging.
- `uitvoering.js` bevat het scherm Meer › Uitvoering:
  - weergaven per werf en per persoon;
  - een controlelijst;
  - het formulier voor inzet per dag;
  - de afwezigheden;
  - op de gsm een lijst per dag.
- Drive-script:
  - `aannemerPlanningMelden` (documentenDigest): één mail per aannemer per datum (`taken.aannemer_gemeld`).
  - `planningWijzigingenMelden` (elk uur): vergelijkt per arbeider wat hij van vandaag tot overmorgen doet met de vorige ronde (scripteigenschap `PLAN_SNAP_<id>`). Bij een wijziging volgt één mail, tussen 7 en 21 u.
  - De agenda "BROS - uitvoeringen" vermeldt de ingeplande dagen in de beschrijving.
- Activeren: `sql/086` uitvoeren (controle `2|30|1|86`), het nieuwe `drive/Code.gs` online zetten en pushen.
- v1.99 (script 087):
  - Weekbord (per persoon): slepen met `data-sleep` (`taak:<id>` of `inzet:<id>`) naar een cel `data-drop="<user>|<dag>"`; `uvVerzet` past `inzet` en zo nodig `assignee`/`start`/`eind` aan en roept daarna `arbNaTaak` op.
  - Projecten (`uvProjecten`): gepland (`taken.uren_gepland`) ↔ ingepland (`inzet`) ↔ gewerkt (`werk_uren`, niet teruggestuurd).
  - Dagstaten (`arbDagstaat`): kolom Gepland uit `inzet`; de controlelijst meldt geplande dagen van de voorbije 7 dagen zonder ingave en zonder afgesloten dag.
  - Agenda: heeft een taak inzet, dan maakt het Drive-script per dag een item (merktekens `pbInzet` / `pbDag`, id in `inzet.agenda_event_id`) en verdwijnt het periode-item. Zonder script 087 blijft het één item per taak.
  - Activeren: `sql/087` uitvoeren (controle `2|87`), het nieuwe `drive/Code.gs` online zetten en pushen.

## Vragen en klachten doorgeven aan een aannemer (script 085 + drive/Code.gs, v1.97)

- `voorstel_doorgeven(voorstel, contact, titel, omschrijving, deadline, antwoord)` (team): maakt van een taakvoorstel een werfpunt (`vaststellingen`) voor de aannemer.
  - Het werfpunt is meteen open, met `gemeld_door_klant` of `gemeld_door_aannemer` van wie de vraag stelde.
  - Is het project voorlopig opgeleverd, dan wordt het een naservicepunt dat meteen toegewezen is (`naservice_actie 'toewijzen'`).
  - De aannemer wordt zo nodig aan het project gekoppeld. Het voorstel krijgt `vaststelling_id` / `naservice_id` / `doorgegeven_aan`. Optioneel komt er een antwoord, zoals bij `voorstel_beantwoord`.
- `naservice_punten.uitvoerder_verborgen`: de klant ziet bij zo'n punt geen naam van de aannemer (`klant_naservice_punten.uitvoerder` is dan leeg).
- Drive-script, actie `werfpuntdoorgeven`: één mail aan de aannemer met het punt, de werf, de deadline en de knop naar zijn portaal. Voor een naservicepunt gaat de gewone `naservicemail`.
- Activeren: `sql/085` uitvoeren (controle `3|1|85`), het nieuwe `drive/Code.gs` online zetten en pushen.

## Facturatie per vennootschap (script 084 + drive/Code.gs, v1.96)

- Tabel `project_lot_vennootschap`: per project per lot wie factureert. Geen rij = BROS; de functie `lot_vennootschap(project, lot)` geeft de vennootschap terug. `vorderingen.vennootschap` (standaard `bros`).
- Drie triggers bewaken de samenhang:
  - een regel van een vordering moet bij een lot van dezelfde vennootschap horen;
  - een vordering wisselt enkel van vennootschap zolang ze opgemaakt is;
  - een lot wisselt niet meer zodra het in een factuur van een andere vennootschap staat.
- `yuki_facturen.vennootschap` met een unieke sleutel `(vennootschap, factuurnummer)`. `yuki_koppel` koppelt enkel binnen dezelfde vennootschap.
- Drive-script:
  - Yuki-scripteigenschappen per vennootschap: `YUKI_…` voor BROS, `YUKI_<CODE>_…` voor de andere (bv. `YUKI_BIGR_API_KEY`, `YUKI_BIGR_ADMIN_NAAM`/`_ADMIN_ID`, `YUKI_BIGR_FACTUUR_ADMIN_ID`).
  - Btw-codes, omzetrekening, betaaltermijn en de tekst bij 6 % vallen terug op die van BROS.
  - De verwerking van de Yuki-mails blijft enkel voor BROS. Test de koppeling met `yukiApiTestBigr()`.
- Betaalgegevens: `vennootschappen.begunstigde/iban/bic/btw_nummer/adres`. Het klantenportaal krijgt ze via de view `klant_vordering_betaalinfo` (`vn_*`), enkel bij facturen van een andere vennootschap dan BROS. De herinneringen gebruiken ze ook.
- Activeren: `sql/084` uitvoeren (controle `1|3|1|84`), het nieuwe `drive/Code.gs` online zetten en pushen.

## Werkdag van de arbeider, vennootschappen en agenda (script 083 + drive/Code.gs, v1.95)

- **Mijn dag** (werkportaal, eerste tabblad): per dag de uren per taak of project, **rijtijd** (per project, `werk_uren.soort = 'rijtijd'`), **kilometers** met traject, de **uitgaven** met foto en betaalwijze, en **Dag afsluiten** (`werkdag_afsluiten`, tabel `werk_dagen`). Afsluiten kan enkel met uren (of een reden zoals verlof) en met uitgaven (of het vinkje "geen uitgaven"). Heropenen kan (`werkdag_heropenen`).
- **Betaalwijzen** van een uitgave: op rekening, overschrijving, bankkaart, kredietkaart, tankkaart, contant uit de kas (telkens van de vennootschap) en privé. Enkel privé komt bij Terug te betalen. Oude tickets met "kaart BROS" blijven geldig.
- **Vennootschappen** (tabel `vennootschappen`: BROS en BIGr): elke arbeider valt onder één vennootschap (`profiles.vennootschap`, enkel beheer). Bij het indienen krijgt het ticket die vennootschap mee. Het Drive-script mailt een goedgekeurd ticket naar de Yuki-inbox van die vennootschap. BROS zonder inbox gebruikt `YUKI_INBOX`. Voor BIGr wacht het ticket tot de inbox ingevuld is (Meer ▾ › Arbeiders › Vennootschappen en agenda).
- **Agenda "BROS - uitvoeringen"** (Google-agenda van het scriptaccount): de taken van actieve arbeiders, met het werfadres. Een taak met een uur komt als afspraak, anders als dag(en).
  - Het Drive-script werkt de agenda elk uur bij (`onderhoudUur`). Het Planbord roept na een wijziging aan zo'n taak meteen de actie `uitvoeringsync` op (`arbNaTaak` in arbeiders.js).
  - Items dragen het merkteken `pbTaak`; wat zonder merkteken in de agenda staat, blijft ongemoeid.
  - Elke actieve arbeider krijgt leesrecht op `profiles.agenda_email` (leeg = zijn login). Wie niet meer actief is, verliest het. Dat delen gebeurt via de Calendar-API: zet in de scripteditor bij Services de Google Calendar API aan.
  - Op werkdagen staat er om 17:30 "Uren en uitgaven ingeven". De arbeider zet zelf één keer de meldingen voor die agenda aan op zijn gsm.
- **Mail om 20 u** (`werkdagHerinneringen`, elk uur via `onderhoudUur`): op werkdagen één keer naar de arbeider die zijn dag nog niet afsloot, maar alleen als hij die dag een taak, uren of uitgaven had.
- **Planbord › Meer › Arbeiders**:
  - dagstaten van de laatste 14 dagen (werk, rijtijd, km, uitgaven, afgesloten);
  - per arbeider de vennootschap en het Google-adres voor de agenda;
  - de Yuki-inbox per vennootschap;
  - de knop "Agenda nu bijwerken".
- Activeren: `sql/083` uitvoeren (controle `2|2|8|83`), het nieuwe `drive/Code.gs` online zetten (nieuwe versie) en pushen. Tests: `tests/t95.py`, `tests/t95_gs.js`.

## Naservice (script 069 + drive/Code.gs, v1.77)

- Je vinkt de voorlopige oplevering aan in Project › Werf › Naservice. Standaard loopt de termijn 12 maanden. Bij woningbouw (Wet Breyne) moet er minstens 1 jaar tussen voorlopige en definitieve oplevering liggen; anders volgt de termijn de overeenkomst.
- Punten komen binnen via het klantenportaal (met foto's) of worden door BROS geregistreerd (mail, telefoon, bezoek). Elke stap gaat via de databankfunctie `naservice_actie` en komt in `naservice_gebeurtenissen`, die niet te wijzigen is.
- Het Drive-script mailt elk uur, per punt gebundeld (`naserviceMeldingen`). Een melding uit een portaal gaat meteen (actie `naservicemail`).
- Na de termijn levert `naserviceOpleveringen` definitief op, met een pv (pdf) in Documenten/Oplevering. Open punten staan erop als voorbehoud. Met de actie `oplevering` maakt een beheerder het pv na een manuele definitieve oplevering.
- Activeren: `sql/069` (controle `7|2|5|69`), nieuw `drive/Code.gs`, pushen.
- 1.78 (script 070, controle `5|1|70`): een beheerder past de datum aan van een geregistreerde actie of van een door BROS geregistreerde ontvangst (`naservice_datum`). De oorspronkelijke datum, wie, wanneer en waarom blijven bewaard.

## Meer-/minderwerk naar de aannemer (script 068 + drive/Code.gs, v1.76)

- Bij een meer-/minwerkvoorstel kies je minstens één aannemer. Een externe partij kan erbij en wordt aannemer op het project.
- Na de goedkeuring door de klant volgt een bevestiging in pdf zonder prijzen (Documenten/Meerwerk). Ze wordt gedeeld in het aannemersportaal en gemaild met bijlage (actie `mwmail` in het Drive-script). De aannemer klikt **Ontvangen**: naam, login, tijdstip en IP worden vast bewaard.
- Activeren: `sql/068` (controle `7|1|1|68`), nieuw `drive/Code.gs`, pushen.

## Afspraak met meerdere mensen van BROS (script 067 + drive/Code.gs, v1.74)

Taakformulier › Afspraak ter plaatse › **Ook mee van BROS** (`taken.afspraak_team`). Het Drive-script zet iedereen die meegaat als gast op het agenda-item in de BROS-agenda (geen aparte uitnodigingsmail), met ieders initialen in de titel. In het Planbord staat de afspraak bij Uren, Mijn werk en Wacht op jou van elke collega die meegaat. Activeren: `sql/067_afspraak_team.sql` (controle `1|1|67`), nieuw `drive/Code.gs`, pushen.

## Mijn werk, Google Agenda in Uren, Naar Yuki (script 066 + drive/Code.gs, v1.73)

- **Mijn werk**: alles op jouw naam uit alle projecten op één lijst, gesorteerd op datum (zie CHANGELOG 1.73).
- **Google Agenda in Uren**: vraagt het nieuwe Drive-script (actie `agendaweek`); afspraken horen bij wie deelnemer is of wiens initialen vooraan in de titel staan.
- **Naar Yuki**: zet in het Drive-script de scripteigenschap `YUKI_FACTUUR_ADMIN_ID` op het id van de administratie van BROS. dnf kan geen proefadministratie aanmaken; de factuur komt bij Te verzenden. Zonder die eigenschap gaat er niets naar Yuki. Standaard (1.79, volgens dnf): btw-code 21 % = 1, 12 % = 21, 6 % = 2; omzetrekening 700000; betaaltermijn 15 dagen; bij 6 % de wettelijke vermelding in de opmerkingen. Optioneel overschrijven met `YUKI_BTW_<tarief>` (0 % vraagt `YUKI_BTW_0`), `YUKI_OMZET_REKENING`, `YUKI_TEKST_6`, `YUKI_BETAALTERMIJN` of `YUKI_SALES_URL`.
- Activeren: `sql/064`, `065` en `066` in volgorde (controles `2|1|2|64`, `1|…|65`, `2|1|66`), nieuw `drive/Code.gs`, pushen.

## Sneller laden (script 065, v1.72)

Elke wijziging laat een regel na in `pb_wijzigingen` (tabel, sleutel, I/U/D — geen inhoud; 3 dagen bewaard). Het Planbord luistert op één realtime-kanaal en haalt enkel gewijzigde rijen op; na een pauze enkel wat sindsdien veranderde. Zware tabellen laden na het eerste scherm.

## Uren als weekagenda (uren-week.js, v1.69 — geen databasescript)

- **Weergaven:** Agenda (standaard), Team en Lijst (`vUrenLijst` in app.js, de vroegere tabel); de keuze blijft per browser (`bros.uw.modus`). app.js `vUren` roept `vUrenWeek` aan; `render()` wacht zolang er gesleept wordt (`uwBezig`).
- **Agenda:** `uren` met `tijd_van` (en `tijd_tot`, anders van + uren) als blokken, 1 px per minuut, per kwartier; overlappende blokken naast elkaar. Slepen bewaart `datum`, `tijd_van`, `tijd_tot` (verlengen ook `uren`) via `dbUpdate`; nieuw via `hoursForm` met voorinvulling. Bewerken enkel voor jezelf of als beheer (zoals de RLS van `uren`).
- **Afspraken:** `taken` met `afspraak` en `assignee` = de medewerker; geboekt = er bestaat een `uren`-rij met die `taak_id`, dezelfde medewerker en `datum = start`. "Niet gewerkt" wordt per browser onthouden (`bros.uw.weg.<user>`). `uwWachtItems()` geeft het item voor Wacht op jou.

## Eigen beelden in de A3-presentatie (script 063, v1.68)

- **Installeren:** `sql/063_presentatie_eigen_beelden.sql` uitvoeren (controle `1 | 2 | 63`) en pushen. De Mac mini en het Drive-script veranderen niet: de verwerkingscomputer haalt elk gekozen beeld op via `pad` en controleert `sha256`, ongeacht de soort.
- **Databank:** `render_beelden.soort` 'eigen' (opslag `renders/<project>/eigen/<bestand>`, opslagregel en `rd_bestand_weg_ok` uitgebreid); `render_eigen_bewaar(project, pad, naam, mime, grootte, sha256, breedte, hoogte, ruimte)` registreert na het opladen (idempotent op pad), `render_eigen_bewerk(beeld, naam, ruimte)`; `render_presentatie_maak` aanvaardt ook 'eigen'. Verwijderen via `rb_weg` (wie het oplaadde of beheer).
- **Planbord (renders.js):** blok Eigen beelden bij Renders (beide weergaven) en in het presentatievenster opladen + aanvinken (`RD.pres.volgorde`); omzetten naar JPEG in de browser (max. 6000 px) als het formaat niet PNG/JPEG/WebP is of het bestand groter is dan 48 MB.

## Facturen koppelen zonder typwerk (drive/Code.gs, v1.67 — geen databasescript)

- **Installeren:** het nieuwe `drive/Code.gs` plakken (behoud het CONFIG- en YUKI-blok, of gebruik `drive/Code.ingevuld.gs`) → Deploy → Manage deployments → Version: New, en pushen. Het archief-script (`drive/YukiArchief.gs` in archief@bros.be) blijft ongewijzigd.
- **Voorstellen (yuki-beheer.js):** `yukiVoorstel(y)` geeft project, vordering en niveau: `zeker` (project herkend door het script, via het projectnummer in de pdf of een unieke klantnaam, én precies één vordering zonder factuurnummer met dit bedrag binnen ± € 1), `bedrag` (project niet herkend, één vordering in alle projecten met dit bedrag op 2 cent), `enige` (enige open vordering van het project, bedrag wijkt af), `later` (zeker, maar de vordering werd > 14 dagen na de factuur aangemaakt). Er wordt niets automatisch gekoppeld vanuit het Planbord; **Alle zekere koppelen** koppelt enkel `zeker` (niet verdacht, geen twee facturen op dezelfde vordering), met één bevestiging. Een pdf met `pdf_verdacht` wordt bij het koppelen niet gedeeld.
- **Projectmap:** `projectMapAuto(p)` (Drive-script) koppelt een project zonder Drive-map aan een BESTAANDE map in PROJECTEN met precies de map- of klantnaam (op hoofdletters, accenten en leestekens na) — nooit bij meerdere kandidaten of een map die al bij een ander project hoort, nooit aanmaken. `factuurpdf` met `maakMap: true` (een klik in het Planbord) maakt de map aan via `createOrLink` als er geen is. In de databank is "geen map" een lege `drive_folder_id` (niet null).
- **Dagelijks (debiteurenDagelijks):** `yukiHerkoppelen` koppelt open Yuki-facturen opnieuw met `yukiKoppel` (zelfde regels als bij ontvangst), enkel als het project bij ontvangst herkend werd (`voorstel_project`) of het factuurnummer al bij een vordering staat; daarna wachtende pdf's via `yukiWachtPdfAuto` — alleen als de pdf-tekst het factuurnummer bevat, geen andere rekening dan die van BROS vermeldt en het project een (bestaande) map heeft. De mail toont bovenaan het aantal facturen dat op één klik wacht (link `#aankoop-yuki`).
- **Oude Yuki-mails opnieuw aanbieden:** in archief@bros.be het label `Planbord/te bekijken` weghalen; ouder dan 60 dagen: in het archief-script `archiefInhalen` uitvoeren.

## Bankdossier in het klantenportaal en Yuki-koppeling (script 062 + drive/Code.gs, v1.66)

- **Installeren:** `sql/062_bankdossier_yuki.sql` (controle `1 | 1 | 1 | 62`), het nieuwe `drive/Code.gs` plakken (behoud het CONFIG- en YUKI-blok, of gebruik `drive/Code.ingevuld.gs`) → Deploy → Manage deployments → Version: New, en pushen. Bij Instellingen › Klantenportaal de bedrijfsgegevens voor het bankdossier invullen.
- **Klantenportaal:** kolom Gefactureerd in de meetstaat (zelfde rekenregel als de vorderingsstaat: post-% boven lot-%, een bevroren factuurbedrag evenredig verdeeld); bij Facturatie per factuur **Voor de bank** (vorderingsstaat + factuur-pdf via het Drive-script, actie `bestand`), **Volledig bankdossier** en **Excel** (SheetJS). `klant_vorderingen` toont nu ook `betaald_op`. De pdf's worden in de browser gemaakt; het Planbord bewaart er niets van.
- **Yuki-koppeling (enkel beheer):** tabel `yuki_facturen` (één rij per Yuki-factuur: bedragen, mededeling, vervaldag, resultaat `gekoppeld` / `niet_gevonden` / `twijfel` / `verdacht`, reden, herkend project, `pdf_drive_id`, `genegeerd`). Het Drive-script schrijft ze bij elke ronde (`yukiBewaar`, met de secret key); een niet-gekoppelde factuur-pdf wacht in `PROJECTEN/_Yuki facturen te koppelen`. Manueel koppelen: `yuki_koppel(yuki, vordering, excl)` (bedrag excl. van Yuki als het gekend is; btw = totaal − excl; oude vervaldag → geen automatische herinneringen). De pdf delen of opladen gaat via de actie `factuurpdf` van het Drive-script (secret + login van een beheerder): naar Documenten/Facturen, gedeeld met de klant, als document aan de factuur.

## Goedgekeurde meetstaat ligt vast (script 061, v1.65)

- **Wat ligt vast:** elke post met een goedkeuring uit het portaal (`meetstaat_posten.akkoord_op`: offerte, meerwerkvoorstel, overeenkomst of keuze). Niet te wijzigen: omschrijving, locatie, hoeveelheid, eenheid, prijstype, btw, lot, nummer, status en de klantprijs; niet te verwijderen. Wel: kostprijs (marge wordt herrekend, klantprijs blijft op de cent), vakman, bestellen/leveren, leverancier, artikelnr., interne opmerking, volgorde en groep. Bewaakt in de databank (triggers `meetstaat_post_vast`, `meetstaat_prijs_vast` — de klantprijs geldt ook voor de functies van prijsvragen en aannemers); een andere lotmarge zet de marge van goedgekeurde posten vast (`loten_marge_vastleggen`). Met de hand op Akkoord gezette posten (zonder portaalgoedkeuring) blijven vrij.
- **Vaste meetstaat:** na een goedgekeurde offerte (of overeenkomst met posten) worden nieuwe posten meerwerk/minwerk en kan enkel nog een meerwerkvoorstel (trigger `goedkeuring_meetstaat_vast`). Excel-import voegt dan toe als meerwerk (vervangen kan niet meer zodra er goedgekeurde posten zijn). Keurt de klant een offerte goed, dan worden andere open offertevoorstellen ingetrokken (`goedkeuring_andere_offertes_in`); soort en project van een beslist voorstel liggen vast.
- **± op een post:** `meetstaat_wijziging(post, 'hoeveelheid' | 'schrappen' | 'vervangen', hoeveelheid, omschrijving)` maakt de meer-/minwerkpost(en) voor het verschil met dezelfde klantprijs; `meetstaat_posten.herkomst_post_id` verwijst naar de originele post (code `3.12-M1`, `-M2` …; `herkomst_soort` = hoeveelheid, schrappen, vervangen of nieuw). Rekent met eerdere wijzigingen op dezelfde post; een post wordt maar één keer vervangen.
- **Terug:** het goedgekeurde voorstel annuleren (beheer, script 050) of een keuze heropenen (`keuze_heropenen`: keuze open en keuzepost weg in één keer; niet als de post al in een vordering staat of er meer-/minwerk op staat). Controle bij het uitvoeren: `2 | 4 | 5 | 61 | <aantal goedgekeurde posten>`.

## Projectfase volgt het werk (script 060, v1.64)

- **Wat de klant ziet:** de fase van een project is wat de klant in het portaal leest ("Je project zit in stap 4: Ontwerpfase") en wat de aannemer ziet. De **stap** is de plaats in de lijst actieve fasen (1, 2, 3 …), niet het interne fasenummer. In de projectfiche staat onder *Fase* **Klant ziet: stap … · …** met de bron (automatisch + reden, zelf gekozen of 🔒 vastgezet).
- **Automatisch, alleen vooruit:** de verste actieve fase met een taak van BROS die **bezig of klaar** is (taken van de klant of een aannemer tellen niet); een **goedgekeurde overeenkomst** zet het project minstens op de fase met "opmeting" in de naam; de **eerste gepubliceerde ontwerpronde** minstens op de fase met "voorontwerp" (anders "ontwerp") in de naam. Een fase hernoemen mag, zolang dat woord erin blijft. Niet bij status *verloren*, het interne project of een vastgezette fase. Status terug op lopend of vastzetten uitvinken = meteen herberekend.
- **Zelf kiezen:** in *Bewerken* blijft *Huidige fase* kiesbaar. Lager kiezen vinkt **vastzetten** aan (anders schuift ze bij het volgende afgevinkte werk weer op); hoger kiezen mag zonder. Een open formulier stuurt de fase enkel mee als je ze zelf wijzigde; zelf kiezen en tegelijk vastzetten uitvinken bewaart jouw keuze (het volgende afgevinkte werk schuift ze weer op).
- **Databank:** kolommen `projecten.fase_vast`, `fase_bron` (auto/manueel), `fase_reden`, `fase_sinds`; logboek `fase_log` (van → naar, waarom, door wie; enkel het team leest, niemand schrijft rechtstreeks). Functies `project_fase_bereken` en `project_fase_auto` (niet via de API op te roepen) en triggers op `taken`, `goedkeuringen` en `ontwerp_rondes`. Bij het uitvoeren krijgen alle projecten meteen hun berekende fase; de controle geeft `4 | 2 | 3 | 60 | <aantal opgeschoven projecten>`.
- **AI-assistent (optioneel):** `supabase/functions/assistent/index.ts` opnieuw deployen zodat ook de assistent "stap …" volgens de lijst noemt (zelfde secrets).
- **Terugzetten:** één project: fase kiezen en vastzetten. Alles: `fase_log` bevat per project de vorige fase (`reden` begint met "eerste berekening:").

## Renders — BROS Render in het Planbord (script 055, v1.59)

Per project het tabblad **Renders** (naast Plannen), enkel voor het team.
- **Installeren:** `sql/055_renders.sql` (controle `4 | 4 | 1 | 55`), het nieuwe `drive/Code.gs` (actie `render`, nieuwe versie online zetten) en op de Mac mini opnieuw `verwerker/installeer.sh` (vraagt de **OpenAI-sleutel**, die enkel in de sleutelhanger van de Mac mini komt — nooit in het Planbord, de databank of GitHub). Daarna in Instellingen › Renders het model, de kwaliteit, het formaat en de daglimiet nakijken, en **één proefrender** doen.
- **Gebruik:** Uploaden en renderen → ruimte, ontwerpbeelden (één render per beeld), wat er moet gebeuren, optioneel max. 4 sfeerbeelden, kwaliteit, vinkje "betaalde beeldgeneratie". Resultaten: vergelijken, goedkeuren, downloaden, Corrigeren… (vervolgrender op een render), Opnieuw. Materiaalafspraken per ruimte (* = heel project) gaan als kopie mee in elke opdracht. A3-presentatie (huisstijl, staand of liggend) uit gekozen beelden — geen kosten.
- **Vergelijken (1.60.1):** klik op een render voor volledig scherm met zoom — naast elkaar (gelijklopend zoomen/verschuiven), schuifregelaar of één beeld (spatie wisselt); scrollwiel/knijpen/dubbelklik, Passend en 100 %, Esc sluit; goedkeuren kan daar ook.
- **Kosten en veiligheid:** elk beeld heeft een vast aanvraagnummer (request_id): opnieuw versturen na een netwerkfout geeft de bestaande opdracht terug. Daglimiet en model worden in de databank bewaakt. Een onderbroken betaalde aanvraag wordt *Controle nodig* en nooit automatisch herhaald. Een model wijzigen = eerst één proefrender (kosten en resultaat verschillen per model).
- **Opslag:** privé-opslag `renders` (`<project>/ontwerp|sfeer|render|presentatie/…`), kopie in de projectmap › Renders/<ruimte> en Renders/Presentaties op Drive.
- **Terugrollen:** de vorige versie van het Planbord terugzetten (GitHub) en op de Mac mini de vorige `verwerker/` installeren; script 055 is enkel toevoegend (bestaande tabellen blijven onaangeroerd). Renders uitschakelen zonder terugrollen: daglimiet op 0.

### Ontwerptraject, Budgetkompas en to-do's per verantwoordelijke (script 059, v1.63)

- **Installeren:** `sql/059_ontwerp_todos.sql` (controle `4 | 1 | 13 | 59`), het Planbord pushen en het nieuwe `drive/Code.gs` plakken (behoud het CONFIG-blok) → Deploy → Manage deployments → Version: New (mails `ontwerpmail` en `klantmelding` soort `ontwerp` / `ontwerp_bevestigd`). Geen update van de Mac mini nodig.
- **Tabellen:** `ontwerp_rondes` (nummer automatisch, concept → gepubliceerd ⇄ afgesloten, bevestiging enkel door de klant), `ontwerp_documenten` (vaste kopie in de privé-opslag `ontwerp`: `<project>/<ronde>/<id>.<ext>`; vast na publiceren), `ontwerp_feedback` (speld = document + pagina + x/y; antwoord op een vraag; afspraak/wijziging van BROS; reactie en budgetimpact geen/indicatief/akkoord/in_voorstel/vervallen; `klant_keuze`; `signaal`), `taak_punten` (checklist van een to-dotaak, `taken.bundel`). Projecten: `richtbudget`, `budgetgrens`, `budget_op`, `budget_toelichting`, `budget_klant`.
- **Klant:** views `klant_ontwerp_rondes` / `_documenten` / `_feedback` (concepten enkel voor de auteur; bedragen enkel als het kompas gedeeld is) en `klant_taak_punten`; functies `klant_ontwerp_feedback`, `klant_ontwerp_versturen` (maakt de to-do voor de projectlead), `klant_ontwerp_bevestigen`, `klant_ontwerp_impact`, `klant_taak_punt_klaar`; `budgetkompas(project)` (team, of de klant als het gedeeld is).
- **To-do's:** `todo_toevoegen` (groepeert per verantwoordelijke), `vergadering_punt_todo`, `todo_punt_los`, `vergadering_notitie`; triggers houden de taak in lijn met haar punten (alles af = klaar, deels = bezig, einddatum = vroegste open deadline).

### Nieuwste beeldmodel en prompt optimaliseren (script 058, v1.62)

- **Installeren:** `sql/058_render_modellen.sql` (controle `gpt-image-2.5-sunburst | true | 4 | 58`), het Planbord pushen en op de Mac mini `verwerker/installeer.sh` opnieuw uitvoeren (verwerker 1.62). Geen nieuw Drive-script.
- **Model:** standaard `gpt-image-2.5-sunburst` (of `gpt-image-2.5-flare`); kwaliteit low/medium/high/xhigh/max (xhigh en max enkel met 2.5); lange zijde 1536–3072 px. Het OpenAI-project moet toegang hebben tot het model (mogelijk organisatieverificatie bij OpenAI).
- **Prompt optimaliseren** (Instellingen › Renders, standaard aan; promptmodel standaard `gpt-5.5`): één aanvraag via de Responses API met de tool `image_generation` (action edit). Bewaard per opdracht: `prompt_gebruikt`, `prompt_herschreven`, `promptmodel` (`render_prompt_bewaar`). Uit = rechtstreeks naar het beeldmodel zoals in 1.61.

### Renders per ruimte en standpunt (script 057, v1.61)

- **Installeren:** `sql/057_render_standpunten.sql` (controle `2 | 2 | 0 | 57`), het Planbord pushen en op de Mac mini `verwerker/installeer.sh` opnieuw uitvoeren (verwerker 1.61). Geen nieuw Drive-script. Een oudere verwerker laat nieuwe aanvragen in de wachtrij (niets betaald).
- **Structuur:** project → ruimte (`render_ruimtes`, vaste id) → standpunt (`render_standpunten`: oorspronkelijk ontwerp, hoofd- en presentatieversie, controlelijst, geldende correcties, omgevingsnotitie) → versies (`render_beelden.standpunt_id`, `versie`, `basis_beeld_id`). Correctie = nieuwe versie in hetzelfde standpunt (ook vanaf een oudere versie).
- **Rollen in de opdracht:** nieuw → ontwerp = geometrische hoofdbron; correctie → gekozen versie = bewerkingsdoel + oorspronkelijk ontwerp als geometrische referentie; achtergrond = enkel buitenzicht; sfeer = enkel licht. Context: werfadres, verdieping, zijde, kijkrichting, licht (standaard helder), bevestigde controlepunten, geldende correcties.
- **Automatische controle:** Claude vergelijkt na `render_klaar` met het ontwerp (en de vorige versie) → `render_beelden.controle` ("Controle nodig" = vermoeden). Uit te zetten in Instellingen › Renders.
- **Migratie:** idempotent, verwijdert niets; onzekere koppelingen onder Nakijken.

### Stalenborden per ruimte (script 056, v1.60)

- **Installeren:** `sql/056_stalenborden.sql` (controle `3 | 2 | 1 | 56`), daarna het Planbord pushen en op de Mac mini `verwerker/installeer.sh` opnieuw uitvoeren (verwerker 1.60). Optioneel het nieuwe `drive/Code.gs` online zetten: dan opent de materiaallijst naast het stalenbord op Drive als tekst. Een oudere verwerker krijgt geen stalenborden (ze blijven in de wachtrij, er wordt niets betaald).
- **Gebruik:** Renders › *Stalenborden per ruimte* → **Stalenbord maken** bij een ruimte (of *+ Andere ruimte*). Controleer de ruimtenaam, de referentiebeelden (voorstel op basis van de ruimte en de bestandsnaam, bv. "Freya 1.jpg"; meerdere zichten van dezelfde ruimte horen in één stalenbord; de aangevinkte beelden kunnen meteen aan die ruimte gekoppeld worden) en de korte materialenlijst (één per regel, "Naam: details" → enkel de naam komt in de legende). Optioneel aandachtspunten/correcties, eventueel ook als materiaalafspraak bewaard. Zelfde toestemming, daglimiet en aanvraagnummer als een render.
- **Het beeld:** één fotorealistische foto van echte stalen (behang, hout, textiel, gelakte of geverfde panelen) op een tafel of bureau uit die ruimte, zonder collage, decoratie of tekst. Enkel de bevestigde materialen; materialenlijst en afspraken (ook correcties) gaan voor op kleuren uit de beelden; schaduw of perspectief wordt nooit een materiaal; bedrukt streepjesbehang blijft vlak behang. Nooit een verzonnen merk, productcode, hout- of steensoort.
- **Versies:** bekijken, downloaden, goedkeuren, *Corrigeren…* (gerichte correctie op die versie) en *Bijwerken…*. Elke versie blijft bewaard (v1, v2 … per project en ruimte). **Gebruiken in de presentatie** kies je zelf per ruimte. Wijzigen de afspraken van de ruimte, verdwijnt een referentiebeeld of komt er een nieuwere goedgekeurde render, dan staat er *mogelijk verouderd* — bijwerken start nooit vanzelf.
- **Presentatie:** optie *Stalenborden per ruimte opnemen* — cover ongewijzigd, daarna per ruimte (volgorde van de gekozen beelden) eerst het gekozen stalenbord met ruimtenaam en legende in de typografie van de cover, dan de gekozen beelden van die ruimte. Een ruimte zonder gekozen stalenbord krijgt enkel haar renders. Zonder vinkje is de presentatie exact zoals vroeger. Een presentatie maken start nooit een beeldgeneratie. De huisstijl heeft geen paginanummers; het aantal pagina's in het Planbord telt automatisch mee.
- **Opslag:** `renders/<project>/stalenbord/<opdracht>.png`; op Drive in Renders/<ruimte>, met een tekstbestand (materialen, gebruikte afspraken, referentiebeelden). Elke opdracht bewaart haar referenties, materialen en een kopie van de afspraken.
- **Terugrollen:** script 056 is enkel toevoegend; de vorige versie van het Planbord en de verwerker blijven werken (de presentatie-functie met 6 parameters blijft bruikbaar).

## Vergaderingen & opnames (script 051, v1.54)

Per project (ook *BROS — Interne werking*) een tabblad **Vergaderingen**: vergadering aanmaken → opname opladen (telefoon of computer) → de **verwerkingscomputer** (Mac mini) maakt lokaal een transcript en (optioneel, cloud-API) een conceptverslag → **menselijke controle** → bevestigde taken. Alles wat de AI maakt, is een concept tot iemand het controleert. Er wordt nooit iets automatisch gewijzigd in offertes, bestellingen, meetstaten of facturatie.

- **Installeren:** `sql/051_vergaderingen.sql` (controle `6 | 6 | 1 | 1`), het nieuwe `drive/Code.gs` (actie `opname`, nieuwe versie online zetten), en de verwerkingscomputer volgens **`verwerker/LEESMIJ.md`** (login met rol *verwerker* koppelen via Instellingen › Vergaderingen & opnames).
- **Commissies (v1.90, script 078):** tabellen `commissies` (soort `pct`/`bedrag`, `loten` null = alle, `posten_in`, `posten_uit`), `commissie_posten` (aandeel per post, enkel geschreven door `commissie_herreken`) en `commissie_betalingen`; alles enkel beheer. Klant-EP = `ms_ep_commissie(basis_ep, aandeel)` = onze EP / (1 − aandeel) in `meetstaat_posten_v` (`verkoop_ep`, nieuw: `basis_ep`, `commissie`), `klant_meetstaat` en `vordering_bevriezen`. Herrekenen via triggers op posten, prijzen, goedkeuringen, keuzes, loten en commissies; posten met `akkoord_op` of in een open/goedgekeurd voorstel liggen vast (`commissie_basis`). In het Planbord: `commissie.js` (`cmPanelHtml`, `cmForm`, `cmStand`), en `msBasisEP`/`msBasisSigned`/`msCommissie` in meetstaat.js: marge, raming, prijsvragen en aannemersmeetstaten rekenen zonder commissie.
- **Commissie in het portaal (v1.91, script 079):** `commissie_stand(id)` (totaal, gefact, verschuldigd, uitbetaald — zelfde regels als `cmStand`; toegang: beheer, de partner via `mijn_contacten()`, of zonder login = service key) en de views `mijn_commissies` / `mijn_commissie_betalingen`. Gedeelde weergave `commissie-portaal.js` (`CMP.html`, `CMP.knop`) in het klanten- en aannemersportaal (`renderCommissie`, `S.cmPagina`). Drive-script: actie `commissiemail` (uitbetaling → partner, `eenmalig` per uitbetaling) en `portaalInvite` met `commissie: true` (eigen tekst).
- **Budgetreserve (v1.89, script 077):** `projecten.reserve_pct` (nieuwe projecten standaard 10) of `reserve_bedrag` (vast bedrag); allebei leeg = geen reserve (bestaande projecten). `reserve.js` (`msReserve`, `msReserveHtml`), geladen vóór app.js: de meter in de Meetstaat, instellen door beheer. Basis = contractprijs zonder lot 21; *gebruikt* = meer-/minwerkposten met `akkoord_op` (klantakkoord), *in voorstel* = posten in een open meerwerkgoedkeuring. Vermelding in `finAfsluitingHtml`. In het klantenportaal: `resKlant`, `resKlantHtml` (Meetstaat en Facturatie) en `resImpactHtml` (bij elk voorstel onder Akkoord); `klant_project` geeft de twee velden mee. De reserve wordt nooit gefactureerd.
- **Verantwoordelijken in bulk (v1.88):** `verantwoordelijken.js` (`vwForm`, `vwToewijzen`). Het bestand wordt geladen vóór app.js. Knoppen in de fasekoppen en bovenaan Werk › Taken. Afspraken worden één voor één bewaard via `afsNaWijziging` (agenda).
- **Traject na de oplevering (v1.87, script 076):**
  - Status `voorlopig` (Voorlopig opgeleverd): de triggers `projecten_opl_status` en `opl_restpunten_herreken` houden status en `restpunten_af_op` bij. De fasen *Oplevering* en *Waarborgtermijn* volgen via `project_fase_bereken`.
  - In het Planbord: `opTrajectHtml` en `opAfspraakInplannen` (oplevering.js), `finAfsluitingHtml` (facturatie.js), en de beslismelding en tevredenheid in naservice.js. In het klantenportaal: `tvWelkom`.
  - Het Drive-script: `opleveringTraject` (aannemers melden, `finAfsluiting`, `opleverpuntenHerinneren`, `tevredenheidMelden`) en `opleveringWacht`. Een definitieve oplevering na de termijn mailt de klant niet.
- **Deelbetalingen (v1.86, script 075):** de betalingen van een factuur staan in `vordering_betalingen` (incl. btw, bron `manueel` of `yuki`, `automatisch` = de rest bij *op betaald zetten*).
  - De triggers `vb_voor`, `vb_na` (→ `vb_herreken`) en `vordering_betalingen_volg` houden `status`, `open_bedrag` en `betaald_op` van de vordering bij.
  - In het Planbord: `vordBetaling`, `vbForm` en `vbVers` in `facturatie.js`. In het klantenportaal: `vordOpen` en `vordBet`.
  - Het Drive-script registreert het verschil dat Yuki ziet (`yukiBetalingen`); de herinneringen gaan over het open bedrag (`herinneringOpen`).
- **Oplevering (v1.85, script 074):** het tabblad *Werf › Oplevering* staat in `oplevering.js`, het klantenportaal in `klant/oplevering-klant.js`.
  - De opleverpunten zijn vaststellingen met `oplevering_id`, met een offline wachtrij in IndexedDB (`OPQ`).
  - Ondertekenen gebeurt via `oplevering_ondertekenen`, akkoord op afstand via `oplevering_klant_akkoord`.
  - Elke pdf staat in `oplevering_documenten` met zijn SHA-256 (opslag `opleveringen`, Drive-map `Oplevering`) en kan niet meer wijzigen. Na het ondertekenen liggen de punten vast (trigger `opl_punt_voor`).
  - Opvolging gebeurt via `opleverpunt_beslis` en `opleverpunt_gestart`, de bevestiging via `oplevering_bevestigen`. Het logboek staat in `oplevering_log`.
  - De mails lopen via de actie `opleveringmail` van het Drive-script.
- **Productietekeningen (v1.84, script 073):** het tabblad *Ontwerp › Productie* staat in `productie.js`. De pdf's uit `Plannen/PRODUCTIETEKENINGEN` worden per tekening voorgelegd als goedkeuring van soort `productie`, met een vaste kopie in de opslag `overeenkomsten` en een SHA-256. De klant geeft per tekening "Akkoord voor productie" in het portaal via `goedkeuring_beslis`; weigeren kan niet. Daarna maakt het Planbord automatisch (`mwAuto` → `ptBevestiging`) de goedgekeurde tekening met een akkoordpagina in `…/Goedgekeurd`, deelt ze met de aannemer(s) (`goedkeuring_aannemers`, `aan_meerwerk`) en laat ze mailen (`mwmail`). De mails aan de klant lopen via de actie `productiemail` van het Drive-script.
- **Projectnaam voor aannemers (v1.83):** in het aannemersportaal, de werfmodus (als aannemer), de mails aan aannemers en de pdf-bevestiging van meer-/minderwerk heet een project naar het werfadres (`projecten.adres`, straat + nummer). In `aannemer.js` gebeurt dat via `projAdres`/`projTitel`, in `werf.js` via `projName` en in `drive/Code.gs` via `projAan`. Zonder adres blijft de klantnaam; mails aan BROS en aan de klant zijn ongewijzigd.
- **Onderbroken opname (v1.82):** tijdens het rechtstreeks opnemen bewaakt het Planbord of er nog geluid binnenkomt. Na 15 s zonder data, of als de microfoon wegvalt of uitgeschakeld wordt (oproep, vergrendeld scherm), stopt de teller en volgt een rode melding. Met *Verder opnemen* start een nieuw stuk. De uploaddelen krijgen dan een veld `segment`, en de verwerkingscomputer zet de stukken na elkaar tot één m4a (`Audio.samenvoegen`). Een kopie op het toestel kan je altijd *bewaren als bestand* of *opladen als nieuwe vergadering*.
- **Per vergadering:** onderwerp, datum, deelnemers (team, projectcontacten, vrije namen), controleur; status *Geen opname → In wachtrij → Wordt verwerkt → Klaar voor controle → Gecontroleerd* (of *Mislukt*, met een begrijpelijke melding). Speler met bronfragmenten, transcript met tijden (onduidelijke passages gemarkeerd), bewerkbaar verslag in de BROS-indeling: korte samenvatting, besproken onderwerpen, beslissingen (besloten / voorgesteld / besproken, met voorwaarden), open vragen, actiepunten, mogelijk meerwerk, kritieke gegevens.
- **Controle:** per punt *Juist*, *Aanpassen* (wordt *gecorrigeerd*, de AI-versie blijft bewaard), *Afwijzen* (met reden) of *+ Toevoegen* (gemist punt, met de huidige afspeeltijd als bron). Kritieke gegevens (bedragen, maten, codes, datums …) komen ook zonder AI op de lijst. Automatische waarschuwingen bij een weggelaten voorwaarde of ontkenning, een getal of naam dat niet in de bron staat, een citaat dat niet terug te vinden is; een ontbrekende waarschuwing is geen bewijs van juistheid. Afronden kan pas als alles beoordeeld is, door de controleur of een beheerder.
- **Taken:** een actiepunt wordt pas een taak na bevestiging (met link naar de vergadering en het bronfragment; verantwoordelijke/deadline leeg = *nog te bepalen*). Lijkt het op een bestaande taak, dan stelt het Planbord *koppelen* voor. Nooit dubbel: ook niet bij opnieuw bevestigen of opnieuw verwerken. *Volgende vergadering* neemt open taken en open beslissingen/vragen mee als agenda.
- **Toegang:** beheer, de projectlead en de leden van de vergadering (wie ze aanmaakte, de controleur en de deelnemers van BROS — wie toegang nodig heeft, voeg je toe als deelnemer); het interne project: het hele team. De projectlead, het interne project en de controleur kan niet iedereen wijzigen (beheer, resp. beheer/aanmaker/projectlead). Ook afspelen en downloaden van de opname en het ophalen van opdrachten zijn zo beveiligd. De klant ziet **niets**, behalve een gecontroleerd verslag dat de controleur of een beheerder expliciet deelt (*Delen met de klant…*: enkel de gekozen onderdelen, nooit opname, transcript of interne opmerking; heropenen stopt het delen).
- **Rechtstreeks opnemen (1.58):** knop **● Opnemen** in het tabblad Vergaderingen (maakt de vergadering aan met datum en uur van nu en start meteen de microfoon) of "Rechtstreeks opnemen" in een vergadering zonder opname. Werkt in Chrome, Edge, Firefox en Safari, op laptop en telefoon (https vereist; de browser vraagt één keer toegang tot de microfoon). Opname loopt door bij het wisselen van scherm (balk onderaan), met Pauze/Verder en Stop & opladen. Reservekopie per 5 s in IndexedDB op het toestel (`bros-opnames`), gewist na een geslaagde upload; anders verschijnt "Onafgewerkte opname op dit toestel" met Opnieuw opladen. Formaat webm/opus of m4a (Safari), 48 kbit/s ≈ 20 MB per uur; geen databasescript nodig (bron `microfoon` in `vergaderingen.opname`).
- **Opslag:** de upload gaat in delen van 20 MB naar de privé-opslag `opnames`; het origineel gaat daarna naar de projectmap op Drive (`Vergaderingen/…`) en de uploaddelen worden pas weggehaald als die kopie gecontroleerd is (MD5). In de opslag blijft een kleine afspeelkopie (~14 MB/uur).
- **Interne werking:** het bestaande project BROS (zelfde id, taken en historiek) heet nu *BROS — Interne werking* en heeft een tabblad *Overzicht* met komende vergaderingen, te controleren verslagen, open beslissingen en de interne takenlijst. Het telt niet mee in de financiële planning.
- **Proefperiode:** Instellingen › *Evaluatie proefperiode* (juist / gecorrigeerd / afgewezen / gemist per soort, verwerkingsmetingen, CSV-export van het logboek). Per vergadering: tabblad *Logboek*.
- **Kosten:** het Claude-abonnement dekt de API niet; het conceptverslag gebruikt een apart Anthropic API-account (per verbruik). Zonder API-sleutel: enkel transcript en kritieke gegevens. Zie `verwerker/LEESMIJ.md` §2.

## Goedgekeurd voorstel annuleren (script 050, v1.53) — enkel beheer

- **Installeren:** `sql/050_goedkeuring_annuleren.sql` uitvoeren (controle: `1 | 1 | 1 | 1`). Voor de mail aan de klant: het nieuwe `drive/Code.gs` plakken en een nieuwe versie online zetten (actie `gkmail`, soort `geannuleerd`).
- **Gebruik:** project › Meetstaat › *Goedkeuringen door de klant* → bij een goedgekeurde offerte of goedgekeurd meerwerk **Annuleren**. Je schrijft een reden (de klant ziet die) en kiest of de klant een mail krijgt.
- **Wat er gebeurt** (in één keer, in de databank — functie `goedkeuring_annuleer`):
  - het voorstel krijgt de status *Geannuleerd* met tijdstip, wie en de reden; het akkoord van de klant (naam, tijdstip) blijft bewaard als historiek;
  - de posten die met dit akkoord goedgekeurd werden verliezen hun akkoord: *Akkoord* → *Offerte*, meer-/minwerk houdt zijn status, vervallen posten blijven vervallen. Ze kunnen daarna opnieuw voorgelegd worden (*Opnieuw voorleggen*).
  - al verstuurde of betaalde facturen veranderen niet (het venster waarschuwt; maak zo nodig een creditnota in Yuki).
- **Bewaking:** met een gewone login kan niemand nog rechtstreeks een status zetten (enkel een open voorstel intrekken), de beslissing van de klant wijzigen of een beslist voorstel verwijderen. Goedkeuren/weigeren gaat enkel via het portaal, annuleren enkel via de knop (zodat de posten altijd mee terugspringen). Een project verwijderen ruimt zijn voorstellen nog altijd mee op. Een getekende overeenkomst kan niet geannuleerd worden: die blijft bewaard als bewijs.

## Projecten in/uit de financiële planning en status met één klik (v1.53)

- **Financiële planning:** in de projectentabel staat vooraan een schakelaar *Telt mee*. Uitgevinkt (`fin_plan.meetellen`, script 050) blijft het project zichtbaar (grijs, onderaan zijn groep) maar telt het nergens mee: niet in de KPI's, grafieken, maandtabel, meerjarenoverzicht, pijplijn, Excel of pdf.
- **Projectstatus:** klik op de statusknop in de projectenlijst, in de kop van een project of in de financiële planning en kies de nieuwe status (beheer, zoals het projectformulier). Bij *Verloren* vraagt het Planbord de reden; een andere status maakt die reden leeg.

## Financiële planning (script 049, v1.52) — enkel beheer

**Rapporten › Financiële planning**: jaarplanning, meerjarenoverzicht voor een businessplan en een dossier voor de bank (pdf + Excel). Alle bedragen excl. btw.

- **Installeren:** `sql/049_financiele_planning.sql` uitvoeren (controle: `3 | 3 | 1`). Daarna *Uitgangspunten*: standaard voorschot/slotfactuur, betaaltermijnen, standaardmarge en -kans, indexatie, scenario's. Vaste kosten invullen (lonen, huur, wagens, verzekeringen…). Voor de back-up van de nieuwe tabellen: het nieuwe `drive/Code.gs` plakken en een nieuwe versie online zetten (optioneel; de planning werkt ook zonder).
- **Per project:**
  - Omzet, kostprijs en marge komen uit de **meetstaat**: de marge stel je per post of per lot in, in de meetstaat zelf.
  - Zonder meetstaat rekent het model met het **forfait**, of met een **budget** dat je in het planvenster invult, plus een marge op de kostprijs.
  - **Start en geplande einde** zijn de datums van het project zelf; je kan ze in de tabel aanpassen.
  - **Slaagkans** vul je in bij offertes.
  - **Geraamde projecten** zijn verwachte opdrachten die nog niet in het Planbord staan, met een omschrijving, budget, marge, periode en kans. Ze tonen de groei die je in een businessplan verwacht.
- **Facturatiemomenten** (klik op een project):
  - Wat al gefactureerd is (vorderingen verzonden of betaald) en wat klaarstaat (op te maken) telt mee zoals het is.
  - Voor de rest maakt het model een **automatisch voorstel**: voorschot bij de start (als er nog geen voorschot is), gelijke vorderingen per maand en een slotfactuur bij het geplande einde.
  - Per project kan je het voorschot- en slotpercentage aanpassen, of een **eigen plan** maken (datums + percentages van wat nog te factureren is; voorbije momenten vallen weg en de rest wordt herschaald).
- **Kostprijs van de omzet** (resultaat, sinds 1.56.1): elke factuur draagt de kostprijs die erbij hoort (factuur × kostprijs/omzet van het project). De brutomarge per maand volgt zo de marge van de projecten: een project met winst geeft nooit een maand verlies, ook niet als de aannemers in een andere maand betaald worden.
- **Betalingen aan aannemers** (kasstroom, binnen/buiten):
  - De kostprijs wordt gelijk gespreid over de uitvoering (start → einde).
  - Aannemersfacturen uit het portaal worden eerst verrekend.
  - Aannemers worden betaald na de betaaltermijn, klanten betalen na de klanttermijn. Een verzonden maar nog niet betaalde factuur wordt verwacht vanaf vandaag.
- **Scenario's** (altijd voorzichtig ≤ verwacht ≤ optimistisch):
  - *Verwacht:* offertes en geraamde projecten tellen mee in verhouding tot hun kans.
  - *Voorzichtig:* idem, maar enkel offertes vanaf 75 % kans, en 1 maand later gestart.
  - *Optimistisch:* alles vanaf 25 % kans telt volledig, de rest in verhouding tot de kans.

  De drempels zijn instelbaar.
- **Regels die je moet kennen:**
  - Een voorschot wordt enkel voorgesteld zolang er nog geen enkele vordering is.
  - Afgeronde projecten tellen enkel met hun echte facturen en aannemersfacturen.
  - Nog niet betaalde facturen worden verwacht vanaf vandaag; is een factuur volgens Yuki deels betaald, dan enkel het openstaande deel.
  - Binnen en buiten zijn exclusief btw; er wordt geen kaspositie of banksaldo berekend (v1.52.1).
  - Voor voorbije maanden tellen bij binnen/buiten enkel de feiten (betaalde en openstaande facturen, aannemersfacturen in het Planbord); geplande aankopen met een betaaldatum in het verleden tellen in het resultaat maar niet bij buiten.
- **Scherm:**
  - KPI's: omzet, brutomarge, bedrijfsresultaat (na vaste kosten, vóór afschrijvingen, intresten en belastingen) en wat er dat jaar binnenkomt (met wat er gepland buitengaat).
  - Grafieken: omzet per maand (gefactureerd/gepland) en **binnen en buiten per maand** (ontvangsten van klanten tegenover geplande betalingen aan aannemers en vaste kosten).
  - Een maandtabel met het resultaat en met binnen/buiten per maand (plus het verschil van die maand).
  - De projectentabel met waarschuwingen (geen bedrag, geen datum, meer gefactureerd dan de meetstaat…).
  - Een meerjarenoverzicht (3 jaar) en de vaste kosten.
- **Voor de bank:**
  - *Pdf voor de bank*: A4 liggend in BROS-huisstijl, met samenvatting, meerjarenoverzicht, grafieken, maandtabel, projecten, vaste kosten en de uitgangspunten en methode.
  - *Excel*: werkt met formules, zodat de bank kan narekenen. Tabbladen: samenvatting, per maand, projecten, facturatieplanning, aankopen en vaste kosten.
- Alleen beheer ziet en bewerkt dit; voor medewerkers, klanten en aannemers is het afgeschermd in de database (RLS).

## Wacht op jou en accountmenu (v1.51, geen databasescript)

- **Accountmenu:** *Team*, *Instellingen* (beheer), *Testmodus*, *Wachtwoord wijzigen* en *Uitloggen* staan niet meer in de bovenbalk maar onder je naam rechtsboven (klik erop; Esc of ernaast klikken sluit het). Met het toetsenbord: Enter opent, pijltjes kiezen. Snel zoeken (⌘K) vindt Team en Instellingen ook.
- **Wacht op jou** (bovenaan het Overzicht): één lijst met alles wat een actie van jou vraagt, uit alle projecten samen.
  - *Te laat* — je taken met een verstreken einddatum, oudste eerst. Afvinken, of in één klik verzetten naar de volgende werkdag of +1 week (weekends worden overgeslagen), of allemaal tegelijk naar volgende maandag. De start schuift even ver mee, zodat de taak haar duur houdt (nooit vóór vandaag); een taak die al *bezig* is, start vandaag. Ongedaan maken kan meteen. *Alles naar maandag* laat taken van aannemers of klanten staan. Taken met een afspraak worden hier nooit verzet (dat gaat via de taak zelf: agenda en mail aan de deelnemers). Beheer kan wisselen tussen *Mijn* en *Team* (alle te late taken, met wie ze heeft); de tegel *Te laat* opent meteen de teamweergave.
  - *Vandaag en morgen* — je taken en afspraken (met uur) tot en met de volgende werkdag (op vrijdag dus ook het weekend en maandag).
  - *Van klanten en aannemers* — werfpunten te beoordelen, meerwerk aangevraagd, keuzes gemaakt (te bevestigen) of over de deadline, prijzen ontvangen van aannemers, vragen en klachten via de assistent (ook als jij als verantwoordelijke voorgesteld bent), offertes waarover de klant de laatste 7 dagen besliste en ondertekende overeenkomsten. Beheer ziet alle projecten, medewerkers de projecten waarvan ze lead zijn. *Openen* gaat meteen naar het juiste tabblad van het project; *Later* verbergt een melding 3 dagen, *Gezien* tot ze verandert (enkel in die browser).
  - *Facturen* (beheer) — betalingsherinneringen ter goedkeuring en aannemersfacturen te behandelen.
- De tegels op het Overzicht zijn klikbaar (Projecten, Taken, de te late taken, Uren). *Mijn taken* heet nu *Mijn volgende taken* en toont enkel wat niet al in *Wacht op jou* staat.

## Klantfacturen opvolgen: betalingen uit Yuki en betalingsherinneringen (script 048, v1.50)

**In gebruik nemen:**
1. Supabase → SQL Editor → `sql/048_debiteuren.sql` → Run (controle: `6 | 1`).
2. Pushen (o.a. het nieuwe `deb-beheer.js`).
3. Drive-script: `drive/Code.ingevuld.gs` plakken → Deploy → Manage deployments → Version: New.
4. **Yuki koppelen (betalingen):** in Yuki een toegangscode voor de webservice aanmaken (zoek in Yuki naar "webservice" / "API-toegangscode"). In het Drive-script → Projectinstellingen (tandwiel) → Scripteigenschappen → eigenschap `YUKI_API_KEY` met die code toevoegen (zelf invullen; nooit in de code). Heeft het Yuki-account meerdere administraties, voeg dan ook `YUKI_ADMIN_NAAM` toe (deel van de naam, bv. "BROS"). Daarna in de editor één keer **yukiApiTest** uitvoeren: het verandert niets en toont per recente factuur wat Yuki als openstaand ziet. Klopt dat, dan draait alles vanzelf.

- **Elke werkdag (vanaf 8 u, via de uurlijkse trigger van documentenDigest):**
  - *Betalingen:* per verzonden factuur vraagt het script aan Yuki wat nog openstaat (`CheckOutstandingItemAdmin` met het factuurnummer). Staat er nog iets open → bedrag "Nog open" bijgewerkt. Toonde Yuki de factuur eerder als openstaand en daarna op twee verschillende dagen niet meer → status **betaald** (betaaldatum = die dag) en openstaande herinneringen worden geannuleerd. Een factuur die Yuki nooit als openstaand toonde, wordt nooit automatisch betaald gezet — enkel gemeld (bv. ander nummer in Yuki); enkel posten met exact hetzelfde factuurnummer tellen. Zouden er in één ronde meer dan 3 facturen (of meer dan 30 %) tegelijk kantelen, dan past het script niets aan en meldt het enkel (bescherming tegen een storing of een ander antwoord van Yuki). De parameternamen haalt het script uit de WSDL van Yuki; het probeert api.yukiworks.be en daarna api.yukiworks.nl.
  - *Mailbox:* een factuur die in het Planbord als verzonden staat zonder factuur-pdf wordt opgezocht in de mailbox (Yuki-mail, met handtekeningcontrole; vanaf 1.50.1 doet het archief-script dat in archief@bros.be, zie *Yuki-mails uit archief@bros.be*); gevonden → pdf, mededeling en vervaldag alsnog in het portaal; niet gevonden → gemeld. Vorderingen die ≥ 7 dagen 'Op te maken' staan, worden gemeld.
  - *Herinneringen voorstellen:* 3 dagen na de vervaldag een vriendelijke herinnering, 7 dagen na de vervaldag (en minstens 2 dagen na de eerste) een stevigere. Aan: de bouwheer en contactpersonen van het project met een e-mailadres (Nederlands of Engels volgens hun taal). Zeven dagen na de tweede herinnering, nog niet betaald → één melding "zelf opvolgen".
  - *Overzichtsmail* aan `YUKI.REPORT_TO` (info@bros.be): enkel als er iets nieuws is (betaald, nieuw voorgesteld, zelf opvolgen, aandachtspunten); dezelfde melding hooguit één keer per week. Wat al gemeld werd en nog wacht, zie je in het Planbord.
  - *Versturen* gebeurt met een slot en per herinnering een 'claim' (goedgekeurd → verstuurd vóór de mail vertrekt): een herinnering kan nooit twee keer vertrekken; mislukt de mail, dan staat ze op 'mislukt' met de foutmelding.
- **Planbord › Facturen › Klanten (beheer):** herinneringen ter goedkeuring (aan, onderwerp en tekst aanpasbaar) → **Goedkeuren en versturen** (vertrekt meteen via het Drive-script; lukt dat niet, dan binnen het uur), **Niet versturen** of **Niet meer herinneren** (per factuur; ook het vinkje *Herinneren* in de lijst). Onder het bericht komen automatisch bedrag, rekening (Instellingen › Klantenportaal: IBAN/BIC/begunstigde), mededeling en een knop naar het klantenportaal; BROS krijgt een kopie (bcc). Daaronder alle openstaande facturen met vervaldag, open bedrag volgens Yuki en de herinneringen, en wat de laatste 30 dagen betaald is. Badge op het tabblad = herinneringen ter goedkeuring + aannemersfacturen te behandelen. Niets vertrekt ooit zonder goedkeuring.
- Instelbaar in `drive/Code.gs` (`DEBITEUREN`): uur, dagen voor de herinneringen, wanneer de melding volgt, en het Yuki-adres (`YUKI_API_URL` als scripteigenschap overschrijft het standaardadres api.yukiworks.be).

## Facturen van aannemers, hulp en gebruiksgemak in het aannemersportaal (script 047, v1.49)

**In gebruik nemen:**
1. Supabase → SQL Editor → `sql/047_aannemer_facturen.sql` → Run (controle: `2 | 1 | 3`).
2. Pushen (o.a. `af-beheer.js`, `aannemer/handleiding.json`, `aannemer/aannemer.js`).
3. Supabase → Edge Functions → `assistent` → de nieuwe `supabase/functions/assistent/index.ts` plakken → Deploy (nieuwe modus `hulp`; zelfde secrets). De hulp leest de handleiding van de publieke site (`…/aannemer/handleiding.json`); werkt pas na de push.
4. Drive-script: `drive/Code.ingevuld.gs` plakken → Deploy → Manage deployments → Version: New (dagmail over aannemersfacturen, back-up van de nieuwe tabellen).

- **Aannemer (portaal › tabblad Facturen):** pdf slepen of kiezen, factuurnummer (voorgesteld uit de bestandsnaam), datum, vervaldag (+30/+60 d), bedrag excl. en btw (knoppen 21/6/0 %), omschrijving. Koppelen aan loten of posten is optioneel, met of zonder bedrag. Zolang de factuur *ontvangen* of *vraag van BROS* is, kan hij ze wijzigen (ook de pdf vervangen) of intrekken; na goedkeuring niet meer. Max. 15 MB per pdf, 30 facturen per dag, hetzelfde nummer niet twee keer per project.
- **BROS (beheer):** Facturatie per project → blok *Facturen van aannemers* met status, betaaldatum, vinkje *Klant* (zichtbaar in het klantenportaal, standaard uit), pdf en 💬 toelichting; daaronder *kostprijs per lot versus aannemersfacturen* (hoeveelheid × aankoopprijs uit de meetstaat; een factuur zonder bedragen per lot wordt verdeeld naar verhouding van de kostprijs; facturen met een open vraag tellen niet mee). Tabblad **Facturen › Aannemers** (sinds 1.50; eerst 'Aankoop'): alle facturen over alle projecten (te behandelen, te betalen met vervaldag, betaald) met zoeken; badge = aantal te behandelen. *Vraag aan aannemer* vraagt een toelichting die de aannemer in zijn portaal ziet; past hij de factuur aan, dan staat ze weer op *ontvangen*.
- **Meldingen:** een nieuwe factuur verschijnt meteen in het Planbord (melding + badge) en komt één keer per dag (vanaf 7 u) in een mail aan `YUKI.REPORT_TO` met een link naar Aankoop. Enkel beheer ziet aannemersfacturen (medewerkers niet).
- **Klant:** ziet enkel de facturen waarbij *Klant* aangevinkt is (Facturatie › *Facturen van aannemers*), met pdf en status, zonder jullie toelichting.
- **Hulp (aannemersportaal, knop Hulp bovenaan):** handleiding met zoeken + assistent (Edge Function `assistent`, modus `hulp`). Die kent enkel de handleiding, geen dossiers of prijzen; grenzen: 5 vragen per minuut en 40 per dag per login, 1500 per maand samen (`instellingen.assistent.plafond_hulp`); uitzetten met `instellingen.assistent.aannemer_hulp = false`; eigen model met `model_hulp`. Vragen en antwoorden staan in `aannemer_hulp` (enkel beheer leest). De handleiding aanpassen = `aannemer/handleiding.json` bewerken en pushen.
- **Gebruiksgemak:** startscherm *Te doen* over alle projecten (te laat eerst; klik = meteen op de juiste plaats), knop *Vernieuwen* en vanzelf verversen na 5 min weg, pdf's slepen (facturen en offertes bij prijsaanvragen), *Uitleg*-link naar de handleiding, link `…/aannemer/?p=<project>&t=facturen` opent meteen een tabblad, één melding tegelijk.

## Opnieuw uitnodigen op een ander e-mailadres (script 046)

- Had een contact al een login en nodigde je hem opnieuw uit op een ander adres, dan kreeg hij een nieuwe login maar bleef de contactfiche aan de oude login hangen → in het portaal "Nog geen project gekoppeld". Sinds script 046 koppelt een uitnodiging de contactfiche altijd aan de login van het adres waarnaar je uitnodigt; de oude login wordt inactief als hij aan geen andere fiche meer hangt (een teamlid nooit).
- Heeft de fiche al een actieve login met een ándere rol (iemand die aannemer én bouwheer is), dan stopt de uitnodiging met een melding: maak voor die rol een aparte contactfiche met een eigen e-mailadres.
- Controle 2 van het script toont klant- en aannemerslogins zonder contactfiche (die zien geen project).
- **1.48.2 (zelfde ronde):** import waarschuwt als dezelfde posten al in de meetstaat staan (geen dubbele meetstaat meer bij "Toevoegen"); een mislukte back-up wordt meteen gemeld en dagelijks opnieuw geprobeerd; de hartslagmelding ververst elk half uur; werfmodus verzendt nooit twee keer tegelijk.

## Onderhoudsvrij, robuuster en Weekritme (script 045 + nieuw drive/Code.gs, v1.48)

**In gebruik nemen:** script `sql/045_onderhoud.sql` uitvoeren (controle: `1 | 0`) → pushen → `drive/Code.ingevuld.gs` plakken → in de editor één keer **onderhoudInstall** uitvoeren en de toestemming geven (nieuw recht: het mailquotum lezen) → een nieuwe versie online zetten. Daarna draait het onderhoud vanzelf. Optioneel: de Edge Function `assistent` opnieuw plakken.

- **Zonder omkijken (Drive-script, functie `onderhoud`, elk uur via de trigger `onderhoudUur`, die automatisch wordt aangemaakt):**
  - *hartslag* — elk uur een schrijfactie in `instellingen.hartslag`: een gratis Supabase-project wordt zo nooit gepauzeerd na een week zonder gebruik. Valt de hartslag langer dan 6 uur stil, dan toont het Overzicht aan beheerders wat te doen (`onderhoudInstall` uitvoeren).
  - *back-up* — elke week alle tabellen als `planbord-JJJJ-MM-DD.json.gz` in Drive, map **BROS Planbord back-ups** (laatste 12 weken; oudere gaan naar de prullenbak). Foto's/plannen in de Supabase-opslag zitten daar niet in.
  - *bewaking* — elke week database- en opslaggebruik (`pb_gebruik()`, enkel met de service key), Drive/Gmail-opslag; een mail naar `YUKI.REPORT_TO` enkel als iets boven 80 % zit.
  - *zelfherstel* — een vaste trigger (`yukiSync`, `documentenDigest`, `weekoverzicht`) die er eerder was en verdween, wordt opnieuw aangemaakt. Gemiste maandagmails worden maandagnamiddag/dinsdag ingehaald.
  - *mailquotum* (gmail.com ±100 ontvangers/dag): de digest, het weekoverzicht en wachtwoordmails houden een reserve van 20 voor codes, uitnodigingen en goedkeuringen; wat niet verstuurd kon worden, gaat later (niet als "gemaild" gemarkeerd). Lange `in.(…)`-lijsten gaan in stukken (URL-limiet van Apps Script).
- **Fouten opgelost:** verdwenen Drive-bestanden worden echt opgeruimd (enkel bij een volledige lijst en nooit een document waar een factuur/overeenkomst/woningdossier naar verwijst); ongeldige prijzen/marges/percentages worden geweigerd i.p.v. € 0; een werfpunt bewaren in het Planbord overschrijft niet meer wat de aannemer intussen meldde; posten die al in een vordering staan, kan je niet meer verwijderen (Vervallen gebruiken); een half mislukte import wordt teruggedraaid; realtime-wijzigingen tijdens een bulkactie worden achteraf herladen; tijden in Belgische tijd; nieuwe postcodes na het hoogste nummer; CSV-export in Safari; dubbele abonnementen na opnieuw inloggen; het Planbord probeert zelf opnieuw te laden na een storing.
- **Beveiliging:** Yuki-facturen worden enkel automatisch verwerkt als Gmail de handtekening van yukiworks bevestigt (anders label *Planbord/te bekijken* en een melding); nooit een vordering van € 0 koppelen; een login die iemand zelf aanmaakte met het adres van een klant wordt bij de uitnodiging verwijderd en vervangen; foto-adressen enkel van `*.supabase.co`; wachtwoordmails max. 4 per dag per adres.
- **Werfmodus en portalen:** tijdelijke serverfouten verbruiken geen pogingen meer en de wachtrij probeert zelf opnieuw (30 s); geen dubbel verzenden vanuit twee tabbladen; mislukte items kan je ook verwijderen; bij een verlopen sessie blijft de app bruikbaar met een balk *Aanmelden*; een herhaalde "opgelost"-melding of reactie geeft geen fout/dubbel meer (script 045); de service workers ruimen enkel hun eigen cache op en bewaren de gedeelde scripts offline.
- **Sneller:** de Supabase-bibliotheek staat nu in `vendor/` (geen CDN meer nodig); tabellen worden met een sleutel gebladerd i.p.v. OFFSET; realtime-updates worden per beeld gebundeld; terug naar het tabblad herlaadt alles enkel na meer dan 2 minuten weg; toegangsregels en views controleren de rol één keer per opvraging (script 045); `version.json` bevat enkel nog de laatste versie (geschiedenis in `CHANGELOG.md`).
- **Weekritme (Overzicht en de dagring rechtsboven):** vijf dagringen voor je week, je *reeks* (werkdagen op rij met uren ingevuld; weekends tellen niet mee), en kleine onderscheidingen: *Volle week*, *Bij* (niets over de datum), *Opruimer* (10 taken afgevinkt) en *Reeks 10*. Mijlpalen bij een volle week, 5/10/20/… dagen op rij en de tiende afgevinkte taak. Uit te zetten met de animaties (klik op de dagring).
- **Marge alles… (v1.48.1):** in de meetstaat van een project, naast *Btw alles…*: alle posten in één keer op 10/15/20 % of een ander %, of *lotmarge* (eigen marge leegmaken). Goedgekeurde posten (akkoord/meer-/minwerk) houden hun klantprijs, tenzij je bij de tweede vraag kiest om ze mee te nemen. Na een import uit Excel staat elke post op 0 %: zo zet je er in één keer je marge op.
- **Assistent (optioneel opnieuw plakken):** `supabase/functions/assistent/index.ts` — als het taalmodel niet bereikbaar is (model weg, sleutel of tegoed op), krijgt de klant toch een antwoord en BROS een voorstel i.p.v. een foutmelding.

## Afspraken in de Google Agenda: toestemming (v1.47, nieuw drive/Code.gs, geen databasescript)

- Afspraken komen in de agenda `brosburo@gmail.com` (`AFS_AGENDA_ID` in het script; scripteigenschap `AGENDA_ID` overschrijft dat, bv. voor een gedeelde agenda).
- **Toestemming geven (eenmalig):** open het Drive-script als brosburo@gmail.com → kies bovenaan de functie **agendaMachtiging** → **Uitvoeren** → *Toestemming controleren* → account kiezen → bij "Google heeft deze app niet geverifieerd": *Geavanceerd* → *Ga naar … (onveilig)* → **Toestaan**. Het logboek toont "Agenda in orde". Daarna **Implementeren → Implementaties beheren → potlood → Versie: Nieuwe versie → Implementeren**.
- **Geen toestemmingsvenster, meteen "geen toestemming"?** Dan heeft het script een manifest met een vaste lijst rechten: Projectinstellingen (tandwiel) → vink *Manifestbestand appsscript.json weergeven in editor* aan → open `appsscript.json` → zet `"https://www.googleapis.com/auth/calendar"` bij in `"oauthScopes"` → opslaan → `agendaMachtiging` opnieuw uitvoeren.
- **Controle:** Planbord › Instellingen › Drive-koppeling › **Agenda testen** (Drive-actie `agendatest`): toont in welke agenda de afspraken komen, of wat er nog ontbreekt.
- Lukt de agenda niet, dan gaan de mails aan de deelnemers gewoon door en toont het Planbord 20 seconden wat je moet doen.

## Aannemersportaal per project (v1.46, geen databasescript)

- **Projectenlijst:** heeft een aannemer meer dan één project, dan start `aannemer/` op *Je projecten bij BROS*: lopende projecten, prijsvragen en (ingeklapt) afgeronde projecten. Elke kaart toont wat er openstaat — open werfpunten (rood als er te laat zijn), actiepunten, prijsaanvragen, meetstaat ter goedkeuring, wacht op controle, voorgelegd aan BROS, afspraken — en elke teller opent meteen het juiste tabblad van dat project. Met één project opent het portaal meteen dat project (zoals vroeger).
- **In een project:** onder de kopbalk **‹ Alle projecten** met de projectnaam (de keuzelijst bovenaan is weg). Alle tabbladen tonen enkel dat project; ook de afspraken in het overzicht.
- **Terugknop:** elke stap (project, tabblad, werfpunt, prijsaanvraag) komt in de browsergeschiedenis, dus de terugknop van de telefoon of browser gaat stap voor stap terug in plaats van het portaal te verlaten.
- **Rechtstreekse link:** `aannemer/?p=<project-id>` opent meteen dat project (de werfmodus-link in het overzicht gebruikt `werf/?p=<project-id>`).

## Reacties op werfpunten — aannemer ⇄ BROS (script 044, v1.45)

- **Aannemer:** in het aannemersportaal (Werfpunten › punt) een opmerking schrijven en **💬 Bewaren — nog niet opgelost** (de knop werkt zodra er tekst staat), of in de werfmodus **💬 Opmerking voor BROS (nog niet klaar)**. Opmerkingen worden toegevoegd aan `vaststellingen.opmerking` als regel "dd/mm uu:mm · naam: tekst" (RPC `aannemer_vaststelling_melden`, niet meer overschreven). Mail aan de projectverantwoordelijke (Drive-actie `werfpuntfeedback`, max. 6 per uur per punt).
- **BROS:** in het Planbord › Werf staat **💬 reactie** bij een punt waar de laatste opmerking van de aannemer komt. In het punt: het gesprek en **Reactie aan de aannemer** (RPC `werfpunt_reactie`, regel "BROS (naam)"), per mail aan de toegewezen aannemer (Drive-actie `werfpuntreactie`). Het veld Opmerking overschrijft het gesprek niet meer.

## Werfpunten gemeld door aannemers — eerst voorgelegd aan BROS (script 043, v1.44)

- **Aannemer — werfmodus (`werf/`, ook offline):** knop **📷 Punt melden**: foto's, titel, omschrijving, ruimte en eventueel een pin op het plan → *Voorleggen aan BROS*. Foto's gaan naar `werf/<project>/aannemer/…jpg` (opslagregel `werf_insert` uitgebreid), het punt via RPC `aannemer_werfpunt_melden` (id van het toestel: een herhaalde verzending vult enkel foto's aan; max. 40 per dag). Het wordt een vaststelling met `te_beoordelen` en `gemeld_door_aannemer`; zolang het voorgelegd is kan hij het niet als opgelost melden. In het aannemersportaal: Werfpunten › **📷 Nieuw punt melden** (opent de werfmodus).
- **BROS:** mail aan de projectverantwoordelijke (Drive-actie `werfpuntmelding`, token van de aannemer). Planbord › project › Werf: banner *te beoordelen*; in het punt *Punt van de aannemer goedkeuren* (verantwoordelijke staat standaard op de aannemer zelf → taak en zichtbaar als gewoon werfpunt), **Antwoord aan de aannemer** (`vaststellingen.bros_antwoord`, + wie/wanneer via trigger) of niet weerhouden (status *Vervallen* + reden als antwoord).
- **Antwoord:** zichtbaar in de werfmodus en het aannemersportaal (view `aan_vaststellingen`: ook de eigen meldingen, kolommen `door_mij`, `te_beoordelen`, `bros_antwoord`) en per mail (Drive-actie `werfpuntantwoord`). Ook bij punten die een klant meldde (view `klant_vaststellingen`, klantenportaal › Werf).

## Vragen van aannemers en klanten beantwoorden (script 042, v1.43)

- **Planbord › Voorstellen › Beantwoorden…** (ook bij het project › Vragen): je antwoord aan de aannemer of klant, met het vinkje *Maak er ook een taak van* (titel, wie, tegen, fase). Zonder vinkje is de vraag afgehandeld (status *beantwoord*). Een al beoordeelde vraag kan je nog (opnieuw) beantwoorden. RPC `voorstel_beantwoord` (enkel team); kolommen `taak_voorstellen.bros_antwoord`, `beantwoord_op`, `beantwoord_door`.
- **Aannemer:** het antwoord staat onder zijn vraag in het aannemersportaal (tab Vragen, view `aan_vragen`) en hij krijgt een mail. **Klant:** het antwoord komt als bericht van BROS in zijn gesprek (tab Vragen; `assistent_berichten.rol = 'bros'`, met de naam in `afzender`) en hij krijgt een mail (nl/en). De assistent ziet het antwoord ook als context bij volgende vragen.
- **Mail:** Drive-actie `antwoordmail` (team), één keer per antwoord. Weigeren met een reden werkt zoals voorheen.

## Afspraken ter plaatse — Google Agenda en portaal (script 041, v1.42)

- **Planbord › taak › Afspraak ter plaatse:** op de werf (adres van het project), op kantoor van BROS (Kloosterstraat 165, 2000 Antwerpen) of een ander adres; datum = startdatum van de taak, van–tot (leeg = 1 uur), onderwerp voor de agenda (leeg = titel van de taak) en de deelnemers (klant en aannemers van het project). In de takenlijsten staat een label 📍 met uur en plaats. Code: `afspraken.js` (Planbord) en `agenda.js` (gedeeld: .ics en Google-link, ook voor de portalen).
- **Google Agenda van brosburo:** het Drive-script (actie `afspraak`) zet de afspraak in de standaardagenda van het scriptaccount als "PB/Klant, onderwerp" (initialen van de verantwoordelijke) met het adres, en werkt ze bij of verwijdert ze bij elke wijziging — ook als datum, uur, plaats, deelnemers of verantwoordelijke wijzigen, de afspraak uitgevinkt of de taak verwijderd wordt (`taken.agenda_event_id`). Wijzig de afspraak in het Planbord, niet in de agenda.
- **Mail aan de deelnemers:** bij een nieuwe of gewijzigde afspraak een mail (nl/en volgens het contact) met agendabestand (.ics, zelfde UID → de nieuwe versie vervangt de oude); wie niet meer aangevinkt is of als de afspraak vervalt, krijgt een annulering. Geen mails voor afspraken in het verleden of met het vinkje "Deelnemers mailen" uit. Wat gemaild werd: `taken.afspraak_mail`.
- **Portalen:** views `klant_afspraken` en `aan_afspraken` (enkel als deelnemer aangevinkt, vanaf een week geleden). Bovenaan het welkomstscherm (klant) en het overzicht (aannemer): "Je afspraken met BROS" met **In mijn agenda** (.ics voor Apple Agenda, Outlook, …) en **Google Agenda**. Deelnemers zonder portaaltoegang krijgen enkel de mail.
- **Eenmalig na het plakken van het nieuwe Drive-script:** voer `agendaMachtiging()` uit in de editor en geef toestemming voor Google Agenda; daarna een nieuwe versie online zetten.

## Standaardverantwoordelijken per fase en standaardtaak (script 040, v1.41)

- **Instellen:** Instellingen › *Fasen en standaardtaken*. Bij een fase: *Standaard verantwoordelijke van deze fase* (Projectlead of een medewerker). Bij elke standaardtaak: *Zoals de fase*, *Projectlead* of een medewerker. Kolommen `fasen.standaard_wie` en `standaardtaken.standaard_wie` (null = projectlead resp. zoals de fase, `'lead'` = projectlead, anders een profiel-id). Enkel beheer kan dit wijzigen (bestaande policies).
- **Gebruik:** bij een nieuw project en bij *Fase toevoegen* krijgt elke standaardtaak: de keuze bij de taak → anders die van de fase → anders de projectlead. Een medewerker die op inactief staat, valt terug op de projectlead. De taak onthoudt van welke standaardtaak ze komt (`taken.standaard_taak`; script 040 koppelt bestaande taken op fase + titel).
- **Voorstel invullen…:** vult lege instellingen in op basis van de namen (Phil: offerte, contract, klantafspraken, bespreking voorontwerp, moodboard/functies/materialisatie, meetstaat en offertes opvragen, definitief vastleggen · Thomas: werffasen, planning, opmeting bijwonen, oplevering · Noa: opmeting, ontwerp, plannen, VWX, 3D, renders). Je ziet het eerst in een lijst en past aan vóór je bewaart; wat al ingesteld was, blijft staan.
- **Toepassen op lopende projecten…:** toont de open taken van projecten in offerte/lopend/on hold die afwijken van de standaard. Aangevinkt zijn enkel taken die nu bij de projectlead (of niemand) staan; met de hand aan iemand anders gegeven taken staan niet aangevinkt. Afgewerkte taken en afgeronde/verloren projecten blijven ongemoeid.

## Overeenkomsten goedkeuren in het klantenportaal (script 039, v1.40)

- **Voorleggen:** Planbord › project › **Dossier** › *Overeenkomsten* › **+ Overeenkomst**: titel, een pdf uit de projectmap (of opladen van je computer), deadline, toelichting en wie moet goedkeuren (standaard alle bouwheren met portaaltoegang; contactpersonen kan je aanvinken). Het Planbord haalt de pdf op (Drive-actie `bestand`, nu ook voor het team), bewaart een **vaste kopie** in de private opslag `overeenkomsten` (`<project>/<id>.pdf`) met de **SHA-256-vingerafdruk**, en mailt iedere tekenaar (Drive-actie `ovmail`, soort `voorgelegd`). Een voorgelegde overeenkomst kan niet meer van document wisselen (trigger `overeenkomst_vast`): intrekken en opnieuw voorleggen.
- **Klantenportaal › Akkoord › Overeenkomsten:** de klant opent eerst de pdf (tijdelijke link), vinkt *Ik heb de overeenkomst gelezen en ga ermee akkoord* aan, typt zijn volledige naam en vraagt een **code van 6 cijfers per mail** (Drive-actie `ovmail` soort `code`; 15 minuten geldig, max. 5 per uur, max. 5 foute pogingen). Met de code geeft hij akkoord (`overeenkomst_beslis`); of hij stuurt een vraag / *niet akkoord* (dan staat de overeenkomst op *Niet akkoord*). Vastgelegd per tekenaar (`goedkeuring_tekenaars`): getypte naam, e-mail van de login, tijdstip, IP-adres en browser. **Iedere tekenaar keurt zelf goed**; pas als iedereen akkoord is, staat de overeenkomst op *Goedgekeurd*. BROS (info@, de projectlead en wie voorlegde) krijgt bij elke beslissing een mail, de tekenaar een bevestiging met de controlecode.
- **Getekende pdf:** zodra iedereen akkoord is, maakt het Planbord (bij de eerstvolgende keer dat het open staat, elke 2 minuten nagekeken; of met de knop *Getekende pdf maken*) de pdf = de vaste kopie (eerst gecontroleerd op de vingerafdruk) + een **akkoordpagina** met per tekenaar naam, login, tijdstip, IP en browser. Die komt in **Documenten/Overeenkomsten** van de projectmap, gedeeld met de klant (de documentmelding volgt via het Drive-script) en staat in het portaal bij *Eerdere beslissingen*. *Details* toont de gegevens in het Planbord.
- **Beveiliging:** tekenaars kan de klant niet zelf wijzigen (geen update-policy). De code zelf staat in `goedkeuring_codes` (md5 van code + tekenaar): enkel het Drive-script schrijft ze (service key), niemand met een login kan ze lezen — ook het team niet. De klant leest enkel `klant_goedkeuringen` en `klant_tekenaars`. Opslag `overeenkomsten`: opladen enkel door het team; lezen door het team en de klanten van dat project; verwijderen enkel door een beheerder en **niet** voor de vaste kopie van een voorgelegde overeenkomst.
- **Vergrendeld (triggers `overeenkomst_vast`, `tekenaar_vast`):** het document (pad, vingerafdruk, project) wijzigt nooit; de status wijzigt enkel via de goedkeuring in het portaal of door intrekken (open → ingetrokken); een overeenkomst of bouwheer waarover al beslist werd, kan niet verwijderd worden (bewijs). Bouwheren toevoegen kan enkel zolang niemand besliste. **Iedere bouwheer heeft een eigen login (eigen e-mailadres) nodig:** twee bouwheren met hetzelfde e-mailadres weigert het Planbord (anders zou één login voor beiden tekenen).
- **Getekende pdf maar één keer:** `goedkeuringen.getekend_drive_id` wordt gezet zodra de pdf in Drive staat. Verplaats of verwijder je ze later, dan maakt het Planbord er geen nieuwe (de link in het Planbord wijst dan naar het Drive-bestand). Ook de Drive-link wordt meteen gedeeld (zoals Documenten › Delen).
- **Juridisch:** dit is een gewone elektronische handtekening (bewijs: login, code per mail, tijdstip, IP, vingerafdruk van het document). Voor de meeste overeenkomsten volstaat dat; voor bijzondere gevallen kan een gekwalificeerde handtekening (bv. itsme/eID) nodig zijn.

## Testmodus — de portalen bekijken als klant of aannemer (script 038, v1.39)

- **Wie:** enkel een beheerder met `profiles.testmodus` = aan. Script 038 zet dat aan voor de beheerder wiens naam of e-mail met "phil" begint (de controle onderaan toont voor wie). Via de app kan niemand het aan- of uitzetten (trigger `profiles_testmodus_guard`), enkel in de SQL-editor.
- **Gebruik:** Planbord › klik rechtsboven op je naam › **🧪 Testmodus** › klanten- of aannemersportaal, project, contact (een bouwheer of contactpersoon voor de klant; voor de aannemer ook contacten die niet gekoppeld zijn: die zien enkel hun prijsvragen) › *Portaal openen*. Het portaal opent in een nieuw tabblad met een oranje balk *TESTMODUS*; ook zonder login van dat contact.
- **Alleen bekijken:** de databank geeft de gegevens van het contact enkel bij **lezen** (PostgREST voert GET-aanvragen read-only uit) en enkel voor aanvragen met de header `X-Client-Info: bros-voorbeeld=<rol>:<contact>` (alleen het portaal in testmodus stuurt die; het Planbord niet). Elke schrijfactie (akkoord geven, prijzen invullen, opladen…) loopt onder je eigen rol en wordt geweigerd; het portaal houdt ze bovendien zelf tegen (`portaal-voorbeeld.js`), net als mails via het Drive-script en de assistent. *Uitloggen* of *Testmodus stoppen* beëindigt de testmodus (je blijft ingelogd in het Planbord). Na 12 uur vervalt ze vanzelf.
- **Technisch:** tabel `portaal_voorbeeld` (één rij per beheerder), RPC's `voorbeeld_start` / `voorbeeld_stop`, view `mijn_voorbeeld`, functie `voorbeeld_contact(rol)`. `is_klant`, `is_aannemer`, `mijn_contacten`, `klant_projecten`, `aannemer_projecten` en de views `klant_ik`, `klant_taken`, `klant_notitie_taken`, `klant_assistent_berichten` houden er rekening mee. In de testmodus is live bijwerken uit (herladen toont nieuwe gegevens). Het gekozen contact zit mee in de link en de header: start je een ander contact, dan toont een ouder tabblad niets meer.

## Prijsvragen — prijzen opvragen, vergelijken en gunnen per post (script 037, v1.38)

De standaardmanier om prijzen binnen te krijgen. Bouwt op de prijsaanvragen van script 025: elke deelnemer van een prijsvraag is een prijsaanvraag (mails, herinneringen en het aannemersportaal blijven werken).

- **Planbord › project › Meetstaat › Prijsvragen** (enkel beheer, `pv-beheer.js`, geladen vóór app.js): *+ Prijsvraag* of *Prijsvraag voor n posten zonder kostprijs* (posten zonder kostprijs die nog in geen lopende prijsvraag zitten).
  - **Posten:** hele loten of losse posten (per lot open te klappen). Een volledig gekozen lot wordt per lot bewaard (`loten`, nieuwe posten in dat lot komen er later bij); anders de lijst `posten`.
  - **Wat sturen we mee:** *enkel posten, hoeveelheden en eenheden* of *onze prijzen uit de meetstaat min x % marge* (standaard 10 %, `prijsvragen.richtprijs_marge`). Dan krijgt elke deelnemer per post een voorstel (`prijsaanvraag_regels.richtprijs` = klantprijs × (1 − afslag), ook als ingevulde prijs) dat hij kan aanpassen. Het percentage ziet hij niet.
  - **Aannemers:** alle contacten behalve klanten (zoeken op naam, firma, vakgebied, gemeente), ook wie niet aan het project gekoppeld is: die ziet in zijn portaal enkel deze prijsvraag, met projectnummer en gemeente (geen klantnaam — ook niet in de mails). Iedereen krijgt een mail (met uitnodiging voor het portaal als hij nog geen login heeft).
  - Per prijsvraag: *+ Aannemer*, *Bewerken* (titel, deadline en bericht gelden voor alle lopende deelnemers), *Sluiten* (niemand kan nog invullen, herinneringen stoppen), *Herinneren*, verwijderen. Bijlagen (📎) openen via een tijdelijke link.
- **Aannemersportaal › Prijsaanvragen:** per post eenheidsprijs, *n.a.* (niet aangeboden) en opmerking; met onze prijzen staat het voorstel al ingevuld (afwijking → "voorstel BROS € …"). Offerte als pdf toevoegen (max. 5 × 15 MB, private opslag `offertes`). Daarna ziet hij *Gegund* (met ✓ bij zijn gegunde posten) of *Niet weerhouden*.
- **Vergelijken en gunnen:** per post de prijzen naast elkaar (met kost nu en ons voorstel), groen = laagste, oranje = > 50 % boven de laagste, *n.a.* en ontbrekende prijzen per lot en in het totaal ("onvolledig"). Klik op een prijs om die post te gunnen (opnieuw klikken = niet meer), of *Laagste per post* / *alles* per aannemer. Enkel ingediende prijzen. Onderaan: aantal gekozen posten, kostprijs van de keuze t.o.v. nu, per aannemer.
- **Gunning toepassen** (`prijsvraag_gunnen`): de gekozen prijs wordt de kostprijs. *Klantprijs behouden* (standaard aan bij een prijsvraag met onze prijzen): de marge wordt herrekend; uit: de marge blijft en de klantprijs volgt. Posten met klantakkoord (akkoord/meerwerk/minwerk) houden altijd hun klantprijs. Zolang de prijsvraag loopt, is een gunning voorlopig: de kostprijs staat al in de meetstaat, maar de aannemer ziet zijn ✓ pas bij het **afronden**. Dan worden de winnaars gekoppeld aan het lot van hun posten (Dossier › Contacten) en gemaild, en staat wie indiende maar niets kreeg op *niet weerhouden* (met een korte mail; wie niet indiende, staat op afgesloten). Een gegunde post kan de aannemer niet meer wijzigen; een andere prijs wijzigen na het indienen zet zijn aanvraag terug op *in te vullen* (opnieuw indienen nodig). Een gunning wijzigen of intrekken kan later nog (`prijsvraag_gunning_weg`; de kostprijs blijft dan staan). Bij posten met klantakkoord weigert het gunnen een prijs waarmee de klantprijs niet kan blijven staan.
- **Herinneringen:** zoals voorheen elke week (max. 4), plus één keer in de laatste 2 dagen vóór de deadline (`herinnerd_deadline`); een nieuwe deadline zet die opnieuw klaar.
- **Bestaande prijsaanvragen** staan per project in één prijsvraag *Prijsaanvragen vóór v1.38*.
- **Beveiliging:** `prijsvragen` en `prijsvraag_gunningen` enkel beheer; de aannemer leest `aan_prijsaanvragen`, `aan_prijsaanvraag_posten` en `aan_prijsvraag_projecten` (enkel zijn eigen aanvragen) en schrijft via `prijs_invullen`, `prijsaanvraag_indienen` en `prijsaanvraag_bijlage` (enkel zolang aanvraag en prijsvraag lopen). Opslag `offertes`: opladen enkel in de eigen lopende aanvraag, lezen door de aannemer zelf en beheer.
- De *Meetstaat voor aannemers* (script 032: BROS stelt prijzen voor, de aannemer gaat akkoord) blijft bestaan voor wie je zonder prijsvraag rechtstreeks een prijs wil voorleggen.

## Klantenportaal fase 3 — voortgang, woningdossier, Engels (script 036, v1.37)

- **Voortgang:** tabellen `werf_fotos` (foto in `werf/<project>/voortgang/`, `gedeeld_klant`) en `werf_updates` (één tekst per project per week, `week` = maandag). Werfmodus: balk **📸 Voortgang voor de klant** met vinkje *meteen delen met de klant* — foto's gaan via de wachtrij, dus ook zonder bereik. Planbord: tabblad **Werf** › *Voortgang voor de klant* — foto's opladen, per foto het vinkje *klant*, per week een korte tekst. Portaal: tabblad **Werf** › *Voortgang* (laatste 4 weken, knop voor alle weken; enkel foto's uit de eigen Supabase-opslag). De weekmail vermeldt het aantal nieuwe gedeelde foto's.
- **Woningdossier:** tabel `woningdossier` (ruimte, onderdeel, materiaal, kleur, leverancier, referentie, garantie tot, onderhoud, document). Planbord: tabblad **Dossier** › *Woningdossier* — rijen inline bewerken, **Overnemen uit keuzes** (gekozen/bevestigde keuzes), document koppelen (🔒 = nog niet gedeeld), schakelaar *Zichtbaar voor de klant* (`projecten.dossier_klant`). Portaal: tabblad **Woningdossier** per ruimte, met knop Afdrukken.
- **Engels:** `contacten.taal` (nl/en) — in het contactformulier *Taal portaal en mails*. Het portaal kiest: eigen keuze van de klant (knop EN/NL rechtsboven, onthouden op het toestel en via RPC `klant_taal` ook voor de weekmail) › taal van het contact › taal van de browser. Vertaling in `klant/i18n-en.js` (vaste teksten + patronen); wat BROS zelf schrijft (posten, lotnamen, verslagen, keuzes, teamteksten, documentnamen) blijft zoals ingevoerd. Instellingen › Klantenportaal: Engelse versie van welkomst-, werkwijze- en contacttekst. De weekmail heeft een Engelse versie.
- **Live:** de nieuwe tabellen raken `portaal_pings` aan (enkel gedeelde foto's / zichtbaar dossier) en zitten in de realtime-publicatie.

## Klantenportaal fase 2 — keuzes, meerwerk aanvragen, werfpunten (script 035, v1.36)

- **Keuzes en materialen:** tabellen `keuzes` (status concept → open → gekozen → bevestigd, of vervallen) en `keuze_opties` (naam, meerprijs excl. btw, leverancier, referentie, https-link, foto's in `werf/<project>/keuzes/`). Beheer: tabblad **Keuzes** op de projectfiche (`kp-beheer.js`, geladen vóór app.js). De klant kiest via RPC `klant_keuze_maken` (naam verplicht, enkel bij status open): bij een meer-/minprijs maakt de databank een post (groep KEUZES, status meerwerk/minwerk, `akkoord_op` = nu, klantprijs = meerprijs via marge 0) in het lot van de keuze (anders het eerste lot). **Heropenen** verwijdert die post en zet de keuze weer open.
- **Meerwerk aanvragen:** tabel `meerwerk_aanvragen` (ingediend → in_behandeling → voorstel / geweigerd, of ingetrokken door de klant). Klant: RPC `klant_meerwerk_aanvragen` (max. 15 per dag, max. 10 foto's in `werf/<project>/klant/`), `klant_meerwerk_intrekken`. Planbord: paneel bovenaan **Meetstaat** — status, antwoord (zichtbaar voor de klant) en het gekoppelde voorstel (goedkeuring).
- **Werfpunten van de klant:** `vaststellingen.gemeld_door_klant` en `te_beoordelen`. RPC `klant_werfpunt_melden` (max. 40 per dag) maakt een open punt, zichtbaar voor de klant, te beoordelen. `aan_vaststellingen` toont het de aannemer pas als `te_beoordelen` uit staat; de taak voor de verantwoordelijke (trigger `vaststelling_taak`) ook pas dan. Planbord: melding op het tabblad Werf, label *te beoordelen*, en in het formulier de schakelaar *Punt van de klant goedkeuren*. View `klant_vaststellingen`: enkel de punten die de klant zelf meldde, met hun status (zonder interne opmerkingen).
- **Foto's van de klant:** opslag `werf`, enkel jpg in `<eigen project>/klant/` (policy `werf_insert`), verkleind tot 1600 px in de browser.
- **Mail aan BROS:** actie `klantmelding` in het Drive-script (keuze / meerwerk / werfpunt) → mail aan de projectverantwoordelijke (anders info@), één keer per record, max. 30 per uur per klant.
- **Live:** de nieuwe tabellen raken `portaal_pings` aan (script 034) en zitten in de realtime-publicatie voor het Planbord.

## Klantenportaal fase 1 — betalen, live, app, weekmail (script 034, v1.35)

- **Betalen:** per verzonden factuur toont het portaal bedrag (incl. btw), IBAN, begunstigde, BIC, gestructureerde mededeling en vervaldag, met een **EPC-QR-code** (versie 002, Febelfin: de mededeling `+++123/4567/89012+++` staat op de plaats van de gestructureerde referentie). IBAN/BIC/begunstigde: Instellingen › Klantenportaal (IBAN wordt gecontroleerd). Zonder IBAN geen QR, enkel de factuur-pdf.
- **Uit Yuki:** `yukiSync` leest nu ook de mededeling (enkel met kloppend controlegetal) en de vervaldag uit mail en pdf, bewaart de pdf als `Factuur <nr>.pdf` in `<projectmap>/Documenten/Facturen` (link leesbaar, gedeeld met de klant, zonder extra documentmail) en koppelt ze aan de vordering (`factuur_document`). Dat gebeurt los van de koppeling zelf: zonder script 034 lukt de koppeling nog altijd. Voor facturen die al gekoppeld waren: éénmaal `yukiBetaalgegevensAanvullen()` uitvoeren. Manueel: vorderingsstaat › Mededeling / Vervaldag / Factuur-pdf.
- **Live:** tabel `portaal_pings` (één rij per project). Triggers op vorderingen, vordering_regels, meetstaat_posten (dus ook prijzen en lotmarges via script 033), goedkeuringen, notities, documenten, werfverslagen, werfplannen, taken, uren, klant_timing, vaststellingen, project_contacten en projecten raken ze aan, max. één keer per transactie. Het portaal luistert via realtime en herlaadt stil (niet terwijl de klant iets invult); vangnet: bij terugkeer na 2 min en elke 10 min.
- **App:** `klant/manifest.json`, `klant/sw.js` (enkel de eigen app-schil, netwerk eerst; Supabase, Drive en CDN's nooit uit de cache), iconen zoals de werfmodus.
- **Weekmail:** `weekoverzicht()` in het Drive-script, elke maandag 8–9 u (éénmaal `weekoverzichtInstall()` uitvoeren; voorbeeld naar info@: `weekoverzichtProef()`). Per klant met portaallogin en `contacten.weekmail` aan, per lopend project: nieuwe verslagen, werfverslagen, documenten en facturen sinds de vorige mail, plus openstaande akkoorden, facturen (vervallen in het vet) en actiepunten. Niets → geen mail. De klant zet ze uit op Welkom (RPC `klant_weekmail`).

## Rekenregels voor prijzen en facturen (script 033, v1.34)

Eén regel overal — Planbord (`msVerkoopEP`/`msVerkoop`/`rowSigned`), pdf, Excel-export, vorderingen, klantenportaal (`klant_meetstaat`), aannemersportaal, Yuki-koppeling (`yukiCalc`) en de databank (`meetstaat_posten_v`, trigger `vordering_bevriezen`):

- **Klant-EP** = kostprijs × (1 + marge), afgerond op de cent (half weg van nul). Marge = eigen marge van de post, anders die van het lot.
- **Totaal** = hoeveelheid × klant-EP, afgerond op de cent. **Minwerk** is altijd −|totaal| (ook bij een negatieve hoeveelheid); in de Excel-export staat minwerk met een negatieve hoeveelheid, want in het sjabloon is eindsaldo = M + T en telt de tekst WEGGELATEN niet mee.
- **Marge** per post met 8 decimalen (een herrekende marge houdt de klantprijs op de cent), per lot met 4 decimalen. Toegelaten: −100 % tot +1000 %.
- **Goedgekeurde posten** (akkoord / meerwerk / minwerk): een nieuwe kostprijs (manueel, prijsaanvraag, akkoord aannemer) behoudt de klantprijs — de marge wordt herrekend. Marge of (na een portaalakkoord) hoeveelheid wijzigen vraagt bevestiging; een lotmarge wijzigen waarschuwt als zulke posten meeveranderen.
- **Vorderingen:** een verzonden/betaalde factuur telt voor `bedrag_excl` en `btw_bedrag` — de databank vult beide in bij de statuswissel (ook via Yuki). Wijzigt de meetstaat nadien, dan worden de bedragen per lot/post van die factuur herschaald naar het factuurbedrag, zodat cumul, rest en slotfactuur kloppen (Planbord én portaal). Ontwerpfacturen (op te maken) zijn niet zichtbaar voor de klant. Script 033 bevriest ook de btw van de facturen die al verstuurd/betaald waren. Gaat een factuur terug naar 'Op te maken', dan vraagt het Planbord of het bevroren bedrag gewist mag worden.
- **Getallen:** `leesGetal` leest 2,5 · 1.250,75 · 12.75 · en 1.250 (= 1250, Belgische schrijfwijze); bij hoeveelheden en bedragen vraagt `duizendKeuze` bij zo'n getal of je 1250 of 1,25 bedoelt. Een veld dat je enkel aanklikt (geen invoer), wordt bij het verlaten niet bewaard.
- **Delen met een aannemer:** `gedeeld_op` komt van de klok van de databank (trigger), zodat 'gewijzigd na delen' bij zijn akkoord betrouwbaar is.
- **Laden:** alles per 1000 rijen in vaste volgorde, ook in beide portalen en het Drive-script (`pbAll`). Zijn de prijzenviews niet bereikbaar (bv. tijdens een databasescript), dan toont het Planbord geen bedragen maar vraagt het te herladen.

## Gegevens laden per 1000 rijen (fix v1.33.1)

Supabase geeft max. 1000 rijen per aanvraag; `fetchAllRows` haalt alles op in pagina's. Elke pagina wordt gesorteerd op een unieke kolom (`id`, of `nr`/`key`/`user_id` volgens `ORDER_OF`). Zonder vaste volgorde kan de database bij elke pagina een andere volgorde teruggeven en vallen er rijen weg — zo toonde het Planbord een lager meetstaattotaal dan het klantenportaal. Nieuwe pagina-aanvragen dus altijd met `.order(...)`.

## Meetstaat voor aannemers — met prijzen, ter goedkeuring (script 032, v1.33)

- **Planbord › project › Meetstaat › Meetstaat voor aannemers** (enkel beheer): per gekoppelde aannemer *Prijzen opmaken* / *Openen*.
- **Welke posten:** de loten die in Dossier › Contacten aan de aannemer gekoppeld zijn, zonder **binnenschrijnwerk** (lot met die naam) en zonder vervallen posten. Per post of per lot vink je aan of uit — ook binnenschrijnwerk of posten uit andere loten ("toch tonen").
- **Prijs:** aannemersprijs = klantprijs × (1 − marge). Standaardmarge 10 % per aannemer; per post een eigen marge of een vaste prijs. Onderaan: totaal klant, totaal aannemer, marge BROS (€ en %) en het aantal posten zonder prijs.
- **Delen:** *Bewaren en delen* zet een vaste momentopname (`aannemer_meetstaten.regels`, met enkel zijn eenheidsprijzen) in zijn portaal en mailt hem (met uitnodiging als hij nog geen login heeft). Opnieuw delen = nieuwe versie; zijn vorige akkoord of reactie vervalt. Wijzig je daarna de meetstaat of de prijzen, dan staat er "gewijzigd sinds delen". *Niet meer delen* haalt het uit zijn portaal.
- **Aannemersportaal › Meetstaat:** bovenaan de meetstaat met zijn prijzen (per lot, met totalen). Per post een opmerking en/of tegenprijs (bewaard bij het verlaten van een veld), een algemene opmerking, zijn naam, en dan **Akkoord met deze prijzen** of **Tegenvoorstel indienen**. Met een tegenprijs kan hij niet akkoord gaan (eerst indienen of leegmaken). BROS krijgt een mail (wie deelde, beheer in kopie).
- **Bij akkoord** (`aannemer_mp_beslis`): zijn prijzen worden de **kostprijs** in de meetstaat; de **klantprijs blijft gelijk** doordat de marge van die posten herrekend wordt (op 4 decimalen; afwijking hooguit enkele cent). Posten zonder prijs blijven ongemoeid.
- **Tegenvoorstel:** in de editor zie je per post zijn opmerking en tegenprijs met een knop *Overnemen* (wordt de vaste prijs); daarna opnieuw delen.
- **Beveiliging:** de tabellen `aannemer_meetstaten` en `aannemer_meetstaat_posten` zijn enkel voor beheer; de aannemer leest alleen de view `aan_meetstaat_prijzen` (zijn eigen gedeelde versie, zonder klantprijs of marge) en schrijft enkel via `aannemer_mp_reactie` en `aannemer_mp_beslis` (controle op zijn contact, het project, de versie en de status).
- **In gebruik nemen:** voer `sql/032_aannemer_prijzen.sql` uit, en deploy het nieuwe `drive/Code.gs` (actie `aanprijsmail`) voor de mails.

## Meetstaat in het aannemersportaal (script 029, v1.28)
- De aannemer ziet onder **Meetstaat** de posten van de loten waaraan hij in dat project gekoppeld is (Dossier › Contacten › loten bij de koppeling): nummer, omschrijving, ruimte, hoeveelheid en eenheid, nooit prijzen. Zonder gekoppelde loten verschijnt het tabblad niet.
- **Pdf downloaden**: loten kiezen, lege kolommen voor eenheidsprijs en totaal (met velden firma, naam, datum, handtekening), per ruimte groeperen, klantnaam en adres al dan niet vermelden (standaard enkel projectnummer en gemeente), eigen bericht bovenaan. Zo kan hij de meetstaat zelf doorsturen naar zijn onderaannemers.
- Vereist `sql/029_aannemer_meetstaat.sql` (view `aan_meetstaat`).

## Aannemer verwittigen bij koppeling (script 028, v1.25)
- Dossier › Contacten → *+ Aannemer* (of leverancier/studiebureau/…): met het vinkje *Verwittigen per mail* (standaard aan) krijgt de partij een mail dat ze aan het project gekoppeld is, met adres, loten en de notitie. Heeft ze nog geen portaallogin, dan zit de uitnodiging voor het aannemersportaal in dezelfde mail; anders een korte melding met de portaallink. De kolom *Portaal* toont *verwittigd op …*. Voor de klant blijft *Portaal-toegang geven* de weg.
- Vereist `sql/028_aannemer_meldingen.sql` en het nieuwe `drive/Code.gs` (actie `koppelmail` + `prijsaanvraagHerinneringen`). Geen extra trigger nodig: de herinneringen lopen mee met de uurlijkse trigger van `documentenDigest` (eenmalig `digestInstall()`; instelbaar via `HERINNERING` bovenaan dat blok).

## Melding bij gedeelde documenten (script 027, v1.24.4)

Zet je bij een bestand de schakelaar *klant* of *aannemers* aan, dan krijgt de betrokkene een **gebundelde mail**: het Drive-script (`documentenDigest`, uurlijkse trigger) kijkt welke bestanden nog niet gemeld zijn en stuurt per project en per doelgroep één overzicht — pas als er 45 minuten niets meer gedeeld werd (zodat een reeks bestanden in één mail zit) en niet tussen 21 u en 7 u. Enkel contacten met een portaallogin krijgen de mail (de knop leidt naar het portaal). Script 027 zet `gedeeld_op`/`gemeld_*` op `documenten` via een trigger; bestanden die vóór het script al gedeeld waren, worden niet alsnog gemeld. Activeren: script 027 uitvoeren, nieuwe `Code.ingevuld.gs` deployen en in de scripteditor eenmalig `digestInstall()` uitvoeren (functie kiezen → Uitvoeren; de eerste keer toestemming geven).

## Telefoonnummers (script 026, v1.24.1)

GSM- en telefoonnummers worden overal in één formaat bewaard: `+32/471.93.06.33` (mobiel), `+32/3.123.45.67` of `+32/16.12.34.56` (vast), `+31/612.34.56.78` (buitenland). De databasefunctie `tel_format()` doet dat via een trigger op `contacten` (gsm, tel) en `projecten` (gsm1, gsm2), dus ook bij import; het Planbord zet het veld al om zodra je het verlaat. Script 026 zet de bestaande nummers eenmalig om.

## Snel zoeken (v1.29)
- **⌘K** (Mac) / **Ctrl+K** (Windows), of **/** buiten een invulveld, of de knop *Zoeken* in de kopbalk.
- Zoekt meteen in projecten (nummer, adres, postcode, gsm), taken, contacten (ook op gsm-nummer in elke schrijfwijze), verslagen (ook in de tekst), werfpunten, documenten, meetstaatposten en acties (*Uren registreren*, *Nieuwe taak*, *Nieuw verslag*, *Jouw dag*, *Ga naar …*).
- Projectnaam + tabblad (bv. *appel fact*, *genbrugge werf*) springt rechtstreeks naar dat tabblad; bij het gekozen project staan knoppen naar elk tabblad. Bij een contact: bellen of mailen in één klik. Een meetstaatpost opent de meetstaat en licht de rij even op.
- ↑↓ kiezen, Enter openen, Esc sluiten. Zonder zoekterm: je recent gekozen items en de acties.

## Afvinken en dagring (v1.26)
- Taak afvinken (takenlijsten, of status *Klaar* in het taakformulier): vinkje met puls en een chip *x van y* voor de fase (of het project); ongeveer één keer op zeven net iets uitbundiger. Laatste taak van een fase of van een project: kort mijlpaalmoment met het BROS-logo dat volloopt (klik om weg te klikken).
- Uren invullen voor jezelf, vandaag: de **dagring** in de kopbalk loopt vol; chip *+2 u · 6 van 8 u vandaag*. Haal je je dagdoel, dan één keer per dag een mijlpaal.
- Klik op de dagring: je uren van vandaag per project, je **dagdoel**, *Animaties* aan/uit en *Zacht geluid* (standaard uit). Die voorkeuren gelden per browser. Met 'Minder beweging' in macOS/iOS blijft enkel een rustige versie over.

## Pdf's in het klantenportaal (v1.31)
- **Meetstaat › ⤓ Pdf**: de meetstaat met verkoopprijzen, per ruimte of per nummer (zoals de klant ze op het scherm heeft staan), met subtotalen per lot/ruimte en de totalen met btw.
- **Documenten › ⤓ Pdf maken**: de klant vinkt aan wat erin moet (standaard alle gedeelde pdf's, afbeeldingen en Google-documenten; ook de meetstaat en werfverslagen) en downloadt één pdf met voorblad en inhoudstafel. Plannen en presentaties komen er volledig in, foto's/renders elk op een eigen pagina (max. 2000 px). Excel, dwg en andere types kunnen er niet in en zijn niet aan te vinken.
- Documenten worden opgehaald via het Drive-script (actie `bestand`): enkel voor een actieve klant- of aannemerslogin, enkel documenten die in zijn eigen view (`klant_documenten` / `aan_documenten`) staan, max. 25 MB per bestand en 150 per uur. Vereist het nieuwe `drive/Code.gs`.

## Beveiliging — ronde 2 (script 031, v1.30)
- **Views alleen-lezen.** Supabase geeft elke nieuwe view ook schrijfrechten; script 031 zet alle views op enkel SELECT voor ingelogde gebruikers en ontneemt `anon` alle rechten. **Na elk script dat een view (her)maakt: `select public.rechten_herstellen();` uitvoeren** (staat onderaan elk nieuw script).
- **Registraties.** Nieuwe accounts zijn altijd een inactieve medewerker zonder toegang; de metadata die iemand zelf meestuurt (rol, contact) wordt genegeerd. Klant- en aannemerslogins krijgen hun rol en contact enkel via het Drive-script (`portaal_koppel`, alleen met de geheime sleutel). Zet in Supabase → Authentication → Sign In / Providers **"Allow new users to sign up" uit** (uitnodigen blijft werken); het loginscherm maakt ook geen accounts meer aan.
- **Foto's en opslag.** Foto's bij werfpunten moeten in de map van dat project/werfpunt staan en een https-link naar de werf-opslag hebben; aannemers kunnen enkel .jpg opladen bij hun eigen werfpunten; werfverslag-pdf's krijgen een niet-raadbare naam.
- **Rechten.** Offerteprijzen van aannemers (worden kostprijzen) enkel voor beheer; medewerkers registreren en wijzigen enkel hun eigen uren; fasen en portaalinstellingen enkel voor actieve gebruikers; profielkleur/-foto gecontroleerd.
- **Drive-script.** Alles wat in mails komt wordt ge-escaped; limieten per adres/gebruiker tegen mailbommen (Gmail heeft een dagquotum); 'wachtwoord vergeten' duurt altijd even lang en is begrensd; een map (of PROJECTEN zelf) kan niet publiek gedeeld worden; Yuki-mails worden enkel verwerkt als ze echt via yukiworks komen en enkel gekoppeld bij een overeenkomend bedrag; geen technische foutmeldingen naar buiten; inactieve logins worden geweigerd.
- **Assistent.** Max. 5 vragen per minuut en 60 per dag per klantlogin; de teamlijst toont enkel BROS-teamleden.
- **App.** Links/afbeeldingen uit de database enkel https (nooit `javascript:`); pdf-plannen zonder eval (pdf.js-lek); CSV-export beschermd tegen formules; uitloggen wist lokale gegevens (zoekgeschiedenis, concepten; in de werfmodus ook de wachtrij en foto-cache); niet in een vreemd frame te laden.
- **Nog open (bewust):** een Content-Security-Policy en integriteitscontrole (SRI) op de CDN-scripts; medewerkers kunnen het Drive-secret lezen (nodig voor de Drive-acties, en het werkt enkel samen met een geldige teamlogin); de werf-opslag is publiek leesbaar voor wie de (lange, willekeurige) link kent.

## Sleutels (v1.25.1)
- Het Planbord, de portalen en de werfmodus gebruiken de **publishable key** (`sb_publishable_…`) in `config.js`; die is publiek.
- Het Drive-script heeft **geen geheimen in de code**. Ze staan in de **Scripteigenschappen** van het Apps Script-project (tandwiel *Projectinstellingen* → *Scripteigenschappen*): `SERVICE_KEY` (de secret key van Supabase, `sb_secret_…`, zelf in te vullen), `DRIVE_SECRET` en `BOT_PASSWORD` (allebei gezet door `sleutelsInstellen()`). Een nieuwe versie van het script plakken wist ze dus niet; `Code.ingevuld.gs` bevat enkel map-ID's, URL's en adressen.
- `sleutelsInstellen()` (in de editor uitvoeren): test de secret key, maakt een nieuw Drive-secret en zet het ook in het Planbord (Instellingen → Drive), geeft de bot-login een nieuw wachtwoord en test die. Niets geheims komt in het Logboek. Daarna een nieuwe versie deployen.
- De Edge Function `assistent` leest de sleutels uit `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_SECRET_KEYS` (automatisch aanwezig). De legacy anon/service_role-JWT's blijven uitgeschakeld.
- **Bij een lek**: nieuwe secret key maken in Supabase en de oude verwijderen → `SERVICE_KEY` in de Scripteigenschappen vervangen → `sleutelsInstellen()` → deployen. `.gitignore` sluit `*.ingevuld.*` en `*.bak` uit.

## Beveiliging en robuustheid (script 022, v1.22)

- **Klantweergave** (v1.22.1): op het tabblad Meetstaat verbergt de knop "Klantweergave" (of sneltoets K) kostprijs, marge en de btw-kolom — handig als je de meetstaat samen met de klant overloopt; de keuze wordt per browser onthouden. Enkel zichtbaar voor beheer (medewerkers zien die kolommen sowieso niet).

Na een volledige codereview (Planbord, portaal, werfmodus, database, Drive-script):

- **Database (script 022)**: niemand kan zijn eigen rol/actief/e-mail wijzigen (enkel beheer); nieuwe accounts die niet als klant uitgenodigd zijn, starten **inactief** — beheer zet ze aan onder Team (zet ook "Allow new users to sign up" uit in Supabase → Authentication); kostprijzen enkel door beheer (elke meetstaatregel krijgt automatisch een prijsregel); de bestandenlijst van de buckets `werf`/`portaal` is enkel voor het team; `is_beheer()` en het klantportaal houden rekening met "actief"; nummering per project met vergrendeling en unieke index (geen dubbele V-nummers, ook niet uit de offline-wachtrij); één taak per vaststelling; projecten verwijderen enkel door beheer; extra indexen; `goedkeuring_beslis` met rijvergrendeling; RPC `vaststelling_fotos_toevoegen` (foto's toevoegen zonder elkaars foto's te overschrijven).
- **Drive-script**: voor Drive-acties is naast het secret ook een geldig teamlogin nodig, en enkel mappen/bestanden onder PROJECTEN (`onderProjecten`); inactieve profielen worden geweigerd; de beslis-mail uit het portaal (klant keurt goed) werkt nu (die werd voordien door de secret-check tegengehouden).
- **Planbord**: geen herbouw van het scherm terwijl je in een veld typt (realtime-update van een collega wist je invoer niet meer); datum "vandaag" wordt per render herberekend; index voor uren/taken per project (snellere lijsten); bulkacties (import) zonder render per rij; nette foutmeldingen bij bewaren; wissel van dag/versie behoudt je plaats (project/tabblad) bij een automatische herlaad; kleuren en statussen uit de database worden ge-escaped.
- **Werfmodus**: formulier blijft staan bij een sync of terugkeer uit de camera; sync-vergrendeling vóór het wachten (geen dubbele uploads); één mislukt item blokkeert de rest niet meer (⚠ in de badge, tik voor details/opnieuw); foto's worden op de server toegevoegd i.p.v. overschreven; wachtrij-fouten worden gemeld; objectURL's worden opgeruimd; service worker: kritieke bestanden moeten lukken bij installatie, foto's/plannen worden effectief gecachet (cors), netwerk-timeout 4 s, fotocache begrensd.
- **Portaal**: links uit de database worden gevalideerd (`safeUrl`), lokale datum i.p.v. UTC bij "geldig tot".
- Nog open (bewust niet gedaan): lazy laden per project (nu wordt alles bij start geladen — prima tot enkele duizenden rijen), app.js opsplitsen per module, secret/service key in Script Properties, signed URLs voor werfverslagen.

## Werfopvolging (script 016) — stap 1

Vervangt ArchiSnapper stap voor stap. Stap 1 = vaststellingen met foto's registreren en opvolgen.

- Projectfiche → tabblad **Werf**: kerncijfers (open, te laat, opgelost/te controleren, gecontroleerd), de vaststellingen als kaarten met foto, nummer (V-001, V-002, … per project), ruimte, lot, verantwoordelijke (aannemer of teamlid), deadline en status; filters op status en verantwoordelijke, zoeken, en **Per aannemer** groeperen (met e-mailadres, handig om te mailen). Daaronder de **werfbezoeken** (datum, aanwezigen, weer, algemene opmerkingen) waaraan de vaststellingen hangen.
- Vaststelling: korte **titel** voor het overzicht (script 019; de omschrijving blijft de uitleg; de gekoppelde taak heet "V-012 · titel"), foto's (worden in de browser verkleind tot 1600 px en in de storage-bucket `werf` gezet), omschrijving, ruimte (met suggesties), lot, verantwoordelijke, deadline, prioriteit, status open → opgelost (datum en wie) → gecontroleerd, of vervallen; opmerking/reactie; schakelaar "zichtbaar voor de klant" (gebruikt in stap 2 voor het werfverslag). Klik op een foto voor groot.
- **Werfmodus** (`werf/`, knop 📱 Werfmodus op het tabblad Werf, of rechtstreeks `…/BROS-planbord/werf/`): mobiele app voor op de werf. Aanmelden met je Planbord-account (niet voor klanten), project kiezen, lijst open/opgelost/alles, 📷 Vaststelling (foto nemen of uit de galerij, omschrijving, ruimte, aannemer, prioriteit, deadline), tik op een punt voor detail → **Opgelost met bewijsfoto**, Gecontroleerd, Heropenen, foto toevoegen, bewerken, vervallen. **Bezoek starten** maakt een werfbezoek waaraan de nieuwe vaststellingen gekoppeld worden tot je het afsluit.
- **Zonder bereik**: alles wat je bewaart, komt in een wachtrij op het toestel (IndexedDB, foto's inbegrepen) en wordt verzonden zodra er weer verbinding is (bolletje rechtsboven: groen = gesynchroniseerd, oranje = wachtend, grijs = offline; tik erop om te verzenden). De lijst van het laatst geopende project blijft offline zichtbaar. Voorwaarde: de werfmodus één keer met bereik openen (de app-bestanden worden dan lokaal bewaard door een service worker). Aanmelden lukt niet offline; blijf dus aangemeld.
- Op de smartphone: Safari → Delen → **Zet op beginscherm** (Android: Chrome → Toevoegen aan startscherm). De app opent dan schermvullend als "BROS Werf".
- **Vaststelling → taak** (script 018): een vaststelling met een verantwoordelijke (aannemer, bouwheer of teamlid) wordt automatisch een taak op het project ("V-012 · omschrijving", deadline = op te lossen tegen, `taken.vaststelling_id`). Zo staat ze in de takenlijst van die persoon: teamlid → tabblad Taken, bouwheer → "Jouw actiepunten" in het portaal, aannemer → later het aannemersportaal. Status loopt in beide richtingen mee: opgelost/gecontroleerd ↔ klaar, en een taak die de klant of het team afvinkt zet de vaststelling op opgelost. Verantwoordelijke weghalen verwijdert de (nog open) taak. In takenlijsten staat "📍 V-012" bij zo'n taak; klik erop om de vaststelling te openen. De bouwheer is ook te kiezen als verantwoordelijke.
- **Plannen en pin** (script 020, stap 2a): paneel **Plannen** op het tabblad Werf → "+ Plan" met een pdf (elke pagina wordt een plan, max. 10; tip: één plan per verdieping) of afbeelding; de pagina's worden in de browser omgezet naar jpeg (pdf.js) en in de bucket `werf` gezet (`werfplannen`). In een vaststelling kies je het plan en klik je op de plek (`plan_id`, `plan_x`/`plan_y` als verhouding 0–1); andere punten staan er gedempt bij. Klik op een plan in het paneel voor het overzicht: alle pins (kleur = status, filter van het tabblad), klik op een pin of rij om de vaststelling te openen; naam wijzigen, origineel openen, verwijderen. In de werfmodus: veld "Locatie op plan" (tik om de pin te zetten) en het plan met pin in het detail; plannen worden na het laden gecachet zodat ze offline beschikbaar zijn.
- **Werfverslag als pdf** (script 021, stap 2b): paneel **Werfverslagen** op het tabblad Werf → "Werfverslag maken" (ook vanuit een werfbezoek). Kies het bezoek, welke punten (alle open en opgeloste punten van het project / alleen open / alleen dit bezoek; optioneel enkel punten "zichtbaar voor de klant"), groepering (per lot of per verantwoordelijke), een bericht, en de ontvangers (contacten van het project met e-mail; aannemers met punten staan al aangevinkt, plus losse adressen). De pdf wordt in de browser gemaakt (jsPDF): kop met logo, datum/aanwezigen/weer, stand van de werken, per punt nummer in statuskleur, titel, verantwoordelijke, ruimte, deadline, omschrijving, tot 3 foto's, en achteraan elk gebruikt plan met de genummerde pins. De pdf staat in de bucket `werf` (`werfverslagen`), gaat als bijlage naar de ontvangers via het Drive-script (actie `werfverslagmail`, afzender archief@bros.be) en komt optioneel in de Drive-map **Werfcontrole** van het project. "Delen met de klant" toont de pdf in het portaal onder Verslagen › Werfverslagen (view `klant_werfverslagen`); in de lijst kan je delen/verbergen en verwijderen.
- Groeperen: op het tabblad Werf per verantwoordelijke, per lot of per ruimte; in een werfbezoek staan de vaststellingen per lot; in de werfmodus de chip "Per lot" (het lot is daar ook in te vullen).
- Vereist `sql/016_werf.sql` (tabellen `werfbezoeken`, `vaststellingen`, bucket `werf`, realtime), `sql/018_werf_taken.sql`, `sql/019_vaststelling_titel.sql`, `sql/020_werf_plannen.sql` en `sql/021_werfverslagen.sql`; het mailen vereist het nieuwe `drive/Code.gs` (opnieuw deployen). Alleen het team (beheer + medewerker) kan lezen en schrijven; de klant ziet in stap 1 enkel de vaststellingen die hem als taak toegewezen zijn.
- Stap 3 = het aannemersportaal (script 025, zie hieronder). Volgende: (4) checklists en oplevering.

## Yuki-koppeling (in drive/Code.gs)

- Yuki mailt elke verkoopfactuur ("Factuur van BROS: Factuur voor <klant>") naar de klant en naar accounting@bros.be. Een Gmail-filter in accounting@ stuurt die mails door naar brosburo@gmail.com; daar draait elk uur `yukiSync()` (Apps Script): factuurnummer, datum, klant en totaal uit de mail, maatstaf/btw uit de pdf, en de factuur wordt aan de juiste vordering in het Planbord gekoppeld (factuurnummer, datum, bedrag, status verzonden = bevroren).
- Herkenning: projectnummer in de pdf/klantnaam, anders klantnaam ≈ klant/bedrijf van het project; dan de openstaande vordering met hetzelfde bedrag incl. btw (± 1 €). Twijfel of een afwijkend bedrag wordt gemeld, niet geraden. Verwerkte mails krijgen het label "Planbord/verwerkt"; na elke run met resultaat gaat een samenvatting naar info@bros.be.
- Instellen: `YUKI` bovenaan het script invullen (Supabase-URL, key, bot-gebruiker), `autoriseer()` uitvoeren (Gmail-recht), daarna éénmaal `yukiInstall()` (label + uurlijkse trigger). Het script logt in als een aparte Planbord-gebruiker met de rechten van een teamlid.
- **Vanaf 1.50.1 kunnen de Yuki-mails uit archief@bros.be gelezen worden** in plaats van uit brosburo (zie hieronder). Zodra het archief-script de eerste echte Yuki-mail doorstuurt, slaat `yukiSync` in brosburo het lezen van de mailbox over (de uurlijkse trigger blijft voor de hartslag).

### Yuki-mails uit archief@bros.be (v1.50.1)

Het Drive-script draait als brosburo en kan enkel de eigen mailbox lezen. Daarom draait in het account archief@bros.be een klein, apart script (`drive/YukiArchief.gs`) dat daar elk uur de Yuki-factuurmails opzoekt en ze — met de factuur-pdf — naar het Drive-script stuurt. De verwerking (koppelen bij exact bedrag, pdf in het klantenportaal, mededeling en vervaldag, meldingen) blijft dezelfde.

1. **Apart secret maken** (in het Drive-script van brosburo): plak het nieuwe `Code.ingevuld.gs` (in je map `drive/`, staat niet op GitHub), zet een nieuwe versie online (Implementeren → Implementaties beheren → potlood → Nieuwe versie), kies dan bovenaan de functie **archiefSecretMaken** → Uitvoeren. Het logboek toont `ARCHIEF_SECRET = …` — die waarde heb je in stap 3 nodig. Het is bewust níet het Drive-secret uit de Planbord-instellingen (dat kent het hele team); met dit secret kan enkel het archief-script Yuki-mails aanleveren.
2. **Script aanmaken in archief@bros.be:** script.google.com, ingelogd als archief@bros.be → Nieuw project → naam "BROS Yuki-mails" → de inhoud van `drive/YukiArchief.gs` plakken → opslaan.
3. **Scripteigenschappen** (tandwiel → Scripteigenschappen), zelf invullen:
   - `PLANBORD_SCRIPT` = de web-app-URL van het Drive-script (`driveScriptUrl` in `config.js`, `https://script.google.com/macros/s/…/exec`);
   - `ARCHIEF_SECRET` = de waarde uit stap 1.
4. Functie **archiefTest** → Uitvoeren → toestemming geven (Gmail lezen en labelen, externe verbinding). Dit verandert niets: het logboek toont de laatste Yuki-mails in archief@ met per mail of Gmail de handtekening van Yuki **bevestigd** heeft, en of de verbinding met het Planbord in orde is. Staat er "NIET bevestigd", meld het dan eerst (die mails worden nooit automatisch verwerkt).
5. Functie **archiefInstall** → Uitvoeren. Vanaf dan draait het elk uur.

Wat het doet: zoekt `subject:"Factuur van BROS"` van de laatste 60 dagen zonder label, enkel als afzender/antwoordadres/Sender/Return-Path bij yukiworks horen. Gmail in archief@ controleert de handtekening (DKIM/SPF/DMARC); is die niet bevestigd, dan wordt de mail nooit automatisch verwerkt maar gemeld. Per thread het label **Planbord/verwerkt** of **Planbord/te bekijken** (label weghalen = opnieuw proberen); mails met dat onderwerp die niet van Yuki komen (bv. een antwoord van een klant) krijgen **Planbord/overgeslagen**. Is het Planbord niet bereikbaar, dan probeert het elk uur opnieuw (blijft het 2 dagen stil, dan staat dat in de overzichtsmail); meldt het Planbord een fout bij een factuur (info@ krijgt die melding), dan krijgt de mail na 3 keer *te bekijken*. Twee mails per doorstuurbericht, pdf's tot 5 MB. Daarnaast vraagt het elk uur aan het Planbord welke verzonden facturen (laatste 120 dagen) nog geen pdf hebben en zoekt het die op (per factuur hooguit om de 6 uur; enkel bij exact hetzelfde factuurnummer). Pdf en betaalgegevens worden dan enkel aangevuld als het bedrag overeenkomt en de pdf het factuurnummer en geen andere (geldige) Belgische rekening dan die van BROS (Instellingen › Klantenportaal) vermeldt; anders een melding. Die pdf-controle geldt vanaf nu ook bij het gewone koppelen: klopt ze niet, dan wordt de factuur wel gekoppeld maar komt de pdf niet in het klantenportaal (vermeld in de melding). Een gevonden maar niet aangevulde factuur wordt pas na 7 dagen opnieuw gezocht. Het script verstuurt niets en wijzigt in archief@ niets behalve die drie labels. Alle meldingen van één run komen in één mail aan info@bros.be.

Omschakelen: zolang er nog geen echte Yuki-mail via archief@ doorgestuurd is, blijft brosburo ook zelf lezen (dubbel is onschadelijk: de tweede keer "al gekoppeld"). Bij de eerste echte Yuki-mail zet het Drive-script `YUKI_MAILBOX = archief` en leest brosburo de Yuki-mails niet meer. Facturen van vóór de omschakeling die toen al gemeld werden, worden niet opnieuw gemeld.

Bewaking: komt er 2 dagen niets van het archief-script, dan staat dat in de dagelijkse overzichtsmail (*Facturen opvolgen*); een verzonden factuur zonder pdf na 2 dagen ook. Fouten in een run staan in archief@ onder Uitvoeringen (Google mailt archief@ bij herhaalde fouten). Terug naar brosburo: eerst in archief@ de trigger `archiefYuki` verwijderen (anders zet het archief-script de omschakeling binnen het uur terug), daarna in het Drive-script de scripteigenschap `YUKI_MAILBOX` verwijderen.

## Contacten (script 009)

- Tabblad **Contacten**: klanten, aannemers, leveranciers, architecten, studiebureaus. Per contact: naam/bedrijf, contactpersoon, e-mail, gsm, adres (postcode ⇄ gemeente), btw-nummer, vakgebied en typische loten, interne notities, actief/inactief. Klik op een contact voor de gekoppelde projecten.
- Koppeling aan projecten met een **rol** (bouwheer, contactpersoon, aannemer, leverancier, architect, studiebureau) en voor aannemers/leveranciers de loten van dat project. Bouwheer en contactpersoon zijn zichtbaar voor de klant; de rest is intern (`intern = true`).
- Nieuw project: kies de bouwheer uit de contacten (gegevens worden overgenomen) of laat het veld leeg — dan wordt uit de klantgegevens automatisch een contact aangemaakt en gekoppeld. Bestaande projecten kregen bij script 009 hun bouwheer als contact.
- Voorbereiding portaal: `contacten.user_id` koppelt later een login aan een contact; een aannemer ziet dan enkel de projecten (en loten) waaraan hij gekoppeld is.

## Uren met tijd en klantweergave (script 010)

- Uren kunnen ook op **afgewerkte taken** geregistreerd worden: ze staan onderaan in de takenkeuze (met ✓), of klik op **+ Uren** naast de taak op de projectfiche › Uren.
- Per registratie optioneel een **begin- en einduur**; de uren worden dan berekend (op kwartieren). Zichtbaar in de weekstaat, de projectfiche en de CSV-export (kolommen Van/Tot).
- Per taak een schakelaar **Klant** (in de taak zelf of in de kolom Klant op de projectfiche › Uren): staat ze aan, dan zijn de gepresteerde uren van die taak — met datum en tijdstip — zichtbaar voor de klant. Standaard uit. Het paneel **Wat de klant ziet** toont precies die lijst; **Afdrukken / pdf** maakt er een nette klantversie van. Dit is ook wat het klantportaal later toont.
- Script 010 zet bovendien **alle tabellen in de realtime-publicatie** (tarieven ontbrak; daardoor werkten de live-updates tussen gebruikers niet) en de app gebruikt nu één kanaal per tabel.

## Meetstaat importeren uit Excel (v1.10)

- Projectfiche › Meetstaat › **Importeren uit Excel**: kies een bestaande meetstaat (elk BROS-sjabloon van 2024 tot 2026 DEF). Het Planbord leest het blad MEETSTAAT (lotkoppen `N. NAAM`, per post: code, locatie, omschrijving, artikelnr., hoeveelheid, eenheid, eenheidsprijs, btw, bijgevraagd/weggelaten, bestel- en leverstatus, leverancier) en het blad OVERZICHT (controle per lot, onvoorziene kost 10 %).
- Voorbeeld per lot met aantal posten en bedrag, daarna kies je de status (akkoord/offerte) en, als het project al posten heeft, vervangen of aanvullen. Groepskoppen en tekstregels zonder cijfers blijven bewaard; onaangeroerde regels van het lege sjabloon worden overgeslagen (daarvoor wordt het sjabloon uit Drive gelezen).
- De eenheidsprijs in de Excel is de **klantprijs**: die komt binnen als prijs met marge 0 %, zodat de totalen exact gelijk blijven aan het document dat de klant kreeg. Vul daarna per post de echte kost en marge in.
- Daarna werkt alles zoals bij een nieuwe meetstaat: bewerken in het Planbord, **Exporteren naar Drive** maakt de versie in het nieuwe sjabloon in `Documenten/Meetstaat/DEF` (de oude verhuist met datum naar `Documenten/Meetstaat`). Voorwaarde: de Drive-map van het project is gekoppeld (Dossier).
- De code zit in `meetstaat-import.js` (werkt ook in Node voor tests). Op 16/09/2026 zijn de meetstaten van 20 lopende projecten op deze manier ingelezen (opmerking op elke post: "Import uit Excel 16/09/2026").
