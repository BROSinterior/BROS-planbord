"""1.85 — voorlopige oplevering (script 074): de zes scenario's uit de opdracht, plus offline rondgang, aanvulling, logboek,
vaste documenten en rechten (klant, aannemer). Enkel verzonnen testgegevens.
  1. zonder opmerkingen en zonder betaling (UI, ondertekenen op het scherm)
  2. met opmerkingen zonder inhouding (databank + "PV-document maken" in het Planbord, aannemer ziet enkel zijn punt)
  3. saldo € 15.000 met € 1.200 inhouding op 2 punten (UI, offline punt, goedkeuring op afstand in het klantenportaal, bevestiging)
  4. uitgesteld en daarna hervat (UI)
  5. aannemer meldt klaar → BROS zet terug → aannemer opnieuw → afgesloten
  6. na het ondertekenen een punt afgewerkt + extra foto → het originele PV blijft byte voor byte gelijk"""
import os, sys, io, re, json, base64, hashlib, uuid; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import gw
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:900]
CA, CB = "cccccccc-8500-0000-0000-00000000000a", "cccccccc-8500-0000-0000-00000000000b"
B2 = "44444444-8500-0000-0000-000000000002"
P2, P3, P4 = [f"aaaaaaaa-8500-0000-0000-00000000000{i}" for i in (2, 3, 4)]
pg("update projecten set drive_folder_id='fldTest' where id=%s", (P,), f=None)
for pid, nr, adres in [(P2, "260102", "Proefweg 2"), (P3, "260103", "Proefweg 3"), (P4, "260104", "Proefweg 4")]:
    pg("""insert into projecten (id, klant, naam, nummer, adres, postcode, gemeente, status, lead, btw_tarief, start, drive_folder_id)
          values (%s,'Delta Daan','Renovatie woning',%s,%s,'2018','Antwerpen','lopend',%s,6,'2026-09-01','fldTest')""", (pid, nr, adres, M), f=None)
    pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'bouwheer')", (pid, CK), f=None)
pg("insert into auth.users (id, email, raw_user_meta_data) values (%s,'aan2@x.be','{}') on conflict do nothing", (B2,), f=None)
pg("insert into profiles (id, email, name, role, active) values (%s,'aan2@x.be','Sigma Sam','aannemer',true) on conflict (id) do nothing", (B2,), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CA, A), f=None)
pg("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Sigma Sam','aan2@x.be',%s)", (CB, B2), f=None)
for pid in (P, P2, P3, P4):
    pg("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'aannemer'),(%s,%s,'aannemer')", (pid, CA, pid, CB), f=None)
ok("script 074: schemaversie 74", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 74)
r = psql_file(REPO + "/sql/074_oplevering.sql")
ok("script 074 mag opnieuw uitgevoerd worden", r.returncode == 0 and re.search(r"3\|5\|4\|(7[4-9]|[89][0-9])", r.stdout), (r.stdout[-300:], r.stderr[-600:]))
try:
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (300, 100), "white"); ImageDraw.Draw(im).line([(10, 80), (90, 20), (180, 70), (290, 15)], fill="black", width=4)
    bio = io.BytesIO(); im.save(bio, "PNG"); PNG = "data:image/png;base64," + base64.b64encode(bio.getvalue()).decode()
except ImportError: PNG = "data:image/png;base64," + "A" * 400
def pdf_tekst(b):
    from pypdf import PdfReader
    rd = PdfReader(io.BytesIO(b)); return len(rd.pages), "\n".join((pg_.extract_text() or "") for pg_ in rd.pages)
def doc_van(oid, soort="pv", nr=0):
    return pg("select id::text, pad, sha256, grootte, inhoud_sha, drive_id, gemaild_op from oplevering_documenten where oplevering_id=%s and soort=%s and nr=%s", (oid, soort, nr))
def bytes_van(pad): return gw.OPSLAG.get("opleveringen/" + pad)
def pgfout(sql, args=()):   # als eigenaar van de databank (zoals de SQL-editor): ook dan geen uitzondering op de vaste documenten
    try: pg(sql, args, f=None); return ""
    except psycopg.Error as e: return e.diag.message_primary or str(e)
FOTO = lambda pid, vid, n: [{"path": f"{pid}/{vid}/{n}.jpg", "url": f"https://test.supabase.co/storage/v1/object/public/werf/{pid}/{vid}/{n}.jpg", "w": 10, "h": 10}]

# ====================== databank: rechten en regels (scenario 2 en 5 zonder UI) ======================
O2 = als(M, "insert into opleveringen (project_id, datum, aanwezigen) values (%s, current_date, '[{\"naam\":\"Delta Daan\",\"hoedanigheid\":\"opdrachtgever\"}]') returning id::text", (P2,))[0]
ok("nieuwe oplevering = concept O1, aannemer en klant zien niets", pg("select nr, status from opleveringen where id=%s", (O2,)) == (1, "concept")
   and als(A, "select count(*) from opleveringen")[0] == 0 and als(K, "select count(*) from klant_opleveringen")[0] == 0)
