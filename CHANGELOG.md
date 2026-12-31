# BROS Planbord — versiegeschiedenis

De nieuwste versie staat bovenaan. (Vanaf 1.48 houdt `version.json` enkel de laatste versie bij; het Planbord vraagt dat bestand elke 5 minuten op.)

## 2.2.0 — 2026-12-31 (databasescript 090, nieuwe Code.gs, Edge Function opnieuw uitrollen, pushen) — beveiliging

- **Tweestapsverificatie (MFA)** voor het team (`mfa.js`): instellen onder je naam (QR-code voor een authenticator-app, bv. Wachtwoorden van Apple); daarna vraagt het Planbord na het wachtwoord altijd de code. **Verplicht** te maken in Instellingen — vanaf dan geven `is_intern()`/`is_beheer()` enkel nog toegang met een login die de code ingaf (aal2), en weigert het Drive-script teamacties zonder code. Aanzetten kan enkel met code (niemand sluit zich buiten). Klanten, aannemers en arbeiders: ongewijzigd.
- **Content-Security-Policy** in elke pagina: enkel eigen scripts, geen inline JavaScript (de laatste `onclick=` vervangen door `data-herlaad`/`data-stop`), geen frame van een andere site (`beveiliging.js`). **Geen scripts meer van CDN's**: jsPDF, pdf.js, pdf-lib, JSZip, SheetJS en qrcode-generator staan nu in `vendor/` (uit npm, zelfde versies).
- **Beveiligingslogboek** (`beveiliging_log`, Instellingen): nieuwe teamaccounts, gewijzigde rol/actief/e-mail, tweestapsverificatie en Drive-koppeling, met wie. `pb_wijzigingen.door` onthoudt wie verwijderde.
- **Inbraakalarm** (Drive-script, elk uur, `beveiligingAlarm`): mail bij iets nieuws in het logboek, bij meer dan 150 verwijderde rijen per persoon in 2 uur, veel wachtwoordherstel, aanmelden van 3+ plaatsen, een verwijderde tweede stap of een account dat zichzelf aanmaakte.
- **Databank**: geen enkele functie nog uitvoerbaar zonder login; drie functies gaven iets prijs over een ander project (aantal restpunten, vennootschap per lot, grootte van de databank) — nu enkel voor wie bij dat project hoort. Gevonden door de aanvalsbank.
- **AI-assistent** (Edge Function): het dossier is afgebakend en uitdrukkelijk 'gegevens, geen opdrachten'; geen verborgen stuurtekens in de vraag; antwoord begrensd.
- **Opslag**: bestandsnamen van foto's met cryptografische willekeur (`rndId`).
- **Tests**: `t220_aanval.py` (aanvalsbank), `t221_xss.py` (XSS-gif), `t222_mfa.py`, `t222_gs.js`. De testpoort kent tweestapsverificatie (code 123456) en `Prefer: tx=rollback`.
- Nieuw: `BEVEILIGING.md` (lagen, aanvallen, wat te doen bij inbraak of een verloren telefoon).

## 2.1.0 — 2026-12-31 (databasescript 089, nieuwe Code.gs, pushen) — urenstaat per taak van een arbeider (regie)

- **Taak aan posten koppelen**: in het taakformulier "Posten in de meetstaat" (met zoeken) — tabel `taak_posten`.
- **Urenstaat**: zodra een taak van een arbeider klaar is en al zijn uren goedgekeurd zijn, staat ze klaar voor beheer in **Vandaag › Te behandelen**, in de **Stand van zaken** van het project en bovenaan **Financieel › Facturatie** (paneel "Urenstaten van de arbeiders").
  - Per dag de werkuren en de rijtijd (rijtijd zonder taak wordt over de taken van die dag op dat project verdeeld naar rato van de uren), de kastickets van die werf in die periode (aan kostprijs, btw eraf, aan te vinken).
  - × de uurprijs: **70 € excl. btw** (instellingen `regie`), naast de klantprijs van de gekoppelde posten, met het verschil.
- **Vorderen als meerwerk in regie**: maakt meerwerkposten (werkuren, rijtijd, materiaal) in het lot dat je kiest — dus ook bij de juiste vennootschap (BROS of BIGr) — en opent het gewone voorstel voor de klant met enkel die posten aangevinkt; zonder aannemer te kiezen. Na akkoord komt het op de volgende vordering, zoals elk meerwerk.
- Of **Afgehandeld zonder vorderen** (bv. vergeleken met de meetstaat), met een notitie. Elke beslissing bewaart een bevroren kopie (`urenstaten`, enkel beheer); opnieuw openen kan. **Afdrukken / pdf** kan altijd.
- Script 089 zet ook de leesregel voor de nachtelijke back-up op de nieuwe tabellen van 086–089 (`backup_rechten()`).
- Test: `tests/t210.py`.

## 2.0.0 — 2026-12-30 (databasescript 088, nieuwe Code.gs, pushen) — overzichtelijker: vijf vaste plekken

- **Vijf vaste plekken** in de hoofdbalk en op de gsm: **Vandaag · Projecten · Planning · Financieel · Mensen**, elk met een rij tabbladen. Het menu Meer verdwijnt. Alle bestaande schermen blijven, enkel op een vaste plek:
  - Vandaag: Te behandelen, Mijn werk, Uren, Notities;
  - Projecten: Projecten, Vragen en klachten, Naservice;
  - Planning: Fasen (Gantt), Week (Uitvoering), Lijst (Taken);
  - Financieel: Facturen (beheer), Cijfers;
  - Mensen: Contacten, Team, Arbeiders (beheer).
- **Te behandelen** (was Wacht op jou): ook naservice- en opleverpunten, reacties op het ontwerp, een aannemer die een datum niet kan; beheer ook arbeiders te keuren en problemen in de uitvoeringsplanning. Nieuw: **wacht op klant of aannemer (te laat)**, zodat je weet wie je moet aanspreken.
- **Wie is aan zet** overal met dezelfde woorden: BROS aan zet · wacht op klant · wacht op aannemer. Kolom **Aan zet** in de projectenlijst (rood = te laat).
- **Stand van zaken**: een project opent op een cockpit met fase, volgende stap, wat openstaat per partij, de komende 2 weken en (beheer) gefactureerd en nog niet betaald. De groepen van tabbladen volgen de stand van het project (ontwerp → uitvoering → nazorg).
- **Functiekaart** onder je naam (en "Wat staat waar?" naast de tabbladen): elke functie, voor wie, de portalen en de automatische mails.
- **Gebruiksmeting** (tabel `gebruik`, script 088): welk scherm het team opent; Instellingen › Gebruik toont na 2–3 weken wat niemand gebruikt.
- **Dagmail** voor het team: elke werkdag rond 7 u één mail per teamlid met wat op hem of haar wacht (enkel als er iets is). Aan/uit in Instellingen.
- Tests: `tests/t200.py` en `tests/t200_gs.js`; de navigatietests (t71, t73) volgen de nieuwe plekken.

## 1.99.0 — 2026-12-30 (databasescript 087, nieuwe Code.gs, pushen) — uitvoeringsplanning, stap 3 tot 5

- **Weekbord** (Meer › Uitvoering › Per persoon, op een computer):
  - bovenaan **Nog in te plannen**: taken van arbeiders zonder inzet per dag, en taken met geplande uren zonder iemand (komende 6 weken);
  - sleep een taak op een dag van een arbeider: ze gaat naar hem, met de resterende uren (max. 8 u);
  - sleep een ingeplande dag naar een andere dag, of naar een andere arbeider (na bevestiging gaat de hele taak mee);
  - valt de dag buiten de periode van de taak, dan schuift de start of het einde mee.
- **Projecten** (nieuwe knop in Uitvoering): per project en per taak gepland ↔ ingepland ↔ gewerkt, met het verschil. Rijtijd en uren zonder taak tellen mee bij het project. Oranje boven 90 %, rood meer dan 10 % erover.
- **Gepland ↔ gedaan**:
  - de dagstaten in Arbeiders hebben een kolom **Gepland** (uren en werf) en tonen de afwijking bij het gewerkte;
  - de controlelijst meldt dagen van de voorbije week die gepland waren maar waarvoor niets ingegeven werd.
- **Agenda "BROS - uitvoeringen"**: elke ingeplande dag is een eigen item met de uren. Een taak zonder inzet per dag blijft één item over de periode. Verzette, verwijderde of verplaatste dagen volgen vanzelf (`inzet.agenda_event_id` / `agenda_hash`, script 087).
- Tests: `tests/t99.py` (databank en scherm) en `tests/t99_gs.js` (Drive-script).

## 1.98.0 — 2026-12-30 (databasescript 086, nieuwe Code.gs, pushen) — uitvoeringsplanning, stap 1 en 2

**Nieuw scherm Meer › Uitvoering**, om de werkplanning na te kijken: algemeen en per persoon.
- **Per werf**: per project en per dag wie er is. Arbeiders staan er met hun uren, of als "periode" zolang ze nog niet per dag ingepland zijn. Aannemers staan er met hun bevestiging: ✓ bevestigd, ? nog niet, ✕ kan niet.
- **Per persoon**: per arbeider en per aannemer, en per dag op welke werf. Rood is een dag met meer dan 8 u, of inzet tijdens een afwezigheid.
- **Controlelijst** voor vandaag en de komende 3 weken:
  - arbeidertaken die nog per dag ingepland moeten worden;
  - datums die de aannemer nog niet bevestigde, of waarvoor hij liet weten dat ze niet passen;
  - taken met geplande uren zonder iemand;
  - overbezette dagen;
  - inzet tijdens een afwezigheid.
- **Inzet per dag** (tabel `inzet`): klik op een arbeider bij een taak, vul de uren per dag in, of laat de geplande uren gelijk verdelen over de vrije werkdagen. De dagen komen ook in de agenda "BROS - uitvoeringen".
- **Afwezigheden** (tabel `afwezigheden`):
  - per persoon: verlof, ziek, opleiding;
  - voor iedereen: feestdagen, bouwverlof, weerverlet.
  De Belgische feestdagen 2026–2028 staan er al in.
- **Aannemers bevestigen hun datum** in hun portaal: "Datum OK" of "Kan niet", met een reden. Verschuift de taak, dan vraagt het portaal opnieuw te bevestigen.
- **Drive-script**:
  - Een aannemer met onbevestigde datums in de komende 3 weken krijgt één gebundelde mail, één keer per datum.
  - Een arbeider krijgt een mail als zijn planning van vandaag tot overmorgen wijzigt. Na 21 u gaat die mail pas de volgende ochtend weg.
- **Op de gsm**: een lijst per dag in plaats van een rooster.
- **Tests:** `tests/t98.py` (37 controles).

## 1.97.0 — 2026-12-30 (databasescript 085, nieuwe Code.gs, pushen)

**Vragen en klachten meteen doorgeven aan een aannemer** (Voorstellen › Aan aannemer…).
- Een vraag of klacht van een klant (via de assistent) of van een aannemer kan je nu ook aan een aannemer koppelen. Tot nu kon dat enkel als taak voor iemand van het team.
- **Werfpunt** voor de aannemer met omschrijving en deadline:
  - Een klacht of een dringende vraag krijgt prioriteit hoog.
  - De aannemer krijgt een mail, ziet het in zijn portaal en meldt het opgelost met een foto. BROS keurt het af, zoals bij alle werfpunten.
- **Na de voorlopige oplevering** wordt het een naservicepunt, meteen toegewezen aan de aannemer. Hij krijgt de gewone naservicemail.
- Staat de aannemer nog niet op het project, dan wordt hij er automatisch aan gekoppeld.
- **De klant** ziet het punt en de stand ervan in zijn portaal, zonder de naam van de aannemer. Gewone naservicepunten tonen de uitvoerder zoals vroeger.
- Optioneel stuur je meteen een antwoord aan wie de vraag stelde, in het portaal en per mail.
- In de lijst Voorstellen staat bij de vraag "doorgegeven aan … als werfpunt".
- **Tests:** `tests/t97.py` (25 controles).

## 1.96.0 — 2026-12-23 (databasescript 084, nieuwe Code.gs, pushen) — pakket B, stap 1

**Facturatie per vennootschap: BROS en BIGr.**
- **Per lot kiezen wie factureert** (Facturatie › Wie factureert welk lot): geen keuze = BROS.
  - Een lot dat al in een factuur staat, ligt vast.
  - De databank bewaakt dat een vordering enkel loten van haar eigen vennootschap bevat.
- **Vorderingen per vennootschap**:
  - Factureert een project via twee vennootschappen, dan krijgt elke vennootschap haar eigen knoppen: voorschot, vordering, meerwerk en slotfactuur.
  - Een nieuwe vordering bevat enkel de loten van die vennootschap.
  - In de vorderingsstaat draagt elke vordering een label (BROS of BIGr). De cellen van loten van de andere vennootschap zijn niet invulbaar.
- **Yuki per vennootschap**:
  - "Naar Yuki" stuurt een BIGr-factuur naar de Yuki van BIGr, via de scripteigenschappen `YUKI_BIGR_API_KEY` en `YUKI_BIGR_FACTUUR_ADMIN_ID`. Zonder die eigenschappen draait het als proef en gaat er niets naar Yuki.
  - De betaalopvolging vraagt bij een BIGr-factuur het openstaande bedrag aan de Yuki van BIGr. Test de koppeling in de editor met `yukiApiTestBigr()`.
  - Factuurnummers zijn uniek per vennootschap en koppelen kan enkel binnen dezelfde vennootschap.
  - De Yuki-mails ("Factuur van BROS") blijven enkel voor BROS. Het nummer van een BIGr-factuur vul je in bij de vordering.
- **Betaalgegevens van BIGr** (Meer › Arbeiders › Vennootschappen: begunstigde, IBAN, BIC, btw-nummer, adres):
  - Ze verschijnen bij BIGr-facturen in het klantenportaal (ook in de betaal-QR) en in de betaalherinneringen.
  - Zonder IBAN van BIGr toont het portaal nooit de rekening van BROS, maar verwijst het naar de factuur.
- **Tests:** `tests/t96.py` (37 controles).

## 1.95.0 — 2026-12-23 (databasescript 083, nieuwe Code.gs, pushen)

**Werkportaal: de werkdag van de arbeider.**
- **Mijn dag** is het eerste tabblad van het werkportaal. Per dag geeft de arbeider in:
  - uren per taak of project;
  - **rijtijd** per project, die na goedkeuring in Uren komt als "Rijtijd …";
  - **kilometers** met het traject;
  - **uitgaven** met een foto en de betaalwijze.
  Daarna klikt hij op **Dag afsluiten**. Dagen van de voorbije week die nog open staan, krijgen een melding en een teller.
- **Betaalwijzen**: op rekening, overschrijving, bankkaart, kredietkaart, tankkaart, contant uit de kas (telkens van de vennootschap) en privé. Enkel privé komt bij Terug te betalen. "Op rekening" vermeldt in de mail aan de boekhouding dat de factuur nog volgt.
- **Vennootschappen BROS en BIGr**: per arbeider kies je de vennootschap (Meer › Arbeiders). Zijn goedgekeurde uitgaven gaan naar de Yuki-inbox van die vennootschap. Vul de inbox van BIGr in bij Vennootschappen en agenda. Tot dan wachten BIGr-tickets, en ze vertrekken meteen zodra je de inbox bewaart.
- **Google-agenda "BROS - uitvoeringen"**:
  - De taken van de arbeiders komen er vanzelf in, met het werfadres: elk uur, en meteen na een wijziging in het Planbord.
  - De arbeider krijgt leesrecht. Het Google-adres stel je per arbeider in; leeg = zijn login.
  - Op werkdagen staat er om 17:30 een herinnering "Uren en uitgaven ingeven".
- **Mail om 20 u** als de dag nog niet is afgesloten. Die komt één keer, en enkel op een werkdag waarop hij een taak, uren of uitgaven had.
- **Planbord › Meer › Arbeiders**:
  - dagstaten van de laatste 14 dagen;
  - vennootschap en agenda-adres per arbeider;
  - Yuki-inbox per vennootschap;
  - de knop "Agenda nu bijwerken".
  Bij de uren en tickets ter goedkeuring zie je rijtijd en betaalwijze.
- **Installatie van de back-up**: `installeer.sh --gmail` aanvaardt een geplakt app-wachtwoord met harde spaties of onzichtbare tekens. Die wijziging werd al op 18/12 gepusht.
- **Tests:** `tests/t95.py` (73 controles) en `tests/t95_gs.js` (35 controles).

## 1.94.1 — 2026-12-17 (databasescript 082, pushen; op de Mac mini: git pull en hersteltest.sh kopiëren)

**Back-up: twee lessen uit de eerste installatie op de Mac mini.**
- **Leesrecht op de accounts:** Supabase laat `postgres` geen rechten geven op het schema `auth`. De eerste back-up stopte daardoor met "permission denied for schema auth".
  - Op 17/12 heb je in de SQL Editor `pg_read_all_data` aan de leesrol `bros_backup` toegekend. Dat is een ingebouwde PostgreSQL-rol die alles kan lezen en niets kan wijzigen.
  - **Script `sql/082_backup_leesrecht.sql`** legt dit vast, zodat het na een herstel vanzelf terugkomt. Controle: `true | true | 82`.
- **Hersteltest:** het wijzigingslogboek `pb_wijzigingen` kan tussen de dump en de telling een rij verschuiven (8151 tegenover 8152).
  - Voor die logtabellen telt een klein verschil niet meer als fout; de test vermeldt het wel. Elke andere tabel moet exact kloppen.
- De eerste volledige back-up van 17/12 was in orde: 90 tabellen, 857 bestanden (1,2 GB) en een noodoverzicht met 66 projecten.
- **Tests:** `tests/t92.py` (67 controles).

## 1.94.0 — 2026-12-16 (pushen; geen databasescript; op de Mac mini: backup/installeer.sh --nood)

**Noodoverzicht: het Planbord lezen zonder internet** (`backup/nood.py`, `backup/nood/index.html`).
- **Elke nacht** maakt de Mac mini na de back-up de map **BROS/Noodoverzicht** in Google Drive. Daarin:
  - een **app** (`index.html`, opent met een dubbelklik, zonder internet) met de projecten die actief zijn of in de laatste 12 maanden liepen;
  - per project: gegevens, contacten, taken, meetstaat met kost, marge en commissie, facturatie, werfpunten, verslagen en documenten. Plus alle contacten en het team, met zoeken.
