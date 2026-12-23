"""1.92 — nachtelijke back-up op de Mac mini (script 080, map backup/): de melding backup_meld (enkel verwerker of beheer),
de leesrol bros_backup (kan alles lezen, niets schrijven; leesregels als ze de rijbeveiliging niet mag omzeilen),
backup_controle, de volledige back-up (pg_dump → restic, bestanden, Drive, code) met melding in het Planbord,
de hersteltest, de veiligheidscontroles (SSD los, fout wachtwoord) en de waarschuwing en het paneel in het Planbord.
Draait de echte scripts uit backup/ met testgeheimen en lokale bronnen. Enkel verzonnen testgegevens."""
import os, sys, json, shutil, subprocess, tempfile; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
VW = "88888888-8888-8888-8888-888888888888"
pg("insert into auth.users (id, email) values (%s,'verwerker@test.local') on conflict do nothing", (VW,), f=None)
pg("insert into profiles (id, email, name, role, active) values (%s,'verwerker@test.local','Mac mini','verwerker',true) on conflict (id) do update set role='verwerker', active=true", (VW,), f=None)
pg("alter role bros_backup bypassrls", f=None)   # zoals na script 080 als superuser (Supabase: zie backup_rechten)
waarde = lambda: (pg("select value from instellingen where key='backup_macmini'") or [None])[0]
# ---------- SQL: melding ----------
r = als(VW, "select public.backup_meld(true, '{\"stappen\": {\"db\": {\"status\": \"ok\", \"detail\": \"90 tabellen\"}}}'::jsonb)")
v = waarde()
ok("verwerker meldt een geslaagde back-up", r and r[0]["ok"] and v["ok"] is True and v["laatste_ok"] and v["laatste_poging"] and v["info"]["stappen"]["db"]["status"] == "ok", v)
eerste_ok = v["laatste_ok"]
als(VW, "select public.backup_meld(false, '{\"stappen\": {\"db\": {\"status\": \"fout\", \"detail\": \"x\"}}}'::jsonb)")
v = waarde()
ok("mislukte poging: ok=false, laatste geslaagde blijft", v["ok"] is False and v["laatste_ok"] == eerste_ok and v["laatste_poging"] >= eerste_ok, v)
ok("beheer mag melden", fout(B, "select public.backup_meld(true, '{}'::jsonb)") is None)
for wie, uid in [("medewerker", M), ("klant", K), ("aannemer", A)]:
    ok(f"{wie} kan geen back-up melden", "verwerkingscomputer of een beheerder" in (fout(uid, "select public.backup_meld(true, '{}'::jsonb)") or ""))
ok("te grote melding geweigerd", "te groot" in (fout(VW, "select public.backup_meld(true, %s::jsonb)", (json.dumps({"x": "a" * 21000}),)) or ""))
ok("medewerker ziet de stand (instellingen), klant niet", als(M, "select count(*) from instellingen where key='backup_macmini'")[0] == 1 and als(K, "select count(*) from instellingen where key='backup_macmini'")[0] == 0)
# ---------- SQL: leesrol ----------
ok("leesrol bros_backup bestaat, zonder rechten om te schrijven", pg("select count(*) from pg_roles where rolname='bros_backup'")[0] == 1
   and not pg("select has_table_privilege('bros_backup', 'public.projecten', 'insert') or has_table_privilege('bros_backup', 'public.instellingen', 'update')")[0])
ok("bros_backup kan elke tabel lezen (backup_controle leeg)", pg("select count(*) from public.backup_controle()")[0] == 0, pg("select * from public.backup_controle()", f="all"))
pg("alter role bros_backup nobypassrls", f=None); pg("select public.backup_rechten()", f=None)
ok("zonder bypassrls: een leesregel per tabel met rijbeveiliging, controle leeg",
   pg("select count(*) from pg_policies where policyname='bros_backup_lezen'")[0] >= 85 and pg("select count(*) from public.backup_controle()")[0] == 0)