ok("een nieuwe oplevering kan niet meteen ondertekend binnenkomen", "concept" in (fout(M, "insert into opleveringen (project_id, status) values (%s,'getekend')", (P2,)) or ""))
V21 = als(M, "insert into vaststellingen (project_id, oplevering_id, titel, omschrijving, ruimte, contact_id, deadline) values (%s,%s,'Kras werkblad','Werkblad bijwerken','Keuken',%s,current_date+14) returning id::text", (P2, O2, CA))[0]
V22 = als(M, "insert into vaststellingen (project_id, oplevering_id, titel, omschrijving, ruimte) values (%s,%s,'Plint loszittend','Plint opnieuw kleven','Living') returning id::text", (P2, O2))[0]
ok("punten krijgen een nummer per oplevering (1, 2), zichtbaar voor de klant", pg("select array_agg(opl_nr order by opl_nr), bool_and(klant_zichtbaar) from vaststellingen where oplevering_id=%s", (O2,)) == ([1, 2], True))
ok("taak voor de aannemer bij het toegewezen punt (geen dubbele boekhouding)", pg("select count(*) from taken where vaststelling_id=%s and contact_id=%s", (V21, CA))[0] == 1)
ok("aannemer ziet een punt van een concept nog niet", als(A, "select count(*) from aan_vaststellingen where id=%s", (V21,))[0] == 0)
e = fout(M, "select oplevering_ondertekenen(%s,'scherm',%s::jsonb,%s::jsonb,'{}'::jsonb,'')", (O2, json.dumps({"naam": "Delta Daan", "hoedanigheid": "opdrachtgever", "png": PNG}), json.dumps({"naam": "Noa", "hoedanigheid": "projectleider", "png": PNG})))
ok("ondertekenen zonder besluit → geweigerd", "besluit" in (e or ""), e)
als(M, "update opleveringen set besluit='zonder' where id=%s", (O2,), f=None)
e = fout(M, "select oplevering_ondertekenen(%s,'scherm',%s::jsonb,%s::jsonb,'{}'::jsonb,'')", (O2, json.dumps({"naam": "Delta Daan", "hoedanigheid": "opdrachtgever", "png": PNG}), json.dumps({"naam": "Noa", "hoedanigheid": "projectleider", "png": PNG})))
ok("'zonder opmerkingen' met punten op de lijst → geweigerd", "met opmerkingen" in (e or ""), e)
als(M, "update opleveringen set besluit='met' where id=%s", (O2,), f=None)
e = fout(M, "select oplevering_ondertekenen(%s,'scherm',%s::jsonb,%s::jsonb,'{}'::jsonb,'')", (O2, json.dumps({"naam": "Delta Daan", "hoedanigheid": "opdrachtgever", "png": "data:image/png;base64,xx"}), json.dumps({"naam": "Noa", "hoedanigheid": "projectleider", "png": PNG})))
ok("zonder handtekening van de klant → geweigerd", "handtekening" in (e or ""), e)
ok("handtekening rechtstreeks in de tabel zetten kan niet", "Ondertekenen" in (fout(M, "update opleveringen set klant_teken='{}'::jsonb where id=%s", (O2,)) or ""))
ok("een klant kan niet ondertekenen voor BROS", "Geen toegang" in (fout(K, "select oplevering_ondertekenen(%s,'scherm',null,null,null,'')", (O2,)) or ""))
o2 = als(M, "select status, getekend_op is not null, klant_teken->>'wijze', bros_teken->>'ip' is not null from oplevering_ondertekenen(%s,'scherm',%s::jsonb,%s::jsonb,%s::jsonb,'abc123')",
         (O2, json.dumps({"naam": "Delta Daan", "hoedanigheid": "opdrachtgever", "png": PNG}), json.dumps({"naam": "Noa", "hoedanigheid": "projectleider", "png": PNG}), json.dumps({"besluit": "tekst", "mandaat": "m", "termijn": 12})))
ok("scenario 2: met opmerkingen ondertekend op het scherm (tijdstip van de server)", o2 == ("getekend", True, "scherm", True), o2)
ok("scenario 2: volledig project → voorlopig opgeleverd (naservice start)", pg("select voorlopig_opgeleverd_op = current_date from projecten where id=%s", (P2,))[0] is True)
ok("ondertekend: de oplevering ligt vast", "ligt vast" in (fout(M, "update opleveringen set algemeen='achteraf' where id=%s", (O2,)) or "")
   and "status" in (fout(M, "update opleveringen set status='concept' where id=%s", (O2,)) or "") and "bewijs" in (fout(M, "delete from opleveringen where id=%s", (O2,)) or ""))
ok("ondertekend: omschrijving en foto's van een punt liggen vast", "liggen vast" in (fout(M, "update vaststellingen set omschrijving='anders' where id=%s", (V21,)) or "")
   and "liggen vast" in (fout(M, "update vaststellingen set fotos=%s::jsonb where id=%s", (json.dumps(FOTO(P2, V21, "x")), V21)) or "")
   and "Vervallen" in (fout(M, "delete from vaststellingen where id=%s", (V21,)) or ""))
als(M, "update vaststellingen set contact_id=%s, deadline=current_date+10 where id=%s", (CB, V22), f=None)
ok("ondertekend: uitvoerder en streefdatum kunnen nog (en komen in het logboek)", pg("select contact_id::text from vaststellingen where id=%s", (V22,))[0] == CB
   and pg("select count(*) from oplevering_log where vaststelling_id=%s and details like %s", (V22, "%uitvoerder%Sigma Sam%"))[0] == 1)
ok("een nieuw punt in een ondertekend PV kan niet (enkel in een aanvulling)", "aanvulling" in (fout(M, "insert into vaststellingen (project_id, oplevering_id, titel) values (%s,%s,'te laat')", (P2, O2)) or ""))
ok("aannemer ziet nu enkel zijn eigen opleverpunt, gemarkeerd, zonder betalingsgegevens", als(A, "select array_agg(id::text), bool_and(opleverpunt) from aan_vaststellingen where project_id=%s", (P2,)) == ([V21], True)
   and als(A, "select count(*) from opleveringen")[0] == 0 and als(A, "select count(*) from klant_opleveringen")[0] == 0 and als(A, "select count(*) from klant_opleverpunten")[0] == 0)
