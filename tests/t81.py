"""1.81 — Grondplannen per verdieping in de A3-presentatie (script 072): opladen (pdf of beeld), vervangen, verwijderen,
de optie in het presentatievenster, wat de verwerkingscomputer krijgt, de volgorde per verdieping (-1, 0, +1 …:
grondplan, stalenborden, renders) en de grondplanpagina van de generator. Enkel verzonnen testgegevens."""
import os, sys, json, base64, re, hashlib, subprocess; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
pg("insert into storage.buckets (id, name, public) values ('renders','renders',false) on conflict do nothing", f=None)
VW = "88888888-8888-8888-8888-888888888888"
pg("insert into auth.users (id, email) values (%s,'verwerker@test.local')", (VW,), f=None)
pg("insert into profiles (id, email, name, role, active) values (%s,'verwerker@test.local','Mac mini','verwerker',true) on conflict (id) do update set role='verwerker', active=true", (VW,), f=None)
for naam, verd in [("Keuken", "gelijkvloers"), ("Badkamer", "1e verdieping"), ("Wijnkelder", "kelder")]:
    pg("insert into render_ruimtes (project_id, naam, verdieping) values (%s,%s,%s)", (P, naam, verd), f=None)
SHA = "a" * 64
def beeld(soort, ruimte, n):
    return pg("insert into render_beelden (project_id, soort, ruimte, pad, mime, grootte, sha256) values (%s,%s,%s,%s,'image/png',10,%s) returning id::text", (P, soort, ruimte, f"{P}/render/{n}.png", SHA))[0]
B1, B2, B3 = beeld("render", "Badkamer", "b1"), beeld("render", "Keuken", "b2"), beeld("render", "Wijnkelder", "b3")
ok("script 072: schemaversie 72", pg("select (value->>'versie_schema')::int from instellingen where key='app'")[0] >= 72)
# --- databank ---
def obj(pad, size=1234): pg("insert into storage.objects (bucket_id, name, metadata) values ('renders', %s, jsonb_build_object('size', %s::bigint))", (pad, size), f=None)
obj(f"{P}/grondplan/a.pdf")
ok("bewaar: enkel onder <project>/grondplan/", "Ongeldig pad" in (fout(M, "select render_grondplan_bewaar(%s,%s,'x','application/pdf',1234,%s,null,null,'gelijkvloers')", (P, f"{P}/eigen/a.pdf", SHA)) or ""))
ok("bewaar: verdieping verplicht", "verdieping" in (fout(M, "select render_grondplan_bewaar(%s,%s,'x','application/pdf',1234,%s,null,null,'  ')", (P, f"{P}/grondplan/a.pdf", SHA)) or ""))
ok("bewaar: geen ander bestandstype", "Enkel PDF" in (fout(M, "select render_grondplan_bewaar(%s,%s,'x','application/zip',1234,%s,null,null,'gelijkvloers')", (P, f"{P}/grondplan/a.pdf", SHA)) or ""))
ok("bewaar: niet voor een klant of aannemer", fout(K, "select render_grondplan_bewaar(%s,%s,'x','application/pdf',1234,%s,null,null,'gelijkvloers')", (P, f"{P}/grondplan/a.pdf", SHA)) is not None and fout(A, "select render_grondplan_bewaar(%s,%s,'x','application/pdf',1234,%s,null,null,'gelijkvloers')", (P, f"{P}/grondplan/a.pdf", SHA)) is not None)
g0 = als(M, "select render_grondplan_bewaar(%s,%s,'Plan GV','application/pdf',1234,%s,null,null,'gelijkvloers')", (P, f"{P}/grondplan/a.pdf", SHA))[0]
ok("grondplan bewaard (soort grondplan, verdieping)", g0["soort"] == "grondplan" and g0["verdieping"] == "gelijkvloers" and g0["vorig_pad"] is None, g0)
obj(f"{P}/grondplan/b.pdf")
g0b = als(M, "select render_grondplan_bewaar(%s,%s,'Plan GV v2','application/pdf',1234,%s,null,null,'Gelijkvloers')", (P, f"{P}/grondplan/b.pdf", SHA))[0]
ok("zelfde verdieping → vervangen, oud pad terug", g0b["vorig_pad"] == f"{P}/grondplan/a.pdf" and pg("select count(*) from render_beelden where soort='grondplan'")[0] == 1, g0b)
ok("oud bestand mag weg, nieuw niet", als(M, "select rd_bestand_weg_ok(%s)", (f"{P}/grondplan/a.pdf",))[0] is True and als(M, "select rd_bestand_weg_ok(%s)", (f"{P}/grondplan/b.pdf",))[0] is False)
obj(f"{P}/grondplan/c.png")
g1 = als(M, "select render_grondplan_bewaar(%s,%s,'Plan +1','image/png',1234,%s,800,600,'1e verdieping')", (P, f"{P}/grondplan/c.png", SHA))[0]
ok("opslag: team mag onder grondplan/ opladen, klant niet", fout(M, "insert into storage.objects (bucket_id, name) values ('renders', %s)", (f"{P}/grondplan/d.pdf",)) is None and fout(K, "insert into storage.objects (bucket_id, name) values ('renders', %s)", (f"{P}/grondplan/e.pdf",)) is not None)
pg("delete from storage.objects where name=%s", (f"{P}/grondplan/d.pdf",), f=None)
ok("presentatie zonder plannen: render_presentatie_maak zoals vroeger", als(M, "select (render_presentatie_maak(%s,'Delta','V1',current_date,false,array[%s]::uuid[],false)).grondplannen", (P, B2))[0] is False)
pr = als(M, "select to_jsonb(render_presentatie_nieuw(%s,'Delta','V2',current_date,false,array[%s,%s,%s]::uuid[],false,true))", (P, B1, B2, B3))[0]
ok("presentatie met grondplannen: plannen vastgelegd", pr["grondplannen"] is True and sorted(pr["grondplan_ids"]) == sorted([g0b["id"], g1["id"]]), pr)
ok("verwijderen geweigerd zolang een presentatie wacht", "nog gemaakt" in (fout(M, "select render_grondplan_weg(%s)", (g1["id"],)) or ""))
# verwerkingscomputer
pg("update render_presentaties set status='klaar' where grondplannen = false", f=None)
pg("insert into verwerker_status (naam, user_id, info) values ('mini', %s, '{\"stalenborden\": true}')", (VW,), f=None)
ok("oude verwerkingscomputer neemt een presentatie met grondplannen niet", als(VW, "select presentatie_claim('mini')")[0] is None)
pg("update verwerker_status set info = '{\"stalenborden\": true, \"grondplannen\": true}' where naam='mini'", f=None)
job = als(VW, "select presentatie_claim('mini')")[0]
ok("verwerkingscomputer krijgt plannen en de verdieping per ruimte", job and job["presentatie"]["grondplannen"] is True and sorted(g["verdieping"] for g in job["grondplannen"]) == ["1e verdieping", "Gelijkvloers"]
   and {r["naam"]: r["verdieping"] for r in job["ruimtes"]}.get("Badkamer") == "1e verdieping", job)
