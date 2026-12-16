#!/bin/bash
# BROS — nachtelijke back-up op de Mac mini (1.92, continuïteit fase 2). Zie LEESMIJ.md.
# LEEST enkel uit Supabase (database via de leesrol bros_backup, bestanden), Google Drive (alleen-lezen) en GitHub.
# SCHRIJFT enkel in de back-upmap op de SSD en meldt het resultaat in het Planbord. Wist of formatteert nooit iets anders.
#   bash bros-backup.sh                 alle stappen (zo draait hij elke nacht om 02:30)
#   bash bros-backup.sh --stap db       één stap: db, opslag, drive, gmail, code, nood, restic, offsite, hersteltest
#   bash bros-backup.sh --niet-melden   niets naar het Planbord sturen (proefrun)
# Werkt met de bash 3.2 van macOS. Geheimen komen uit de sleutelhanger (dienst BROS-backup), nooit uit bestanden of de opdrachtregel.
set -uo pipefail
VERSIE="1.94.0"
HIER="$(cd "$(dirname "$0")" && pwd)"
APP="${BROS_BACKUP_APP:-$HOME/Library/Application Support/BROS-backup}"
CONF="$APP/config.env"
LOG="${BROS_BACKUP_LOG:-$HOME/Library/Logs/BROS-backup.log}"
ENKEL=""; MELDEN=1
while [ $# -gt 0 ]; do
  case "$1" in
    --stap) ENKEL="${2:-}"; shift 2;;
    --niet-melden) MELDEN=0; shift;;
    *) echo "Onbekende optie: $1"; exit 2;;
  esac
done
[ -f "$CONF" ] || { echo "Geen instellingen ($CONF) — voer eerst installeer.sh uit."; exit 2; }
# shellcheck disable=SC1090
. "$CONF"
if command -v brew >/dev/null 2>&1; then PATH="$(brew --prefix)/opt/postgresql@17/bin:$(brew --prefix)/bin:$PATH"; fi
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
mkdir -p "$(dirname "$LOG")"
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; [ -t 1 ] && printf '%s\n' "$*"; return 0; }

# ---------- geheimen: sleutelhanger (macOS) of, enkel in de testomgeving, BROS_G_<NAAM> ----------
geheim() {
  if [ -n "${BROS_TEST_GEHEIMEN:-}" ]; then local v; v="BROS_G_$(printf '%s' "$1" | tr 'a-z-' 'A-Z_')"; printf '%s' "${!v:-}"
  else security find-generic-password -s BROS-backup -a "$1" -w 2>/dev/null; fi
}
if [ -n "${BROS_TEST_GEHEIMEN:-}" ]; then export RESTIC_PASSWORD_COMMAND="printenv BROS_G_RESTIC_WACHTWOORD"
else export RESTIC_PASSWORD_COMMAND="security find-generic-password -s BROS-backup -a restic-wachtwoord -w"; fi

DOEL="${BACKUP_DOEL:?BACKUP_DOEL ontbreekt in config.env}"
SP="$DOEL/spiegel"; REPO="$DOEL/restic"
TMPW="$(mktemp -d "${TMPDIR:-/tmp}/bros-backup.XXXXXX")"; chmod 700 "$TMPW"
STATUS="$TMPW/status"; : > "$STATUS"
START=$(date +%s)
opruimen() { rm -rf "$TMPW"; rmdir "$APP/bezig.lock" 2>/dev/null || true; }
trap opruimen EXIT
# stap|status|detail   status: ok · fout · onvolledig · uit (niet ingesteld) · bezig (Gmail: eerste kopie loopt nog)
zet() { printf '%s|%s|%s\n' "$1" "$2" "$(printf '%s' "$3" | tr '\n|' '  ' | cut -c1-300)" >> "$STATUS"; log "[$1] $2 — $3"; }
doen() { [ -z "$ENKEL" ] || [ "$ENKEL" = "$1" ]; }
mb() { du -sk "$1" 2>/dev/null | awk '{printf "%.1f MB", $1/1024}'; }

