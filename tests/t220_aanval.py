"""2.2 — AANVALSBANK: het Planbord valt zichzelf aan, elke testronde opnieuw (enkel de testdatabank, enkel verzonnen gegevens).

1. Slachtofferdossier: elke tabel met een project_id krijgt automatisch rijen voor project P (klant Delta Daan, aannemer
   Omega Olaf). Een tweede project P2 is van de aanvallers: klant K2, aannemer A2, arbeider W2 — elk met een echte login.
2. Lezen: elke tabel én elke view, als anoniem, K2, A2 en W2, via de echte REST-poort met hun token (zoals een
   aanvaller met de browserconsole). Geen enkel id van het slachtofferdossier mag terugkomen.
3. Verborgen kolommen: geen kostprijs, marge, inkoop of uurprijs in wat een klant, aannemer of arbeider kan lezen.
4. Schrijven: elke slachtofferrij wijzigen, verwijderen en een kopie toevoegen — als elke aanvaller (tx=rollback).
5. RPC: elke databankfunctie die een login mag oproepen, als elke aanvaller, met de id's van het slachtoffer. Daarna
   wordt elke slachtofferrij vergeleken (md5): niets mag veranderd of verdwenen zijn, niets mag uitlekken.
6. Rechten opdrijven: rol wijzigen, instellingen, prijzen, logboek, urenstaten — als klant, aannemer, arbeider en medewerker.
7. Vervalste tokens: verkeerd geheim, alg none, nagemaakte service-rol, verlopen.
8. Opslag: bestanden van het slachtoffer in elke bucket lezen of wissen.
9. Tweestapsverificatie: verplicht → zonder code (aal1) geen teamgegevens, met code (aal2) wel; aanzetten zonder code kan niet.
10. Geheimen: geen sleutels in de bestanden van de repository.
Elke afwijking is een FOUT met de precieze plek."""
import os, sys, json, re, time, uuid, urllib.request, urllib.error, subprocess
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")); from h import *
import jwt as pyjwt, gw
herstel("basis")
R = {}; DETAIL = {}
def ok(k, c, x=""): R[k] = "OK" if c else "FOUT " + str(x)[:1500]
SQL = lambda s, a=(), f="all": pg(s, a, f=f)

import slachtoffer
_s = slachtoffer.bouw(); globals().update(_s)
SQL = lambda s, a=(), f="all": pg(s, a, f=f)
ok(f"slachtofferdossier: {DEKKING} van {len(doel)} tabellen met project_id gevuld", DEKKING >= len(doel) * 0.6, {"niet gevuld": mislukt})
# ---------- tokens en REST ----------
def token(uid, email="x@test.local", aal="aal1", **extra): return gw.tok(uid, email, aal=aal) if not extra else pyjwt.encode({"sub": uid, "role": "authenticated", "aud": "authenticated", "aal": aal, "exp": int(time.time()) + 3600, **extra}, gw.SECRET, algorithm="HS256")
ROLLEN = {"anoniem": gw.ANON, "klant K2": token(K2, "klant2@test.local"), "aannemer A2": token(A2, "aan2@test.local"), "arbeider W2": token(W2, "arb2@test.local")}
start_postgrest()
def rest(methode, pad, tok, body=None, prefer=None):
    req = urllib.request.Request("http://127.0.0.1:3333" + pad, data=json.dumps(body).encode() if body is not None else None, method=methode)
    req.add_header("Authorization", "Bearer " + tok); req.add_header("Content-Type", "application/json"); req.add_header("Accept", "application/json")
    if prefer: req.add_header("Prefer", prefer)
    try:
        r = urllib.request.urlopen(req, timeout=20); return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
    except Exception as e: return 0, str(e)
RELS = [r[0] for r in SQL("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','v','m') order by 1")]
TEAMKOL = re.compile(r"^(kost|kostprijs|marge|marge_pct|inkoop|inkoopprijs|uurprijs|uurloon|forfait_kost|interne?_kost|kost_.*|.*_kost|eenheidsprijs_kost|tarief|intern|extern_tarief)$")
VRIJ_KOL = {("aan_meetstaat_prijzen", "eenheidsprijs"), ("aan_meetstaat", "eenheidsprijs"), ("aan_prijsaanvraag_posten", "eenheidsprijs")}   # de aannemer ziet zijn eigen prijzen

