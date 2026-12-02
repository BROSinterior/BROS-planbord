"""1.82 — Opname onderbroken (oproep, vergrendeld scherm): de teller stopt, een rode melding, verder opnemen als nieuw stuk bij
dezelfde vergadering, opladen in stukken (segment), een kopie bewaren of opladen als nieuwe vergadering, een waarschuwing bij een
te korte opname, en op de verwerkingscomputer de stukken samenvoegen. Chromium met een nep-microfoon; enkel verzonnen testgegevens."""
import os, sys, json, shutil, threading, subprocess; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
herstel("basis")
R = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:600]
def vg(onderwerp, tijd="09:00"):
    return pg("insert into vergaderingen (project_id, onderwerp, datum, tijd, deelnemers, agenda, controleur) values (%s,%s,current_date,%s,'[]','[]',%s) returning id::text", (P, onderwerp, tijd, M))[0]
V1, V2, V3, V4 = vg("Werfvergadering Delta"), vg("Tweede test"), vg("Derde test"), vg("Korte opname")
ok("opslag 'opnames' bestaat", pg("select count(*) from storage.buckets where id='opnames'")[0] == 1)
# --- verwerkingscomputer: stukken samenvoegen (ffmpeg) ---
if shutil.which("ffmpeg"):
    sys.path.insert(0, os.path.join(REPO, "verwerker")); import bros_verwerker as VW
    d = WORK + "/t82"; os.makedirs(d, exist_ok=True)
    for naam, f, t in [("a", 440, 7), ("b", 660, 5)]:
        subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i", f"sine=frequency={f}:duration={t}", "-c:a", "aac", "-movflags", "+frag_keyframe+empty_moov", f"{d}/{naam}.m4a"], check=True)
    open(f"{d}/kapot.m4a", "wb").write(open(f"{d}/a.m4a", "rb").read()[:30000])   # afgebroken stuk (zoals bij een oproep)
    a = VW.Audio({"ffmpeg": "ffmpeg", "ffprobe": shutil.which("ffprobe") or "ffprobe"}, threading.Event())
    n = a.samenvoegen([f"{d}/a.m4a", f"{d}/kapot.m4a", f"{d}/b.m4a"], f"{d}/uit.m4a", d)
    duur = a.probe(f"{d}/uit.m4a")["duur_sec"]
    ok("verwerker: 3 stukken (ook een afgebroken) na elkaar, ± 15 s", n == 3 and 13 < duur < 17, (n, duur))
    try: a.samenvoegen([f"{d}/bestaat-niet.m4a"], f"{d}/x.m4a", d); ok("verwerker: geen leesbaar stuk → duidelijke fout", False)
    except VW.Fout as e: ok("verwerker: geen leesbaar stuk → duidelijke fout", "leesbaar geluid" in e.melding, e.melding)
else:
    print("  (samenvoegen overgeslagen: geen ffmpeg)")
