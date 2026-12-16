"""1.87 — het traject na de oplevering (script 076). Enkel verzonnen testgegevens.
  databank: fasen Oplevering/Waarborgtermijn, status voorlopig na het ondertekende PV, restpunten → waarborgtermijn (fase schuift mee),
            nagekomen punt, definitief → opgeleverd (en terug), bestaande dossiers bij het uitvoeren, tevredenheid (rechten, regels)
  Planbord: oplevering inplannen als afspraak (klant aangevinkt), het traject (4 stappen), statuslabel, financiële afsluiting,
            beslissen als de termijn verstreken is, tevredenheid in Naservice, Projecten toont voorlopig opgeleverd
  klantenportaal: status, tevredenheidsvraag met sterren en reviewknop (en in het Engels)"""
import os, sys, json, datetime; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw, re
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
CA = "cccccccc-8700-0000-0000-00000000000a"
P2, P3 = "aaaaaaaa-8700-0000-0000-000000000002", "aaaaaaaa-8700-0000-0000-000000000003"
VANDAAG = pg("select (now() at time zone 'Europe/Brussels')::date::text")[0]
import io, base64
try:
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (300, 100), "white"); ImageDraw.Draw(im).line([(10, 80), (90, 20), (180, 70), (290, 15)], fill="black", width=4)
    bio = io.BytesIO(); im.save(bio, "PNG"); PNG = "data:image/png;base64," + base64.b64encode(bio.getvalue()).decode()
except ImportError: PNG = "data:image/png;base64," + "A" * 400
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CA, A), f=None)
pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'aannemer')", (P, CA), f=None)
for pid, nr, st in [(P2, "260202", "lopend"), (P3, "260203", "afgerond")]:
    pg("""insert into projecten (id, klant, naam, nummer, adres, postcode, gemeente, status, lead, btw_tarief, start) values (%s,'Tau Tim','Renovatie',%s,'Teststraat 12','2018','Antwerpen',%s,%s,6,'2026-01-05')""", (pid, nr, st, M), f=None)
pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'bouwheer')", (P2, CK), f=None)
def proj(pid=P): return pg("select status, fase_nr, restpunten_af_op::text, (select naam from fasen f where f.nr = p.fase_nr) from projecten p where id=%s", (pid,))
FO = pg("select nr from fasen where naam='Oplevering'")[0]; FW = pg("select nr from fasen where naam='Waarborgtermijn'")[0]

# ====================== databank ======================
r = psql_file(REPO + "/sql/076_oplevering_traject.sql")
ok("script 076: schemaversie 76 en opnieuw uitvoerbaar", r.returncode == 0 and re.search(r"2\|1\|(7[6-9]|[89][0-9])", r.stdout), (r.stdout[-200:], r.stderr[-400:]))
ok("fasen Oplevering en Waarborgtermijn achteraan, met standaardtaken (oplevering ter plaatse = afspraak op de werf)", FW == FO + 1 and FO > 14
   and pg("select array_agg(afspraak order by volgorde) from standaardtaken where fase_nr=%s", (FO,))[0] == ["werf", None, None] and pg("select count(*) from standaardtaken where fase_nr=%s", (FW,))[0] == 2)
