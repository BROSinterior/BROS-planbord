"""2.1 — urenstaat per taak van een arbeider (script 089, regie.js): taak aan meetstaatposten koppelen, urenstaat met
werkuren, rijtijd (naar rato) en kastickets × 70 €, vergelijken met de meetstaat, vorderen als meerwerk in regie of
afhandelen zonder vorderen. Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:700]
W = "77777777-7777-7777-7777-777777777777"
T1 = "abababab-2100-0000-0000-000000000001"; T2 = "abababab-2100-0000-0000-000000000002"; MP = "dddddddd-2100-0000-0000-000000000001"
pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,'arbeider@test.local',%s)", (W, json.dumps({"name": "Sigma Sam"})), f=None)
pg("insert into profiles (id, email, name, role, active) values (%s,'arbeider@test.local','Sigma Sam','arbeider',true) on conflict (id) do update set role='arbeider', active=true", (W,), f=None)
LOT = pg("select min(nr) from loten")[0]
d1 = pg("select (current_date - 6)::text")[0]; d2 = pg("select (current_date - 5)::text")[0]
pg("insert into meetstaat_posten (id, project_id, lot, code, omschrijving, eenheid, hoeveelheid, status, btw) values (%s,%s,%s,'90.1','Plinten plaatsen','m',10,'akkoord',0.06)", (MP, P, LOT), f=None)
pg("insert into meetstaat_prijzen (post_id, eenheidsprijs, marge) values (%s,50,0.2) on conflict (post_id) do update set eenheidsprijs=50, marge=0.2", (MP,), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Plinten plaatsen',%s,%s,%s,10,'done')", (T1, P, W, d1, d2), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Afvoer',%s,%s,%s,2,'done')", (T2, P, W, d2, d2), f=None)
for taak, dag, uren, soort in [(T1, d1, 8, "werk"), (None, d1, 1, "rijtijd"), (T1, d2, 4, "werk"), (T2, d2, 2, "werk"), (None, d2, 1.5, "rijtijd")]:
    pg("insert into werk_uren (user_id, project_id, taak_id, datum, uren, soort, status) values (%s,%s,%s,%s,%s,%s,'goedgekeurd')", (W, P, taak, dag, uren, soort), f=None)
pg("insert into kastickets (user_id, project_id, datum, winkel, omschrijving, bedrag, betaald, status) values (%s,%s,%s,'Bouwmarkt','Lijm en schroeven',121,'prive','goedgekeurd')", (W, P, d1), f=None)

# --- 1. databank ---
r = psql_file(REPO + "/sql/089_regie.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 089 mag opnieuw uitgevoerd worden (2|70|≥89)", r.returncode == 0 and _l.startswith("2|70|") and int(_l.split("|")[-1]) >= 89, (r.stdout[-300:], r.stderr[-300:]))
ok("medewerker koppelt een taak aan een post", fout(M, "insert into taak_posten (taak_id, ms_post_id) values (%s,%s)", (T1, MP)) is None and pg("select created_by::text from taak_posten where taak_id=%s", (T1,))[0] == M)
ok("dezelfde koppeling maar één keer", fout(M, "insert into taak_posten (taak_id, ms_post_id) values (%s,%s)", (T1, MP)) is not None)
ok("arbeider ziet geen koppelingen", als(W, "select count(*) from taak_posten")[0] == 0)
ok("enkel beheer leest en schrijft urenstaten", fout(M, "insert into urenstaten (taak_id, project_id, status, uurprijs) values (%s,%s,'afgehandeld',70)", (T1, P)) is not None
   and fout(B, "insert into urenstaten (taak_id, project_id, status, uurprijs) values (%s,%s,'afgehandeld',70)", (T2, P)) is None and als(M, "select count(*) from urenstaten")[0] == 0)
pg("delete from urenstaten", f=None)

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
    x = p.evaluate(f"() => {{ const x = rgData(S.taken['{T1}']); return {{ uren: x.uren, rijtijd: x.rijtijd, tickets: x.tickets.length, open: x.open, ms: x.msBedrag }}; }}")
    ok("urenstaat: 12 u werk, rijtijd naar rato (1 + 1,5 × 4/6 = 2 u), 1 ticket, meetstaat 600 €", x == {"uren": 12, "rijtijd": 2, "tickets": 1, "open": False, "ms": 600}, x)
    pwacht(p, lambda: "Urenstaat klaar: Plinten plaatsen" in p.locator("#wachtopjou").inner_text())
    ok("Te behandelen: urenstaten klaar (beide taken)", "Urenstaat klaar: Plinten plaatsen" in p.locator("#wachtopjou").inner_text() and "Urenstaat klaar: Afvoer" in p.locator("#wachtopjou").inner_text())
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='facturatie'; render(); }}"); p.wait_for_timeout(500)
    pan = p.locator("[data-rg-paneel]").inner_text()
    ok("Facturatie: paneel met de urenstaten", "Plinten plaatsen" in pan and "te bekijken" in pan and "600" in pan, pan)
    p.locator(f'[data-rg-paneel] tr[data-id="{T1}"]').click(); p.wait_for_timeout(400)
    tot = p.locator("#rg_tot").inner_text()
    ok("urenstaat: (12 + 2) × 70 + 100 = 1.080 €, 480 € meer dan de meetstaat", "1.080,00" in tot and "480,00" in tot and "meer" in tot, tot)
    p.locator('#mform input[name="rg_ticket"]').uncheck(); p.wait_for_timeout(200)
    ok("ticket uitvinken telt mee", "980,00" in p.locator("#rg_tot").inner_text(), p.locator("#rg_tot").inner_text())
    p.locator('#mform input[name="rg_ticket"]').check(); p.wait_for_timeout(100)
    p.locator('[data-rg-act="vorder"]').click()
    ok("vorderen: drie meerwerkposten in regie (uren, rijtijd, materiaal)", pwacht(p, lambda: pg("select count(*) from meetstaat_posten where project_id=%s and status='meerwerk' and groep='Regie'", (P,))[0] == 3), pg("select omschrijving, hoeveelheid, status from meetstaat_posten where groep='Regie'", f="all"))
    ok("regieposten: 12 u en 2 u aan 70 €, materiaal 100 € (zonder marge)", pwacht(p, lambda: sorted(float(v) for v in pg("select pr.eenheidsprijs * mp.hoeveelheid from meetstaat_posten mp join meetstaat_prijzen pr on pr.post_id = mp.id where mp.groep='Regie'", f="all") and [x[0] for x in pg("select pr.eenheidsprijs * mp.hoeveelheid from meetstaat_posten mp join meetstaat_prijzen pr on pr.post_id = mp.id where mp.groep='Regie'", f="all")]) == [100.0, 140.0, 840.0])
       and pg("select count(*) from meetstaat_posten mp join meetstaat_prijzen pr on pr.post_id = mp.id where mp.groep='Regie' and pr.marge = 0")[0] == 3)
    ok("urenstaat bewaard als gevorderd (bevroren cijfers)", pg("select status, bedrag::float, meetstaat_bedrag::float, array_length(ms_post_ids, 1) from urenstaten where taak_id=%s", (T1,)) == ("gevorderd", 1080.0, 600.0, 3), pg("select status, bedrag, meetstaat_bedrag from urenstaten", f="all"))
    ok("het voorstel voor de klant opent met enkel de regieposten aangevinkt", pwacht(p, lambda: "Meerwerk in regie" in p.locator("#gk_titel").input_value() if p.locator("#gk_titel").count() else False)
       and p.locator('#gk_list input[name="post"]:checked').count() == 3)
    ok("regie: geen aannemer te kiezen", p.locator("#gk_aan_blok").count() == 0 and "eigen arbeiders" in p.locator("#mform").inner_text())
    p.locator("#mform button[type=submit]").click()
    ok("voorgelegd aan de klant: meerwerkvoorstel met de 3 regieposten (1.080 € excl.)", pwacht(p, lambda: pg("select soort, jsonb_array_length(posten), totaal_excl::float from goedkeuringen where project_id=%s and titel like 'Meerwerk in regie%%'", (P,)) == ("meerwerk", 3, 1080.0)), pg("select soort, titel, totaal_excl from goedkeuringen where project_id=%s", (P,), f="all"))
    p.evaluate("() => closeModal && closeModal()"); p.wait_for_timeout(300)
    # afhandelen zonder vorderen + opnieuw openen
    p.evaluate(f"() => rgForm('{T2}')"); p.wait_for_timeout(300)
    p.fill("#rg_not", "binnen de meetstaat"); p.locator('[data-rg-act="af"]').click()
    ok("afgehandeld zonder vorderen", pwacht(p, lambda: pg("select status, notitie from urenstaten where taak_id=%s", (T2,)) == ("afgehandeld", "binnen de meetstaat")))
    p.evaluate("() => { S.view='overzicht'; S.project=null; render(); }"); p.wait_for_timeout(400)
    ok("Te behandelen: beslist → weg", "Urenstaat klaar" not in p.locator("#wachtopjou").inner_text())
    p.evaluate(f"() => rgForm('{T2}')"); p.wait_for_timeout(300); p.locator('[data-rg-act="heropen"]').click()
    ok("opnieuw openen haalt de beslissing weg", pwacht(p, lambda: pg("select count(*) from urenstaten where taak_id=%s", (T2,))[0] == 0))
    p.evaluate("() => closeModal && closeModal()"); p.wait_for_timeout(200)
    # taakformulier: posten koppelen
    p.evaluate(f"() => taskForm(S.taken['{T1}'])"); p.wait_for_timeout(400)
    ok("taakformulier: posten in de meetstaat, gekoppelde post aangevinkt", p.locator(f'#mform input[name="rg_post"][value="{MP}"]').is_checked())
    p.fill("#mform .rg-zoek", "zzz"); p.wait_for_timeout(100)
    ok("zoeken in de posten (aangevinkte blijven zichtbaar)", p.locator(f'#mform input[name="rg_post"][value="{MP}"]').is_visible())
    p.locator(f'#mform input[name="rg_post"][value="{MP}"]').uncheck(); p.locator("#mform button[type=submit]").click()
    ok("ontkoppelen bewaard", pwacht(p, lambda: pg("select count(*) from taak_posten where taak_id=%s", (T1,))[0] == 0))
    ok("geen JS-fouten (beheer)", not [e for e in errs if "PE " in e], errs)
    # medewerker: geen urenstaten
    m, merrs = nieuwe_pagina(b, 1440, 950); login(m, "medewerker@test.local")
    ok("medewerker: geen urenstaten in Te behandelen of Facturatie", m.evaluate("() => rgTeBekijken().length") == 0 and m.evaluate(f"() => rgPaneel(S.projecten['{P}'])") == "")
    ok("geen JS-fouten (medewerker)", not [e for e in merrs if "PE " in e], merrs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
