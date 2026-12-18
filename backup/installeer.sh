#!/bin/bash
# BROS — nachtelijke back-up op de Mac mini installeren of bijwerken (1.92, continuïteit fase 2). Zie LEESMIJ.md.
#   bash installeer.sh            installeren of bijwerken (vraagt wat nog ontbreekt; wat er al is, blijft)
#   bash installeer.sh --drive    Google Drive (alleen-lezen) koppelen of opnieuw koppelen
#   bash installeer.sh --gmail    het Gmail-archief instellen (app-wachtwoord) of het wachtwoord vervangen
#   bash installeer.sh --nood     het noodoverzicht (leesbare kopie zonder internet, in Google Drive) instellen
#   bash installeer.sh --controle enkel controleren wat er klaarstaat (verandert niets)
# FORMATTEERT EN WIST NOOIT IETS. Verandert geen systeeminstellingen (FileVault, energie): die zet je zelf (LEESMIJ.md §2).
# Geheimen gaan enkel naar de sleutelhanger van de Mac mini (dienst BROS-backup); je typt ze nooit in een chat.
set -euo pipefail
HIER="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/Library/Application Support/BROS-backup"
CONF="$APP/config.env"
PLIST="$HOME/Library/LaunchAgents/be.bros.backup.plist"
DIENST="gui/$(id -u)/be.bros.backup"
VW_CONF="$HOME/Library/Application Support/BROS-verwerker/config.json"
MODUS="${1:-}"

[ "$(uname -s)" = "Darwin" ] || { echo "Dit script is voor macOS (de Mac mini)."; exit 1; }
command -v brew >/dev/null || { echo "Installeer eerst Homebrew: https://brew.sh"; exit 1; }
heeft() { security find-generic-password -s BROS-backup -a "$1" >/dev/null 2>&1; }
bewaar() { security add-generic-password -U -s BROS-backup -a "$1" -w "$2"; }
vraag() { local a; read -r -p "  $1 " a; printf '%s' "$a"; }
mkdir -p "$APP" "$HOME/Library/Logs" "$HOME/Library/LaunchAgents"

controle() {
  echo "Controle:"
  for p in pg_dump restic rclone; do printf '  %-10s %s\n' "$p" "$(command -v "$p" || ls "$(brew --prefix)/opt/postgresql@17/bin/$p" 2>/dev/null || echo 'ONTBREEKT')"; done
  [ -f "$CONF" ] && echo "  instellingen: $CONF" || echo "  instellingen: ONTBREKEN"
  for g in db-wachtwoord restic-wachtwoord s3-sleutel-id s3-geheim drive-token gmail-app-wachtwoord; do printf '  sleutelhanger %-18s %s\n' "$g" "$(heeft "$g" && echo aanwezig || echo ontbreekt)"; done
  launchctl print "$DIENST" >/dev/null 2>&1 && echo "  nachtelijke taak be.bros.backup: actief" || echo "  nachtelijke taak be.bros.backup: niet actief"
}
[ "$MODUS" = "--controle" ] && { controle; exit 0; }

drive_koppelen() {
  echo "Google Drive koppelen (alleen lezen). Er opent een browservenster: log in als het Google-account van de projectmappen"
  echo "(brosburo) en sta 'Bestanden in Google Drive bekijken' toe. Dit geeft GEEN recht om iets te wijzigen of te wissen."
  local T; T="$(mktemp -d)"; chmod 700 "$T"
  if rclone config create brosdrive drive scope=drive.readonly --config "$T/rclone.conf" >/dev/null; then
    local tok; tok="$(rclone config dump --config "$T/rclone.conf" | python3 -c 'import json,sys; print(json.load(sys.stdin)["brosdrive"]["token"])')"
    if [ -n "$tok" ]; then bewaar drive-token "$tok" && echo "  Google Drive gekoppeld (token in de sleutelhanger, niet op schijf)."; else echo "  Geen token ontvangen — probeer opnieuw met: bash installeer.sh --drive"; fi
    tok=""
  else echo "  Koppelen lukte niet — probeer later opnieuw met: bash installeer.sh --drive"; fi
  rm -rf "$T"
}
if [ "$MODUS" = "--drive" ]; then drive_koppelen; exit 0; fi

