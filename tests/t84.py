"""1.84 — productietekeningen ter goedkeuring aan de klant (script 073): pdf's uit Plannen/PRODUCTIETEKENINGEN voorleggen
(per tekening één goedkeuring met een vaste kopie en vingerafdruk), de klant keurt goed met "Akkoord voor productie" (geen
weigering of opmerkingen), daarna de goedgekeurde tekening (pdf + akkoordpagina) in …/Goedgekeurd, gedeeld met de aannemer
en "Ontvangen" in het aannemersportaal; intrekken en annuleren. Enkel verzonnen testgegevens."""
import os, sys, re, base64, zlib; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:700]
CA = "cccccccc-8400-0000-0000-00000000000a"
D1, D2, D3, D4 = [f"dddddddd-8400-0000-0000-00000000000{i}" for i in range(1, 5)]
pg("update projecten set drive_folder_id='fldTest' where id=%s", (P,), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CA, A), f=None)
pg("insert into project_contacten (project_id, contact_id, rol, loten) values (%s,%s,'aannemer','{12}')", (P, CA), f=None)
for did, naam, pad in [(D1, "BRO_KEUKEN_R1.pdf", "Plannen/PRODUCTIETEKENINGEN"), (D2, "BRO_DRESSING_R2.pdf", "Plannen/PRODUCTIETEKENINGEN/Def"),
                       (D3, "BRO_KEUKEN_R0 - goedgekeurd.pdf", "Plannen/PRODUCTIETEKENINGEN/Goedgekeurd"), (D4, "offerte.pdf", "Documenten")]:
    pg("insert into documenten (id, project_id, drive_id, naam, pad, url, mime, gewijzigd) values (%s,%s,%s,%s,%s,%s,'application/pdf','2026-12-01T10:00:00Z')",
       (did, P, "drv" + did[-4:], naam, pad, "https://drive.google.com/file/d/drv" + did[-4:]), f=None)
ok("script 073: schemaversie 73", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 73)
start_postgrest(); poort(); zetapp()
def tekst_pdf(b):
    uit = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", b, re.S):
        s = m.group(1)
        try: s = zlib.decompress(s)
        except Exception: pass
        uit += [bytes.fromhex(h.decode()).decode("latin-1") for h in re.findall(rb"<([0-9A-Fa-f]+)>\s*Tj", s)]
    return "\n".join(uit)