# ---------- 0. veiligheidscontroles: SSD aangesloten, niet de interne schijf, geen tweede run tegelijk ----------
if ! mkdir "$APP/bezig.lock" 2>/dev/null; then
  if [ -n "$(find "$APP/bezig.lock" -maxdepth 0 -mmin +720 2>/dev/null)" ]; then rmdir "$APP/bezig.lock"; mkdir "$APP/bezig.lock"
  else log "Er loopt al een back-up — gestopt."; trap - EXIT; rm -rf "$TMPW"; exit 0; fi
fi
log "=== back-up $VERSIE gestart${ENKEL:+ (enkel $ENKEL)}"
SSD_OK=1
if [ ! -f "$DOEL/.bros-backup-doel" ]; then SSD_OK=0; zet ssd fout "back-upmap niet gevonden ($DOEL) — is de SSD aangesloten?"
elif [ -z "${BROS_TEST_GEHEIMEN:-}" ] && [ "$(df -P "$DOEL" | awk 'NR==2{print $1}')" = "$(df -P / | awk 'NR==2{print $1}')" ]; then
  SSD_OK=0; zet ssd fout "de back-upmap staat op de interne schijf in plaats van op de SSD — niets geschreven"
else
  VRIJ_PCT=$(df -Pk "$DOEL" | awk 'NR==2{printf "%d", $4*100/$2}'); VRIJ_GB=$(df -Pk "$DOEL" | awk 'NR==2{printf "%.0f", $4/1048576}')
  if [ "$VRIJ_PCT" -lt 10 ]; then SSD_OK=0; zet ssd fout "SSD bijna vol: nog $VRIJ_GB GB ($VRIJ_PCT %) vrij — niets geschreven"
  elif [ "$VRIJ_PCT" -lt 20 ]; then zet ssd onvolledig "SSD raakt vol: nog $VRIJ_GB GB ($VRIJ_PCT %) vrij"
  else zet ssd ok "$VRIJ_GB GB vrij ($VRIJ_PCT %)"; fi
fi
mkdir -p "$SP/db" "$SP/opslag" "$SP/drive" "$SP/code" "$DOEL/logboek" 2>/dev/null || true

