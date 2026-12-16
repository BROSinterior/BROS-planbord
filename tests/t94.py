"""1.94 — noodoverzicht (backup/nood.py + backup/nood/index.html): een leesbare kopie van het Planbord zonder internet.
Selectie (actief + laatste 12 maanden), klantprijzen gelijk aan het Planbord (ook met commissie), kost en marge, de
Planbord-bestanden zonder opnames en kastickets, pdf per project, de eigen map (merkteken), en de app in de browser
(file://, zonder internet): lijst, zoeken, project met alle tabbladen, documentlinks naar de Drive-map. Enkel verzonnen testgegevens."""
import os, sys, json, shutil, subprocess, tempfile, psycopg; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
pg("alter role bros_backup login password 'nood-test'", f=None)
OUD = pg("insert into projecten (klant, naam, nummer, status, updated_at, opgeleverd_op) values ('Omega Olaf','Oud project','240001','afgerond', now() - interval '3 years', current_date - 900) returning id::text")[0]
with psycopg.connect(DSN) as c_:
    c_.execute("set session_replication_role = replica"); c_.execute("update projecten set updated_at = now() - interval '3 years' where id=%s", (OUD,)); c_.commit()
NIEUW = pg("insert into projecten (klant, naam, nummer, status, adres, gemeente, gsm1) values ('Sigma Sam','Badkamer','260194','offerte','Teststraat 12','Antwerpen','0470 00 00 00') returning id::text")[0]
pg("insert into documenten (project_id, drive_id, naam, pad, url, mime) values (%s,'drv94','Plan badkamer.pdf','Plannen','https://drive.google.com/file/d/drv94','application/pdf')", (P,), f=None)
pg("update projecten set drive_map='PROJECTEN/Delta Daan' where id=%s", (P,), f=None)
T = tempfile.mkdtemp(prefix="t94-"); DRIVE = T + "/Mijn Drive/BROS"; NOOD = DRIVE + "/Noodoverzicht"; SP = T + "/ssd/BROS-backup/spiegel"
os.makedirs(DRIVE + "/PROJECTEN/Delta Daan/Plannen"); open(DRIVE + "/PROJECTEN/Delta Daan/Plannen/Plan badkamer.pdf", "wb").write(b"%PDF-1.4 test")
for b, rel, inhoud in [("werf", f"{P}/v1/foto1.jpg", b"jpg"), ("overeenkomsten", f"{P}/ovk.pdf", b"%PDF"), ("opnames", f"{P}/vergadering.m4a", b"audio"),
                       ("kastickets", f"{P}/ticket.jpg", b"jpg"), ("werf", f"{OUD}/oud.jpg", b"jpg"), ("offertes", "aanvraag1/offerte.pdf", b"%PDF")]:
    os.makedirs(os.path.dirname(f"{SP}/opslag/{b}/{rel}"), exist_ok=True); open(f"{SP}/opslag/{b}/{rel}", "wb").write(inhoud)