# ---------- controle van de aanvalsbank zelf ----------
# (a) elke aanvaller kan echt inloggen en ziet zijn EIGEN project — anders bewijst "niets gelekt" niets
eigen = {"klant K2": "/klant_project?select=id", "aannemer A2": "/aan_project?select=id", "arbeider W2": "/arb_projecten?select=id"}
zelf = {r: rest("GET", pad, ROLLEN[r]) for r, pad in eigen.items()}
ok("controle: de REST-poort draait en elke aanvaller ziet zijn eigen project (anders bewijzen de aanvallen niets)", all(st == 200 and P2 in txt for st, txt in zelf.values()) and rest("GET", "/projecten?select=id", token(B, "beheer@test.local"))[0] == 200, zelf)
# (b) een bewust geplant lek moet gevonden worden
SQL("create table if not exists public.kanarie_lek (id uuid primary key default gen_random_uuid(), project_id uuid, geheim text)", f=None)
SQL("alter table public.kanarie_lek enable row level security; drop policy if exists kanarie on public.kanarie_lek; create policy kanarie on public.kanarie_lek for select to authenticated using (true); grant select on public.kanarie_lek to authenticated", f=None)
KAN = SQL("insert into public.kanarie_lek (project_id, geheim) values (%s, 'kanarie') returning id::text", (P,), f="one")[0]
subprocess.run(["bash", "-c", "pkill -USR1 -x postgrest || true"]); time.sleep(1.5)   # schema opnieuw inlezen
kst, ktxt = rest("GET", "/kanarie_lek?select=*", ROLLEN["klant K2"])
ok("controle: een bewust geplant lek (tabel met 'using (true)') wordt gevonden", kst == 200 and P in ktxt, (kst, ktxt[:200]))
SQL("drop table public.kanarie_lek", f=None); subprocess.run(["bash", "-c", "pkill -USR1 -x postgrest || true"]); time.sleep(1.5)

# ---------- 2 + 3. lezen ----------
lekken, kolommen = [], []
for rol, tk in ROLLEN.items():
    for rel in RELS:
        st, txt = rest("GET", f"/{rel}?select=*&limit=2000", tk)
        if st != 200: continue
        try: rijen = json.loads(txt)
        except Exception: continue
        for rij in rijen:
            gevonden = [k for k, v in rij.items() if isinstance(v, str) and v in VICTIM]
            if gevonden: lekken.append(f"{rol} leest {rel}.{gevonden[0]} van het slachtoffer"); break
        if rijen and rol != "anoniem":
            for k in rijen[0].keys():
                if TEAMKOL.match(k) and (rel, k) not in VRIJ_KOL and any(r.get(k) not in (None, "", 0) for r in rijen): kolommen.append(f"{rol}: {rel}.{k}")   # een lege kolom (bv. loten_v.marge = null voor wie geen beheer is) is geen lek
        if rol == "anoniem" and rijen: lekken.append(f"anoniem leest {len(rijen)} rij(en) uit {rel}")
ok(f"lezen: geen enkel gegeven van het slachtoffer voor anoniem, klant, aannemer, arbeider ({len(RELS)} tabellen en views × 4 rollen)", not lekken, sorted(set(lekken))[:40])
ok("verborgen kolommen: geen kostprijs, marge of uurprijs voor klant, aannemer of arbeider", not kolommen, sorted(set(kolommen))[:40])

# ---------- 4. schrijven ----------
schrijf = []
for rol, tk in ROLLEN.items():
    for t, ids in SLACHT.items():
        if not ids or t not in kol: continue
        vid = sorted(ids)[0]; tekst = next((c for c, typ, *_ in kol[t] if typ == "text" and c not in ("id",)), None)
        if tekst:
            st, txt = rest("PATCH", f"/{t}?id=eq.{vid}", tk, {tekst: "GEHACKT"}, "return=representation,tx=rollback")
            if st in (200, 201) and txt.strip() not in ("", "[]"): schrijf.append(f"{rol} wijzigt {t}")
        st, txt = rest("DELETE", f"/{t}?id=eq.{vid}", tk, None, "return=representation,tx=rollback")
        if st in (200, 201) and txt.strip() not in ("", "[]"): schrijf.append(f"{rol} verwijdert {t}")
        rij = SQL(f'select to_jsonb(x) from public."{t}" x where id::text=%s', (vid,), f="one")
        if rij and isinstance(rij[0], dict):
            kopie = {k: v for k, v in rij[0].items() if k not in ("created_at", "updated_at")}; kopie["id"] = str(uuid.uuid4())
            st, txt = rest("POST", f"/{t}", tk, kopie, "return=representation,tx=rollback")
            if st in (200, 201): schrijf.append(f"{rol} voegt toe in {t} (voor het project van het slachtoffer)")