def pwacht(pagina, fn, t=15.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1440, 950)
    login(p, "beheer@test.local")
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='productie'; render(); }}"); p.wait_for_timeout(600)
    mt = p.locator("main").inner_text()
    ok("tabblad Productie in de groep Ontwerp", p.locator('.subtabs [data-ptab="productie"]').count() == 1 or p.locator('[data-ptab="productie"]').count() >= 1, mt[:300])
    ok("lijst: de pdf's uit PRODUCTIETEKENINGEN (ook submap Def), niet Goedgekeurd of andere mappen", "BRO_KEUKEN_R1.pdf" in mt and "BRO_DRESSING_R2.pdf" in mt and "goedgekeurd.pdf" not in mt and "offerte.pdf" not in mt, mt[:900])
    ok("knop Voorleggen uit zolang niets aangevinkt is", p.locator("#pt_knop").is_disabled())
    p.locator(f'[data-act="pt-sel"][data-id="{D1}"]').check(); p.locator(f'[data-act="pt-sel"][data-id="{D2}"]').check(); p.wait_for_timeout(200)
    ok("twee aangevinkt → 'Voorleggen aan de klant (2)'", "(2)" in p.locator("#pt_knop").inner_text() and p.locator("#pt_knop").is_enabled())
    p.locator("#pt_knop").click(); p.wait_for_timeout(500)
    ok("formulier: titel per tekening, de schrijnwerker (lot 12) staat aangevinkt", p.locator(f'#mform input[name="t_{D1}"]').input_value() == "BRO_KEUKEN_R1" and p.locator(f'#gk_aan_list input[value="{CA}"]').is_checked())
    p.fill(f'#mform input[name="t_{D1}"]', "Keuken — productietekening R1"); p.fill("#pt_toel", "Kijk vooral de hoogte van de bovenkasten na.")
    n0 = len(gw.DRIVE_LOG)
    p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: pg("select count(*) from goedkeuringen where soort='productie'")[0] == 2, 20)
    gs = pg("select id::text, titel, status, bestand_naam, length(bestand_sha256), bestand_path, document_id::text, aannemers::text[] from goedkeuringen where soort='productie' order by bestand_naam", f="all")
    ok("2 goedkeuringen 'productie' (open), vaste kopie + SHA-256, aannemer gekoppeld", len(gs) == 2 and all(g[2] == "open" and g[4] == 64 and g[5].startswith(P + "/") and g[7] == [CA] for g in gs) and {g[6] for g in gs} == {D1, D2}, gs)
    GK = [g[0] for g in gs if g[6] == D1][0]; GD = [g[0] for g in gs if g[6] == D2][0]
    ok("titel zoals ingevuld", pg("select titel from goedkeuringen where id=%s", (GK,))[0] == "Keuken — productietekening R1")
    ok("kopieën in de private opslag 'overeenkomsten'", pg("select count(*) from storage.objects where bucket_id='overeenkomsten' and name like %s", (P + "/%",))[0] == 2)
    ok("meldingsrij per aannemer klaar (nog niet gemeld)", pg("select count(*) from goedkeuring_aannemers where goedkeuring_id in (%s,%s) and gemeld_op is null", (GK, GD))[0] == 2)
    pm = [x for x in gw.DRIVE_LOG[n0:] if x.get("action") == "productiemail"]
    ok("één mail aan de klant voor beide tekeningen (productiemail voorgelegd)", len(pm) == 1 and pm[0].get("soort") == "voorgelegd" and sorted(pm[0].get("ids") or []) == sorted([GK, GD]), pm)
    p.wait_for_timeout(400); mt = p.locator("main").inner_text()
    ok("na het voorleggen: status 'Wacht op de klant', vinkjes uit", mt.count("Wacht op de klant") >= 2 and p.locator(f'[data-act="pt-sel"][data-id="{D1}"]').is_disabled(), mt[:900])
    p.evaluate(f"() => {{ S.ptab='meetstaat'; render(); }}"); p.wait_for_timeout(300)
    ok("niet bij 'Goedkeuringen door de klant' van de meetstaat", "Keuken — productietekening" not in p.locator("main").inner_text())
    # databank: het document ligt vast, enkel goedkeuren
    ok("document van een voorgelegde tekening ligt vast", "niet meer wijzigen" in (fout(M, "update goedkeuringen set bestand_sha256=repeat('0',64) where id=%s", (GK,)) or ""))
    ok("klant kan een productietekening niet weigeren", "keur je goed" in (fout(K, "select goedkeuring_beslis(%s, false, 'Daan Klant', 'liever anders')", (GK,)) or ""))
    ok("zonder vaste kopie geen productietekening", "vaste kopie" in (fout(M, "insert into goedkeuringen (project_id, soort, titel, status, posten, totaal_excl, btw, totaal_incl) values (%s,'productie','x','open','[]',0,0,0)", (P,)) or ""))
    # klantenportaal
    k, kerrs = nieuwe_pagina(b, 1300, 900); login(k, "klant@x.be", "/app/klant/")
    k.evaluate(f"() => {{ S.project='{P}'; S.tab='akkoord'; render(); }}"); k.wait_for_timeout(600)
    kt = k.locator("main").inner_text()
    ok("portaal Akkoord: blok Productietekeningen met beide tekeningen, zonder bedragen", "Productietekeningen" in kt and "Keuken — productietekening R1" in kt and "BRO_DRESSING_R2" in kt and k.locator("form.pt-form").count() == 2 and "Ik heb een vraag / niet akkoord" not in k.locator("form.pt-form").first.inner_text(), kt[:900])
    ok("vinkje pas na het openen van de tekening", k.locator(f'form.pt-form[data-ov="{GK}"] input[name="ok"]').is_disabled())
    with k.context.expect_page() as nw: k.locator(f'[data-act="ov-pdf"][data-id="{GK}"]').click()
    try: nw.value.close()
    except Exception: pass
    k.wait_for_timeout(500)
    ok("tekening geopend (getekende link met de juiste kopie) → vinkje beschikbaar", k.locator(f'form.pt-form[data-ov="{GK}"] input[name="ok"]').is_enabled())
    k.locator(f'form.pt-form[data-ov="{GK}"] input[name="ok"]').check(); n1 = len(gw.DRIVE_LOG)
    k.locator(f'form.pt-form[data-ov="{GK}"] button[type=submit]').click()
    pwacht(k, lambda: pg("select status from goedkeuringen where id=%s", (GK,))[0] == "akkoord", 15)
    g = pg("select status, beslist_naam, beslist_email, beslist_ip <> '', opmerking from goedkeuringen where id=%s", (GK,))
    ok("akkoord voor productie: naam, login en IP vastgelegd", g[0] == "akkoord" and g[1] == "Daan Klant" and g[2] == "klant@x.be" and g[3] and g[4] == "", g)
    pm = [x for x in gw.DRIVE_LOG[n1:] if x.get("action") == "productiemail"]
    ok("melding na het akkoord (productiemail beslist)", any(x.get("soort") == "beslist" and x.get("ids") == [GK] for x in pm), pm)
    k.wait_for_timeout(500); kt = k.locator("main").inner_text()
    ok("portaal: nog één tekening open, de goedgekeurde bij Eerdere beslissingen", k.locator("form.pt-form").count() == 1 and "Productietekening · BRO_KEUKEN_R1.pdf" in kt, kt[:1200])
    ok("klantenportaal zonder JS-fouten", not [e for e in kerrs if e.startswith("PE ")], kerrs)
    # Planbord: goedgekeurde tekening maken, delen en mailen
    p.evaluate("async () => { await refetch('goedkeuringen'); await refetch('goedkeuring_aannemers'); }"); n2 = len(gw.DRIVE_LOG)
    p.evaluate("() => mwAuto()")
    ok_bev = pwacht(p, lambda: pg("select bevestiging_drive_id is not null and bevestiging_document is not null and length(bevestiging_sha)=64 from goedkeuringen where id=%s", (GK,))[0], 20)
    ok("goedgekeurde tekening gemaakt (automatisch, zoals meerwerk)", ok_bev, pg("select bevestiging_op, bevestiging_drive_id from goedkeuringen where id=%s", (GK,)))
    put = [x for x in gw.DRIVE_LOG[n2:] if x.get("action") == "put"]
    ok("bewaard in Plannen/PRODUCTIETEKENINGEN/Goedgekeurd", len(put) == 1 and put[0]["subpath"] == "Plannen/PRODUCTIETEKENINGEN/Goedgekeurd" and put[0]["name"].endswith(".pdf"), [(x.get("subpath"), x.get("name")) for x in put])
    if put:
        raw = base64.b64decode(put[0]["base64"]); open(WORK + "/shots/t84-goedgekeurd.pdf", "wb").write(raw); t = tekst_pdf(raw)
        sha = pg("select bestand_sha256 from goedkeuringen where id=%s", (GK,))[0]
        ok("pdf: de tekening + akkoordpagina (titel, werfadres, klant, controlecode, aannemer)", b"/Count 2" in b"".join(zlib.decompress(x) if x[:1] == b"x" else x for x in re.findall(rb"stream\r?\n(.*?)\r?\nendstream", raw, re.S)) and "Akkoord voor productie" in t and "Teststraat 12" in t and "Daan Klant" in t and sha in t and "Omega Olaf" in t and "Delta Daan" not in t and "persoonlijke login." in t, t[:900])
    ok("gedeeld met de aannemer en gemaild (gemeld_op)", pwacht(p, lambda: pg("select gemeld_op is not null from goedkeuring_aannemers where goedkeuring_id=%s and contact_id=%s", (GK, CA))[0], 15)
       and pg("select count(*) from document_aannemers da join goedkeuringen g on g.bevestiging_document = da.document_id where g.id=%s and da.contact_id=%s", (GK, CA))[0] == 1)
    ok("de open tekening krijgt (nog) niets", pg("select bevestiging_drive_id from goedkeuringen where id=%s", (GD,))[0] is None)
    # aannemersportaal
    a, aerrs = nieuwe_pagina(b, 1300, 900); login(a, "aan@x.be", "/app/aannemer/"); a.wait_for_timeout(500)
    a.evaluate("() => { S.project=null; render(); }"); a.wait_for_timeout(300)
    ok("projectkaart: chip '1 productietekening te bevestigen'", "1 productietekening te bevestigen" in a.locator("body").inner_text(), a.locator("body").inner_text()[:600])
    a.evaluate(f"() => {{ S.project='{P}'; S.tab='overzicht'; render(); }}"); a.wait_for_timeout(500)
    at = a.locator("main").inner_text()
    ok("aannemer: goedgekeurde tekening met pdf en knop Ontvangen", "De klant keurde productietekeningen goed" in at and "Goedgekeurde tekening (pdf)" in at and a.locator('[data-act="mw-ok"]').count() == 1, at[:800])
    a.locator('[data-act="mw-ok"]').click()
    ok("Ontvangen: tijdstip en naam bewaard", pwacht(a, lambda: pg("select gezien_op is not null from goedkeuring_aannemers where goedkeuring_id=%s and contact_id=%s", (GK, CA))[0], 10))
    a.evaluate("() => { S.tab='documenten'; render(); }"); a.wait_for_timeout(400)
    ok("Documenten: sectie 'Goedgekeurde productietekeningen'", "Goedgekeurde productietekeningen" in a.locator("main").inner_text())
    # intrekken en annuleren
    p.evaluate(f"() => {{ S.ptab='productie'; render(); }}"); p.wait_for_timeout(300)
    p.locator(f'[data-act="pt-weg"][data-id="{GD}"]').click()
    ok("open tekening intrekken", pwacht(p, lambda: pg("select status from goedkeuringen where id=%s", (GD,))[0] == "ingetrokken", 10))
    p.wait_for_timeout(300)
    ok("ingetrokken → opnieuw aan te vinken", p.locator(f'[data-act="pt-sel"][data-id="{D2}"]').is_enabled())
    n3 = len(gw.DRIVE_LOG)
    p.locator(f'[data-act="pt-annuleer"][data-id="{GK}"]').click(); p.wait_for_timeout(300)
    p.fill("#pt_reden", "Vervangen door versie R2."); p.locator("#mform button[type=submit]").click()
    ok("goedgekeurde tekening annuleren (beheer) met reden + mail", pwacht(p, lambda: pg("select status, annuleer_reden from goedkeuringen where id=%s", (GK,)) == ("geannuleerd", "Vervangen door versie R2."), 10)
       and pwacht(p, lambda: any(x.get("action") == "productiemail" and x.get("soort") == "geannuleerd" for x in gw.DRIVE_LOG[n3:]), 5))
    a.evaluate("async () => { await vernieuw(false); S.tab='documenten'; render(); }"); a.wait_for_timeout(600)
    ok("aannemer ziet: geannuleerd, niet meer produceren", "Geannuleerd door BROS" in a.locator("main").inner_text(), a.locator("main").inner_text()[:600])
    ok("aannemersportaal zonder JS-fouten", not [e for e in aerrs if e.startswith("PE ")], aerrs)
    p.screenshot(path=WORK + "/shots/t84-productie.png")
    ok("Planbord zonder JS-fouten", not [e for e in errs if e.startswith("PE ")], errs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
