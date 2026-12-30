"""1.97 — Vragen en klachten meteen doorgeven aan een aannemer (script 085): als werfpunt (met deadline), of na de
voorlopige oplevering als naservicepunt. De klant ziet het punt zonder de naam van de aannemer. Enkel verzonnen testgegevens."""
import os, sys, re, json, subprocess; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
CA = "cccccccc-9700-0000-0000-00000000000a"; CB = "cccccccc-9700-0000-0000-00000000000b"; G = "abababab-9700-0000-0000-0000000000a1"; BR = "abababab-9700-0000-0000-0000000000b1"
VK = "abababab-9700-0000-0000-0000000000c1"; VK2 = "abababab-9700-0000-0000-0000000000c2"; VA = "abababab-9700-0000-0000-0000000000c3"
pg("insert into contacten (id, soort, naam, email, user_id, vakgebied) values (%s,'aannemer','Omega Olaf','aan@x.be',%s,'Schrijnwerk')", (CA, A), f=None)
pg("insert into contacten (id, soort, naam, email) values (%s,'aannemer','Tau Tegels','partner@x.be')", (CB,), f=None)
pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'aannemer')", (P, CA), f=None)
pg("insert into assistent_gesprekken (id, project_id, user_id, contact_id) values (%s,%s,%s,%s)", (G, P, K, CK), f=None)
pg("insert into assistent_berichten (id, gesprek_id, project_id, rol, tekst) values (%s,%s,%s,'klant','De deur van de keukenkast klemt')", (BR, G, P), f=None)
def voorstel(vid, bron="assistent", onderwerp="klacht", titel="Deur keukenkast klemt", contact=None, bericht=BR):
    pg("insert into taak_voorstellen (id, project_id, bericht_id, titel, onderwerp, vraag, bron, contact_id, urgentie) values (%s,%s,%s,%s,%s,%s,%s,%s,'normaal')",
       (vid, P, bericht if bron == "assistent" else None, titel, onderwerp, "De deur van de keukenkast klemt sinds gisteren.", bron, contact), f=None)
voorstel(VK); voorstel(VK2, titel="Plint los in de gang")
voorstel(VA, bron="aannemer", onderwerp="overig", titel="Stopcontact zit in de weg", contact=CA)

ok("schemaversie 85", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 85)
r = psql_file(REPO + "/sql/085_voorstel_aannemer.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 085 mag opnieuw uitgevoerd worden (3|1|≥85)", r.returncode == 0 and _l.startswith("3|1|") and int(_l.split("|")[-1]) >= 85, (r.stdout[-300:], r.stderr[-300:]))
ok("een klant kan niets doorgeven", fout(K, "select voorstel_doorgeven(%s, %s)", (VK, CA)) is not None)
ok("aan een klantcontact doorgeven geweigerd", "aannemer" in (fout(M, "select voorstel_doorgeven(%s, %s)", (VK, CK)) or ""))
# --- werfpunt (project nog niet opgeleverd), aan een aannemer die nog niet op het project staat ---
x = als(M, "select (r).status, (r).vaststelling_id::text, (r).doorgegeven_aan::text, (r).naservice_id from (select voorstel_doorgeven(%s, %s, 'Deur keukenkast klemt', 'Deur hangt scheef, scharnier bijstellen', '2027-01-15', 'Bedankt, de vakman komt langs.') r) s", (VK, CB))
ok("medewerker geeft de klacht door → werfpunt", x and x[0] == "bevestigd" and x[1] and x[2] == CB and x[3] is None, x)
vs = pg("select contact_id::text, deadline::text, prioriteit, status, te_beoordelen, gemeld_door_klant::text, omschrijving from vaststellingen where id=%s", (x[1],)) if x else None
ok("werfpunt: aannemer, deadline, prioriteit hoog (klacht), meteen open, gemeld door de klant", vs == (CB, "2027-01-15", "hoog", "open", False, CK, "Deur hangt scheef, scharnier bijstellen"), vs)
ok("de aannemer werd aan het project gekoppeld", pg("select rol from project_contacten where project_id=%s and contact_id=%s", (P, CB)) == ("aannemer",))
ok("klant ziet het punt in zijn portaal (werf)", als(K, "select count(*) from klant_vaststellingen where id=%s", (x[1],))[0] == 1)
ok("klant ziet geen naam van de aannemer", "contact_id" not in [r[0] for r in pg("select column_name from information_schema.columns where table_name='klant_vaststellingen'", f="all")])
ok("antwoord in het gesprek van de klant", pg("select count(*) from assistent_berichten where gesprek_id=%s and rol='bros' and tekst like 'Bedankt, de vakman%%'", (G,))[0] == 1
   and pg("select bros_antwoord from taak_voorstellen where id=%s", (VK,))[0] == "Bedankt, de vakman komt langs.")
