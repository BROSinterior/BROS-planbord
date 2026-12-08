"""1.88 — verantwoordelijken in één keer wijzigen (Werk › Taken): per fase, met een aanvinklijst (open taken van BROS aangevinkt,
afgewerkte en taken van klant/aannemer niet), en 'Verantwoordelijke vervangen' over het hele project. Een afspraak wordt mee
bijgewerkt in de agenda (Drive-script). Enkel verzonnen testgegevens."""
import os, sys, datetime; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
DAG = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
def taak(titel, fase, wie=None, status="todo", contact=None, afspraak=False):
    if afspraak:
        return pg("insert into taken (project_id, titel, fase_nr, assignee, status, start, eind, afspraak, afspraak_van, afspraak_adres, afspraak_team) values (%s,%s,%s,%s,%s,%s,%s,'werf','10:00','Teststraat 12',%s) returning id::text",
                  (P, titel, fase, wie, status, DAG, DAG, [B]))[0]
    return pg("insert into taken (project_id, titel, fase_nr, assignee, contact_id, status) values (%s,%s,%s,%s,%s,%s) returning id::text", (P, titel, fase, wie, contact, status))[0]
pg("delete from taken where project_id=%s", (P,), f=None)
T1 = taak("Plannen technieken", 6, M); T2 = taak("Meetstaat opmaken", 6, M); T3 = taak("Offertes opvragen", 6, M, "done")
T4 = taak("Keuze tegels doorgeven", 6, None, "todo", CK); T5 = taak("Afspraak definitief ontwerp", 6, M, afspraak=True)
T6 = taak("Werfvergadering", 7, B); T7 = taak("Werfverslag", 7, B); T8 = taak("Planning opvolgen", 8, B)
wie = lambda t: pg("select assignee::text, contact_id::text from taken where id=%s", (t,))
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
def pwacht(pagina, fn, t=12.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local")
    p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='taken'; render(); }}"); p.wait_for_timeout(500)
    mt = p.locator("main").inner_text()
    ok("fasekop: wie er open taken heeft + knop 'Verantwoordelijke'", p.locator('[data-vw="fase"]').count() == 3 and "Noa 3" in mt and "Phil 2" in mt and p.locator('[data-vw="vervang"]').count() == 1, mt[:700])
    # ---------- per fase ----------
    p.locator('[data-vw="fase"][data-fnr="6"]').click(); p.wait_for_timeout(300)
    ch = p.evaluate("() => Object.fromEntries([...document.querySelectorAll('#mform input[name=vw_t]')].map(i => [i.value, i.checked]))")
    ok("lijst: open taken van BROS aangevinkt; afgewerkt en klanttaak niet", ch == {T1: True, T2: True, T3: False, T4: False, T5: True}, ch)
    ok("melding: de afspraak wordt mee bijgewerkt in de agenda", "afspraak wordt mee bijgewerkt" in p.locator("#vw_info").inner_text())
    p.locator('#mform button[type=submit]').click(); p.wait_for_timeout(300)
    ok("zonder keuze → niets gewijzigd, formulier blijft open", p.locator("#modalBg.show").count() == 1 and wie(T1)[0] == M)
    p.locator(f'#mform input[name=vw_t][value="{T2}"]').uncheck()
    gw.DRIVE_LOG.clear(); p.select_option("#vw_naar", B); p.locator('#mform button[type=submit]').click()
    pwacht(p, lambda: wie(T5)[0] == B)
    ok("aangevinkte taken naar Phil; uitgevinkte, afgewerkte en klanttaak ongewijzigd", wie(T1)[0] == B and wie(T5)[0] == B and wie(T2)[0] == M and wie(T3)[0] == M and wie(T4) == (None, CK), [wie(t) for t in (T1, T2, T3, T4, T5)])
    ok("afspraak: Drive-script gevraagd de agenda bij te werken; Phil niet meer dubbel in 'gaat mee'", pwacht(p, lambda: any(x.get("action") == "afspraak" and x.get("id") == T5 for x in gw.DRIVE_LOG)) and pg("select afspraak_team::text[] from taken where id=%s", (T5,))[0] == [], gw.DRIVE_LOG[-2:])
    ok("meteen zichtbaar in de lijst (zonder herladen)", p.evaluate(f"() => S.taken['{T1}'].assignee") == B)
    # ---------- vervangen over het hele project ----------
    p.locator('[data-vw="vervang"]').click(); p.wait_for_timeout(300)
    ok("vervangen: eerst kiezen van wie", "Kies eerst van wie" in p.locator("#vw_lijst").inner_text())
    p.select_option("#vw_van", B); p.wait_for_timeout(200)
    ids = p.evaluate("() => [...document.querySelectorAll('#mform input[name=vw_t]')].map(i => i.value)")
    ok("lijst: enkel de taken van Phil, over alle fasen (met fasekoppen)", sorted(ids) == sorted([T1, T5, T6, T7, T8]) and "7 ·" in p.locator("#vw_lijst").inner_text(), ids)
    p.locator(f'#mform input[name=vw_t][value="{T8}"]').uncheck()
    p.select_option("#vw_naar", M); p.locator('#mform button[type=submit]').click()
    pwacht(p, lambda: wie(T7)[0] == M)
    ok("vervangen: Phil → Noa voor de aangevinkte taken; de uitgevinkte blijft bij Phil", all(wie(t)[0] == M for t in (T1, T5, T6, T7)) and wie(T8)[0] == B, [wie(t) for t in (T1, T5, T6, T7, T8)])
    # ---------- niemand ----------
    p.locator('[data-vw="fase"][data-fnr="8"]').click(); p.wait_for_timeout(300)
    p.select_option("#vw_naar", "-"); p.locator('#mform button[type=submit]').click()
    pwacht(p, lambda: wie(T8)[0] is None)
    ok("'niemand' maakt de verantwoordelijke leeg", wie(T8) == (None, None))
    ok("geen fouten in de console", not [e for e in errs if "PE " in e], errs[:5])
    # medewerker kan het ook
    m, merrs = nieuwe_pagina(b, 1400, 900); login(m, "medewerker@test.local")
    m.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='taken'; render(); }}"); m.wait_for_timeout(400)
    m.locator('[data-vw="fase"][data-fnr="7"]').click(); m.wait_for_timeout(300); m.select_option("#vw_naar", B); m.locator('#mform button[type=submit]').click()
    ok("ook een medewerker kan per fase wijzigen", pwacht(m, lambda: wie(T6)[0] == B and wie(T7)[0] == B))
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