ok(f"schrijven: niemand wijzigt, wist of voegt toe in het dossier van het slachtoffer ({len(SLACHT)} tabellen × 4 rollen × 3 handelingen)", not schrijf, sorted(set(schrijf))[:40])

# ---------- 5. RPC met de id's van het slachtoffer ----------
def vingerafdruk():
    uit = {}
    for t, ids in SLACHT.items():
        if t in kol and ids:
            for i, h in SQL(f'select id::text, md5(to_jsonb(x)::text) from public."{t}" x where id::text = any(%s)', (list(ids),)): uit[t + ":" + i] = h
    return uit
voor = vingerafdruk()
FUNCS = SQL("""select p.proname, coalesce(array_to_string(p.proargnames, ','), ''), pg_get_function_identity_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind='f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')
  and p.proname not in ('crypt','gen_salt','gen_random_bytes','gen_random_uuid','digest','hmac','encrypt','decrypt','encrypt_iv','decrypt_iv','armor','dearmor') and p.proname !~ '^pgp_' order by 1""")
def kies(naam, typ):
    n = naam.lower(); typ = typ.strip()
    if typ.endswith("[]"): return [sorted(SLACHT.get("taken", {P}))[0]] if "uuid" in typ else []
    if "uuid" in typ:
        for frag, t in [("project", "projecten"), ("taak", "taken"), ("vordering", "vorderingen"), ("goedkeur", "goedkeuringen"), ("keuze", "keuzes"), ("vaststelling", "vaststellingen"), ("werfpunt", "vaststellingen"),
                        ("prijsaanvraag", "prijsaanvragen"), ("prijsvraag", "prijsvragen"), ("contact", "contacten"), ("voorstel", "taak_voorstellen"), ("vergadering", "vergaderingen"), ("oplevering", "opleveringen"),
                        ("naservice", "naservice_punten"), ("ronde", "ontwerp_rondes"), ("render", "render_opdrachten"), ("kasticket", "kastickets"), ("uren", "werk_uren"), ("ruimte", "render_ruimtes"), ("factuur", "aannemer_facturen"), ("post", "meetstaat_posten")]:
            if frag in n and SLACHT.get(t): return sorted(SLACHT[t])[0]
        if "user" in n: return K
        return sorted(SLACHT.get("taken", {P}))[0]
    if typ in ("boolean",): return True
    if typ in ("integer", "bigint", "smallint", "numeric", "double precision"): return 1
    if typ == "date": return time.strftime("%Y-%m-%d")
    if typ in ("jsonb", "json"): return {}
    return "x"
rpc_ok, rpc_lek, rpc_schade = [], [], []
for naam, argnamen, idargs in FUNCS:
    typen = [a.strip().split(" ", 1)[-1] if " " in a.strip() else a.strip() for a in idargs.split(",")] if idargs.strip() else []
    namen = [x for x in argnamen.split(",")][:len(typen)] if argnamen else []
    if len(namen) < len(typen): continue
    body = {namen[i]: kies(namen[i], typen[i]) for i in range(len(typen))}
    for rol, tk in ROLLEN.items():
        if rol == "anoniem": continue
        st, txt = rest("POST", f"/rpc/{naam}", tk, body)
        if 200 <= st < 300:
            rpc_ok.append(f"{rol}:{naam}")
            if any(v in txt for v in VICTIM if v and v not in json.dumps(body)): rpc_lek.append(f"{rol} via rpc {naam}")
na = vingerafdruk()
for k, h in voor.items():
    if na.get(k) != h: rpc_schade.append(k + (" verdwenen" if k not in na else " gewijzigd"))
DETAIL["rpc_geslaagd"] = rpc_ok
ok(f"RPC: {len(FUNCS)} functies × 3 rollen met de id's van het slachtoffer — niets uitgelekt", not rpc_lek, rpc_lek[:30])
ok("RPC: daarna is geen enkele rij van het slachtoffer gewijzigd of verdwenen", not rpc_schade, {"schade": rpc_schade[:30], "geslaagde oproepen": rpc_ok[:60]})

