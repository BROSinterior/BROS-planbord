"""2.2 — tweestapsverificatie in de browser (script 090, mfa.js): instellen met QR-code, verplicht maken (enkel met code),
opnieuw inloggen vraagt de code, een foute code wordt geweigerd, een medewerker zonder tweede stap moet ze instellen.
In de testpoort is 123456 altijd de juiste code."""
import os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
gw.FACTOREN.clear()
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
    p, errs = nieuwe_pagina(b, 1300, 900); login(p, "beheer@test.local"); p.wait_for_timeout(1200)
    ok("zonder tweede stap: het Planbord laadt zoals voorheen", "Vandaag" in p.locator("nav.tabs").inner_text())
    p.locator(".acct-knop").click(); p.wait_for_timeout(200); p.locator('.acct-menu [data-act="mfa-account"]').click()
    ok("onder je naam: Tweestapsverificatie met QR-code en sleutel", pwacht(p, lambda: p.locator("#mfaStap img").count() == 1 and "TESTGEHEIM234567" in p.locator("#mfaStap").inner_text()))
    p.fill("#mfa_code1", "000000"); p.locator("#mfaInBtn").click()
    ok("foute code bij het instellen: geweigerd", pwacht(p, lambda: "klopt niet" in p.locator("#mfaMsg").inner_text()))
    p.fill("#mfa_code1", "123456"); p.locator("#mfaInBtn").click()
    ok("juiste code: tweestapsverificatie staat aan", pwacht(p, lambda: any(f["status"] == "verified" for f in gw.FACTOREN.get(B, []))) and pwacht(p, lambda: p.evaluate("() => sb.auth.getSession().then(r => JSON.parse(atob(r.data.session.access_token.split('.')[1])).aal)") == "aal2"))
    p.evaluate("() => { S.view='instellingen'; render(); }"); p.wait_for_timeout(600)
    ok("Instellingen: paneel Tweestapsverificatie met wie ze al heeft", p.locator("[data-mfa-paneel]").count() == 1 and pwacht(p, lambda: "Phil" in p.locator("[data-mfa-paneel]").inner_text()))
    p.locator("[data-mfa-verplicht]").check()
    ok("verplicht maken (met code ingelogd): lukt", pwacht(p, lambda: pg("select value->>'verplicht' from instellingen where key='mfa'")[0] == "true"))
    # opnieuw inloggen: code vragen
    q, qerrs = nieuwe_pagina(b, 1300, 900)
    q.goto(f"http://127.0.0.1:{55400}/app/"); q.wait_for_timeout(800); q.fill("#email", "beheer@test.local"); q.fill("#password", "test"); q.locator("#loginBtn").click()
    ok("opnieuw inloggen: het Planbord vraagt eerst de code", pwacht(q, lambda: q.locator("#mfa_code").count() == 1))
    q.fill("#mfa_code", "111111"); q.locator("#mfaBtn").click()
    ok("foute code: geweigerd, geen gegevens", pwacht(q, lambda: "klopt niet" in q.locator("#mfaMsg").inner_text()) and q.locator("nav.tabs").count() == 0)
    q.fill("#mfa_code", "123456"); q.locator("#mfaBtn").click()
    ok("juiste code: het Planbord laadt", pwacht(q, lambda: q.locator("nav.tabs").count() == 1 and "Vandaag" in q.locator("nav.tabs").inner_text(), 15))
    # medewerker zonder tweede stap: moet instellen
    m, merrs = nieuwe_pagina(b, 1300, 900)
    m.goto(f"http://127.0.0.1:{55400}/app/"); m.wait_for_timeout(800); m.fill("#email", "medewerker@test.local"); m.fill("#password", "test"); m.locator("#loginBtn").click()
    ok("verplicht: een medewerker zonder tweede stap moet ze eerst instellen", pwacht(m, lambda: "Tweestapsverificatie instellen" in m.locator("body").inner_text() and m.locator("nav.tabs").count() == 0))
    pwacht(m, lambda: m.locator("#mfa_code1").count() == 1); m.fill("#mfa_code1", "123456"); m.locator("#mfaInBtn").click()
    ok("na het instellen laadt het Planbord voor de medewerker", pwacht(m, lambda: m.locator("nav.tabs").count() == 1, 15))
    ok("geen JS-fouten", not [e for e in errs + qerrs + merrs if "PE " in e], (errs + qerrs + merrs)[:5])
pg("update instellingen set value='{\"verplicht\": false}' where key='mfa'", f=None); gw.FACTOREN.clear()
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