BK = os.path.join(REPO, "backup")
ENV = dict(os.environ, NOOD_DSN="host=localhost port=5444 dbname=bros user=bros_backup sslmode=disable", PGPASSWORD="nood-test")
run = lambda doel=NOOD: subprocess.run(["python3", BK + "/nood.py", doel, SP, BK + "/nood/index.html"], env=ENV, capture_output=True, text=True, timeout=120)
r = run()
ok("noodoverzicht gemaakt", r.returncode == 0 and "projecten" in r.stdout and os.path.exists(NOOD + "/index.html") and os.path.exists(NOOD + "/data.js"), r.stdout + r.stderr)
D = json.loads(open(NOOD + "/data.js", encoding="utf-8").read().split("window.NOOD = ", 1)[1].rstrip().rstrip(";"))
ids = {p["id"] for p in D["projecten"]}
ok("selectie: actieve projecten erin, project van 3 jaar geleden niet", P in ids and NIEUW in ids and OUD not in ids, [p["nummer"] for p in D["projecten"]])
v = {x[0]: float(x[1]) for x in als(B, "select id::text, verkoop_ep from meetstaat_posten_v where project_id=%s", (P,), f="all")}
ms = [r_ for r_ in D["meetstaat"] if r_["project_id"] == P]
ok("klantprijs per post = die van het Planbord", ms and all(abs(float(r_["ep"]) - v[r_["id"]]) < 0.005 for r_ in ms), [(r_["code"], r_["ep"], v.get(r_["id"])) for r_ in ms][:5])
ok("kost en marge per post aanwezig", all("kost_ep" in r_ and "marge" in r_ for r_ in ms) and any(r_["kost_ep"] is not None for r_ in ms))
# met commissie: zelfde klantprijs als het Planbord
pg("insert into commissies (project_id, partner, soort, waarde) values (%s, 'Tau Tim', 'pct', 5)", (P,), f=None)
pg("select public.commissie_herreken(%s)", (P,), f=None) if pg("select count(*) from pg_proc where proname='commissie_herreken'")[0] else None
v = {x[0]: float(x[1]) for x in als(B, "select id::text, verkoop_ep from meetstaat_posten_v where project_id=%s", (P,), f="all")}
run(); D = json.loads(open(NOOD + "/data.js", encoding="utf-8").read().split("window.NOOD = ", 1)[1].rstrip().rstrip(";"))
ms = [r_ for r_ in D["meetstaat"] if r_["project_id"] == P]
ok("met 5 % commissie: klantprijs nog altijd gelijk aan het Planbord", ms and any(r_["commissie"] for r_ in ms) and all(abs(float(r_["ep"]) - v[r_["id"]]) < 0.005 for r_ in ms), [(r_["ep"], v.get(r_["id"]), r_["commissie"]) for r_ in ms][:5])
ok("commissie van het project staat erin (partner)", any(c["partner"] == "Tau Tim" for c in D["commissies"]))
ok("contacten, team, taken, documenten, facturatie, werfpunten mee", all(k in D for k in ("contacten", "team", "taken", "documenten", "vorderingen", "werfpunten", "notities")) and len(D["contacten"]) >= 1)
best = [f for d, _, fs in os.walk(NOOD + "/bestanden") for f in fs]
ok("Planbord-bestanden: werf en overeenkomsten mee, opnames en kastickets niet, oud project niet", "foto1.jpg" in best and "ovk.pdf" in best and "vergadering.m4a" not in best and "ticket.jpg" not in best and "oud.jpg" not in best and "offerte.pdf" in best, best)
ok("bestandenindex per project", any(f["naam"] == "foto1.jpg" for f in D["bestanden"].get(P, [])))
pdfs = os.listdir(NOOD + "/pdf")
import pymupdf
tekst = "".join(pg_.get_text() for pg_ in pymupdf.open(NOOD + "/pdf/" + next(f for f in pdfs if f.startswith("260194"))))
ok("pdf per project (voor de gsm), leesbaar met de projectgegevens", len(pdfs) == len(D["projecten"]) and "Sigma Sam" in tekst and "Teststraat 12" in tekst, (pdfs, tekst[:300]))
# opruimen binnen de eigen map
os.remove(f"{SP}/opslag/werf/{P}/v1/foto1.jpg"); run()
ok("bestand weg uit het Planbord → ook weg uit het noodoverzicht (enkel in de eigen map)", not os.path.exists(NOOD + f"/bestanden/werf/{P}/v1/foto1.jpg") and os.path.exists(DRIVE + "/PROJECTEN/Delta Daan/Plannen/Plan badkamer.pdf"))
open(f"{SP}/opslag/werf/{P}/v1/foto1.jpg", "wb").write(b"jpg"); run()
# een bestaande map die niet van het noodoverzicht is: nooit aanraken
VREEMD = T + "/vreemd"; os.makedirs(VREEMD); open(VREEMD + "/belangrijk.txt", "w").write("niet wissen")
r = run(VREEMD)
ok("bestaande map zonder merkteken: geweigerd, niets aangeraakt", r.returncode == 1 and "niets aangeraakt" in r.stdout and os.listdir(VREEMD) == ["belangrijk.txt"], r.stdout)
r = subprocess.run(["python3", BK + "/nood.py", T + "/x", SP, BK + "/nood/index.html"], env=dict(ENV, NOOD_DSN="host=localhost port=5999 dbname=bros user=bros_backup sslmode=disable connect_timeout=3"), capture_output=True, text=True)
ok("database niet bereikbaar → fout met uitleg", r.returncode == 1 and r.stdout.startswith("noodoverzicht: database"), r.stdout)
ok("geen wachtwoord in data.js of de app", "nood-test" not in open(NOOD + "/data.js").read() + open(NOOD + "/index.html").read())
# ---------- de app, zonder internet (file://) ----------
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={"width": 1300, "height": 900}); p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e))); p.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    netwerk = []; p.on("request", lambda rq: netwerk.append(rq.url) if not rq.url.startswith("file:") else None)
    p.goto("file://" + NOOD + "/index.html"); p.wait_for_timeout(500)
    t = p.locator("main").inner_text()
    ok("app opent: lijst met de actieve projecten en de stand", "260194" in p.locator("main").inner_text() and "Stand van" in p.locator("#stand").inner_text() and "240001" not in t, t[:300])
    p.fill("#zoek", "sigma"); p.wait_for_timeout(200)
    ok("zoeken op klant", p.locator("tr[data-p]").count() == 1)
    p.fill("#zoek", ""); p.wait_for_timeout(200)
    p.locator(f"tr[data-p='{P}']").click(); p.wait_for_timeout(300)
    ok("project openen: gegevens en cijfers (klantprijs, kost, marge)", "Klantprijs" in p.locator("main").inner_text() and "Marge" in p.locator("main").inner_text())
    for tab in ("taken", "meetstaat", "facturatie", "werf", "verslagen", "documenten"):
        p.click(f"[data-tab={tab}]"); p.wait_for_timeout(150)
    p.click("[data-tab=meetstaat]"); p.wait_for_timeout(200)
    tot = sum((-1 if r_["status"] == "minwerk" else 1) * round(float(r_["hoeveelheid"] or 0) * float(r_["ep"] or 0), 2) for r_ in D["meetstaat"] if r_["project_id"] == P and r_["status"] != "vervallen")
    mt = p.locator("main").inner_text().lower()
    ok("meetstaat: totaal per lot en project, met kost EP en marge", "totaal" in mt and "kost ep" in mt and "marge" in mt)
    p.click("[data-tab=documenten]"); p.wait_for_timeout(200)
    href = p.locator("a", has_text="Plan badkamer.pdf").get_attribute("href")
    from urllib.parse import unquote
    ok("document opent offline uit de Drive-map (pad klopt)", href and os.path.exists(os.path.normpath(os.path.join(NOOD, unquote(href)))), href)
    href2 = p.locator("a", has_text="ovk.pdf").get_attribute("href")
    ok("Planbord-bestand opent uit de map bestanden", href2 and os.path.exists(os.path.join(NOOD, unquote(href2))), href2)
    p.click("[data-view=contacten]"); p.wait_for_timeout(200)
    ok("contacten met gsm-link", p.locator("main a[href^='tel:'], main a[href^='mailto:']").count() >= 1)
    p.go_back(); p.wait_for_timeout(200)
    p.set_viewport_size({"width": 390, "height": 844}); p.goto("file://" + NOOD + "/index.html#p/" + P + "/meetstaat"); p.wait_for_timeout(400)
    ok("smal scherm: project leesbaar", "Totaal" in p.locator("main").inner_text())
    p.screenshot(path=WORK + "/shots/t94_gsm.png"); p.set_viewport_size({"width": 1300, "height": 900}); p.goto("file://" + NOOD + "/index.html#p/" + P + "/info"); p.wait_for_timeout(300)
    p.screenshot(path=WORK + "/shots/t94_project.png", full_page=True)
    ok("werkt zonder internet (geen enkele netwerkoproep)", not netwerk, netwerk[:5])
    ok("geen fouten in de console", not errs, errs)
    b.close()
