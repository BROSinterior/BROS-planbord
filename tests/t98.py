"""1.98 — Uitvoeringsplanning, basis (script 086): inzet per dag voor arbeiders, afwezigheden en feestdagen, aannemers
bevestigen hun datum, het scherm Uitvoering (per werf, per persoon, controlelijst, gsm-lijst) en de mails van het Drive-script
(planning gewijzigd voor de arbeider, datum bevestigen voor de aannemer). Enkel verzonnen testgegevens."""
import os, sys, re, json, subprocess; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
W = "77777777-7777-7777-7777-777777777777"; W2 = "77777777-7777-7777-7777-777777777778"; CA = "cccccccc-9800-0000-0000-00000000000a"; CB = "cccccccc-9800-0000-0000-00000000000b"
T1 = "abababab-9800-0000-0000-000000000001"; T2 = "abababab-9800-0000-0000-000000000002"; TA = "abababab-9800-0000-0000-000000000003"; TB = "abababab-9800-0000-0000-000000000004"
for uid, mail, naam in [(W, "arbeider@test.local", "Sigma Sam"), (W2, "arbeider2@test.local", "Tau Tim")]:
    pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,%s,%s)", (uid, mail, json.dumps({"name": naam})), f=None)
    pg("insert into profiles (id, email, name, role, active) values (%s,%s,%s,'arbeider',true) on conflict (id) do update set role='arbeider', active=true", (uid, mail, naam), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CA, A), f=None)
pg("insert into contacten (id, soort, naam, email) values (%s,'aannemer','Tau Tegels','partner@x.be')", (CB,), f=None)
for c in (CA, CB): pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'aannemer')", (P, c), f=None)
MA = pg("select (date_trunc('week', current_date) + interval '7 days')::date::text")[0]   # maandag volgende week
plus = lambda n: pg("select (%s::date + %s)::text", (MA, n))[0]
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Kasten plaatsen',%s,%s,%s,20,'todo')", (T1, P, W, MA, plus(2)), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Plinten',%s,%s,%s,4,'todo')", (T2, P, W, MA, MA), f=None)
pg("insert into taken (id, project_id, titel, contact_id, start, eind, uren_gepland, status) values (%s,%s,'Tegels badkamer',%s,%s,%s,16,'todo')", (TA, P, CA, plus(1), plus(2)), f=None)
pg("insert into taken (id, project_id, titel, contact_id, start, eind, uren_gepland, status) values (%s,%s,'Voegen',%s,%s,%s,8,'todo')", (TB, P, CB, plus(3), plus(3)), f=None)

# --- 1. databank ---
ok("schemaversie 86", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 86)
r = psql_file(REPO + "/sql/086_uitvoering.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 086 mag opnieuw uitgevoerd worden (2|30|1|≥86)", r.returncode == 0 and _l.startswith("2|30|1|") and int(_l.split("|")[-1]) >= 86, (r.stdout[-300:], r.stderr[-300:]))
f27 = dict(pg("select van::text, notitie from afwezigheden where user_id is null and soort='feestdag' and extract(year from van)=2027", f="all"))
ok("feestdagen 2027 (Pasen, Hemelvaart, Pinksteren berekend)", f27.get("2027-03-29") == "Paasmaandag" and f27.get("2027-05-06") == "O.-L.-H.-Hemelvaart" and f27.get("2027-05-17") == "Pinkstermaandag" and len(f27) == 10, f27)
ok("medewerker plant inzet per dag", fout(M, "insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,8)", (T1, W, MA)) is None and pg("select created_by::text from inzet where taak_id=%s", (T1,))[0] == M)
ok("zelfde taak, persoon en dag maar één keer", fout(M, "insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,2)", (T1, W, MA)) is not None)
ok("hooguit 14 u op een dag", fout(M, "insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,15)", (T1, W, plus(1))) is not None)
ok("arbeider ziet enkel zijn eigen inzet en kan niets plannen", als(W, "select count(*) from inzet")[0] == 1 and als(W2, "select count(*) from inzet")[0] == 0
   and fout(W, "insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,1)", (T2, W, plus(1))) is not None)