# ---------- 1. database: schema + data (public), accounts en bestandsgegevens (auth, storage) ----------
# verbinding met de leesrol: wachtwoord uit de sleutelhanger in een tijdelijk pgpass-bestand (nooit op de opdrachtregel)
pg_klaar() {
  [ -n "${PGPASSFILE:-}" ] && [ -s "$PGPASSFILE" ] && return 0
  local pw pf; pw="$(geheim db-wachtwoord)"; [ -n "$pw" ] || return 1
  pf="$TMPW/pgpass"; ( umask 077; printf '%s:%s:%s:%s:%s\n' "$DB_HOST" "$DB_PORT" "$DB_NAME" "$DB_USER" "$(printf '%s' "$pw" | sed 's/\\/\\\\/g; s/:/\\:/g')" > "$pf" ); pw=""
  export PGPASSFILE="$pf" PGSSLMODE="${DB_SSL:-require}" PGCONNECT_TIMEOUT=30 PGAPPNAME="bros-backup"
}
DSN="host=$DB_HOST port=$DB_PORT dbname=$DB_NAME user=$DB_USER"
stap_db() {
  local c onl excl t extra tabs
  pg_klaar || { zet db fout "databasewachtwoord ontbreekt in de sleutelhanger (BROS-backup / db-wachtwoord)"; return; }
  c="$DSN"
  if ! onl="$(psql "$c" -tAX -v ON_ERROR_STOP=1 -c "select coalesce(string_agg(tabel || ' (' || probleem || ')', ', '), '') from public.backup_controle()" 2>"$TMPW/psql.err")"; then
    zet db fout "geen verbinding met de database: $(head -1 "$TMPW/psql.err")"; return; fi
  excl=""; for t in $(psql "$c" -tAX -c "select tabel from public.backup_controle()" 2>/dev/null); do excl="$excl --exclude-table-data=$t"; done
  # shellcheck disable=SC2086
  if ! pg_dump "$c" -Fc --enable-row-security --no-owner --schema=public $excl -f "$SP/db/public.dump.part" 2>"$TMPW/pgd.err"; then
    zet db fout "pg_dump public: $(grep -m1 -i error "$TMPW/pgd.err" || head -1 "$TMPW/pgd.err")"; rm -f "$SP/db/public.dump.part"; return; fi
  # accounts en bestandslijst: enkel de tabellen die tellen (script 081), niet de interne hulptabellen van Supabase
  extra="$(psql "$c" -tAX -c "select array_to_string(public.backup_tabellen_extra(), ' ')" 2>/dev/null)"
  [ -n "$extra" ] || extra="auth.users auth.identities storage.buckets storage.objects"
  tabs=""; for t in $extra; do tabs="$tabs --table=$t"; done
  # shellcheck disable=SC2086
  if ! pg_dump "$c" -Fc --enable-row-security --data-only $tabs $excl -f "$SP/db/accounts.dump.part" 2>"$TMPW/pgd2.err"; then
    zet db fout "pg_dump accounts: $(grep -m1 -i error "$TMPW/pgd2.err" || head -1 "$TMPW/pgd2.err")"; rm -f "$SP/db/accounts.dump.part"; return; fi
  pg_dump "$c" --schema-only --no-owner --no-privileges --schema=public -f "$SP/db/schema.sql.part" 2>/dev/null && mv "$SP/db/schema.sql.part" "$SP/db/schema.sql"
  # wat pg_dump met --schema=public niet meeneemt: realtime-publicatie en de beveiligingsregels op storage.objects (zie HERSTEL.md)
  psql "$c" -tAX -c "select format('alter publication supabase_realtime add table %I.%I;', schemaname, tablename) from pg_publication_tables where pubname = 'supabase_realtime' order by 1" > "$SP/db/realtime.sql" 2>/dev/null
  psql "$c" -tAX -c "select format('drop policy if exists %I on %I.%I; create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, policyname, schemaname, tablename, permissive, cmd, array_to_string(roles, ', '),
                       coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', '')) from pg_policies where schemaname = 'storage' and policyname <> 'bros_backup_lezen' order by 1" > "$SP/db/storage-regels.sql" 2>/dev/null
  # exacte aantallen per tabel (voor de hersteltest)
  psql "$c" -tAX -c "select coalesce(json_object_agg(table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', table_name), false, true, '')))[1]::text::bigint), '{}')
                     from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'" > "$SP/db/tellingen.json.part" 2>/dev/null \
    && mv "$SP/db/tellingen.json.part" "$SP/db/tellingen.json"
  local n; n=$(pg_restore -l "$SP/db/public.dump.part" 2>/dev/null | grep -c "TABLE DATA public")
  [ "$n" -gt 0 ] || { zet db fout "de dump is niet leesbaar (pg_restore)"; return; }
  mv "$SP/db/public.dump.part" "$SP/db/public.dump"; mv "$SP/db/accounts.dump.part" "$SP/db/accounts.dump"
  if [ -n "$onl" ]; then zet db onvolledig "$n tabellen; NIET leesbaar: $onl"
  else zet db ok "$n tabellen, $(mb "$SP/db/public.dump") + accounts $(mb "$SP/db/accounts.dump")"; fi
}

# ---------- 2. bestanden in Supabase Storage (alle buckets) ----------
stap_opslag() {
  local id sec
  id="$(geheim s3-sleutel-id)"; sec="$(geheim s3-geheim)"
  [ -n "$id" ] && [ -n "$sec" ] || { zet opslag fout "S3-sleutel van Supabase Storage ontbreekt in de sleutelhanger"; return; }
  export RCLONE_CONFIG_SUPA_TYPE=s3 RCLONE_CONFIG_SUPA_PROVIDER=Other RCLONE_CONFIG_SUPA_ENDPOINT="$S3_ENDPOINT" RCLONE_CONFIG_SUPA_REGION="$S3_REGIO" \
         RCLONE_CONFIG_SUPA_ACCESS_KEY_ID="$id" RCLONE_CONFIG_SUPA_SECRET_ACCESS_KEY="$sec" RCLONE_CONFIG_SUPA_FORCE_PATH_STYLE=true
  id=""; sec=""
  # richting: Supabase → SSD. 'sync' wist enkel in de spiegel op de SSD; vorige versies blijven in restic bewaard.
  if rclone sync "${OPSLAG_BRON:-supa:}" "$SP/opslag" --config /dev/null --transfers 4 --checkers 8 --retries 3 --low-level-retries 10 \
       --log-file "$TMPW/rclone-opslag.log" --log-level ERROR; then
    zet opslag ok "$(find "$SP/opslag" -type f | wc -l | tr -d ' ') bestanden, $(mb "$SP/opslag")"
  else zet opslag fout "rclone: $(grep -m1 ERROR "$TMPW/rclone-opslag.log" | cut -c1-200)"; fi
  unset RCLONE_CONFIG_SUPA_ACCESS_KEY_ID RCLONE_CONFIG_SUPA_SECRET_ACCESS_KEY
}