gmail_koppelen() {
  [ -f "$CONF" ] || { echo "  Voer eerst de volledige installatie uit (zonder --gmail)."; return 1; }
  # shellcheck disable=SC1090
  . "$CONF"
  echo "Gmail-archief (alleen lezen). Nodig: tweestapsverificatie aan op het Google-account, daarna een app-wachtwoord:"
  echo "  https://myaccount.google.com/apppasswords  › naam 'BROS back-up Mac mini' › Maken › de 16 letters kopiëren."
  local ADRES="${GMAIL_ADRES:-}"
  [ -n "$ADRES" ] || ADRES="$(vraag "Gmail-adres van het account (dat van de projectmappen):")"
  read -r -s -p "  Plak het app-wachtwoord (je ziet niets): " APW; echo
  # Alleen de letters houden: kopiëren vanop de Google-pagina brengt soms harde spaties of onzichtbare tekens mee.
  APW="$(printf '%s' "$APW" | LC_ALL=C tr 'A-Z' 'a-z' | LC_ALL=C tr -dc 'a-z')"
  [ "${#APW}" -eq 16 ] || { echo "  Een app-wachtwoord heeft 16 letters (zonder spaties); na opkuis blijven er ${#APW} over. Typ de 16 letters anders over. Niets bewaard."; APW=""; return 1; }
  if printf '%s' "$APW" | python3 -c 'import imaplib,sys; m=imaplib.IMAP4_SSL("imap.gmail.com", timeout=30); m.login(sys.argv[1], sys.stdin.read()); m.logout()' "$ADRES" 2>/dev/null; then
    bewaar gmail-app-wachtwoord "$APW"; APW=""
    grep -q '^GMAIL_ADRES=' "$CONF" || printf 'GMAIL_ADRES="%s"\nGMAIL_BUDGET_MB="1000"\n' "$ADRES" >> "$CONF"
    echo "  Gmail aanvaardt het wachtwoord. Elke nacht wordt hooguit 1 GB opgehaald (Google laat ±2,5 GB per dag toe); de eerste volledige kopie duurt dus enkele weken."
  else APW=""; echo "  Gmail weigert dit adres of wachtwoord (of IMAP staat uit in de Gmail-instellingen). Niets bewaard."; return 1; fi
}
if [ "$MODUS" = "--gmail" ]; then gmail_koppelen; exit $?; fi

nood_instellen() {
  [ -f "$CONF" ] || { echo "  Voer eerst de volledige installatie uit (zonder --nood)."; return 1; }
  # shellcheck disable=SC1090
  . "$CONF"
  local BASIS="" k
  for k in "$HOME"/Library/CloudStorage/GoogleDrive-*/"Mijn Drive" "$HOME"/Library/CloudStorage/GoogleDrive-*/"My Drive"; do
    [ -d "$k/BROS/PROJECTEN" ] && { BASIS="$k/BROS"; break; }
  done
  if [ -z "$BASIS" ]; then echo "  Google Drive voor desktop met de map BROS/PROJECTEN niet gevonden. Open Google Drive voor desktop (ingelogd als het account van de projectmappen) en voer daarna 'bash installeer.sh --nood' uit."; return 1; fi
  local MAP="$BASIS/Noodoverzicht"
  if [ -d "$MAP" ] && [ -n "$(ls -A "$MAP" 2>/dev/null)" ] && [ ! -f "$MAP/.bros-noodoverzicht" ]; then echo "  $MAP bestaat al en is niet van het noodoverzicht — niets aangeraakt. Hernoem die map eerst."; return 1; fi
  local PY="python3" V="$HOME/Library/Application Support/BROS-verwerker/plan2cad-venv/bin/python"
  if [ -x "$V" ] && "$V" -c "import pymupdf" 2>/dev/null; then PY="$V"; echo "  pdf's per project: ja (PyMuPDF van Plan2CAD)"; else echo "  pdf's per project: nee (PyMuPDF niet gevonden; de app werkt wel)"; fi
  grep -v -e '^NOOD_MAP=' -e '^NOOD_PY=' "$CONF" > "$CONF.nieuw"; printf 'NOOD_MAP="%s"\nNOOD_PY="%s"\n' "$MAP" "$PY" >> "$CONF.nieuw"; cat "$CONF.nieuw" > "$CONF"; rm -f "$CONF.nieuw"
  echo "  Noodoverzicht: $MAP (elke nacht vernieuwd)."
  echo "  Op je laptop: Google Drive › BROS › rechtsklik op 'Noodoverzicht' en op 'PROJECTEN' › Offline beschikbaar."
}
if [ "$MODUS" = "--nood" ]; then nood_instellen; exit $?; fi

