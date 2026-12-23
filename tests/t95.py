"""1.95 — Werkdag van de arbeider (script 083): vennootschappen (BROS, BIGr), betaalwijzen, rijtijd, Mijn dag met
"Dag afsluiten" en kilometers, dagstaten en vennootschap per arbeider in het Planbord, en de agenda "BROS - uitvoeringen"
na een wijziging aan een taak van een arbeider. Enkel verzonnen testgegevens."""
import os, sys, re, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
W = "77777777-7777-7777-7777-777777777777"; W2 = "77777777-7777-7777-7777-777777777778"
T1 = "abababab-9500-0000-0000-000000000001"; T2 = "abababab-9500-0000-0000-000000000002"; T3 = "abababab-9500-0000-0000-000000000003"
for uid, mail, naam in [(W, "arbeider@test.local", "Sigma Sam"), (W2, "arbeider2@test.local", "Tau Tim")]:
    pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,%s,%s)", (uid, mail, json.dumps({"name": naam})), f=None)
    pg("insert into profiles (id, email, name, role, active) values (%s,%s,%s,'arbeider',true) on conflict (id) do update set role='arbeider', active=true", (uid, mail, naam), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Kast plaatsen',%s,current_date,current_date,8,'todo')", (T1, P, W), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Offerte nakijken',%s,current_date,current_date,2,'todo')", (T2, P, M), f=None)
pg("insert into taken (id, project_id, titel, assignee, start, eind, uren_gepland, status) values (%s,%s,'Plinten zetten',%s,current_date + 2,current_date + 3,6,'todo')", (T3, P, W), f=None)
foto = lambda uid: json.dumps([{"path": uid + "/t.jpg"}])

# --- 1. script en vennootschappen ---
ok("schemaversie 83", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 83)
r = psql_file(REPO + "/sql/083_werkdag.sql")
_l = (r.stdout.strip().splitlines() or [""])[-1]
ok("script 083 mag opnieuw uitgevoerd worden (2|2|8|≥83)", r.returncode == 0 and _l.startswith("2|2|8|") and int(_l.split("|")[-1]) >= 83, (r.stdout[-300:], r.stderr[-300:]))
ok("vennootschappen BROS en BIGr", pg("select string_agg(code || ':' || naam, ',' order by volgorde) from vennootschappen")[0] == "bros:BROS,bigr:BIGr")
ok("arbeider ziet de vennootschappen niet, het team wel", als(W, "select count(*) from vennootschappen")[0] == 0 and als(M, "select count(*) from vennootschappen")[0] == 2)
als(M, "update vennootschappen set yuki_inbox='x@test.local' where code='bigr'", f=None)
ok("medewerker kan de Yuki-inbox niet wijzigen", pg("select yuki_inbox from vennootschappen where code='bigr'")[0] == "")
ok("ongeldige Yuki-inbox geweigerd", fout(B, "update vennootschappen set yuki_inbox='geen-adres' where code='bigr'") is not None)
ok("beheer vult de Yuki-inbox in", fout(B, "update vennootschappen set yuki_inbox='inbox@test.local' where code='bigr'") is None and pg("select yuki_inbox from vennootschappen where code='bigr'")[0] == "inbox@test.local")
pg("update vennootschappen set yuki_inbox='' where code='bigr'", f=None)
ok("nieuwe profielen vallen onder BROS", pg("select vennootschap from profiles where id=%s", (W,))[0] == "bros")
ok("arbeider kan zijn vennootschap niet zelf wijzigen", "beheerder" in (fout(W, "update profiles set vennootschap='bigr' where id=%s", (W,)) or "") and "beheerder" in (fout(W, "update profiles set agenda_email='a@test.local' where id=%s", (W,)) or ""))
ok("medewerker kan de vennootschap niet wijzigen", fout(M, "update profiles set vennootschap='bigr' where id=%s", (W,)) is not None or pg("select vennootschap from profiles where id=%s", (W,))[0] == "bros")
ok("beheer zet de arbeider onder BIGr", fout(B, "update profiles set vennootschap='bigr' where id=%s", (W,)) is None and pg("select vennootschap from profiles where id=%s", (W,))[0] == "bigr")
ok("onbestaande vennootschap geweigerd", fout(B, "update profiles set vennootschap='xyz' where id=%s", (W,)) is not None)

