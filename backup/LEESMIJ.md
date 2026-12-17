# Nachtelijke back-up op de Mac mini (1.92, Gmail sinds 1.93, noodoverzicht sinds 1.94)

Elke nacht om 02:30 maakt de Mac mini een volledige, versleutelde kopie van alles wat BROS nodig heeft om na een ramp terug op te starten. Dit is pakket B, C, D, F en G uit het continuïteitsplan (fase 2).

## 1. Wat de back-up doet

| Stap | Wat | Hoe | Leest | Schrijft |
|---|---|---|---|---|
| ssd | controleert of de SSD aangesloten is, niet de interne schijf is en niet vol zit | `df`, merkteken `.bros-backup-doel` | — | — |
| db | database: schema, functies, beveiligingsregels en data (public), accounts en bestandsgegevens (auth, storage) | `pg_dump` met de leesrol `bros_backup` | Supabase | `spiegel/db/` |
| opslag | alle bestanden uit de 11 buckets | `rclone sync` Supabase → SSD | Supabase Storage | `spiegel/opslag/` |
| drive | Google Drive van brosburo (Google Docs als Word/Excel/PowerPoint) | `rclone sync` met een alleen-lezen koppeling | Google Drive | `spiegel/drive/` |
| gmail | alle mails (map *Alle berichten*: alles behalve spam en prullenbak), één .eml per bericht | `gmail.py` via IMAP, alleen lezen, hooguit 1 GB per nacht | Gmail | `spiegel/gmail/` |
| nood | **noodoverzicht**: een leesbare kopie van het Planbord die zonder internet werkt (app + pdf per project), zie §9 | `nood.py` met de leesrol | database, spiegel | Google Drive › BROS/Noodoverzicht |
| code | spiegel van de GitHub-repository | `git clone --mirror` | GitHub | `spiegel/code/` |
| restic | versleutelde, ontdubbelde momentopname van de hele spiegel; bewaarschema 30 dagen, 12 weken, 24 maanden; elke zondag een volledige controle | `restic` | SSD | `restic/` |
| offsite | kopie buiten het kantoor (pakket E, staat nog uit) | `restic copy` | SSD | cloud |
| hersteltest | de eerste nacht van elke maand: laatste dump terugzetten in een tijdelijke databank en natellen (zie HERSTEL.md) | `hersteltest.sh` | SSD | tijdelijk, daarna gewist |

Het resultaat komt in het Planbord (**Instellingen › Back-up (Mac mini)**). Beheerders zien op het Overzicht een waarschuwing als er 30 uur geen geslaagde back-up was. Het Drive-script stuurt dan één mail per probleem.

**Wat de back-up nooit doet:** iets wijzigen of wissen in Supabase, Google Drive of GitHub, schijven formatteren, of iets buiten de map `BROS-backup` op de SSD aanraken. `rclone sync` werkt alleen van de bron naar de SSD. Wat in de bron verdwijnt, verdwijnt ook uit de spiegel, maar blijft in de restic-momentopnamen volgens het bewaarschema.

**Waar staat wat:**

- Scripts en instellingen (geen geheimen): `~/Library/Application Support/BROS-backup/`
- Geheimen: sleutelhanger van de Mac mini, dienst `BROS-backup` (db-wachtwoord, s3-sleutel-id, s3-geheim, restic-wachtwoord, drive-token, gmail-app-wachtwoord)
- Back-up: `/Volumes/<SSD>/BROS-backup/` (spiegel, restic, logboek)
- Logboek: `~/Library/Logs/BROS-backup.log`

## 2. Vooraf, eenmalig en zelf (systeeminstellingen)

1. **FileVault aan** op de Mac mini (Systeeminstellingen › Privacy en beveiliging › FileVault). Herstelsleutel in de wachtwoordkluis.
2. **Energie:** "Start automatisch op na stroomonderbreking" aan en "Voorkom automatisch in slaap gaan" aan (Systeeminstellingen › Energie). Met FileVault aan wacht de Mac mini na een stroomonderbreking op het wachtwoord; de waarschuwing in het Planbord laat dat zien.
3. **De SSD:** moet APFS zijn en versleuteld. Versleutelen wist niets: Finder › rechtsklik op de SSD › *Codeer "…"*. Zet dat wachtwoord in de kluis. **Is de SSD geen APFS (bv. exFAT), formatteer dan niet zomaar:** kijk eerst na wat erop staat en beslis samen. Het installatiescript formatteert nooit.
4. **Wachtwoordkluis** klaar, met een tweede vertrouwenspersoon (pakket H).

## 3. Supabase voorbereiden