ok("verwerkingscomputer mag de plannen lezen tijdens de opdracht", als(VW, "select count(*) from storage.objects where bucket_id='renders' and name like %s", (f"{P}/grondplan/%",))[0] >= 2)
pg("update render_presentaties set status='klaar'", f=None)
ok("verwijderen: geeft het pad terug", als(M, "select render_grondplan_weg(%s)", (g1["id"],))[0] == f"{P}/grondplan/c.png")
# --- volgorde (verwerkingscomputer) en generator ---
sys.path.insert(0, os.path.join(REPO, "verwerker")); import bros_verwerker as V
rv = {"keuken": "gelijkvloers", "badkamer": "1e verdieping", "wijnkelder": "kelder"}
v = V.presentatie_volgorde_verdiepingen([("b1", "Badkamer"), ("b2", "Keuken"), ("b3", "Wijnkelder"), ("b4", ""), ("b5", "Keuken")], [("sK", "Keuken"), ("sB", "Badkamer")], [("g1", "1e verdieping"), ("g0", "gelijkvloers")], rv)
ok("volgorde: -1, 0 (plan, stalen, renders), +1 (plan, stalen, renders), zonder verdieping achteraan", v == ["render:b3", "grondplan:g0", "stalen:sK", "render:b2", "render:b5", "grondplan:g1", "stalen:sB", "render:b1", "render:b4"], v)
ok("zonder plannen en verdiepingen: zoals vóór 1.81", V.presentatie_volgorde_verdiepingen([("r1", "A"), ("r2", "B")], [("sA", "A")], [], {}) == ["stalen:sA", "render:r1", "render:r2"])
ok("verdiepingen herkend (kelder, -1, gelijkvloers, +0, 1e, tweede, zolder)", [V.verdieping_rang(x) for x in ["kelder", "-1", "gelijkvloers", "+0", "1e verdieping", "tweede verdieping", "zolder"]] == [-1, -1, 0, 0, 1, 2, 50])
try:
    import pymupdf as fitz
    from PIL import Image
    d = WORK + "/gp81"; os.makedirs(d, exist_ok=True)
    doc = fitz.open(); pgx = doc.new_page(width=1190, height=842); pgx.draw_rect(fitz.Rect(50, 50, 1100, 780), color=(0, 0, 0)); pgx.insert_text((80, 120), "PLANTEST", fontsize=30); doc.save(d + "/plan.pdf")
    Image.new("RGB", (1600, 1000), (180, 150, 120)).save(d + "/r.jpg")
    json.dump({"plan": d + "/plan.pdf", "titel": "Gelijkvloers"}, open(d + "/g.json", "w"))
    gen = os.path.join(REPO, "verwerker", "render", "bros_presentatie.py"); assets = os.path.join(REPO, "verwerker", "render", "assets")
    uit = subprocess.run([sys.executable, gen, "--assets", assets, "--out", d + "/uit.pdf", "cover:%s,%s,%s" % ((d + "/r.jpg",) * 3), "grondplan:" + d + "/g.json", "render:" + d + "/r.jpg"], capture_output=True, text=True)
    pdf = fitz.open(d + "/uit.pdf") if uit.returncode == 0 else None
    ok("generator: grondplanpagina met titel, plan blijft vector", pdf and pdf.page_count == 3 and "GELIJKVLOERS" in pdf[1].get_text() and "PLANTEST" in pdf[1].get_text() and len(pdf[1].get_drawings()) >= 1, (uit.stdout + uit.stderr)[-500:])
