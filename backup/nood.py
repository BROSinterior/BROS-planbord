"""BROS — noodoverzicht (1.94). Zie LEESMIJ.md §9.
Maakt elke nacht (na de back-up) een LEESBARE kopie van het Planbord die zonder internet werkt:
  - index.html + data.js : een app die in de browser opent (dubbelklik), met alle projecten van de laatste 12 maanden,
                           contacten, taken, meetstaten (met kost en marge), facturatie, werf, verslagen en documenten;
  - bestanden/           : de bestanden uit het Planbord zelf (werffoto's, overeenkomsten, opleveringen, ontwerpen,
                           aannemersfacturen …), zonder geluidsopnames en kastickets;
  - pdf/                 : per project één pdf, om op de gsm offline te bewaren (Drive-app › Offline beschikbaar).
De map staat in Google Drive (BROS/Noodoverzicht), zodat de laptop ze offline kan bewaren. Documenten uit de Drive-
projectmappen worden gelinkt naar ../PROJECTEN/… (offline als die map offline beschikbaar is) en naar Drive online.

LEEST enkel (de database met de leesrol bros_backup via psql, de spiegel op de SSD). SCHRIJFT enkel in de eigen map
(merkteken .bros-noodoverzicht); een bestaande map zonder dat merkteken wordt nooit aangeraakt.
Gebruik: python3 nood.py DOELMAP SPIEGELMAP APP_HTML     (verbinding: omgevingsvariabele NOOD_DSN + PGPASSFILE)
Exitcode 0 = klaar · 1 = fout. Laatste regel = samenvatting."""
import html, json, os, shutil, subprocess, sys, time

BUCKETS = ("werf", "overeenkomsten", "opleveringen", "ontwerp", "aannemerfacturen", "portaal", "offertes", "plan2cad", "renders")   # niet: opnames, kastickets
STATUS = {"lopend": "Lopend", "offerte": "Offerte", "voorlopig": "Voorlopig opgeleverd", "on_hold": "On hold", "afgerond": "Afgerond", "verloren": "Verloren"}