# --- 2. betaalwijzen ---
ok("betaalwijze tankkaart → vennootschap BIGr vastgelegd", als(W, "select (kasticket_indienen(current_date, 50, 'tankkaart', %s::jsonb)).vennootschap", (foto(W),))[0] == "bigr")
ok("alle zeven betaalwijzen aanvaard", all(fout(W, "select kasticket_indienen(current_date - 1, 5, %s, %s::jsonb)", (b, foto(W))) is None for b in ["op_rekening", "overschrijving", "bankkaart", "kredietkaart", "kas", "prive"]))
ok("onbekende betaalwijze geweigerd", fout(W, "select kasticket_indienen(current_date, 5, 'cash', %s::jsonb)", (foto(W),)) is not None)
ok("oude 'kaart BROS' blijft werken (oude app in de cache)", fout(W, "select kasticket_indienen(current_date - 2, 5, 'bros_kaart', %s::jsonb)", (foto(W),)) is None)
ok("terugbetalen enkel bij privé", "privé" in (fout(B, "select kasticket_terugbetaald((select id from kastickets where betaald='tankkaart'))") or ""))
pg("delete from kastickets", f=None)

# --- 3. rijtijd ---
ok("rijtijd zonder project geweigerd", "project" in (fout(W, "select werk_uren_indienen(null, current_date, 1, '', null, null, null, false, null, 'rijtijd')") or ""))
ok("rijtijd: hooguit 12 uur", fout(W, "select werk_uren_indienen(null, current_date, 13, '', null, null, %s, false, null, 'rijtijd')", (P,)) is not None)
ok("onbekende soort geweigerd", fout(W, "select werk_uren_indienen(%s, current_date, 1, '', null, null, null, false, null, 'pauze')", (T1,)) is not None)
_r = als(W, "select (x).id::text, (x).soort, (x).taak_id, (x).project_id::text, (x).taak_klaar from (select werk_uren_indienen(%s, current_date, 0.75, 'depot naar werf', null, null, %s, true, null, 'rijtijd') x) s", (T1, P))
ok("rijtijd hoort bij het project, niet bij de taak", _r and _r[1:] == ("rijtijd", None, P, False), _r)
als(B, "select werk_uren_beoordeel(%s, true)", (_r[0],), f=None)
_u = pg("select u.notitie, u.uren::float, u.taak_id from werk_uren w join uren u on u.id = w.uren_id where w.id=%s", (_r[0],))
ok("goedgekeurde rijtijd in Uren met 'Rijtijd'", _u == ("Rijtijd depot naar werf", 0.75, None), _u)
ok("taak niet klaar door rijtijd", pg("select status from taken where id=%s", (T1,))[0] == "todo")
ok("oude handtekening van werk_uren_indienen is weg (geen dubbelzinnige aanroep)", pg("select count(*) from pg_proc where proname='werk_uren_indienen'")[0] == 1)
ok("uren zonder soort = werk (oude app)", als(W, "select (werk_uren_indienen(%s, current_date - 1, 2)).soort", (T1,))[0] == "werk")
pg("delete from werk_uren", f=None); pg("delete from uren where user_id=%s", (W,), f=None)

# --- 4. dag afsluiten ---
ok("afsluiten zonder uren en zonder reden geweigerd", "uren" in (fout(W, "select werkdag_afsluiten(current_date)") or ""))
als(W, "select werk_uren_indienen(%s, current_date, 7)", (T1,), f=None)
ok("afsluiten zonder uitgaven en zonder 'geen uitgaven' geweigerd", "uitgaven" in (fout(W, "select werkdag_afsluiten(current_date, 42)") or ""))
ok("kilometers boven 2000 geweigerd", fout(W, "select werkdag_afsluiten(current_date, 2500, '', '', true)") is not None)
ok("niet in de toekomst", fout(W, "select werkdag_afsluiten(current_date + 1, 1, '', 'verlof', true)") is not None)
ok("dag afgesloten met km en 'geen uitgaven'", fout(W, "select werkdag_afsluiten(current_date, 42.4, 'werf en terug', '', true)") is None
   and pg("select km::float, traject, geen_uitgaven, afgesloten_op is not null from werk_dagen where user_id=%s and datum=current_date", (W,)) == (42.4, "werf en terug", True, True))