ok("aannemer kan het logboek en de documenten niet lezen", als(A, "select count(*) from oplevering_log")[0] == 0 and als(A, "select count(*) from oplevering_documenten")[0] == 0)
ok("klant ziet de oplevering (zonder handtekeningbeeld of browser) en beide punten", als(K, "select count(*), bool_and(klant_teken ? 'png'), bool_and(klant_teken ? 'agent') from klant_opleveringen where id=%s", (O2,)) == (1, False, False)
   and als(K, "select count(*) from klant_opleverpunten where oplevering_id=%s", (O2,))[0] == 2)
# scenario 5: aannemer meldt klaar → BROS zet terug → aannemer opnieuw
ok("aannemer start: 'In uitvoering' (taak bezig)", als(A, "select opleverpunt_gestart(%s)", (V21,)) is not None and pg("select v.gestart_op is not null, t.status from vaststellingen v join taken t on t.vaststelling_id=v.id where v.id=%s", (V21,)) == (True, "busy"))
e = fout(A, "select aannemer_vaststelling_melden(%s,'opgelost','klaar',%s::jsonb)", (V21, "[]"))
ok("scenario 5: klaar melden zonder foto → geweigerd", "foto" in (e or ""), e)
als(A, "select aannemer_vaststelling_melden(%s,'opgelost','klaar',%s::jsonb)", (V21, json.dumps(FOTO(P2, V21, "a1"))), f=None)
ok("scenario 5: klaar gemeld met foto", pg("select status, jsonb_array_length(opgelost_fotos) from vaststellingen where id=%s", (V21,)) == ("opgelost", 1))
ok("terugzetten vraagt een opmerking", "nog niet in orde" in (fout(M, "select opleverpunt_beslis(%s,false,'')", (V21,)) or ""))
als(M, "select opleverpunt_beslis(%s,false,'De kras is nog zichtbaar bij strijklicht.')", (V21,), f=None)
ok("scenario 5: BROS zet terug met opmerking (open, teller 1, opmerking voor de aannemer)", pg("select status, teruggezet, gestart_op is null, opmerking like %s from vaststellingen where id=%s", ("%Teruggezet: De kras is nog zichtbaar%", V21)) == ("open", 1, True, True)
   and als(A, "select teruggezet from aan_vaststellingen where id=%s", (V21,))[0] == 1)
e = fout(A, "select aannemer_vaststelling_melden(%s,'opgelost','opnieuw',%s::jsonb)", (V21, "[]"))
ok("scenario 5: opnieuw klaar melden met enkel de oude foto → geweigerd", "foto" in (e or ""), e)
als(A, "select aannemer_vaststelling_melden(%s,'opgelost','nu wel',%s::jsonb)", (V21, json.dumps(FOTO(P2, V21, "a2"))), f=None)
als(M, "select opleverpunt_beslis(%s,true,'')", (V21,), f=None)
ok("scenario 5: opnieuw gemeld met een nieuwe foto → BROS sluit af (afgewerkt, taak klaar)", pg("select v.status, v.afgesloten_op is not null, t.status from vaststellingen v join taken t on t.vaststelling_id=v.id where v.id=%s", (V21,)) == ("gecontroleerd", True, "done"))
log = [r[0] + "|" + r[1] for r in pg("select actie, details from oplevering_log where vaststelling_id=%s order by id", (V21,), f="all")]
ok("logboek: gestart, klaar gemeld, teruggezet, opnieuw gemeld, afgewerkt — met wie", any("Open → In uitvoering" in l for l in log) and sum("→ Klaar gemeld" in l for l in log) == 2 and any(l.startswith("teruggezet|") for l in log) and any("→ Afgewerkt" in l for l in log)
   and pg("select bool_and(door_naam <> '') from oplevering_log where vaststelling_id=%s", (V21,))[0], log)
ok("het logboek kan niet gewijzigd worden", (fout(M, "update oplevering_log set details='x'") or "x") and als(M, "select count(*) from oplevering_log where details='x'")[0] == 0)
ok("bevestigen kan pas als alles afgewerkt is", "open" in (fout(M, "select oplevering_bevestigen(%s)", (O2,)) or ""))

start_postgrest(); poort(); zetapp()
def teken(pagina, sel):
    bb = pagina.locator(sel).bounding_box()
    pagina.mouse.move(bb["x"] + 20, bb["y"] + bb["height"] * 0.7); pagina.mouse.down()
    for i in range(1, 30): pagina.mouse.move(bb["x"] + 20 + i * 8, bb["y"] + bb["height"] * (0.7 - 0.4 * ((i % 6) / 6)), steps=2)
    pagina.mouse.up()
