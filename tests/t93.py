"""1.93 — Dossier › Projectmap op Google Drive als overzichtelijke lijst: volledige bestandsnaam (niet afgekapt), per map
inklapbaar met het aantal (gedeelde) bestanden, zoeken op naam of map, filteren op gedeeld / niet gedeeld, en de
schakelaars klant / aannemers die zoals voorheen delen. Ook op een smal scherm. Enkel verzonnen testgegevens."""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:700]
LANG = "2026-12-01 Uitvoeringsplan keuken en eetkamer - aanzichten wanden A-B-C - revisie 3 definitief voor productie.pdf"
DOCS = [("Plannen/UITVOERING", LANG, True), ("Plannen/UITVOERING", "Grondplan gelijkvloers R2.pdf", False),
        ("Plannen/UITVOERING", "Doorsnede trap.pdf", False), ("Documenten/Offertes", "Offerte schrijnwerk Teststraat 12.pdf", True),
        ("Documenten/Offertes", "Offerte vloeren.pdf", False), ("", "Lastenboek.docx", False)]
IDS = []
for i, (pad, naam, gedeeld) in enumerate(DOCS):
    did = f"dddddddd-9300-0000-0000-00000000000{i}"; IDS.append(did)
    pg("insert into documenten (id, project_id, drive_id, naam, pad, url, mime, gewijzigd, gedeeld) values (%s,%s,%s,%s,%s,%s,%s,'2026-12-01T10:00:00Z',%s)",
       (did, P, "drv93" + str(i), naam, pad, "https://drive.google.com/file/d/drv93" + str(i), "application/pdf" if naam.endswith(".pdf") else "application/msword", gedeeld), f=None)