ok("verlof: afsluiten zonder uren met een reden", fout(W, "select werkdag_afsluiten(current_date - 1, null, '', 'verlof', true)") is None)
ok("andere arbeider ziet de dag niet, het team wel", als(W2, "select count(*) from werk_dagen")[0] == 0 and als(M, "select count(*) from werk_dagen")[0] == 2 and als(W, "select count(*) from werk_dagen")[0] == 2)
ok("niemand schrijft rechtstreeks in werk_dagen", fout(W, "insert into werk_dagen (user_id, datum) values (%s, current_date - 3)", (W,)) is not None and fout(W, "update werk_dagen set km = 1") is not None)
ok("heropenen", fout(W, "select werkdag_heropenen(current_date)") is None and pg("select afgesloten_op from werk_dagen where user_id=%s and datum=current_date", (W,))[0] is None)
ok("medewerker kan geen dag afsluiten", fout(M, "select werkdag_afsluiten(current_date, 1, '', 'x', true)") is not None)
pg("delete from werk_dagen", f=None); pg("delete from werk_uren", f=None)

# --- 5. agenda-kolommen op taken ---
ok("taken: uitvoering_event_id en uitvoering_hash", pg("select count(*) from information_schema.columns where table_name='taken' and column_name in ('uitvoering_event_id','uitvoering_hash')")[0] == 2)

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
    w, werrs = nieuwe_pagina(b, 390, 844); login(w, "arbeider@test.local", "/app/arbeider/")
    mt = w.locator("main").inner_text()
    ok("werkportaal opent op Mijn dag met de taak van vandaag", w.locator('nav.tabs [data-tab="dag"].on').count() == 1 and "Mijn dag" in mt and "Kast plaatsen" in mt and "Plinten zetten" not in mt, mt[:300])
    ok("tabs: Mijn dag, Taken, Uren, Uitgaven, Projecten", [x.strip() for x in w.locator("nav.tabs button").all_inner_texts()] == ["Mijn dag", "Taken", "Uren", "Uitgaven", "Projecten"], w.locator("nav.tabs button").all_inner_texts())
    # uren via de taak
    w.locator(f'[data-act="uren-voor"][data-id="{T1}"]').click(); w.wait_for_timeout(200)
    ok("urenformulier op de dag van Mijn dag", w.locator('form[data-uren] input[name="datum"]').input_value() == pg("select current_date::text")[0])
    w.fill('form[data-uren] input[name="uren"]', "6,5"); w.locator('form[data-uren] button[type="submit"]').click()
    ok("uren ingediend (6,5 u werk)", pwacht(w, lambda: pg("select uren::float, soort from werk_uren where user_id=%s and taak_id=%s", (W, T1)) == (6.5, "werk")))
    # rijtijd
    w.locator('[data-act="uren-voor"][data-id="rij"]').click(); w.wait_for_timeout(200)
    ok("rijtijd: project van de taak van vandaag staat al gekozen", w.locator('form[data-soort="rijtijd"] select[name="project"]').input_value() == P)
    ok("rijtijd: geen van/tot en geen 'taak klaar'", w.locator('form[data-soort="rijtijd"] input[name="van"]').count() == 0 and w.locator('form[data-soort="rijtijd"] input[name="klaar"]').count() == 0)
    w.fill('form[data-soort="rijtijd"] input[name="uren"]', "0,5"); w.fill('form[data-soort="rijtijd"] input[name="opmerking"]', "depot naar werf"); w.locator('form[data-soort="rijtijd"] button[type="submit"]').click()
    ok("rijtijd ingediend (0,5 u, project, geen taak)", pwacht(w, lambda: pg("select uren::float, project_id::text, taak_id from werk_uren where user_id=%s and soort='rijtijd'", (W,)) == (0.5, P, None)))
    w.wait_for_timeout(300); mt = w.locator("main").inner_text()
    ok("Mijn dag: uren en rijtijd met totalen", "UREN · 6,5 U" in mt.upper() and "RIJTIJD · 0,5 U" in mt.upper() and "Rijtijd" in mt, mt[:600])
    # uitgave met foto en betaalwijze
    w.locator('main [data-act="ticket-nieuw"]').click(); w.wait_for_timeout(200)
    ok("uitgave: zeven betaalwijzen", [x.get_attribute("value") for x in w.locator('#ticketForm input[name="betaald"]').all()] == ["op_rekening", "overschrijving", "bankkaart", "kredietkaart", "tankkaart", "kas", "prive"])
    ok("uitgave: datum = de dag van Mijn dag (verborgen)", w.locator('#ticketForm input[name="datum"][type="hidden"]').input_value() == pg("select current_date::text")[0])
    w.set_input_files('#ticketForm input[name="foto"]', WORK + "/img/render1.jpg"); w.fill('#ticketForm input[name="bedrag"]', "61,20"); w.fill('#ticketForm input[name="winkel"]', "Tankstation Test")
    w.check('#ticketForm input[name="betaald"][value="tankkaart"]'); w.locator('#ticketForm button[type="submit"]').click()
    ok("uitgave ingediend (tankkaart, BIGr, project van vandaag)", pwacht(w, lambda: pg("select bedrag::float, betaald, vennootschap, project_id::text from kastickets where user_id=%s", (W,)) == (61.2, "tankkaart", "bigr", P)))
    w.wait_for_timeout(400)
    ok("Mijn dag: uitgave met betaalwijze", "Tankkaart" in w.locator("main").inner_text() and "UITGAVEN · 1" in w.locator("main").inner_text().upper())
    ok("geen vinkje 'geen uitgaven' als er een uitgave is", w.locator('#dagForm input[name="geen"]').count() == 0)
    # dag afsluiten
    w.fill('#dagForm input[name="km"]', "42"); w.fill('#dagForm input[name="traject"]', "thuis → werf → thuis"); w.locator('#dagForm button[type="submit"]').click()
    ok("dag afgesloten met 42 km", pwacht(w, lambda: pg("select km::float, traject, afgesloten_op is not null from werk_dagen where user_id=%s and datum=current_date", (W,)) == (42.0, "thuis → werf → thuis", True)))
    w.wait_for_timeout(300)
    ok("Mijn dag: 'Dag afgesloten' en geen formulier meer", "Dag afgesloten" in w.locator("main").inner_text() and w.locator("#dagForm").count() == 0)
    w.screenshot(path=WORK + "/shots/t95-mijn-dag.png", full_page=True)
    w.locator('[data-act="dag-heropen"]').click()
    ok("heropenen", pwacht(w, lambda: pg("select afgesloten_op from werk_dagen where user_id=%s and datum=current_date", (W,))[0] is None) and pwacht(w, lambda: w.locator("#dagForm").count() == 1))
    w.locator('#dagForm button[type="submit"]').click()
    ok("opnieuw afgesloten (km blijven staan)", pwacht(w, lambda: pg("select km::float, afgesloten_op is not null from werk_dagen where user_id=%s and datum=current_date", (W,)) == (42.0, True)))
    # een open dag van gisteren
    als(W, "select werk_uren_indienen(%s, current_date - 1, 3)", (T1,), f=None)
    w.locator('[data-act="vernieuw"]').click(); w.wait_for_timeout(1200)
    ok("open dag van gisteren: melding en teller op Mijn dag", "Nog niet afgesloten" in w.locator("main").inner_text() and w.locator('nav.tabs [data-tab="dag"] .badge').inner_text() == "1")
    w.locator('main .notice [data-act="dag"]').first.click(); w.wait_for_timeout(300)
    gisteren = pg("select (current_date - 1)::text")[0]
    ok("klik op de dag → Mijn dag van gisteren", w.locator("#dagKies").input_value() == gisteren and "3 u" in w.locator("main").inner_text() and w.locator('#dagForm input[name="geen"]').count() == 1)
    w.check('#dagForm input[name="geen"]'); w.locator('#dagForm button[type="submit"]').click()
    ok("gisteren afgesloten zonder uitgaven", pwacht(w, lambda: pg("select geen_uitgaven from werk_dagen where user_id=%s and datum=current_date - 1", (W,)) == (True,)))
    w.locator('nav.tabs [data-tab="tickets"]').click(); w.wait_for_timeout(300)
    ok("tab Uitgaven", "Uitgaven" in w.locator("main h1").inner_text() and "Tankkaart" in w.locator("main").inner_text())
    w.locator('nav.tabs [data-tab="taken"]').click(); w.wait_for_timeout(300)
    ok("Taken: verwijzing naar Mijn dag en de agenda", "BROS - uitvoeringen" in w.locator("main").inner_text())
    ok("werkportaal: geen meetstaat of facturatie", not re.search(r"Meetstaat|Facturatie|Vordering", w.locator("body").inner_text()))
    # --- Planbord ---
    p, errs = nieuwe_pagina(b, 1440, 950); login(p, "beheer@test.local")
    p.evaluate("() => { S.view='arbeiders'; S.project=null; render(); }"); p.wait_for_timeout(600)
    mt = p.locator("main").inner_text()
    ok("Arbeiders: dagstaten met km en afgesloten", "Dagstaten" in mt and "42 km" in mt and "afgesloten" in mt, mt[:900])
    rij = p.locator(f'tr[data-dagstaat="{W}|{pg("select current_date::text")[0]}"]').inner_text() if p.locator(f'tr[data-dagstaat="{W}|{pg("select current_date::text")[0]}"]').count() else ""
    ok("dagstaat van vandaag: 6,5 u werk, 0,5 u rijtijd, 61,20 uitgaven", "6,5 u" in rij and "0,5 u" in rij and "61,20" in rij and "42 km" in rij, rij)
    ok("uren ter goedkeuring: rijtijd herkenbaar", p.locator('[data-wu-uren]').count() >= 3 and "rijtijd" in mt)
    ok("ticket: tankkaart BIGr", "tankkaart BIGr" in mt, mt[:1200])
    ok("BIGr zonder inbox: waarschuwing", "vul de inbox in" in mt)
    # vennootschap en agenda-adres per arbeider
    p.select_option(f'[data-arb-vn="{W}"]', "bros")
    ok("vennootschap per arbeider wijzigen", pwacht(p, lambda: pg("select vennootschap from profiles where id=%s", (W,))[0] == "bros"))
    p.fill(f'[data-arb-agenda="{W}"]', "Sam.Agenda@Test.local"); p.locator(f'[data-arb-agenda="{W}"]').dispatch_event("change")
    ok("agenda-adres bewaard (kleine letters)", pwacht(p, lambda: pg("select agenda_email from profiles where id=%s", (W,))[0] == "sam.agenda@test.local"))
    p.fill('[data-arb-inbox="bigr"]', "inbox@test.local"); p.locator('[data-arb-inbox="bigr"]').dispatch_event("change")
    ok("Yuki-inbox van BIGr bewaard", pwacht(p, lambda: pg("select yuki_inbox from vennootschappen where code='bigr'")[0] == "inbox@test.local"))
    # agenda: knop en meteen na een wijziging aan een taak van een arbeider
    n0 = len(gw.DRIVE_LOG)
    p.locator('[data-arb="agenda-sync"]').click()
    ok("Agenda nu bijwerken → uitvoeringsync (alles)", pwacht(p, lambda: any(x.get("action") == "uitvoeringsync" and not x.get("id") for x in gw.DRIVE_LOG[n0:])))
    n0 = len(gw.DRIVE_LOG)
    p.evaluate(f"() => dbUpdate('taken', '{T3}', {{ start: '{pg('select (current_date + 4)::text')[0]}' }})")
    ok("taak van een arbeider verplaatst → uitvoeringsync met die taak", pwacht(p, lambda: any(x.get("action") == "uitvoeringsync" and x.get("id") == T3 for x in gw.DRIVE_LOG[n0:]), 8))
    n0 = len(gw.DRIVE_LOG)
    p.evaluate(f"() => dbUpdate('taken', '{T2}', {{ titel: 'Offerte nakijken (2)' }})"); p.wait_for_timeout(3000)
    ok("taak van een medewerker → geen agenda-actie", not any(x.get("action") == "uitvoeringsync" for x in gw.DRIVE_LOG[n0:]))
    p.evaluate(f"() => dbUpdate('taken', '{T3}', {{ notitie: '' }})"); p.wait_for_timeout(3000)
    ok("geen echte wijziging → geen agenda-actie", not any(x.get("action") == "uitvoeringsync" for x in gw.DRIVE_LOG[n0:]))
    pg("update taken set uitvoering_event_id='ev-test@google.com' where id=%s", (T3,), f=None); p.evaluate("async () => { await refetch('taken'); }"); p.wait_for_timeout(300)
    n0 = len(gw.DRIVE_LOG)
    p.evaluate(f"() => dbDelete('taken', '{T3}')")
    ok("taak van een arbeider verwijderd → uitvoeringsync met het agenda-item", pwacht(p, lambda: any(x.get("action") == "uitvoeringsync" and x.get("id") == T3 and x.get("event") == "ev-test@google.com" for x in gw.DRIVE_LOG[n0:]), 10))
    p.evaluate("() => { S.view='arbeiders'; render(); }"); p.wait_for_timeout(300)
    p.screenshot(path=WORK + "/shots/t95-arbeiders.png", full_page=True)
    # goedkeuren van rijtijd in het Planbord
    rid = pg("select id::text from werk_uren where soort='rijtijd'")[0]
    p.locator(f'[data-arb="uren-ok"][data-id="{rid}"]').click()
    ok("rijtijd goedgekeurd in het Planbord → Uren 'Rijtijd …'", pwacht(p, lambda: pg("select u.notitie from werk_uren w join uren u on u.id = w.uren_id where w.id=%s", (rid,)) == ("Rijtijd depot naar werf",)))
    ok("geen JS-fouten (werkportaal, Planbord)", not [e for e in werrs + errs if "PE " in e], werrs + errs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