pg("create table public.t92_nieuw (id int primary key); alter table public.t92_nieuw enable row level security", f=None)
ok("nieuwe tabel met rijbeveiliging zonder leesregel wordt gemeld", pg("select probleem from public.backup_controle() where tabel='public.t92_nieuw'") == ("rijbeveiliging zonder leesregel",))
pg("select public.backup_rechten()", f=None)
ok("backup_rechten() lost dat op", pg("select count(*) from public.backup_controle()")[0] == 0)
pg("drop table public.t92_nieuw", f=None)
sqlrun = lambda n: subprocess.run(["bash", "-c", f"cp {REPO}/sql/{n} /tmp/s8x.sql && chmod 644 /tmp/s8x.sql && su postgres -c \"psql -h /tmp -p 5444 -d bros -v ON_ERROR_STOP=1 -qtA -f /tmp/s8x.sql\" 2>&1 | tail -1"], capture_output=True, text=True).stdout.strip()
def schema_ok(uit, voor, minst):   # latere scripts verhogen de schemaversie (1.95: 83)
    return uit.startswith(voor) and uit[len(voor):].isdigit() and int(uit[len(voor):]) >= minst
ok("script 080 opnieuw uitvoeren mag (1 | 0 | ≥82)", schema_ok(sqlrun("080_backup.sql"), "1|0|", 82))
ok("script 081 opnieuw uitvoeren mag (0 | ≥82)", schema_ok(sqlrun("081_backup_controle.sql"), "0|", 82))
ok("script 082: leesrol is lid van pg_read_all_data, leest de accounts (true | true | ≥82)", schema_ok(sqlrun("082_backup_leesrecht.sql"), "t|t|", 82))
ok("pg_read_all_data geeft geen schrijfrecht", not pg("select has_table_privilege('bros_backup', 'public.projecten', 'insert') or has_table_privilege('bros_backup', 'auth.users', 'update')")[0])
# 1.92.1: interne hulptabellen van Supabase tellen niet mee, de accounts en de bestandslijst wel
pg("create table auth.t92_intern (id int); create table storage.t92_intern (id int); revoke all on auth.t92_intern, storage.t92_intern from bros_backup", f=None)
ok("interne tabellen van Supabase (auth, storage) zonder leesrecht: geen melding", pg("select count(*) from public.backup_controle()")[0] == 0)
pg("revoke pg_read_all_data from bros_backup; revoke select on auth.users from bros_backup", f=None)   # (pg_read_all_data zou het leesrecht anders blijven geven)
ok("auth.users zonder leesrecht: wel gemeld", pg("select probleem from public.backup_controle() where tabel='auth.users'") == ("geen leesrecht",))
pg("grant select on auth.users to bros_backup; grant pg_read_all_data to bros_backup; drop table auth.t92_intern, storage.t92_intern", f=None)
ok("backup_tabellen_extra: accounts, inlogkoppelingen, buckets en bestandslijst", pg("select public.backup_tabellen_extra()")[0] == ["auth.users", "auth.identities", "storage.buckets", "storage.objects"])
pg("alter role bros_backup login password 'leesrol-test'", f=None)
lees = lambda sql: subprocess.run(["psql", "host=localhost port=5444 dbname=bros user=bros_backup", "-tAX", "-c", sql], capture_output=True, text=True, env=dict(os.environ, PGPASSWORD="leesrol-test"))
x = lees("insert into instellingen (key, value) values ('t92', '{}')")
ok("bros_backup kan niet schrijven (alleen-lezen sessie)", x.returncode != 0 and "read-only" in x.stderr, x.stderr)
ok("bros_backup leest alle rijen, ook met rijbeveiliging", lees("select count(*) from projecten").stdout.strip() == str(pg("select count(*) from projecten")[0]))
# ---------- de scripts: volledige back-up ----------
T = tempfile.mkdtemp(prefix="t92-"); APPD, DOEL, BRON = T + "/app", T + "/ssd/BROS-backup", T + "/bron"
for d in (APPD, DOEL, BRON + "/opslag/offertes", BRON + "/opslag/werf", BRON + "/drive/Projecten"): os.makedirs(d, exist_ok=True)
open(DOEL + "/.bros-backup-doel", "w").close()
open(BRON + "/opslag/offertes/offerte-1.pdf", "wb").write(b"%PDF test")
open(BRON + "/opslag/werf/foto.jpg", "wb").write(os.urandom(2048))
open(BRON + "/drive/Projecten/notitie.txt", "w").write("Teststraat 12")
open(APPD + "/config.env", "w").write(f'''BACKUP_DOEL="{DOEL}"
DB_HOST="localhost"
DB_PORT="5444"
DB_NAME="bros"
DB_USER="bros_backup"
DB_SSL="disable"
S3_ENDPOINT="http://127.0.0.1:1"
S3_REGIO="test"
OPSLAG_BRON="{BRON}/opslag"
DRIVE_BRON="{BRON}/drive"
REPO_URL="{REPO}"
BEWAAR="--keep-daily 30 --keep-weekly 12 --keep-monthly 24"
OFFSITE_REPO=""
''')
start_postgrest(); poort()
ENV = dict(os.environ, BROS_BACKUP_APP=APPD, BROS_BACKUP_LOG=T + "/log.txt", BROS_TEST_GEHEIMEN="1", BROS_G_DB_WACHTWOORD="leesrol-test", BROS_G_RESTIC_WACHTWOORD="restic-test-ww",
           BROS_G_S3_SLEUTEL_ID="id", BROS_G_S3_GEHEIM="geheim", BROS_G_DRIVE_TOKEN='{"access_token":"x"}', BROS_G_VERWERKER_WACHTWOORD="test",
           BROS_MELD_URL="http://127.0.0.1:55400", BROS_MELD_ANON=gw.ANON, BROS_MELD_EMAIL="verwerker@test.local", HERSTEL_DSN="host=/tmp port=5444 user=postgres")