SQL = r"""
with sel as (
  select p.id from public.projecten p
  where p.status in ('lopend', 'offerte', 'voorlopig', 'on_hold')
     or coalesce(p.definitief_opgeleverd_op, p.voorlopig_opgeleverd_op, p.opgeleverd_op, p.updated_at::date) >= current_date - interval '12 months'
     or p.updated_at >= now() - interval '12 months'
)
select json_build_object(
  'gemaakt', now(),
  'schema', (select value->>'versie_schema' from public.instellingen where key = 'app'),
  'projecten', (select coalesce(json_agg(p order by p.nummer desc nulls last), '[]') from public.projecten p where p.id in (select id from sel)),
  'fasen', (select coalesce(json_agg(json_build_object('nr', nr, 'naam', naam) order by nr), '[]') from public.fasen),
  'loten', (select coalesce(json_agg(json_build_object('nr', nr, 'naam', naam, 'marge', marge) order by nr), '[]') from public.loten),
  'team', (select coalesce(json_agg(json_build_object('id', id, 'naam', name, 'initialen', initials, 'rol', role, 'functie', functie, 'email', email, 'actief', active) order by name), '[]') from public.profiles where role in ('beheer', 'medewerker', 'arbeider')),
  'contacten', (select coalesce(json_agg(json_build_object('id', id, 'soort', soort, 'naam', naam, 'bedrijf', bedrijf, 'contactpersoon', contactpersoon, 'email', email, 'email2', email2,
      'gsm', gsm, 'tel', tel, 'adres', adres, 'postcode', postcode, 'gemeente', gemeente, 'btw', btw_nummer, 'vakgebied', vakgebied, 'notities', notities, 'actief', actief) order by naam), '[]') from public.contacten),
  'project_contacten', (select coalesce(json_agg(json_build_object('project_id', project_id, 'contact_id', contact_id, 'rol', rol, 'loten', loten, 'notitie', notitie)), '[]') from public.project_contacten where project_id in (select id from sel)),
  'taken', (select coalesce(json_agg(json_build_object('id', id, 'project_id', project_id, 'titel', titel, 'fase', fase_nr, 'wie', assignee, 'start', start, 'eind', eind, 'status', status,
      'notitie', notitie, 'afspraak', afspraak, 'van', afspraak_van, 'tot', afspraak_tot, 'adres', afspraak_adres) order by eind nulls last, titel), '[]') from public.taken where project_id in (select id from sel)),
  'notities', (select coalesce(json_agg(json_build_object('id', id, 'project_id', project_id, 'soort', soort, 'titel', titel, 'datum', datum, 'inhoud', inhoud, 'klant', klant_zichtbaar) order by datum desc nulls last), '[]') from public.notities where project_id in (select id from sel)),
  'documenten', (select coalesce(json_agg(json_build_object('project_id', project_id, 'naam', naam, 'pad', pad, 'url', url, 'mime', mime, 'gewijzigd', gewijzigd, 'klant', gedeeld, 'aannemers', gedeeld_aannemers) order by pad, naam), '[]') from public.documenten where project_id in (select id from sel)),
  'meetstaat', (select coalesce(json_agg(json_build_object('id', m.id, 'project_id', m.project_id, 'lot', m.lot, 'code', m.code, 'groep', m.groep, 'omschrijving', m.omschrijving, 'locatie', m.locatie,
      'eenheid', m.eenheid, 'hoeveelheid', m.hoeveelheid, 'btw', m.btw, 'status', m.status, 'kost_ep', pr.eenheidsprijs, 'marge', coalesce(pr.marge, l.marge), 'basis_ep', b.ep, 'commissie', cm.aandeel,
      -- klantprijs = zelfde rekenregel als public.ms_ep_commissie (script 078), hier uitgeschreven: de leesrol roept geen functies van het Planbord aan
      'ep', case when coalesce(cm.aandeel, 0) > 0 then round(b.ep / (1 - least(cm.aandeel, 0.9)), 2) else b.ep end, 'volgorde', m.volgorde) order by m.lot, m.volgorde, m.code), '[]')
      from public.meetstaat_posten m join public.loten l on l.nr = m.lot left join public.meetstaat_prijzen pr on pr.post_id = m.id
      cross join lateral (select round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2) as ep) b
      left join lateral (select sum(cp.aandeel) as aandeel from public.commissie_posten cp where cp.post_id = m.id) cm on true
      where m.project_id in (select id from sel)),
  'vorderingen', (select coalesce(json_agg(json_build_object('id', id, 'project_id', project_id, 'nr', nr, 'soort', soort, 'omschrijving', omschrijving, 'datum', datum, 'factuurnummer', factuurnummer,
      'excl', bedrag_excl, 'btw', btw_bedrag, 'status', status, 'vervaldag', vervaldag, 'betaald_op', betaald_op, 'open', open_bedrag) order by nr), '[]') from public.vorderingen where project_id in (select id from sel)),
  'betalingen', (select coalesce(json_agg(json_build_object('vordering_id', vordering_id, 'project_id', project_id, 'datum', datum, 'bedrag', bedrag) order by datum), '[]') from public.vordering_betalingen where project_id in (select id from sel)),
  'aannemer_facturen', (select coalesce(json_agg(json_build_object('project_id', project_id, 'aannemer', aannemer_naam, 'nummer', nummer, 'datum', datum, 'vervaldag', vervaldag, 'excl', bedrag_excl,
      'btw', btw_bedrag, 'omschrijving', omschrijving, 'status', status, 'betaald_op', betaald_op, 'pdf', pdf_path) order by datum), '[]') from public.aannemer_facturen where project_id in (select id from sel)),
  'goedkeuringen', (select coalesce(json_agg(json_build_object('project_id', project_id, 'soort', soort, 'titel', titel, 'status', status, 'excl', totaal_excl, 'incl', totaal_incl,
      'voorgelegd_op', voorgelegd_op, 'beslist_op', beslist_op, 'beslist_naam', beslist_naam) order by voorgelegd_op), '[]') from public.goedkeuringen where project_id in (select id from sel)),
  'werfpunten', (select coalesce(json_agg(json_build_object('project_id', project_id, 'nr', nr, 'titel', titel, 'omschrijving', omschrijving, 'ruimte', ruimte, 'lot', lot, 'status', status,
      'prioriteit', prioriteit, 'deadline', deadline, 'contact_id', contact_id, 'opmerking', opmerking) order by nr), '[]') from public.vaststellingen where project_id in (select id from sel)),
  'werf_updates', (select coalesce(json_agg(json_build_object('project_id', project_id, 'week', week, 'tekst', tekst) order by week desc), '[]') from public.werf_updates where project_id in (select id from sel)),
  'commissies', (select coalesce(json_agg(json_build_object('id', c.id, 'project_id', c.project_id, 'partner', coalesce(k.naam, c.partner), 'soort', c.soort, 'waarde', c.waarde, 'opmerking', c.opmerking,
      'uitbetaald', (select coalesce(sum(b.bedrag), 0) from public.commissie_betalingen b where b.commissie_id = c.id))), '[]')
      from public.commissies c left join public.contacten k on k.id = c.contact_id where c.project_id in (select id from sel)),
  'uren', (select coalesce(json_object_agg(project_id, u), '{}') from (select project_id, sum(uren) as u from public.uren where project_id in (select id from sel) group by project_id) x)
)
"""