pg("update projecten set status='lopend', fase_nr=14 where id=%s", (P,), f=None)
O = als(M, "insert into opleveringen (project_id, datum, aanwezigen, besluit) values (%s, current_date, '[{\"naam\":\"Delta Daan\",\"hoedanigheid\":\"opdrachtgever\"}]', 'met') returning id::text", (P,))[0]
V1 = als(M, "insert into vaststellingen (project_id, oplevering_id, titel, ruimte, contact_id, deadline) values (%s,%s,'Kras werkblad','Keuken',%s,current_date+10) returning id::text", (P, O, CA))[0]
V2 = als(M, "insert into vaststellingen (project_id, oplevering_id, titel, ruimte) values (%s,%s,'Plint loszittend','Living') returning id::text", (P, O))[0]
ok("tevredenheid kan nog niet vóór de oplevering", "afgewerkt" in (fout(K, "select klant_tevredenheid_geef(%s,5,5,5,'')", (P,)) or ""))
als(M, "select oplevering_ondertekenen(%s,'scherm',%s::jsonb,%s::jsonb,'{}'::jsonb,'')", (O, json.dumps({"naam": "Delta Daan", "hoedanigheid": "opdrachtgever", "png": PNG}), json.dumps({"naam": "Noa", "hoedanigheid": "projectleider", "png": PNG})), f=None)
ok("PV met opmerkingen ondertekend → status Voorlopig opgeleverd, fase Oplevering, restpunten open", proj() == ("voorlopig", FO, None, "Oplevering"), proj())
ok("fase-log: waarom de fase opschoof", pg("select reden from fase_log where project_id=%s order by op desc limit 1", (P,))[0].startswith("voorlopig opgeleverd op"))
ok("2 open restpunten; de klant ziet nog geen datum", pg("select opl_open_restpunten(%s)", (P,))[0] == 2 and als(K, "select restpunten_af_op from klant_oplevering where project_id=%s", (P,)) == (None,))
als(M, "select opleverpunt_beslis(%s,true,'')", (V1,), f=None)
ok("één punt afgewerkt → nog restpunten", proj()[2] is None)
als(M, "select opleverpunt_beslis(%s,true,'')", (V2,), f=None)
ok("alle punten afgewerkt → restpunten afgewerkt vandaag, fase Waarborgtermijn (status blijft voorlopig)", proj() == ("voorlopig", FW, VANDAAG, "Waarborgtermijn"), proj())
ok("de klant ziet de datum (voor de tevredenheidsvraag)", als(K, "select restpunten_af_op::text from klant_oplevering where project_id=%s", (P,)) == (VANDAAG,))
VA = als(M, "insert into vaststellingen (project_id, oplevering_id, titel, aanvulling) values (%s,%s,'Nagekomen: lamp',1) returning id::text", (P, O))[0]
ok("een nagekomen punt (aanvulling) → weer restpunten", proj()[2] is None, proj())
als(M, "delete from vaststellingen where id=%s", (VA,), f=None)
ok("nagekomen punt weg → restpunten weer afgewerkt", proj()[2] == VANDAAG, proj())
pg("update projecten set definitief_opgeleverd_op=current_date, definitief_automatisch=true where id=%s", (P,), f=None)
ok("definitief opgeleverd → status Opgeleverd (afgerond)", proj()[0] == "afgerond")
pg("update projecten set definitief_opgeleverd_op=null, definitief_automatisch=false where id=%s", (P,), f=None)
ok("definitief ongedaan (zonder pv) → terug Voorlopig opgeleverd", proj()[0] == "voorlopig")
pg("update projecten set definitief_wacht_op=now() where id=%s", (P,), f=None)
pg("update projecten set oplevering_termijn_maanden=18 where id=%s", (P,), f=None)
ok("termijn verlengd → de melding 'beslissen' kan opnieuw (wacht leeg)", pg("select definitief_wacht_op from projecten where id=%s", (P,))[0] is None)
pg("update projecten set oplevering_termijn_maanden=12 where id=%s", (P,), f=None)
# zelf aangevinkt in Naservice (zonder oplevermodule): meteen waarborgtermijn
als(B, "update projecten set voorlopig_opgeleverd_op=current_date - 3 where id=%s", (P2,), f=None)
ok("voorlopig aangevinkt in Naservice (geen punten) → Voorlopig opgeleverd, meteen waarborgtermijn", proj(P2)[0] == "voorlopig" and proj(P2)[2] == VANDAAG and proj(P2)[3] == "Waarborgtermijn", proj(P2))
als(B, "update projecten set voorlopig_opgeleverd_op=null where id=%s", (P2,), f=None)
ok("voorlopige oplevering uitgevinkt → terug Lopend, restpunten leeg", proj(P2)[0] == "lopend" and proj(P2)[2] is None, proj(P2))
# bestaand dossier dat al op 'afgerond' stond tijdens de naservice: bij het uitvoeren van het script → voorlopig, zonder mails
pg("update projecten set voorlopig_opgeleverd_op='2026-03-01' where id=%s", (P3,), f=None)
ok("(een afgerond project blijft afgerond als je achteraf de voorlopige oplevering invult)", proj(P3)[0] == "afgerond")
pg("update projecten set aannemers_voorlopig_op=null, fin_check_op=null where id=%s", (P3,), f=None)
psql_file(REPO + "/sql/076_oplevering_traject.sql")
ok("script opnieuw: bestaand dossier in naservice → Voorlopig opgeleverd, als al gemeld gemarkeerd (geen golf mails)", pg("select status, fin_check_op is not null, aannemers_voorlopig_op is not null from projecten where id=%s", (P3,)) == ("voorlopig", True, True))

