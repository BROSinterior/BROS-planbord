"""1.89 — budgetreserve (script 077): de onvoorziene kost staat naast de contractprijs (% van het contract of een vast bedrag),
wordt nooit gefactureerd en wordt verbruikt door meerwerken die de klant goedkeurt. Meter in de meetstaat (Planbord) en in het
portaal (Meetstaat, Facturatie), impact bij elk meerwerkvoorstel, waarschuwing vanaf 80 %, vermelding in de financiële afsluiting.
Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
# basis: lot 1 + 2 akkoord = 2640 excl. btw (marge 20 %), meerwerk MW "Extra tegels badkamer" 2 × 60 = 120 (nog niet voorgelegd)
MW = pg("select id::text from meetstaat_posten where project_id=%s and status='meerwerk'", (P,))[0]
# ---------- SQL ----------
pg("update projecten set reserve_pct=null, reserve_bedrag=null where id=%s", (P,), f=None)   # zoals een bestaand project (de seed krijgt de standaard 10 %)
P2 = pg("insert into projecten (klant, naam, nummer, status) values ('Omega Olaf','Nieuwbouw','260111','offerte') returning id::text")[0]
ok("nieuw project: standaard 10 %", float(pg("select reserve_pct from projecten where id=%s", (P2,))[0]) == 10)
ok("percentage boven 50 geweigerd", "projecten_reserve_chk" in (fout(B, "update projecten set reserve_pct=60 where id=%s", (P,)) or ""))
ok("negatief bedrag geweigerd", "projecten_reserve_chk" in (fout(B, "update projecten set reserve_bedrag=-5 where id=%s", (P,)) or ""))
pg("delete from projecten where id=%s", (P2,), f=None)
ok("klant ziet de reservevelden van zijn project", als(K, "select reserve_pct is null, reserve_bedrag is null from klant_project where id=%s", (P,)) == (True, True))
def gk(titel, posten, excl):
    return pg("insert into goedkeuringen (project_id, soort, titel, status, posten, totaal_excl, btw, totaal_incl, voorgelegd_op) values (%s,'meerwerk',%s,'open',%s,%s,%s,%s,now()) returning id::text",
              (P, titel, json.dumps(posten), excl, round(excl * 0.06, 2), round(excl * 1.06, 2)))[0]
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
def pwacht(pagina, fn, t=12.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
def plan(p, tab="meetstaat"):
    p.reload(); p.wait_for_timeout(2500)
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='{tab}'; S.msKlant=false; render(); }}"); p.wait_for_timeout(500)
    return p.locator("main").inner_text().replace("\xa0", " ")
def klant(k, tab):
    k.reload(); k.wait_for_timeout(2500)
    k.evaluate(f"() => {{ S.project='{P}'; S.tab='{tab}'; render(); }}"); k.wait_for_timeout(500)
    return k.locator("main").inner_text().replace("\xa0", " ")
res = lambda: pg("select reserve_pct, reserve_bedrag from projecten where id=%s", (P,))
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local")
    mt = plan(p)
    ok("Planbord zonder reserve: uitleg + knop 'Reserve instellen (10 %)'", "Budgetreserve" in mt and p.locator('[data-res="aan"]').count() == 1, mt[:600])
    k, kerrs = nieuwe_pagina(b, 1300, 900); login(k, "klant@x.be", "/app/klant/")
    kt = klant(k, "meetstaat")
    ok("portaal zonder reserve: geen meter", "Budgetreserve" not in kt, kt[:400])
    p.locator('[data-res="aan"]').click()
    ok("instellen → 10 % bewaard", pwacht(p, lambda: res()[0] is not None and float(res()[0]) == 10 and res()[1] is None), res())
    mt = plan(p)
    ok("meter: reserve € 264,00 (10 % van € 2.640,00), nog voor te leggen € 120,00, alles nog over", "€ 264,00" in mt and "10 % van € 2.640,00" in mt and "Nog voor te leggen" in mt and "€ 120,00" in mt and "100 % van de reserve" in mt, mt[:900])
    # lot 21 telt niet mee in het contract, maar krijgt een tip
    L21 = pg("insert into meetstaat_posten (project_id, lot, code, omschrijving, hoeveelheid, eenheid, status, volgorde) values (%s,21,'21.1','Onvoorziene kosten',1,'sog','akkoord',10) returning id::text", (P,))[0]
    pg("update meetstaat_prijzen set eenheidsprijs=500 where post_id=%s", (L21,), f=None)
    mt = plan(p)
    ok("lot 21 niet in de basis van de reserve + tip om het op Vervallen te zetten", "10 % van € 2.640,00" in mt and "Lot 21" in mt and "Vervallen" in mt, mt[:1200])
    pg("update meetstaat_posten set status='vervallen' where id=%s", (L21,), f=None)
    # ---------- meerwerkvoorstel ----------
    G1 = gk("Extra tegels badkamer", [{"id": MW, "lot": 1, "code": "1.3", "omschrijving": "Extra tegels badkamer", "hoeveelheid": 2, "eenheid": "stk", "prijs": 60, "totaal": 120, "status": "meerwerk"}], 120)
    mt = plan(p)
    ok("Planbord: 'In voorstel' € 120,00", "In voorstel" in mt and "wacht op akkoord" in mt, mt[:900])
    kt = klant(k, "akkoord")
    ok("portaal Akkoord: impact op de reserve bij het meerwerkvoorstel", "Dit meerwerk (€ 120,00) valt binnen je budgetreserve. Daarna is er nog € 144,00 over." in kt and k.locator(".res-impact.res-ok").count() == 1, kt[:1200])
    kt = klant(k, "meetstaat")
    ok("portaal Meetstaat: meter met 'In voorstel', reserve en totaal budget", "Budgetreserve" in kt and "In voorstel" in kt and "€ 264,00" in kt and "Totaal budget: € 2.640,00 contract + € 264,00 reserve = € 2.904,00 excl. btw" in kt, kt[:1200])
    klant(k, "akkoord")
    f = k.locator(f'form.gk-form[data-gk="{G1}"]'); f.locator('input[name="ok"]').check(); f.locator('button[data-beslissing="akkoord"]').click()
    ok("klant keurt goed → meerwerkpost krijgt akkoord", pwacht(k, lambda: pg("select akkoord_op is not null from meetstaat_posten where id=%s", (MW,))[0], 15))
    kt = klant(k, "meetstaat")
    ok("portaal: gebruikt € 120,00, nog over € 144,00 (55 %), goedgekeurd meerwerk in de lijst", "Gebruikt" in kt and "€ 120,00" in kt and "€ 144,00" in kt and "55 % van de reserve" in kt and "1 goedgekeurd meerwerk" in kt and k.locator(".res-lijst li").count() == 1, kt[:1200])
    kt = klant(k, "facturatie")
    ok("portaal Facturatie: ook de meter", "Budgetreserve" in kt and "€ 144,00" in kt, kt[:600])
    # ---------- tweede meerwerk: deels buiten de reserve ----------
    MW2 = pg("insert into meetstaat_posten (project_id, lot, code, omschrijving, hoeveelheid, eenheid, status, volgorde) values (%s,2,'2.3','Extra kast berging',1,'stk','meerwerk',30) returning id::text", (P,))[0]
    pg("update meetstaat_prijzen set eenheidsprijs=250 where post_id=%s", (MW2,), f=None)
    G2 = gk("Extra kast berging", [{"id": MW2, "lot": 2, "code": "2.3", "omschrijving": "Extra kast berging", "hoeveelheid": 1, "eenheid": "stk", "prijs": 300, "totaal": 300, "status": "meerwerk"}], 300)
    kt = klant(k, "akkoord")
    ok("impact: deels binnen, deels bovenop het budget (gele melding)", "Dit meerwerk (€ 300,00) valt voor € 144,00 binnen je budgetreserve; € 156,00 komt bovenop je budget." in kt and k.locator(".res-impact.res-warn").count() == 1, kt[:1200])
    k.evaluate("() => { zetTaal('en'); render(); }"); k.wait_for_timeout(400); kt = k.locator("main").inner_text().replace("\xa0", " ")
    ok("Engels: impact vertaald", "This extra work (€ 300,00) is covered by your budget reserve for € 144,00; € 156,00 comes on top of your budget." in kt, kt[:1200])
    k.evaluate(f"() => {{ S.tab='meetstaat'; render(); }}"); k.wait_for_timeout(400); kt = k.locator("main").inner_text().replace("\xa0", " ")
    ok("Engels: meter vertaald", "Budget reserve" in kt and "Remaining" in kt and "10 % of your contract" in kt and "Total budget: € 2.640,00 contract + € 264,00 reserve = € 2.904,00 excl. VAT" in kt, kt[:1200])
    k.evaluate("() => { zetTaal('nl'); render(); }")
    als(K, "select status from goedkeuring_beslis(%s, true, 'Daan Klant', '')", (G2,))
    mt = plan(p)
    ok("Planbord: reserve overschreden (rood) — 'Overschreden € 156,00'", "Overschreden" in mt and "€ 156,00" in mt and "De reserve is overschreden" in mt, mt[:1200])
    # ---------- 80 %-waarschuwing ----------
    pg("update projecten set reserve_pct=null, reserve_bedrag=500 where id=%s", (P,), f=None)
    mt = plan(p)
    ok("vast bedrag € 500: 84 % gebruikt → waarschuwing", "vast bedrag" in mt and "Al 84 % van de reserve is gebruikt" in mt and "€ 80,00" in mt, mt[:1200])
    # ---------- instellen via de knoppen ----------
    p.locator('input[data-res="bedrag"]').fill("1.000"); p.locator('input[data-res="bedrag"]').press("Tab")
    ok("bedrag wijzigen (1.000 → 1000)", pwacht(p, lambda: res()[1] is not None and float(res()[1]) == 1000 and res()[0] is None), res())
    plan(p); p.select_option('select[data-res="modus"]', "pct")
    ok("terug naar % (omgerekend: 1000 / 2640 = 37,88 %)", pwacht(p, lambda: res()[0] is not None and abs(float(res()[0]) - 37.88) < 0.01 and res()[1] is None), res())
    plan(p); p.locator('input[data-res="pct"]').fill("60"); p.locator('input[data-res="pct"]').press("Tab"); p.wait_for_timeout(600)
    ok("percentage 60 geweigerd met melding", abs(float(res()[0]) - 37.88) < 0.01 and "tussen 0 en 50" in p.locator("body").inner_text(), res())
    plan(p); p.select_option('select[data-res="modus"]', "geen")
    ok("'geen reserve' (na bevestiging) maakt beide velden leeg", pwacht(p, lambda: res() == (None, None)), res())
    kt = klant(k, "meetstaat")
    ok("portaal: zonder reserve verdwijnt de meter", "Budgetreserve" not in kt)
    # ---------- financiële afsluiting ----------
    pg("update projecten set reserve_pct=20, status='voorlopig', voorlopig_opgeleverd_op=current_date where id=%s", (P,), f=None)
    pg("update meetstaat_posten set akkoord_op=null where id=%s", (MW2,), f=None)   # enkel MW (120) gebruikt; reserve 528
    mt = plan(p, "facturatie")
    ok("financiële afsluiting: niet gebruikte reserve vermeld", "€ 408,00 van de reserve niet gebruikt" in mt.replace("\n", " ") and "€ 120,00 van € 528,00 gebruikt" in mt, mt[-1500:])
    ok("geen fouten in de console (Planbord + portaal)", not [e for e in errs + kerrs if "PE " in e or "Error" in e], (errs + kerrs)[:5])
    # medewerker ziet de meter maar kan niet instellen
    m, merrs = nieuwe_pagina(b, 1400, 900); login(m, "medewerker@test.local"); mt = plan(m)
    ok("medewerker: meter zichtbaar, zonder instellingen", "Budgetreserve" in mt and m.locator('select[data-res="modus"]').count() == 0)
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