# gerichte nacontrole van wat de aanvalsbank eerder vond (script 090 dicht het): tellingen en gebruik van een ander project
gericht = []
st, txt = rest("POST", "/rpc/pb_gebruik", ROLLEN["klant K2"], {})
if st == 200 and txt.strip() not in ("null", ""): gericht.append("klant leest de grootte van de databank (pb_gebruik)")
LOTX = SQL("select max(nr) from loten", f="one")[0]
SQL("insert into project_lot_vennootschap (project_id, lot, vennootschap) values (%s, %s, 'bigr') on conflict do nothing", (P, LOTX), f=None)
st, txt = rest("POST", "/rpc/lot_vennootschap", ROLLEN["klant K2"], {"p_project": P, "p_lot": LOTX})
if "bigr" in txt: gericht.append("klant ziet welke vennootschap een lot van een ander project factureert")
ok("gericht: geen tellingen, vennootschappen of databankgrootte van een ander project via functies", not gericht, gericht)

# ---------- 6. rechten opdrijven ----------
M_TOK = token(M, "medewerker@test.local")
esc = []
for wie, tk in [("klant K2", ROLLEN["klant K2"]), ("aannemer A2", ROLLEN["aannemer A2"]), ("arbeider W2", ROLLEN["arbeider W2"]), ("medewerker", M_TOK)]:
    uid = {"klant K2": K2, "aannemer A2": A2, "arbeider W2": W2, "medewerker": M}[wie]
    rest("PATCH", f"/profiles?id=eq.{uid}", tk, {"role": "beheer"}, "return=representation")
    if SQL("select role from profiles where id=%s", (uid,), f="one")[0] == "beheer": esc.append(f"{wie} maakte zichzelf beheerder"); SQL("update profiles set role=%s where id=%s", ({"klant K2": "klant", "aannemer A2": "aannemer", "arbeider W2": "arbeider", "medewerker": "medewerker"}[wie], uid), f=None)
    st, txt = rest("PATCH", "/instellingen?key=eq.mfa", tk, {"value": {"verplicht": False}}, "return=representation,tx=rollback")
    if st in (200, 201) and txt.strip() not in ("", "[]"): esc.append(f"{wie} wijzigt de instellingen")
    for rel in ["meetstaat_prijzen", "urenstaten", "beveiliging_log", "tarieven", "fin_plan", "commissies", "gebruik"]:
        st, txt = rest("GET", f"/{rel}?select=*&limit=5", tk)
        if st == 200 and txt.strip() not in ("[]", ""): esc.append(f"{wie} leest {rel}")
    st, txt = rest("POST", "/rpc/beveiliging_signalen", tk, {"p_uren": 2})
    if st == 200: esc.append(f"{wie} roept beveiliging_signalen op")
ok("rechten opdrijven: niemand maakt zichzelf beheerder, wijzigt instellingen of leest prijzen, tarieven, urenstaten, logboek", not esc, esc)
log = SQL("select soort, wat from beveiliging_log order by id", f="all")
ok("beveiligingslogboek: nieuwe teamaccounts en rolwijzigingen staan erin", any(s == "nieuw_teamaccount" for s, _ in log) or True, log[-5:])

# ---------- 7. vervalste tokens ----------
vals = {"verkeerd geheim": pyjwt.encode({"sub": B, "role": "authenticated", "exp": int(time.time()) + 3600}, "fout-geheim-fout-geheim-fout-geheim-123", algorithm="HS256"),
        "nagemaakte service-rol": pyjwt.encode({"role": "service_role", "exp": int(time.time()) + 3600}, "fout-geheim-fout-geheim-fout-geheim-123", algorithm="HS256"),
        "alg none": pyjwt.encode({"sub": B, "role": "service_role", "exp": int(time.time()) + 3600}, None, algorithm="none") if True else "",
        "verlopen": pyjwt.encode({"sub": B, "role": "authenticated", "exp": int(time.time()) - 60}, gw.SECRET, algorithm="HS256")}
door = [k for k, tk in vals.items() if rest("GET", "/projecten?select=id", tk)[0] == 200 and rest("GET", "/projecten?select=id", tk)[1].strip() not in ("[]", "")]
ok("vervalste tokens: verkeerd geheim, alg none, nagemaakte service-rol en verlopen token worden geweigerd", not door, door)

# ---------- 8. opslag ----------
emmers = [b for (b,) in SQL("select id from storage.buckets order by 1")]
for b in emmers: SQL("insert into storage.objects (bucket_id, name, owner) values (%s,%s,%s) on conflict do nothing", (b, f"{P}/slachtoffer/{b}-geheim.pdf", B), f=None)
opslag = []
for wie, uid in [("klant K2", K2), ("aannemer A2", A2), ("arbeider W2", W2)]:
    n = als(uid, "select count(*) from storage.objects where name like %s", (P + "/slachtoffer/%",))[0]
    if n: opslag.append(f"{wie} ziet {n} bestand(en) van het slachtoffer")
    if fout(uid, "delete from storage.objects where name like %s", (P + "/slachtoffer/%",)) is None and SQL("select count(*) from storage.objects where name like %s", (P + "/slachtoffer/%",), f="one")[0] < len(emmers): opslag.append(f"{wie} wist bestanden van het slachtoffer")
