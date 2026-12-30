"""1.71 — navigatie (menu Meer, gsm-balk, projectgroepen, compacte kop, ingeklapte uitleg) en documenten via het beveiligde script."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis"); start_postgrest(); poort(); zetapp(); gw.DRIVE_LOG.clear()
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1440, 950)
    login(p, "beheer@test.local"); body = lambda q=p: q.locator("body").inner_text()
    top = p.locator("nav.tabs").inner_text()
    # 2.0: vijf vaste plekken in plaats van het menu Meer
    ok("hoofdmenu zonder Contacten, Notities, Voorstellen, Rapporten", all(x not in top for x in ["Contacten", "Notities", "Voorstellen", "Rapporten"]) and "Projecten" in top and "Mensen" in top and p.locator("[data-act=nav-meer]").count() == 0, top)
    p.locator("nav.tabs [data-hub=mensen]").click(); p.wait_for_timeout(400)
    ok("Mensen toont de tabbladen Contacten en Team", p.locator(".hub-sub").count() == 1 and "Contacten" in p.locator(".hub-sub").inner_text() and "Team" in p.locator(".hub-sub").inner_text())
    p.locator(".hub-sub [data-nav=contacten]").click(); p.wait_for_timeout(400)
    ok("tabblad opent Contacten; Mensen staat aan", p.evaluate("() => S.view") == "contacten" and p.locator("nav.tabs [data-hub=mensen][aria-current=page]").count() == 1)
    p.locator("nav.tabs [data-hub=financieel]").click(); p.wait_for_timeout(300)
    ok("Rapporten staat onder Financieel (Cijfers)", "Cijfers" in p.locator(".hub-sub").inner_text())
    # projectpagina
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='taken'; render(); }}"); p.wait_for_timeout(600)
    groepen = p.locator(".pgroepen button").all_inner_texts()
    ok("6 groepen: Stand van zaken vooraan, dan Werk, Ontwerp, Financieel, Werf, Dossier (volgorde volgens de stand)", [g.split()[0] for g in groepen][0] == "Stand" and sorted(g.split()[0] for g in groepen) == sorted(["Stand", "Werk", "Ontwerp", "Financieel", "Werf", "Dossier"]), groepen)
    ok("Werk: tabbladen Taken, Info, Planning, Uren", p.locator(".subtabs button").all_inner_texts()[:4] == ["Taken", "Info", "Planning", "Uren"], p.locator(".subtabs button").all_inner_texts())
    p.locator(".pgroepen button", has_text="Financieel").click(); p.wait_for_timeout(500)
    ok("Financieel opent de meetstaat, tabbladen Meetstaat + Facturatie", p.evaluate("() => S.ptab") == "meetstaat" and p.locator(".subtabs button").all_inner_texts() == ["Meetstaat", "Facturatie"], p.locator(".subtabs button").all_inner_texts())
    p.locator(".subtabs [data-ptab=facturatie]").click(); p.wait_for_timeout(400); p.locator(".pgroepen button", has_text="Werk").click(); p.wait_for_timeout(300); p.locator(".pgroepen button", has_text="Financieel").click(); p.wait_for_timeout(400)
    ok("een groep onthoudt het laatst gebruikte tabblad (Facturatie)", p.evaluate("() => S.ptab") == "facturatie")
    ok("compacte kop: geen 'E-mail —' of 'Forfait —'", p.locator(".pmeta").count() == 1 and "—\nE-mail" not in body() and p.locator(".panel-body.meta").count() == 0)
    ok("geen Meetstaat-knop in de kop als er al een meetstaat is", p.locator(".page-head [data-act=ms-open]").count() == 0)
    # uitleg ingeklapt (meetstaat: prijsvragen)
    p.locator(".subtabs [data-ptab=meetstaat]").click(); p.wait_for_timeout(500)
    dicht = p.locator(".uitleg-dicht").count(); knop = p.locator(".uitleg-knop").first
    ok("lange uitleg ingeklapt achter ⓘ", dicht >= 1 and knop.count() == 1, dicht)
    knop.click(); p.wait_for_timeout(200)
    ok("ⓘ toont de uitleg + 'altijd tonen'", p.locator(".uitleg-dicht").count() == dicht - 1 and p.locator(".uitleg-altijd").count() == 1)
    # gsm
    m, e2 = nieuwe_pagina(b, 390, 844); login(m, "beheer@test.local")
    ok("gsm: balk onderaan zichtbaar, bovenmenu verborgen", m.locator(".gsm-balk").is_visible() and not m.locator("nav.tabs").is_visible())
    m.locator(".gsm-balk [data-hub=vandaag]").click(); m.wait_for_timeout(300); m.locator(".hub-sub [data-nav=uren]").click(); m.wait_for_timeout(400)
    ok("gsm: Uren via Vandaag", m.evaluate("() => S.view") == "uren")
    m.locator(".gsm-balk [data-hub=financieel]").click(); m.wait_for_timeout(300)
    ok("gsm: Financieel toont Facturen en Cijfers", "Facturen" in m.locator(".hub-sub").inner_text() and "Cijfers" in m.locator(".hub-sub").inner_text())
    m.locator(".gsm-balk [data-hub=planning]").click(); m.wait_for_timeout(400)
    ok("gsm: Planning in de balk", m.evaluate("() => S.view") in ("planning", "uitvoering", "taken"))
    ok("gsm: niets scrollt opzij", m.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
    m.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='taken'; render(); }}"); m.wait_for_timeout(400); m.screenshot(path=WORK + "/shots/t71-gsm.png")
    ok("geen JS-fouten (Planbord)", not [e for e in errs + e2 if "PE " in e], errs + e2)
    p.screenshot(path=WORK + "/shots/t71.png")
    # klantenportaal: document via het beveiligde script
    k, e3 = nieuwe_pagina(b, 1280, 900); login(k, "klant@x.be", "/app/klant/"); k.wait_for_timeout(800)
    k.evaluate("() => { const a = [...document.querySelectorAll('[data-nav], [data-tab], button, a')].find(x => /Documenten|Facturatie/.test(x.textContent || '')); if (a) a.click(); }"); k.wait_for_timeout(700)
    links = k.locator("a[data-doc-open]")
    if links.count() == 0:   # documenten staan misschien in een ander tabblad
        for t in ["Documenten", "Facturatie", "Dossier"]:
            k.evaluate(f"() => {{ const a = [...document.querySelectorAll('button, a')].find(x => (x.textContent || '').trim().startsWith('{t}')); if (a) a.click(); }}"); k.wait_for_timeout(600)
            if k.locator("a[data-doc-open]").count(): break
    ok("klantenportaal: documentlinks gaan via het script", k.locator("a[data-doc-open]").count() >= 1, k.locator("body").inner_text()[:800])
    if k.locator("a[data-doc-open]").count():
        gw.DRIVE_LOG.clear()
        # headless Chromium downloadt een pdf in plaats van ze te tonen: het nieuwe venster vangen we op om te zien wat erin geladen wordt
        k.evaluate("""() => { window.__geopend = null; window.open = () => new Proxy({ document: { title: '', body: {} }, close() {} }, { set(t, key, v) { if (key === 'location') window.__geopend = String(v); t[key] = v; return true; } }); }""")
        k.locator("a[data-doc-open]").first.click(); k.wait_for_timeout(1500)
        geopend = k.evaluate("() => window.__geopend") or ""
        ok("klik → actie 'bestand' met login, de pdf opent als blob (geen Drive-link)", any(x.get("action") == "bestand" and x.get("token") for x in gw.DRIVE_LOG) and geopend.startswith("blob:"), (gw.DRIVE_LOG[-1:] if gw.DRIVE_LOG else None, geopend))
    ok("geen JS-fouten (portaal)", not [e for e in e3 if "PE " in e], e3)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