ok("tweede keer doorgeven geweigerd", "afgehandeld" in (fout(M, "select voorstel_doorgeven(%s, %s)", (VK, CA)) or ""))
# --- vraag van een aannemer: gemeld door die aannemer ---
y = als(B, "select (voorstel_doorgeven(%s, %s)).vaststelling_id::text", (VA, CA))[0]
ok("vraag van een aannemer → werfpunt, gemeld door die aannemer", pg("select gemeld_door_aannemer::text, gemeld_door_klant, prioriteit from vaststellingen where id=%s", (y,)) == (CA, None, "normaal"))
ok("aannemer ziet het werfpunt in zijn portaal", als(A, "select count(*) from aan_vaststellingen where id=%s", (y,))[0] == 1)
# --- na de voorlopige oplevering: naservicepunt ---
pg("update projecten set voorlopig_opgeleverd_op = current_date - 20 where id=%s", (P,), f=None)
z = als(B, "select (r).naservice_id::text, (r).vaststelling_id from (select voorstel_doorgeven(%s, %s, null, 'Plint opnieuw vastzetten') r) s", (VK2, CA))
ns = pg("select status, contact_id::text, uitvoerder_verborgen, klant_zichtbaar, bron, gemeld_door::text, omschrijving from naservice_punten where id=%s", (z[0],)) if z and z[0] else None
ok("opgeleverd project → naservicepunt, meteen toegewezen", z and z[1] is None and ns == ("aanvaard", CA, True, True, "klant", CK, "Plint opnieuw vastzetten"), (z, ns))
ev = pg("select soort, zichtbaar_klant, zichtbaar_aannemer, melden from naservice_gebeurtenissen where punt_id=%s", (z[0],), f="all") if z else []
ok("toewijzing: melding voor de aannemer, niet voor de klant", ("toegewezen", False, True, True) in ev, ev)
ok("klant ziet het naservicepunt zonder uitvoerder", als(K, "select uitvoerder from klant_naservice_punten where id=%s", (z[0],)) == (None,))
gewoon = pg("insert into naservice_punten (project_id, titel, bron, status, contact_id, klant_zichtbaar) values (%s, 'Kraan lekt', 'mail', 'aanvaard', %s, true) returning id::text", (P, CA))[0]
ok("gewone naservicepunten tonen de uitvoerder nog", als(K, "select uitvoerder from klant_naservice_punten where id=%s", (gewoon,)) == ("Omega Olaf",))
ok("aannemer ziet het naservicepunt", als(A, "select count(*) from aan_naservice_punten where id=%s", (z[0],))[0] == 1)
pg("update projecten set voorlopig_opgeleverd_op = null where id=%s", (P,), f=None)

