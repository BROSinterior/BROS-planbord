#!/bin/bash
# BROS — maandelijkse hersteltest (1.92, continuïteit fase 2). Zie HERSTEL.md.
# Haalt de laatste databasedump uit de versleutelde back-up (restic), zet hem terug in een TIJDELIJKE, lokale Postgres
# op de Mac mini (poort 5499, enkel bereikbaar op deze computer) en vergelijkt het aantal rijen per tabel met de telling
# van de back-upnacht. Controleert daarna een steekproef van de versleutelde opslag. Raakt de productie nooit aan;
# de tijdelijke databank en de teruggezette bestanden worden na afloop gewist.
#   bash hersteltest.sh        (de laatste regel van de uitvoer is de samenvatting)
set -uo pipefail
APP="${BROS_BACKUP_APP:-$HOME/Library/Application Support/BROS-backup}"
# shellcheck disable=SC1091
. "$APP/config.env"
HIER="$(cd "$(dirname "$0")" && pwd)"
if command -v brew >/dev/null 2>&1; then PATH="$(brew --prefix)/opt/postgresql@17/bin:$(brew --prefix)/bin:$PATH"; fi
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if [ -n "${BROS_TEST_GEHEIMEN:-}" ]; then export RESTIC_PASSWORD_COMMAND="printenv BROS_G_RESTIC_WACHTWOORD"
else export RESTIC_PASSWORD_COMMAND="security find-generic-password -s BROS-backup -a restic-wachtwoord -w"; fi
REPO="$BACKUP_DOEL/restic"; SP="$BACKUP_DOEL/spiegel"
T="$(mktemp -d "${TMPDIR:-/tmp}/bros-herstel.XXXXXX")"; chmod 700 "$T"
EIGEN=0; POORT="${HERSTEL_POORT:-5499}"
stop() {
  [ "$EIGEN" = 1 ] && pg_ctl -D "$T/pg" -m immediate stop >/dev/null 2>&1
  [ -n "${HERSTEL_DSN:-}" ] && psql "$HERSTEL_DSN dbname=postgres" -qc "drop database if exists bros_hersteltest" >/dev/null 2>&1
  rm -rf "$T"
}
trap stop EXIT
faal() { echo "HERSTELTEST MISLUKT: $*"; exit 1; }

echo "1/4 laatste momentopname terugzetten (enkel de database)"
restic -r "$REPO" restore latest --include "$SP/db" --target "$T/herstel" -q || faal "restic restore lukte niet"
D="$T/herstel$SP/db"
[ -s "$D/public.dump" ] && [ -s "$D/tellingen.json" ] || faal "dump of telling ontbreekt in de momentopname"

echo "2/4 tijdelijke databank"
if [ -n "${HERSTEL_DSN:-}" ]; then   # testomgeving: een bestaande Postgres, aparte tijdelijke databank
  C="$HERSTEL_DSN dbname=bros_hersteltest"
  psql "$HERSTEL_DSN dbname=postgres" -qc "drop database if exists bros_hersteltest" -c "create database bros_hersteltest" >/dev/null || faal "tijdelijke databank niet aangemaakt"
else
  command -v initdb >/dev/null || faal "initdb ontbreekt — brew install postgresql@17"
  initdb -D "$T/pg" -A trust -U postgres >/dev/null 2>&1 || faal "initdb lukte niet"
  pg_ctl -D "$T/pg" -o "-p $POORT -k $T -c listen_addresses=''" -l "$T/pg.log" -w start >/dev/null || faal "tijdelijke Postgres start niet"
  EIGEN=1; C="host=$T port=$POORT user=postgres dbname=postgres"
fi
# zoals Supabase: rollen, auth- en storage-schema, extensies
BASIS="$HIER/supabase-basis.sql"; [ -f "$BASIS" ] || BASIS="$HIER/../tests/lib/stubs.sql"   # installeer.sh kopieert tests/lib/stubs.sql
psql "$C" -q -v ON_ERROR_STOP=0 -f "$BASIS" >/dev/null 2>&1
psql "$C" -qc "create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; create extension if not exists \"uuid-ossp\" schema extensions" >/dev/null 2>&1

echo "3/4 dump terugzetten en tellen"
pg_restore -d "$C" --no-owner --no-privileges "$D/public.dump" > "$T/restore.log" 2>&1
FOUTEN=$(grep -c "^pg_restore: error" "$T/restore.log" || true)
python3 - "$D/tellingen.json" "$C" "$FOUTEN" <<'PYEOF' || exit 1
import json, subprocess, sys
verwacht = json.load(open(sys.argv[1])); dsn = sys.argv[2]; fouten = int(sys.argv[3] or 0)
q = "select coalesce(json_object_agg(table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', table_name), false, true, '')))[1]::text::bigint), '{}') from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"
r = subprocess.run(["psql", dsn, "-tAX", "-c", q], capture_output=True, text=True)
if r.returncode: print("HERSTELTEST MISLUKT: tellen lukte niet:", r.stderr.strip()[:200]); sys.exit(1)
nu = json.loads(r.stdout.strip() or "{}")
# logtabellen die het Planbord voortdurend aanvult: tussen de dump en de telling kan er een rij bijkomen of wegvallen
LOG = {"pb_wijzigingen", "portaal_pings"}
past = lambda t: nu[t] == verwacht[t] or (t in LOG and abs(nu[t] - verwacht[t]) <= max(25, verwacht[t] // 100))
ontbreekt = sorted(t for t in verwacht if t not in nu)
verschil = sorted(t for t in verwacht if t in nu and not past(t))
log_nota = [f"{t} {nu[t]}/{verwacht[t]}" for t in sorted(LOG) if t in nu and t in verwacht and nu[t] != verwacht[t]]
rijen = sum(verwacht.values())
if ontbreekt or verschil:
    print("ontbrekende tabellen:", ", ".join(ontbreekt) or "geen", "| andere aantallen:", ", ".join(f"{t} {nu[t]}/{verwacht[t]}" for t in verschil[:10]) or "geen")
    print(f"HERSTELTEST MISLUKT: {len(verwacht) - len(ontbreekt) - len(verschil)}/{len(verwacht)} tabellen volledig terug, {fouten} meldingen bij het terugzetten")
    sys.exit(1)
print(f"  {len(verwacht)} tabellen, {rijen} rijen: allemaal terug ({fouten} meldingen bij het terugzetten)" + (f"; logtabellen licht verschoven tijdens de back-up: {', '.join(log_nota)}" if log_nota else ""))
PYEOF
[ -s "$D/accounts.dump" ] && pg_restore -l "$D/accounts.dump" | grep -q "TABLE DATA auth users" || faal "de accounts (auth.users) zitten niet in de back-up"

echo "4/4 steekproef van de versleutelde opslag (5 %)"
restic -r "$REPO" check --read-data-subset=5% -q > "$T/check.log" 2>&1 || faal "restic check vond fouten: $(tail -1 "$T/check.log")"
echo "Hersteltest geslaagd: $(python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(len(d), 'tabellen,', sum(d.values()), 'rijen')" "$D/tellingen.json") teruggezet en nageteld, accounts aanwezig, opslag gezond"