start_postgrest(); poort(); zetapp()
def pwacht(pagina, fn, t=12.0):
    for _ in range(int(t / 0.25)):
        try:
            if fn(): return True
        except Exception: pass
        pagina.wait_for_timeout(250)
    return fn()
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
    p, errs = nieuwe_pagina(b, 1400, 950); p.context.grant_permissions(["microphone"], origin="http://127.0.0.1:55400")
    login(p, "beheer@test.local")
    open_vg = lambda vid: p.evaluate(f"() => {{ S.view='projecten'; S.project='{P}'; S.ptab='vergaderingen'; VG.open='{vid}'; render(); }}")
    open_vg(V1); p.wait_for_timeout(600)
    ok("vergadering: knop Opname starten", pwacht(p, lambda: p.locator('[data-vg-act="rec-start"]').count() == 1), p.locator("main").inner_text()[:400])
    p.check("#vg_ok_rec"); p.locator('[data-vg-act="rec-start"]').click()
    ok("opname loopt (data binnen)", pwacht(p, lambda: p.evaluate("() => !!(VGR.actief && VGR.actief.dataGezien)"), 15))
    p.wait_for_timeout(1500)
    # oproep: de microfoon valt weg
    p.evaluate("() => VGR.actief.stream.getAudioTracks()[0].dispatchEvent(new Event('ended'))"); p.wait_for_timeout(800)
    ok("onderbroken: rode melding met Verder opnemen", "Opname onderbroken" in p.locator("main").inner_text() and p.locator(".vg-rec.vg-rec-onderbroken").count() == 1 and "ONDERBROKEN" in p.locator("#vgRec").inner_text(), p.locator("#vgRec").inner_text())
    t1 = p.evaluate("() => vgrDuur(VGR.actief)"); p.wait_for_timeout(2200); t2 = p.evaluate("() => vgrDuur(VGR.actief)")
    ok("onderbroken: de teller staat stil", t1 == t2 and t1 >= 4, (t1, t2))
    ok("onderbroken: venstertitel waarschuwt", "onderbroken" in p.title().lower(), p.title())
    p.locator('.vg-rec-stuk [data-vg-act="rec-pauze"]').click()
    ok("verder opnemen: stuk 2 loopt", pwacht(p, lambda: p.evaluate("() => VGR.actief && VGR.actief.seg === 2 && !VGR.actief.onderbroken && (VGR.actief.delen[2] || []).length > 0"), 15))
    ok("verder opnemen: titel hersteld, geen rode balk", "onderbroken" not in p.title().lower() and p.locator(".vg-rec.vg-rec-onderbroken").count() == 0)
    p.locator('main [data-vg-act="rec-stop"]').first.click()
    ok("opgeladen in 2 stukken (segment 1 en 2), in de wachtrij", pwacht(p, lambda: pg("select status from vergaderingen where id=%s", (V1,))[0] == "wachtrij", 20)
       and sorted({d.get("segment") for d in pg("select opname->'delen' from vergaderingen where id=%s", (V1,))[0]}) == [1, 2], pg("select status, opname from vergaderingen where id=%s", (V1,)))
    op = pg("select opname from vergaderingen where id=%s", (V1,))[0]
    ok("grootte = som van de delen, kopie op het toestel gewist", op["grootte"] == sum(x["grootte"] for x in op["delen"]) and pwacht(p, lambda: p.evaluate(f"() => !VGR.herstel['{V1}']")), op)
    # bewaking: er komt geen data meer binnen (iPhone na een oproep)
    open_vg(V2); p.wait_for_timeout(500); p.check("#vg_ok_rec"); p.locator('[data-vg-act="rec-start"]').click()
    pwacht(p, lambda: p.evaluate("() => !!(VGR.actief && VGR.actief.dataGezien)"), 15)
    p.evaluate("() => { VGR.actief.laatsteData = Date.now() - 20000; }")
    ok("bewaking: 15 s geen geluid → onderbroken", pwacht(p, lambda: p.evaluate("() => !!(VGR.actief && VGR.actief.onderbroken)"), 4))
    p.locator('main [data-vg-act="rec-stop"]').first.click()
    ok("stoppen na een onderbreking: opgeladen (1 stuk)", pwacht(p, lambda: pg("select status from vergaderingen where id=%s", (V2,))[0] == "wachtrij", 20) and all("segment" not in d for d in pg("select opname->'delen' from vergaderingen where id=%s", (V2,))[0]))
    # gewone pauze zet de bewaking niet af
    # kopie bij een vergadering die intussen al een opname heeft → opladen als nieuwe vergadering
    open_vg(V3); p.wait_for_timeout(500); p.check("#vg_ok_rec"); p.locator('[data-vg-act="rec-start"]').click()
    pwacht(p, lambda: p.evaluate("() => !!(VGR.actief && VGR.actief.dataGezien)"), 15); p.wait_for_timeout(5500)
    pg("""update vergaderingen set status='controle', opname='{"naam":"opname kort.webm","bron":"microfoon","duur_sec":180,"grootte":10,"delen":[]}'::jsonb where id=%s""", (V3,), f=None)
    p.evaluate(f"async () => {{ await refetch('vergaderingen'); }}"); p.wait_for_timeout(300)
    p.locator('#vgRec [data-vg-act="rec-stop"]').click(); p.wait_for_timeout(2500)
    open_vg(V3); p.wait_for_timeout(500)
    mt = p.locator("main").inner_text()
    ok("kopie blijft op het toestel, met 'Opladen als nieuwe vergadering' en 'Bewaren als bestand'", p.locator('[data-vg-act="rec-herstel-nieuw"]').count() == 1 and p.locator('[data-vg-act="rec-herstel-dl"]').count() == 1 and "al een opname van 3:00" in mt.replace("03:00", "3:00"), mt[:900])
    with p.expect_download() as dl: p.locator('[data-vg-act="rec-herstel-dl"]').click()
    ok("bewaren als bestand: download van de kopie", dl.value.suggested_filename.startswith("opname ") and os.path.getsize(dl.value.path()) > 1000, dl.value.suggested_filename)
    p.locator('[data-vg-act="rec-herstel-nieuw"]').click()
    ok("opgeladen als nieuwe vergadering (wachtrij), kopie gewist, oude vergadering ongewijzigd",
       pwacht(p, lambda: pg("select count(*) from vergaderingen where onderwerp='Derde test (opname van dit toestel)' and status='wachtrij'")[0] == 1, 20)
       and pg("select status, opname->>'naam' from vergaderingen where id=%s", (V3,)) == ("controle", "opname kort.webm") and pwacht(p, lambda: p.evaluate(f"() => !VGR.herstel['{V3}']")))
    # waarschuwing bij een te korte opname
    pg("""update vergaderingen set status='controle', tijd='09:00', opname=jsonb_build_object('naam','opname.m4a','bron','microfoon','duur_sec',180,'grootte',10,'delen','[]'::jsonb,
          'geupload_op', (current_date + time '09:42')::timestamp at time zone 'UTC') where id=%s""", (V4,), f=None)
    p.evaluate("async () => { await refetch('vergaderingen'); }"); open_vg(V4); p.wait_for_timeout(500)
    ok("waarschuwing: opname van 3 min, 42 min na het begin opgeladen", "maar 03:00 lang" in p.locator("main").inner_text() or "maar 3:00 lang" in p.locator("main").inner_text(), p.locator("main").inner_text()[:600])
    p.screenshot(path=WORK + "/shots/t82-kort.png")
    ok("geen JS-fouten", not [e for e in errs if "PE " in e], errs)
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