- **Bestanden uit het Planbord** zitten erbij: werffoto's, overeenkomsten, opleveringen, ontwerpen, aannemersfacturen, offertes en renders. Opnames en kastickets niet.
- **De documenten uit de Drive-projectmappen** openen zonder internet als PROJECTEN offline beschikbaar is.
- **Per project een pdf** voor de gsm (Drive-app › Offline beschikbaar maken).
- **Klantprijzen zoals in het Planbord:** dezelfde rekenregel, ook met commissie (getest per post).
- **Alleen lezen:** leest met de leesrol `bros_backup` en schrijft enkel in de eigen map (merkteken). Nieuwe stap *noodoverzicht* in Instellingen › Back-up (Mac mini).
- **Tests:** `tests/t94.py` (27 controles: selectie, prijzen, bestanden, pdf, eigen map, de app via file:// zonder netwerk, de stap in de nachtelijke back-up).

## 1.93.0 — 2026-12-16 (pushen; geen databasescript)

**Dossier › Projectmap op Google Drive: een overzichtelijke lijst in plaats van tegels.**
- **Volledige bestandsnaam:** een lange naam loopt door op een volgende regel in plaats van afgekapt te worden. Op de gsm ook.
- **Per map een inklapbare groep**, met het aantal bestanden en hoeveel daarvan met de klant gedeeld zijn. Een ingeklapte map blijft dicht.
- **Kolommen:** bestand, gewijzigd, klant, aannemers. Wat met de klant gedeeld is, krijgt een groene achtergrond.
- **Zoeken** op bestandsnaam of map, en **filteren:** alle, gedeeld met de klant, gedeeld met aannemers, niet gedeeld. Zoekterm en filter horen bij één project.
- De schakelaars *klant* en *aannemers* werken zoals voorheen.

**Back-up op de Mac mini: Gmail-archief** (`backup/gmail.py`).
- **Elke nacht** haalt de back-up de nieuwe mails van de map *Alle berichten* op, als één .eml per bericht. Die mails komen mee in de versleutelde back-up.
- **Alleen lezen:** EXAMINE en BODY.PEEK. Er wordt niets gemarkeerd, verplaatst of gewist.
- **Binnen de daglimiet van Google** (±2,5 GB per dag via IMAP): hooguit 1 GB per nacht, de volgende nacht verder.
  - De eerste kopie van ±51 GB duurt zo enkele weken. In het Planbord staat die stap dan op *bezig*, en dat telt als in orde.
- **Installeren:** `bash backup/installeer.sh --gmail`, met een app-wachtwoord van Google (tweestapsverificatie nodig). Het script controleert het wachtwoord meteen.
- **Tests:** `tests/t93.py` (lijst in Dossier, 19 controles) en `tests/t92.py` (nu 63 controles, met een nagemaakte Gmail-mailbox).

## 1.92.1 — 2026-12-16 (databasescript 081, pushen)

**Back-up: de controle kijkt enkel naar wat telt.**
- In productie gaf script 080 `1 | 19 | 80`: de leesrol kon 19 interne hulptabellen van Supabase niet lezen. Het gaat om passkeys, migraties, half afgewerkte uploads en analytics in `auth` en `storage`. Supabase maakt die zelf aan en een herstel heeft ze niet nodig.
- De accounts (`auth.users`, `auth.identities`), de buckets en de bestandslijst (`storage.buckets`, `storage.objects`) waren wel leesbaar.
- `backup_controle()` kijkt nu enkel naar alle tabellen in `public` en die vier tabellen. De back-up neemt uit `auth` en `storage` ook enkel die vier mee.
- Script 080 opnieuw uitvoeren overschrijft deze controle niet meer.
- **Databasescript `sql/081_backup_controle.sql`:** controle `0 | 81`.
- **Tests:** `tests/t92.py` (51 controles). De testdatabank kent nu `auth.identities`.

## 1.92.0 — 2026-12-16 (databasescript 080, nieuw drive/Code.gs online zetten, pushen; daarna backup/installeer.sh op de Mac mini)

**Nachtelijke back-up op de Mac mini** (continuïteitsplan fase 2: pakketten B, C, D, F en G).
- **Elke nacht om 02:30**, op de versleutelde SSD:
  - de volledige database (schema, functies, beveiligingsregels, data) met de leesrol `bros_backup`;
  - alle accounts (`auth.users`) en bestandsgegevens;
  - alle bestanden uit de 11 buckets;
  - Google Drive (alleen-lezen koppeling);
  - een spiegel van de GitHub-repository.
- **Versleuteld en met versies:** alles gaat in één ontdubbelde restic-opslag. Bewaard: 30 dagen, 12 weken, 24 maanden. Elke zondag een volledige controle.
- **Hersteltest** de eerste nacht van elke maand: de laatste dump terugzetten in een tijdelijke databank en elke tabel natellen. Plus een steekproef van 5 % van de opslag.
- **In het Planbord** (enkel beheer):
  - Instellingen › *Back-up (Mac mini)* toont de laatste nacht per stap;
  - op het Overzicht verschijnt een waarschuwing als er 30 uur geen geslaagde back-up was of de laatste poging mislukte.
- **Drive-script:** één mail per probleem met de back-up (`macminiBackupControle`, in het uurlijkse onderhoud).
- **Veilig:** de leesrol kan niets schrijven (alleen-lezen sessies). Geheimen staan enkel in de sleutelhanger van de Mac mini. De scripts formatteren of wissen nooit iets buiten de back-upmap en schrijven niets als de SSD niet aangesloten is.
- **Draaiboek bij een ramp:** `backup/HERSTEL.md`. **Installeren:** `backup/LEESMIJ.md`.
- **Databasescript `sql/080_backup.sql`:** controle `1 | 0 | 80`. **Drive-script:** Code.gs opnieuw plakken en een nieuwe versie implementeren.
- **Tests:** `tests/t92.py` draait de echte scripts (back-up, hersteltest, veiligheidscontroles) en `tests/t92_gs.js`. GitHub installeert daarvoor restic en rclone.

## 1.91.0 — 2026-12-09 (databasescript 079, nieuw drive/Code.gs online zetten, pushen)

**De aanbrenger ziet zijn commissie in zijn portaal.**
- **Enkel de eigen cijfers per project:** % of vast bedrag, voorzien, gefactureerd aan de klant, verdiend (naargelang de klant betaalt), uitbetaald en nog te goed, met de lijst van uitbetalingen. Nooit posten, prijzen of marges.
- **Waar:** in het aannemersportaal (of klantenportaal) waarmee de partner inlogt.
  - Is de partner aan geen enkel project gekoppeld, dan opent het portaal meteen op de commissiepagina.
  - Anders staat er een knop *Commissie* in de kopbalk.
- **In het Planbord** (paneel Commissie): je ziet of de partner dit in een portaal ziet. Zonder login staat er de knop *Portaal-toegang geven*; die uitnodiging zegt dat de partner enkel zijn commissie ziet.
- **Mail bij elke uitbetaling:** een korte mail aan de partner met het bedrag en de stand (verdiend, uitbetaald, nog te goed), met een link naar het portaal. Eén keer per uitbetaling.
- **Eén rekenregel:** de functie `commissie_stand` in de databank rekent hetzelfde als het Planbord (getest, ook met herschaalde facturen).
- **Databasescript `sql/079_commissie_portaal.sql`:** controle `2 | 1 | 79`. **Drive-script:** nieuwe acties `commissiemail` en de uitnodiging 'enkel commissie' — Code.gs opnieuw plakken en een nieuwe versie implementeren.
- **Tests:** `tests/t91.py`, `tests/t91_gs.js`.

## 1.90.0 — 2026-12-09 (databasescript 078, pushen)

**Commissie op de meetstaat** voor projecten die via een externe partij binnenkomen. Enkel voor beheer.
- **Instellen** (Meetstaat › *+ Commissie*): partner (contact of naam), een **% van de klantprijs** of een **vast bedrag**, op alle posten of een selectie.
  - Per lot aan- of uitvinken, en losse posten erbij of eruit.
  - Een aangevinkt lot neemt ook nieuwe posten en meer-/minwerk mee. Meer-/minwerk op een gekozen post volgt die post.
  - Posten uit een keuze van de klant krijgen nooit commissie: de klant koos die prijs zelf.
- **Onzichtbaar in de klantprijs:** klant-EP = onze EP / (1 − commissie). Bij 5 % krijgt de partner precies 5 % van wat de klant voor die posten betaalt.
  - Een vast bedrag wordt gelijk verdeeld over de gekozen posten en herrekend bij elke wijziging.
  - De klant, het portaal, de pdf, de Excel, de voorstellen, de facturen en Yuki krijgen gewoon de klantprijs.
  - Intern staat een **C** bij de klantprijs van elke post met commissie.
- **Apart van de marge:** de KPI *Commissie* staat naast de marge, die ongewijzigd blijft. De geraamde marges, de richtprijzen van prijsvragen en de prijzen voor aannemers rekenen met onze prijs, zonder commissie. In de financiële planning telt de commissie als uitgave.
- **Vast na akkoord:** posten met een klantakkoord of in een open voorstel houden hun commissie en dus hun klantprijs. Een commissie die in goedgekeurde prijzen zit, kan niet verwijderd worden (zet ze op 0 voor de rest).
- **Opvolging** (Meetstaat en Facturatie): commissie, gefactureerd, verschuldigd (naar wat de klant al betaalde), uitbetaald en nu te betalen. Uitbetalingen registreer je met de knop *Uitbetaling*.
- **Databasescript `sql/078_commissies.sql`:** controle `3 | 2 | 78`.
- **Tests:** `tests/t90.py`.

## 1.89.0 — 2026-12-08 (databasescript 077, pushen)

**Budgetreserve in plaats van een onvoorziene kost in de meetstaat.** Meerwerken worden transparant verrekend met een buffer die de klant kent.
- **Naast de contractprijs:** de reserve is een % van de contractprijs (standaard 10 % voor nieuwe projecten) of een vast bedrag. Ze telt niet mee in de contractprijs en wordt **nooit gefactureerd**. Bestaande projecten hebben geen reserve tot je ze instelt (*Reserve instellen (10 %)*).
- **Verbruik:** enkel meerwerk dat de klant goedkeurt, verbruikt de reserve; minwerk geeft terug. Elk meerwerk blijft een voorstel dat de klant goedkeurt.
- **Meetstaat (Planbord):** een meter met *Reserve*, *Gebruikt*, *In voorstel*, *Nog voor te leggen* en *Nog over*. Beheer kiest *% van het contract*, *vast bedrag* of *geen reserve*.
  - Vanaf 80 % verbruik verschijnt een waarschuwing; boven de reserve wordt de meter rood.
  - Staat er nog een bedrag op lot 21 (onvoorziene kosten), dan vraagt een tip om die posten op *Vervallen* te zetten.
- **Klantenportaal:** dezelfde meter onder *Meetstaat* en *Facturatie*, met het totale budget (contract + reserve) en de lijst van goedgekeurde meerwerken.
  - Bij elk meerwerkvoorstel (*Akkoord*) staat wat het met de reserve doet: *valt binnen je budgetreserve, daarna is er nog € x over*, of het deel dat erbovenop komt. Bij de offerte staat een korte uitleg over de reserve. Ook in het Engels.
- **Financiële afsluiting:** vermeldt hoeveel van de reserve niet gebruikt is.
- **Databasescript `sql/077_budgetreserve.sql`:** controle `2 | 2 | 77`.
- **Tests:** `tests/t89.py`.

## 1.88.1 — 2026-12-08 (pushen)

- **Facturatie › Vorderingsstaat:** de vaste eerste kolom (loten en posten) is nu altijd ondoorzichtig, met een schaduwrand. Scroll je horizontaal door de vorderingen, dan schuiven de percentages en bedragen er niet meer leesbaar onder door. Dat gebeurde bij opengeklapte posten en meerwerkrijen.

## 1.88.0 — 2026-12-08 (geen databasescript, pushen)

**Verantwoordelijken in één keer wijzigen** (Werk › Taken), zonder elke taak te openen.
- **Per fase:** elke fasekop toont wie er open taken heeft (bv. *Noa 3*) en de knop **👤 Verantwoordelijke**.
  - Je kiest de nieuwe verantwoordelijke (team, arbeider of niemand).
  - In de lijst staan de open taken van BROS aangevinkt; afgewerkte taken en taken van de klant of een aannemer niet. Aan- of uitvinken kan nog (*alle open* / *geen*).
- **Verantwoordelijke vervangen** (bovenaan de takenlijst): van wie naar wie, over alle fasen van het project, met dezelfde aanvinklijst per fase.
- **Afspraken ter plaatse** worden mee bijgewerkt in de agenda, en de deelnemers krijgen de wijziging. De nieuwe verantwoordelijke staat niet meer dubbel bij *gaat mee*.
- Werkt voor beheer en medewerkers. Gewone taken worden in één keer bewaard.
- **Tests:** `tests/t88.py`.

## 1.87.0 — 2026-12-07 (databasescript 076, nieuw drive/Code.gs online zetten, pushen)

_Opnieuw gepubliceerd op 08/12: de publicatie van 07/12 bleef hangen door een storing bij GitHub (Actions)._

**De oplevering als traject:** van de afspraak ter plaatse tot de stille definitieve oplevering.
- **Fasen:** nieuwe fasen *Oplevering* en *Waarborgtermijn* (achteraan), met standaardtaken. De projectfase schuift vanzelf mee: voorlopig opgeleverd → *Oplevering*, alle restpunten afgewerkt → *Waarborgtermijn*. De klant ziet die stappen in zijn portaal.
- **Oplevering inplannen:** op het tabblad *Werf › Oplevering* plan je de rondgang als afspraak op de werf. De klant staat al aangevinkt; de aannemers vink je zelf aan. De afspraak komt in de agenda en in de portalen van de deelnemers. Werkt ook voor de standaardtaak *Oplevering ter plaatse*.
- **Status Voorlopig opgeleverd:**
  - een ondertekend PV van het volledige project (of zelf aangevinkt in Naservice) zet het project op *Voorlopig opgeleverd*;
  - de statusknop toont het traject: *restpunten* of *waarborgtermijn tot …*;
  - *Afgerond* heet voortaan *Opgeleverd* en volgt op de definitieve oplevering;
  - ongedaan maken zet de status terug;
  - Projecten, rapporten, uren, werfmodus en zoeken tellen voorlopig opgeleverde projecten mee als lopend werk.
- **Het traject in vier stappen** bovenaan het tabblad Oplevering: voorlopig opgeleverd, restpunten, waarborgtermijn (met de resterende dagen) en definitief.
- **Aannemers:**
  - de puntenmail vermeldt de voorlopige oplevering en de waarborgtermijn;
  - aannemers zonder punten krijgen een aparte melding, en bij de definitieve oplevering krijgen alle aannemers een melding;
  - herinneringen voor opleverpunten: 3 werkdagen vóór de deadline, op de deadline, daarna wekelijks (maximum 3 keer), gebundeld per aannemer en enkel op werkdagen;
  - na de 2e herinnering te laat krijgt de projectleider een melding.
- **Financiële afsluiting** zodra alle restpunten afgewerkt zijn:
  - per factuur: betaald op tijd of hoeveel dagen na de vervaldag (ook bij deelbetalingen), wat nog openstaat, wat nog op te maken of te factureren is, en de inhouding;
  - een kaart in Facturatie en een mail aan de projectleider (BROS in cc);
  - staat er iets open, dan komt er een taak *Saldo opvolgen*.
- **Definitieve oplevering:**
  - na afloop van de termijn gebeurt ze *stil* voor de klant: het pv staat in zijn portaal, zonder mail;
  - een vervroegde oplevering door BROS wordt nog gemaild;
  - staan er bij het einde nog naservice- of opleverpunten open, dan levert het Planbord niet automatisch op. BROS krijgt één melding en beslist in Naservice: definitief opleveren met voorbehoud of de termijn verlengen.
- **Tevredenheid:**
  - als alle opleverpunten afgewerkt zijn, vraagt het klantenportaal drie scores (algemeen, communicatie, afwerking) en een opmerking (*Later* verbergt de vraag 14 dagen);
  - een tevreden klant (4 of 5) krijgt een knop voor een Google-review (link in *Instellingen › Klantenportaal*);
  - de projectleider krijgt een mail, en de antwoorden staan in Naservice.
- **Script 076:**
  - status `voorlopig` en de kolommen `restpunten_af_op`, `fin_check_op`/`fin_check`, `aannemers_voorlopig_op`/`aannemers_definitief_op`, `definitief_wacht_op`;
  - herinneringskolommen bij de opleverpunten;
  - de fasen en een uitgebreide `project_fase_bereken`;
  - triggers die status en restpunten bijhouden;
  - tabel `klant_tevredenheid` met de functies `klant_tevredenheid_geef` en `klant_tevredenheid_review`, en de view `klant_mijn_tevredenheid`.
  - Bestaande dossiers in naservice krijgen de juiste status, zonder een golf mails.
- **Tests:** `tests/t87.py` en `tests/t87_gs.js`.

## 1.86.0 — 2026-12-07 (databasescript 075, nieuw drive/Code.gs online zetten, pushen)

**Deelbetalingen.** Een verzonden factuur kan nu in delen betaald worden, in plaats van enkel *betaald* of *niet betaald*.
- **Planbord › Facturatie:** bij elke verzonden factuur de stand (*Betaald* en *nog open*) en de knop **Betalingen…**:
  - de lijst met datum, bedrag (incl. btw), bron (zelf of Yuki) en opmerking; een betaling verwijderen kan met ✕;
  - *Betaling toevoegen* met datum en bedrag (voorstel: wat nog openstaat). Meer dan het openstaande bedrag wordt geweigerd.
  - Het label **Deels betaald** in de vorderingsstaat, het klantoverzicht en de export. De KPI *betaald* en de rijen *waarvan betaald* en *nog te betalen* tellen de deelbetalingen mee.
- **Regels (in de databank):**
  - Heeft een factuur betalingen, dan bepalen die het openstaande bedrag en de status: alles betaald → *Betaald*, met als datum de laatste betaling.
  - Zelf op *Betaald* zetten = de rest wordt als betaling geregistreerd. Terug op *Verzonden* = die rest verdwijnt weer (de andere betalingen blijven).
  - Geen betaling op een factuur die nog op te maken is, of die al op betaald staat zonder betalingen (eerst terug op *Verzonden*). Een factuur met betalingen kan niet terug naar *op te maken*.
  - Facturen zonder betalingen werken zoals vroeger.
- **Yuki:** ziet de dagelijkse controle het openstaande bedrag dalen, dan wordt het verschil één keer als betaling geregistreerd (bron Yuki, datum van de controle). Een betaling die je zelf al ingaf, wordt niet dubbel geteld. Toont Yuki méér open dan het Planbord, dan komt er een melding in de dagmail (er wordt niets verwijderd). Nieuw blok *Deels betaald* in de dagmail.
- **Facturen › Klanten:** *Deels betaald* bij de openstaande facturen, de knop **Betaling…**, en *betaald deze maand* telt ook de deelbetalingen.
- **Herinneringen:** gaan over de rest en vermelden wat al betaald is (*bedankt voor je betaling van …, er staat nog … open*). Een voorstel met een oud bedrag wordt bij de volgende ronde vervangen. Een goedgekeurde herinnering vertrekt nooit met een te hoog bedrag (ze komt op *mislukt* met uitleg). Niets vertrekt zonder je goedkeuring.
- **Klantenportaal:** *Deels betaald* met de betalingen (datum en bedrag) en wat nog openstaat. *Betalen* en de QR-code gaan over de rest. Het overzicht *open te betalen*, het bankdossier en de Engelse vertaling zijn mee aangepast.
- **Financiële planning:** een geregistreerde betaling telt op haar echte datum, de rest op de vervaldag.
- **Script 075:**
  - tabel `vordering_betalingen` (lezen: team; toevoegen en verwijderen: beheer);
  - triggers die status, open bedrag en betaaldatum bijhouden;
  - views `klant_vorderingen` (nieuw: `open_bedrag`) en `klant_vordering_betalingen`;
  - live bijwerken. De tabel zit in de back-up.
- **Tests:** `tests/t86.py` (regels in de databank, Planbord, klantenportaal) en `tests/t86_gs.js` (Yuki en herinneringen).

## 1.85.0 — 2026-12-07 (databasescript 074, nieuw drive/Code.gs online zetten, pushen)

**Oplevering.** Nieuw tabblad **Werf › Oplevering** bij elk project, met één of meer opleveringen (volledig project of een deel).
- **Rondgang op de iPad:**
  - *Punt toevoegen*: ruimte (blijft onthouden), foto, wat er moet gebeuren, en meteen het volgende punt;
  - uitvoerder, streefdatum en de plaats op het grondplan van de verdieping kunnen meteen of later;
  - elk punt staat eerst veilig op het toestel en wordt verstuurd zodra er verbinding is. Een balk toont altijd de toestand (opgeslagen, offline, fout). Een foto telt pas als opgeslagen als ze op de server staat.
- **Besluit:** voorlopig opgeleverd zonder opmerkingen, met opmerkingen, of uitgesteld (met reden en nieuwe datum). Uitstel zet het project nooit op opgeleverd; *Nieuwe oplevering (vervolg)* verwijst naar het uitstel.
- **Betalingsafspraak (optioneel):** saldo incl. btw (voorstel uit de facturatie), inhouding gekoppeld aan punten, vervaldag van het directe deel en afspraak voor de rest. Een waarschuwing als de inhouding hoger is dan 10 % van het saldo. De aannemers zien dit nooit.
- **Ondertekenen:** samenvatting op het scherm. De klant tekent op het scherm, keurt later goed in het klantenportaal, of weigert (met reden). BROS tekent altijd. Vastgelegd: naam, hoedanigheid, datum, tijdstip van de server, login, IP-adres en browser.
- **Vast PV:** een pdf in BROS-huisstijl met de punten, foto's, plannen met pins, de betalingsparagraaf (enkel bij een afspraak), de handtekeningen en een documentcode op elke pagina.
  - Bewaard met zijn SHA-256 in de private opslag `opleveringen` en in de Drive-map `Oplevering`, en meteen per mail naar de klant.
  - Het PV en zijn punten liggen daarna vast: enkel uitvoerder, streefdatum en opvolging wijzigen nog. Nagekomen punten komen in een gedateerde **aanvulling**.
- **Opvolging:** Open → In uitvoering → Klaar gemeld (aannemer, altijd met foto) → Afgewerkt, of **teruggezet** met een opmerking voor de uitvoerder.
  - Per project: open punten, wie aan zet is, verstreken streefdata.
  - Een **logboek** houdt bij wie wat wanneer deed; het kan niet gewijzigd worden.
  - De opleverpunten zijn gewone werfpunten: ze krijgen een taak, staan op de plannen en in het aannemersportaal.
- **Bevestiging:** als alle punten afgewerkt zijn, een gedateerde bevestiging die verwijst naar het PV (documentcode en SHA-256), met de vrijgave van de inhouding volgens de oorspronkelijke afspraak. Er komt een taak om de inhouding te factureren (niets gebeurt automatisch) en een melding in Facturatie.
- **Naservice:** een ondertekende oplevering van het volledige project (niet uitgesteld, niet geweigerd) vult de datum van de voorlopige oplevering in; de termijn tot de definitieve oplevering start.
- **Klantenportaal:** tabblad *Oplevering* met de documenten en hun controlecode, de knop *Ik heb dit ontvangen*, goedkeuren op afstand, de betalingsafspraak en de stand van elk punt.
- **Aannemersportaal en werfmodus:** het label *oplevering*, de knop *Ik ben ermee bezig*, klaar melden enkel met een foto.
- **Teksten:** de vaste teksten van het PV zijn aan te passen (knop *Teksten*, enkel beheer). Ze worden bij het ondertekenen mee vastgelegd. Laat ze nakijken door de advocaat van BROS.
- **Drive-script:** nieuwe actie `opleveringmail`:
  - document met de gecontroleerde pdf in bijlage;
  - punten per aannemer, zonder bedragen;
  - bevestiging na een goedkeuring op afstand;
  - één herinnering voor een document waarvan de ontvangst na 7 dagen niet bevestigd is.

  De nieuwe tabellen zitten in de back-up. Elke projectmap (en het sjabloon) heeft een map `Oplevering`.
- **Script 074:**
  - tabellen `opleveringen`, `oplevering_documenten` (niet te wijzigen of te verwijderen) en `oplevering_log`;
  - nieuwe kolommen bij de werfpunten (`oplevering_id`, `opl_nr`, `aanvulling`, `gestart_op`, `teruggezet`);
  - functies om te ondertekenen, op afstand goed te keuren, de ontvangst te bevestigen, af te sluiten of terug te zetten en te bevestigen;
  - views voor klant en aannemer;
  - private opslag `opleveringen`.
- **Tests:** `tests/t85.py` (de zes scenario's van de opdracht, offline rondgang, aanvulling, logboek, rechten) en `tests/t85_gs.js` (mails).

## 1.84.1 — 2026-12-04 (enkel nieuw drive/Code.gs online zetten; de versie van het Planbord blijft 1.84.0)

**Geen valse mail "Planbord: opslag bijna vol" meer.** De wekelijkse bewaking (`gezondheid`) vergeleek het gebruik nog met de limieten van het gratis Supabase-plan: 500 MB databank en 1 GB opslag. BROS heeft het Pro-plan met 8 GB databank en 100 GB bestandsopslag. Die limieten gelden nu standaard; 1.039 MB opslag is dus 1 % en geen 102 %.
- Een ander plan zet je met de scripteigenschappen `SUPABASE_DB_MB` en `SUPABASE_OPSLAG_MB` (in MB).
- Test: `tests/t84b_gs.js`.

## 1.84.0 — 2026-12-03 (databasescript 073, nieuw drive/Code.gs online zetten, pushen)

**Productietekeningen ter goedkeuring aan de klant.** Nieuw tabblad **Ontwerp › Productie** bij elk project.
- **Voorleggen:** het tabblad toont de pdf's uit de projectmap `Plannen/PRODUCTIETEKENINGEN`, ook uit submappen zoals "Def" (niet de map "Goedgekeurd"). Vink de tekeningen aan en klik op *Voorleggen aan de klant*. Per tekening kies je een titel. De aannemers met lot 12 (binnenschrijnwerk) staan al aangevinkt; je kan er andere kiezen of een nieuwe toevoegen. De klant krijgt één mail.
- **Per tekening één goedkeuring** (`goedkeuringen`, soort `productie`), met een vaste kopie van de pdf en zijn vingerafdruk (SHA-256) in de private opslag. De klant keurt dus precies die versie goed, en het document kan daarna niet meer wijzigen.
- **Klantenportaal › Akkoord**, blok *Productietekeningen*:
  - de klant opent de tekening;
  - daarna vinkt hij aan dat hij ze nagekeken heeft;
  - hij klikt op **Akkoord voor productie**.

  Vastgelegd worden naam, login, tijdstip, IP-adres en browser. Er is geen weigering of opmerkingenveld: voor vragen neemt de klant contact op met BROS.
- **Na het akkoord:**
  - de projectleider krijgt een melding, de klant een bevestiging;
  - het Planbord maakt automatisch de goedgekeurde tekening: de pdf met een akkoordpagina (werfadres, klant, controlecode, aannemer). Die komt in `…/PRODUCTIETEKENINGEN/Goedgekeurd`, wordt gedeeld met de aannemer en per mail verstuurd;
  - de aannemer bevestigt in zijn portaal met **Ontvangen**. Zo gebeurt het ook bij goedgekeurd meerwerk.
- **Intrekken** van een open tekening. **Annuleren** van een goedgekeurde tekening (enkel beheer, met reden): de klant krijgt een mail, net als de aannemers die de tekening al kregen ("GEANNULEERD — niet meer volgens deze versie produceren"). Een nieuwere versie op Drive kan je opnieuw voorleggen.
- **Aannemersportaal:**
  - een chip "… productietekening te bevestigen";
  - een kaart met de goedgekeurde tekening en de knop Ontvangen;
  - bij Documenten een eigen sectie *Goedgekeurde productietekeningen*.
- **Script 073:**
  - soort `productie`;
  - `goedkeuring_beslis` laat bij een productietekening enkel een akkoord toe;
  - `overeenkomst_vast` beschermt ook het document van een productietekening;
  - `aan_meerwerk` toont ook productietekeningen (kolommen `soort`, `bestand_naam`, `annuleer_reden`);
  - `meerwerk_ontvangen` geeft een eigen melding.
- **Drive-script:** nieuwe actie `productiemail` (voorgelegd, beslist, geannuleerd). `mwmail` verstuurt ook de goedgekeurde tekening naar de aannemer.
- **Tests:** `tests/t84.py` (Planbord, klant- en aannemersportaal, databank) en `tests/t84_gs.js` (mails). De testgateway kan nu ook bestanden downloaden uit de opslag.

## 1.83.0 — 2026-12-02 (nieuw drive/Code.gs online zetten, pushen; geen databasescript)

**Voor aannemers heet een project naar het werfadres (straat + nummer) in plaats van de klantnaam.** Aannemers kennen een werf meestal bij het adres.
- **Aannemersportaal**: projectkaarten, projectbalk, kop, werfpaneel (met postcode en gemeente eronder), de to-dolijst en de afspraken tonen "260099 · Teststraat 12". De klantgegevens zelf blijven gewoon onder Info.
- **Werfmodus** (`werf/`), ingelogd als aannemer: de projectlijst toont het adres en je zoekt op straatnaam. Het BROS-team ziet in de werfmodus nog altijd de klantnaam.
- **Mails aan aannemers** (`drive/Code.gs`, nieuwe hulpfunctie `projAan`):
  - nieuw project (koppeling), prijsaanvraag en herinnering, prijzen weerhouden of niet weerhouden;
  - meetstaat met prijzen ter goedkeuring, goedgekeurd meer-/minderwerk en naservice;
  - antwoorden op vragen en werfpunten, en nieuwe documenten.

  De gemeente staat er tussen haakjes achter. Meldingen aan BROS zelf en mails aan de klant houden de klantnaam. Een kandidaat bij een prijsvraag (nog niet gekoppeld) krijgt zoals vroeger enkel "project 260099 in Antwerpen".
- **Bevestiging meer-/minderwerk (pdf voor de uitvoerder)**: "Project: 260099 - Teststraat 12, Antwerpen".
- **Zonder adres** blijft overal de klantnaam staan zoals vroeger: vul het adres in bij het project (Info).
- Niet gewijzigd: werfverslagen (gaan naar klant en aannemers samen) en het werkportaal van de arbeiders.
- Tests: `tests/t83.py` (portaal en werfmodus), `tests/t83_gs.js` (mails), t76 en t77_gs aangepast.

## 1.82.0 — 2026-12-02 (verwerkingscomputer bijwerken, pushen; geen databasescript)

**Opnemen met de telefoon: niets meer kwijt bij een oproep of een vergrendeld scherm.** Aanleiding: een opname van 42 minuten stopte bij een oproep na 3 minuten, terwijl de teller op de iPhone gewoon doorliep.
- **Bewaking tijdens het opnemen.** Komt er 15 seconden geen geluid meer binnen, valt de microfoon weg of wordt ze uitgeschakeld (oproep, vergrendeld scherm, andere app), dan is de opname *onderbroken*. De teller stopt dan, de balk onderaan wordt rood en knippert, de telefoon trilt en de venstertitel waarschuwt.
- **Verder opnemen** start een nieuw stuk bij dezelfde vergadering. Bij het stoppen gaan alle stukken samen naar het Planbord, en de verwerkingscomputer zet ze na elkaar tot één opname en één verslag. Een stuk dat abrupt stopte, wordt gelezen tot waar het geluid goed is.
- **Kopie op het toestel redden.** Bij een onafgewerkte opname staan nu altijd de knoppen "⤓ Bewaren als bestand" en, als de vergadering al een (kortere) opname heeft, "Opladen als nieuwe vergadering".
- **Waarschuwing** bij een rechtstreekse opname die veel korter is dan de tijd tussen het begin van de vergadering en het opladen.

## 1.81.1 — 2026-11-27 (enkel pushen)

**Bankdossier in het klantenportaal: ook de posten.** De vorderingsstaat "voor de bank" (per factuur en in het volledige bankdossier) toont onder elk lot nu alle posten van de meetstaat, telkens met de basis, de vorige facturen, deze factuur, het cumulatief en wat nog rest. Tot nu toe stonden er enkel de loten, behalve bij een factuur die per post opgemaakt was.

## 1.81.0 — 2026-11-26 (databasescript 072, verwerkingscomputer bijwerken, pushen)

**Grondplannen per verdieping in de A3-presentatie.**
- Bij Project › Ontwerp › Renders staat een nieuw blok **Grondplannen per verdieping**. Je laadt per verdieping één plan op (kelder, gelijkvloers, 1e verdieping …). Een pdf blijft scherp (vector, de eerste pagina wordt gebruikt); PNG of JPEG kan ook. Een nieuw plan voor dezelfde verdieping vervangt het vorige.
- In het venster **A3-presentatie** staat de optie "Grondplannen per verdieping opnemen" standaard aan zodra er plannen zijn. De presentatie volgt dan per verdieping (-1, 0, +1 …, zolder) deze volgorde: eerst het grondplan, dan de stalenborden, dan de renders van die verdieping. De voorpagina blijft vooraan, beelden zonder verdieping komen achteraan.
- De verdieping van een render komt van zijn ruimte (ruimte-instellingen › Verdieping). Ruimtes zonder verdieping worden onder het blok vermeld.
- De grondplanpagina is wit, met de naam van de verdieping bovenaan in de typografie van de voorpagina.
- **Klantgegevens uit de publieke repository verwijderd:** de lijst met klantnamen in `sql/005_import_drive.sql` (de import is al gebeurd) en voorbeeldnamen in uitleg en placeholders.

## 1.80.0 — 2026-11-23 (databasescript 071, nieuw drive/Code.gs online zetten, pushen)

**Arbeiders met een eigen werkportaal (`arbeider/`).**
- **Login**: Meer ▾ → Arbeiders → "+ Arbeider" (enkel beheer). De arbeider krijgt een mail om een wachtwoord te kiezen. Bestaande logins van klanten, aannemers of teamleden worden nooit omgezet.
- **Wat hij ziet**: enkel zijn taken en de projecten die je aan hem koppelt. Hij ziet de planning, het werfadres, de klantgegevens, de plannen, zijn werfpunten en zijn naservicepunten. Hij ziet geen meetstaten, prijzen, facturatie of documenten.
- **Taken** wijs je toe zoals aan een medewerker, met een timing en geplande uren. Werfpunten en naservicepunten kan je ook aan een arbeider toewijzen.
- **Uren**: na het werk bevestigt hij per taak de geplande uren of past ze aan (met van–tot, een opmerking en "taak is klaar"). Hij dient ze daarna in. Jij keurt goed (eventueel na aanpassing; de reden komt er automatisch bij) of stuurt terug met een reden. Goedgekeurde uren komen in Uren.
- **Kastickets**: hij neemt een foto en vult het bedrag en het project in. Hij duidt aan of hij privé betaalde of met de kaart van BROS. Na jouw goedkeuring mailt het Drive-script de foto naar de Yuki-inbox (`bros@yukiworks.be`, aan te passen met de scripteigenschap `YUKI_INBOX`). Privé betaalde tickets blijven bij "Terug te betalen" tot je ze afvinkt.

**Naar Yuki — fout hersteld:** Yuki weigerde de factuur met "Value cannot be null for parameter sessionId". De Sales-webservice verwacht de parameter `sessionId` (met een kleine d); het script stuurde `sessionID`.

**Tabblad Info** (Planbord: Project › Werk › Info; aannemersportaal; werkportaal): toont het werfadres met "Open in Google Maps" en "Route". Telefoonnummers zijn klikbaar om te bellen, e-mailadressen om te mailen.

## 1.79.0 — 2026-11-18 (nieuw drive/Code.gs online zetten, pushen; geen databasescript)

**Naar Yuki: ingesteld volgens het antwoord van dnf.**
- **Btw-codes** volgens Yuki Support België: 21 % = 1, 12 % = 21, 6 % = 2. Ze staan in het script, dus scripteigenschappen zijn niet meer nodig. Voor 0 % (verlegde btw) is nog geen code bekend; die factuur wordt geweigerd tot `YUKI_BTW_0` ingevuld is.
- **Omzetrekening** 700000 (Omzet), zoals dnf boekt.
- **Bij 6 %** komt de wettelijke vermelding van dnf mee in de opmerkingen van de factuur, onder het projectnummer.
- **Betaaltermijn** 15 dagen, zoals nu in Yuki ingesteld.
- **Geen proefadministratie**: dnf kan die niet aanmaken. Je test in de eigen administratie; dat is veilig, want de factuur komt enkel bij "Te verzenden".
- Een scripteigenschap (`YUKI_BTW_<tarief>`, `YUKI_OMZET_REKENING`, `YUKI_TEKST_6`, `YUKI_BETAALTERMIJN`) gaat nog altijd voor op de standaard.

## 1.78.0 — 2026-11-18 (script 070 uitvoeren, pushen)

**Naservice: datums aanpassen (enkel beheer).** Een beheerder kan de datum aanpassen van een zelf geregistreerde actie en van de ontvangst van een melding die BROS registreerde (mail, telefoon, bezoek). Klik in de historiek van een punt op "datum aanpassen". De ontvangstdatum van het punt verandert mee. De oorspronkelijke datum blijft zichtbaar, net als wie ze aanpaste, wanneer en waarom. Wat de klant zelf in het portaal meldde en de stappen die het Planbord zette (aanvaard, ingepland, opgelost …) houden hun tijdstip.

## 1.77.0 — 2026-11-18 (script 069 uitvoeren, nieuw drive/Code.gs online zetten, pushen)

**Naservice.** Nieuw tabblad in een project (groep Werf) en een overzicht van alle projecten onder Meer ▾.
- **Voorlopige oplevering aanvinken**, met datum en termijn (standaard 12 maanden). De klant krijgt een mail met uitleg. Een lijn toont voorlopig → vandaag → definitief, met elk gemeld punt erop.
- **De klant meldt** in zijn portaal (tabblad Naservice) met foto's. **BROS registreert** wat per mail, telefoon of tijdens een bezoek binnenkomt, met de datum van ontvangst.
- **Per punt een duidelijke opvolging**: ontvangen → beoordeeld → ingepland → opgelost → afgesloten, of "niet onder naservice" met uitleg. Je wijst een punt toe aan een aannemer (ook een externe; die wordt aan het project gekoppeld).
- **Volledige historiek**: wie deed wat en wanneer (BROS, klant, aannemer, Planbord). Je kan zelf een actie registreren met een eigen datum, zoals een telefoon of bezoek. De historiek kan niet gewijzigd of gewist worden.
- **Aannemersportaal**: de toegewezen punten met foto's. De aannemer plant een datum en meldt "opgelost" met een foto.
- **Mails** bij elke belangrijke stap: aan de klant, aan de aannemer, en aan BROS als de klant of aannemer iets meldt. Ze zijn per punt gebundeld en worden elk uur verstuurd; een melding uit een portaal gaat meteen.
- **Definitieve oplevering automatisch** na de termijn, met een proces-verbaal in pdf (Documenten/Oplevering). Het pv wordt gedeeld met de klant en gemaild. Punten die dan nog open staan, komen erin als voorbehoud en lopen verder. Een beheerder kan ook eerder definitief opleveren.

## 1.76.0 — 2026-11-17 (script 068 uitvoeren, nieuw drive/Code.gs online zetten, pushen)

**Meer- en minderwerk naar de aannemer.** Bij een meer-/minwerkvoorstel kies je verplicht de aannemer(s) die het uitvoeren, ook als er maar één op het project staat. Een andere aannemer of een nieuwe externe partij voeg je in hetzelfde venster toe; die wordt aannemer op het project.
**Bevestiging in pdf.** Keurt de klant goed, dan maakt het Planbord automatisch een bevestiging zonder prijzen. Daarin staan de posten met hoeveelheden, de goedkeuring van de klant (naam, login, tijdstip, IP-adres, browser, opmerking), voor wie ze bestemd is en een controlecode (SHA-256). Ze komt in Documenten/Meerwerk, wordt gedeeld in het aannemersportaal en per mail verstuurd met de pdf in bijlage.
**Ontvangen.** In het aannemersportaal staat het goedgekeurde werk bovenaan het project, met de knop **Ontvangen**. Naam, login, tijdstip en IP-adres worden bewaard en zijn achteraf niet te wijzigen. In het Planbord zie je per aannemer of hij wacht op de klant, gemeld is of het ontvangen heeft. Ook na de goedkeuring kan je nog een aannemer toevoegen; die krijgt de pdf dan meteen.
**Bij elke goedkeuring** bewaart de databank voortaan ook het IP-adres en de browser van de klant (script 068).
**Hersteld.** Bij de getekende pdf van een overeenkomst kon het Planbord denken dat een ander Planbord er al mee bezig was, waardoor de pdf niet automatisch gemaakt werd.

## 1.75.0 — 2026-11-17 (enkel pushen)

**Projecten: standaard enkel "In offerte" en "Lopend".** Bovenaan het tabblad Projecten staan nu vinkjes per status (In offerte, Lopend, On hold, Afgerond, Verloren), met het aantal projecten erbij.
- Vink een status aan om die projecten ook te tonen. Het Planbord onthoudt je keuze op dit toestel, en **standaard** zet het terug.
- Een afgerond of verloren project open je nog altijd via Zoeken.
- Opgelost: de filter "Te laat" bij Taken maakte de lijst van Projecten soms leeg.

## 1.74.2 — 2026-11-17 (enkel pushen)

**Projectpagina: "Geld" heet nu "Financieel".** De vijf groepen bovenaan een project zijn Werk, Ontwerp, Financieel, Werf en Dossier. Klanten kijken soms mee, en "Financieel" leest minder direct.

## 1.74.1 — 2026-11-17 (enkel nieuw drive/Code.gs online zetten; geen databasescript; de versie van het Planbord blijft 1.74.0)

**Geen uitnodigingsmails meer bij afspraken.** In 1.74 zette het Drive-script de collega's als gast via Google Agenda (CalendarApp), en Google stuurde hen daardoor een uitnodigingsmail. Nu loopt alles via de Calendar-API met "geen meldingen": aanmaken, wijzigen, gasten toevoegen of weghalen en verwijderen gebeuren zonder één mail. De afspraak staat gewoon in ieders agenda.
- Gasten die je zelf in Google Agenda toevoegde, blijven staan, met hun antwoord.
- Staat de Google Calendar API nog niet aan voor het script, dan staat de afspraak wel in de BROS-agenda en meldt het Planbord hoe je ze aanzet (scripteditor › Services › Google Calendar API). Er gaat dan nooit een mail naar de collega's.

## 1.74.0 — 2026-11-17 (script 067 uitvoeren, nieuw drive/Code.gs online zetten, pushen)

**Afspraak met meerdere mensen van BROS.** In het taakformulier staat bij "Afspraak ter plaatse" nu **Ook mee van BROS**: vink de collega's aan die mee naar de klant gaan.
- **Google Agenda:** het agenda-item krijgt ieders initialen ("PB + NDK/Klant, onderwerp"), en iedereen die meegaat (ook de verantwoordelijke) staat erop als gast. Zo staat de afspraak in ieders eigen Google Agenda, zonder aparte uitnodigingsmail. Wie je uitvinkt, verdwijnt er weer van. Gasten die je zelf in Google Agenda toevoegde, blijven staan.
- **In het Planbord:** de afspraak staat ook in de weekagenda bij Uren van elke collega die meegaat (met **✓ Uren** voor hun eigen uren), bij Mijn werk en in Wacht op jou. In de takenlijsten toont het afspraaklabel "+1", "+2" … met de namen erbij.
- **Klantmail:** die noemt iedereen die komt ("Afspraak met Phil en Noa (BROS)").
- **Weekend in Uren:** valt een afspraak uit de Google Agenda in het weekend, dan toont de weekagenda nu vanzelf het weekend.

## 1.73.0 — 2026-11-16 (scripts 064, 065 en 066 uitvoeren, nieuw drive/Code.gs online zetten, pushen; geen update van de Mac mini nodig)

**Mijn werk.** Nieuw hoofdtabblad met één lijst per persoon voor alles wat op je wacht, uit alle projecten en gesorteerd op datum. Het bevat taken, to-do's (met hun open punten), werfpunten en afspraken, plus keuzes, vragen van klanten en meerwerkaanvragen op projecten waar je lead bent. De lijst is gegroepeerd in Te laat, Deze week, Volgende week, Later en Zonder datum, en je kunt filteren per soort. Beheer kan het werk van een collega bekijken. Op de gsm staat Mijn werk in de balk onderaan; Taken staat daar onder Meer. "Wacht op jou" blijft het korte lijstje voor vandaag en morgen.
**Afspraken uit de Google Agenda in Uren.** De weekagenda toont ook afspraken uit de BROS-agenda die niet via het Planbord gemaakt zijn, grijs met 🗓. Ze verschijnen bij wie ze horen: een deelnemer, of de initialen vooraan in de titel ("PB/ …"). **✓ Uren…** opent het urenformulier met de tijden en de titel al ingevuld. **✕** verbergt een afspraak (bewaard in de databank). Privé-afspraken tonen enkel "Bezet". Dit vraagt het nieuwe Drive-script.
**Rechtstreeks factureren in Yuki (proefmodus).** Bij een vordering die Klaar voor Yuki staat, verschijnt **Naar Yuki…**. Zolang het Drive-script geen `YUKI_FACTUUR_ADMIN_ID` heeft, gaat er niets naar Yuki: je ziet enkel wat Yuki zou krijgen, met de regels per btw-tarief, de klant, de vervaldag en de waarschuwingen. Vul eerst het id van een proefadministratie in, en de btw-codes `YUKI_BTW_6` en `YUKI_BTW_21`. Daarna komt de factuur in Yuki bij **Te verzenden**: geen mail aan de klant, en je verwerkt ze zelf. Het script controleert dat het bedrag exact het vastgezette bedrag is, en stuurt een vordering hooguit één keer door (script 066).
**Opgeruimd.** De code voor databanken ouder dan script 063 is weg (±160 controles minder). Een te oude databank krijgt een duidelijke melding in plaats van halve schermen.
**Beheer.**
- `deploy/versie.sh` zet de versie in één keer overal (APP_VERSION, alle ?v=, version.json).
- `deploy/online-zetten.sh` voert na jouw akkoord de openstaande databasescripts uit en zet het Drive-script online met clasp (zie deploy/LEESMIJ.md).
- `verwerker/HERSTARTEN.md` en `verwerker/herstart-controle.sh` regelen dat de Mac mini na een stroomonderbreking vanzelf terug opstart.
- `openbareLinksOpruimen()` (Drive-script) kijkt 25 bestanden tegelijk na in plaats van één per één, onthoudt waar het was en gaat vanzelf verder (elke minuut een ronde) tot alles nagekeken is. Vroeger begon elke run opnieuw bij de eerste 300 bestanden en raakte het nooit verder.

## 1.72.0 — 2026-11-16 (script 065)

**Sneller laden, minder verkeer bij Supabase.**
- Elke wijziging laat nu een korte regel na in een logboek (script 065): welke tabel, welke rij, zonder inhoud. Het Planbord luistert nog maar op **één** live-verbinding in plaats van ±60.
- Na een pauze (laptop dicht, ander tabblad) haalt het Planbord enkel op wat sindsdien veranderde, in plaats van de volledige databank. Dat gebeurt al na 30 seconden weg.
- De zware tabellen (documenten, verslagpunten, renders, werffoto's …) komen pas ná het eerste scherm binnen. Overzicht, Mijn werk, Taken, Planning en Uren staan er meteen; de andere schermen tonen heel even "Laden…".

**Modules bij gebruik.** De tekenmodule met Plan2CAD, Renders en de Excel-import en -export laden pas wanneer je ze opent, of stil enkele seconden na het opstarten. app.js is opgesplitst: meetstaat.js, werf.js en facturatie.js, met ongewijzigde code.

## 1.71.0 — 2026-11-16 (nieuw drive/Code.gs online zetten + eenmalig instellingenBewaren en openbareLinksOpruimen; pushen)

**Navigatie.**
- Het hoofdmenu bevat Overzicht, Projecten, Facturen, Taken, Planning en Uren, met **Meer ▾** voor Contacten, Notities, Voorstellen en Rapporten.
- Op de gsm staat een vaste balk onderaan.
- Een project heeft 5 groepen (Werk, Ontwerp, Geld, Werf, Dossier) met hun tabbladen; elke groep onthoudt het laatst gebruikte tabblad.
- De projectkop is compact en toont enkel wat ingevuld is.
- Lange uitleg in panelen staat achter een ⓘ. Bij Instellingen › Weergave zet je de uitleg altijd open.

**Documenten via het portaal.** Klanten en aannemers openen een pdf of beeld enkel nog na login, via het Drive-script, en niet meer via een openbare Drive-link. Een doorgestuurde link opent dus niets meer. Nieuwe factuur-pdf's krijgen geen openbare link meer (`DOCUMENTEN_PRIVE`). Met `openbareLinksProef()` en daarna `openbareLinksOpruimen()` sluit je de bestaande links.

**Eén Drive-script.** De 5 vaste waarden (mappen, Supabase-URL en -sleutel, bot-e-mail) staan in de scripteigenschappen: voer één keer `instellingenBewaren()` uit. Daarna volstaat drive/Code.gs uit de repository.

## 1.70.0 — 2026-11-16 (script 064)

**Klaar voor Yuki.** Een vordering op Op te maken kun je vastzetten. Het bedrag en de btw liggen dan vast, ook als de meetstaat nadien wijzigt. Zo is het bedrag in Yuki altijd exact hetzelfde en koppelt het script de factuur automatisch. **Kopiëren voor Yuki** zet de klant, de omschrijving en de bedragen per btw-tarief op het klembord. **Losmaken** zet de vordering terug.
**Gezien, Later en "niet gewerkt"** staan in de databank in plaats van in de browser, dus hetzelfde op laptop en gsm (script 064).
**Projecten zonder Drive-map.** Bij Instellingen staat een lijst met één knop per project, en Wacht op jou meldt ze.
**Rustiger beeld.**
- De tellers zijn rond en cijfers staan in het gewone lettertype.
- Knoppen lopen niet meer over twee regels.
- Het Overzicht toont tegels voor jezelf (met het team eronder) en enkel projecten met uren of planning.

**Tests in de repository.** In de map `tests/` staan ±280 controles; GitHub voert ze uit bij elke push (`.github/workflows/tests.yml`).

## 1.69.0 — 2026-11-16 (enkel pushen; geen databasescript, geen nieuw Drive-script, geen update van de Mac mini)

**Uren als weekagenda.** Het tabblad Uren toont nu je week als agenda (ma–vr, 7–19 u, ruimer als er iets buiten valt; weekend op vraag). Je ziet meteen wat al ingegeven is: elke registratie is een blok in de kleur van het project, met per dag het totaal en een balkje tegenover je dagdoel. **Slepen over een leeg vak** = nieuwe registratie voor dat tijdvak (het formulier staat klaar met datum, van, tot, uren en het project waar je laatst op werkte); één klik = één uur. **Een blok slepen** = verplaatsen (ook naar een andere dag), **de onderrand slepen** = langer of korter, **klikken** = bewerken. Uren zonder tijdstip staan als kaartje boven de dag. Op een gsm: tikken = één uur, de agenda scrolt opzij.
**Afspraken staan er al in.** Afspraken uit het Planbord (taken met een afspraak) staan met stippellijn in de week van wie verantwoordelijk is. Is de afspraak voorbij: **✓ Uren** boekt ze in één klik (project, taak, datum en van–tot; zonder einduur één uur), **Aanpassen…** als het anders liep, **✕** als je niet ging. Meerdere tegelijk: "Alle … boeken zoals gepland". Afspraken zonder uren in vorige weken staan bovenaan als link, en in **Wacht op jou** (laatste 4 weken).
**Team.** Weergave **Team**: per medewerker en per dag de uren, met een kleurbalk per project, het weektotaal en hoeveel afspraken nog geen uren hebben; een rode 0 = werkdag zonder uren. Klik op een cel om die week te openen. Iedereen kan de week van een collega bekijken (alleen lezen); invullen enkel voor jezelf — beheer ook voor anderen. **Lijst** is de vroegere tabel (met Exporteren).

## 1.68.0 — 2026-11-16 (script 063 uitvoeren + pushen; geen nieuw Drive-script, geen update van de Mac mini)

**Eigen beelden in de A3-presentatie.** Bij Renders van een project staat een nieuw blok **Eigen beelden**: voeg zelf beelden toe — renders uit een ander programma (Enscape, Twinmotion, SketchUp …), foto's of referenties — met eventueel een ruimte. Ook rechtstreeks in het venster **A3-presentatie** (+ Beelden toevoegen): ze worden meteen aangevinkt en achteraan toegevoegd, en je kiest de volgorde zoals bij de renders (de nummering loopt door; de eerste drie vormen de cover). Met **Stalenborden per ruimte** komen eigen beelden met een ruimte bij het stalenbord van die ruimte. Er wordt niets gegenereerd of aangerekend. PNG, JPEG en WebP tot 48 MB; andere formaten die de browser kan openen (bv. HEIC van een iPhone in Safari) worden omgezet naar JPEG. Per beeld: volledig scherm, naam/ruimte aanpassen, downloaden, verwijderen (niet zolang het in een presentatie zit die nog gemaakt wordt). De A3-presentatie kan nu ook met enkel eigen beelden.

## 1.67.0 — 2026-11-16 (nieuw drive/Code.gs online zetten + pushen; geen databasescript, geen update van de Mac mini)

**Facturen koppelen zonder typwerk.** Facturen › Yuki-koppeling stelt per Yuki-factuur zelf het project en de vordering voor, en zegt hoe zeker dat is: **✓ Zeker** (project herkend via projectnummer, klantnaam of het script, en het bedrag klopt), **Voorstel op bedrag** (klant niet herkend, maar maar één vordering in alle projecten heeft precies dit bedrag — kijk de klant na), **bedrag wijkt af** (de enige open vordering van het project) of **controleer** (de vordering werd pas lang na de factuur aangemaakt). Nakijken en op **Koppelen** klikken; niets in te vullen. Met **Alle zekere koppelen** gaan alle zekere voorstellen in één keer (één bevestiging met de volledige lijst).
**Veiliger delen.** Een pdf die het script verdacht vond (ander nummer of andere rekening in de pdf) wordt bij het koppelen niet meer automatisch gedeeld: ze komt bij "de pdf wacht op één klik" met de reden erbij.
**Projecten zonder Drive-map.** Een factuur-pdf ging tot nu verloren als het project geen Drive-map had ("aangevuld zonder pdf (project heeft geen Drive-map)"). Nu koppelt het script zelf een bestaande map in PROJECTEN met precies de naam van het project (nooit bij twijfel: twee mappen die erop lijken, of een map die al bij een ander project hoort). Is er geen map, dan wacht de pdf in het Planbord en zet **Map koppelen of aanmaken en pdf delen** alles in één klik goed (map uit het sjabloon, pdf in Documenten/Facturen, gedeeld met de klant). Ook bij Pdf opladen.
**Het script probeert elke werkdag opnieuw.** Wat nog openstaat, wordt elke werkdag opnieuw gekoppeld met dezelfde strenge regels als bij ontvangst (bv. als je de vordering pas na de factuur maakte) — enkel als het project herkend werd of het factuurnummer al bij een vordering staat. Wachtende pdf's gaan alsnog naar de klant als het project intussen een map heeft én de pdf zelf het factuurnummer vermeldt en geen andere rekening.
**Al lang "Op te maken".** De Yuki-koppeling toont vorderingen die al meer dan een week op Op te maken staan, met een knop naar de Yuki-factuur van dat project als die er is, en uitleg hoe je oude Yuki-mails opnieuw laat aanbieden (label weghalen in archief@bros.be en eventueel `archiefInhalen`).
**Overzichtsmail en Wacht op jou.** De dagelijkse mail "Facturen opvolgen" zegt bovenaan hoeveel facturen op één klik wachten, met een link die meteen Facturen › Yuki-koppeling opent (`#aankoop-yuki`); een vordering op Op te maken noemt de klaarstaande Yuki-factuur van dat project. Wat al met één klik kan, staat niet meer als losse melding in de mail. Ook "Wacht op jou" toont de wachtende facturen (beheer).

## 1.66.1 — 2026-11-15 (enkel pushen; geen script, geen nieuw Drive-script)

**Overzicht: "Wacht op jou" duidelijker.** "Wacht op jou" toont bewust enkel wat nu een actie vraagt: je te late taken en wat vandaag of de volgende werkdag valt. Had je verder alleen taken met een latere deadline, dan stond er "Niets wacht op jou — geen te late taken", wat las alsof je geen deadlines had. Nu staat er "Niets te laat en niets voor vandaag of morgen", met je **eerstvolgende deadline** (klik opent de taak) en hoeveel open taken je op je naam hebt (en hoeveel daarvan zonder deadline), met een link naar **Mijn volgende taken**. Dat blok toont nu ook "10 van N" als er meer dan tien zijn.

## 1.66.0 — 2026-11-13 (script 062 uitvoeren, nieuw drive/Code.gs online zetten, pushen; geen update van de Mac mini)

**Klantenportaal: meetstaat en facturatie aan elkaar gekoppeld.** In de meetstaat staat per post een kolom **Gefactureerd**: hoeveel van die post al gefactureerd is (cumulatief) en in welke facturen (Voorschot, #1, #2 …; een klik opent Facturatie). Bovenaan staat ook het totaal gefactureerd. In Facturatie zie je bij een betaalde factuur de betaaldatum.
**Bankdossier voor een verbouwlening.** Bij elke factuur maakt **⤓ Voor de bank** één pdf: de vorderingsstaat (per onderdeel de basis volgens de meetstaat, wat eerder gefactureerd is, wat deze factuur dekt, het cumulatief en wat nog rest; bij facturen per post ook de posten), met de partijen (bouwheer, werfadres, BROS met btw-nummer, projectverantwoordelijke), de factuurbedragen en de status, en een **verklaring** van BROS dat de gefactureerde werken uitgevoerd zijn (bij een voorschot: dat het een voorschot is), met naam en datum — gevolgd door de factuur-pdf zelf. **⤓ Volledig bankdossier** zet een overzicht (kerncijfers, alle facturen, betaald/te betalen) en daarna alle vorderingsstaten met hun facturen in één pdf. **⤓ Excel** geeft dezelfde cijfers: overzicht, facturen, per post wat in welke factuur zat, en per onderdeel. Bedrijfsnaam, adres en btw-nummer van BROS vul je in bij Instellingen › Klantenportaal.
**Planbord: Facturen › Yuki-koppeling.** Elke factuur die het Drive-script uit Yuki leest, wordt bewaard. Wat niet automatisch gekoppeld raakte (geen of meerdere passende vorderingen, bedrag wijkt af, handtekening van Yuki niet bevestigd), staat hier als melding: kies project en vordering (het Planbord stelt voor wat past en toont het verschil met het berekende bedrag) en **Koppelen** — de factuur krijgt nummer, datum, bedrag (dat van Yuki), btw, mededeling en vervaldag, en de pdf (die intussen wacht in PROJECTEN/_Yuki facturen te koppelen) gaat naar Documenten/Facturen van het project en wordt gedeeld met de klant. Ook gemeld: gekoppelde facturen waarvan de pdf niet automatisch gedeeld werd (**Pdf delen** na controle), verstuurde facturen zonder factuurnummer en facturen zonder pdf (**Pdf opladen**). Een factuur die bij geen vordering hoort (bv. een creditnota) kan je **negeren**. De badge op Facturen telt mee.

## 1.65.0 — 2026-11-09 (script 061 uitvoeren + pushen; geen nieuw Drive-script, geen update van de Mac mini)

**Goedgekeurde meetstaat ligt vast.** Een post die de klant goedkeurde met de akkoord-knop in het portaal (offerte, meerwerkvoorstel, overeenkomst of keuze) kan niet meer gewijzigd of verwijderd worden: omschrijving, locatie, hoeveelheid, eenheid, btw, status, nummer en klantprijs liggen vast — ook rechtstreeks in de databank. In de meetstaat staat zo'n post grijs met **🔒 Akkoord**. Wat intern is, blijft vrij: een andere kostprijs (de marge wordt herrekend zodat de klantprijs exact blijft), vakman, bestellen en leveren, leverancier, interne opmerking en de volgorde. Een andere standaardmarge van een lot verandert de klantprijs van goedgekeurde posten niet meer.
**Wijzigen via meer- en minwerk.** Met de knop **±** op een goedgekeurde post kies je: andere hoeveelheid, schrappen of vervangen. Het Planbord maakt zelf de meer- of minwerkpost voor het verschil, met dezelfde klantprijs en de vermelding "↳ minwerk op post 3.12"; onder de hoeveelheid zie je hoeveel er na de wijzigingen overblijft. Leg ze daarna voor als meerwerkvoorstel.
Is de offerte goedgekeurd, dan worden nieuwe posten (ook uit de bibliotheek of een Excel-import) automatisch meerwerk en kan je enkel nog een meerwerkvoorstel voorleggen. In een lot met goedgekeurde posten blijven de nummers staan als je de volgorde wijzigt.
Keurt de klant een offerte goed, dan worden andere open offertevoorstellen van dat project ingetrokken. Ook prijsvragen en aannemersprijzen veranderen de klantprijs van een goedgekeurde post niet meer.
Posten die met de hand op Akkoord staan (bv. geïmporteerde meetstaten), blijven aanpasbaar zoals voorheen. Terug kan enkel door het goedgekeurde voorstel te annuleren (beheer, met reden) of een keuze te heropenen (keuze en keuzepost in één keer).

## 1.64.0 — 2026-11-04 (script 060 uitvoeren + pushen; geen nieuw Drive-script, geen update van de Mac mini)

**De projectfase volgt het werk.** De fase die de klant in het portaal ziet ("Je project zit in stap …"), schuift nu vanzelf vooruit: naar de verste fase met een taak van BROS die bezig of klaar is (taken van de klant of een aannemer tellen niet), en minstens naar *Opmeting* zodra de overeenkomst goedgekeurd is en naar *Bespreking voorontwerp* zodra de eerste ontwerpronde gepubliceerd is. Nooit achteruit. Na het afvinken meldt het Planbord "fase → … — de klant ziet nu stap …".
In de projectfiche staat onder *Fase* nu **Klant ziet: stap … · …**, met waarom (bv. *automatisch: taak „3D-model klaar voor VR” klaar*), *zelf gekozen* of *🔒 vastgezet*. In *Bewerken* kan je de fase nog altijd zelf kiezen en **vastzetten**; een lagere fase kiezen zet ze automatisch vast. Elke wijziging komt in een logboek.
Bij het uitvoeren van script 060 krijgen alle projecten meteen hun berekende fase (verloren projecten en het interne project niet).
Portalen: de stappen zijn genummerd volgens hun plaats in de lijst (1 … 8) in plaats van het interne fasenummer (geen "stap 15" meer); de AI-assistent ook, na het opnieuw deployen van `supabase/functions/assistent/index.ts` (optioneel). Een project in een niet-actieve fase verliest die fase niet meer bij het bewaren van het projectformulier.

## 1.63.1 — 2026-11-04 (geen databasescript, enkel pushen)

Ontwerp, klantenportaal: in een grote pdf-presentatie kon de klant enkel op pagina 1 een opmerking zetten. Een tik of klik opent het opmerkingenvak nu meteen op de juiste plek van elke pagina, zonder de presentatie opnieuw op te bouwen; de pagina's houden hun hoogte (ook terwijl ze nog laden) en een getekende pagina wordt hergebruikt in plaats van opnieuw getekend. Op een iPhone of iPad werkt het tikken op het ontwerp nu ook overal. Hetzelfde voor de weergave in het Planbord.

## 1.63.0 — 2026-11-04 (script 059 + nieuw drive/Code.gs online zetten; geen update van de Mac mini nodig)

**Ontwerptraject met klantenfeedback.** Nieuw tabblad **Ontwerp** op de projectfiche en in het klantenportaal, los van het dossier. Na elk ontwerpgesprek maak je een ronde (V1, V2, …) met een verslag voor de klant, een interne notitie, open vragen, een datum tegen wanneer je feedback vraagt en de documenten: een A3-presentatie of renders uit Renders, of pdf's en beelden van je computer. Het Planbord bewaart een vaste kopie (opslag `ontwerp`), dus de chronologie blijft kloppen, ook als het origineel later wijzigt; na publiceren liggen de documenten vast (nieuwe documenten = nieuwe ronde). **Publiceren** zet de ronde in het portaal en mailt de klant.
In het portaal tikt de klant op een plek in een beeld of pdf-pagina en schrijft zijn opmerking (**speld**); hij beantwoordt de vragen, geeft algemene opmerkingen en verstuurt alles in één keer naar BROS. Tot hij verstuurt, ziet enkel hij zijn opmerkingen. Daarna kan hij de ronde **bevestigen** als basis om verder te werken (naam + vinkje; geen prijsakkoord). BROS antwoordt per punt (aangepast / niet mogelijk / afspraak / genoteerd) en voegt eigen afspraken en ontwerpwijzigingen toe; de volgende ronde opent in het portaal met "Wat we aanpasten na je feedback". Alle afspraken staan chronologisch onder **Gemaakte afspraken**. De verstuurde feedback wordt automatisch één to-do voor de projectlead ("Feedback ontwerp V2 verwerken"), met elk punt in de checklist, en BROS krijgt een mail.
**Budgetkompas** (excl. btw): per project een richtbudget en eventueel de budgetgrens van de klant (Ontwerp › Budget instellen, ook of de klant het ziet). Na een goedgekeurde offerte telt die offerte als basis. Vastgelegd: goedgekeurde meer-/minwerkvoorstellen, gemaakte keuzes en ontwerpbeslissingen met akkoord. Open: de indicatieve impact (vork) die BROS bij een feedbackpunt of ontwerpwijziging invult, open keuzes en open meerwerkvoorstellen. Een meter toont basis, vastgelegd, de open band en de budgetgrens; het **verloop** toont welke beslissing het budget op welke dag veranderde. In het portaal (tabblad **Budget**) kan de klant **"wat als"** uitproberen (punten aan/uit, een optie van een open keuze) en bij een indicatieve wijziging aangeven "graag doorvoeren" of "liever niet". Feedback die waarschijnlijk iets kost of bespaart ("extra lade", "andere houtsoort", "weglaten" …) krijgt in het Planbord het label **€? mogelijk budgetimpact**. Niets wijzigt vanzelf de meetstaat: bindend wordt het via de bestaande keuzes en de akkoord-knop; een keuze die later in een goedgekeurd meerwerkvoorstel zit, telt niet dubbel.
**To-do's per verantwoordelijke.** De actiepunten van een notitie of vergadering worden niet langer elk een aparte taak: per verantwoordelijke (teamlid, klant of aannemer) komt er één taak "To do's · <verslag>" met de punten als checklist (☑ 2/5 in de takenlijsten). Alle punten af = taak klaar; de taak afvinken = alle open punten af; terug open zetten gaat per punt. De einddatum is de vroegste open deadline. Een groot punt maak je met **Losmaken** een aparte taak. In een vergadering wordt een bevestigd actiepunt met **✓ To do** een punt in de to-do van de verantwoordelijke (**Aparte taak** kan nog); onder het verslag staan de to-do's per persoon. **📝 Verslag maken in Notities** maakt van een gecontroleerde vergadering één notitie (samenvatting, besproken, beslissingen, open vragen) met de to-do's eraan. Klant en aannemer vinken hun eigen punten af in hun portaal. Bestaande taken blijven zoals ze zijn.

## 1.62.0 — 2026-10-29 (script 058 + verwerker/ opnieuw installeren op de Mac mini; geen nieuw Drive-script)

Renders: **nieuwste beeldmodel en een geoptimaliseerde prompt, zoals in ChatGPT**.
Beeldmodel: standaard **gpt-image-2.5-sunburst** (GPT Image 2.5 van OpenAI, september 2026, het model voor precieze bewerkingen); script 058 zet het model om als het nog op gpt-image-2 stond (een bewust ander gekozen model blijft). *gpt-image-2.5-flare* (sneller) kan in Instellingen › Renders. Nieuwe kwaliteiten **Zeer hoog** en **Maximaal** (enkel met 2.5, duurder en trager) en een lange zijde van **3072 px**; de verwerker houdt het formaat binnen de grenzen van het model (veelvoud van 16, max. 3840 px, max. 3:1).
**Prompt telkens optimaliseren** (standaard aan): de Mac mini stuurt de opdracht via de Responses API van OpenAI. Een taalmodel (standaard gpt-5.5; gpt-6-astra kan ook) bekijkt eerst het ontwerp, de vorige versie en de referenties — elk beeld met zijn rol — en herschrijft de BROS-opdracht tot een precieze beeldopdracht met de elementen die het effectief ziet (openingen, kasten, armaturen met hun ophanghoogte, decoratie), en maakt daarna in dezelfde aanvraag het beeld. Alle regels van 1.61 (rollen, behoud van geometrie, licht, correcties, context) blijven de basis. Nog altijd één betaalde aanvraag per render (iets meer verbruik voor het taalmodel), nooit automatisch herhaald. De geoptimaliseerde prompt is per versie te lezen onder **Openen › Geoptimaliseerde prompt**. Stalenborden blijven rechtstreeks naar het beeldmodel gaan. De keuze (optimaliseren en promptmodel) wordt bij de aanvraag vastgelegd: een latere wijziging in Instellingen verandert een bevestigde opdracht niet, en opdrachten die al in de wachtrij stonden, blijven zonder optimalisatie. Het taalmodel mag het beeldmodel hoogstens één keer aanroepen.
Fouten: antwoordt OpenAI volledig maar zonder het beeldmodel aan te roepen (enkel tekst), dan wordt de render *Mislukt* met de reden; een onbekend model geeft een duidelijke melding. Een time-out, serverfout of onvolledig antwoord blijft *Controle nodig* zonder herhaling. De gebruikte prompt wordt al vóór de aanvraag bewaard, dus ook bij een mislukte render. Een kwaliteit die het model niet kent, wordt geweigerd vóór er iets betaald wordt. Verwerker 1.62.0 (een oudere verwerker blijft werken, zonder optimalisatie).

## 1.61.1 — 2026-10-28 (geen databasescript; nieuw drive/Code.gs online zetten)

Aannemersportaal, prijsaanvragen: een aannemer dacht dat alles ingevuld was en bleef herinneringen krijgen. Bij prijsvragen met een richtprijs staan de velden al ingevuld met het voorstel van BROS, waardoor het portaal "125 van 125 posten ingevuld" toonde terwijl er nog niet ingediend was (en enkel indienen stopt de herinneringen). Nu: status "Nog niet ingediend" (rood in het overzicht), knop "Nakijken en indienen", bovenaan elke open aanvraag een duidelijke melding met de knop **Prijsopgave indienen** (naast die onderaan), en "nog in te dienen" in Te doen en het projectoverzicht. De herinneringsmail zegt nu ook: staan je prijzen al ingevuld, klik dan op Prijsopgave indienen. De mail aan de projectlead na de laatste herinnering vermeldt dat de prijzen mogelijk ingevuld maar niet ingediend zijn.

## 1.61.0 — 2026-10-27 (script 057 + verwerker/ opnieuw installeren op de Mac mini; geen nieuw Drive-script)

Renders: **per ruimte en standpunt, met volledige beeldhistoriek**, en ontwerpgetrouwer renderen.
Structuur project → ruimte → standpunt → versies. Per ruimte één overzicht met de materiaalafspraken, het buitenzicht (werfadres, verdieping, zijde, kijkrichting, vastgelegde achtergronden), het stalenbord en één kaart per standpunt met de hoofdversie en het aantal versies. Een correctie is een nieuwe versie binnen hetzelfde standpunt — ook vanaf een oudere versie (de vertakking blijft zichtbaar, bv. "v4 ← v1"); een nieuw ontwerpbeeld is een nieuw standpunt. **Openen** toont het oorspronkelijke ontwerp en alle versies met datum, instructie, gebruikte referenties, geldende afspraken en correcties, status en de versie waarop een correctie gebaseerd was; vergelijken op volledig scherm met het ontwerp of met de vorige versie. Hoofdversie, presentatieversie en goedkeuring zijn drie aparte keuzes; een mislukte aanvraag maakt geen versie en verdringt niets. Ruimtes hebben een vaste id: hernoemen (Ruimte-instellingen) houdt alle standpunten, versies, afspraken en stalenborden gekoppeld.
Ontwerpgetrouwheid: elk invoerbeeld krijgt een expliciete rol. Nieuw standpunt: het ontwerp is de geometrische hoofdbron. Correctie: de gekozen versie is het bewerkingsdoel en het oorspronkelijke ontwerp gaat apart mee als geometrische referentie; geen sfeerbeelden, de belichting blijft. Sfeerbeelden sturen enkel licht en sfeer; achtergrondreferenties enkel het buitenzicht (per gevel of raamgroep, dezelfde omgeving in alle standpunten en correcties van de ruimte). De instructie houdt camera, uitsnede, perspectief, openingen, vaste inrichting, armaturen (vorm, aantal, plaats, oriëntatie, ophanghoogte), decoratie en alle eerdere correcties vast; een wit vlak is geen raam, schaduw of perspectief is geen ander materiaal, een materiaalcorrectie verandert geen vormen. Per standpunt een **controlelijst** (openingen, wandvlakken, dakhellingen, kasten, schabben, meubels, armaturen, decoratie) en de **geldende correcties**; enkel bevestigde punten gaan als vaste regel mee.
Licht: nieuwe renders standaard helder en natuurlijk met zachte schaduwen, met behoud van materiaal- en verftinten (geen uitgebleekte ramen, geen oranje filter, geen extra lampen of ramen); lichtvoorkeur per ruimte. Context: het werfadres uit het project gaat mee, maar wordt nooit gebruikt om gevels of een tuin te verzinnen; zonder vastgelegde achtergrond blijft het buitenzicht neutraal en toont de ruimte wat ontbreekt.
**Automatische controle** (Instellingen › Renders, standaard aan): na elke render vergelijkt de Mac mini het resultaat met het ontwerp (en bij een correctie met de vorige versie) via Claude en markeert vermoede afwijkingen als "Controle nodig" — een hulpmiddel, geen garantie, klein verbruik bij Anthropic, nooit een automatische herstelronde. Bij een eerste render stelt ze een controlelijst voor (onbevestigd).
Historiek hersteld (migratie in script 057, niets verwijderd): ruimtes uit de bestaande namen, standpunten en versiereeksen uit de opdrachten (bron → resultaat, niet op bestandsnaam); hoofdversie = nieuwste goedgekeurde versie, presentatieversie = de versie uit de laatste presentatie; goedkeuringen en Drive-links blijven. Onzekere gevallen (render naar een andere ruimte verhuisd, hetzelfde ontwerp twee keer opgeladen, render zonder opdracht) staan onder **Nakijken**: bevestigen, verplaatsen, samenvoegen, koppelen of losmaken.
A3-presentatie: standaard per standpunt de presentatie- (of hoofd)versie, per ruimte; "Alle versies tonen" voor oudere versies. Cover en paginaopmaak ongewijzigd. Stalenborden: voorstel van referenties = de gekozen versies van de ruimte; "mogelijk verouderd" ook als de gekozen render van een standpunt wijzigt.
Kosten: zelfde toestemming, daglimiet, aanvraagnummer en "nooit automatisch opnieuw betalen". Een verwerkingscomputer ouder dan 1.61 neemt geen nieuwe standpunt-aanvragen (ze blijven in de wachtrij, niets betaald). Verwerker 1.61.0. Een herstelde onbewaarde invoer zet het toestemmingsvinkje niet meer terug.

## 1.60.1 — 2026-10-26 (geen databasescript, enkel pushen)

Renders: **vergelijken op volledig scherm met zoom**. Klik op een render (of in Vergelijken op een beeld of op *⤢ Volledig scherm met zoom*) en ontwerp en render vullen het hele scherm. Naast elkaar loopt zoomen en verschuiven in beide beelden gelijk; brede renders komen automatisch boven elkaar als dat een groter beeld geeft. Verder: **Schuif** (ontwerp en render over elkaar met een versleepbare scheidingslijn) en één beeld tegelijk (spatie wisselt). Zoomen met het scrollwiel of trackpad (naar de cursor), knijpen op gsm/tablet, dubbelklik, de knoppen − / + / Passend / 100 % (1 beeldpixel = 1 schermpixel) of de toetsen + − 0 1; slepen verschuift; Esc sluit. Goedkeuren kan rechtstreeks vanuit dat scherm. Ook een stalenbord kan op volledig scherm met zoom.
Stalenborden: bij een ruimte zonder gekozen versie staat nu rechtstreeks de knop **Gebruiken in presentatie** (vroeger enkel via Bekijken).

## 1.60.0 — 2026-10-26 (script 056 + verwerker/ opnieuw installeren op de Mac mini; drive/Code.gs optioneel)

Renders: **stalenbord per ruimte**. In het tabblad Renders staat onder de renders *Stalenborden per ruimte*, met per ruimte **Stalenbord maken** (of *Bijwerken…*). Vóór het genereren controleer je de ruimtenaam, de referentiebeelden (voorstel op basis van de ruimte en de bestandsnaam — bv. "Freya 1.jpg" — en aanpasbaar; meerdere zichten van dezelfde ruimte horen in één stalenbord; de aangevinkte beelden kunnen meteen aan die ruimte gekoppeld worden) en een korte materialenlijst (voorstel uit de afspraken "Materiaal: details"). Optioneel aandachtspunten of correcties, die je ook als materiaalafspraak kunt bewaren. Het beeld is één fotorealistische foto van echte stalen — behang, hout, textiel, gelakte of geverfde panelen — op een tafel of bureau uit die ruimte, zonder collage, decoratie of tekst; enkel de bevestigde materialen, de afspraken en correcties gaan voor op kleuren uit de beelden, schaduw of perspectief wordt nooit een materiaal, bedrukt streepjesbehang blijft vlak behang, en nooit een verzonnen merk, productcode, hout- of steensoort. Afspraken blijven strikt per ruimte en per project.
Versies: bekijken, downloaden, goedkeuren, *Corrigeren…* (gerichte correctie op een versie) en *Bijwerken…*; eerdere versies blijven bewaard. Per ruimte kies je zelf de versie die in de presentatie komt. Wijzigen de afspraken, verdwijnt een referentiebeeld of komt er een nieuwere goedgekeurde render, dan staat er *mogelijk verouderd*; bijwerken start nooit vanzelf. Een render kan met *Ruimte…* aan een andere ruimte gekoppeld worden.
A3-presentatie: nieuwe optie **Stalenborden per ruimte opnemen** — cover ongewijzigd, daarna per ruimte eerst het gekozen stalenbord (ruimtenaam en legende in de typografie van de cover, tussen beeld en logo), dan de gekozen beelden van die ruimte. Zonder de optie is de presentatie exact zoals vroeger (pixelgetest). Een presentatie maken start nooit een beeldgeneratie. De huisstijl heeft geen paginanummers; het aantal pagina's telt automatisch.
Kosten: zelfde toestemming, daglimiet (renders en stalenborden samen), aanvraagnummer en "nooit automatisch opnieuw betalen" als bij renders. De databank geeft stalenborden enkel aan een verwerkingscomputer 1.60 of nieuwer; tot de Mac mini bijgewerkt is, blijven ze in de wachtrij.
Opslag: per versie het beeld, de referentiebeelden, de bevestigde materialen en een kopie van de afspraken; op Drive in Renders/<ruimte>, met ernaast een tekstbestand met die gegevens.
Verwerkingscomputer 1.60.0: stalenborden en het paginatype stalen in de presentatie. installeer.sh vraagt een nieuwe OpenAI-sleutel nu met verborgen invoer (plakken + Enter, geen klembord, geen limiet van 128 tekens) en controleert hem gratis bij OpenAI. Drive-script (optioneel): tekstbestanden toegelaten in Renders/.

## 1.59.1 — 2026-10-26 (enkel verwerker/installeer.sh)

Renders: de OpenAI-sleutel werd afgekapt opgeslagen ("Incorrect API key"). Het verborgen invoerveld van macOS (security … -w) neemt maximaal 128 tekens aan en een OpenAI-sleutel is langer. installeer.sh neemt de sleutel nu van het klembord (Copy in het OpenAI-dashboard), controleert dat hij met sk- begint en maakt het klembord daarna leeg. Er werd niets aangerekend: OpenAI weigerde de afgekapte sleutel vóór het renderen.

## 1.59.0 — 2026-10-26 (script 055 + nieuw drive/Code.gs + verwerker/ opnieuw installeren op de Mac mini)

Renders (BROS Render in het Planbord, script 055). Per project een tabblad **Renders** (naast Plannen): **Uploaden en renderen** — ruimte, één of meer ontwerpbeelden (PNG/JPEG/WebP), wat er moet gebeuren, optioneel max. 4 sfeerbeelden, kwaliteit, en een verplicht vinkje voor de betaalde beeldgeneratie. Elk beeld gaat meteen in de wachtrij; de verwerkingscomputer (Mac mini) doet de OpenAI-beeldbewerking en zet de render in het Planbord en in de projectmap › Renders/<ruimte> op Drive. Per render: vergelijken met het ontwerp, goedkeuren (menselijke beoordeling), downloaden, **Corrigeren…** (nieuwe render op basis van die render) en Opnieuw. **Sfeerbibliotheek** per project (enkel licht, contrast, kleurtemperatuur en sfeer — nooit vormen of materialen) en **Materiaalafspraken** per ruimte (of * voor het hele project); elke render bewaart een kopie van de afspraken die toen golden. **A3-presentatie** in de BROS-huisstijl (beige papier, vectorlogo, cover met drie stroken, klantnaam, ontwerpversie en datum; staand of liggend) zonder betaalde generatie, als pdf in het Planbord en in Renders/Presentaties. Instellingen › Renders (beheer): beeldmodel (standaard gpt-image-2), standaardkwaliteit, formaat (lange zijde 1536/2048/2560 px, verhouding van het ontwerp) en daglimiet voor het hele team.
Nooit dubbel betalen: elk beeld krijgt bij het kiezen een vast aanvraagnummer; dezelfde aanvraag opnieuw (bv. na een netwerkfout) geeft de bestaande opdracht terug, een andere inhoud met hetzelfde nummer wordt geweigerd. De daglimiet en het model worden in de databank bewaakt. Een render die al naar OpenAI vertrok en onderbroken werd (time-out, fout 5xx, herstart), wordt **Controle nodig** en nooit automatisch opnieuw verstuurd; een aantoonbare weigering (4xx) wordt Mislukt. Gaat er na de betaalde aanvraag iets mis met opladen, dan blijft het beeld op de Mac mini. De OpenAI-sleutel staat enkel in de sleutelhanger van de Mac mini; zonder sleutel blijven renders in de wachtrij. Enkel het team ziet renders (klanten en aannemers niet).
Verwerkingscomputer 1.59.0: renders en presentaties (na de plannen, vóór de opnames); installeer.sh vraagt de OpenAI-sleutel en kopieert het presentatieprogramma (verwerker/render/). Drive-script: actie 'render' (nieuwe versie online zetten).

## 1.58.1 — 2026-10-26 (enkel verwerker/installeer.sh)

Installatie op de Mac mini: stap 4 (Plan2CAD) stopte met "No matching distribution found for pymupdf==2.0". Het script maakte de Python-omgeving van Plan2CAD met de Python 3.9 van macOS, terwijl de vaste pakketversies Python 3.11 of nieuwer vragen. installeer.sh kiest nu zelf een Python ≥ 3.11 (de python@3.12 van Homebrew) en maakt een bestaande omgeving met een te oude Python opnieuw.

## 1.58.0 — 2026-10-26 (geen databasescript; verwerker/ opnieuw installeren op de Mac mini)

Vergaderingen: rechtstreeks opnemen met de microfoon, op de laptop én op de telefoon. In het tabblad Vergaderingen van een project staat de knop **● Opnemen**: onderwerp (standaard "Vergadering dd/mm"), het verplichte vinkje dat de deelnemers het weten, en de opname start meteen — de vergadering wordt aangemaakt met de datum en het uur van nu, jij als deelnemer en de projectlead als controleur (deelnemers en agenda vul je achteraf aan met Bewerken). In een vergadering zonder opname staat bovenaan "Rechtstreeks opnemen", met daaronder nog altijd "Of een bestaande opname opladen". Tijdens de opname: tijd, microfoonniveau, Pauze/Verder, ■ Stop & opladen en Weggooien, in een balk onderaan die blijft staan als je in het Planbord naar een ander scherm gaat. Bij het stoppen gaat de opname langs dezelfde weg als een opgeladen bestand naar de verwerkingscomputer. Veiligheid: elke 5 seconden gaat een stukje naar de opslag van het toestel — valt de verbinding weg, sluit de browser of mislukt het opladen, dan blijft de opname bewaard en verschijnt bij het volgende bezoek "Onafgewerkte opname op dit toestel" met Opnieuw opladen/Weggooien. Tijdens een opname of upload herlaadt het Planbord niet vanzelf bij een nieuwe versie, en vraagt de browser een bevestiging voor je het venster sluit. Op de telefoon blijft het scherm aan tijdens de opname (waar de browser dat toelaat); valt de microfoon weg (scherm vergrendeld, oproep), dan stopt de opname en wordt wat er al was opgeladen. Formaat: webm/opus (Chrome, Edge, Firefox, Android) of m4a (Safari, iPhone), ± 20 MB per uur. Verwerkingscomputer 1.58.0 (verwerker/bros_verwerker.py): een opname uit de browser heeft geen duur in de bestandskop — de verwerker bepaalt die nu door het geluid te decoderen (anders: "De opname is leeg of te kort"). Bijwerken op de Mac mini: verwerker/installeer.sh opnieuw uitvoeren.

## 1.57.2 — 2026-10-23 (enkel verwerker/ — installeer.sh opnieuw uitvoeren op de Mac mini)

Plannen omzetten: op de verwerkingscomputer mislukte elk plan met "AttributeError: 'Rect' object has no attribute 'get_area'". De Mac mini had bij de installatie een andere versie van PyMuPDF (de pdf-bibliotheek) gekregen dan de geteste, waarin die functie niet bestaat. Plan2CAD rekent die oppervlaktes nu zelf uit, en verwerker/plan2cad/requirements.txt legt de geteste versies vast (pymupdf 2.0, ezdxf 1.4.5, numpy 2.5.3, opencv 5.0.0.93), zodat de Mac mini precies dezelfde combinatie gebruikt. Verwerker 1.57.1: een fout in Plan2CAD zelf heet niet langer "bestand beschadigd, beveiligd of geen plan", en de controle toont de versies van die pakketten.

## 1.57.1 — 2026-10-23 (geen databasescript)

Werf: een vaststelling aan een lot koppelen lukte niet bij projecten waarvan de meetstaat (nog) niet in het Planbord staat. De keuzelijst Lot toonde enkel de loten uit de meetstaat van het project — zonder meetstaat bleef ze leeg, en in de werfmodus verdween het veld zelfs. Nu staan eerst de loten uit de meetstaat en daaronder alle andere loten, in het Planbord en in de werfmodus. In de werfmodus wist een bewerking ook niet langer een bestaand lot als het veld niet getoond wordt. De werfmodus op de smartphone haalt de nieuwe versie zelf op (eventueel één keer de app sluiten en opnieuw openen).

## 1.57.0 — 2026-10-23 (script 054 + nieuw drive/Code.gs + verwerker/ opnieuw installeren op de Mac mini)

Plannen omzetten met Plan2CAD. In het tabblad Plannen van een project staat bovenaan een vak waar je een plan in sleept (pdf — vector, scan of een verslag met geplakte plannen — of een foto, max. 50 MB). Je kiest de pagina's ('alle' slaat voorbladen met enkel tekst over), bij een foto het papierformaat, en eventueel de schaal; leeg = Plan2CAD zoekt ze zelf. De verwerkingscomputer (Mac mini) haalt het plan uit de wachtrij, zet het origineel in de projectmap › Plannen/DXF op Drive (MD5-gecontroleerd; pas daarna verdwijnt het uit de opslag van het Planbord) en maakt per pagina of geplakt plannetje een DXF op ware grootte (mm, 1:1, met controlevierkant van 1 × 1 m), en een DWG als de ODA File Converter op de Mac mini staat. Een schaal waar Plan2CAD niet zeker van is (onder 75 %), wordt nooit stil gebruikt: het resultaat staat dan op 'Schaal controleren'. Kies een voorgestelde schaal, geef er zelf een in, of klik 'Twee punten aanduiden…': het resultaat opent als onderlegger in de tekenmodule (inzoomen, vastklikken op hoekpunten en lijnen), en daarna zet 'Kalibratie overnemen' die schaal in de DXF. Een nieuwe versie vervangt de vorige op Drive (de oude gaat naar de prullenbak van Drive). Script 054: tabel plan_omzettingen (wachtrij met claim en lease zoals de opnames, max. 3 pogingen) en de privé-opslag 'plan2cad'. Drive-script: nieuwe actie 'plan' (enkel de verwerkingscomputer met een lopende omzetting). Verwerker 1.57.0: Plan2CAD draait in een eigen Python-omgeving als apart proces (verwerker/plan2cad/, installeer.sh installeert ook tesseract); plannen gaan vóór opnames in de wachtrij.

## 1.56.3 — 2026-10-21 (enkel nieuw drive/Code.gs + drive/YukiArchief.gs)

Facturatie ↔ Yuki: een Yuki-factuur koppelt nu ook aan een vordering die al manueel op Verzonden of Betaald gezet werd zónder factuurnummer — enkel bij exact hetzelfde bedrag, de status blijft (een betaalde blijft betaald). Zo krijgen die vorderingen alsnog hun factuurnummer, gestructureerde mededeling, vervaldag en pdf. Staan er in hetzelfde project twee vorderingen met precies hetzelfde bedrag, dan koppelt het script niets en meldt het dat. Zo'n al verzonden vordering koppelt enkel als het project herkend is; een oude factuur waarvan de vervaldag al voorbij is, krijgt geen automatische betalingsherinneringen (zet ze zelf aan als ze nog openstaat). Een factuurmail koppelt ook niet meer aan een vordering die pas ruim (14 dagen) na de factuurdatum aangemaakt werd. Nieuw in drive/YukiArchief.gs (mailbox archief@bros.be): de eenmalige functie archiefInhalen werkt 2 dagen lang ook de Yuki-mails en facturen van de voorbije ± 13 maanden af (normaal 60 dagen). Het archief-script herkent nu ook de Yuki-mails die via de groep info@bros.be in archief@ belanden (afzender accounting@bros.be, ongeacht de map of het label, bv. Verkoopfacturen): Gmail bevestigt dan de Yuki-handtekening via de door Google verzegelde doorsturing (ARC). Vroeger zocht het "yukiworks" in de afzender en vond het daardoor niets.

## 1.56.2 — 2026-10-21 (enkel nieuw drive/Code.gs)

Vergaderingen: de verwerkingscomputer kon het origineel niet op Drive zetten ("Drive gaf geen uploadsessie (400)"). Het Drive-script haalde de "/" uit het bestandstype (audio/mp4 werd "audio mp4") en Drive weigerde dat. Opgelost; bij een weigering toont de melding nu ook de reden die Drive geeft.

Verwerkingscomputer 1.56.2 (verwerker/bros_verwerker.py): het spraakmodel krijgt de namen van het team en een lijst vaktermen mee (werf, meetstaat, offerte, meerwerk, …), zodat het bv. "werf" i.p.v. "wirf" en "Noa" i.p.v. "Noah" schrijft. De lijst is aan te passen in config.json ("woordenlijst"). Het conceptverslag stuurt geen "temperature" meer mee: nieuwere modellen (zoals claude-sonnet-5-5) weigeren die parameter met een fout 400 ("Geen conceptverslag: … fout (400)"); weigert een model toch nog een parameter, dan probeert de verwerker één keer opnieuw zonder. Bijwerken op de Mac mini: verwerker/installeer.sh opnieuw uitvoeren (instellingen en sleutelhanger blijven).

## 1.56.1 — 2026-10-20 (geen databasescript)

Financiële planning: de kostprijs in het resultaat volgt nu de facturen. Elke factuur draagt de kostprijs die erbij hoort (factuur × kostprijs/omzet van het project), dus een project met een positieve marge geeft nooit een maand met een negatieve brutomarge — ook niet als een voorschot vóór de werken valt of de aannemers later betaald worden. Wanneer de aannemers betaald worden, blijft zichtbaar in de kasstroom (binnen/buiten). De rij 'Aankopen (aannemers)' heet nu 'Kostprijs van de omzet' (scherm, pdf, Excel).

## 1.56.0 — 2026-10-20 (script 053 + nieuw drive/Code.gs)

Documenten per aannemer delen (script 053): een bestand deel je bewust met gekozen aannemers (Dossier › Documenten › knop aannemers). Een aannemer ziet in zijn portaal enkel wat met hém gedeeld is, niet met wie je het nog deelt. De meldingsmail gaat per aannemer, met enkel zijn eigen nieuwe bestanden. Bestaande deelacties blijven behouden voor de aannemers die vandaag aan het project gekoppeld zijn; wie later gekoppeld wordt, ziet ze niet vanzelf, en wie losgekoppeld wordt, verliest ze.

## 1.55.0 — 2026-10-20 (script 052 + optioneel nieuw drive/Code.gs voor de back-up)

Marges zonder offerte van een aannemer (script 052, enkel beheer): in de meetstaat zet de knop Marges per lot en per post de bron (offerte aannemer of raming) en de marge van BROS — een % op de kostprijs of een bedrag in €. De klantprijs verandert niet: de marge bepaalt enkel de geraamde kostprijs. Overerven: post › lot › standaard van het project › algemene standaard (25 %). Automatisch: gegund via een prijsvraag of met een eigen kostprijs/marge = offerte aannemer, de rest (bv. meetstaten ingelezen uit Excel met marge 0 %) = raming. De marge in de meetstaat en de financiële planning tellen de geraamde kost mee (≈, 'deels geraamd'); in Financiële planning › project zet je de standaardmarge van dat project.

## 1.54.0 — 2026-10-19 (script 051 + nieuw drive/Code.gs + verwerker/)

Vergaderingen & opnames (script 051 + nieuw drive/Code.gs + de verwerkingscomputer, zie verwerker/LEESMIJ.md): per project een tabblad Vergaderingen. Vergadering aanmaken met onderwerp, datum, deelnemers en een controleur; een opname opladen van telefoon of computer (in delen, met controlegetal). De verwerkingscomputer (Mac mini) haalt de opdracht uit een beveiligde wachtrij, transcribeert lokaal (whisper.cpp), bewaart het origineel in de projectmap op Drive en maakt optioneel via een cloud-API een conceptverslag in de BROS-indeling. Alles blijft een concept tot iemand het controleert: beslissingen (besloten / voorgesteld / besproken, met voorwaarden), open vragen, actiepunten, mogelijk meerwerk en kritieke gegevens, elk met afspeelbaar bronfragment en automatische waarschuwingen. Actiepunten worden pas taken na bevestiging (zonder dubbels, ook bij opnieuw verwerken). Delen met de klant is een aparte stap voor een gecontroleerd verslag. Het project BROS heet nu ‘BROS — Interne werking’ met een eigen overzicht.

## 1.53.0 — 2026-10-19 (script 050 + nieuw drive/Code.gs voor de mail)

Goedgekeurde offertes en meerwerken annuleren (script 050, beheer): bij een goedgekeurd voorstel staat nu de knop Annuleren. Met een reden die de klant ziet; de posten verliezen het akkoord (Akkoord → Offerte, meer-/minwerk houdt zijn status) en kunnen opnieuw voorgelegd worden. Het akkoord van de klant blijft als historiek bewaard, het klantenportaal toont 'Geannuleerd door BROS' met de reden, en de klant kan per mail verwittigd worden (nieuw drive/Code.gs). Een getekende overeenkomst blijft altijd bewaard. Financiële planning: in de projectenlijst zet je zelf per project (en geraamd project) aan of uit of het meetelt — uitgezette projecten blijven zichtbaar maar tellen nergens mee (ook niet in Excel en pdf). Projectstatus: klik op de statusknop (projectenlijst, projectkop, financiële planning) om de status meteen te wijzigen; bij Verloren vraagt het Planbord de reden.

## 1.52.1 — 2026-10-19

Financiële planning zonder kaspositie: in plaats van een banksaldo en een kaspositie toont het Planbord per maand wat er binnenkomt (betalingen van klanten) en wat er gepland buitengaat (aannemers en vaste kosten), op scherm, in de pdf en in de Excel. De velden voor het saldo zijn weg uit de uitgangspunten.

## 1.52.0 — 2026-10-19 (script 049 + nieuw drive/Code.gs, optioneel voor de back-up)

Financiële planning (script 049, enkel beheer): nieuw onder Rapporten. Jaarplanning en meerjarenoverzicht met omzet, brutomarge, vaste kosten, bedrijfsresultaat en kaspositie per maand, in drie scenario's (voorzichtig, verwacht, optimistisch). Omzet, kostprijs en marge per project komen uit de meetstaat (marge per post of lot), anders uit het forfait of een budget. Start en geplande einde per project, slaagkans voor offertes, en geraamde projecten voor opdrachten die er nog niet zijn. Facturatie: wat al gefactureerd is telt zoals het is; voor de rest een automatisch voorstel (voorschot, maandelijkse vorderingen, slotfactuur) of een eigen plan per project. Aankopen gespreid over de uitvoering met de aannemersfacturen verrekend, betaaltermijnen voor klanten en aannemers, vaste kosten met indexatie. Pdf voor de bank (BROS-huisstijl) en Excel met formules.

## 1.51.0 — 2026-10-19 (geen databasescript)

Overzichtelijker: Team, Instellingen, Testmodus, Wachtwoord en Uitloggen zitten nu onder je naam rechtsboven (accountmenu) — de bovenbalk toont enkel nog de werkschermen. Nieuw bovenaan het Overzicht: 'Wacht op jou' — één lijst met alles wat een actie van jou vraagt, uit alle projecten: te late taken (afvinken of in één klik verzetten naar morgen, +1 week of allemaal naar maandag, met ongedaan maken; beheer kan het hele team bekijken), vandaag en morgen, werfpunten te beoordelen, meerwerk en keuzes van klanten, prijzen van aannemers, vragen via de assistent, beslissingen over offertes, en facturen die op je wachten. Openen gaat meteen naar het juiste tabblad; 'Later' verbergt een melding 3 dagen. De tegels op het Overzicht zijn klikbaar.

## 1.50.1 — 2026-10-19 (nieuw drive/Code.gs + nieuw drive/YukiArchief.gs)

Yuki-mails uit archief@bros.be: een klein apart script (drive/YukiArchief.gs) in het account archief@bros.be leest daar elk uur de Yuki-factuurmails (met handtekeningcontrole) en stuurt ze met de pdf naar het Drive-script, dat ze verwerkt zoals voorheen (koppelen bij exact bedrag, pdf en betaalgegevens in het klantenportaal). Het zoekt ook de facturen op die in het Planbord als verzonden staan maar nog geen pdf hebben (pdf enkel gedeeld als bedrag, factuurnummer en rekening kloppen). Eigen secret (ARCHIEF_SECRET), los van het Drive-secret van het team; droogloop archiefTest vóór de installatie. Brosburo stopt met lezen bij de eerste echte Yuki-mail via archief@; een storing bij één factuur houdt de rest niet tegen (opnieuw proberen, na 3 keer 'te bekijken'); één meldingsmail per run; staat het archief-script 2 dagen stil, dan staat dat in de overzichtsmail.

## 1.50.0 — 2026-10-19 (script 048 + nieuw drive/Code.gs)

Facturen opvolgen: nieuw tabblad Facturen (beheer) met Klanten en Aannemers. Klanten: openstaande en vervallen facturen, betalingen automatisch uit Yuki (een factuur die Yuki eerder als openstaand toonde en nu niet meer, wordt 'betaald'), en betalingsherinneringen die het Drive-script elke werkdag voorstelt (3 en 7 dagen na de vervaldag) — ze vertrekken pas als je ze goedkeurt, de tekst kan je aanpassen; na de tweede krijg je een melding om zelf op te volgen. Het Drive-script controleert ook of elke factuur die in het Planbord als verzonden staat echt via Yuki in de mailbox zit (pdf en betaalgegevens voor de klant) en meldt vorderingen die lang 'op te maken' staan. Eén overzichtsmail per werkdag.

## 1.49.1 — 2026-10-19

Uren en taken: de projectkeuze staat alfabetisch op klantnaam (met projectnummer erachter), lopende projecten bovenaan en afgeronde apart onderaan; ook de projectfilter bij Taken en Planning staat alfabetisch.

## 1.49.0 — 2026-10-19 (script 047 + nieuw drive/Code.gs + Edge Function assistent)

Aannemersportaal: aannemers laden hun facturen op (pdf, nummer, datum, vervaldag, bedrag; optioneel gekoppeld aan loten of posten) en volgen de status op: ontvangen, goedgekeurd, betaald of een vraag van BROS. Planbord: per project onder Facturatie de facturen van aannemers met de kostprijs per lot ernaast, en een nieuw tabblad Aankoop met alle facturen (goedkeuren, vraag stellen, betaald zetten) en een keuze per factuur of de klant ze in zijn portaal ziet. Dagmail aan BROS met nieuwe aannemersfacturen. Hulp in het aannemersportaal: handleiding en een assistent die vragen over het portaal beantwoordt. Gebruiksgemak: lijst 'Te doen' over alle projecten, pdf's slepen, knop Vernieuwen en vanzelf verversen na een tijd weg, één melding tegelijk.

## 1.48.4 — 2026-10-18

Facturatie: 'Percentages herrekenen' kan nu het volledige factuurbedrag toekennen. Volstaan de loten van de vordering niet (wat er nog openstaat is minder dan de factuur), dan kies je in een venster over welke andere loten het verschil gaat; de loten van de vordering worden eerst tot hun maximum gevuld, de rest naar verhouding van wat er per lot openstaat. Een lot kan je er ook uit halen. Botst een post op zijn maximum, dan gaat het verschil voortaan naar de andere posten (bleef vroeger steken). Ook bij een nieuwe vordering met een te hoog bedrag opent die keuze meteen.

## 1.48.3 — 2026-10-18

Facturatie: de vorderingsstaat springt niet meer terug naar links als je ernaast klikt of iets bewaart (scrollpositie blijft); het overzicht onderaan toont nu ook wat al gefactureerd is (verzonden en betaald), waarvan betaald, nog te betalen en wat opgemaakt maar nog niet verzonden is.

## 1.48.2 — 2026-10-18 (script 046 + nieuw drive/Code.gs)

Nakijkronde: script 046 — een uitnodiging op een nieuw e-mailadres koppelt de contactfiche aan die nieuwe login (anders bleef de klant op 'Nog geen project gekoppeld'); een fiche met een login van een andere rol (klant ↔ aannemer) wordt niet stil omgezet. Import: waarschuwing als je dezelfde meetstaat nog eens toevoegt (dubbele posten). Drive-script: een mislukte back-up (bv. Drive vol) wordt meteen gemeld en dagelijks opnieuw geprobeerd i.p.v. elk uur; Yuki-controle strenger. Planbord: de hartslag van het Drive-script wordt elk half uur ververst (geen valse melding als het Planbord lang openstaat). Werfmodus: geen dubbele verzending bij gelijktijdige oproepen, geen geheugenlek van fotovoorbeelden. Agenda: begint het onderwerp van een afspraak zelf al met initialen ("PB/ …", "PB + NDK/ …"), dan wordt de titel "PB + NDK/Klant, onderwerp" (niet meer dubbel) en staan de initialen niet in de mail aan de klant.

## 1.48.1 — 2026-10-15

Meetstaat: 'Marge alles…' naast 'Btw alles…' — de marge van alle posten van een project in één keer op 10, 15, 20 % of een ander %, of terug naar de lotmarge (handig na een import uit Excel, waar elke post 0 % kreeg). Goedgekeurde posten houden hun klantprijs, tenzij je kiest om ze mee te nemen.

## 1.48.0 — 2026-10-14

Onderhoudsvrij en robuuster (script 045 + nieuw drive/Code.gs): elk uur een hartslag die de database wakker houdt, elke week een automatische back-up naar Drive en een bewaking van opslag en mailquotum; foutoplossingen (verdwenen Drive-bestanden, ongeldige prijzen/percentages, werfpunten die wijzigingen van de aannemer overschreven, posten die al gefactureerd zijn, half mislukte import, tijden in Belgische tijd), beveiliging (Yuki-facturen enkel met geldige handtekening, geen overname van een zelf aangemaakte login), werfmodus en portalen die zichzelf herstellen na een storing, snellere toegangsregels. Nieuw: Weekritme — je reeks werkdagen, vijf dagringen per week en kleine onderscheidingen op het overzicht.

## Eerder

Agenda-toestemming (nieuw drive/Code.gs): het Drive-script zet afspraken nu uitdrukkelijk in de agenda van brosburo@gmail.com en legt bij een ontbrekende toestemming precies uit wat te doen. agendaMachtiging() vraagt de toestemming én test meteen een afspraak. Nieuw: Instellingen › Drive-koppeling › Agenda testen.

- (1.46.0): Aannemersportaal per project: met meer dan één project start het portaal op 'Je projecten bij BROS' — per project een kaart met wat er openstaat (werfpunten, te laat, actiepunten, prijsaanvragen, meetstaat, afspraken); tik op het project of meteen op een teller. In een project staat bovenaan '‹ Alle projecten' met de projectnaam, en de terugknop van de telefoon of browser brengt je stap voor stap terug (punt → lijst → project → projecten) in plaats van het portaal te verlaten. Afspraken in het overzicht van een project tonen enkel dat project; de link naar de werfmodus opent meteen dat project. Geen databasescript of Drive-update nodig.

- (1.45.0): Reacties op werfpunten (script 044 + nieuw drive/Code.gs): een aannemer kan bij een werfpunt een opmerking bewaren zonder het als opgelost te melden ('Bewaren — nog niet opgelost' in het portaal, '💬 Opmerking voor BROS' in de werfmodus). Opmerkingen worden toegevoegd met datum en naam (geen overschrijven meer); BROS krijgt een mail en ziet '💬 reactie' bij het punt, en antwoordt in het punt (Reactie aan de aannemer, ook per mail).

- (1.44.0): Werfpunten melden door aannemers (script 043 + nieuw drive/Code.gs): in de werfmodus (📷 Punt melden) en via het aannemersportaal (Werfpunten › Nieuw punt melden) leggen aannemers een nieuw punt voor met foto's, ruimte en plan-pin — ook zonder bereik. BROS krijgt een mail en beoordeelt in het Planbord › Werf: goedkeuren (verantwoordelijke standaard de aannemer zelf), antwoorden (in zijn werfmodus/portaal en per mail) of niet weerhouden (Vervallen). Klanten zien het antwoord ook bij hun eigen gemelde punten.

- (1.43.0): Vragen beantwoorden (script 042 + nieuw drive/Code.gs): bij Voorstellen staat nu 'Beantwoorden…' — schrijf je antwoord aan de aannemer of klant, met of zonder taak. De aannemer leest het onder zijn vraag in het aannemersportaal, de klant als bericht van BROS in zijn gesprek; allebei krijgen ze een mail. Ook een al beoordeelde vraag kan je nog (opnieuw) beantwoorden.

- (1.42.0): Afspraken ter plaatse (script 041 + nieuw drive/Code.gs): in een taak 'Afspraak ter plaatse' aanvinken — op de werf, op kantoor van BROS (Kloosterstraat 165, 2000 Antwerpen) of een ander adres, met uur en deelnemers (klant en aannemers). De afspraak komt in de Google Agenda van brosburo ('PB/Klant, onderwerp' met adres) en de deelnemers krijgen een mail met agendabestand; wijzigen of annuleren volgt vanzelf. In het klanten- en aannemersportaal staat 'Je afspraken met BROS' met 'In mijn agenda' (.ics voor Apple/Outlook) en 'Google Agenda'.

- (1.41.0): Standaardverantwoordelijken (script 040): Instellingen › Fasen en standaardtaken — per fase en per standaardtaak kies je wie de taak standaard krijgt (taak → fase → projectlead). 'Voorstel invullen…' vult een eerste verdeling in (Phil commercieel/ontwerpkeuzes/klantafspraken, Thomas uitvoering/werf/planning, Noa tekenwerk) die je eerst nakijkt; 'Toepassen op lopende projecten…' herverdeelt open taken van lopende projecten na een overzicht om aan te vinken.

- (1.40.0): Overeenkomsten goedkeuren in het klantenportaal (script 039 + nieuw drive/Code.gs): Dossier › Overeenkomsten › + Overeenkomst — kies een pdf uit de projectmap (of laad er een op) en wie moet goedkeuren. Het Planbord bewaart een vaste kopie met vingerafdruk; iedere bouwheer opent de pdf, vinkt 'gelezen en akkoord' aan, typt zijn naam en bevestigt met een code per mail. Als iedereen akkoord is, komt de getekende pdf (met akkoordpagina: naam, login, tijdstip, IP) automatisch in Documenten/Overeenkomsten, gedeeld met de klant.

- (1.39.0): Testmodus (script 038): enkel voor jouw beheerdersaccount — knop 🧪 Testmodus bovenaan het Planbord. Kies klanten- of aannemersportaal, project en contact (ook zonder login) en het portaal opent zoals dat contact het ziet, met een oranje balk. Alleen bekijken: de databank geeft de gegevens enkel bij lezen en weigert elke schrijfactie, het portaal houdt knoppen, opladen en mails tegen. Uitloggen in het portaal stopt de testmodus zonder je uit het Planbord te loggen; na 12 uur vervalt ze.

- (1.38.0): Prijsvragen (script 037 + nieuw drive/Code.gs + aannemersportaal): dé manier om prijzen binnen te krijgen. Meetstaat › Prijsvragen: kies hele loten of losse posten en meerdere aannemers tegelijk — ook wie nog niet aan het project gekoppeld is (die ziet enkel die vraag, zonder klantnaam). Stuur ze zonder prijzen (enkel posten, hoeveelheden en eenheden) of met onze prijzen min een afslag (standaard 10 %) als voorstel. In het portaal vullen ze per post hun prijs in of 'niet aangeboden', met hun offerte als pdf. Vergelijken en gunnen per post: alle prijzen naast elkaar (laagste groen, uitschieters oranje, onvolledige offertes aangeduid), per post de winnaar aanklikken of 'laagste per post'. Gunning toepassen zet de prijzen als kostprijs (marge of klantprijs behouden naar keuze; posten met klantakkoord houden hun klantprijs), koppelt de winnaar aan zijn lot en mailt winnaars en niet-weerhouden aannemers. Extra herinnering kort vóór de deadline.

- (1.37.0): Klantenportaal fase 3 (script 036 + nieuw drive/Code.gs): Voortgang — neem in de werfmodus foto's voor de klant (📸 Voortgang, ook zonder bereik) of laad ze op in het Planbord (tabblad Werf), vink per foto aan wat de klant mag zien en schrijf per week een korte stand van zaken; de klant ziet het per week op het tabblad Werf van zijn portaal en in de weekmail. Woningdossier — op het tabblad Dossier: materialen, kleuren, leveranciers, garanties en onderhoud per ruimte, met een gekoppeld document en 'Overnemen uit keuzes'; zet het zichtbaar voor de klant en hij krijgt een tabblad Woningdossier (afdrukbaar). Engels — per contact de taal (nl/en); het portaal en de weekmail in het Engels, de klant kan zelf wisselen met de knop EN/NL; Engelse welkomst-, werkwijze- en contacttekst bij Instellingen.

- (1.36.0): Klantenportaal fase 2 (script 035 + nieuw drive/Code.gs): Keuzes en materialen — nieuw tabblad Keuzes op de projectfiche: leg de klant keuzes voor (tegels, kranen, kleuren …) met opties, foto's, leverancier, link en meerprijs; hij kiest in het portaal met naam en vinkje, een optie met meer- of minprijs wordt meteen een meer-/minwerkpost met akkoord in de meetstaat; jij bevestigt of heropent. Meerwerk aanvragen — de klant vraagt in het portaal (tabblad Akkoord) een meerwerk aan met omschrijving en foto's; het staat bovenaan de Meetstaat, jij antwoordt en koppelt het voorstel. Werfpunten melden — de klant meldt een punt met foto's (nieuw tabblad Werf in het portaal); het komt als 'te beoordelen' in de werfopvolging en de aannemer ziet het pas na jullie goedkeuring. Bij elke keuze, aanvraag of melding krijgt de projectverantwoordelijke een mail.

- (1.35.0): Klantenportaal fase 1 (script 034 + nieuw drive/Code.gs): Betalen — bij een openstaande factuur toont het portaal bedrag, rekeningnummer, begunstigde en gestructureerde mededeling (met kopieerknoppen), de vervaldag (rood als vervallen) en een QR-code die de klant met zijn bankapp scant; ook een melding op Welkom. Mededeling, vervaldag en factuur-pdf komen automatisch uit de Yuki-mail (de pdf komt in Documenten/Facturen en is gedeeld met de klant); in de vorderingsstaat kan je ze ook zelf invullen. IBAN, BIC en begunstigde vul je één keer in bij Instellingen › Klantenportaal. Live: het portaal werkt zichzelf bij zodra er iets wijzigt aan het project (nieuwe factuur, verslag, document, meetstaat …), zonder herladen. App: het portaal kan op het beginscherm van de gsm gezet worden en opent dan als app. Wekelijkse samenvatting: elke maandag een korte mail per klant met wat nieuw is en wat op hem wacht (enkel als er iets is); de klant zet ze zelf uit in het portaal.

- (1.34.0): Controle van alle berekeningen en prijzen (script 033 + nieuw drive/Code.gs aanbevolen): één rekenregel overal — klant-eenheidsprijs op de cent, totaal = hoeveelheid × die prijs op de cent — in het Planbord, pdf, Excel, vorderingen, klanten- en aannemersportaal (geen centverschillen meer). Minwerk telt altijd als vermindering, ook met een negatieve hoeveelheid (werd soms opgeteld), ook in de subtotalen per lot, de marge, de Excel-export en de aannemersmeetstaat. Marges worden niet meer afgerond op een geheel % (12,5 % bleef soms 13 %) en een veld dat je enkel aanklikt, bewaart niets. Goedgekeurde posten: een nieuwe kostprijs behoudt de klantprijs (marge herrekend), een andere marge of hoeveelheid vraagt eerst bevestiging; een lotmarge wijzigen waarschuwt als goedgekeurde posten meeveranderen. Prijswijzigingen zijn meteen zichtbaar voor iedereen (ook medewerkers). 1.250 wordt gelezen als duizend tweehonderdvijftig (bij hoeveelheden en bedragen vraagt het Planbord het even na). Facturatie: een verzonden of betaalde factuur blijft op haar bedrag én btw (bevroren in de databank, ook via Yuki); rest en slotfactuur rekenen met wat echt gefactureerd is; waarschuwing boven 100 %; factuurbedrag van een verstuurde factuur enkel na bevestiging; ontwerpfacturen niet meer zichtbaar voor de klant. Klanten- en aannemersportaal laden alles per 1000 rijen in vaste volgorde. Excel-import enkel voor beheer. Akkoord van een aannemer overschrijft geen posten die na het delen gewijzigd werden (lijst in het venster).

- (1.33.1): Fix: het Planbord laadde de gegevens per 1000 rijen zonder vaste volgorde, waardoor er bij veel projecten posten konden wegvallen (bv. een lager meetstaattotaal dan in het klantenportaal); nu altijd gesorteerd op een unieke kolom. Ook voor uren, taken en de tekenmodule.

- (1.33.0): Meetstaat voor aannemers (script 032): in het tabblad Meetstaat per aannemer een meetstaat met zijn prijzen — klantprijs min marge (standaard 10 %, per aannemer en per post aan te passen, of een vaste prijs), zijn loten zonder binnenschrijnwerk tenzij aangevinkt. Delen zet een vaste versie in zijn portaal (met mail en zo nodig een uitnodiging); hij zet per post een opmerking of tegenprijs en gaat akkoord of dient een tegenvoorstel in. Bij akkoord worden zijn prijzen de kostprijs in de meetstaat en blijft de klantprijs gelijk (de marge wordt herrekend). Tegenprijzen neem je in één klik over; wijzigingen na het delen worden gemeld. Nieuw drive/Code.gs nodig voor de mails.

- (1.32.1): Tekenmodule: slimme hulplijnen zoals de smart points van Vectorworks — beweeg over een grijppunt (symbool, eindpunt of middelpunt van een lijn of muur) en je vangt daarna horizontaal of verticaal in lijn ermee (roze stippellijn), ook op het kruispunt van twee hulplijnen; werkt bij plaatsen, tekenen, grepen én verplaatsen (⌥ = uit, bij slepen ⌘ = uit). Nieuw vangpunt: middelpunten. In Safari: ⌃M voor verplaatsen met X/Y (⌘M minimaliseert het venster).

- (1.32.0): Tekenmodule fase 2 — technieken intekenen op het tabblad Plannen: symbolen uit de BROS-legende plaatsen (klik, of klik en sleep om te draaien; wandsymbolen vangen op de muren van een dxf) met kring, hoogte (H=… als ze afwijkt van de standaard) en label; tekst en tekst met pijl; leidingen KW/WW/afvoer met diameter, LED-strips en wachtbuizen met lengte; schakelverbindingen; maatlijnen. Selecteren, verplaatsen, kopiëren, roteren, spiegelen en ongedaan maken met de sneltoetsen van Vectorworks (X, 1, 2, 3, 5, N, ⌥1, ⌥=, ⇧M, ⌘D, ⌘M, ⌘L, ⌘Z/⌘Y, Tab voor lengte en hoek …; ? toont de lijst). Alles wordt per wijziging bewaard en collega's die hetzelfde plan open hebben, zien de wijzigingen meteen. Bladen Technieken / ELEK / HVAC (combinatie van lagen) met titelblok, legende en hoogteregel in de BROS-huisstijl van de plannen, als vectorpdf (A0–A4, ook in Drive › Plannen/PDF). Geen nieuw sql-script nodig. Nieuw drive/Code.gs aanbevolen (pdf's met dezelfde naam krijgen nu een correct volgnummer).

- (1.31.2): Tekenmodule opnieuw ingeschakeld: het tabblad Plannen op de projectfiche (script 030) was bij de vorige updates weer weggevallen. Pdf's groter dan 24 MB worden bewaard zonder origineel (limiet van de opslag sinds script 031).

- (1.31.1): Fix: getallen met een komma (2,5 · 45,90 · 1.250,75) werden in Chrome stilletjes 25 / 4590 en in Safari leeg of 0 — in de meetstaat (hoeveelheid, prijs, marge), de vorderingsstaat (% en factuurbedrag), het aannemersportaal (eenheidsprijzen) en alle andere getalvelden. Een onleesbaar getal wordt nu geweigerd met een melding in plaats van als 0 bewaard.

- (1.31.0): Klantenportaal: de meetstaat als pdf (knop ⤓ Pdf, per ruimte of per nummer zoals op het scherm, met totalen en btw) en een pdf-dossier op het tabblad Documenten (⤓ Pdf maken): vink plannen, presentaties, renders/foto's, de meetstaat en werfverslagen aan en download alles als één pdf met een voorblad en inhoudstafel. Documenten worden via het Drive-script opgehaald, enkel als ze met die klant gedeeld zijn (nieuw drive/Code.gs nodig).

- (1.30.0): Beveiliging (script 031 + nieuw drive/Code.gs + Edge Function): portaalviews zijn alleen-lezen en niets is nog bereikbaar zonder login; nieuwe accounts kiezen hun rol niet meer zelf (rol en contactkoppeling enkel via de portaaluitnodiging); controle op foto's van aannemers en op de werf-opslag; offerteprijzen van aannemers enkel voor beheer; uren enkel eigen uren (beheer: alles); profielkleur en -foto gecontroleerd. Drive-script: alle namen en opmerkingen in mails ge-escaped, limieten tegen mailbommen, 'wachtwoord vergeten' verraadt niet meer wie een account heeft, mappen kunnen niet publiek gedeeld worden, Yuki-mails enkel van yukiworks en nooit meer koppelen bij een afwijkend bedrag, geen technische foutmeldingen naar buiten. Assistent: max. 5 vragen per minuut en 60 per dag per klant, toont enkel BROS-teamleden. App: links en afbeeldingen uit de database enkel https, pdf-plannen zonder eval, CSV-export beschermd tegen formules, uitloggen ruimt lokale gegevens op (ook werfmodus), niet in een vreemd frame te laden.

- (1.29.0): Snel zoeken: druk ⌘K (Mac) of Ctrl+K (of / , of de knop Zoeken in de kopbalk) en typ — projecten, taken, contacten, verslagen, werfpunten, documenten, meetstaatposten en acties in één lijst. 'delta fact' springt rechtstreeks naar Facturatie van Delta Daan; bij een project staan knoppen naar elk tabblad; een contact bel of mail je meteen; een gsm-nummer vind je in elke schrijfwijze; een meetstaatpost opent de meetstaat en licht de rij op. Recent gekozen items staan bovenaan.

- (1.28.0): Aannemersportaal (script 029): nieuw tabblad 'Meetstaat' met de posten van de loten waaraan de aannemer gekoppeld is — hoeveelheden en eenheden, zonder prijzen — en een knop 'Pdf downloaden' om door te sturen naar zijn eigen onderaannemers: keuze van loten, lege kolommen eenheidsprijs/totaal met velden voor firma, datum en handtekening, per ruimte groeperen, met of zonder naam en adres van de klant, en een eigen bericht bovenaan.

- (1.27.0): Facturatie › + Vordering / + Meerwerkfactuur: nieuwe keuze 'Per post' — alle posten in één tabel met bedrag, al gefactureerd en een invulveld; typ per post het % van deze factuur of het % klaar in totaal (stand van de werken), of vul per lot 'alle' in. Tab/Enter springt naar de volgende post, het totaal rekent live mee, te veel staat in het rood. Krijgen alle posten van een lot hetzelfde %, dan wordt dat één lot-%.

- (1.26.1): Taken uit een verslag: het label '📝 Werfverslag 24/09' bij de taak (in alle takenlijsten) opent met één klik het verslag; in het taakformulier staat onder 'Uit verslag' een knop 'Verslag openen →'.

- (1.26.0): Afvinken voelt goed: bij elke afgevinkte taak tekent een vinkje zich met een kleine puls, en een chip toont waar je staat ('5 van 8 · Ontwerp · klant'); af en toe (onvoorspelbaar) net iets meer. Mijlpalen — laatste taak van een fase, alle taken van een project, je dagring rond — krijgen een kort moment met het BROS-logo dat volloopt. Nieuw in de kopbalk: je dagring (eigen uren vandaag t.o.v. je dagdoel, standaard 8 u); klik erop voor je dag per project, het dagdoel, animaties aan/uit en een zacht geluid (standaard uit). 'Minder beweging' in het systeem geeft een rustige versie.

- (1.25.2): Dossier: de schakelaars 'klant' en 'aannemers' springen meteen om en worden meteen bewaard; de Drive-rechten volgen op de achtergrond (de schakelaar staat zolang even vast) — geen terugspringen meer. Drive-aanroepen hebben een tijdslimiet (90 s voor mappen, 45 s voor de rest): de laadbalk blijft niet meer eindeloos op 92 % hangen maar geeft een duidelijke melding.

- (1.25.1): Sleutels: het Drive-script en de Edge Function 'assistent' werken nu met de nieuwe Supabase API keys (sb_publishable_/sb_secret_), zodat de legacy anon/service_role-JWT's uitgeschakeld kunnen blijven; nieuwe editorfunctie botWachtwoordVernieuwen() in het Drive-script; .gitignore sluit nu ook *.bak en alle *.ingevuld.* uit. Nieuw drive/Code.gs en nieuwe Edge Function deployen.

- (1.25.0): Meldingen aan aannemers (script 028 + nieuw drive/Code.gs): bij het koppelen van een aannemer/partij aan een project staat een vinkje 'Verwittigen per mail' — hij krijgt een mail met het project, zijn loten en de notitie (zonder login: meteen de uitnodiging voor het aannemersportaal); de contactenlijst toont 'verwittigd op'. Prijsaanvragen: zolang een aanvraag open staat, stuurt het Drive-script elke week automatisch een herinnering (werkdagen; met de gevraagde datum, of 'datum verstreken'); na 4 herinneringen stopt het en krijgt de projectlead een seintje. De lijst toont hoe vaak herinnerd; de aannemer ziet in zijn portaal 'gevraagd tegen …' als de datum voorbij is.

- (1.24.14): Facturatie: alle bedragen in de vorderingsstaat (loten, posten, per factuur, cumulatief, rest — Planbord én klantenportaal) met 2 cijfers na de komma. Facturatie: percentages in de vorderingsstaat (Planbord én klantenportaal) met 2 decimalen — na 'Percentages herrekenen' zijn ze niet rond (31,33 % i.p.v. 31,3 %), zodat % × bedrag weer klopt met het getoonde bedrag.

- (1.24.12): Meetstaat: keuzelijst 'Btw alles…' bovenaan (beheer) zet het btw-tarief van alle posten van het project in één keer op 6 %, 21 % of 0 %; het btw-tarief op de projectfiche volgt mee.

- (1.24.11): Facturatie: als een verzonden/betaalde factuur bevroren is op een ander bedrag dan de huidige berekening (meetstaat later gewijzigd), toont het klantenportaal de verdeling per lot en post nu evenredig geschaald naar het factuurbedrag — matrix, facturenlijst en 'nog te factureren' kloppen weer met elkaar. In het Planbord kan je zo'n vordering nu ook herrekenen ('Percentages herrekenen op € …'): het factuurbedrag blijft, enkel de verdeling wordt aangepast.

- (1.24.10): Meetstaat: knop 'Pdf' — de meetstaat als pdf, als klantversie (verkoopprijzen) of interne versie (kost, marge, klantprijs; enkel beheer), per lot of per ruimte, met keuze van posten, inleiding en slottekst; download en optioneel bewaren in Documenten/Meetstaat van de Drive-map.

- (1.24.9): Formulieren verliezen geen invoer meer: een klik die in een veld begint en buiten het venster eindigt (tekst selecteren) sluit het formulier niet; Escape, Annuleren of een klik ernaast vragen eerst bevestiging als er iets gewijzigd is; herladen van de pagina waarschuwt; en de invoer wordt intussen als concept bewaard — open je hetzelfde formulier opnieuw, dan kan je ze met één klik herstellen.

- (1.24.8): Klantenportaal › Meetstaat: posten per lot standaard gegroepeerd per ruimte (alfabetisch, met subtotaal per ruimte); schakelaar 'Per ruimte / Per nummer' bovenaan.

- (1.24.7): Meetstaat: knop 'Per ruimte' groepeert de posten van elk lot alfabetisch per ruimte (met aantal en subtotaal per ruimte; posten zonder ruimte onderaan) — enkel als weergave, per browser onthouden; nummering, export en portaal blijven ongewijzigd.

- (1.24.6): Meetstaat: posten verslepen binnen een lot (greep ⋮⋮ vooraan de rij; op een touchscreen pijltjes ▲▼) — de nummers (lot.1, lot.2, …) en de groep volgen automatisch.

- (1.24.5): Planbord op de smartphone: navigatie op een eigen rij, tabellen en meetstaat scrollen zijwaarts binnen hun paneel (de pagina niet meer), projectfiche in twee kolommen, formulieren als volledig scherm van onderuit, geen automatisch inzoomen op velden.

- (1.24.4): Gedeelde documenten (script 027 + nieuw drive/Code.gs): de klant en de aannemers krijgen een gebundelde mail met de bestanden die je voor hen deelde — het Drive-script kijkt elk uur en mailt per project één overzicht zodra er 45 minuten niets meer bijkwam (niet 's nachts). Eenmalig digestInstall() uitvoeren in de scripteditor.

- (1.24.3): Klantenportaal › Facturatie: nieuw paneel 'Wat is per onderdeel gefactureerd?' — per lot (en per post, uitklapbaar) het aandeel in elke factuur, cumulatief en rest, zoals de vorderingsstaat in het Planbord maar zonder interne cijfers.

- (1.24.2): Dossier: afbeeldingen uit de Drive-map (renders, plannen als png/jpg) worden nu ook opgehaald — max. 60 per map, de recentste eerst; video's blijven buiten (nieuw drive/Code.gs nodig).

- (1.24.1): Telefoonnummers (script 026): GSM en telefoon worden automatisch bewaard als +32/471.93.06.33 (vast: +32/3.123.45.67, buitenland: +31/612.34.56.78) — in het Planbord, bij import en voor alle bestaande contacten en projecten.

- (1.24.0): Aannemersportaal (script 025 + nieuw drive/Code.gs + Edge Function): een aannemer, leverancier of studiebureau krijgt via Dossier › Contacten een eigen login (map aannemer/) en ziet enkel zijn projecten en loten: werfpunten opgelost melden met bewijsfoto (ook in de werfmodus op de smartphone), plannen met pins, werfverslagen en documenten (nieuwe schakelaar 'aannemers' bij bestanden en verslagen), gedeelde planning, actiepunten afvinken, vragen aan BROS (komen als voorstel in de wachtrij, met mail). Prijsaanvragen: projectfiche › Meetstaat › Prijsaanvragen — posten van een lot naar een aannemer sturen, hij vult eenheidsprijzen in, jij vergelijkt en neemt over als kostprijs.

- (1.23.2): Assistent: script 024 maakt de instelling 'assistent' leesbaar voor de klant (zonder dat bleef het tabblad Vragen verborgen); duidelijkere foutmelding in het portaal als de Edge Function niet gevonden wordt (functienaam in Instellingen → AI-assistent).

- (1.23.1): Assistent: naam (slug) van de Edge Function instelbaar in Instellingen → AI-assistent. AI-assistent in het klantenportaal (script 023 + Edge Function 'assistent' + nieuw drive/Code.gs): tabblad Vragen voor de klant, antwoorden uit zijn dossier; taakvoorstellen in het Planbord onder Voorstellen (bevestigen / aanpassen / weigeren, mail naar de verantwoordelijke), tabblad Vragen per project, Instellingen → AI-assistent (model, plafond, routering, verbruik), per project aan/uit.

- (1.22.1): Meetstaat: knop 'Klantweergave' (of sneltoets K) verbergt kostprijs, marge en btw-kolom terwijl je de meetstaat met de klant overloopt; blijft onthouden per browser.

- (1.22.0): Codereview (script 022 + nieuw drive/Code.gs): beveiliging (rol/actief enkel door beheer, nieuwe accounts inactief, kostprijzen enkel beheer, bucket-lijsten enkel team, Drive-acties vereisen teamlogin en enkel onder PROJECTEN, projecten wissen enkel beheer), integriteit (unieke nummering met lock, één taak per vaststelling, rijvergrendeling bij akkoord, indexen) en robuustheid (geen scherm-herbouw tijdens typen, snellere lijsten, werfmodus-sync zonder dubbele uploads en met foutafhandeling, service worker die foto's echt cachet, portaal met veilige links en lokale datum; beslis-mail uit het portaal werkt nu). Zie README › Beveiliging en robuustheid.

- (1.21.2): Excel-import: wacht hoogstens 8 s op het Drive-script (sjabloonregels) en gaat anders verder; bij 'bestaande posten vervangen' worden de nieuwe posten eerst bewaard en pas daarna de oude gewist, zodat een mislukte import de meetstaat niet leegmaakt.

- (1.21.1): Fix: Meetstaat importeren uit Excel werkte niet meer sinds script 012 (kolom eenheidsprijs verhuisd naar de prijzentabel): de import bewaart de klantprijzen nu correct.

- (1.21.0): Werf stap 2b (script 021 + nieuw drive/Code.gs): werfverslag als pdf — kies bezoek, punten, groepering en ontvangers; de pdf (foto's, verantwoordelijke, deadline, plannen met pins) gaat als bijlage naar aannemers en klant vanuit archief@bros.be, optioneel in de Drive-map Werfcontrole, en verschijnt gedeeld in het klantenportaal onder Verslagen.

- (1.20.0): Werf stap 2a (script 020): plannen per project (pdf-pagina's of afbeelding, paneel Plannen op het tabblad Werf) en per vaststelling een pin op het plan — in het Planbord en in de werfmodus (tik op het plan); planoverzicht met alle pins in statuskleur, klik op een pin om het punt te openen. Fix: een verborgen melding onderaan ving soms tikken op (werfmodus, Planbord, portaal).

- (1.19.1): Werf: korte titel per vaststelling voor een snel overzicht (script 019), in Planbord en werfmodus; de gekoppelde taak heet 'V-012 · titel'.

- (1.19.0): Werf (script 018): een vaststelling met verantwoordelijke wordt automatisch een taak in de takenlijst van die persoon (team: Taken; bouwheer: actiepunten in het portaal); status loopt in beide richtingen mee, '📍 V-012' in de takenlijst opent de vaststelling. De bouwheer is te kiezen als verantwoordelijke. Groeperen per verantwoordelijke, lot of ruimte; werfbezoek per lot; werfmodus: lot invullen en 'Per lot'.

- (1.18.0): Timing voor de klant (script 017): de klantplanning volgt automatisch de taken per fase, maar op de projectfiche › Planning kan je een fase vastzetten met eigen van–tot en toelichting (schuift dan niet meer mee). Per taak een schakelaar 'Timing delen met de klant': titel en van–tot verschijnen onder de fase in de klantplanning van het portaal, zonder uren of wie. Vereist sql/017_klant_timing.sql; geen extra werk voor bestaande projecten.

- (1.17.1): Dossier: de bestandenlijst uit de Drive-map wordt automatisch (stil) vernieuwd bij het openen van het tabblad als de laatste synchronisatie ouder is dan een uur; de koppeling zelf loopt via het map-ID en blijft geldig bij hernoemen.

- (1.17.0): Werfopvolging stap 1 (script 016): tabblad Werf op de projectfiche met vaststellingen (foto's, nummer per project, ruimte, lot, verantwoordelijke aannemer of teamlid, deadline, prioriteit, status open/opgelost/gecontroleerd/vervallen, zichtbaar voor klant), filters en groepering per aannemer, en werfbezoeken (datum, aanwezigen, weer, opmerkingen). Nieuwe werfmodus voor op de smartphone (map werf/, knop 📱 Werfmodus): foto nemen, vaststelling registreren, opgelost melden met bewijsfoto, controleren; werkt ook zonder bereik (wachtrij op het toestel, verzenden zodra er verbinding is) en is op het beginscherm te zetten als app 'BROS Werf'. Vereist sql/016_werf.sql.

- (1.16.0): Huisstijl: het BROS-logo (woordmerk zonder onderschrift, vector) vervangt de drukletters in Planbord, portaal en laadscherm; strakkere 'Apple'-look — systeemlettertype (SF Pro, Inter als terugval), lichtgrijze achtergrond, zachte schaduwen, ronde hoeken, pilvormige navigatie, rustigere tabelkoppen; ook in donkere modus.

- (1.15.2): Notitie: ook de klant (bouwheer/contactpersoon) is aan te vinken als verantwoordelijke. Actiepunten en taken kunnen aan de klant (of een aannemer/contact van het project) toegewezen worden (script 015): in het taakformulier en bij de actiepunten van een notitie staat onder 'Team' nu ook 'Klant en contacten van dit project'. De klant ziet zijn actiepunten in het portaal (banner op Welkom, paneel 'Jouw actiepunten' onder Verslagen, teller op het tabblad) en vinkt ze zelf af; in het Planbord staat zo'n taak met naam en label klant/aannemer.

- (1.15.0): Notities en verslagen per project (script 014): tabblad Notities op de projectfiche en een overzicht Notities in de hoofdnavigatie (zoeken over alle projecten, eigen open actiepunten). Soorten met sjabloon (vergadering, werfverslag, bespreking, feedback, notitie), datum, aanwezigen, verantwoordelijken (team én gekoppelde aannemers/contacten), actiepunten die meteen taken worden (met wie en deadline; open punten uit vorige verslagen staan klaar), en 'Delen met de klant': het verslag met actiepunten verschijnt in het portaal onder Verslagen en de klant krijgt een mail. Taken tonen uit welk verslag ze komen.

- (1.14.0): Akkoord-knop in het klantenportaal (script 013): op de meetstaat klik je 'Ter goedkeuring voorleggen' (de hele offerte of een meerwerkvoorstel; het Planbord bewaart een bevroren kopie met hoeveelheden en klantprijzen, met een uiterste reactiedatum, en mailt de klant). In het portaal verschijnt het tabblad Akkoord met het voorstel; de klant keurt goed met naam en vinkje, of stuurt een vraag/niet akkoord met opmerking. Bij akkoord springen offerteposten naar Akkoord (meerwerk krijgt een vinkje), BROS krijgt een melding op info@bros.be en de klant een bevestiging met het goedgekeurde overzicht. Paneel 'Goedkeuringen door de klant' op de meetstaat met logboek, Bekijken, Intrekken en Opnieuw voorleggen. Vereist sql/013_goedkeuringen.sql en het nieuwe drive/Code.gs.

- (1.13.1): Instellingen › Fasen: een fase die nog door projecten of taken gebruikt wordt, kan je nu verwijderen — het Planbord vraagt naar welke fase die projecten en taken verhuizen en verwijdert de fase daarna.

- (1.13.0): Medewerkers zien geen kostprijzen, marges of richtprijzen meer — ook niet in de database (script 012): kostprijs en marge staan in een aparte tabel die enkel beheer kan lezen; het team leest de meetstaat via een view met de verkoopprijs. Medewerkers werken verder met posten, hoeveelheden, status en klantprijzen; uurtarieven waren al enkel voor beheer. Vereist sql/012_prijzen_beheer.sql én het nieuwe drive/Code.gs (Yuki-koppeling).

- (1.12.2): Portaalmails (uitnodiging, wachtwoord) vertrekken vanuit archief@bros.be als dat adres in Gmail van brosburo@gmail.com als 'Send mail as'-alias staat (zie README); anders vanuit brosburo met archief@bros.be als antwoordadres.

- (1.12.0): Klantenportaal (map klant/, alleen-lezen): de bouwheer logt in met e-mail + wachtwoord en ziet Welkom (waar staat het project, zo werkt het bij BROS, aanspreekpunt), Meetstaat met verkoopprijzen, Facturatie (verzonden/betaalde facturen, nog te factureren), Planning per fase + gedeelde uren, gedeelde Documenten en Wie is wie; vuurwerk bij het eerste bezoek. Planbord: Dossier › Contacten → 'Portaal-toegang geven' (mail met persoonlijke link via het Drive-script), schakelaar 'delen met klant' bij documenten, Team → functie/foto/biografie, Instellingen → Klantenportaal (teksten + wie toegang heeft). Vereist sql/011_klantportaal.sql, het nieuwe drive/Code.gs (PORTAAL.SERVICE_KEY invullen, opnieuw deployen) en de portaal-URL bij Supabase Redirect URLs.

- (1.11.1): Updates komen nu zeker door: de scripts worden met een versienummer geladen en bij een nieuwe versie haalt het Planbord ze één keer stil vers op en herlaadt; 'Nu herladen' omzeilt de browsercache. Facturatie: een vordering (of voorschot) kan je nu ook op bedrag aanmaken — vul 'Bedrag excl. btw' in en de percentages per lot/post worden zo berekend dat de vordering precies op dat bedrag uitkomt en van de rest wordt afgehouden (bv. een factuur die al verstuurd was vóór de meetstaat in het Planbord stond). Bij een nog open vordering: vul het factuurbedrag in en klik 'Percentages afleiden uit € …'. Is het bedrag groter dan wat nog openstaat, dan gaan de percentages naar het maximum en meldt het Planbord het verschil. Geen databasewijziging.

- (1.10.2): Drive-map koppelen: als de opgeslagen mapnaam niet gevonden wordt, probeert het Planbord ook de klantnaam en een versie zonder oude koppeltekens/dubbele spaties; wijzig je de klantnaam vóór er een map gekoppeld is, dan volgt de Drive-map automatisch. Het Drive-script (drive/Code.gs) herkent nu ook mappen die enkel in hoofdletters, spaties of leestekens verschillen — opnieuw deployen om dat te activeren.

- (1.10.1): Login: wie via een uitnodigings- of herstellink binnenkomt, kiest eerst een wachtwoord; 'Wachtwoord vergeten?' op het loginscherm (herstelmail); knop 'Wachtwoord' in de kopbalk om je wachtwoord te wijzigen; duidelijke melding bij een vervallen link. Geen databasewijziging. Let op: Site URL in Supabase moet exact https://brosinterior.github.io/BROS-planbord/ zijn.

- (1.10.0): Meetstaat › knop 'Importeren uit Excel': een bestaande meetstaat (elk BROS-sjabloon, 2024 t/m 2026 DEF) inlezen als posten — voorbeeld per lot, status kiezen, bestaande posten vervangen of aanvullen, 10 %-budget uit het blad OVERZICHT als post in lot 21; de klantprijs uit de Excel komt binnen als prijs met marge 0 % zodat de totalen exact gelijk blijven. De meetstaten van 20 lopende projecten werden op 16/09/2026 zo in het Planbord gezet. Uren: ook op afgewerkte taken te registreren (staan onderaan in de takenlijst met een vinkje, of via '+ Uren' naast de taak op de projectfiche › Uren); optioneel begin- en einduur per registratie (uren worden berekend). Per taak een schakelaar 'Klant': de gepresteerde uren van die taak (met datum en tijdstip) zijn zichtbaar voor de klant — paneel 'Wat de klant ziet' op de projectfiche › Uren, met afdrukbare klantversie. Live-updates hersteld (één realtime-kanaal per tabel; tarieven zat niet in de publicatie waardoor het kanaal nooit werkte). Grote tabellen worden volledig geladen (in pagina's van 1000). Vereist sql/010_uren_klant.sql. 606 contacten geïmporteerd uit Yuki. Eerder: tabblad Contacten (sql/009), facturatie/vorderingsstaten (sql/008), meetstaat (sql/007), Drive-koppeling, laadscherm.
