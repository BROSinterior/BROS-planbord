"""2.0 — vijf vaste plekken (Vandaag, Projecten, Planning, Financieel, Mensen), Te behandelen met wie aan zet is,
projectcockpit (Stand van zaken) en tabbladen volgens de stand, kolom Aan zet, gebruiksmeting (script 088), functiekaart.
Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:700]
CA = "cccccccc-2000-0000-0000-00000000000a"; CK = "cccccccc-2000-0000-0000-00000000000b"
T1 = "abababab-2000-0000-0000-000000000001"; T2 = "abababab-2000-0000-0000-000000000002"; T3 = "abababab-2000-0000-0000-000000000003"
pg("insert into contacten (id, soort, naam, email) values (%s,'aannemer','Omega Olaf','aan@x.be')", (CA,), f=None)
pg("insert into contacten (id, soort, naam, email) values (%s,'klant','Delta Daan','klant@x.be')", (CK,), f=None)
for c, r in ((CA, "aannemer"), (CK, "bouwheer")): pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,%s) on conflict do nothing", (P, c, r), f=None)
gis = pg("select (current_date - 3)::text")[0]; morgen = pg("select (current_date + 5)::text")[0]
pg("update projecten set status='lopend' where id=%s", (P,), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Offerte nakijken',%s,%s,%s,2,'todo')", (T1, P, B, gis, gis), f=None)
pg("insert into taken (id, project_id, titel, contact_id, start, eind, status) values (%s,%s,'Tegels kiezen',%s,%s,%s,'todo')", (T2, P, CK, gis, gis), f=None)
pg("insert into taken (id, project_id, titel, contact_id, start, eind, uren_gepland, status) values (%s,%s,'Tegels plaatsen',%s,%s,%s,8,'todo')", (T3, P, CA, morgen, morgen), f=None)

# --- 1. databank: gebruiksmeting ---
r = psql_file(REPO + "/sql/088_gebruik.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 088 mag opnieuw uitgevoerd worden (1|1|≥88)", r.returncode == 0 and _l.startswith("1|1|") and int(_l.split("|")[-1]) >= 88, (r.stdout[-300:], r.stderr[-300:]))
ok("teamlid telt een scherm (2× = aantal 2)", fout(M, "select gebruik_tel('overzicht')") is None and fout(M, "select gebruik_tel('overzicht')") is None and pg("select aantal from gebruik where user_id=%s and scherm='overzicht'", (M,))[0] == 2)
ok("vreemde tekens worden weggefilterd", fout(M, "select gebruik_tel('p:cockpit<script>')") is None and pg("select count(*) from gebruik where scherm='p:cockpitscript'")[0] == 1)
ok("klant en aannemer tellen niet mee", fout(K, "select gebruik_tel('x')") is None and fout(A, "select gebruik_tel('x')") is None and pg("select count(*) from gebruik where scherm='x'")[0] == 0)
ok("enkel beheer leest het gebruik", als(B, "select count(*) from gebruik")[0] >= 2 and als(M, "select count(*) from gebruik")[0] == 0)
ok("niemand schrijft rechtstreeks in de tabel", fout(M, "insert into gebruik (user_id, scherm) values (%s,'y')", (M,)) is not None and fout(B, "update gebruik set aantal = 99") is not None)
pg("delete from gebruik", f=None)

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
    top = p.locator("nav.tabs").inner_text()
    ok("hoofdbalk: de vijf plekken, geen Meer-menu", all(x in top for x in ["Vandaag", "Projecten", "Planning", "Financieel", "Mensen"]) and p.locator("[data-act=nav-meer]").count() == 0 and "Taken" not in top and "Uren" not in top, top)
    sub = p.locator(".hub-sub").inner_text()
    ok("Vandaag: tabbladen Te behandelen, Mijn werk, Uren, Notities", all(x in sub for x in ["Te behandelen", "Mijn werk", "Uren", "Notities"]), sub)
    pwacht(p, lambda: "Offerte nakijken" in p.locator("#wachtopjou").inner_text()); wj = p.locator("#wachtopjou").inner_text()
    ok("Te behandelen: titel en te late taak", "Te behandelen" in wj and "Offerte nakijken" in wj, wj[:800])
    ok("Te behandelen: wacht op klant (te laat) apart", "wacht op klant of aannemer" in wj.lower() and "Tegels kiezen" in wj and "wacht op klant ·" in wj, wj[:1200])
    ok("teller bij Vandaag telt enkel wat op BROS wacht", p.evaluate("() => tbTeller()") >= 1 and "Tegels kiezen" not in json.dumps(p.evaluate("() => wjExtern().map(x => x.titel)")))
    p.locator('nav.tabs [data-hub="planning"]').click(); p.wait_for_timeout(400)
    ok("Planning: Fasen, Week, Lijst", p.evaluate("() => S.view") == "planning" and all(x in p.locator(".hub-sub").inner_text() for x in ["Fasen", "Week", "Lijst"]), p.locator(".hub-sub").inner_text())
    p.locator('.hub-sub [data-nav="taken"]').click(); p.wait_for_timeout(300)
    p.locator('nav.tabs [data-hub="vandaag"]').click(); p.wait_for_timeout(300)
    p.locator('nav.tabs [data-hub="planning"]').click(); p.wait_for_timeout(300)
    ok("een plek onthoudt het laatste tabblad (Lijst)", p.evaluate("() => S.view") == "taken")
    p.locator('nav.tabs [data-hub="financieel"]').click(); p.wait_for_timeout(300)
    ok("Financieel (beheer): Facturen en Cijfers", all(x in p.locator(".hub-sub").inner_text() for x in ["Facturen", "Cijfers"]))
    p.locator('nav.tabs [data-hub="mensen"]').click(); p.wait_for_timeout(300)
    ok("Mensen: Contacten en Team", all(x in p.locator(".hub-sub").inner_text() for x in ["Contacten", "Team"]))
    # projecten
    p.locator('nav.tabs [data-hub="projecten"]').click(); p.wait_for_timeout(400)
    rij = p.locator(f'tr[data-open="{P}"]').inner_text()
    ok("projectenlijst: kolom Aan zet (BROS, klant, aannemer)", "Aan zet" in p.locator("main thead").first.inner_text() and "BROS" in rij and "klant" in rij and "aannemer" in rij, rij)
    p.locator(f'tr[data-open="{P}"]').click(); p.wait_for_timeout(500)
    ok("een project opent op Stand van zaken", p.evaluate("() => S.ptab") == "cockpit")
    cp = p.locator("main .cp").inner_text()
    ok("cockpit: fase, volgende stap, wie aan zet, komende 2 weken", all(x in cp for x in ["Waar staat het project?", "Volgende stap", "Offerte nakijken", "Wie is aan zet?", "Tegels kiezen", "Tegels plaatsen", "De komende 2 weken"]), cp[:1500])
    ok("cockpit: aannemer moet zijn datum nog bevestigen", "Datum bevestigen: Tegels plaatsen" in cp and "nog niet bevestigd" in cp, cp[:1500])
    ok("cockpit (beheer): financieel in het kort", "Financieel in het kort" in cp)
    grp = p.locator(".pgroepen").inner_text()
    ok("projectgroepen in de volgorde van de uitvoering", grp.index("Stand van zaken") < grp.index("Werk") < grp.index("Werf") < grp.index("Ontwerp"), grp)
    p.locator('.cp [data-ptab="taken"]').first.click(); p.wait_for_timeout(300)
    ok("link in de cockpit opent het tabblad", p.evaluate("() => S.ptab") == "taken")
    p.screenshot(path=WORK + "/shots/t200-taken.png")
    pg("update projecten set status='offerte' where id=%s", (P,), f=None)
    p.evaluate("async () => { await refetch('projecten'); S.ptab = 'cockpit'; render(); }"); p.wait_for_timeout(400)
    grp = p.locator(".pgroepen").inner_text()
    ok("in offerte: Ontwerp vooraan, geen Oplevering/Naservice", grp.index("Ontwerp") < grp.index("Werk") and not p.evaluate("() => /data-ptab=\"(oplevering|naservice)\"/.test(document.querySelector('main').innerHTML)"), grp)
    p.screenshot(path=WORK + "/shots/t200-cockpit.png", full_page=True)
    pg("update projecten set status='lopend' where id=%s", (P,), f=None); p.evaluate("async () => { await refetch('projecten'); render(); }")
    # functiekaart en gebruik
    p.locator('.acct-knop').click(); p.wait_for_timeout(200)
    p.locator('.acct-menu [data-nav="functiekaart"]').click(); p.wait_for_timeout(400)
    fk = p.locator("main").inner_text()
    ok("functiekaart: plekken, portalen en mails", all(x in fk for x in ["Functiekaart", "Vandaag", "Te behandelen", "Stand van zaken", "Werkportaal (arbeiders)", "Dagmail"]), fk[:600])
    p.locator('[data-fk-rol="a"]').click(); p.wait_for_timeout(200)
    ok("functiekaart: filter op rol (arbeider)", "Werkportaal" in p.locator("main .fk").inner_text() and "Facturen" not in p.locator("main .fk").inner_text())
    ok("gebruiksmeting: schermen geteld (overzicht, p:cockpit, functiekaart)", pwacht(p, lambda: {"overzicht", "p:cockpit", "functiekaart"} <= set(x[0] for x in (pg("select scherm from gebruik where user_id=%s", (B,), f="all") or []))), pg("select scherm, aantal from gebruik", f="all"))
    p.evaluate("() => { S.view = 'instellingen'; render(); }"); p.wait_for_timeout(1200)
    ok("Instellingen › Gebruik toont de telling", pwacht(p, lambda: "Keer geopend" in p.locator("[data-gebruik]").inner_text() and "Te behandelen" in p.locator("[data-gebruik]").inner_text()), p.locator("[data-gebruik]").inner_text()[:500] if p.locator("[data-gebruik]").count() else "")
    ok("geen JS-fouten (beheer)", not [e for e in errs if "PE " in e], errs)
    # medewerker
    m, merrs = nieuwe_pagina(b, 1440, 950); login(m, "medewerker@test.local")
    top = m.locator("nav.tabs").inner_text()
    ok("medewerker: geen Facturen; Financieel enkel Cijfers", "Financieel" in top and m.evaluate("() => hubTabs(HUBS[3]).map(t => t[0]).join(',')") == "rapporten")
    m.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='cockpit'; render(); }}"); m.wait_for_timeout(400)
    ok("medewerker: cockpit zonder geldblok", "Wie is aan zet?" in m.locator("main").inner_text() and "Financieel in het kort" not in m.locator("main").inner_text())
    ok("geen JS-fouten (medewerker)", not [e for e in merrs if "PE " in e], merrs)
    # gsm
    g, gerrs = nieuwe_pagina(b, 390, 844); login(g, "beheer@test.local")
    bal = g.locator(".gsm-balk").inner_text()
    ok("gsm: balk onderaan met de vijf plekken", all(x in bal for x in ["Vandaag", "Projecten", "Planning", "Financieel", "Mensen"]) and g.locator("[data-act=nav-meer-gsm]").count() == 0, bal)
    g.locator('.gsm-balk [data-hub="planning"]').click(); g.wait_for_timeout(400)
    ok("gsm: tabbladen van de plek zichtbaar", g.locator(".hub-sub").is_visible() and "Week" in g.locator(".hub-sub").inner_text())
    g.screenshot(path=WORK + "/shots/t200-gsm.png")
    ok("geen JS-fouten (gsm)", not [e for e in gerrs if "PE " in e], gerrs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
