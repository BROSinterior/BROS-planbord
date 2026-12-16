"""1.86 — deelbetalingen van klantfacturen (script 075). Enkel verzonnen testgegevens.
  databank: rechten, open bedrag en status volgens de betalingen, geen overbetaling, zelf op betaald = de rest als betaling
            (en terug), Yuki-bron via de service-rol, het open bedrag kan niet rechtstreeks overschreven worden, klant ziet
            enkel zijn eigen betalingen, aannemer niets
  Planbord: knop Betalingen… met de stand, betaling toevoegen en verwijderen, label Deels betaald, Facturen › Klanten,
            KPI en klantoverzicht, financiële planning met de echte betaaldatum
  klantenportaal: Deels betaald met de betalingen, Betalen en de QR-code over de rest, overzicht"""
import re, os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
V0, V1, V2 = "eeeeeeee-0000-0000-0000-000000000000", "eeeeeeee-0000-0000-0000-000000000001", "eeeeeeee-0000-0000-0000-000000000002"
INCL1, INCL2 = 1335.60, 127.20
def st(vid): r = pg("select status, open_bedrag, betaald_op::text from vorderingen where id=%s", (vid,)); return (r[0], None if r[1] is None else float(r[1]), r[2])
def bets(vid): return [(float(b), bron, auto) for b, bron, auto in pg("select bedrag, bron, automatisch from vordering_betalingen where vordering_id=%s order by created_at, id", (vid,), f="all")]
def pgfout(sql, args=()):
    try: pg(sql, args, f=None); return ""
    except psycopg.Error as e: return e.diag.message_primary or str(e)

# ====================== databank ======================
ok("script 075: schemaversie 75 en opnieuw uitvoerbaar", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 75 and re.search(r"1\|1\|(7[5-9]|[89][0-9])", psql_file(REPO + "/sql/075_deelbetalingen.sql").stdout))
ok("een medewerker kan geen betaling registreren, wel lezen", fout(M, "insert into vordering_betalingen (vordering_id, project_id, bedrag) values (%s,%s,100)", (V1, P)) is not None and als(M, "select count(*) from vordering_betalingen")[0] == 0)
e = fout(B, "insert into vordering_betalingen (vordering_id, project_id, datum, bedrag) values (%s,%s,'2026-11-10',1400)", (V1, P))
ok("meer dan het openstaande bedrag → geweigerd (met het open bedrag)", e and "1335,60" in e, e)
B1 = als(B, "insert into vordering_betalingen (vordering_id, project_id, datum, bedrag, opmerking) values (%s,%s,'2026-11-10',500,'eerste schijf') returning id::text", (V1, P))[0]
ok("deelbetaling € 500: status blijft verzonden, open € 835,60", st(V1) == ("verzonden", 835.60, None), st(V1))
ok("project en maker worden door de databank ingevuld", pg("select project_id::text, created_by::text, bron from vordering_betalingen where id=%s", (B1,)) == (P, B, "manueel"))
ok("de medewerker ziet de betaling (Planbord)", als(M, "select count(*) from vordering_betalingen")[0] == 1)
ok("de aannemer ziet niets", als(A, "select count(*) from vordering_betalingen")[0] == 0 and fout(A, "select count(*) from klant_vordering_betalingen") is None and als(A, "select count(*) from klant_vordering_betalingen")[0] == 0)
ok("de klant ziet zijn betaling en het open bedrag", als(K, "select count(*), sum(bedrag)::float from klant_vordering_betalingen") == (1, 500.0)
   and als(K, "select open_bedrag::float from klant_vorderingen where id=%s", (V1,))[0] == 835.60 and als(K, "select open_bedrag from klant_vorderingen where id=%s", (V2,))[0] is None)