BK = os.path.join(REPO, "backup")
heb = shutil.which("restic") and shutil.which("rclone") and shutil.which("pg_dump")
if not heb:
    ok("restic, rclone en pg_dump aanwezig voor de scripttest", False, "installeer restic en rclone (apt-get install restic rclone)")
else:
    subprocess.run(["restic", "init", "-r", DOEL + "/restic", "-q"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), check=True)
    run = lambda *a, **k: subprocess.run(["bash", BK + "/bros-backup.sh", *a], env=k.get("env", ENV), capture_output=True, text=True, timeout=300)
    pg("delete from instellingen where key='backup_macmini'", f=None)
    r = run()
    L = json.load(open(DOEL + "/logboek/laatste.json")) if os.path.exists(DOEL + "/logboek/laatste.json") else {}
    st = L.get("stappen", {})
    ok("volledige back-up: alle stappen ok, offsite nog uit", r.returncode == 0 and L.get("ok") and all(st.get(k, {}).get("status") == "ok" for k in ("ssd", "db", "opslag", "drive", "code", "restic")) and st.get("offsite", {}).get("status") == "uit", [r.returncode, st, open(T + "/log.txt").read()[-800:]])
    ok("dump bevat alle tabellen met data", "90 tabellen" in st.get("db", {}).get("detail", "") or "tabellen" in st.get("db", {}).get("detail", ""), st.get("db"))
    lijst = subprocess.run(["pg_restore", "-l", DOEL + "/spiegel/db/accounts.dump"], capture_output=True, text=True).stdout
    ok("accounts (auth.users) en bestandsgegevens zitten in de back-up", "TABLE DATA auth users" in lijst and "TABLE DATA storage objects" in lijst)
    ok("accounts-dump: enkel de vier tabellen die tellen", sorted(l.split("TABLE DATA ")[1].split()[1] for l in lijst.splitlines() if "TABLE DATA" in l) == ["buckets", "identities", "objects", "users"], lijst[-400:])
    ok("realtime en beveiligingsregels van storage apart bewaard", "alter publication supabase_realtime add table public.projecten;" in open(DOEL + "/spiegel/db/realtime.sql").read()
       and "on storage.objects" in open(DOEL + "/spiegel/db/storage-regels.sql").read())
    ok("bestanden, Drive en code gespiegeld", os.path.exists(DOEL + "/spiegel/opslag/werf/foto.jpg") and os.path.exists(DOEL + "/spiegel/drive/Projecten/notitie.txt") and os.path.isdir(DOEL + "/spiegel/code/BROS-planbord.git"))
    snaps = json.loads(subprocess.run(["restic", "-r", DOEL + "/restic", "snapshots", "--json"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), capture_output=True, text=True).stdout or "[]")
    ok("versleutelde momentopname gemaakt", len(snaps) == 1 and snaps[0].get("tags") == ["nacht"], snaps)
    v = waarde() or {}
    ok("gemeld in het Planbord (login verwerker): ok, met de stappen", v.get("ok") is True and v.get("laatste_ok") and v.get("info", {}).get("stappen", {}).get("db", {}).get("status") == "ok", v)
    ok("geen geheimen in de melding of het logboek", not any(g in json.dumps(v) + open(T + "/log.txt").read() + json.dumps(L) for g in ("leesrol-test", "restic-test-ww", "geheim\"", "access_token")))
    # wis een bestand in de bron: de spiegel volgt, de vorige momentopname houdt het
    os.remove(BRON + "/opslag/offertes/offerte-1.pdf"); r2 = run()
    gevonden = subprocess.run(["restic", "-r", DOEL + "/restic", "find", "offerte-1.pdf"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), capture_output=True, text=True).stdout
    ok("gewist in de bron: weg uit de spiegel, nog in de vorige momentopname", r2.returncode == 0 and not os.path.exists(DOEL + "/spiegel/opslag/offertes/offerte-1.pdf") and "offerte-1.pdf" in gevonden, gevonden[-300:])
    # hersteltest
    h = subprocess.run(["bash", BK + "/hersteltest.sh"], env=ENV, capture_output=True, text=True, timeout=300)
    ok("hersteltest: dump terug in een tijdelijke databank, alle tabellen nageteld", h.returncode == 0 and "Hersteltest geslaagd" in h.stdout and "allemaal terug" in h.stdout, (h.stdout + h.stderr)[-700:])
    ok("hersteltest ruimt de tijdelijke databank op", pg("select count(*) from pg_database where datname='bros_hersteltest'")[0] == 0)
    # 1.94.1: een logtabel die tijdens de back-up licht verschuift (pb_wijzigingen), is geen fout; een gewone tabel wel
    tp = DOEL + "/spiegel/db/tellingen.json"; tel0 = json.load(open(tp))
    json.dump(dict(tel0, pb_wijzigingen=tel0.get("pb_wijzigingen", 0) + 1), open(tp, "w")); run("--stap", "restic")
    h = subprocess.run(["bash", BK + "/hersteltest.sh"], env=ENV, capture_output=True, text=True, timeout=300)
    ok("hersteltest: logtabel 1 rij verschoven tijdens de back-up → geslaagd, met vermelding", h.returncode == 0 and "logtabellen licht verschoven" in h.stdout and "pb_wijzigingen" in h.stdout, (h.stdout + h.stderr)[-500:])
    json.dump(dict(tel0, projecten=tel0["projecten"] + 1), open(tp, "w")); run("--stap", "restic")
    h = subprocess.run(["bash", BK + "/hersteltest.sh"], env=ENV, capture_output=True, text=True, timeout=300)
    ok("hersteltest: een gewone tabel met een ander aantal → mislukt, met de naam", h.returncode == 1 and "projecten" in h.stdout and "HERSTELTEST MISLUKT" in h.stdout, h.stdout[-400:])
    json.dump(tel0, open(tp, "w")); run("--stap", "restic")
    r = run("--stap", "hersteltest")
    ok("hersteltest als stap van de back-up", json.load(open(DOEL + "/logboek/laatste.json"))["stappen"].get("hersteltest", {}).get("status") == "ok")
    # losse stap: geen melding in het Planbord
    voor = waarde(); r = run("--stap", "code")
    ok("losse stap (proef) telt niet als nachtelijke back-up", r.returncode == 0 and waarde() == voor)
    # fout wachtwoord van de leesrol
    r = run(env=dict(ENV, BROS_G_DB_WACHTWOORD=""))
    v = waarde()
    ok("geen databasewachtwoord: db fout, back-up niet in orde, gemeld", r.returncode == 1 and v["ok"] is False and v["info"]["stappen"]["db"]["status"] == "fout" and "ontbreekt" in v["info"]["stappen"]["db"]["detail"], v)
    APP2 = T + "/app2"; os.makedirs(APP2); open(APP2 + "/config.env", "w").write(open(APPD + "/config.env").read().replace('DB_PORT="5444"', 'DB_PORT="5999"'))
    r = run(env=dict(ENV, BROS_BACKUP_APP=APP2)); v = waarde()
    ok("database onbereikbaar: db fout 'geen verbinding', de andere stappen lopen door", r.returncode == 1 and v["info"]["stappen"]["db"]["status"] == "fout" and "geen verbinding" in v["info"]["stappen"]["db"]["detail"]
       and v["info"]["stappen"]["opslag"]["status"] == "ok" and v["info"]["stappen"]["restic"]["status"] == "ok", v)
    # SSD los: niets schrijven
    tel = lambda: len(json.loads(subprocess.run(["restic", "-r", DOEL + "/restic", "snapshots", "--json"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), capture_output=True, text=True).stdout or "[]"))
    os.rename(DOEL + "/.bros-backup-doel", DOEL + "/.weg"); voor_snaps = tel()
    r = run(); v = waarde()
    snaps2 = json.loads(subprocess.run(["restic", "-r", DOEL + "/restic", "snapshots", "--json"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), capture_output=True, text=True).stdout or "[]")
    ok("SSD niet aangesloten: geen enkele stap, melding 'SSD'", r.returncode == 1 and v["ok"] is False and list(v["info"]["stappen"]) == ["ssd"] and len(snaps2) == voor_snaps, [v, len(snaps2), voor_snaps])
    os.rename(DOEL + "/.weg", DOEL + "/.bros-backup-doel")
    # tweede run tegelijk
    os.makedirs(APPD + "/bezig.lock", exist_ok=True); r = run()
    ok("een tweede back-up tegelijk stopt meteen", r.returncode == 0 and "loopt al een back-up" in open(T + "/log.txt").read() and os.path.isdir(APPD + "/bezig.lock"))
    os.rmdir(APPD + "/bezig.lock")
    # ---------- 1.93: Gmail-archief (nagemaakte mailbox, alleen lezen, nachtbudget) ----------
    G = T + "/gmailtest"; os.makedirs(G); shutil.copy(os.path.join(REPO, "tests/lib/gmail_nep.py"), G)
    def mailbox(naam, n, **x):
        pad = G + "/" + naam + ".json"
        json.dump(dict({"uidvalidity": 7, "berichten": [{"uid": i + 1, "msgid": str(17000000000000000 + i), "datum": "0%d-Dec-2026" % (1 + i % 9), "tekst": "Subject: test %d\r\n\r\n" % i + "x" * 3000} for i in range(n)]}, **x), open(pad, "w"))
        return pad
    MB = mailbox("box", 5)
    GENV = dict(ENV, BROS_GMAIL_TEST=MB, GMAIL_ADRES="beheer@test.local", BROS_G_GMAIL_APP_WACHTWOORD="abcdabcdabcdabcd")
    gm = lambda doel, budget, env=GENV: subprocess.run(["python3", BK + "/gmail.py", doel, str(budget)], env=env, capture_output=True, text=True, timeout=60)
    r = gm(T + "/gm1", 0.005)
    ok("Gmail: nachtbudget op → stopt, exitcode 3, 'eerste kopie bezig'", r.returncode == 3 and "eerste kopie bezig" in r.stdout and "nachtbudget op" in r.stdout, r.stdout + r.stderr)
    for _ in range(6): r = gm(T + "/gm1", 0.005)
    emls = [f for d, _, fs in os.walk(T + "/gm1") for f in fs if f.endswith(".eml")]
    ok("Gmail: de volgende nachten verder tot alles binnen is (5 van 5, 100 %)", r.returncode == 0 and "5 van 5 berichten (100 %)" in r.stdout and len(emls) == 5, (r.stdout, emls))
    ok("Gmail: één .eml per bericht in JJJJ/MM met het vaste Gmail-nummer", os.path.exists(T + "/gm1/2026/12/17000000000000000.eml") and open(T + "/gm1/2026/12/17000000000000000.eml").read().startswith("Subject: test 0"))
    r = gm(T + "/gm1", 1000)
    ok("Gmail: niets nieuw → 0 nieuw, geen dubbels", r.returncode == 0 and r.stdout.startswith("0 nieuw") and len([f for d, _, fs in os.walk(T + "/gm1") for f in fs if f.endswith(".eml")]) == 5, r.stdout)
    log = open(MB + ".log").read()
    ok("Gmail: enkel lezen (EXAMINE, BODY.PEEK; nooit STORE, COPY, MOVE of EXPUNGE)", "readonly=True" in log and "readonly=False" not in log and "BODY.PEEK[]" in log
       and not any(w in log for w in ("STORE", "COPY", "MOVE", "EXPUNGE", "APPEND")) and "SELECT \"[Gmail]/Alle berichten\"" in log, log[-400:])
    r = gm(T + "/gm2", 1000, dict(GENV, BROS_GMAIL_TEST=mailbox("quota", 5, overquota_na=2)))
    ok("Gmail: daglimiet van Google → stopt netjes, morgen verder", r.returncode == 3 and "daglimiet" in r.stdout and len([f for d, _, fs in os.walk(T + "/gm2") for f in fs if f.endswith(".eml")]) == 2, r.stdout)
    r = gm(T + "/gm3", 1000, dict(GENV, BROS_GMAIL_TEST="", GMAIL_ADRES=""))
    ok("Gmail: zonder adres of wachtwoord → fout met uitleg", r.returncode == 1 and "ontbreekt" in r.stdout, r.stdout)
    open(APPD + "/config.env", "a").write('GMAIL_ADRES="beheer@test.local"\nGMAIL_BUDGET_MB="0.005"\n')
    r = run(env=dict(GENV, BROS_GMAIL_TEST=mailbox("nacht", 4)))
    L = json.load(open(DOEL + "/logboek/laatste.json")); v = waarde()
    ok("nachtelijke back-up met Gmail 'bezig': telt als in orde", r.returncode == 0 and L["stappen"]["gmail"]["status"] == "bezig" and L["ok"] and v["ok"] is True, [L["stappen"].get("gmail"), r.returncode])
    ok("Gmail-archief zit in de versleutelde momentopname", "gmail" in subprocess.run(["restic", "-r", DOEL + "/restic", "ls", "latest", DOEL + "/spiegel"], env=dict(ENV, RESTIC_PASSWORD="restic-test-ww"), capture_output=True, text=True).stdout)
    r = run(env=dict(GENV, BROS_GMAIL_TEST=G + "/bestaat-niet.json"))
    ok("Gmail-fout: stap 'fout', back-up niet in orde", r.returncode == 1 and json.load(open(DOEL + "/logboek/laatste.json"))["stappen"]["gmail"]["status"] == "fout")
    ok("geen app-wachtwoord in het logboek of de melding", "abcdabcdabcdabcd" not in open(T + "/log.txt").read() + json.dumps(waarde()))