# ---------- 3. Google Drive (alleen-lezen koppeling) ----------
stap_drive() {
  local tok; tok="$(geheim drive-token)"
  [ -n "$tok" ] || { zet drive uit "Google Drive nog niet gekoppeld (installeer.sh --drive)"; return; }
  export RCLONE_CONFIG_BROSDRIVE_TYPE=drive RCLONE_CONFIG_BROSDRIVE_SCOPE=drive.readonly RCLONE_CONFIG_BROSDRIVE_TOKEN="$tok"; tok=""
  if rclone sync "${DRIVE_BRON:-brosdrive:}" "$SP/drive" --config /dev/null --drive-export-formats docx,xlsx,pptx,svg --drive-skip-shortcuts --drive-skip-dangling-shortcuts \
       --transfers 4 --checkers 8 --retries 3 --log-file "$TMPW/rclone-drive.log" --log-level ERROR; then
    zet drive ok "$(find "$SP/drive" -type f | wc -l | tr -d ' ') bestanden, $(mb "$SP/drive")"
  else zet drive fout "rclone: $(grep -m1 ERROR "$TMPW/rclone-drive.log" | cut -c1-200)"; fi
  unset RCLONE_CONFIG_BROSDRIVE_TOKEN
}

# ---------- 3b. Gmail-archief (alleen lezen, hooguit GMAIL_BUDGET_MB per nacht wegens de daglimiet van Google) ----------
stap_gmail() {
  [ -n "${GMAIL_ADRES:-}" ] && [ -n "$(geheim gmail-app-wachtwoord)" ] || { zet gmail uit "Gmail nog niet ingesteld (installeer.sh --gmail)"; return; }
  local uit rc
  uit="$(GMAIL_ADRES="$GMAIL_ADRES" python3 "$HIER/gmail.py" "$SP/gmail" "${GMAIL_BUDGET_MB:-1000}" 2>&1)"; rc=$?
  case $rc in
    0) zet gmail ok "$(printf '%s' "$uit" | tail -1)";;
    3) zet gmail bezig "$(printf '%s' "$uit" | tail -1)";;
    *) zet gmail fout "$(printf '%s' "$uit" | tail -1)";;
  esac
}

# ---------- 4. code: spiegel van de GitHub-repository ----------
stap_code() {
  local g="$SP/code/BROS-planbord.git"
  if [ -d "$g" ]; then git -C "$g" remote update --prune >"$TMPW/git.log" 2>&1 || { zet code fout "git: $(tail -1 "$TMPW/git.log")"; return; }
  else git clone -q --mirror "$REPO_URL" "$g" >"$TMPW/git.log" 2>&1 || { zet code fout "git clone: $(tail -1 "$TMPW/git.log")"; return; }; fi
  zet code ok "laatste commit $(git -C "$g" log -1 --format='%h %s' 2>/dev/null | cut -c1-60)"
}

