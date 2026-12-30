"""1.96 — Facturatie per vennootschap (script 084): per lot BROS of BIGr, vorderingen met enkel de loten van hun
vennootschap, Yuki-factuurnummers uniek per vennootschap, koppelen binnen dezelfde vennootschap, en de betaalgegevens
van BIGr in het klantenportaal. Enkel verzonnen testgegevens."""
import os, sys, re, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
VB = "eeeeeeee-9600-0000-0000-000000000001"; VR = "eeeeeeee-9600-0000-0000-000000000002"
# lot 3 (uitvoering) en lot 4 in het testproject, nog niet gefactureerd
for lot, code, oms, h_, prijs in [(3, "3.1", "Uitvoering ruwbouw", 10, 100), (3, "3.2", "Uitvoering afwerking", 5, 200), (4, "4.1", "Schilderwerk", 1, 500)]:
    i = pg("insert into meetstaat_posten (project_id, lot, code, omschrijving, hoeveelheid, eenheid, status, volgorde) values (%s,%s,%s,%s,%s,'st','akkoord',90) returning id::text", (P, lot, code, oms, h_))[0]
    pg("update meetstaat_prijzen set eenheidsprijs=%s where post_id=%s", (prijs, i), f=None)
pg("update vennootschappen set begunstigde='BIGr BV', iban='BE71096123456769', bic='GKCCBEBB' where code='bigr'", f=None)

# --- 1. databank ---
ok("schemaversie 84", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 84)
r = psql_file(REPO + "/sql/084_vennootschap_facturatie.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 084 mag opnieuw uitgevoerd worden (1|3|1|≥84)", r.returncode == 0 and _l.startswith("1|3|1|") and int(_l.split("|")[-1]) >= 84, (r.stdout[-300:], r.stderr[-300:]))
ok("zonder keuze factureert BROS elk lot", pg("select lot_vennootschap(%s, 3)", (P,))[0] == "bros" and pg("select vennootschap from vorderingen where id=%s", (V0,))[0] == "bros")
ok("medewerker zet lot 3 op BIGr", fout(M, "insert into project_lot_vennootschap (project_id, lot, vennootschap) values (%s, 3, 'bigr')", (P,)) is None and pg("select lot_vennootschap(%s, 3)", (P,))[0] == "bigr")
ok("klant kan de loten niet zien of wijzigen", als(K, "select count(*) from project_lot_vennootschap")[0] == 0 and fout(K, "insert into project_lot_vennootschap (project_id, lot, vennootschap) values (%s, 4, 'bigr')", (P,)) is not None)
ok("een al gefactureerd lot (1) kan niet meer naar BIGr", "andere vennootschap" in (fout(B, "insert into project_lot_vennootschap (project_id, lot, vennootschap) values (%s, 1, 'bigr')", (P,)) or ""))
pg("insert into vorderingen (id, project_id, nr, soort, omschrijving, status, vennootschap) values (%s,%s,3,'vordering','BIGr uitvoering','opgemaakt','bigr')", (VB, P), f=None)
pg("insert into vorderingen (id, project_id, nr, soort, omschrijving, status) values (%s,%s,4,'vordering','BROS schilderwerk','opgemaakt')", (VR, P), f=None)
ok("BIGr-vordering: lot van BROS geweigerd", "gefactureerd door BROS" in (fout(B, "insert into vordering_regels (vordering_id, lot, pct) values (%s, 4, 0.5)", (VB,)) or ""))
ok("BROS-vordering: lot van BIGr geweigerd", "gefactureerd door BIGr" in (fout(B, "insert into vordering_regels (vordering_id, lot, pct) values (%s, 3, 0.5)", (VR,)) or ""))
ok("BIGr-vordering: eigen lot (ook per post) aanvaard", fout(B, "insert into vordering_regels (vordering_id, lot, pct) values (%s, 3, 0.4)", (VB,)) is None
   and fout(B, "insert into vordering_regels (vordering_id, lot, post_id, pct) values (%s, 3, (select id from meetstaat_posten where code='3.2' and project_id=%s), 0.6)", (VB, P)) is None)
ok("lot 3 kan niet terug naar BROS zodra het in een BIGr-factuur staat", "andere vennootschap" in (fout(B, "delete from project_lot_vennootschap where project_id=%s and lot=3", (P,)) or "")
   and fout(B, "update project_lot_vennootschap set vennootschap='bros' where project_id=%s and lot=3", (P,)) is not None)