pg("update projecten set drive_url='https://drive.google.com/drive/folders/fldTest', drive_folder_id='fldTest' where id=%s", (P,), f=None)
P2 = pg("insert into projecten (klant, naam, nummer, status) values ('Omega Olaf','Nieuwbouw','260193','lopend') returning id::text")[0]
pg("insert into documenten (project_id, drive_id, naam, pad, url, mime) values (%s,'drv93x','Plan.pdf','Plannen','https://drive.google.com/file/d/drv93x','application/pdf')", (P2,), f=None)
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1400, 950)
    login(p, "beheer@test.local")
    def dossier():
        p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='dossier'; render(); }}"); p.wait_for_timeout(500)
    dossier()
    rijen = p.locator(".dl-rij")
    ok("alle bestanden als rij in een lijst (geen tegels meer)", rijen.count() == 8 and p.locator(".docs .doc-wrap").count() == 0, rijen.count())
    naam = p.locator(".dl-naam", has_text="revisie 3 definitief voor productie.pdf")
    ok("lange bestandsnaam volledig zichtbaar (niet afgekapt)", naam.count() == 1 and naam.evaluate("e => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis'") and LANG in naam.inner_text())
    groepen = p.locator("details.dl-groep")
    ok("per map een groep (incl. hoofdmap), met aantallen", groepen.count() == 4 and "3 bestanden · 1 met de klant" in p.locator("details[data-docg='Plannen/UITVOERING'] summary").inner_text(), [groepen.nth(i).locator("summary").inner_text() for i in range(groepen.count())])
    ok("kolommen: bestand, gewijzigd, klant, aannemers", all(w in p.locator(".dl-kop").first.inner_text().lower() for w in ("bestand", "gewijzigd", "klant", "aannemers")))
    ok("gedeeld met de klant: rij gemarkeerd en schakelaar aan", p.locator(f"[data-doc-rij='{IDS[0]}']").get_attribute("class").find("shared") >= 0 and p.locator(f"[data-dshare='{IDS[0]}']").is_checked())
    # map inklappen blijft ingeklapt na een nieuwe weergave
    p.locator("details[data-docg='Documenten/Offertes'] summary").click(); p.wait_for_timeout(300); p.evaluate("() => render()"); p.wait_for_timeout(300)
    ok("ingeklapte map blijft dicht na vernieuwen", p.locator("details[data-docg='Documenten/Offertes']").evaluate("e => !e.open"))
    # zoeken
    p.fill("[data-docf=q]", "offerte"); p.wait_for_timeout(400)
    ok("zoeken op naam: enkel de offertes, de map gaat open", p.locator(".dl-rij").count() == 2 and p.locator("details[data-docg='Documenten/Offertes']").evaluate("e => e.open") and "2 van 8 bestanden" in p.locator(".dl-bar").inner_text())
    ok("zoekveld houdt de focus tijdens het typen", p.evaluate("() => document.activeElement && document.activeElement.dataset.docf === 'q'"))
    p.fill("[data-docf=q]", "uitvoering"); p.wait_for_timeout(400)
    ok("zoeken op mapnaam", p.locator(".dl-rij").count() == 3)
    p.fill("[data-docf=q]", "bestaat-niet"); p.wait_for_timeout(400)
    ok("niets gevonden: duidelijke melding", "Geen bestanden voor deze zoekopdracht" in p.locator("main").inner_text())
    p.fill("[data-docf=q]", ""); p.wait_for_timeout(400)
    # filters
    p.click("[data-docf-f=klant]"); p.wait_for_timeout(300)
    ok("filter 'Gedeeld met de klant'", p.locator(".dl-rij").count() == 4 and p.locator("[data-docf-f=klant]").get_attribute("class").find("on") >= 0)
    p.click("[data-docf-f=niet]"); p.wait_for_timeout(300)
    ok("filter 'Niet gedeeld'", p.locator(".dl-rij").count() == 4)
    p.click("[data-docf-f=alle]"); p.wait_for_timeout(300)
    # delen werkt zoals voorheen
    p.locator("details[data-docg='Documenten/Offertes'] summary").click(); p.wait_for_timeout(200)
    p.locator(f"[data-dshare='{IDS[1]}']").check(); p.wait_for_timeout(1500)
    ok("schakelaar klant deelt het bestand (databank)", pg("select gedeeld from documenten where id=%s", (IDS[1],))[0] is True)
    ok("teller in de map volgt", "3 bestanden · 2 met de klant" in p.locator("details[data-docg='Plannen/UITVOERING'] summary").inner_text())
    p.locator(f"[data-dshare='{IDS[1]}']").uncheck(); p.wait_for_timeout(1500)
    ok("en weer uit", pg("select gedeeld from documenten where id=%s", (IDS[1],))[0] is False)
    # ander project: zoekterm wordt niet meegenomen
    p.fill("[data-docf=q]", "offerte"); p.wait_for_timeout(300)
    p.evaluate(f"() => {{ S.project='{P2}'; render(); }}"); p.wait_for_timeout(300)
    ok("ander project: eigen lijst zonder de zoekterm", p.locator("[data-docf=q]").input_value() == "" and p.locator(".dl-rij").count() == 1)
    dossier()
    ok("terug naar het project: zoekveld leeg", p.locator("[data-docf=q]").input_value() == "")
    # smal scherm
    p.set_viewport_size({"width": 390, "height": 844}); p.wait_for_timeout(400)
    nm = p.locator(".dl-naam", has_text="revisie 3")
    ok("gsm: naam volledig leesbaar over meerdere regels, lijst past in de breedte", nm.count() == 1 and LANG in nm.inner_text() and nm.evaluate("e => e.getBoundingClientRect().height > 30")
       and p.evaluate("() => [...document.querySelectorAll('.dl-groep')].every(g => g.scrollWidth <= g.clientWidth + 1)"), nm.evaluate("e => e.getBoundingClientRect().height") if nm.count() else None)
    p.locator("details[data-docg='Plannen/UITVOERING']").screenshot(path=WORK + "/shots/t93_gsm.png")
    p.set_viewport_size({"width": 1400, "height": 950}); p.wait_for_timeout(300)
    p.screenshot(path=WORK + "/shots/t93_dossier.png", full_page=True)
    ok("geen fouten in de console", not errs, errs)
    b.close()
pg("delete from projecten where nummer='260193'", f=None)
for k, v in R.items(): print(("  " if v == "OK" else "✗ ") + k + ("" if v == "OK" else " → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