pg("update vorderingen set open_bedrag=10 where id=%s", (V1,), f=None)
ok("het open bedrag rechtstreeks overschrijven (bv. een oude Yuki-controle) wordt genegeerd", st(V1)[1] == 835.60)
ok("geen betaling op een factuur die al betaald is (zonder betalingen)", "al op betaald" in (fout(B, "insert into vordering_betalingen (vordering_id, project_id, bedrag) values (%s,%s,10)", (V0, P)) or ""))
VO = pg("insert into vorderingen (project_id, nr, soort, omschrijving, status) values (%s,3,'vordering','Nog op te maken','opgemaakt') returning id::text", (P,))[0]
ok("geen betaling op een factuur die nog niet verzonden is", "nog niet verzonden" in (fout(B, "insert into vordering_betalingen (vordering_id, project_id, bedrag) values (%s,%s,10)", (VO, P)) or ""))
ok("een factuur met betalingen kan niet terug naar 'op te maken'", "op te maken" in (fout(B, "update vorderingen set status='opgemaakt' where id=%s", (V1,)) or ""))
als(B, "update vorderingen set status='betaald' where id=%s", (V1,), f=None)
ok("zelf op betaald zetten → de rest (€ 835,60) als automatische betaling, open 0", st(V1)[:2] == ("betaald", 0.0) and bets(V1) == [(500.0, "manueel", False), (835.60, "manueel", True)], (st(V1), bets(V1)))
als(B, "update vorderingen set status='verzonden' where id=%s", (V1,), f=None)
ok("terug op verzonden → de automatische rest verdwijnt, de deelbetaling blijft", st(V1) == ("verzonden", 835.60, None) and bets(V1) == [(500.0, "manueel", False)], (st(V1), bets(V1)))
with psycopg.connect(DSN) as c:   # zoals het Drive-script (service-rol, Yuki ziet de factuur niet meer open)
    c.execute("set local role service_role"); c.execute("update vorderingen set status='betaald', open_bedrag=0 where id=%s", (V1,)); c.commit()
ok("op betaald gezet door het Drive-script → de rest met bron Yuki", bets(V1)[-1] == (835.60, "yuki", True) and st(V1)[0] == "betaald", bets(V1))
als(B, "update vorderingen set status='verzonden' where id=%s", (V1,), f=None)
als(B, "insert into vordering_betalingen (vordering_id, project_id, datum, bedrag) values (%s,%s,'2026-11-20',835.60)", (V1, P), f=None)
ok("de laatste deelbetaling vult de factuur → betaald op de datum van die betaling", st(V1) == ("betaald", 0.0, "2026-11-20"), st(V1))
ok("volledig betaald volgens de betalingen: niet terug naar verzonden", "volledig betaald" in (fout(B, "update vorderingen set status='verzonden' where id=%s", (V1,)) or ""))
B2 = pg("select id::text from vordering_betalingen where vordering_id=%s and datum='2026-11-20'", (V1,))[0]
als(B, "delete from vordering_betalingen where id=%s", (B2,), f=None)
ok("een betaling verwijderen → weer verzonden met het juiste open bedrag", st(V1) == ("verzonden", 835.60, None), st(V1))
ok("een medewerker kan geen betaling verwijderen", (als(M, "delete from vordering_betalingen where id=%s returning id", (B1,)) is None) and len(bets(V1)) == 1)
pg("update vorderingen set bedrag_excl=1000, btw_bedrag=60 where id=%s", (V1,), f=None)
ok("ander factuurbedrag (creditnota-correctie) → open herrekend", st(V1)[1] == 560.0, st(V1))
pg("update vorderingen set bedrag_excl=1260, btw_bedrag=75.60 where id=%s", (V1,), f=None)
als(B, "delete from vordering_betalingen where id=%s", (B1,), f=None)
ok("laatste betaling weg → zoals vroeger (verzonden, geen open bedrag)", st(V1) == ("verzonden", None, None))
ok("wijzigingen komen in het logboek (live bijwerken)", pg("select count(*) from pb_wijzigingen where tabel='vordering_betalingen'")[0] >= 4)