pg("delete from inzet", f=None)
pg("insert into afwezigheden (user_id, van, tot, soort) values (%s,%s,%s,'verlof')", (W2, MA, MA), f=None)
ok("arbeider ziet zijn eigen afwezigheden en die van iedereen, niet die van een collega", als(W, "select count(*) from afwezigheden where user_id=%s", (W2,))[0] == 0 and als(W, "select count(*) from afwezigheden where user_id is null")[0] >= 30 and als(W2, "select count(*) from afwezigheden where user_id=%s", (W2,))[0] == 1)
ok("aannemer ziet geen afwezigheden", als(A, "select count(*) from afwezigheden")[0] == 0)
pg("delete from afwezigheden where user_id is not null", f=None)
ok("aannemer ziet start en bevestiging van zijn taak", als(A, "select start::text, aannemer_bevestiging from aan_taken where id=%s", (TA,)) == (plus(1), ""))
ok("aannemer kan een andere aannemer zijn datum niet bevestigen", "niet voor jou" in (fout(A, "select aannemer_taak_bevestig(%s, true)", (TB,)) or ""))
ok("'kan niet' vraagt een reden", "waarom" in (fout(A, "select aannemer_taak_bevestig(%s, false, '')", (TA,)) or "").lower())
ok("aannemer bevestigt zijn datum", fout(A, "select aannemer_taak_bevestig(%s, true)", (TA,)) is None and pg("select aannemer_bevestiging, aannemer_bevestigd_start::text from taken where id=%s", (TA,)) == ("ok", plus(1)))
ok("klant of medewerker kan niet bevestigen in de plaats van de aannemer", fout(K, "select aannemer_taak_bevestig(%s, true)", (TA,)) is not None and fout(M, "select aannemer_taak_bevestig(%s, true)", (TA,)) is not None)
pg("update taken set aannemer_bevestiging='', aannemer_bevestigd_start=null, aannemer_bevestigd_eind=null where id=%s", (TA,), f=None)