1. **Databasescripts 080, 081 en 082** uitvoeren (zoals altijd: `bash deploy/online-zetten.sh`, of plakken in de SQL Editor). Controle van 082: `true | true | 82`. Geeft het eerste getal `false`, voer dan in de SQL Editor `grant pg_read_all_data to bros_backup;` uit. Staat er bij het eerste getal iets anders dan 0, voer dan `select * from public.backup_controle();` uit en bezorg het resultaat. (Na enkel 080 kan het middelste getal hoger dan 0 zijn door interne hulptabellen van Supabase; 081 laat die buiten de controle.)
2. **S3-toegang voor Storage:** Supabase › Storage › Settings › *S3 Connection*: zet het S3-protocol aan en maak een *access key* (naam `bros-backup-macmini`). Hou het venster open: het installatiescript vraagt de twee waarden. Deze sleutel geeft volledige toegang tot Storage; hij komt enkel in de sleutelhanger van de Mac mini en het script gebruikt hem alleen om te lezen. Intrekken kan altijd op dezelfde plek.
3. **Session pooler:** Supabase › Connect › *Session pooler*: noteer de host (iets als `aws-0-eu-central-1.pooler.supabase.com`).

## 4. Installeren

Op de Mac mini, ingelogd als `bros`, in Terminal:

```
cd <map van de repository> && git pull
bash backup/installeer.sh
```

Het script doet zeven stappen en vraagt enkel wat nog ontbreekt:

1. installeert `postgresql@17` (enkel de programma's; de Postgres-dienst wordt niet gestart), `restic` en `rclone`;
2. controleert de SSD (APFS, versleuteld, niet de interne schijf) en maakt de map `BROS-backup`;
3. maakt de instellingen (project, pooler-host, S3-adres);
4. zet de geheimen in de sleutelhanger:
   - het **wachtwoord van de leesrol** wordt aangemaakt. Het script toont één regel `alter role bros_backup with login password '…';` die je zelf in de SQL Editor plakt en uitvoert;
   - de **S3-sleutel** van stap 3.2;
   - het **wachtwoord van de versleutelde back-up** wordt aangemaakt en één keer getoond. **Zet het in de wachtwoordkluis.** Zonder dit wachtwoord is de back-up onbruikbaar, ook voor jou;
5. maakt de versleutelde opslag op de SSD;
6. koppelt Google Drive (alleen lezen): log in de browser in als brosburo. Kan ook later met `bash backup/installeer.sh --drive`. Daarna het **Gmail-archief**:
   - zet tweestapsverificatie aan op het Google-account (als dat nog niet zo is);
   - maak op https://myaccount.google.com/apppasswords een app-wachtwoord met de naam *BROS back-up Mac mini*;
   - plak de 16 letters wanneer het script erom vraagt. Het script controleert ze meteen bij Gmail. Kan ook later met `bash backup/installeer.sh --gmail`;
7. zet de nachtelijke taak `be.bros.backup` (02:30) en biedt een eerste back-up aan.

`bash backup/installeer.sh --controle` toont wat klaarstaat, zonder iets te wijzigen.

## 5. Nakijken na de eerste nacht

- Planbord › Instellingen › **Back-up (Mac mini)**: "in orde", met per stap een korte uitleg.
- Of op de Mac mini: `cat "/Volumes/<SSD>/BROS-backup/logboek/laatste.json"`.

## 6. Als de back-up niet lukt

| Melding | Oorzaak | Wat te doen |
|---|---|---|
| ssd: back-upmap niet gevonden | SSD los of niet gekoppeld | SSD aansluiten; de volgende nacht loopt hij vanzelf. Meteen: `bash ~/Library/Application\ Support/BROS-backup/bros-backup.sh` |
| ssd: bijna vol | minder dan 10 % vrij | Bewaarschema inkorten (`BEWAAR` in config.env) of een grotere SSD. Nooit zelf mappen in `restic/` wissen |
| db: geen verbinding | internet weg, pooler-host gewijzigd, wachtwoord van bros_backup gewijzigd | Host nakijken in Supabase › Connect; wachtwoord opnieuw zetten: `security delete-generic-password -s BROS-backup -a db-wachtwoord` en `bash backup/installeer.sh` |
| db: … permission denied for schema auth | de leesrol mag de accounts niet lezen | In de SQL Editor: `grant pg_read_all_data to bros_backup;` (script 082) |
| db: onvolledig, NIET leesbaar: … | een nieuw databasescript maakte een tabel zonder leesregel voor de back-up | In de SQL Editor: `select public.backup_rechten();` |
| opslag: rclone … AccessDenied | S3-sleutel ingetrokken of S3 uitgeschakeld | Nieuwe sleutel (§3.2), oude uit de sleutelhanger halen en `installeer.sh` opnieuw |
| drive: … invalid_grant | Google trok de koppeling in (wachtwoord gewijzigd) | `bash backup/installeer.sh --drive` |
| gmail: … eerste kopie bezig | normaal de eerste weken: Google laat ±2,5 GB per dag toe, de back-up haalt er 1 GB per nacht | niets; het percentage stijgt elke nacht |
| gmail: … Invalid credentials | app-wachtwoord ingetrokken of Google-wachtwoord gewijzigd | nieuw app-wachtwoord en `bash backup/installeer.sh --gmail` |
| gmail: … daglimiet bereikt | een ander programma (bv. Mail op een laptop) haalde die dag ook veel op | niets; de volgende nacht gaat hij verder |
| restic: … wrong password | wachtwoord in de sleutelhanger klopt niet | Uit de kluis terugzetten: `security add-generic-password -U -s BROS-backup -a restic-wachtwoord -w` |
| hersteltest: MISLUKT | de terugzetting gaf andere aantallen | `bash ~/Library/Application\ Support/BROS-backup/hersteltest.sh` toont welke tabel; melden. Logtabellen (pb_wijzigingen) die tijdens de back-up een paar rijen verschuiven, tellen niet als fout. De back-up zelf blijft bewaard |
| geen melding in het Planbord, wel een lokaal logboek | de login van de verwerker werkt niet | `python3 ~/Library/Application\ Support/BROS-verwerker/bros_verwerker.py controle` |
| geen enkele melding sinds dagen | Mac mini uit, slaapstand of wacht op FileVault na een stroomonderbreking | Mac mini aanzetten en inloggen |

## 7. Met de hand

```
APP=~/Library/Application\ Support/BROS-backup
bash "$APP/bros-backup.sh"                       # alles, zoals 's nachts
bash "$APP/bros-backup.sh" --stap db             # één stap (telt niet als nachtelijke back-up)
bash "$APP/bros-backup.sh" --stap hersteltest    # de hersteltest nu
```

Een update van de scripts: `git pull` en `bash backup/installeer.sh` (wat er al is, blijft).

## 8. Over het Gmail-archief

- **Alleen lezen:** de map wordt geopend met EXAMINE en berichten worden met BODY.PEEK opgehaald. Er wordt niets als gelezen gemarkeerd, verplaatst of gewist.
- **Daglimiet van Google:** IMAP-downloads mogen ±2,5 GB per dag zijn; daarboven blokkeert Google het account tijdelijk, ook voor de mails van het Planbord. Daarom haalt de back-up hooguit `GMAIL_BUDGET_MB` (standaard 1000) per nacht. De eerste volledige kopie van ±51 GB duurt zo ongeveer 7 weken; in het Planbord staat dan "bezig" met het percentage, en dat telt niet als fout.
- **Sneller een volledige kopie?** Eén keer een export via https://takeout.google.com (enkel *Mail*). Die telt niet mee voor de IMAP-daglimiet. Bewaar het bestand op de SSD in `BROS-backup/takeout/`.
- **Een archief, geen spiegel:** een mail die in Gmail gewist wordt, blijft in het archief staan.
- **Openen:** een .eml-bestand opent met Mail (dubbelklik). Terugzetten in een mailbox: zie HERSTEL.md, scenario D.

## 9. Noodoverzicht (zonder internet)

Elke nacht maakt de Mac mini na de back-up een **leesbare kopie van het Planbord** in Google Drive, in de map **BROS/Noodoverzicht**:

- **`index.html`**: een app die je opent met een dubbelklik, ook zonder internet. Ze toont:
  - de projecten die actief zijn of in de laatste 12 maanden liepen, met zoeken;
  - per project: gegevens en contacten, taken, de meetstaat met kost, marge en commissie, de facturatie, werfpunten, verslagen en documenten;
  - alle contacten (met gsm- en maillinks) en het team.
- **`bestanden/`**: de bestanden uit het Planbord zelf (werffoto's, overeenkomsten, opleveringen, ontwerpen, aannemersfacturen, offertes, renders). Geluidsopnames en kastickets zitten er niet bij.
- **`pdf/`**: per project één pdf, voor de gsm.
- De **documenten uit de Drive-projectmappen** worden gelinkt naar `BROS/PROJECTEN/…`. Ze openen zonder internet als die map offline beschikbaar is; anders via "online".

**Eenmalig instellen**

1. Op de Mac mini: `bash backup/installeer.sh --nood`. Google Drive voor desktop moet daar draaien, ingelogd als het account van de projectmappen.
2. Op je laptop: Finder › Google Drive › BROS. Rechtsklik op **Noodoverzicht** en op **PROJECTEN** › *Offline beschikbaar maken*.
3. Op je gsm: in de Drive-app de pdf's van je lopende projecten › ⋮ › *Offline beschikbaar maken*.

**Goed om te weten**

- **Alleen lezen.** De stand is die van de vorige nacht; ze staat bovenaan in de app.
- **Vertrouwelijk.** Het overzicht bevat klantgegevens, prijzen, kost, marge en commissie. Het staat enkel in jullie Google Drive en op toestellen met FileVault en een code.
- **Eigen map.** Het script schrijft enkel in de map met het merkteken `.bros-noodoverzicht`. Een bestaande map zonder dat merkteken raakt het nooit aan. Wat uit het Planbord verdwijnt, verdwijnt ook uit `bestanden/` en `pdf/` van het noodoverzicht, maar blijft in de back-up op de SSD.
- **Pdf's** maakt het script met PyMuPDF uit de Plan2CAD-omgeving van de verwerker. Ontbreekt die, dan werkt de app wel, maar komen er geen pdf's.
