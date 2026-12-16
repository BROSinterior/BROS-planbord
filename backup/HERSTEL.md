# Herstel na een incident — draaiboek (1.92)

Dit draaiboek hoort bij de nachtelijke back-up op de Mac mini (`backup/LEESMIJ.md`). Doelen (beslist in fase 1): **maximaal één dag dataverlies** (RPO 24 u) en **binnen één werkdag terug online** (RTO 8 u).

**Nodig in elk scenario:**

- het **wachtwoord van de versleutelde back-up** (in de wachtwoordkluis);
- toegang tot de Mac mini of de SSD;
- iemand met beheerrechten in Supabase, Google en GitHub.

Overal hieronder:

```
APP=~/Library/Application\ Support/BROS-backup; . "$APP/config.env"
export RESTIC_PASSWORD_COMMAND="security find-generic-password -s BROS-backup -a restic-wachtwoord -w"
R="$BACKUP_DOEL/restic"; restic -r "$R" snapshots          # welke momentopnamen er zijn
```

Op een andere Mac zonder sleutelhanger-item: `export RESTIC_PASSWORD='…uit de kluis…'` in plaats van de regel met `RESTIC_PASSWORD_COMMAND`.

## A. Eén bestand, document of record per ongeluk gewist

1. Zoek de laatste momentopname van vóór het wissen: `restic -r "$R" snapshots`.
2. Een **bestand** (foto, offerte, plan):
   ```
   restic -r "$R" find "naam-van-het-bestand.pdf"
   restic -r "$R" restore <id> --include "<pad uit find>" --target ~/herstel
   ```
   Daarna zelf terug opladen in het Planbord.
3. Een **Drive-document**: hetzelfde, onder `spiegel/drive/`. Google Docs staan er als .docx, .xlsx of .pptx.
4. **Rijen in de database** (bv. een gewist project):
   1. Zet de dump van die nacht terug: `restic -r "$R" restore <id> --include "$BACKUP_DOEL/spiegel/db" --target ~/herstel`.
   2. Lees hem in een tijdelijke databank, zoals `hersteltest.sh` doet.
   3. Zoek de rijen op en zet ze met een gericht `insert` terug.
   4. Laat dit nalezen voor je het in productie uitvoert.

## B. Het Supabase-project is verloren of onbruikbaar

1. Maak een **nieuw project** in Supabase, in dezelfde regio, met het Pro-plan. Noteer de project-ref, de URL en de sleutels.
2. Zet de **laatste dump** terug op de Mac mini:
   ```
   restic -r "$R" restore latest --include "$BACKUP_DOEL/spiegel/db" --target ~/herstel
   D=~/herstel$BACKUP_DOEL/spiegel/db
   URI='postgresql://postgres.<nieuwe-ref>:<wachtwoord>@<pooler-host>:5432/postgres'   # Connect › Session pooler (typ het wachtwoord zelf)
   ```
3. **Accounts eerst**, dan de rest:
   ```
   pg_restore --data-only --schema=auth -d "$URI" "$D/accounts.dump"
   pg_restore --no-owner -d "$URI" "$D/public.dump"
   psql "$URI" -f "$D/realtime.sql"
   psql "$URI" -f "$D/storage-regels.sql"
   pg_restore --data-only --schema=storage --table=buckets -d "$URI" "$D/accounts.dump"
   ```
   Meldingen over `bros_backup` of over rollen die al bestaan, mag je negeren.
4. **Bestanden terug:** maak in het nieuwe project een S3-sleutel (Storage › Settings) en kopieer de spiegel:
   ```
   restic -r "$R" restore latest --include "$BACKUP_DOEL/spiegel/opslag" --target ~/herstel
   RCLONE_CONFIG_NIEUW_TYPE=s3 RCLONE_CONFIG_NIEUW_PROVIDER=Other RCLONE_CONFIG_NIEUW_ENDPOINT=https://<nieuwe-ref>.storage.supabase.co/storage/v1/s3 \
   RCLONE_CONFIG_NIEUW_REGION=<regio> RCLONE_CONFIG_NIEUW_ACCESS_KEY_ID=… RCLONE_CONFIG_NIEUW_SECRET_ACCESS_KEY=… \
   rclone copy ~/herstel$BACKUP_DOEL/spiegel/opslag nieuw: --config /dev/null
   ```
