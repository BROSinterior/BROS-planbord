"""1.91 — de aanbrenger ziet zijn commissie in het portaal (script 079): enkel de eigen cijfers (voorzien, gefactureerd,
verdiend, uitbetaald, nog te goed), dezelfde rekenregels als het Planbord, een mail bij elke uitbetaling en een
uitnodiging 'enkel commissie'. Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
pg("update projecten set reserve_pct=null, reserve_bedrag=null where id=%s", (P,), f=None)
PU = "99999999-9100-0000-0000-000000000001"; CP = "cccccccc-9100-0000-0000-000000000001"; CS = "cccccccc-9100-0000-0000-000000000002"
pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,'partner@x.be','{\"name\":\"Omega Olaf\"}')", (PU,), f=None)
pg("insert into profiles (id, email, name, role, active) values (%s,'partner@x.be','Omega Olaf','aannemer',true) on conflict (id) do update set role='aannemer', active=true", (PU,), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'andere','Omega Olaf','partner@x.be',%s)", (CP, PU), f=None)
pg("insert into contacten (id, soort, naam, email) values (%s,'andere','Sigma Sam','sam@x.be')", (CS,), f=None)
C1 = pg("insert into commissies (project_id, contact_id, soort, waarde) values (%s,%s,'pct',5) returning id::text", (P, CP))[0]
V9 = pg("insert into vorderingen (project_id, nr, soort, omschrijving, datum, status) values (%s,9,'vordering','Kasten','2026-12-01','opgemaakt') returning id::text", (P,))[0]
pg("insert into vordering_regels (vordering_id, lot, pct) values (%s,2,1)", (V9,), f=None)
pg("update vorderingen set status='verzonden', factuurnummer='2026-090' where id=%s", (V9,), f=None)
incl = float(pg("select bedrag_excl + btw_bedrag from vorderingen where id=%s", (V9,))[0])
pg("insert into vordering_betalingen (vordering_id, project_id, datum, bedrag) values (%s,%s,'2026-12-05',%s)", (V9, P, round(incl / 2, 2)), f=None)
pg("insert into commissie_betalingen (commissie_id, datum, bedrag, omschrijving) values (%s,'2026-12-06',10,'voorschot')", (C1,), f=None)
stand = lambda wie=B: als(wie, "select totaal::float, gefact::float, verschuldigd::float, uitbetaald::float from commissie_stand(%s)", (C1,))
# ---------- SQL ----------
s = stand()
ok("stand in de databank: totaal 145,28 · gefactureerd · verdiend ≈ helft · uitbetaald 10", s and abs(s[0] - 145.28) < 0.005 and s[1] > 90 and 0 < s[2] < s[1] and s[3] == 10.0, s)
mc = als(PU, "select nummer, klant, soort, waarde::float, totaal::float, verschuldigd::float, uitbetaald::float from mijn_commissies", f="all")
ok("partner: ziet enkel zijn eigen commissie met dezelfde cijfers", len(mc) == 1 and mc[0][1] == "Delta Daan" and mc[0][4] == s[0] and mc[0][5] == s[2] and mc[0][6] == 10.0, mc)
ok("partner: zijn uitbetalingen, maar geen tabellen, posten of prijzen", als(PU, "select count(*) from mijn_commissie_betalingen")[0] == 1 and als(PU, "select count(*) from commissies")[0] == 0 and als(PU, "select count(*) from commissie_posten")[0] == 0 and als(PU, "select count(*) from meetstaat_posten_v")[0] == 0)
ok("medewerker en klant zien geen commissies van een ander", als(M, "select count(*) from mijn_commissies")[0] == 0 and als(K, "select count(*) from mijn_commissies")[0] == 0 and stand(K) is None, stand(K))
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
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local"); mt = plan(p)
    js = p.evaluate(f"() => {{ const x = cmStand(S.commissies['{C1}']); return [x.totaal, x.gefact, x.verschuldigd, x.uitbetaald]; }}")
    ok("Planbord en databank rekenen hetzelfde (ook met de oudere, herschaalde facturen)", all(abs(a - b_) < 0.011 for a, b_ in zip(js, s)), (js, s))
    ok("paneel: partner ziet dit in het portaal + mail bij uitbetaling", "Omega Olaf ziet deze commissie in het portaal en krijgt een mail bij elke uitbetaling" in mt, mt[:1500])
    # uitbetaling → mail
    gw.DRIVE_LOG.clear(); p.locator('[data-cm="betaal"]').first.click(); p.wait_for_timeout(300)
    ok("formulier meldt de mail", "krijgt na het bewaren een korte mail" in p.locator("#modal").inner_text())
    p.fill("#cmb_bedrag", "20"); p.locator("#mform button[type=submit]").click()
    ok("uitbetaling → het Drive-script mailt de partner (actie commissiemail)", pwacht(p, lambda: any(x.get("action") == "commissiemail" and x.get("id") for x in gw.DRIVE_LOG)) and pg("select count(*) from commissie_betalingen")[0] == 2, gw.DRIVE_LOG[-2:])
    # partner zonder login → uitnodigen 'enkel commissie'
    pg("update commissies set contact_id=%s where id=%s", (CS, C1), f=None); mt = plan(p)
    ok("partner zonder login: knop 'Portaal-toegang geven'", "Sigma Sam heeft nog geen portaaltoegang" in mt and p.locator(f'.cm-portaal [data-act="portaal-invite"][data-cid="{CS}"]').count() == 1, mt[:1500])
    p.locator(f'.cm-portaal [data-act="portaal-invite"]').click(); p.wait_for_timeout(300)
    ok("uitnodiging legt uit: enkel de eigen commissie", "ziet daarna enkel de eigen commissie" in p.locator("#modal").inner_text(), p.locator("#modal").inner_text()[:500])
    gw.DRIVE_LOG.clear(); p.locator("#mform button[type=submit]").click()
    ok("uitnodiging naar het Drive-script met rol aannemer en commissie = true", pwacht(p, lambda: any(x.get("action") == "invite" and x.get("rol") == "aannemer" and x.get("commissie") is True and x.get("contact_id") == CS for x in gw.DRIVE_LOG)), gw.DRIVE_LOG[-1:])
    pg("update commissies set contact_id=%s where id=%s", (CP, C1), f=None)
    ok("geen fouten in de console (Planbord)", not [e for e in errs if "PE " in e or "Error" in e], errs[:5])
    # ---------- aannemersportaal: partner zonder project ----------
    a, aerrs = nieuwe_pagina(b, 1300, 900); login(a, "partner@x.be", "/app/aannemer/"); a.wait_for_timeout(500)
    at = a.locator("#app").inner_text().replace("\xa0", " ")
    s2 = stand()
    eur = lambda v: "€ " + f"{v:,.2f}".replace(",", " ").replace(".", ",").replace(" ", ".")
    ok("aannemersportaal: zonder project meteen de commissiepagina", "Je commissie" in at and "Delta Daan" in at and "Jouw commissie: 5 % van de klantprijs" in at and "Nog geen project gekoppeld" not in at and "Werfpunten" not in at, at[:900])
    ok("cijfers: voorzien, verdiend, uitbetaald (30) en nog te goed", eur(s2[0]) in at and eur(s2[2]) in at and "€ 30,00" in at and eur(max(0, round(s2[2] - 30, 2))) in at and "voorschot" in at, (s2, at[:1200]))
    ok("geen posten, prijzen of marges", "Tegelvloer" not in at and "Wandkast" not in at and "Marge" not in at and "63,16" not in at)
    ok("geen fouten in de console (aannemersportaal)", not [e for e in aerrs if "PE " in e or "Error" in e], aerrs[:5])
    # ---------- aannemer met projecten én commissie: knop in de kopbalk ----------
    pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'andere')", (P, CP), f=None)
    a.reload(); a.wait_for_timeout(2500)
    ok("met een project: knop 'Commissie' in de kopbalk", a.locator('header [data-act="commissie"]').count() == 1, a.locator("#app").inner_text()[:400])
    a.locator('header [data-act="commissie"]').click(); a.wait_for_timeout(300)
    ok("knop opent de commissiepagina, '‹ Projecten' terug", "Je commissie" in a.locator("main").inner_text() and a.locator('[data-act="commissie"]').inner_text().startswith("‹"))
    # ---------- klantenportaal ----------
    C2 = pg("insert into commissies (project_id, contact_id, soort, waarde) values (%s,%s,'bedrag',100) returning id::text", (P, CK))[0]
    k, kerrs = nieuwe_pagina(b, 1300, 900); login(k, "klant@x.be", "/app/klant/"); k.wait_for_timeout(500)
    ok("klantenportaal: knop 'Commissie' als die login een commissie heeft", k.locator('header [data-act="commissie"]').count() == 1)
    k.locator('header [data-act="commissie"]').click(); k.wait_for_timeout(300); kt = k.locator("main").inner_text().replace("\xa0", " ")
    ok("klantenportaal: commissiepagina met vast bedrag", "Je commissie" in kt and "vast bedrag van € 100,00" in kt, kt[:600])
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
