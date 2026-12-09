"""1.90 — commissies op de meetstaat (script 078): een % van de klantprijs of een vast bedrag op alle posten of een selectie,
onzichtbaar in de klantprijs (klant-EP = onze EP / (1 − commissie)), apart van de marge, met opvolging van de partner.
Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
pg("update projecten set reserve_pct=null, reserve_bedrag=null where id=%s", (P,), f=None)
post = lambda code: pg("select id::text from meetstaat_posten where project_id=%s and code=%s", (P, code))[0]
A, A2, C_, C2, MW = post("1.1"), post("1.2"), post("2.1"), post("2.2"), post("1.3")
ep = lambda pid, wie=B: als(wie, "select verkoop_ep, basis_ep, commissie from meetstaat_posten_v where id=%s", (pid,))
f2 = lambda x: None if x is None else round(float(x), 2)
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
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='{tab}'; S.msKlant=false; S.msMarges=false; render(); }}"); p.wait_for_timeout(500)
    return p.locator("main").inner_text().replace("\xa0", " ")
cm = lambda: pg("select id::text, soort, waarde::float, loten, posten_in::text[], posten_uit::text[], partner from commissies where project_id=%s", (P,), f="all")
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local")
    mt = plan(p)
    marge0 = p.evaluate(f"() => msTotals('{P}').marge")
    ok("meetstaat zonder commissie: uitleg + knop '+ Commissie'", "Komt dit project via een externe partij?" in mt and p.locator('[data-cm="nieuw"]').count() == 1, mt[:500])
    # ---------- nieuw: 5 % op alle posten ----------
    p.locator('[data-cm="nieuw"]').click(); p.wait_for_timeout(300)
    ok("formulier: alle posten aangevinkt", p.locator("#cm_alle").is_checked() and p.locator("input[name=cm_p]:checked").count() == 5)
    p.fill("#cm_partner", "Tau Tim Vastgoed"); p.fill("#cm_waarde", "5"); p.locator("#mform button[type=submit]").click()
    ok("bewaard: 5 % op alle posten (loten leeg = alle)", pwacht(p, lambda: len(cm()) == 1 and cm()[0][1:4] == ("pct", 5.0, None)), cm())
    ok("klant-EP = onze EP / 0,95 (60 → 63,16) · commissie enkel voor beheer", f2(ep(A)[0]) == 63.16 and f2(ep(A)[1]) == 60.0 and abs(float(ep(A)[2]) - 0.05) < 1e-9 and f2(ep(A, M)[0]) == 63.16 and ep(A, M)[2] is None, (ep(A), ep(A, M)))
    ok("klantenportaal: dezelfde klantprijs", als(K, "select prijs::float, totaal::float from klant_meetstaat where id=%s", (A,)) == (63.16, 631.6))
    mt = plan(p)
    t = p.evaluate(f"() => msTotals('{P}')")
    # commissie = klanttotalen − onze totalen: (631,60 + 252,60 + 1263,16 + 631,60 + 126,32) − 3.000 = 145,28
    ok("KPI: commissie € 145,28 apart, marge ongewijzigd", abs(t["commissie"] - 145.28) < 0.005 and abs(t["marge"] - marge0) < 0.005 and "Commissie" in mt and "€ 145" in mt and "niet in de marge" in mt, (t, marge0))
    ok("C-label bij de klantprijs van de posten", p.locator(".cm-tag").count() == 5)
    ok("paneel: partner, % en aantal posten", "Tau Tim Vastgoed" in mt and "5 % van de klantprijs · alle posten · 5 posten" in mt, mt[:1500])
    ok("prijsvraag-richtprijs en aannemersprijs vanaf onze prijs (zonder commissie)", p.evaluate(f"() => [pvRicht(S.meetstaat_posten['{A}'], 0.1), amRegel(S.meetstaat_posten['{A}'], 0.1, null, []).prijs]") == [54, 54])
    # ---------- medewerker ----------
    ok("medewerker: geen commissies te lezen of te maken", als(M, "select count(*) from commissies")[0] == 0 and als(M, "select count(*) from commissie_posten")[0] == 0 and fout(M, "insert into commissies (project_id, partner, waarde) values (%s,'x',1)", (P,)))
    ok("niemand schrijft rechtstreeks in commissie_posten", fout(B, "insert into commissie_posten (commissie_id, post_id, aandeel) values (%s,%s,0.1)", (cm()[0][0], A)))
    # ---------- meerwerk, keuzes, uitsluiten ----------
    M3 = pg("insert into meetstaat_posten (project_id, lot, code, omschrijving, hoeveelheid, eenheid, status, volgorde) values (%s,1,'1.4','Extra plint',10,'lm','meerwerk',40) returning id::text", (P,))[0]
    pg("update meetstaat_prijzen set eenheidsprijs=10 where post_id=%s", (M3,), f=None)
    ok("nieuw meerwerk krijgt de commissie automatisch (10 × 12 → 12,63)", f2(ep(M3)[0]) == 12.63, ep(M3))
    KZ = pg("insert into meetstaat_posten (project_id, lot, code, omschrijving, hoeveelheid, eenheid, status, volgorde) values (%s,1,'1.5','Keuze kraan',1,'stk','meerwerk',50) returning id::text", (P,))[0]
    pg("update meetstaat_prijzen set eenheidsprijs=100, marge=0 where post_id=%s", (KZ,), f=None)
    pg("insert into keuzes (project_id, onderwerp, status, meerwerk_post) values (%s,'Kraan','gekozen',%s)", (P, KZ), f=None)
    ok("post uit een keuze van de klant: geen commissie (de klant koos die prijs)", f2(ep(KZ)[0]) == 100.0 and ep(KZ)[2] is None, ep(KZ))
    pg("update commissies set posten_uit=%s::uuid[] where id=%s", ([C2], cm()[0][0]), f=None)
    ok("post uitgesloten → weer onze prijs (120)", f2(ep(C2)[0]) == 120.0, ep(C2))
    pg("update commissies set posten_uit='{}' where id=%s", (cm()[0][0],), f=None)
    # ---------- vastliggen ----------
    G = pg("insert into goedkeuringen (project_id, soort, titel, status, posten, totaal_excl, btw, totaal_incl, voorgelegd_op) values (%s,'meerwerk','Plint','open',%s,126.3,7.58,133.88,now()) returning id::text", (P, json.dumps([{"id": M3}])))[0]
    pg("update commissies set waarde=10 where id=%s", (cm()[0][0],), f=None)
    ok("open voorstel: die post houdt zijn prijs; de andere volgen (60 → 66,67)", f2(ep(M3)[0]) == 12.63 and f2(ep(A)[0]) == 66.67, (ep(M3), ep(A)))
    als(K, "select status from goedkeuring_beslis(%s, true, 'Daan Klant', '')", (G,))
    pg("update commissies set waarde=5 where id=%s", (cm()[0][0],), f=None)
    ok("na klantakkoord ligt de prijs vast (12,63 blijft), de rest volgt terug (63,16)", f2(ep(M3)[0]) == 12.63 and f2(ep(A)[0]) == 63.16, (ep(M3), ep(A)))
    ok("commissie met goedgekeurde posten kan niet weg", "liggen vast" in (fout(B, "delete from commissies where id=%s", (cm()[0][0],)) or ""))
    # ---------- facturen ----------
    V9 = pg("insert into vorderingen (project_id, nr, soort, omschrijving, datum, status) values (%s,9,'vordering','Kasten','2026-12-01','opgemaakt') returning id::text", (P,))[0]
    pg("insert into vordering_regels (vordering_id, lot, pct) values (%s,2,1)", (V9,), f=None)
    pg("update vorderingen set status='verzonden', factuurnummer='2026-090' where id=%s", (V9,), f=None)
    ok("factuurbedrag in de databank met de klantprijs incl. commissie (1.263,16 + 631,60)", float(pg("select bedrag_excl from vorderingen where id=%s", (V9,))[0]) == 1894.76, pg("select bedrag_excl from vorderingen where id=%s", (V9,)))
    # ---------- bewerken in het Planbord: vast bedrag op lot 2 ----------
    plan(p); p.locator('[data-cm="bewerk"]').click(); p.wait_for_timeout(300)
    p.locator('[data-cm-lot="1"]').uncheck(); p.select_option("#cm_soort", "bedrag"); p.fill("#cm_waarde", "200"); p.locator("#mform button[type=submit]").click()
    ok("bewaard: vast € 200 op lot 2 (meerwerk 1.3/1.4 met akkoord blijft)", pwacht(p, lambda: cm()[0][1:4] == ("bedrag", 200.0, [2])), cm())
    tot = p.evaluate(f"() => {{ const c = Object.values(S.commissies)[0]; return cmStand(c).totaal; }}")
    ok("€ 200 verdeeld over lot 2 (op een paar cent na) + vastgelegde commissie van het goedgekeurde meerwerk", abs(tot - 200) < 0.06 and f2(ep(A)[0]) == 60.0 and f2(ep(M3)[0]) == 12.63, (tot, ep(A), ep(M3)))
    # ---------- opvolging (Facturatie) ----------
    pg("insert into vordering_betalingen (vordering_id, project_id, datum, bedrag) values (%s,%s,'2026-12-05',%s)", (V9, P, 1004.22), f=None)   # helft van 2.008,45 incl. 6 % btw
    ft = plan(p, "facturatie")
    s = p.evaluate("() => cmStand(Object.values(S.commissies)[0])")
    ok("Facturatie: commissie gefactureerd en verschuldigd naar wat de klant betaalde", "Commissie" in ft and "Verschuldigd" in ft and s["gefact"] > 100 and s["verschuldigd"] > 0 and s["teBetalen"] == s["verschuldigd"], s)
    p.locator('[data-cm="betaal"]').first.click(); p.wait_for_timeout(300)
    p.fill("#cmb_bedrag", "50"); p.fill("#cmb_oms", "factuur partner 1"); p.locator("#mform button[type=submit]").click()
    ok("uitbetaling bewaard en afgetrokken", pwacht(p, lambda: pg("select count(*) from commissie_betalingen")[0] == 1) and pwacht(p, lambda: abs(p.evaluate("() => cmStand(Object.values(S.commissies)[0]).uitbetaald") - 50) < 0.001))
    ok("fin. planning: commissie telt als uitgave", p.evaluate(f"() => {{ const t = msTotals('{P}'); return t.commissie > 0; }}"))
    ok("geen fouten in de console (beheer)", not [e for e in errs if "PE " in e or "Error" in e], errs[:5])
    # ---------- medewerker en klant ----------
    epC = "€ " + f"{f2(ep(C_)[0]):,.2f}".replace(",", " ").replace(".", ",").replace(" ", ".")
    m, merrs = nieuwe_pagina(b, 1400, 900); login(m, "medewerker@test.local"); mt = plan(m)
    ok("medewerker: geen paneel, geen C-label, wel de klantprijs", m.locator(".cm-panel").count() == 0 and m.locator(".cm-tag").count() == 0 and "Commissie" not in mt and epC in mt, (epC, mt[:800]))
    k, kerrs = nieuwe_pagina(b, 1300, 900); login(k, "klant@x.be", "/app/klant/")
    k.evaluate(f"() => {{ S.project='{P}'; S.tab='meetstaat'; render(); }}"); k.wait_for_timeout(500); kt = k.locator("main").inner_text().replace("\xa0", " ")
    ok("klantenportaal: klantprijs met commissie, geen woord over commissie", epC in kt and "ommissie" not in kt, (epC, kt[:800]))
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