for f in ("bros-backup.sh", "hersteltest.sh", "installeer.sh"):
    ok(f"{f}: geldige bash", subprocess.run(["bash", "-n", BK + "/" + f]).returncode == 0)
src = open(BK + "/installeer.sh").read() + open(BK + "/bros-backup.sh").read()
ok("gmail.py: geldige python", subprocess.run(["python3", "-m", "py_compile", BK + "/gmail.py"]).returncode == 0)
ok("scripts formatteren of wissen nooit schijven", not any(w in src for w in ("diskutil erase", "eraseDisk", "eraseVolume", "newfs", "rm -rf \"$BACKUP_DOEL", "rm -rf \"$DOEL", "rm -rf \"$SSD")))
# ---------- Planbord: waarschuwing en paneel ----------
from playwright.sync_api import sync_playwright
zetapp()
def zet(uur_ok, ok_, stappen):
    pg("delete from instellingen where key='backup_macmini'", f=None)
    if uur_ok is not None:
        pg("insert into instellingen (key, value) values ('backup_macmini', jsonb_build_object('laatste_poging', now() - interval '1 hour', 'laatste_ok', now() - %s * interval '1 hour', 'ok', %s, 'info', %s::jsonb))",
           (uur_ok, ok_, json.dumps({"stappen": stappen, "duur_s": 840})), f=None)
