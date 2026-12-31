"""Gedeelde opbouw voor de aanvalsbank (t220) en de XSS-proef (t221): aanvallers K2/A2/W2 op hun eigen project P2,
arbeider W1 op project P, en een automatisch gevuld slachtofferdossier voor project P (elke tabel met project_id)."""
import json, re, time, uuid
from h import *
def bouw():
    SQL = lambda s, a=(), f="all": pg(s, a, f=f)
    # ---------- 0. aanvallers en hun eigen project ----------
    P2 = "aaaaaaaa-0000-0000-0000-0000000000f2"
    K2, A2, W2, W1 = "22222222-0000-0000-0000-0000000000a1", "22222222-0000-0000-0000-0000000000a2", "22222222-0000-0000-0000-0000000000a3", "22222222-0000-0000-0000-0000000000a4"
    for uid, mail, naam, rol in [(K2, "klant2@test.local", "Tau Tim", "klant"), (A2, "aan2@test.local", "Sigma Sam", "aannemer"), (W2, "arb2@test.local", "Omega Olaf", "arbeider"), (W1, "arb1@test.local", "Delta Daan", "arbeider")]:
        SQL("insert into auth.users (id, email, raw_user_meta_data) values (%s,%s,%s) on conflict do nothing", (uid, mail, json.dumps({"name": naam})), f=None)
        SQL("insert into profiles (id, email, name, role, active) values (%s,%s,%s,%s,true) on conflict (id) do update set role=excluded.role, active=true", (uid, mail, naam, rol), f=None)
    SQL("insert into projecten (id, klant, naam, status) values (%s,'Tau Tim','Aanvallersproject','lopend') on conflict do nothing", (P2,), f=None)
    CK2, CA2 = str(uuid.uuid4()), str(uuid.uuid4())
    SQL("insert into contacten (id, soort, naam, email, user_id) values (%s,'klant','Tau Tim','klant2@test.local',%s)", (CK2, K2), f=None)
    SQL("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Sigma Sam','aan2@test.local',%s)", (CA2, A2), f=None)
    SQL("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'bouwheer'),(%s,%s,'aannemer')", (P2, CK2, P2, CA2), f=None)
    SQL("insert into project_arbeiders (project_id, user_id) values (%s,%s),(%s,%s)", (P2, W2, P, W1), f=None)
    # het slachtoffer: klant K en aannemer A van project P (uit de basis), met contactfiches
    CKV = SQL("select id::text from contacten where user_id=%s", (K,), f="one"); CKV = CKV[0] if CKV else None
    CAV = SQL("select id::text from contacten where user_id=%s", (A,), f="one")
    if not CAV:
        CAV = str(uuid.uuid4()); SQL("insert into contacten (id, soort, naam, email, user_id) values (%s,'aannemer','Omega Olaf','aan@x.be',%s)", (CAV, A), f=None)
    else: CAV = CAV[0]
    SQL("insert into project_contacten (project_id, contact_id, rol) values (%s,%s,'aannemer') on conflict do nothing", (P, CAV), f=None)

    # ---------- 1. slachtofferdossier: elke tabel met project_id automatisch vullen ----------
    kol = {}
    for t, c, typ, nul, dflt, udt in SQL("select table_name, column_name, data_type, is_nullable, column_default, udt_name from information_schema.columns c where table_schema='public' and table_name in (select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE') order by table_name, ordinal_position"):
        kol.setdefault(t, []).append((c, typ, nul == "YES", dflt, udt))
    fk = {}
    for t, c, rt in SQL("""select tc.table_name, kcu.column_name, ccu.table_name from information_schema.table_constraints tc
          join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
          join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
          where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'"""):
        fk[(t, c)] = rt
    checks = {}
    for t, d in SQL("select conrelid::regclass::text, pg_get_constraintdef(oid) from pg_constraint where contype='c' and connamespace='public'::regnamespace"):
        for c, waarden in re.findall(r"\(?\(?(\w+)\)?(?:::text)? = ANY \(\(?ARRAY\[([^\]]+)\]", d):
            checks.setdefault((t.replace("public.", ""), c), [w.strip().split("::")[0].strip("'") for w in waarden.split(",")])
        for c, w in re.findall(r"\((\w+) = '([^']+)'::text\)", d): checks.setdefault((t.replace("public.", ""), c), [w])
    SLACHT = {"projecten": {P}}   # tabel → id's van het slachtoffer
    GEBRUIKERS = {"klant_id": K, "aannemer_id": A}
    def waarde(t, c, typ, udt, poging):
        if (t, c) in fk:
            rt = fk[(t, c)]
            if rt == "projecten": return P
            if rt == "profiles": return {"user_id": W1 if t in ("werk_uren", "kastickets", "werk_dagen", "inzet") else K}.get(c, B)
            if rt == "contacten": return CAV if "aannemer" in t or c in ("contact_id",) and poging % 2 else (CKV or CAV)
            ids = list(SLACHT.get(rt, [])) or [x[0] for x in SQL(f'select id::text from public."{rt}" limit 1')] if any(cc == "id" for cc, *_ in kol.get(rt, [])) else []
            if ids: return ids[0]
            r = SQL(f'select * from public."{rt}" limit 1', f="one"); return None if not r else r[0]
        if (t, c) in checks: v = checks[(t, c)]; return v[poging % len(v)]
        if c in ("project_id",): return P
        if typ == "uuid": return str(uuid.uuid4()) if c == "id" else (K if "user" in c else str(uuid.uuid4()))
        if typ in ("text", "character varying"): return {"email": "slachtoffer@test.local", "status": "open", "rol": "aannemer"}.get(c, "slachtoffer-" + c)
        if typ in ("integer", "bigint", "smallint"): return 1
        if typ == "numeric" or typ.startswith("double") or typ == "real": return 1
        if typ == "boolean": return poging % 2 == 1
        if typ == "date": return time.strftime("%Y-%m-%d")
        if typ.startswith("timestamp"): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        if typ.startswith("time"): return "09:00"
        if typ in ("jsonb", "json"): return "[]" if poging % 2 else "{}"
        if typ == "ARRAY": return "{}"
        return None
    doel = [t for t in kol if any(c == "project_id" for c, *_ in kol[t])]
    gevuld, mislukt = set(), {}
    for ronde in range(4):
        for t in doel:
            if t in gevuld: continue
            for poging in range(4):
                cols, vals = [], []
                for c, typ, nul, dflt, udt in kol[t]:
                    if dflt is not None and c != "project_id": continue
                    if nul and c != "project_id" and (t, c) not in fk and not (t, c) in checks: continue
                    if nul and (t, c) in fk and fk[(t, c)] not in ("projecten", "contacten", "profiles") and c != "project_id": continue
                    v = waarde(t, c, typ, udt, poging)
                    if v is None and not nul: break
                    cols.append('"' + c + '"'); vals.append(v)
                else:
                    try:
                        r = SQL(f'insert into public."{t}" ({", ".join(cols)}) values ({", ".join(["%s"] * len(vals))}) returning *', tuple(vals), f="one")
                        rid = r[0] if r else None
                        if any(c == "id" for c, *_ in kol[t]): SLACHT.setdefault(t, set()).add(str(SQL(f'select id::text from public."{t}" where project_id=%s order by 1 limit 1', (P,), f="one")[0]))
                        gevuld.add(t); mislukt.pop(t, None); break
                    except Exception as e: mislukt[t] = str(e).split("\n")[0][:160]
    for t in doel:   # ook wat er al was (basis)
        if any(c == "id" for c, *_ in kol[t]):
            for (i,) in SQL(f'select id::text from public."{t}" where project_id=%s', (P,)): SLACHT.setdefault(t, set()).add(i)
    DEKKING = len([t for t in doel if SQL(f'select count(*) from public."{t}" where project_id=%s', (P,), f="one")[0] > 0])
    # ok(f"slachtofferdossier: {DEKKING} van {len(doel)} tabellen met project_id gevuld", DEKKING >= len(doel) * 0.6, {"niet gevuld": mislukt})
    VICTIM = set(); [VICTIM.update(v) for v in SLACHT.values()]; VICTIM.update([P, K, A] + ([CKV] if CKV else []) + [CAV, W1])
    VICTIM.discard(None); VICTIM = {v for v in VICTIM if isinstance(v, str) and len(v) == 36}   # enkel uuid's (een id '1' komt overal voor)


    return dict(P2=P2, K2=K2, A2=A2, W2=W2, W1=W1, CK2=CK2, CA2=CA2, CKV=CKV, CAV=CAV, SLACHT=SLACHT, VICTIM=VICTIM, DEKKING=DEKKING, doel=doel, mislukt=mislukt, kol=kol)