start_postgrest(); poort(); zetapp()
def pwacht(pagina, fn, t=10.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p, errs = nieuwe_pagina(b, 1500, 950); login(p, "beheer@test.local")
    ok("Meer-menu: Uitvoering", p.evaluate("() => navMeerItems().l.some(x => x[0] === 'uitvoering')"))
    p.evaluate(f"() => {{ S.view='uitvoering'; S.project=null; UV.week='{MA}'; render(); }}"); p.wait_for_timeout(500)
    mt = p.locator("main").inner_text()
    ok("per werf: project met arbeider (periode) en aannemers (nog niet bevestigd)", "Delta Daan" in mt and p.locator(".uv-chip.uv-periode").count() >= 3 and p.locator(".uv-chip.uv-aan").count() == 3 and "?" in p.locator(".uv-chip.uv-aan").first.inner_text(), mt[:600])
    ctrl = p.locator("[data-uv-ctrl]").inner_text()
    ok("controlelijst: nog per dag in te plannen en datums niet bevestigd", "nog niet per dag ingepland" in ctrl and ctrl.count("datum nog niet bevestigd") == 2, ctrl[:600])
    p.locator(f'.uv-chip[data-uv-inzet="{T1}"]').first.click(); p.wait_for_timeout(300)
    ok("inzet-formulier: de werkdagen van de taak", p.locator("[data-uv-dag]").count() == 3)
    p.locator('[data-uv="verdeel"]').click(); p.wait_for_timeout(200)
    ok("verdelen: 20 u gelijk over 3 dagen (per halfuur afgerond, samen 20 u)", [x.input_value() for x in p.locator("[data-uv-dag]").all()] == ["7", "6,5", "6,5"], [x.input_value() for x in p.locator("[data-uv-dag]").all()])
    p.locator("#mform button[type=submit]").click()
    ok("inzet bewaard (3 dagen, 20 u)", pwacht(p, lambda: pg("select count(*), sum(uren)::float from inzet where taak_id=%s", (T1,)) == (3, 20.0)))
    ok("agenda bijgewerkt na de inzet (uitvoeringsync)", pwacht(p, lambda: any(x.get("action") == "uitvoeringsync" and x.get("id") == T1 for x in gw.DRIVE_LOG), 8))
    p.wait_for_timeout(300)
    ok("chip toont nu de uren per dag", p.locator(f'.uv-chip[data-uv-inzet="{T1}"]:not(.uv-periode)').count() == 3 and "7 u" in p.locator(f'.uv-chip[data-uv-inzet="{T1}"]').first.inner_text(), [x.inner_text() + "|" + (x.get_attribute("class") or "") for x in p.locator(".uv-chip").all()])
    # overbezet en afwezig
    pg("insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,4)", (T2, W, MA), f=None)
    pg("insert into afwezigheden (user_id, van, tot, soort, notitie) values (%s,%s,%s,'verlof','tandarts')", (W, plus(2), plus(2)), f=None)
    p.evaluate("async () => { await refetch('inzet'); await refetch('afwezigheden'); render(); }"); p.wait_for_timeout(400)
    p.locator('[data-uv="modus"][data-m="persoon"]').click(); p.wait_for_timeout(300)
    ctrl = p.locator("[data-uv-ctrl]").inner_text()
    ok("controlelijst: meer dan 8 u en ingepland tijdens verlof", "11 u ingepland (meer dan 8 u)" in ctrl and "ingepland tijdens verlof (tandarts)" in ctrl, ctrl[:800])
    ok("per persoon: rode cellen (overbezet en verlof) en 12 / 8 u", p.locator(".uv-cel.uv-fout").count() == 2 and "11 / 8 u" in p.locator("main").inner_text(), p.locator(".uv-tabel").inner_text()[:600])
    ok("per persoon: aannemers als rij", "Omega Olaf" in p.locator(".uv-tabel").inner_text() and "Tau Tegels" in p.locator(".uv-tabel").inner_text())
    # afwezigheid voor iedereen via het formulier
    p.locator('[data-uv="afw-nieuw"]').click(); p.wait_for_timeout(200)
    p.fill("#af_van", plus(3)); p.fill("#af_tot", plus(3)); p.select_option("#af_soort", "weerverlet"); p.fill("#af_not", "vorst"); p.locator("#mform button[type=submit]").click()
    ok("weerverlet voor iedereen bewaard en in de dagkop", pwacht(p, lambda: pg("select user_id, soort, notitie from afwezigheden where van=%s and soort='weerverlet'", (plus(3),)) == (None, "weerverlet", "vorst")) and pwacht(p, lambda: "Weerverlet" in p.locator(".uv-tabel thead").inner_text()))
    p.screenshot(path=WORK + "/shots/t98-uitvoering.png", full_page=True)
    # aannemer bevestigt → ✓ in het Planbord
    pg("update taken set aannemer_bevestiging='ok', aannemer_bevestigd_start=start, aannemer_bevestigd_eind=eind where id=%s", (TA,), f=None)
    p.evaluate("async () => { await refetch('taken'); render(); }"); p.wait_for_timeout(400)
    ok("bevestigde datum: ✓ en weg uit de controlelijst", p.evaluate(f"() => uvBevestiging(S.taken['{TA}'])") == "ok" and p.locator("[data-uv-ctrl]").inner_text().count("datum nog niet bevestigd") == 1)
    p.evaluate(f"async () => {{ await dbUpdate('taken', '{TA}', {{ eind: '{plus(4)}' }}); render(); }}"); p.wait_for_timeout(400)
    ok("datum verschoven → opnieuw te bevestigen", p.evaluate(f"() => uvBevestiging(S.taken['{TA}'])") == "open")
    # gsm: lijst per dag
    g, gerrs = nieuwe_pagina(b, 390, 844); login(g, "beheer@test.local")
    g.evaluate(f"() => {{ S.view='uitvoering'; S.project=null; UV.week='{MA}'; render(); }}"); g.wait_for_timeout(500)
    ok("gsm: lijst per dag in plaats van een rooster", g.locator(".uv-tabel").count() == 0 and g.locator(".uv-lijst").count() >= 3)
    g.screenshot(path=WORK + "/shots/t98-gsm.png", full_page=True)
    # aannemersportaal: datum bevestigen
    a, aerrs = nieuwe_pagina(b, 1300, 900); login(a, "aan@x.be", "/app/aannemer/")
    pg("update taken set aannemer_bevestiging='', aannemer_bevestigd_start=null, aannemer_bevestigd_eind=null where id=%s", (TA,), f=None)
    a.evaluate("async () => { await start(); }"); a.wait_for_timeout(1500)
    html = a.evaluate(f"() => aanBevestigHtml(D().taken.find(t => t.id === '{TA}'))")
    ok("aannemersportaal: 'Past deze datum?' met Datum OK / Kan niet", "Datum OK" in html and "Kan niet" in html, html[:300])
    a.evaluate(f"() => {{ const d = document.createElement('div'); d.innerHTML = aanBevestigHtml(D().taken.find(t => t.id === '{TA}')); document.body.appendChild(d); }}")
    a.locator(f'[data-bevestig="{TA}"][data-ok="1"]').last.click()
    ok("aannemer klikt Datum OK → bevestigd", pwacht(a, lambda: pg("select aannemer_bevestiging from taken where id=%s", (TA,)) == ("ok",)))
    ok("geen JS-fouten", not [e for e in errs + gerrs + aerrs if "PE " in e], errs + gerrs + aerrs)

# --- Drive-script ---
js = r"""
const fs = require("fs"), vm = require("vm"); const src = fs.readFileSync(process.argv[2] + "/drive/Code.gs", "utf8"); const mails = [], patches = []; const PROPS = {};
const tz = (d, opt) => new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Europe/Brussels" }, opt)).formatToParts(d).reduce((o, p) => { o[p.type] = p.value; return o; }, {});
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set, Intl,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] || null, getProperties: () => ({}), setProperty(k, v) { PROPS[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() { }, remove() { } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d, z, f) => { const p = tz(new Date(d), { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }); return f === "H" ? String(Number(p.hour)) : p.year + "-" + p.month + "-" + p.day; } },
  Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 }, GmailApp: { getAliases: () => [], sendEmail() { } } };
vm.createContext(ctx); vm.runInContext(src + "\n;this.__t = { planningWijzigingenMelden, aannemerPlanningMelden };", ctx);
ctx.portaalMail = (to, s, t) => mails.push({ to, s, t });
const D = "2027-01-11"; let INZET = [{ taak_id: "t1", user_id: "w", datum: D, uren: 8 }];
const TAKEN = [{ id: "t1", project_id: "p", titel: "Kasten plaatsen", start: D, eind: D, assignee: "w" }, { id: "t2", project_id: "p", titel: "Plinten", start: "2027-01-12", eind: "2027-01-12", assignee: "w" }];
let AT = [{ id: "a1", project_id: "p", titel: "Tegels", start: "2027-01-12", eind: "2027-01-13", contact_id: "c1", aannemer_bevestiging: "", aannemer_gemeld: "" }, { id: "a2", project_id: "p", titel: "Voegen", start: "2027-01-14", eind: "2027-01-14", contact_id: "c1", aannemer_bevestiging: "ok", aannemer_bevestigd_start: "2027-01-14", aannemer_bevestigd_eind: "2027-01-14", aannemer_gemeld: "" }];
ctx.pbAdmin = (p, m, b) => {
  if (m === "patch") { patches.push([p, b]); const t = AT.find(x => p.includes(x.id)); if (t) Object.assign(t, b); return []; }
  if (p.startsWith("/rest/v1/profiles")) return [{ id: "w", name: "Sigma Sam", email: "sam@test.local" }];
  if (p.startsWith("/rest/v1/inzet")) return INZET;
  if (p.startsWith("/rest/v1/taken?contact_id")) return AT;
  if (p.startsWith("/rest/v1/taken")) return TAKEN;
  if (p.startsWith("/rest/v1/projecten")) return [{ id: "p", nummer: "260099", klant: "Delta Daan", adres: "Teststraat 12", gemeente: "Antwerpen" }];
  if (p.startsWith("/rest/v1/contacten")) return [{ id: "c1", naam: "Omega Olaf", email: "aan@x.be", soort: "aannemer" }];
  return [];
};
const T = ctx.__t; const om = (h) => new Date("2027-01-11T" + String(h - 1).padStart(2, "0") + ":15:00Z");   // h uur in Brussel (winter)
const r1 = T.planningWijzigingenMelden(om(10));
const r2 = T.planningWijzigingenMelden(om(11));
INZET = [{ taak_id: "t1", user_id: "w", datum: D, uren: 8 }, { taak_id: "t2", user_id: "w", datum: "2027-01-12", uren: 3 }];
const r3 = T.planningWijzigingenMelden(om(22));
const r4 = T.planningWijzigingenMelden(om(23));
const r5 = T.planningWijzigingenMelden(new Date("2027-01-12T07:15:00Z"));
const pm = mails.slice();
mails.length = 0; const a1 = T.aannemerPlanningMelden(new Date("2027-01-10T09:00:00Z")); const am = mails.slice(); mails.length = 0; const a2 = T.aannemerPlanningMelden(new Date("2027-01-10T10:00:00Z"));
console.log(JSON.stringify({ r1, r2, r3, r4, r5, pm, a1, am, a2: a2.gemaild, patches }));
"""
open("/tmp/t98gs.js", "w").write(js)
pr = subprocess.run(["node", "/tmp/t98gs.js", REPO], capture_output=True, text=True); o = json.loads(pr.stdout or "{}")
ok("planning gewijzigd: eerste ronde bewaart enkel, zonder wijziging geen mail", (o.get("r1") or {}).get("gemaild") == [] and (o.get("r2") or {}).get("gemaild") == [], (o, pr.stderr[-400:]))
ok("wijziging 's avonds laat: geen mail, de volgende ochtend wel", (o.get("r3") or {}).get("gemaild") == [] and (o.get("r4") or {}).get("gemaild") == [] and (o.get("r5") or {}).get("gemaild") == ["sam@test.local"], o)
pm = (o.get("pm") or [{}])[-1] if o.get("pm") else {}
ok("mail aan de arbeider met de nieuwe stand (dinsdag: Plinten 3 u)", "gewijzigd" in pm.get("s", "") and "Plinten · 3 u" in pm.get("t", "") and "dinsdag 12/01/2027 (vandaag)" in pm.get("t", "") and "Teststraat 12" in pm.get("t", ""), pm)
am = (o.get("am") or [{}])[0] if o.get("am") else {}
ok("aannemer: één mail voor de onbevestigde datum (niet voor de bevestigde)", (o.get("a1") or {}).get("gemaild") == ["aan@x.be"] and "Tegels" in am.get("t", "") and "Voegen" not in am.get("t", "") and "/aannemer/" in am.get("t", ""), o)
ok("aannemer: niet opnieuw voor dezelfde datum", o.get("a2") == [] and any(p[1].get("aannemer_gemeld") == "2027-01-12|2027-01-13" for p in o.get("patches", [])), o.get("patches"))
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