# --- scherm Voorstellen ---
pg("delete from taak_voorstellen", f=None); voorstel(VK); pg("delete from project_contacten where contact_id=%s", (CB,), f=None)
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
    p, errs = nieuwe_pagina(b, 1440, 950); login(p, "beheer@test.local")
    p.evaluate("() => { S.view='voorstellen'; S.project=null; render(); }"); p.wait_for_timeout(500)
    ok("Voorstellen: knop 'Aan aannemer…'", p.locator(f'[data-act="vt-aan"][data-id="{VK}"]').count() == 1)
    p.locator(f'[data-act="vt-aan"][data-id="{VK}"]').click(); p.wait_for_timeout(300)
    ok("formulier: aannemers van het project apart van de andere", p.locator('#vd_aan optgroup[label="Op dit project"] option').count() >= 1 and p.locator('#vd_aan optgroup[label^="Andere aannemers"] option').count() >= 1
       and p.locator(f'#vd_aan option[value="{CK}"]').count() == 0)
    p.select_option("#vd_aan", CA); p.fill("#vd_dl", "2027-01-20"); p.locator("#mform button[type=submit]").click()
    ok("doorgegeven als werfpunt aan de gekozen aannemer", pwacht(p, lambda: pg("select doorgegeven_aan::text, vaststelling_id is not null, status from taak_voorstellen where id=%s", (VK,)) == (CA, True, "bevestigd")))
    vid = pg("select vaststelling_id::text from taak_voorstellen where id=%s", (VK,))[0]
    ok("mail aan de aannemer (werfpuntdoorgeven) en antwoord aan de klant (antwoordmail)", pwacht(p, lambda: any(x.get("action") == "werfpuntdoorgeven" and x.get("id") == vid for x in gw.DRIVE_LOG) and any(x.get("action") == "antwoordmail" and x.get("id") == VK for x in gw.DRIVE_LOG)))
    p.wait_for_timeout(500); p.evaluate("() => { S.view='voorstellen'; render(); }"); p.wait_for_timeout(300)
    kaart = p.evaluate(f"() => voorstelCard(S.taak_voorstellen['{VK}'], true)")
    ok("voorstel toont 'doorgegeven aan Omega Olaf als werfpunt'", "doorgegeven aan <b>Omega Olaf</b> als werfpunt" in kaart, kaart[-600:])
    p.screenshot(path=WORK + "/shots/t97-voorstellen.png", full_page=True)
    ok("geen JS-fouten", not [e for e in errs if "PE " in e], errs)
# --- Drive-script: mail aan de aannemer ---
js = r"""
const fs = require("fs"), vm = require("vm"); const src = fs.readFileSync(process.argv[2] + "/drive/Code.gs", "utf8"); const mails = []; const cache = {};
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, getProperties: () => ({}), setProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 10) }, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 }, GmailApp: { getAliases: () => [], sendEmail() { } } };
vm.createContext(ctx); vm.runInContext(src + "\n;this.__t = { werfpuntDoorgeven };", ctx);
ctx.caller = () => ({ id: "u", name: "Phil", role: "beheer" }); ctx.portaalMail = (to, s, t, h) => mails.push({ to, s, t, h });
ctx.pbAdmin = (p) => p.startsWith("/rest/v1/vaststellingen") ? [{ id: "x", nr: 12, titel: "Deur keukenkast klemt", omschrijving: "Scharnier bijstellen", deadline: "2027-01-20", status: "open", project_id: "p", contact_id: "c", prioriteit: "hoog", ruimte: "keuken" }]
  : p.startsWith("/rest/v1/contacten") ? [{ naam: "Omega Olaf", email: "aan@x.be", soort: "aannemer" }] : p.startsWith("/rest/v1/projecten") ? [{ nummer: "260099", klant: "Delta Daan", adres: "Teststraat 12", postcode: "2018", gemeente: "Antwerpen" }] : [];
const r1 = ctx.__t.werfpuntDoorgeven({ token: "t", id: "abababab-0000-0000-0000-000000000001" }); const r2 = ctx.__t.werfpuntDoorgeven({ token: "t", id: "abababab-0000-0000-0000-000000000001" });
console.log(JSON.stringify({ r1, r2, n: mails.length, m: mails[0] }));
"""
open("/tmp/t97gs.js", "w").write(js)
o = json.loads(subprocess.run(["node", "/tmp/t97gs.js", REPO], capture_output=True, text=True).stdout or "{}")
m = o.get("m") or {}
ok("Drive-script: één mail aan de aannemer met punt, werf, deadline en portaal", o.get("n") == 1 and (o.get("r1") or {}).get("naar") == "aan@x.be" and "V-012" in m.get("s", "") and "Teststraat 12, 2018 Antwerpen" in m.get("t", "")
   and "20/01/2027" in m.get("t", "") and "dringend" in m.get("t", "") and "/aannemer/" in m.get("t", "") and "opgelost" in m.get("t", ""), o)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