# ---------- 4b. noodoverzicht: leesbare kopie zonder internet, in Google Drive (BROS/Noodoverzicht) ----------
stap_nood() {
  [ -n "${NOOD_MAP:-}" ] || { zet nood uit "noodoverzicht nog niet ingesteld (installeer.sh --nood)"; return; }
  [ -d "$(dirname "$NOOD_MAP")" ] || { zet nood fout "map $(dirname "$NOOD_MAP") niet gevonden — draait Google Drive voor desktop?"; return; }
  pg_klaar || { zet nood fout "databasewachtwoord ontbreekt"; return; }
  local uit
  if uit="$(NOOD_DSN="$DSN" "${NOOD_PY:-python3}" "$HIER/nood.py" "$NOOD_MAP" "$SP" "$HIER/nood/index.html" 2>&1)"; then zet nood ok "$(printf '%s' "$uit" | tail -1)"
  else zet nood fout "$(printf '%s' "$uit" | tail -1)"; fi
}

# ---------- 5. versleutelde, ontdubbelde momentopname (restic) + bewaarschema ----------
stap_restic() {
  [ -f "$REPO/config" ] || { zet restic fout "restic-opslag niet gevonden ($REPO) — voer installeer.sh uit"; return; }
  if ! restic -r "$REPO" backup "$SP" --tag nacht --host bros-macmini -q >"$TMPW/restic.log" 2>&1; then
    zet restic fout "restic backup: $(tail -1 "$TMPW/restic.log")"; return; fi
  # shellcheck disable=SC2086
  restic -r "$REPO" forget ${BEWAAR:---keep-daily 30 --keep-weekly 12 --keep-monthly 24} --prune -q >>"$TMPW/restic.log" 2>&1 || { zet restic fout "restic forget: $(tail -1 "$TMPW/restic.log")"; return; }
  if [ "$(date +%u)" = "7" ] || [ "$ENKEL" = "restic" ]; then
    restic -r "$REPO" check -q >>"$TMPW/restic.log" 2>&1 || { zet restic fout "restic check vond fouten: $(tail -1 "$TMPW/restic.log")"; return; }
  fi
  zet restic ok "$(restic -r "$REPO" snapshots --json 2>/dev/null | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' 2>/dev/null || echo '?') momentopnamen, opslag $(mb "$REPO")"
}

# ---------- 6. kopie buiten het kantoor (enkel als ingesteld) ----------
stap_offsite() {
  [ -n "${OFFSITE_REPO:-}" ] || { zet offsite uit "nog niet ingesteld (pakket E)"; return; }
  export B2_ACCOUNT_ID B2_ACCOUNT_KEY; B2_ACCOUNT_ID="$(geheim offsite-sleutel-id)"; B2_ACCOUNT_KEY="$(geheim offsite-geheim)"
  export RESTIC_FROM_PASSWORD_COMMAND="$RESTIC_PASSWORD_COMMAND"
  if restic -r "$OFFSITE_REPO" copy --from-repo "$REPO" -q >"$TMPW/offsite.log" 2>&1; then zet offsite ok "gekopieerd naar $OFFSITE_REPO"
  else zet offsite fout "restic copy: $(tail -1 "$TMPW/offsite.log")"; fi
  unset B2_ACCOUNT_ID B2_ACCOUNT_KEY
}

if [ "$SSD_OK" = 1 ]; then
  doen db && stap_db
  doen opslag && stap_opslag
  doen drive && stap_drive
  doen gmail && stap_gmail
  doen code && stap_code
  doen nood && stap_nood
  doen restic && stap_restic
  doen offsite && stap_offsite
  # hersteltest: de eerste nacht van elke maand (of op vraag)
  if [ "$ENKEL" = "hersteltest" ] || { [ -z "$ENKEL" ] && [ "$(date +%d)" = "01" ]; }; then
    if bash "$HIER/hersteltest.sh" > "$TMPW/herstel.log" 2>&1; then zet hersteltest ok "$(tail -1 "$TMPW/herstel.log")"
    else zet hersteltest fout "$(tail -1 "$TMPW/herstel.log")"; fi
  fi
fi

DUUR=$(( $(date +%s) - START ))
python3 "$HIER/meld.py" "$STATUS" "$DUUR" "$VERSIE" "$DOEL/logboek" "$MELDEN" "${ENKEL:-alles}" >>"$LOG" 2>&1
RC=$?
log "=== klaar in ${DUUR}s (code $RC)"
exit $RC