ok("vordering met BIGr-loten kan niet naar BROS", "andere vennootschap" in (fout(B, "update vorderingen set vennootschap='bros' where id=%s", (VB,)) or ""))
ok("verzonden factuur wisselt niet van vennootschap", "verzonden" in (fout(B, "update vorderingen set vennootschap='bigr' where id=%s", (V1,)) or ""))
# Yuki-facturen per vennootschap
pg("insert into yuki_facturen (factuurnummer, totaal_incl, excl, vennootschap) values ('2026-014', 100, 82.64, 'bigr')", f=None)
ok("zelfde factuurnummer bij BROS en BIGr kan naast elkaar", pg("select count(*) from yuki_facturen where factuurnummer='2026-014'")[0] >= 1)
ok("dubbel factuurnummer binnen één vennootschap geweigerd", fout(B, "insert into yuki_facturen (factuurnummer, vennootschap) values ('2026-014', 'bigr')") is not None)
yb = pg("select id::text from yuki_facturen where factuurnummer='2026-014' and vennootschap='bigr'")[0]
ok("koppelen: BIGr-factuur niet aan een BROS-vordering", "is van BIGr" in (fout(B, "select yuki_koppel(%s, %s)", (yb, VR)) or ""))
pg("update vorderingen set bedrag_excl = 82.64 where id=%s", (VB,), f=None)
ok("koppelen: BIGr-factuur aan de BIGr-vordering (ook al bestaat 2026-014 bij BROS)", fout(B, "select yuki_koppel(%s, %s)", (yb, VB)) is None and pg("select factuurnummer, status from vorderingen where id=%s", (VB,)) == ("2026-014", "verzonden"))
# klantenportaal: betaalgegevens
kv = als(K, "select vennootschap, vn_iban, vn_begunstigde from klant_vordering_betaalinfo where id=%s", (VB,)); kb = als(K, "select vennootschap, vn_iban from klant_vordering_betaalinfo where id=%s", (V1,))
ok("klant ziet bij de BIGr-factuur de rekening van BIGr, bij BROS niets extra", kv == ("bigr", "BE71096123456769", "BIGr BV") and kb == ("bros", None), (kv, kb))
ok("klant leest de vennootschappen zelf niet", als(K, "select count(*) from vennootschappen")[0] == 0)
r75 = psql_file(REPO + "/sql/075_deelbetalingen.sql")
ok("oudere scripts (075) blijven opnieuw uitvoerbaar", r75.returncode == 0, r75.stderr[-300:])
ok("medewerker wijzigt de betaalgegevens niet", (als(M, "update vennootschappen set iban='BE00' where code='bigr' returning 1", f="all") or []) == [] and pg("select iban from vennootschappen where code='bigr'")[0] == "BE71096123456769")
ok("ongeldig IBAN geweigerd", fout(B, "update vennootschappen set iban='geen' where code='bigr'") is not None)
# terug naar een propere toestand voor de schermtest
pg("delete from yuki_facturen where vennootschap='bigr'", f=None); pg("delete from vordering_regels where vordering_id in (%s,%s)", (VB, VR), f=None); pg("delete from vorderingen where id in (%s,%s)", (VB, VR), f=None)
pg("delete from project_lot_vennootschap", f=None)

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
    p, errs = nieuwe_pagina(b, 1500, 950); login(p, "beheer@test.local")
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='facturatie'; render(); }}"); p.wait_for_timeout(600)
    ok("facturatie: paneel 'Wie factureert welk lot'", p.locator("[data-plv]").count() >= 3, p.locator("main").inner_text()[:400])
    ok("al gefactureerde loten liggen vast", p.locator(f'[data-plv="{P}|1"]').is_disabled() and not p.locator(f'[data-plv="{P}|3"]').is_disabled())
    ok("zonder BIGr-lot: gewone knoppen", p.locator("[data-vnknoppen]").count() == 0)
    p.locator("main details.panel summary").first.click(); p.select_option(f'[data-plv="{P}|3"]', "bigr")
    ok("lot 3 → BIGr bewaard", pwacht(p, lambda: pg("select vennootschap from project_lot_vennootschap where project_id=%s and lot=3", (P,)) == ("bigr",)))
    p.wait_for_timeout(300)
    ok("knoppen per vennootschap (BROS en BIGr)", p.locator('[data-vnknoppen="bros"]').count() == 1 and p.locator('[data-vnknoppen="bigr"]').count() == 1)
    ok("BIGr heeft nog geen voorschot, BROS wel", p.locator('[data-vnknoppen="bigr"] [data-soort="voorschot"]').count() == 1 and p.locator('[data-vnknoppen="bros"] [data-soort="voorschot"]').count() == 0)
    p.locator('[data-vnknoppen="bigr"] [data-soort="vordering"]').click(); p.wait_for_timeout(400)
    lots = [x.get_attribute("value") for x in p.locator('#mform input[name="lot"]').all()]
    ok("nieuwe BIGr-vordering: enkel lot 3", lots == ["3"], lots)
    ok("titel vermeldt BIGr", "BIGr" in p.locator("#modal").inner_text()[:200])
    p.locator('#mform input[name="lot"][value="3"]').check(); p.locator("#mform button[type=submit]").click()
    ok("BIGr-vordering aangemaakt met enkel lot 3", pwacht(p, lambda: pg("select v.vennootschap, array_agg(distinct r.lot) from vorderingen v join vordering_regels r on r.vordering_id = v.id where v.project_id=%s and v.vennootschap='bigr' group by v.vennootschap", (P,)) == ("bigr", [3])),
       pg("select vennootschap, nr from vorderingen where project_id=%s", (P,), f="all"))
    p.wait_for_timeout(400)
    ok("vorderingsstaat: pil BIGr bij de nieuwe vordering", p.locator('[data-vnpill="bigr"]').count() == 1)
    vb = pg("select id::text from vorderingen where project_id=%s and vennootschap='bigr'", (P,))[0]
    ok("BIGr-kolom: loten van BROS niet invulbaar", p.locator(f'input[data-vr="{vb}"][data-lot="1"]').count() == 0 and p.locator(f'input[data-vr="{vb}"][data-lot="3"]').count() == 1)
    ok("BIGr-lot nu vast", p.locator(f'[data-plv="{P}|3"]').is_disabled())
    p.screenshot(path=WORK + "/shots/t96-facturatie.png", full_page=True)
    # BIGr-factuur verzonden → klantenportaal
    pg("update vorderingen set status='verzonden', factuurnummer='B-2026-001', bedrag_excl=2000, btw_bedrag=120, mededeling='+++123/4567/89002+++' where id=%s", (vb,), f=None)
    k, kerrs = nieuwe_pagina(b, 1300, 950); login(k, "klant@x.be", "/app/klant/")
    ok("klantenportaal: betaalgegevens op de BIGr-factuur", k.evaluate(f"() => {{ const v = D().vorderingen.find(x => x.id === '{vb}'); return v && betaalInfo(v).iban === 'BE71096123456769' && kanQr(v); }}")
       and k.evaluate(f"() => betaalInfo(D().vorderingen.find(x => x.id === '{V1}')).iban") == "BE68539007547034")
    html = k.evaluate(f"() => vBetalen(D().vorderingen.find(x => x.id === '{vb}'))")
    ok("betaalpaneel BIGr: IBAN en begunstigde van BIGr, niet van BROS", "BE71 0961 2345 6769" in html and "BIGr BV" in html and "BE68" not in html, html[:500])
    ok("EPC-QR met de rekening van BIGr", "BE71096123456769" in k.evaluate(f"() => epcPayload(D().vorderingen.find(x => x.id === '{vb}'), 10)"))
    pg("update vennootschappen set iban='' where code='bigr'", f=None); k.reload(); k.wait_for_timeout(2500)
    html = k.evaluate(f"() => vBetalen(D().vorderingen.find(x => x.id === '{vb}'))")
    ok("BIGr zonder IBAN: nooit de rekening van BROS (verwijzing naar de factuur)", "BE68" not in html and "betaalgegevens op de factuur" in html and not k.evaluate(f"() => kanQr(D().vorderingen.find(x => x.id === '{vb}'))"), html[:400])
    ok("geen JS-fouten", not [e for e in errs + kerrs if "PE " in e], errs + kerrs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