# ---------- in de nachtelijke back-up ----------
APPD = T + "/app"; os.makedirs(APPD); DOEL = T + "/ssd/BROS-backup"; open(DOEL + "/.bros-backup-doel", "w").close()
open(APPD + "/config.env", "w").write(f'BACKUP_DOEL="{DOEL}"\nDB_HOST="localhost"\nDB_PORT="5444"\nDB_NAME="bros"\nDB_USER="bros_backup"\nDB_SSL="disable"\nNOOD_MAP="{NOOD}"\nNOOD_PY="python3"\n')
r = subprocess.run(["bash", BK + "/bros-backup.sh", "--stap", "nood", "--niet-melden"], env=dict(os.environ, BROS_BACKUP_APP=APPD, BROS_BACKUP_LOG=T + "/log.txt", BROS_TEST_GEHEIMEN="1", BROS_G_DB_WACHTWOORD="nood-test", BROS_G_RESTIC_WACHTWOORD="x"), capture_output=True, text=True, timeout=120)
L = json.load(open(DOEL + "/logboek/laatste.json"))
ok("stap 'nood' in de nachtelijke back-up", r.returncode == 0 and L["stappen"]["nood"]["status"] == "ok" and "projecten" in L["stappen"]["nood"]["detail"], [r.returncode, L["stappen"].get("nood")])
open(APPD + "/config.env", "a").write(f'NOOD_MAP="{T}/geen-drive/BROS/Noodoverzicht"\n')
r = subprocess.run(["bash", BK + "/bros-backup.sh", "--stap", "nood", "--niet-melden"], env=dict(os.environ, BROS_BACKUP_APP=APPD, BROS_BACKUP_LOG=T + "/log.txt", BROS_TEST_GEHEIMEN="1", BROS_G_DB_WACHTWOORD="nood-test", BROS_G_RESTIC_WACHTWOORD="x"), capture_output=True, text=True, timeout=120)
L = json.load(open(DOEL + "/logboek/laatste.json"))
ok("Google Drive niet gevonden → fout met uitleg", L["stappen"]["nood"]["status"] == "fout" and "Google Drive" in L["stappen"]["nood"]["detail"], L["stappen"].get("nood"))
ok("installeer.sh: geldige bash, met --nood", subprocess.run(["bash", "-n", BK + "/installeer.sh"]).returncode == 0 and "--nood" in open(BK + "/installeer.sh").read())
pg("alter role bros_backup nologin password null", f=None)
pg("delete from projecten where id in (%s, %s)", (OUD, NIEUW), f=None)
shutil.rmtree(T, ignore_errors=True)
for k, v in R.items(): print(("  " if v == "OK" else "✗ ") + k + ("" if v == "OK" else " → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
