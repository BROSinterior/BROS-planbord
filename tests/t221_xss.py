"""2.2 — XSS-GIF: elk tekstveld van elke tabel krijgt een stukje 'gif' (HTML dat zich verraadt als het niet ontsmet wordt),
elk link-veld een javascript:-link. Daarna worden alle schermen van het Planbord (beheer en medewerker), elk tabblad van
een project, de formulieren en elk portaal (klant, aannemer, arbeider, werfapp) geopend. Na elk scherm kijkt de test of
het gif ergens als echte HTML in de pagina staat, of er een javascript:-link is, en of de Content-Security-Policy een
script moest tegenhouden. Elke vondst = FOUT met het scherm. Enkel de testdatabank, enkel verzonnen gegevens."""
import os, sys, json, re, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import slachtoffer
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:2500]
S_ = slachtoffer.bouw(); W1 = S_["W1"]; kol = S_["kol"]
GIF = '"\'><i data-xss="1">x</i><img src=x data-xss="2"><svg data-xss="3"></svg>'
NIET = re.compile(r"(^id$|_id$|^ids$|status|soort|^rol$|^role$|type$|^key$|onderwerp|urgentie|eenheid|prijstype|taal|kleur|color|pad$|path|bestand|sha|mime|email|_url$|^url$|token|secret|hash|^model$|vennootschap|^initials$|tijd|uur$|datum|kwaliteit|methode|^betaald$|^actie$|^op$|^tabel$|^sleutel$|^code$|^nummer$|^lead$|^bron$|^wijze$|besluit|^stap$|^fase|richting|^weergave|^modus$|^ruimte_id|^formaat$|^stijl$|^schaal$|^drive_map$)")
URLKOL = re.compile(r"(_url$|^url$|^link$|website)")
vergiftigd, url = 0, 0
for t, cols in kol.items():
    if t in ("pb_wijzigingen", "instellingen", "gebruik", "beveiliging_log", "fin_instellingen"): continue
    for c, typ, nul, dflt, udt in cols:
        if typ not in ("text", "character varying"): continue
        try:
            if URLKOL.search(c) and not c.endswith("drive_url"):
                pg(f'update public."{t}" set "{c}" = %s where "{c}" is not null and "{c}" <> %s', ("javascript:window.__xss=1", ""), f=None); url += 1
            elif not NIET.search(c):
                pg(f'update public."{t}" set "{c}" = left(coalesce("{c}", %s), 40) || %s', ("", GIF), f=None); vergiftigd += 1
        except Exception: pass
ok(f"gif verspreid over {vergiftigd} tekstkolommen en {url} link-kolommen", vergiftigd > 150, vergiftigd)

start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
VONDST = []
def kijk(p, waar):
    try:
        r = p.evaluate("""() => ({ html: document.querySelectorAll('[data-xss]').length, js: [...document.querySelectorAll('a[href],iframe[src],img[src],form[action]')].filter(e => /^\\s*javascript:/i.test(e.getAttribute('href') || e.getAttribute('src') || e.getAttribute('action') || '')).length,
                               csp: (window.__csp || []).filter(x => /script/.test(x)).length, voorbeeld: (document.querySelector('[data-xss]') || {}).outerHTML || '' })""")
    except Exception as e: VONDST.append(f"{waar}: kon niet kijken ({str(e)[:80]})"); return
    if r["html"] or r["js"] or r["csp"]: VONDST.append(f"{waar}: {r['html']} HTML-gif, {r['js']} javascript:-link, {r['csp']} script tegengehouden — {r['voorbeeld'][:120]}")
