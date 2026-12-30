"""1.99 — Uitvoeringsplanning stap 3-5 (script 087): gepland ↔ gedaan in de dagstaten van Arbeiders en in de controlelijst,
weekbord per persoon (slepen), Projecten (gepland ↔ ingepland ↔ gewerkt). Enkel verzonnen testgegevens."""
import os, sys, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
W = "77777777-7777-7777-7777-777777777777"; W2 = "77777777-7777-7777-7777-777777777778"
T1 = "abababab-9900-0000-0000-000000000001"; T2 = "abababab-9900-0000-0000-000000000002"; T3 = "abababab-9900-0000-0000-000000000003"
for uid, mail, naam in [(W, "arbeider@test.local", "Sigma Sam"), (W2, "arbeider2@test.local", "Tau Tim")]:
    pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,%s,%s)", (uid, mail, json.dumps({"name": naam})), f=None)
    pg("insert into profiles (id, email, name, role, active) values (%s,%s,%s,'arbeider',true) on conflict (id) do update set role='arbeider', active=true", (uid, mail, naam), f=None)
MA = pg("select (date_trunc('week', current_date) + interval '7 days')::date::text")[0]   # maandag volgende week
plus = lambda n, d=None: pg("select (%s::date + %s)::text", (d or MA, n))[0]
wd = lambda d: pg("select extract(isodow from %s::date)::int", (d,))[0] < 6
D1 = plus(-1, pg("select current_date::text")[0])
while not wd(D1): D1 = plus(-1, D1)
D2 = plus(-1, D1)
while not wd(D2): D2 = plus(-1, D2)   # D2 < D1: de twee laatste werkdagen vóór vandaag
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Kasten plaatsen',%s,%s,%s,20,'todo')", (T1, P, W, MA, plus(2)), f=None)
pg("insert into taken (id, project_id, titel, start, eind, uren_gepland, status) values (%s,%s,'Plinten',%s,%s,6,'todo')", (T2, P, plus(3), plus(3)), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Afbraak',%s,%s,%s,16,'todo')", (T3, P, W, D2, D1), f=None)

# --- 1. databank ---
r = psql_file(REPO + "/sql/087_inzet_agenda.sql"); _l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 087 mag opnieuw uitgevoerd worden (2|≥87)", r.returncode == 0 and _l.startswith("2|") and int(_l.split("|")[-1]) >= 87, (r.stdout[-300:], r.stderr[-300:]))
pg("insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,8)", (T1, W, MA), f=None)
u0 = pg("select updated_at::text from inzet where taak_id=%s", (T1,))[0]
pg("update inzet set agenda_event_id='ev1', agenda_hash='h' where taak_id=%s", (T1,), f=None)
ok("agenda-id bewaren verandert updated_at niet", pg("select updated_at::text from inzet where taak_id=%s", (T1,))[0] == u0)
ok("arbeider kan zijn inzet (ook de agenda-id) niet wijzigen", fout(W, "update inzet set agenda_event_id='x' where taak_id=%s returning id", (T1,)) is not None or pg("select agenda_event_id from inzet where taak_id=%s", (T1,))[0] == "ev1")
pg("delete from inzet", f=None)
# laatste werkdag: 8 u gepland en 9 u gewerkt; de werkdag ervoor: 8 u gepland en niets ingegeven
pg("insert into inzet (taak_id, user_id, datum, uren) values (%s,%s,%s,8),(%s,%s,%s,8)", (T3, W, D1, T3, W, D2), f=None)
pg("insert into werk_uren (user_id, project_id, taak_id, datum, uren, status) values (%s,%s,%s,%s,9,'ingediend')", (W, P, T3, D1), f=None)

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
    p.evaluate(f"() => {{ S.view='uitvoering'; S.project=null; UV.week='{MA}'; UV.modus='werf'; render(); }}"); p.wait_for_timeout(500)
    ctrl = "\n".join(p.evaluate("() => uvControle().map(c => c.html.replace(/<[^>]+>/g, ''))"))
    ok("controlelijst: geplande dag van vorige week zonder ingave", "8 u gepland, niets ingegeven" in ctrl and ctrl.count("niets ingegeven") == 1, ctrl[:800])
    # --- weekbord per persoon ---
    p.locator('[data-uv="modus"][data-m="persoon"]').click(); p.wait_for_timeout(300)
    bak = p.locator(".uv-bak").inner_text()
    ok("weekbord: 'Nog in te plannen' met de taak van Sam en de taak zonder iemand", "Kasten plaatsen" in bak and "Plinten" in bak and "niemand" in bak, bak)
    ok("weekbord: elke dag van een arbeider is een doel", p.locator(f'[data-drop^="{W}|"]').count() == 5 and p.locator(f'[data-drop^="{W2}|"]').count() == 5)
    ok("weekbord: chips zijn sleepbaar", p.locator('.uv-bak [draggable="true"][data-sleep^="taak:"]').count() == 2 and p.locator(f'.uv-tabel [data-sleep="taak:{T1}"]').count() == 3)
    # slepen: Plinten (niemand) op woensdag van Tim
    p.locator(f'.uv-bak [data-sleep="taak:{T2}"]').drag_to(p.locator(f'[data-drop="{W2}|{plus(2)}"]'))
    ok("taak zonder iemand op een dag gesleept: naar Tim, 6 u, periode schuift mee", pwacht(p, lambda: pg("select user_id::text, datum::text, uren::float from inzet where taak_id=%s", (T2,), f="all") == [(W2, plus(2), 6.0)])
       and pwacht(p, lambda: pg("select assignee::text, start::text, eind::text from taken where id=%s", (T2,)) == (W2, plus(2), plus(3))), pg("select assignee::text, start::text, eind::text from taken where id=%s", (T2,)))
    # slepen: periode-chip van Kasten op maandag → 8 u op maandag
    p.wait_for_timeout(300)
    p.locator(f'.uv-tabel [data-sleep="taak:{T1}"]').nth(1).drag_to(p.locator(f'[data-drop="{W}|{MA}"]'))
    ok("periode-chip op een dag: 8 u ingepland (max. 8 u)", pwacht(p, lambda: pg("select datum::text, uren::float from inzet where taak_id=%s", (T1,), f="all") == [(MA, 8.0)]))
    p.wait_for_timeout(300)
    ok("weekbord: de taak verdwijnt uit 'Nog in te plannen'", pwacht(p, lambda: "Kasten plaatsen" not in p.locator(".uv-bak").inner_text()))
    # ingeplande dag verzetten naar donderdag (buiten de periode) → eind schuift mee
    iid = (pg("select id::text from inzet where taak_id=%s", (T1,)) or [""])[0]
    p.locator(f'[data-sleep="inzet:{iid}"]').drag_to(p.locator(f'[data-drop="{W}|{plus(3)}"]'))
    ok("ingeplande dag verzet naar donderdag; eind van de taak schuift mee", pwacht(p, lambda: pg("select datum::text from inzet where id=%s", (iid,))[0] == plus(3)) and pwacht(p, lambda: pg("select eind::text from taken where id=%s", (T1,))[0] == plus(3)))
    ok("agenda bijgewerkt na het slepen (uitvoeringsync)", pwacht(p, lambda: any(x.get("action") == "uitvoeringsync" and x.get("id") == T1 for x in gw.DRIVE_LOG), 8))
    # naar een andere arbeider (bevestigen)
    p.locator(f'[data-sleep="inzet:{iid}"]').drag_to(p.locator(f'[data-drop="{W2}|{plus(3)}"]'))
    ok("ingeplande dag naar Tim: de hele taak gaat mee", pwacht(p, lambda: pg("select assignee::text from taken where id=%s", (T1,))[0] == W2 and pg("select user_id::text from inzet where id=%s", (iid,))[0] == W2))
    p.screenshot(path=WORK + "/shots/t99-weekbord.png", full_page=True)
    # --- Projecten ---
    p.locator('[data-uv="modus"][data-m="projecten"]').click(); p.wait_for_timeout(300)
    tab = p.locator("main table").first.inner_text()
    ok("Projecten: per project gepland ↔ ingepland ↔ gewerkt", "Delta Daan" in tab and "Gepland" in tab and "Ingepland" in tab and "Gewerkt" in tab and "Afbraak" in tab, tab[:600])
    rij = p.locator("tr", has_text="Afbraak").inner_text()
    ok("Projecten: Afbraak 16 u gepland, 16 u ingepland, 9 u gewerkt, -7 u", "16 u" in rij and "9 u" in rij and "-7 u" in rij, rij)
    p.screenshot(path=WORK + "/shots/t99-projecten.png", full_page=True)
    # --- dagstaat Arbeiders: gepland ↔ gedaan ---
    html = p.evaluate(f"() => arbDagstaat(S.profiles['{W}'])")
    ok("dagstaat: kolom Gepland", "<th class=\"r\">Gepland</th>" in html)
    p.evaluate("() => { const d = document.createElement('div'); d.id = 'ds'; document.body.appendChild(d); }"); p.evaluate(f"() => document.getElementById('ds').innerHTML = arbDagstaat(S.profiles['{W}'])")
    rij = p.locator(f'#ds [data-dagstaat="{W}|{D1}"]').inner_text()
    ok("dagstaat: 8 u gepland tegenover 9 u gewerkt (+1 u)", "8 u" in rij and "9 u" in rij and "+1 u" in rij, rij)
    ok("geen JS-fouten", not [e for e in errs if "PE " in e], errs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