def pwacht(pagina, fn, t=20.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
def naar(pagina, pid):
    pagina.evaluate(f"() => {{ S.view='projecten'; S.project='{pid}'; S.ptab='oplevering'; S.opSel=null; render(); }}"); pagina.wait_for_timeout(500)
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1440, 1000)
    login(p, "beheer@test.local")
    # ---------- scenario 2 vervolg: het PV-document maken in het Planbord (bv. na verbindingsverlies) ----------
    naar(p, P2); mt = p.locator("main").inner_text()
    ok("tabblad Oplevering in de groep Werf, met de nood-knop 'PV-document maken'", p.locator('[data-ptab="oplevering"]').count() >= 1 and "PV-document maken" in mt, mt[:800])
    n0 = len(gw.DRIVE_LOG); p.locator('[data-act="op-pv-maken"]').click()
    pwacht(p, lambda: doc_van(O2) is not None, 40)
    d2 = doc_van(O2)
    ok("scenario 2: PV bewaard in de private opslag met SHA-256 die klopt", d2 is not None and bytes_van(d2[1]) is not None and hashlib.sha256(bytes_van(d2[1])).hexdigest() == d2[2] and d2[1].startswith(P2 + "/" + O2 + "/"), d2)
    def _pv_klaar():   # 1.88: wachten tot de Drive-kopie, beide mails en het mailverslag er zijn (onder belasting duurt dat soms langer)
        puts = [x for x in gw.DRIVE_LOG[n0:] if x.get("action") == "put"]; mails = [x for x in gw.DRIVE_LOG[n0:] if x.get("action") == "opleveringmail"]
        return (any(x.get("subpath") == "Oplevering" and x.get("name", "").endswith(".pdf") for x in puts) and any(m.get("soort") == "document" and m.get("id") == d2[0] for m in mails)
                and any(m.get("soort") == "punten" for m in mails) and pg("select drive_id is not null, gemaild_naar from oplevering_documenten where id=%s", (d2[0],)) == (True, ["klant@x.be"]))
    ok("PV in de Drive-map Oplevering en gemaild naar de klant; punten naar de aannemers", pwacht(p, _pv_klaar, 30),
       ([{k: x.get(k) for k in ("action", "soort", "subpath", "name")} for x in gw.DRIVE_LOG[n0:]], pg("select drive_id is not null, gemaild_naar from oplevering_documenten where id=%s", (d2[0],))))
    n, t = pdf_tekst(bytes_van(d2[1]))
    ok("PV-pdf: titel, partijen, besluit, beide punten, handtekeningen en documentcode", "Proces-verbaal van voorlopige oplevering" in t and "Delta Daan" in t and "Proefweg 2" in t and "met opmerkingen" in t
       and "Kras werkblad" in t and "Plint loszittend" in t and "Handtekeningen" in t and "Documentcode ABC123" in t and "Betalingsafspraak" not in t and f"pagina 1 van {n}" in t, t[:1500])
    ok("document ligt vast (geen wijziging, niet verwijderen, niet overschrijven)", "niet meer wijzigen" in (fout(M, "update oplevering_documenten set sha256=repeat('0',64) where id=%s", (d2[0],)) or "")
       and fout(M, "delete from oplevering_documenten where id=%s", (d2[0],)) is not None and "altijd bewaard" in pgfout("delete from oplevering_documenten where id=%s", (d2[0],))
       and als(M, "with x as (update storage.objects set metadata='{}'::jsonb where bucket_id='opleveringen' and name=%s returning 1) select count(*) from x", (d2[1],))[0] == 0
       and als(M, "with x as (delete from storage.objects where bucket_id='opleveringen' and name=%s returning 1) select count(*) from x", (d2[1],))[0] == 0)
    # ---------- scenario 6: na het ondertekenen een punt afgewerkt + extra foto → het originele PV blijft gelijk ----------
    voor = hashlib.sha256(bytes_van(d2[1])).hexdigest()
    als(M, "update vaststellingen set opgelost_fotos = opgelost_fotos || %s::jsonb where id=%s", (json.dumps(FOTO(P2, V22, "extra")), V22), f=None)
    als(M, "select opleverpunt_beslis(%s,true,'Mooi hersteld')", (V22,), f=None)
    ok("scenario 6: punt afgewerkt + extra foto, het originele PV is byte voor byte gelijk", hashlib.sha256(bytes_van(d2[1])).hexdigest() == voor == doc_van(O2)[2]
       and pg("select status from vaststellingen where id=%s", (V22,))[0] == "gecontroleerd")
    # aanvulling: een nagekomen punt
    naar(p, P2); p.evaluate(f"() => {{ S.opSel='{O2}'; render(); }}"); p.wait_for_timeout(300)
    p.locator(f'[data-act="op-punt-nieuw"][data-id="{O2}"][data-aanv="1"]').click(); p.wait_for_timeout(400)
    p.fill("#op_ruimte", "Badkamer"); p.fill("#op_oms", "Silicone rond het bad loszittend. Opnieuw aanbrengen."); p.locator('#mform input[name="volgende"]').uncheck()
    p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: pg("select count(*) from vaststellingen where oplevering_id=%s and aanvulling=1", (O2,))[0] == 1, 15)
    ok("nagekomen punt komt in aanvulling 1 (niet in het PV), titel uit de eerste zin", pg("select titel, opl_nr from vaststellingen where oplevering_id=%s and aanvulling=1", (O2,)) == ("Silicone rond het bad loszittend", 3))
    p.wait_for_timeout(600); p.locator(f'[data-act="op-aanvulling"][data-id="{O2}"]').click(); p.wait_for_timeout(300); p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O2, "aanvulling", 1) is not None, 30)
    da = doc_van(O2, "aanvulling", 1)
    ok("aanvulling 1 bewaard (eigen pdf + SHA-256), het PV zelf ongewijzigd", da is not None and hashlib.sha256(bytes_van(da[1])).hexdigest() == da[2] and doc_van(O2)[2] == voor and "Silicone" in pdf_tekst(bytes_van(da[1]))[1]
       and "niet" in pdf_tekst(bytes_van(da[1]))[1], da)
    ok("na de aanvulling ligt het nagekomen punt vast", "liggen vast" in (fout(M, "update vaststellingen set omschrijving='x' where oplevering_id=%s and aanvulling=1", (O2,)) or ""))
    ok("een tweede aanvulling met nummer 1 kan niet", "aanvulling 2" in (fout(M, "insert into oplevering_documenten (oplevering_id, project_id, soort, nr, pad, sha256) values (%s,%s,'aanvulling',1,%s,repeat('a',64))", (O2, P2, P2 + "/" + O2 + "/x.pdf")) or ""))

    # ---------- scenario 1: zonder opmerkingen en zonder betaling, ondertekend op het scherm ----------
    naar(p, P)
    p.locator(f'[data-act="op-nieuw"][data-pid="{P}"]').click()
    pwacht(p, lambda: pg("select count(*) from opleveringen where project_id=%s", (P,))[0] == 1, 10)
    O1 = pg("select id::text from opleveringen where project_id=%s", (P,))[0]; p.wait_for_timeout(500)
    ok("scenario 1: nieuwe oplevering met aanwezigen uit het project", pg("select aanwezigen::text from opleveringen where id=%s", (O1,))[0].count("opdrachtgever") == 1)
    ok("ondertekenen kan nog niet zonder besluit", p.locator(f'[data-act="op-teken"][data-id="{O1}"]').is_disabled())
    p.locator('input[name="op_besluit"][value="zonder"]').check(); pwacht(p, lambda: pg("select besluit from opleveringen where id=%s", (O1,))[0] == "zonder", 8); p.wait_for_timeout(400)
    p.locator(f'[data-act="op-teken"][data-id="{O1}"]').click(); p.wait_for_timeout(500)
    st = p.locator(".op-sam").inner_text()
    ok("samenvatting op het scherm met het besluit en de vaste tekst", "Voorlopig opgeleverd zonder opmerkingen" in st and "verborgen gebreken" in st and "12 maanden" in st, st[:500])
    p.locator("#mform button[type=submit]").click(); p.wait_for_timeout(300)
    ok("niet getekend → niet ondertekend", pg("select status from opleveringen where id=%s", (O1,))[0] == "concept")
    teken(p, "#op_pad_k"); teken(p, "#op_pad_b"); p.locator('#mform input[name="gelezen"]').check()
    p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O1) is not None, 40)
    d1 = doc_van(O1)
    ok("scenario 1: ondertekend, PV bewaard, project voorlopig opgeleverd", pg("select status, klant_teken->>'wijze', length(klant_teken->>'png') > 200 from opleveringen where id=%s", (O1,)) == ("getekend", "scherm", True)
       and d1 is not None and pg("select voorlopig_opgeleverd_op is not null from projecten where id=%s", (P,))[0] is True)
    n, t = pdf_tekst(bytes_van(d1[1]))
    ok("scenario 1: pdf zonder punten en zonder betalingsparagraaf", "zonder opmerkingen" in t and "Geen." in t and "Betalingsafspraak" not in t and "Teststraat 12" in t and "BROS BV" in t, t[:1200])
    ok("de documentcode in het PV = de vingerafdruk van de inhoud", ("Documentcode " + pg("select upper(left(inhoud_sha,12)) from opleveringen where id=%s", (O1,))[0]) in t)
    p.wait_for_timeout(800); mt = p.locator("main").inner_text()
    ok("na het ondertekenen: documentenlijst met SHA-256 en mailstatus", "Proces-verbaal van voorlopige oplevering" in mt and d1[2][:16] in mt and "gemaild naar klant@x.be" in mt, mt[:1200])

    # ---------- scenario 4: uitgesteld en daarna hervat ----------
    naar(p, P4); p.locator(f'[data-act="op-nieuw"][data-pid="{P4}"]').click()
    pwacht(p, lambda: pg("select count(*) from opleveringen where project_id=%s", (P4,))[0] == 1, 10); O4 = pg("select id::text from opleveringen where project_id=%s", (P4,))[0]; p.wait_for_timeout(500)
    p.locator('input[name="op_besluit"][value="uitgesteld"]').check(); p.wait_for_timeout(700)
    p.fill('[data-opv="uitstel_reden"]', "Keuken nog niet geplaatst."); p.locator('[data-opv="uitstel_reden"]').blur()
    p.fill('[data-opv="nieuwe_datum"]', "2027-01-15"); p.locator('[data-opv="nieuwe_datum"]').dispatch_event("change"); p.locator("main").click(position={"x": 5, "y": 5})
    pwacht(p, lambda: pg("select uitstel_reden, nieuwe_datum::text from opleveringen where id=%s", (O4,)) == ("Keuken nog niet geplaatst.", "2027-01-15"), 8); p.wait_for_timeout(500)
    p.locator(f'[data-act="op-teken"][data-id="{O4}"]').click(); p.wait_for_timeout(400)
    teken(p, "#op_pad_k"); teken(p, "#op_pad_b"); p.locator('#mform input[name="gelezen"]').check(); p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O4, "uitstel") is not None, 40)
    d4 = doc_van(O4, "uitstel"); t4 = pdf_tekst(bytes_van(d4[1]))[1] if d4 else ""
    ok("scenario 4: PV van uitstel met reden en nieuwe datum; project NIET opgeleverd", d4 is not None and "uitstel" in t4.lower() and "Keuken nog niet geplaatst" in t4 and "15/01/2027" in t4
       and pg("select voorlopig_opgeleverd_op from projecten where id=%s", (P4,))[0] is None, t4[:800])
    ok("bij een uitgestelde oplevering kan je geen punten meer toevoegen", "uitgesteld" in (fout(M, "insert into vaststellingen (project_id, oplevering_id, titel, aanvulling) values (%s,%s,'x',1)", (P4, O4)) or ""))
    p.wait_for_timeout(600); p.locator(f'[data-act="op-nieuw"][data-vorige="{O4}"]').click()
    pwacht(p, lambda: pg("select count(*) from opleveringen where project_id=%s", (P4,))[0] == 2, 10)
    O4b = pg("select id::text from opleveringen where project_id=%s and vorige_id=%s", (P4, O4))[0]; p.wait_for_timeout(500)
    ok("scenario 4: vervolg O2 verwijst naar het uitstel en neemt de nieuwe datum over", pg("select nr, datum::text from opleveringen where id=%s", (O4b,)) == (2, "2027-01-15"))
    p.locator('input[name="op_besluit"][value="zonder"]').check(); pwacht(p, lambda: pg("select besluit from opleveringen where id=%s", (O4b,))[0] == "zonder", 8); p.wait_for_timeout(400)
    p.locator(f'[data-act="op-teken"][data-id="{O4b}"]').click(); p.wait_for_timeout(400)
    teken(p, "#op_pad_k"); teken(p, "#op_pad_b"); p.locator('#mform input[name="gelezen"]').check(); p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O4b) is not None, 40)
    t4b = pdf_tekst(bytes_van(doc_van(O4b)[1]))[1] if doc_van(O4b) else ""
    ok("scenario 4: hervat → opgeleverd (project voorlopig opgeleverd op de nieuwe datum), PV verwijst naar O1", "Vervolg op de uitgestelde oplevering O1" in t4b and pg("select voorlopig_opgeleverd_op::text from projecten where id=%s", (P4,))[0] == "2027-01-15", t4b[:600])

    # ---------- scenario 3: € 15.000 saldo, € 1.200 inhouding op 2 punten, offline punt, goedkeuring in het portaal ----------
    pg("insert into werfplannen (project_id, naam, path, url, w, h, volgorde) values (%s,'Gelijkvloers','x/p.jpg','https://test.supabase.co/storage/v1/object/public/werf/x/p.jpg',1000,700,1)", (P3,), f=None)
    naar(p, P3); p.locator(f'[data-act="op-nieuw"][data-pid="{P3}"]').click()
    pwacht(p, lambda: pg("select count(*) from opleveringen where project_id=%s", (P3,))[0] == 1, 10); O3 = pg("select id::text from opleveringen where project_id=%s", (P3,))[0]; p.wait_for_timeout(500)
    p.locator(f'[data-act="op-punt-nieuw"][data-id="{O3}"]').click(); p.wait_for_timeout(400)
    p.fill("#op_ruimte", "Keuken"); p.locator("#op_gal").set_input_files(WORK + "/img/foto2.png"); p.fill("#op_oms", "Deur bovenkast hangt scheef. Bijstellen.")
    p.select_option("#op_wie", "c:" + CA); p.fill("#op_dl", "2026-12-31"); p.locator('#mform input[name="volgende"]').check()
    p.locator("#mform button[type=submit]").click(); p.wait_for_timeout(900)
    ok("na bewaren meteen een volgend punt, de ruimte blijft onthouden", p.evaluate("() => document.querySelector('#modalBg').classList.contains('show')") and p.locator("#op_ruimte").input_value() == "Keuken" and p.locator("#op_oms").input_value() == "", p.locator("#op_ruimte").input_value())
    pwacht(p, lambda: pg("select jsonb_array_length(fotos) from vaststellingen where oplevering_id=%s and opl_nr=1", (O3,))[0] == 1, 20)
    ok("punt 1 met foto op de server (foto pas daarna als opgeslagen)", pg("select fotos->0->>'path' like %s, contact_id::text from vaststellingen where oplevering_id=%s and opl_nr=1", (P3 + "/%", O3)) == (True, CA))
    # offline: punt 2 blijft op het toestel en komt pas door na de verbinding
    p.context.set_offline(True); p.wait_for_timeout(200)
    p.fill("#op_oms", "Stopcontact naast het fornuis werkt niet."); p.locator("#op_gal").set_input_files(WORK + "/img/foto2.png")
    p.locator('#mform input[name="volgende"]').uncheck(); p.locator("#mform button[type=submit]").click(); p.wait_for_timeout(1200)
    sync = p.locator("#op_sync").inner_text() if p.locator("#op_sync").count() else ""
    ok("offline: het punt staat veilig op het toestel en de balk zegt dat het nog niet op de server staat", "Offline" in sync and pg("select count(*) from vaststellingen where oplevering_id=%s", (O3,))[0] == 1
       and "nog niet op de server" in p.locator("main").inner_text() and p.locator(f'[data-act="op-teken"][data-id="{O3}"]').is_disabled(), sync)
    p.context.set_offline(False); p.evaluate("() => window.dispatchEvent(new Event('online'))")
    pwacht(p, lambda: pg("select count(*) from vaststellingen where oplevering_id=%s and jsonb_array_length(fotos)=1", (O3,))[0] == 2, 25); p.wait_for_timeout(800)
    ok("weer online: punt 2 en zijn foto staan op de server, balk 'Alles opgeslagen'", "Alles opgeslagen" in p.locator("#op_sync").inner_text() and pg("select titel from vaststellingen where oplevering_id=%s and opl_nr=2", (O3,))[0] == "Stopcontact naast het fornuis werkt niet", p.locator("#op_sync").inner_text())
    ok("wachtrij leeg na het versturen", p.evaluate("() => Object.keys(OPQ.items).length") == 0)
    p.locator('input[name="op_besluit"][value="met"]').check(); pwacht(p, lambda: pg("select besluit from opleveringen where id=%s", (O3,))[0] == "met", 8); p.wait_for_timeout(500)
    p.locator('[data-opv="betaling_aan"]').check(); pwacht(p, lambda: pg("select betaling is not null from opleveringen where id=%s", (O3,))[0], 8); p.wait_for_timeout(500)
    for k_, v_ in [("b_saldo", "15000"), ("b_inhouding", "1200"), ("b_vervaldag", "2026-12-20"), ("b_rest", "binnen 14 dagen na de bevestiging")]:
        p.fill(f'[data-opv="{k_}"]', v_); p.locator(f'[data-opv="{k_}"]').dispatch_event("change"); p.wait_for_timeout(400)
    for vid in [r[0] for r in pg("select id::text from vaststellingen where oplevering_id=%s order by opl_nr", (O3,), f="all")]:
        p.locator(f'[data-opbp="{vid}"]').check(); p.wait_for_timeout(500)
    bt = pg("select betaling from opleveringen where id=%s", (O3,))[0]
    ok("scenario 3: betalingsafspraak bewaard (saldo, inhouding op 2 punten, vervaldag, rest)", bt.get("saldo") == 15000 and bt.get("inhouding") == 1200 and len(bt.get("punten") or []) == 2 and bt.get("vervaldag") == "2026-12-20", bt)
    ok("de inhouding is 8 % van het saldo: geen waarschuwing", "Meer dan 10 %" not in p.locator("main").inner_text())
    p.locator(f'[data-act="op-teken"][data-id="{O3}"]').click(); p.wait_for_timeout(500)
    ok("samenvatting met de betalingsafspraak", "15.000,00" in p.locator(".op-sam").inner_text() and "1.200,00" in p.locator(".op-sam").inner_text(), p.locator(".op-sam").inner_text()[:600])
    p.locator('#mform input[name="wijze"][value="portaal"]').check(); teken(p, "#op_pad_b"); n0 = len(gw.DRIVE_LOG)
    p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O3) is not None, 40)
    d3 = doc_van(O3); n3, t3 = pdf_tekst(bytes_van(d3[1]))
    ok("scenario 3: BROS tekende, wacht op de klant; project nog NIET opgeleverd", pg("select status, klant_teken from opleveringen where id=%s", (O3,)) == ("ter_ondertekening", None) and pg("select voorlopig_opgeleverd_op from projecten where id=%s", (P3,))[0] is None)
    ok("scenario 3: PV met betalingsparagraaf, inhouding gekoppeld aan punt #1 en #2", "Betalingsafspraak" in t3 and "15.000,00" in t3 and "1.200,00" in t3 and "#1, #2" in t3 and "13.800,00" in t3 and "Goedkeuring op afstand" in t3, t3[:2500])
    ok("aannemer ziet de punten van een PV dat op de klant wacht, nooit de betaling", als(A, "select count(*) from aan_vaststellingen where project_id=%s", (P3,))[0] == 1 and als(B2, "select count(*) from aan_vaststellingen where project_id=%s", (P3,))[0] == 0)
    # klantenportaal: goedkeuren op afstand
    k, kerrs = nieuwe_pagina(b, 1300, 950); login(k, "klant@x.be", "/app/klant/")
    k.evaluate(f"() => {{ S.project='{P3}'; S.tab='oplevering'; render(); }}"); k.wait_for_timeout(600); kt = k.locator("main").inner_text()
    ok("portaal: tabblad Oplevering met het PV ter goedkeuring en de betalingsafspraak", "wacht op je goedkeuring" in kt and "Betalingsafspraak" in kt and "Deur bovenkast hangt scheef" in kt, kt[:900])
    ok("portaal: goedkeuren pas na het openen van de pdf", k.locator(f'form.opk-form[data-opk="{O3}"] input[name="ok"]').is_disabled())
    with k.context.expect_page() as nw: k.locator(f'form.opk-form[data-opk="{O3}"] [data-act="opk-pdf"]').click()
    try: nw.value.close()
    except Exception: pass
    k.wait_for_timeout(500); k.locator(f'form.opk-form[data-opk="{O3}"] input[name="ok"]').check(); k.fill(f"#opk_h_{O3}", "eigenaar"); n1 = len(gw.DRIVE_LOG)
    k.locator(f'form.opk-form[data-opk="{O3}"] button[type=submit]').click()
    pwacht(k, lambda: pg("select status from opleveringen where id=%s", (O3,))[0] == "getekend", 15)
    kk = pg("select klant_teken from opleveringen where id=%s", (O3,))[0]
    ok("scenario 3: klant keurde goed in het portaal (naam, hoedanigheid, login, IP, SHA-256 van het PV)", kk.get("wijze") == "portaal" and kk.get("hoedanigheid") == "eigenaar" and kk.get("email") == "klant@x.be" and kk.get("ip") and kk.get("sha256") == d3[2], kk)
    ok("scenario 3: nu pas voorlopig opgeleverd; de goedkeuring geldt als ontvangst; mail 'akkoord'", pg("select voorlopig_opgeleverd_op is not null from projecten where id=%s", (P3,))[0] is True
       and pg("select ontvangen_op is not null, ontvangen_naam from oplevering_documenten where id=%s", (d3[0],)) == (True, "Daan Klant") and any(x.get("action") == "opleveringmail" and x.get("soort") == "akkoord" for x in gw.DRIVE_LOG[n1:]))
    ok("klant kan geen tweede keer goedkeuren", "niet (meer)" in (fout(K, "select oplevering_klant_akkoord(%s,'Daan','eigenaar')", (O3,)) or ""))
    # ontvangst bevestigen van een ander document (scenario 1 op project P)
    k.evaluate(f"() => {{ S.project='{P}'; S.tab='oplevering'; render(); }}"); k.wait_for_timeout(500)
    k.locator(f'[data-act="opk-ontv"][data-id="{d1[0]}"]').click(); pwacht(k, lambda: pg("select ontvangen_op is not null from oplevering_documenten where id=%s", (d1[0],))[0], 10)
    ok("portaal: 'Ik heb dit ontvangen' legt de ontvangst vast (met naam en IP)", pg("select ontvangen_naam, ontvangen_ip <> '' from oplevering_documenten where id=%s", (d1[0],)) == ("Daan Klant", True))
    ok("een andere klant ziet de opleveringen van dit project niet", als(B2, "select count(*) from klant_opleveringen")[0] == 0)
    # aannemersportaal: enkel zijn punt, label oplevering, "ik ben ermee bezig", foto verplicht
    a, aerrs = nieuwe_pagina(b, 1200, 900); login(a, "aan@x.be", "/app/aannemer/")
    V31 = pg("select id::text from vaststellingen where oplevering_id=%s and opl_nr=1", (O3,))[0]
    a.evaluate(f"() => {{ S.project='{P3}'; S.tab='werf'; S.detail='{V31}'; render(); }}"); a.wait_for_timeout(600); at = a.locator("main").inner_text()
    ok("aannemersportaal: opleverpunt met uitleg en knop 'Ik ben ermee bezig', geen bedragen", "Punt van de oplevering" in at and a.locator('[data-act="vs-gestart"]').count() == 1 and "15.000" not in at and "1.200" not in at and "inhouding" not in at.lower(), at[:700])
    a.locator('[data-act="vs-gestart"]').click(); pwacht(a, lambda: pg("select gestart_op is not null from vaststellingen where id=%s", (V31,))[0], 10)
    ok("aannemer: gestart → In uitvoering", pg("select gestart_op is not null from vaststellingen where id=%s", (V31,))[0] is True)
    a.wait_for_timeout(500); a.locator(f'[data-act="vs-opgelost"][data-id="{V31}"]').click(); a.wait_for_timeout(500)
    ok("aannemer: klaar melden zonder foto wordt meteen tegengehouden", pg("select status from vaststellingen where id=%s", (V31,))[0] == "open")
    # alles afwerken en bevestigen (scenario 3 vervolg)
    for vid in [r[0] for r in pg("select id::text from vaststellingen where oplevering_id=%s", (O3,), f="all")]:
        als(M, "select opleverpunt_beslis(%s,true,'')", (vid,), f=None)
    p.evaluate("async () => { await loadAll(); render(); }")   # (in de test geen realtime: zelf herladen)
    naar(p, P3); p.evaluate(f"() => {{ S.opSel='{O3}'; render(); }}"); p.wait_for_timeout(600)
    p.locator(f'[data-act="op-bevestig"][data-id="{O3}"]').click(); p.wait_for_timeout(300); p.locator("#mform button[type=submit]").click()
    pwacht(p, lambda: doc_van(O3, "bevestiging") is not None, 40)
    db = doc_van(O3, "bevestiging"); tb = pdf_tekst(bytes_van(db[1]))[1] if db else ""
    ok("scenario 3: bevestiging met verwijzing naar het PV, de inhouding van € 1.200 en de oorspronkelijke afspraak", db is not None and "Bevestiging" in tb and "1.200,00" in tb and "binnen 14 dagen na de bevestiging" in tb and "15.000,00" in tb and d3[2][:16] in tb.replace("\n", ""), tb[:1500])
    ok("scenario 3: taak 'Inhouding € 1200,00 vrijgeven en factureren' voor de projectleider (niets automatisch gefactureerd)", pg("select count(*) from taken where project_id=%s and titel like 'Inhouding € 1200,00 vrijgeven%%' and assignee=%s", (P3, M))[0] == 1)
    p.evaluate(f"() => {{ S.ptab='facturatie'; render(); }}"); p.wait_for_timeout(400)
    ok("melding in Facturatie: inhouding vrij te geven", "vrij te geven" in p.locator("main").inner_text() or "Nog geen meetstaat" in p.locator("main").inner_text(), p.locator("main").inner_text()[:300])
    # logboek in het Planbord
    p.evaluate(f"() => {{ S.ptab='oplevering'; S.opSel='{O3}'; render(); }}"); p.wait_for_timeout(300); p.locator(f'[data-act="op-log"][data-id="{O3}"]').click(); p.wait_for_timeout(600)
    lt = p.locator("#modal").inner_text()
    ok("logboek: aangemaakt, punten, ondertekend door BROS, goedgekeurd in het portaal, documenten, bevestiging", all(x in lt for x in ["oplevering aangemaakt", "punt toegevoegd", "ondertekend door BROS", "goedgekeurd in het klantenportaal", "document", "bevestiging"]), lt[:1500])
    p.locator("#modal [data-close]").first.click()
    # werf-tabblad: opleverpunt herkenbaar
    p.evaluate(f"() => {{ S.ptab='werf'; S.werfF = {{ status: 'alle', wie: '', q: '', groep: false }}; render(); }}"); p.wait_for_timeout(300)
    ok("tabblad Werf toont het opleverpunt met label 'oplevering O1'", "oplevering O1" in p.locator("main").inner_text(), p.locator("main").inner_text()[:600])
    if os.environ.get("PB_PDF"):   # de pdf's bewaren om ze te bekijken
        for naam_, d_ in [("pv_betaling", d3), ("bevestiging", db), ("uitstel", d4), ("pv_punten", d2), ("aanvulling", da), ("pv_zonder", d1)]:
            if d_ and bytes_van(d_[1]): open(f"{WORK}/shots/t85_{naam_}.pdf", "wb").write(bytes_van(d_[1]))
    ok("geen JavaScript-fouten (Planbord, portalen)", not [e_ for e_ in errs + kerrs + aerrs if "PE " in e_], (errs + kerrs + aerrs)[:6])
    b.close()
for k_, v_ in R.items(): print(("  " if v_ == "OK" else "✗ ") + k_ + ("" if v_ == "OK" else " → " + v_))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")