def wacht(p, ms=350): p.wait_for_timeout(ms)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # --- Planbord als beheer ---
    p, errs = nieuwe_pagina(b, 1440, 950); login(p, "beheer@test.local"); wacht(p, 1500); kijk(p, "Planbord: start")
    views = p.evaluate("() => Object.keys({overzicht:1, mijnwerk:1, projecten:1, taken:1, planning:1, uren:1, contacten:1, notities:1, voorstellen:1, aankoop:1, team:1, rapporten:1, instellingen:1, naservice:1, arbeiders:1, uitvoering:1, functiekaart:1})")
    for v in views:
        p.evaluate(f"() => {{ S.view='{v}'; S.project=null; render(); }}"); wacht(p); kijk(p, "Planbord " + v)
    for ft in ["klanten", "aannemers", "yuki"]:
        p.evaluate(f"() => {{ S.view='aankoop'; S.factTab='{ft}'; render(); }}"); wacht(p); kijk(p, "Facturen › " + ft)
    p.evaluate("() => { S.view='rapporten'; S.rapTab='fin'; render(); }"); wacht(p); kijk(p, "Cijfers › financiële planning")
    for m in ["werf", "persoon", "projecten"]:
        p.evaluate(f"() => {{ S.view='uitvoering'; UV.modus='{m}'; render(); }}"); wacht(p); kijk(p, "Uitvoering " + m)
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='cockpit'; render(); }}"); wacht(p, 800)
    tabs = p.evaluate("() => { const ks = new Set(); document.querySelectorAll('[data-ptab]').forEach(b => ks.add(b.dataset.ptab)); return [...ks]; }")
    for g in p.evaluate("() => [...document.querySelectorAll('.pgroepen [data-ptab]')].map(b => b.dataset.ptab)"):
        p.evaluate(f"() => {{ S.ptab='{g}'; render(); }}"); wacht(p, 250)
        tabs += p.evaluate("() => [...document.querySelectorAll('.subtabs [data-ptab]')].map(b => b.dataset.ptab)")
    for t in sorted(set(tabs)):
        p.evaluate(f"() => {{ S.ptab='{t}'; render(); }}"); wacht(p, 600); kijk(p, "Project › " + t)
    # formulieren
    tid = pg("select id::text from taken where project_id=%s limit 1", (P,))
    if tid: p.evaluate(f"() => taskForm(S.taken['{tid[0]}'])"); wacht(p, 500); kijk(p, "Formulier taak"); p.evaluate("() => closeModal()")
    p.evaluate(f"() => projectForm(S.projecten['{P}'])"); wacht(p, 500); kijk(p, "Formulier project"); p.evaluate("() => closeModal()")
    p.evaluate("() => { S.view='projecten'; S.project=null; render(); }"); p.evaluate("() => { S.acctOpen = true; render(); }"); wacht(p); kijk(p, "Accountmenu")
    p.evaluate("() => { S.view='projecten'; S.project=null; render(); }"); wacht(p)
    ok("controle: het gif staat zichtbaar als gewone tekst op het scherm (getoond, maar ontsmet)", p.evaluate("() => document.body.innerText.includes('data-xss')"))
    nv = len(VONDST); p.evaluate(f"() => {{ const d = document.createElement('div'); d.id = 'kanarie'; d.innerHTML = S.projecten['{P}'].klant; document.body.appendChild(d); }}"); kijk(p, "KANARIE")
    ok("controle: een bewust onveilig getoonde naam (innerHTML zonder esc) wordt betrapt", len(VONDST) == nv + 1 and VONDST[-1].startswith("KANARIE"), VONDST[nv:])
    VONDST[nv:] = []; p.evaluate("() => document.getElementById('kanarie').remove()")
    ok("Planbord (beheer): geen gif in " + str(len(views) + len(set(tabs)) + 9) + " schermen, tabbladen en formulieren", not [v for v in VONDST if v.startswith(("Planbord", "Project", "Facturen", "Cijfers", "Uitvoering", "Formulier", "Accountmenu"))], VONDST)
    n0 = len(VONDST)
    # --- medewerker ---
    m, merrs = nieuwe_pagina(b, 1440, 950); login(m, "medewerker@test.local"); wacht(m, 1200)
    for v in ["overzicht", "projecten", "taken", "planning", "notities", "voorstellen", "uitvoering", "functiekaart"]:
        m.evaluate(f"() => {{ S.view='{v}'; S.project=null; render(); }}"); wacht(m); kijk(m, "Medewerker " + v)
    m.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='meetstaat'; render(); }}"); wacht(m, 600); kijk(m, "Medewerker › meetstaat")
    ok("Planbord (medewerker): geen gif", len(VONDST) == n0, VONDST[n0:])
    # --- portalen ---
    for naam, mail, pad in [("klantenportaal", "klant@x.be", "/app/klant/"), ("aannemersportaal", "aan@x.be", "/app/aannemer/"), ("werkportaal arbeider", "arb1@test.local", "/app/arbeider/"), ("werfapp", "beheer@test.local", "/app/werf/")]:
        n1 = len(VONDST); q, qe = nieuwe_pagina(b, 1300, 900); login(q, mail, pad); wacht(q, 1800); kijk(q, naam + ": start")
        for k in q.evaluate("() => [...new Set([...document.querySelectorAll('[data-tab]')].map(b => b.dataset.tab))]"):
            try: q.locator(f'[data-tab="{k}"]').first.click(timeout=3000); wacht(q, 600); kijk(q, f"{naam} › {k}")
            except Exception: pass
        if naam == "werfapp":
            try: q.locator("[data-pid], .proj, button").first.click(timeout=2000); wacht(q, 800); kijk(q, "werfapp › project")
            except Exception: pass
        ok(f"{naam}: geen gif", len(VONDST) == n1, VONDST[n1:])
    ok("geen JS-fouten door het gif (Planbord)", not [e for e in errs if "PE " in e], errs[:5])
open(WORK + "/xss.json", "w").write(json.dumps(VONDST, indent=1))
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