# ====================== Planbord ======================
pg("update instellingen set value = jsonb_set(value, '{versie_schema}', '75') where key='app'", f=None)
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
def pwacht(pagina, fn, t=15.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local")
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='facturatie'; render(); }}"); p.wait_for_timeout(500)
    ok("Planbord: knop Betalingen… bij elke verzonden factuur", p.locator(f'[data-vbform="{V1}"]').count() == 1 and p.locator(f'[data-vbform="{V0}"]').count() == 1)
    p.locator(f'[data-vbform="{V1}"]').click(); p.wait_for_timeout(300)
    mb = p.locator("#modal").inner_text()
    ok("formulier: stand (factuur, betaald, open) en voorstel = wat openstaat", "1.335,60" in mb and "Nog geen betalingen" in mb and p.locator("#vb_bedrag").input_value() in ("1335,6", "1335,60", "1.335,60"), (mb[:400], p.locator("#vb_bedrag").input_value()))
    p.fill("#vb_bedrag", "2000"); p.locator('#mform button[type=submit]').click(); p.wait_for_timeout(500)
    ok("te veel → geweigerd, formulier blijft open", p.locator("#modalBg.show").count() == 1 and pg("select count(*) from vordering_betalingen")[0] == 0)
    p.fill("#vb_bedrag", "400,60"); p.fill("#vb_datum", "2026-11-12"); p.fill("#vb_opm", "eerste schijf"); p.locator('#mform button[type=submit]').click()
    pwacht(p, lambda: p.locator("#modalBg.show").count() == 0)
    ok("betaling van € 400,60 bewaard, open € 935,00", bets(V1) == [(400.60, "manueel", False)] and st(V1) == ("verzonden", 935.0, None), (bets(V1), st(V1)))
    pwacht(p, lambda: "Deels betaald" in p.locator("main").inner_text())
    mt = p.locator("main").inner_text()
    ok("label Deels betaald en nog open in de vorderingsstaat en het klantoverzicht", mt.count("Deels betaald") >= 2 and "nog open € 935,00" in mt.replace(" ", " ").replace(" ", " "), mt[:1500])
    ok("KPI gefactureerd: betaald omvat de deelbetaling (excl. btw)", p.evaluate("""() => { const t = [...document.querySelectorAll('.rend .panel')].map(x => x.innerText).find(x => /Gefactureerd/.test(x)) || ''; return t; }""").replace(" ", " ").find("betaald € 1.169,") >= 0,
       p.evaluate("""() => [...document.querySelectorAll('.rend .panel')].map(x => x.innerText).join(' | ')"""))
    # 792 (voorschot) + 1260 × 400,60/1335,60 = 792 + 377,92 = 1.169,92
    tot = p.evaluate("""() => { const rij = (l) => [...document.querySelectorAll('tr.tot')].find(r => r.innerText.startsWith(l)); const g = (r) => r ? Number(r.cells[r.cells.length - 2].innerText.replace(/[^0-9,-]/g, '').replace(',', '.')) : NaN; return [g(rij('Gefactureerd')), g(rij('waarvan betaald')), g(rij('Nog te betalen'))]; }""")
    ok("klantoverzicht klopt: 839,52 + 1.335,60 + 127,20 gefactureerd; betaald 839,52 + 400,60; open 935,00 + 127,20", abs(tot[0] - 2302.32) < 0.02 and abs(tot[1] - 1240.12) < 0.02 and abs(tot[2] - 1062.20) < 0.02, tot)
    fin = p.evaluate(f"""() => {{ const x = finProject(S.projecten['{P}'], null, finInst(), 'verwacht'); return x.inkomsten.filter(i => i.naam.indexOf('2026-014') >= 0).map(i => [i.bedrag, i.cash]); }}""")
    ok("financiële planning: de deelbetaling op haar echte datum, de rest op de vervaldag (excl. btw)", len(fin) == 2 and abs(fin[0][0] - 377.92) < 0.011 and fin[0][1] == "2026-11-12" and abs(fin[0][0] + fin[1][0] - 1260) < 0.011, fin)
    # status zelf op betaald: rest automatisch, de stand wordt meteen opgehaald
    p.select_option(f'select[data-vf="{V1}"][data-f="status"]', "betaald")
    pwacht(p, lambda: p.evaluate(f"() => vbVan('{V1}').length") == 2)
    ok("status op Betaald → de rest verschijnt als betaling (zonder herladen)", p.evaluate(f"() => vbVan('{V1}').map(b => [Number(b.bedrag), b.automatisch])") == [[400.6, False], [935, True]] and st(V1)[0] == "betaald")
    p.select_option(f'select[data-vf="{V1}"][data-f="status"]', "verzonden")
    pwacht(p, lambda: p.evaluate(f"() => vbVan('{V1}').length") == 1)
    ok("terug op Verzonden (na bevestiging) → de rest is weer weg", p.evaluate(f"() => vbVan('{V1}').length") == 1 and st(V1) == ("verzonden", 935.0, None))
    # Facturen › Klanten
    p.evaluate("() => { S.view='aankoop'; S.factTab='klanten'; render(); }"); p.wait_for_timeout(400)
    mt = p.locator("main").inner_text()
    ok("Facturen › Klanten: Deels betaald, nog open 935, knop Betaling…", "Deels betaald" in mt and "935,00" in mt and p.locator(f'[data-vbform="{V1}"]').count() == 1, mt[:1200])
    p.locator(f'[data-vbform="{V1}"]').click(); p.wait_for_timeout(300)
    ok("ook daar: de lijst met de betaling (datum, bedrag, opmerking)", "12/11/2026" in p.locator("#modal").inner_text() and "eerste schijf" in p.locator("#modal").inner_text())
    p.locator('[data-vbdel]').first.click()
    pwacht(p, lambda: pg("select count(*) from vordering_betalingen")[0] == 0)
    ok("betaling verwijderen (✕) → open weer leeg, formulier toont 'Nog geen betalingen'", st(V1) == ("verzonden", None, None) and pwacht(p, lambda: "Nog geen betalingen" in p.locator("#modal").inner_text()))
    p.keyboard.press("Escape"); p.evaluate("() => closeModal(true)")
    # V0 staat op betaald zonder betalingen: uitleg i.p.v. een formulier
    p.evaluate(f"() => vbForm('{V0}')"); p.wait_for_timeout(200)
    ok("betaald zonder betalingen: uitleg (eerst terug op Verzonden), geen invoer", "terug op" in p.locator("#modal").inner_text() and p.locator("#vb_bedrag").count() == 0)
    p.evaluate("() => closeModal(true)")
    ok("Planbord: geen fouten in de console", not [e for e in errs if "PE " in e], errs[:5])

    # ====================== klantenportaal ======================
    als(B, "insert into vordering_betalingen (vordering_id, project_id, datum, bedrag) values (%s,%s,'2026-11-15',335.60)", (V1, P), f=None)
    k, kerrs = nieuwe_pagina(b, 1300, 950); login(k, "klant@x.be", "/app/klant/")
    k.evaluate("() => { S.tab='facturatie'; render(); }"); k.wait_for_timeout(500)
    kt = k.locator("main").inner_text().replace(" ", " ").replace(" ", " ")
    ok("portaal: Deels betaald, de betaling met datum en nog open € 1.000,00", "Deels betaald" in kt and "betaald € 335,60 op 15/11/2026" in kt and "nog open € 1.000,00" in kt, kt[:1500])
    k.locator(f'[data-act="betaal"][data-id="{V1}"]').first.click(); k.wait_for_timeout(600)
    bt = k.locator(f"#betaal_{V1}").inner_text().replace(" ", " ").replace(" ", " ")
    ok("Betalen: factuurbedrag, al betaald en nog te betalen (€ 1.000,00)", "Factuurbedrag" in bt and "1.335,60" in bt and "Al betaald" in bt and "335,60" in bt and "Nog te betalen" in bt and "1.000,00" in bt, bt)
    ok("QR-code over de rest (EPC: EUR1000.00)", "EUR1000.00" in k.evaluate(f"() => epcPayload(D().vorderingen.find(v => v.id === '{V1}'), vordOpen(D().vorderingen.find(v => v.id === '{V1}')))"))
    ok("KPI open te betalen = 1.000 + 127 (meerwerk)", "1.127" in k.locator(".kpis").first.inner_text().replace(" ", " "), k.locator(".kpis").first.inner_text())
    k.evaluate("() => { zetTaal('en'); render(); }"); k.wait_for_timeout(500)
    kt = k.locator("main").inner_text().replace(" ", " ")
    ok("portaal in het Engels: Partly paid, paid … on …, still open", "Partly paid" in kt and "paid € 335,60 on 15/11/2026" in kt and "still open € 1.000,00" in kt, kt[:1200])
    ok("portaal: geen fouten in de console", not [e for e in kerrs if "PE " in e], kerrs[:5])
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