GOED = {"ssd": {"status": "ok", "detail": "1500 GB vrij (80 %)"}, "db": {"status": "ok", "detail": "90 tabellen"}, "drive": {"status": "uit", "detail": "nog niet gekoppeld"}, "gmail": {"status": "bezig", "detail": "eerste kopie bezig — 3 %"}}
FOUT = dict(GOED, opslag={"status": "fout", "detail": "rclone: AccessDenied"})
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b)
    def overzicht():
        p.reload(); p.wait_for_timeout(2500); p.evaluate("() => { S.view='overzicht'; render(); }"); p.wait_for_timeout(300); return p.locator("main").inner_text()
    def instellingen():
        p.evaluate("() => { S.view='instellingen'; render(); }"); p.wait_for_timeout(300); return p.locator("[data-backup-paneel]").inner_text() if p.locator("[data-backup-paneel]").count() else ""
    login(p, "beheer@test.local")
    zet(None, True, {})
    ok("niet geïnstalleerd: geen waarschuwing", "Back-up op de Mac mini" not in overzicht())
    ok("paneel: nog niet geïnstalleerd", "nog niet geïnstalleerd" in instellingen())
    zet(3, True, GOED); t = overzicht()
    ok("geslaagd vannacht: geen waarschuwing", "Back-up op de Mac mini niet in orde" not in t)
    pan = instellingen()
    ok("paneel: in orde, met per stap de uitleg (Gmail 'bezig' telt als in orde)", "in orde" in pan and "1500 GB vrij" in pan and "nog niet ingesteld" in pan and "Gmail" in pan and "eerste kopie bezig" in pan and "niet in orde" not in pan, pan)
    zet(3, False, FOUT); t = overzicht()
    ok("laatste poging mislukt: waarschuwing met de stap", "Back-up op de Mac mini niet in orde" in t and "bestanden: rclone: AccessDenied" in t, t[:600])
    ok("paneel: niet in orde, stap 'fout'", "niet in orde" in instellingen())
    zet(40, True, GOED); t = overzicht()
    ok("40 uur geen geslaagde back-up: waarschuwing", "Back-up op de Mac mini niet in orde" in t and "laatste geslaagde back-up" in t)
    p2, errs2 = nieuwe_pagina(b); login(p2, "medewerker@test.local"); p2.evaluate("() => { S.view='overzicht'; render(); }"); p2.wait_for_timeout(300)
    ok("medewerker ziet de waarschuwing niet", "Back-up op de Mac mini" not in p2.locator("main").inner_text())
    ok("geen fouten in de console", not errs and not errs2, errs + errs2)
    b.close()
pg("alter role bros_backup nologin password null", f=None)
shutil.rmtree(T, ignore_errors=True)
for k, v in R.items(): print(("  " if v == "OK" else "✗ ") + k + ("" if v == "OK" else " → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