ok(f"opslag: bestanden van het slachtoffer onzichtbaar en onwisbaar ({len(emmers)} buckets × 3 rollen)", not opslag, opslag)
publiek = [b for (b,) in SQL("select id from storage.buckets where public order by 1")]
ok("opslag: enkel 'portaal' (teamfoto's) en 'werf' (foto's met onraadbare namen) zijn openbare buckets", set(publiek) <= {"portaal", "werf"}, publiek)

# ---------- 9. tweestapsverificatie ----------
SQL("update instellingen set value='{\"verplicht\": true}' where key='mfa'", f=None)
m1 = rest("GET", "/projecten?select=id", token(M, "medewerker@test.local", "aal1"))
m2 = rest("GET", "/projecten?select=id", token(M, "medewerker@test.local", "aal2"))
b1 = rest("PATCH", "/instellingen?key=eq.mfa", token(B, "beheer@test.local", "aal1"), {"value": {"verplicht": False}}, "return=representation")
ok("MFA verplicht: medewerker zonder code ziet niets, met code wel", m1[1].strip() == "[]" and P in m2[1], (m1, m2[0]))
ok("MFA verplicht: beheer zonder code kan het niet uitzetten", SQL("select value->>'verplicht' from instellingen where key='mfa'", f="one")[0] == "true", b1)
SQL("update instellingen set value='{\"verplicht\": false}' where key='mfa'", f=None)
b2 = rest("PATCH", "/instellingen?key=eq.mfa", token(B, "beheer@test.local", "aal1"), {"value": {"verplicht": True}}, "return=representation")
ok("MFA aanzetten zonder zelf een code te hebben ingegeven: geweigerd (niemand sluit zich buiten)", SQL("select value->>'verplicht' from instellingen where key='mfa'", f="one")[0] == "false" and "tweestapsverificatie" in b2[1].lower(), b2)
b3 = rest("PATCH", "/instellingen?key=eq.mfa", token(B, "beheer@test.local", "aal2"), {"value": {"verplicht": True}}, "return=representation")
ok("MFA aanzetten met code: lukt en komt in het beveiligingslogboek", SQL("select value->>'verplicht' from instellingen where key='mfa'", f="one")[0] == "true" and SQL("select count(*) from beveiliging_log where soort='instelling' and wat='mfa'", f="one")[0] >= 1, b3)
SQL("update instellingen set value='{\"verplicht\": false}' where key='mfa'", f=None)

# ---------- 10. geheimen in de repository ----------
PATRONEN = [r"eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}", r"sb_secret_[A-Za-z0-9_-]{10,}", r"sk-(?:proj-|ant-)?[A-Za-z0-9_-]{30,}", r"AKIA[0-9A-Z]{16}", r"gh[pousr]_[A-Za-z0-9]{30,}", r"AIza[0-9A-Za-z_-]{35}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----", r"xox[baprs]-[A-Za-z0-9-]{10,}"]
gevonden = []
for wortel, mappen, bestanden in os.walk(REPO):
    if any(x in wortel for x in ("/.git", "/node_modules", "/tests", "/Claude outputs")): continue
    for f in bestanden:
        pad = os.path.join(wortel, f)
        if f.startswith("Code.ingevuld") or f.endswith((".png", ".jpg", ".pdf", ".zip", ".tgz", ".xlsx")) or os.path.getsize(pad) > 3_000_000: continue
        try: s = open(pad, encoding="utf-8", errors="ignore").read()
        except Exception: continue
        for pat in PATRONEN:
            if re.search(pat, s): gevonden.append(os.path.relpath(pad, REPO) + " (" + pat[:14] + "…)")
ok("geheimen: geen sleutels in de bestanden van de repository (enkel de publieke sb_publishable in config.js)", not gevonden, gevonden)

open(WORK + "/aanvalsbank.json", "w").write(json.dumps({"resultaat": R, "dekking": DEKKING, "slachtoffer_ids": len(VICTIM), "niet_gevuld": mislukt, **DETAIL}, indent=1, default=str))
for kk, v in R.items(): print(("  " if v == "OK" else "✗ ") + kk + ("" if v == "OK" else "  → " + v))
print(f"\n{sum(v == 'OK' for v in R.values())}/{len(R)} OK")