def lees_db():
    dsn = os.environ.get("NOOD_DSN", "")
    r = subprocess.run(["psql", dsn, "-tAX", "-v", "ON_ERROR_STOP=1", "-c", SQL], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError("database: " + (r.stderr.strip().splitlines() or ["?"])[0][:200])
    return json.loads(r.stdout)


def bestanden(spiegel, doel, pids):
    """kopie van de Planbord-bestanden van de gekozen projecten (incrementeel), met een index per project"""
    bron = os.path.join(spiegel, "opslag"); uit = os.path.join(doel, "bestanden"); index = {}; houden = set(); n = grootte = 0
    for b in BUCKETS:
        root = os.path.join(bron, b)
        for d, _, fs in os.walk(root):
            for f in fs:
                src = os.path.join(d, f); rel = os.path.relpath(src, root).replace(os.sep, "/")
                eerste = rel.split("/")[0]
                if b != "offertes" and eerste not in pids:
                    continue
                dst = os.path.join(uit, b, rel); houden.add(os.path.normpath(dst))
                st = os.stat(src)
                if not os.path.exists(dst) or os.path.getsize(dst) != st.st_size or int(os.path.getmtime(dst)) != int(st.st_mtime):
                    os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(src, dst + ".part"); os.replace(dst + ".part", dst)
                index.setdefault(eerste if eerste in pids else "_overig", []).append({"b": b, "pad": b + "/" + rel, "naam": f, "kb": round(st.st_size / 1024)})
                n += 1; grootte += st.st_size
    for d, _, fs in os.walk(uit, topdown=False):   # wat niet meer in het Planbord staat (of van een project buiten de selectie), weg uit de eigen map
        for f in fs:
            p = os.path.normpath(os.path.join(d, f))
            if p not in houden:
                os.remove(p)
        if d != uit and not os.listdir(d):
            os.rmdir(d)
    return index, n, grootte


def eur(x):
    try:
        v = float(x or 0)
    except (TypeError, ValueError):
        return ""
    s = f"{abs(v):,.2f}".replace(",", " ").replace(".", ",").replace(" ", ".")
    return ("− " if v < 0 else "") + "€ " + s


def dmy(s):
    s = str(s or "")[:10]
    return f"{s[8:10]}/{s[5:7]}/{s[0:4]}" if len(s) == 10 and s[4] == "-" else s


def pdf_project(p, D, pad):
    """één pdf per project voor de gsm (PyMuPDF; ontbreekt dat, dan geen pdf's)"""
    import pymupdf
    e = lambda x: html.escape(str(x if x is not None else ""))
    van = lambda k: [x for x in D[k] if x.get("project_id") == p["id"]]
    team = {t["id"]: t["naam"] for t in D["team"]}; con = {c["id"]: c for c in D["contacten"]}; lot = {l["nr"]: l["naam"] for l in D["loten"]}
    h = [f"<h1>{e(p.get('nummer') or '')} · {e(p.get('klant') or '')}</h1><p class='sub'>{e(p.get('naam') or '')} — {e(STATUS.get(p.get('status'), p.get('status')))} — stand van {e(dmy(D['gemaakt']))} {e(str(D['gemaakt'])[11:16])}</p>"]
    rg = lambda k, v: f"<p><b>{e(k)}</b> — {v}</p>"   # geen tabellen: PyMuPDF zet kolombreedtes niet betrouwbaar
    h.append("<h2>Gegevens</h2>" + "".join(rg(k, e(v)) for k, v in [
        ("Adres", " ".join(x for x in [p.get("adres"), p.get("postcode"), p.get("gemeente")] if x)), ("Gsm", " · ".join(x for x in [p.get("gsm1"), p.get("gsm2")] if x)),
        ("E-mail", " · ".join(x for x in [p.get("email1"), p.get("email2")] if x)), ("Lead", team.get(p.get("lead"), "")),
        ("Start – eind", f"{dmy(p.get('start'))} – {dmy(p.get('eind'))}" if p.get("start") or p.get("eind") else ""), ("Drive-map", p.get("drive_map") or "")] if v))
    pc = van("project_contacten")
    if pc:
        h.append("<h2>Contacten</h2>" + "".join(rg(x.get("rol") or "contact", "<b>" + e(con.get(x["contact_id"], {}).get("naam")) + "</b> " + e(" · ".join(y for y in [con.get(x["contact_id"], {}).get("gsm") or con.get(x["contact_id"], {}).get("tel"), con.get(x["contact_id"], {}).get("email")] if y))) for x in pc))
    open_t = [t for t in van("taken") if t.get("status") != "done"]
    if open_t:
        h.append("<h2>Open taken</h2>" + "".join(f"<p>{e(dmy(t.get('eind')) or '—')} · {e(t.get('titel'))} <i>{e(team.get(t.get('wie'), ''))}</i></p>" for t in open_t))
    ms = [r for r in van("meetstaat") if r.get("status") != "vervallen"]
    if ms:
        tot = kost = com = 0.0; rij = []
        for nr in sorted({r["lot"] for r in ms}):
            rs = [r for r in ms if r["lot"] == nr]; st = 0.0
            for r in rs:
                q = float(r.get("hoeveelheid") or 0); v = q * float(r.get("ep") or 0); k = q * float(r.get("kost_ep") or 0); c = q * (float(r.get("ep") or 0) - float(r.get("basis_ep") or 0))
                if r.get("status") == "minwerk": v, k, c = -abs(v), -abs(k), -abs(c)
                st += v; tot += v; kost += k; com += c
            rij.append(rg(f"{nr} · {lot.get(nr, '')}", e(eur(st))))
        h.append("<h2>Meetstaat (excl. btw)</h2>" + "".join(rij) + rg("Totaal klantprijs", "<b>" + e(eur(tot)) + "</b>") + rg("Kostprijs", e(eur(kost))) + rg("Marge", e(eur(tot - kost - com))) + (rg("Commissie", e(eur(com))) if abs(com) > 0.005 else ""))
    vs = van("vorderingen")
    if vs:
        h.append("<h2>Facturatie</h2>" + "".join(f"<p><b>{e(v.get('factuurnummer') or 'nr ' + str(v.get('nr')))}</b> · {e(dmy(v.get('datum')))} · {e(v.get('omschrijving'))} — {e(eur(v.get('excl')))} excl. — {e(v.get('status'))}{(' — open ' + e(eur(v.get('open')))) if v.get('open') else ''}</p>" for v in vs))
    wp = [w for w in van("werfpunten") if w.get("status") not in ("opgelost", "afgesloten", "gesloten")]
    if wp:
        h.append("<h2>Open werfpunten</h2>" + "".join(f"<p><b>#{e(w.get('nr'))}</b> {e(w.get('ruimte') or '')} — {e(w.get('titel') or w.get('omschrijving'))}</p>" for w in wp))
    docs = van("documenten")
    if docs:
        h.append(f"<h2>Documenten in Drive ({len(docs)})</h2><p class='klein'>" + "<br>".join(e((d.get("pad") + "/" if d.get("pad") else "") + d.get("naam", "")) for d in docs[:400]) + "</p>")
    css = "body{font-family:sans-serif;font-size:10pt} h1{font-size:16pt;margin:0} h2{font-size:12pt;margin:14pt 0 4pt} p{margin:1pt 0} .sub{color:#555} .klein{font-size:8pt}"
    story = pymupdf.Story(html="".join(h), user_css=css)
    w = pymupdf.DocumentWriter(pad + ".part"); mb = pymupdf.paper_rect("a4"); ruimte = mb + (36, 36, -36, -36)
    meer = 1
    while meer:
        dev = w.begin_page(mb); meer, _ = story.place(ruimte); story.draw(dev); w.end_page()
    w.close(); os.replace(pad + ".part", pad)


def main():
    doel, spiegel, app_html = sys.argv[1], sys.argv[2], sys.argv[3]
    merk = os.path.join(doel, ".bros-noodoverzicht")
    if os.path.isdir(doel) and os.listdir(doel) and not os.path.exists(merk):
        raise RuntimeError(f"{doel} bestaat al en is niet van het noodoverzicht — niets aangeraakt")
    os.makedirs(doel, exist_ok=True); open(merk, "a").close()
    D = lees_db()
    pids = {p["id"] for p in D["projecten"]}
    index, n, grootte = bestanden(spiegel, doel, pids)
    D["bestanden"] = index
    D["drive_basis"] = os.environ.get("NOOD_DRIVE_BASIS", "../")   # van BROS/Noodoverzicht naar BROS/PROJECTEN/…
    with open(os.path.join(doel, "data.js.part"), "w", encoding="utf-8") as f:
        f.write("/* BROS noodoverzicht — gemaakt " + str(D["gemaakt"]) + ". Vertrouwelijk: klant- en prijsgegevens. */\nwindow.NOOD = ")
        json.dump(D, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    os.replace(os.path.join(doel, "data.js.part"), os.path.join(doel, "data.js"))
    shutil.copyfile(app_html, os.path.join(doel, "index.html"))
    open(os.path.join(doel, "LEES MIJ.txt"), "w", encoding="utf-8").write(
        "BROS noodoverzicht — een leesbare kopie van het Planbord, elke nacht vernieuwd door de Mac mini.\n\n"
        "Laptop: open index.html (dubbelklik). Werkt zonder internet als deze map in Google Drive 'offline beschikbaar' staat.\n"
        "Gsm: de map pdf/ — in de Drive-app per bestand 'Offline beschikbaar maken'.\n\n"
        "Alleen lezen: wijzigingen doe je in het Planbord. Vertrouwelijk: klantgegevens, prijzen, kost en marge.\n")
    pdfs = 0; pdf_fout = ""
    pmap = os.path.join(doel, "pdf"); os.makedirs(pmap, exist_ok=True); gemaakt = set()
    try:
        import pymupdf  # noqa: F401
        for p in D["projecten"]:
            naam = "".join(ch for ch in f"{p.get('nummer') or ''} {p.get('klant') or ''} {p.get('naam') or ''}".strip() if ch not in '/\\:*?"<>|')[:120] + ".pdf"
            pdf_project(p, D, os.path.join(pmap, naam)); gemaakt.add(naam); pdfs += 1
        for f in os.listdir(pmap):
            if f.endswith(".pdf") and f not in gemaakt:
                os.remove(os.path.join(pmap, f))
    except ImportError:
        pdf_fout = " (geen pdf's: PyMuPDF ontbreekt)"
    print(f"{len(D['projecten'])} projecten, {len(D['contacten'])} contacten, {n} bestanden ({grootte / 1048576:.0f} MB), {pdfs} pdf's{pdf_fout}")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, ValueError) as e:
        print("noodoverzicht: " + str(e)[:200])
        sys.exit(1)