except ImportError:
    print("  (generator overgeslagen: pymupdf niet geïnstalleerd)")
# --- Planbord ---
start_postgrest(); poort(); zetapp()
STORE = {}
def sub(route):
    a = route.request.headers.get("authorization", "")
    try: return json.loads(base64.urlsafe_b64decode(a.split(".")[1] + "==="))["sub"]
    except Exception: return None
def storage(route):
    req = route.request; u = req.url; m = req.method; uid = sub(route)
    if "/object/sign/renders" in u and m == "POST":
        paths = json.loads(req.post_data or "{}").get("paths", [])
        return route.fulfill(status=200, content_type="application/json", body=json.dumps([{"path": x, "signedURL": "/object/sign/renders/" + x + "?token=t", "error": None} for x in paths]))
    if "/object/sign/renders/" in u and m == "GET":
        return route.fulfill(status=200, content_type="image/png", body=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="))
    mm = re.search(r"/storage/v1/object/renders/(.+)$", u.split("?")[0])
    if mm and m in ("POST", "PUT"):
        name = mm.group(1); body = req.post_data_buffer or b""; ct = req.headers.get("content-type", "")
        if ct.startswith("multipart/form-data"):
            bnd = ("--" + ct.split("boundary=")[1]).encode()
            for part in body.split(bnd):
                kop = part.split(b"\r\n\r\n", 1)[0]
                if b"\r\n\r\n" in part and (b"filename" in kop or b"Content-Type: application/pdf" in kop or b"Content-Type: image" in kop):
                    body = part.split(b"\r\n\r\n", 1)[1][:-2]; break
        e = fout(uid, "insert into storage.objects (bucket_id, name, metadata) values ('renders', %s, jsonb_build_object('size', %s))", (name, len(body)))
        if e: return route.fulfill(status=403, content_type="application/json", body=json.dumps({"statusCode": "403", "error": "Unauthorized", "message": e}))
        STORE[name] = body
        return route.fulfill(status=200, content_type="application/json", body=json.dumps({"Key": "renders/" + name, "Id": "x"}))
    if re.search(r"/storage/v1/object/renders/?$", u.split("?")[0]) and m == "DELETE":
        for n in json.loads(req.post_data or "{}").get("prefixes", []):
            if als(uid, "select rd_bestand_weg_ok(%s)", (n,))[0]: pg("delete from storage.objects where name=%s", (n,), f=None); STORE.pop(n, None)
        return route.fulfill(status=200, content_type="application/json", body="[]")
    route.fulfill(status=404, body="")
from playwright.sync_api import sync_playwright
def pwacht(pagina, fn, t=10.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
with sync_playwright() as pw:
    b = pw.chromium.launch(); p, errs = nieuwe_pagina(b, 1400, 1000)
    p.route("**/storage/v1/**", storage)
    login(p, "beheer@test.local")
    p.evaluate(f"() => {{ S.view = 'projecten'; S.project = '{P}'; S.ptab = 'renders'; render(); }}")
    ok("tabblad Renders: paneel Grondplannen per verdieping", pwacht(p, lambda: "Grondplannen per verdieping" in p.locator("main").inner_text()), p.locator("main").inner_text()[:300])
    ok("bestaand plan (gelijkvloers) als PDF-tegel", pwacht(p, lambda: p.locator(".rd-gp-pdf").count() == 1 and "Gelijkvloers" in p.locator("main").inner_text()))
    p.locator('[data-rd-gp="nieuw"]').first.click(); p.wait_for_timeout(300)
    os.makedirs(WORK + "/gp81", exist_ok=True); open(WORK + "/gp81/kelder.pdf", "wb").write(open(WORK + "/gp81/plan.pdf", "rb").read() if os.path.exists(WORK + "/gp81/plan.pdf") else b"%PDF-1.4\n%%EOF\n")
    p.fill("#gp_v", "kelder"); p.set_input_files("#gp_f", WORK + "/gp81/kelder.pdf"); p.locator("#mform button[type=submit]").click()
    ok("grondplan kelder opgeladen (pdf, geregistreerd)", pwacht(p, lambda: pg("select count(*) from render_beelden where soort='grondplan' and verdieping='kelder' and mime='application/pdf'")[0] == 1))
    sha = hashlib.sha256(open(WORK + "/gp81/kelder.pdf", "rb").read()).hexdigest()
    ok("controlegetal en bestand kloppen", pg("select sha256 from render_beelden where verdieping='kelder'")[0] == sha and any(k.startswith(P + "/grondplan/") and k.endswith(".pdf") for k in STORE))
    ok("volgorde in het paneel: kelder vóór gelijkvloers", pwacht(p, lambda: [x.strip() for x in p.locator(".rd-eg figcaption b").all_inner_texts()][-2:] == ["kelder", "Gelijkvloers"]), p.locator(".rd-eg figcaption b").all_inner_texts())
    # vervangen
    oud = pg("select pad from render_beelden where verdieping='kelder'")[0]
    p.locator('[data-rd-gp="nieuw"][data-verd="kelder"]').click(); p.wait_for_timeout(300)
    ok("vervangen: verdieping staat al ingevuld", p.locator("#gp_v").input_value() == "kelder")
    p.set_input_files("#gp_f", WORK + "/gp81/kelder.pdf"); p.locator("#mform button[type=submit]").click()
    ok("vervangen: één plan per verdieping, oud bestand opgeruimd", pwacht(p, lambda: pg("select count(*) from render_beelden where verdieping='kelder'")[0] == 1 and pg("select pad from render_beelden where verdieping='kelder'")[0] != oud and oud not in STORE))
    # presentatievenster
    p.locator('[data-rd-act="pres-nieuw"]').first.click(); p.wait_for_timeout(500)
    sw = p.locator('#mform input[name="grondplannen"]')
    ok("presentatie: optie grondplannen standaard aan, met de verdiepingen", sw.count() == 1 and sw.is_checked() and "kelder" in p.locator("#mform").inner_text(), p.locator("#mform").inner_text()[-600:])
    p.evaluate("(ids) => { if (!RD.pres.volgorde.length) RD.pres.volgorde = ids; }", [B2, B1])
    p.locator("#mform button[type=submit]").click()
    ok("presentatie aangevraagd met grondplannen (kelder en gelijkvloers)", pwacht(p, lambda: pg("select grondplannen and cardinality(grondplan_ids) = 2 from render_presentaties order by created_at desc limit 1")[0] is True))
    p.wait_for_timeout(500); p.screenshot(path=WORK + "/shots/t81-grondplannen.png", full_page=True)
    # verwijderen
    gid = pg("select id::text from render_beelden where verdieping='kelder'")[0]
    pg("update render_presentaties set status='klaar'", f=None)
    p.locator(f'[data-rd-gp="weg"][data-id="{gid}"]').click()
    ok("verwijderen: rij en bestand weg", pwacht(p, lambda: pg("select count(*) from render_beelden where id=%s", (gid,))[0] == 0 and not any(k.endswith(".pdf") and "grondplan" in k and k != pg("select pad from render_beelden where soort='grondplan' limit 1")[0] for k in STORE)))
    ok("geen JS-fouten", not [e for e in errs if "PE " in e], errs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