# ====================== Planbord ======================
pg("update instellingen set value = value || '{\"review_url\":\"https://g.page/r/test/review\"}'::jsonb where key='portaal'", f=None)
start_postgrest(); poort(); zetapp()
from playwright.sync_api import sync_playwright
def pwacht(pagina, fn, t=15.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
def naar(pagina, pid, tab):
    pagina.evaluate(f"() => {{ S.view='projecten'; S.project='{pid}'; S.ptab='{tab}'; render(); }}"); pagina.wait_for_timeout(500)
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1500, 1000)
    login(p, "beheer@test.local")
    naar(p, P2, "oplevering")
    ok("Planbord: Oplevering › knop 'Oplevering inplannen'", p.locator(f'[data-opafs="{P2}"]').count() == 1, p.locator("main").inner_text()[:600])
    p.locator(f'[data-opafs="{P2}"]').click(); p.wait_for_timeout(400)
    ok("formulier: afspraak op de werf aan, klant aangevinkt, fase Oplevering", p.locator('input[name="afs_aan"]').is_checked() and p.locator(f'input[name="afs_c"][value="{CK}"]').is_checked()
       and p.locator("#t_fase").input_value() == str(FO) and p.locator("#t_titel").input_value() == "Oplevering ter plaatse")
    dag = (datetime.date.today() + datetime.timedelta(days=9)).isoformat()
    p.fill("#t_start", dag); p.fill("#afs_van", "10:00"); p.locator('#mform button[type=submit]').click()
    pwacht(p, lambda: pg("select count(*) from taken where project_id=%s and afspraak='werf'", (P2,))[0] == 1)
    ok("afspraak bewaard: op de werf, datum, klant als deelnemer", pg("select afspraak, start::text, %s = any(afspraak_contacten), fase_nr from taken where project_id=%s and afspraak='werf'", (CK, P2)) == ("werf", dag, True, FO))
    pwacht(p, lambda: "Oplevering ter plaatse:" in p.locator("main").inner_text())
    ok("het traject toont de geplande oplevering met de knop 'Afspraak wijzigen'", "Afspraak wijzigen" in p.locator("main").inner_text())
    naar(p, P, "oplevering")
    mt = p.locator("main").inner_text()
    ok("voorlopig opgeleverd: de 4 stappen (restpunten afgewerkt, waarborgtermijn tot …)", "Voorlopig opgeleverd" in mt and "alles afgewerkt op" in mt and "Waarborgtermijn" in mt and "nog " in mt and "stilzwijgend na de termijn" in mt, mt[:900])
    ok("statusknop: Voorlopig opgeleverd · waarborgtermijn tot …", p.locator(f'.pst-knop[data-pid="{P}"]').count() >= 1 and "waarborgtermijn tot" in p.locator(f'.pst-knop[data-pid="{P}"]').first.inner_text(), p.locator(".pst-knop").all_inner_texts()[:3])
    naar(p, P, "facturatie")
    mt = p.locator("main").inner_text().replace(" ", " ")
    ok("Facturatie: financiële afsluiting met per factuur op tijd / te laat / open", "Financiële afsluiting" in mt and "nog op te volgen" in mt and "over vervaldag" in mt and "op tijd" in mt and "Nog te ontvangen" in mt, mt[:1500])
    pg("update projecten set definitief_wacht_op=now() where id=%s", (P,), f=None)
    p.evaluate(f"async () => {{ const {{ data }} = await sb.from('projecten').select('*').eq('id', '{P}'); S.projecten['{P}'] = data[0]; render(); }}"); p.wait_for_timeout(300)
    naar(p, P, "naservice")
    ok("Naservice: termijn verstreken met open punten → beslissen (definitief opleveren of verlengen)", "De termijn is verstreken" in p.locator("main").inner_text() and p.locator(f'[data-ns="definitief"][data-pid="{P}"]').count() >= 1)
    p.evaluate("() => { S.view='projecten'; S.project=null; S.projZicht=null; try { localStorage.removeItem('bros.proj.zicht'); } catch (e) {} render(); }"); p.wait_for_timeout(400)
    ok("Projecten toont standaard ook 'Voorlopig opgeleverd'", "Delta Daan" in p.locator("main").inner_text() and "Voorlopig opgeleverd" in p.locator("main").inner_text())
    ok("Planbord: geen fouten in de console", not [e for e in errs if "PE " in e], errs[:5])

    # ====================== klantenportaal ======================
    k, kerrs = nieuwe_pagina(b, 1300, 950); login(k, "klant@x.be", "/app/klant/")
    k.evaluate(f"() => {{ S.project='{P}'; S.tab='welkom'; render(); }}"); k.wait_for_timeout(500)
    kt = k.locator("main").inner_text()
    ok("portaal: 'Hoe tevreden ben je?' na het afwerken van de punten", "Hoe tevreden ben je?" in kt, kt[:800])
    k.locator('#tv_form button[type=submit]').click(); k.wait_for_timeout(300)
    ok("zonder score bij Algemeen → niet verstuurd", pg("select count(*) from klant_tevredenheid")[0] == 0)
    k.locator('.tv-sterren').nth(0).locator('label[title="5/5"]').click(); k.locator('.tv-sterren').nth(1).locator('label[title="4/5"]').click(); k.locator('.tv-sterren').nth(2).locator('label[title="5/5"]').click()
    k.fill("#tv_opm", "Mooi werk, vlotte opvolging."); k.locator('#tv_form button[type=submit]').click()
    pwacht(k, lambda: "Dank je wel!" in k.locator("main").inner_text())
    ok("tevredenheid bewaard (5/4/5 + opmerking, met naam)", pg("select totaal, communicatie, afwerking, opmerking, naam <> '' from klant_tevredenheid where project_id=%s", (P,)) == (5, 4, 5, "Mooi werk, vlotte opvolging.", True))
    ok("tevreden + reviewlink → knop 'Schrijf een review'", k.locator('[data-tv="review"]').count() == 1 and k.locator('[data-tv="review"]').get_attribute("href") == "https://g.page/r/test/review")
    k.evaluate("() => { document.querySelector('[data-tv=\"review\"]').removeAttribute('href'); }"); k.locator('[data-tv="review"]').click()
    ok("klik op de review wordt bijgehouden", pwacht(k, lambda: pg("select review_klik is not null from klant_tevredenheid where project_id=%s", (P,))[0]))
    k.evaluate("() => { S.tvBedankt = null; render(); }"); k.wait_for_timeout(300)
    ok("daarna verdwijnt de vraag", "Hoe tevreden ben je?" not in k.locator("main").inner_text())
    k.evaluate("() => { zetTaal('en'); S.tab='welkom'; render(); }"); k.wait_for_timeout(400)
    ok("portaal in het Engels: status 'Provisionally handed over' in de planning", "Provisionally handed over" in k.locator("body").inner_text() or "Warranty period" in k.locator("body").inner_text(), k.locator("main").inner_text()[:500])
    ok("portaal: geen fouten in de console", not [e for e in kerrs if "PE " in e], kerrs[:5])
    # Naservice toont de tevredenheid (na ophalen)
    p.evaluate("async () => { await refetch('klant_tevredenheid'); }"); naar(p, P, "naservice")
    ok("Planbord › Naservice: tevredenheid met sterren en opmerking", "Tevredenheid van de klant" in p.locator("main").inner_text() and "Mooi werk" in p.locator("main").inner_text())
    b.close()
# rechten tevredenheid
ok("klant ziet enkel zijn eigen antwoord (view), niet de tabel", als(K, "select count(*) from klant_mijn_tevredenheid")[0] == 1 and als(K, "select count(*) from klant_tevredenheid")[0] == 0)
ok("aannemer ziet niets; medewerker wel", als(A, "select count(*) from klant_mijn_tevredenheid")[0] == 0 and als(A, "select count(*) from klant_tevredenheid")[0] == 0 and als(M, "select count(*) from klant_tevredenheid")[0] == 1)
ok("een tweede keer invullen past het antwoord aan (en meldt opnieuw)", als(K, "select klant_tevredenheid_geef(%s,3,3,3,'toch')", (P,)) is not None and pg("select count(*), max(totaal), bool_and(gemeld_op is null) from klant_tevredenheid")  == (1, 3, True))
ok("een klant kan niet invullen voor een ander project", "Geen toegang" in (fout(K, "select klant_tevredenheid_geef(%s,5,5,5,'')", (P3,)) or ""))
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
