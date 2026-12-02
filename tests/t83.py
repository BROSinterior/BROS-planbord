"""1.83 — Voor aannemers heet een project naar het werfadres (straat + nummer) i.p.v. de klantnaam: aannemersportaal (projectkaart,
balk, kop, werfpaneel, to-do, afspraken) en werfmodus. Zonder adres blijft de klantnaam; het team ziet in de werfmodus de klantnaam.
Ook de bevestiging (pdf) van meer-/minderwerk: zie t76. Enkel verzonnen testgegevens."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:700]
P2 = "aaaaaaaa-8300-0000-0000-000000000002"; CA = "cccccccc-8300-0000-0000-00000000000a"
pg("""insert into projecten (id, klant, naam, nummer, adres, postcode, gemeente, status, lead, btw_tarief, start)
      values (%s,'Sigma Sam','Sigma Sam','260098','','9000','Gent','lopend',%s,6,'2026-09-01')""", (P2, M), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CA, A), f=None)
for pid in (P, P2): pg("insert into project_contacten (project_id, contact_id, rol, loten) values (%s,%s,'aannemer','{9}')", (pid, CA), f=None)
afs = True
try: pg("""insert into taken (project_id, titel, status, start, afspraak, afspraak_onderwerp, afspraak_van, afspraak_tot, afspraak_contacten)
          values (%s,'Werfbezoek parket','todo',current_date + 1,'werf','Werfbezoek parket','09:00','10:00',array[%s]::uuid[])""", (P, CA), f=None)
except Exception as e: afs = False; print("  (afspraak niet aangemaakt: " + str(e)[:160] + ")")
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch()
    a, errs = nieuwe_pagina(b, 1300, 900); login(a, "aan@x.be", "/app/aannemer/"); a.wait_for_timeout(800)
    home = a.locator("body").inner_text()
    kaarten = a.locator(".pcard .pk b").all_inner_texts()
    ok("projectkaarten: het werfadres, zonder adres de klantnaam", "Teststraat 12" in kaarten and "Sigma Sam" in kaarten, kaarten)
    ok("startpagina: geen klantnaam van het project met adres", "Delta Daan" not in home, home[:900])
    if afs: ok("afspraken: project als '260099 · Teststraat 12'", "260099 · Teststraat 12" in home, home[:1200])
    a.evaluate(f"() => {{ S.project='{P}'; S.tab='overzicht'; render(); }}"); a.wait_for_timeout(600)
    mt = a.locator("body").inner_text()
    ok("projectbalk en kop: '260099 · Teststraat 12'", "260099 · Teststraat 12" in mt and "Delta Daan" not in mt.split("Je aanspreekpunt")[0], mt[:700])
    werf = a.locator(".panel:has(h2:text-is('Werf'))").inner_text()
    ok("werfpaneel: adres als titel, daaronder postcode en gemeente (niet dubbel)", "Teststraat 12" in werf and "2018 Antwerpen" in werf and "Teststraat 12, 2018" not in werf, werf)
    a.evaluate(f"() => {{ S.project='{P2}'; S.tab='overzicht'; render(); }}"); a.wait_for_timeout(500)
    mt2 = a.locator("body").inner_text(); werf2 = a.locator(".panel:has(h2:text-is('Werf'))").inner_text()
    ok("zonder adres: klantnaam zoals vroeger", "260098 · Sigma Sam" in mt2 and "9000 Gent" in werf2, [mt2[:300], werf2])
    a.screenshot(path=WORK + "/shots/t83-aannemer.png")
    ok("aannemersportaal zonder JS-fouten", not [e for e in errs if e.startswith("PE ")], errs)
    # werfmodus als aannemer
    w, werrs = nieuwe_pagina(b, 420, 860); login(w, "aan@x.be", "/app/werf/"); w.wait_for_timeout(1200)
    wl = w.locator("body").inner_text()
    ok("werfmodus (aannemer): adres i.p.v. klantnaam", "Teststraat 12" in wl and "Sigma Sam" in wl and "Delta Daan" not in wl, wl[:600])
    ok("werfmodus (aannemer): zoeken op adres", w.locator("[data-projq]").get_attribute("placeholder").startswith("Zoeken op adres"))
    w.fill("[data-projq]", "teststr"); w.wait_for_timeout(400)
    ok("werfmodus: zoeken op straatnaam vindt het project", "Teststraat 12" in w.locator("body").inner_text() and "Sigma Sam" not in w.locator(".list-proj").inner_text(), w.locator("body").inner_text()[:400])
    ok("werfmodus (aannemer) zonder JS-fouten", not [e for e in werrs if e.startswith("PE ")], werrs)
    # werfmodus als team: klantnaam blijft
    t, terrs = nieuwe_pagina(b, 420, 860); login(t, "beheer@test.local", "/app/werf/"); t.wait_for_timeout(1200)
    tl = t.locator("body").inner_text()
    ok("werfmodus (team): klantnaam zoals vroeger", "Delta Daan" in tl, tl[:600])
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