5. **Edge Function** `assistent` opnieuw uitrollen vanuit `supabase/functions/assistent` en de secrets zetten (ANTHROPIC_API_KEY, OPENAI_API_KEY, uit de kluis).
6. **Koppelingen omzetten** naar het nieuwe project:
   - `config.js` (URL en publieke sleutel), daarna pushen;
   - de script properties van het Drive-script (PLANBORD_URL, PLANBORD_KEY, SERVICE_KEY);
   - de verwerker (`config.json` op de Mac mini);
   - de back-up (`config.env`, en `select public.backup_rechten();` na script 080).
7. **Controle:**
   - inloggen als beheerder en als testklant;
   - een project openen en de meetstaat bekijken;
   - een foto openen;
   - `bash tests/alles.sh` op een kopie draaien als dat kan.

Aan het einde zie je in het Planbord dezelfde projecten. Alle gebruikers loggen in met hun bestaande wachtwoord: de accounts zijn mee teruggezet.

## C. De Mac mini of de SSD is kapot of gestolen

De productie draait gewoon verder. Enkel de back-up stopt (het Planbord en de mail waarschuwen).

1. Is de **SSD** er nog: aansluiten op een andere Mac. De restic-opslag opent met het wachtwoord uit de kluis.
2. Is de **SSD** weg: neem de kopie buiten het kantoor (pakket E). Staat die nog niet aan, dan is er op dat moment geen back-up meer: installeer meteen opnieuw op een nieuwe SSD.
3. Een **nieuwe Mac mini**: LEESMIJ.md §2 tot §4 opnieuw. Wordt het restic-wachtwoord gevraagd, zet dan dat uit de kluis in de sleutelhanger *vóór* je `installeer.sh` uitvoert:
   ```
   security add-generic-password -U -s BROS-backup -a restic-wachtwoord -w
   ```
   Het script maakt dan geen nieuwe opslag aan maar gebruikt de bestaande.
4. Bij **diefstal**:
   - de S3-sleutel intrekken in Supabase;
   - het wachtwoord van `bros_backup` wijzigen;
   - de Drive-koppeling intrekken (Google-account › Beveiliging › Apps van derden: rclone);
   - de login verwerker@bros.be een nieuw wachtwoord geven.

   Dankzij FileVault en de versleutelde SSD is de inhoud zonder wachtwoorden niet leesbaar.

## D. Het Google-account brosburo is verloren of geblokkeerd

1. Eerst Google's eigen herstel (herstelnummer, herstelmail, herstelcodes uit de kluis).
2. Lukt dat niet:
   1. Maak een nieuw account.
   2. Zet `spiegel/drive/` terug (scenario A) en laad het op in de nieuwe Drive.
   3. Maak het Drive-script opnieuw aan uit `drive/Code.gs` (installatie bovenaan dat bestand) en vul de script properties in uit de kluis.
   4. Zet de nieuwe webapp-URL in het Planbord (Instellingen › Drive-koppeling).
   5. Koppel de back-up opnieuw aan Drive: `bash backup/installeer.sh --drive`.
3. **Mails:** het archief staat in `spiegel/gmail/` (één .eml per bericht, per jaar en maand). Een enkele mail open je met Mail. Een hele mailbox terugzetten in een nieuw account kan met Mail (sleep de .eml-bestanden naar een IMAP-map van het nieuwe account) of met een IMAP-hulpprogramma. Hou rekening met de uploadlimiet van Google (±500 MB per dag via IMAP): spreid het over meerdere dagen.

## E. Het GitHub-account of de repository is verloren

1. De volledige geschiedenis staat in `spiegel/code/BROS-planbord.git` (en op de laptop).
2. Maak een nieuwe repository, of een nieuw account, en push de spiegel:
   ```
   git -C "$BACKUP_DOEL/spiegel/code/BROS-planbord.git" push --mirror https://github.com/<nieuw>/BROS-planbord.git
   ```
3. Zet GitHub Pages aan (Settings › Pages, branch `main`). Pas de URL's aan op de plaatsen waar het oude adres staat: PLANBORD_URL in het Drive-script, uitnodigingsmails, `HANDLEIDING_URL`.

## Hersteltest

- **Elke maand** automatisch: `hersteltest.sh` zet de laatste dump terug in een tijdelijke databank, telt alle tabellen na en controleert 5 % van de versleutelde opslag.
- **Elk kwartaal** met de hand: scenario B, maar naar een **tijdelijk gratis Supabase-project**. Verwijder dat project daarna zelf.
- Noteer telkens hoe lang het duurde. Zo weten we of de 8 uur van het hersteldoel haalbaar zijn.