echo "1/7 Programma's (Homebrew): postgresql@17 (pg_dump en de hersteltest), restic, rclone"
brew install postgresql@17 restic rclone >/dev/null 2>&1 || brew upgrade postgresql@17 restic rclone >/dev/null 2>&1 || true
PGB="$(brew --prefix)/opt/postgresql@17/bin"; [ -x "$PGB/pg_dump" ] || { echo "  pg_dump niet gevonden na 'brew install postgresql@17'"; exit 1; }
echo "  pg_dump $("$PGB/pg_dump" --version | awk '{print $3}') · $(restic version | awk '{print $1, $2}') · $(rclone version | head -1)"
echo "  (de Postgres-dienst zelf wordt NIET gestart; enkel de hersteltest start tijdelijk een eigen databank)"

echo "2/7 De SSD"
if [ -f "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"; echo "  back-upmap: $BACKUP_DOEL"
else
  echo "  Aangesloten schijven:"; ls -1 /Volumes | grep -v "^Macintosh HD" | sed 's/^/    /'
  NAAM="$(vraag "Naam van de SSD zoals hierboven (bv. BROS SSD):")"
  SSD="/Volumes/$NAAM"; [ -d "$SSD" ] || { echo "  $SSD bestaat niet."; exit 1; }
  BACKUP_DOEL="$SSD/BROS-backup"
fi
SSD="$(dirname "$BACKUP_DOEL")"
INFO="$(diskutil info "$SSD" 2>/dev/null || true)"
echo "$INFO" | grep -q "APFS" || { echo "  De SSD is niet als APFS geformatteerd. Dit script formatteert NOOIT zelf. Zie LEESMIJ.md §2 en vraag eerst na wat erop staat."; exit 1; }
if ! echo "$INFO" | grep -Eq "FileVault: +Yes|Encrypted: +Yes"; then
  echo "  De SSD is niet versleuteld. Doe dit eerst zelf (dit wist niets): Finder › rechtsklik op de SSD › 'Codeer \"$(basename "$SSD")\"…'"
  echo "  Bewaar dat wachtwoord in de wachtwoordkluis. Voer daarna dit script opnieuw uit."; exit 1
fi
[ "$(df -P "$SSD" | awk 'NR==2{print $1}')" != "$(df -P / | awk 'NR==2{print $1}')" ] || { echo "  $SSD ligt op de interne schijf, niet op de SSD."; exit 1; }
mkdir -p "$BACKUP_DOEL/spiegel" "$BACKUP_DOEL/logboek"; touch "$BACKUP_DOEL/.bros-backup-doel"
echo "  $BACKUP_DOEL: APFS, versleuteld, $(df -Pk "$SSD" | awk 'NR==2{printf "%.0f GB vrij", $4/1048576}')"

echo "3/7 Instellingen"
if [ ! -f "$CONF" ]; then
  REF="$(python3 -c 'import json,sys,re; u=json.load(open(sys.argv[1]))["supabase_url"]; print(re.sub(r"^https://([^.]+)\..*$", r"\1", u))' "$VW_CONF" 2>/dev/null || true)"
  [ -n "$REF" ] || REF="$(vraag "Supabase project-ref (het stuk vóór .supabase.co):")"
  echo "  Supabase › Connect › 'Session pooler': kopieer de host (iets als aws-0-eu-central-1.pooler.supabase.com)."
  HOST="$(vraag "Host van de session pooler:")"
  REGIO="$(printf '%s' "$HOST" | sed -E 's/^aws-[0-9]+-([a-z0-9-]+)\.pooler\.supabase\.com$/\1/')"
  [ "$REGIO" != "$HOST" ] || REGIO="$(vraag "Regio van het project (bv. eu-central-1):")"
  cat > "$CONF" <<CFEOF
# BROS back-up — instellingen (geen geheimen; die staan in de sleutelhanger, dienst BROS-backup)
BACKUP_DOEL="$BACKUP_DOEL"
DB_HOST="$HOST"
DB_PORT="5432"
DB_NAME="postgres"
DB_USER="bros_backup.$REF"
DB_SSL="require"
S3_ENDPOINT="https://$REF.storage.supabase.co/storage/v1/s3"
S3_REGIO="$REGIO"
REPO_URL="https://github.com/BROSinterior/BROS-planbord.git"
BEWAAR="--keep-daily 30 --keep-weekly 12 --keep-monthly 24"
OFFSITE_REPO=""
CFEOF
  chmod 600 "$CONF"; echo "  $CONF gemaakt"
else echo "  bestaat al (niet overschreven)"; fi

echo "4/7 Geheimen in de sleutelhanger (dienst BROS-backup)"
if heeft db-wachtwoord; then echo "  databasewachtwoord van bros_backup: aanwezig"
else
  PW="$(openssl rand -base64 30 | tr -d '/+=' | cut -c1-32)"; bewaar db-wachtwoord "$PW"
  echo "  Nieuw wachtwoord voor de leesrol bros_backup aangemaakt en bewaard. Plak deze regel nu zelf in Supabase › SQL Editor › Run:"
  echo
  echo "    alter role bros_backup with login password '$PW';"
  echo
  PW=""; read -r -p "  Gedaan? Druk Enter om verder te gaan. " _; clear 2>/dev/null || true
fi
if heeft s3-sleutel-id && heeft s3-geheim; then echo "  S3-sleutel voor Storage: aanwezig"
else
  echo "  Supabase › Storage › Settings › S3 Connection › 'New access key' (naam: bros-backup-macmini)."
  read -r -p "  Access key ID: " ID; read -r -s -p "  Secret access key (je ziet niets): " SEC; echo
  [ -n "$ID" ] && [ -n "$SEC" ] && bewaar s3-sleutel-id "$ID" && bewaar s3-geheim "$SEC" && echo "  bewaard"; ID=""; SEC=""
fi
NIEUW_RESTIC=0
if heeft restic-wachtwoord; then echo "  wachtwoord van de versleutelde back-up: aanwezig"
else
  RW="$(openssl rand -base64 36 | tr -d '/+=' | cut -c1-40)"; bewaar restic-wachtwoord "$RW"; NIEUW_RESTIC=1
  echo
  echo "  ┌─ BELANGRIJK ─────────────────────────────────────────────────────────────────────┐"
  echo "  │ Wachtwoord van de versleutelde back-up. ZONDER dit wachtwoord is de back-up      │"
  echo "  │ onbruikbaar, ook voor jou. Zet het NU in de wachtwoordkluis (niet in een chat):  │"
  echo "  │   $RW"
  echo "  └──────────────────────────────────────────────────────────────────────────────────┘"
  RW=""; read -r -p "  Staat het in de kluis? Typ 'ja': " JA; [ "$JA" = "ja" ] || { echo "  Gestopt. Het wachtwoord staat al in de sleutelhanger; voer het script opnieuw uit als het in de kluis staat."; exit 1; }
  clear 2>/dev/null || true
fi
export RESTIC_PASSWORD_COMMAND="security find-generic-password -s BROS-backup -a restic-wachtwoord -w"

echo "5/7 Versleutelde opslag (restic) op de SSD"
if [ -f "$BACKUP_DOEL/restic/config" ]; then echo "  bestaat al: $BACKUP_DOEL/restic"
  restic -r "$BACKUP_DOEL/restic" cat config >/dev/null 2>&1 || { echo "  LET OP: het wachtwoord in de sleutelhanger opent deze opslag niet. Niets gewijzigd."; exit 1; }
elif [ "$NIEUW_RESTIC" = 1 ] || [ ! -e "$BACKUP_DOEL/restic" ]; then restic -r "$BACKUP_DOEL/restic" init -q && echo "  aangemaakt: $BACKUP_DOEL/restic"
else echo "  $BACKUP_DOEL/restic bestaat maar is geen restic-opslag — niets aangeraakt. Kijk na wat erin staat."; exit 1; fi

echo "6/7 Google Drive, Gmail en het noodoverzicht"
if heeft drive-token; then echo "  Google Drive: gekoppeld"
else JN="$(vraag "Google Drive nu koppelen? (j/n)")"; if [ "$JN" = "j" ]; then drive_koppelen; else echo "  later: bash installeer.sh --drive"; fi; fi
if heeft gmail-app-wachtwoord; then echo "  Gmail: ingesteld"
else JN="$(vraag "Gmail-archief nu instellen? (j/n)")"; if [ "$JN" = "j" ]; then gmail_koppelen || echo "  later: bash installeer.sh --gmail"; else echo "  later: bash installeer.sh --gmail"; fi; fi
if grep -q '^NOOD_MAP=' "$CONF" 2>/dev/null; then echo "  Noodoverzicht: ingesteld"
else nood_instellen || echo "  later: bash installeer.sh --nood"; fi

echo "7/7 Scripts en nachtelijke taak (02:30)"
for f in bros-backup.sh hersteltest.sh meld.py gmail.py nood.py; do cp "$HIER/$f" "$APP/$f"; done
mkdir -p "$APP/nood" && cp "$HIER/nood/index.html" "$APP/nood/index.html"
cp "$HIER/../tests/lib/stubs.sql" "$APP/supabase-basis.sql"
chmod 700 "$APP"/*.sh
cat > "$PLIST" <<PLEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>be.bros.backup</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$APP/bros-backup.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PGB:$(brew --prefix)/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>30</integer></dict>
  <key>Nice</key><integer>10</integer>
  <key>LowPriorityIO</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/BROS-backup.launchd.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/BROS-backup.launchd.log</string>
</dict></plist>
PLEOF
launchctl bootout "$DIENST" 2>/dev/null || true
for _ in $(seq 1 20); do launchctl print "$DIENST" >/dev/null 2>&1 || break; sleep 1; done
launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || { sleep 3; launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || true; }
launchctl print "$DIENST" >/dev/null 2>&1 && echo "  nachtelijke taak be.bros.backup: actief (elke nacht om 02:30)" || echo "  Nachtelijke taak niet gestart — herstart de Mac mini of zie LEESMIJ.md"
echo
controle
echo
JN="$(vraag "Nu meteen een eerste volledige back-up maken? Dat kan even duren. (j/n)")"
if [ "$JN" = "j" ]; then bash "$APP/bros-backup.sh"; echo "Resultaat: $BACKUP_DOEL/logboek/laatste.json — en in het Planbord onder Instellingen › Back-up (Mac mini)."; fi
echo "Klaar. Logboek: ~/Library/Logs/BROS-backup.log"
