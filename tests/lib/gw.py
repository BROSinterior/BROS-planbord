"""Testpoort: Supabase-auth (wachtwoord 'test'), REST-proxy naar PostgREST, Drive-script-mock, statische app."""
import http.server, socketserver, json, time, threading, urllib.request, urllib.error, os, base64, uuid, psycopg, jwt, mimetypes
WORK = os.environ.get("PB_WORK", "/tmp/pbtest")
SECRET = "testgeheim-testgeheim-testgeheim-1234"; DSN = "host=/tmp port=5444 dbname=bros user=postgres"
APP = WORK + "/app"; DRIVE_LOG = []; AGENDA = []; PDF = open(WORK + "/factuur.pdf", "rb").read() if os.path.exists(WORK + "/factuur.pdf") else b""
def tok(uid, email, role="authenticated", aal="aal1"):
    return jwt.encode({"sub": uid, "email": email, "role": role, "aud": "authenticated", "aal": aal, "amr": [{"method": "totp" if aal == "aal2" else "password", "timestamp": int(time.time())}], "exp": int(time.time()) + 3600 * 8, "iat": int(time.time())}, SECRET, algorithm="HS256")
# 2.2: tweestapsverificatie zoals Supabase (TOTP) — code 123456 is altijd juist in de tests
FACTOREN = {}   # uid → [{id, factor_type, status, friendly_name, ...}]
def gebruiker(uid, email): return {"id": uid, "email": email, "aud": "authenticated", "role": "authenticated", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z", "factors": FACTOREN.get(uid, [])}
def sessie(uid, email, aal="aal1"): return {"access_token": tok(uid, email, aal=aal), "token_type": "bearer", "expires_in": 28800, "expires_at": int(time.time()) + 28800, "refresh_token": uid + "|" + email + "|" + aal, "user": gebruiker(uid, email)}
ANON = jwt.encode({"role": "anon", "exp": int(time.time()) + 3600 * 24 * 30}, SECRET, algorithm="HS256")
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "*"); self.send_header("Access-Control-Allow-Methods", "*"); self.send_header("Access-Control-Expose-Headers", "*")
    def do_OPTIONS(self): self.send_response(204); self._cors(); self.end_headers()
    def _json(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self._cors(); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def _body(self):
        n = int(self.headers.get("Content-Length") or 0); return self.rfile.read(n) if n else b""
    def _user(self):
        a = self.headers.get("Authorization", "")[7:]
        try: return jwt.decode(a, SECRET, algorithms=["HS256"], audience="authenticated")
        except Exception: return None
    def do_GET(self): self._route("GET")
    def do_POST(self): self._route("POST")
    def do_PATCH(self): self._route("PATCH")
    def do_DELETE(self): self._route("DELETE")
    def do_PUT(self): self._route("PUT")
    def do_HEAD(self): self._route("HEAD")
    def _route(self, m):
        p = self.path
        if p.startswith("/auth/v1/token"):
            b = json.loads(self._body() or b"{}")
            aal = "aal1"
            if "refresh_token" in b: uid, email, *rest = b["refresh_token"].split("|"); aal = rest[0] if rest else "aal1"
            else:
                if b.get("password") != "test": return self._json(400, {"error": "invalid_grant", "error_description": "Invalid login credentials"})
                with psycopg.connect(DSN) as c: r = c.execute("select id::text, email from auth.users where lower(email)=lower(%s)", (b.get("email"),)).fetchone()
                if not r: return self._json(400, {"error": "invalid_grant", "error_description": "Invalid login credentials"})
                uid, email = r
            return self._json(200, sessie(uid, email, aal))
        if p.startswith("/auth/v1/factors"):   # 2.2: MFA (enroll, challenge, verify, unenroll)
            u = self._user()
            if not u: return self._json(401, {"msg": "geen login"})
            uid = u["sub"]; deel = p.split("?")[0].split("/")[4:]; b = json.loads(self._body() or b"{}") if m in ("POST", "PUT") else {}
            if m == "POST" and not deel:
                f = {"id": str(uuid.uuid4()), "factor_type": "totp", "status": "unverified", "friendly_name": b.get("friendly_name", ""), "created_at": "2026-12-31T00:00:00Z", "updated_at": "2026-12-31T00:00:00Z"}
                FACTOREN.setdefault(uid, []).append(f)
                return self._json(200, {"id": f["id"], "type": "totp", "friendly_name": f["friendly_name"], "totp": {"qr_code": "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>", "secret": "TESTGEHEIM234567", "uri": "otpauth://totp/BROS:test?secret=TESTGEHEIM234567"}})
            f = next((x for x in FACTOREN.get(uid, []) if deel and x["id"] == deel[0]), None)
            if not f: return self._json(404, {"msg": "factor niet gevonden"})
            if m == "DELETE":
                FACTOREN[uid] = [x for x in FACTOREN[uid] if x["id"] != f["id"]]; return self._json(200, {"id": f["id"]})
            if len(deel) > 1 and deel[1] == "challenge": return self._json(200, {"id": str(uuid.uuid4()), "type": "totp", "expires_at": int(time.time()) + 300})
            if len(deel) > 1 and deel[1] == "verify":
                if str(b.get("code")) != "123456": return self._json(422, {"code": "mfa_verification_failed", "msg": "Invalid TOTP code entered", "error_code": "mfa_verification_failed"})
                f["status"] = "verified"; return self._json(200, sessie(uid, u.get("email", ""), "aal2"))
            return self._json(400, {"msg": "onbekend"})
        if p.startswith("/auth/v1/user"):
            u = self._user(); return self._json(200 if u else 401, gebruiker(u["sub"], u.get("email", "")) if u else {"msg": "geen login"})
        if p.startswith("/auth/v1/logout"): self.send_response(204); self._cors(); self.end_headers(); return
        if p.startswith("/auth/v1/"): return self._json(200, {})
        if p.startswith("/rest/v1/"):
            body = self._body() if m in ("POST", "PATCH", "PUT", "DELETE") else None
            req = urllib.request.Request("http://127.0.0.1:3333" + p[len("/rest/v1"):], data=body, method=m)
            for k, v in self.headers.items():
                if k.lower() in ("authorization", "content-type", "accept", "prefer", "range", "range-unit", "accept-profile", "content-profile"): req.add_header(k, v)
            if not self.headers.get("Authorization") or self.headers.get("Authorization", "").endswith("undefined"): req.add_header("Authorization", "Bearer " + ANON)
            req.add_header("X-Forwarded-For", self.client_address[0]); req.add_header("User-Agent", self.headers.get("User-Agent", "test"))   # 1.76: zoals Supabase (IP en browser bij goedkeuren)
            try: r = urllib.request.urlopen(req, timeout=30); code, data, hdrs = r.status, r.read(), r.headers
            except urllib.error.HTTPError as e: code, data, hdrs = e.code, e.read(), e.headers
            self.send_response(code); self._cors()
            for k in ("Content-Type", "Content-Range", "Preference-Applied", "Location"):
                if hdrs.get(k): self.send_header(k, hdrs.get(k))
            self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data); return
        if p.startswith("/storage/v1/"):   # 1.80: opslag — uploaden en lezen zoals Supabase, met de RLS-regels van storage.objects
            return self._opslag(m, p[len("/storage/v1"):])
        if p.startswith("/drive"):
            b = json.loads(self._body() or b"{}"); DRIVE_LOG.append(b); a = b.get("action")
            if a == "bestand":
                if b.get("id") == "00000000-0000-0000-0000-00000000dead": return self._json(200, {"ok": False, "error": "Document niet gevonden."})
                return self._json(200, {"ok": True, "mime": "application/pdf", "b64": base64.b64encode(PDF).decode()})
            if a == "yukikoppel": return self._json(200, {"ok": True, "document": b.get("_doc")})
            if a == "yukifactuur": return self._json(200, {"ok": True, "proef": True, "regels": [{"tarief": r.get("tarief"), "excl": r.get("excl"), "omschrijving": b.get("omschrijving"), "btwcode": ""} for r in b.get("regels", [])], "klant": "Test", "datum": "2026-11-16", "vervaldag": "2026-12-01", "waarschuwingen": ["test"], "xml": "<SalesInvoices/>"})
            if a == "agendaweek": return self._json(200, {"ok": True, "items": AGENDA})   # 1.73: testafspraken uit de Google Agenda
            if a == "put":   # 1.76: bestand bewaren in de projectmap (de pdf blijft in DRIVE_LOG)
                fid = "drv-" + uuid.uuid4().hex[:12]
                return self._json(200, {"ok": True, "file": {"id": fid, "name": b.get("name"), "path": b.get("subpath"), "url": "https://drive.google.com/file/d/" + fid, "size": len(b.get("base64") or "") * 3 // 4}})
            if a == "opleveringmail":   # 1.85: zoals het Drive-script — document: naar de klant(en) met e-mail + gemaild_op; punten: aannemers met open punten
                with psycopg.connect(DSN) as c:
                    if b.get("soort") == "document":
                        rs = c.execute("select k.email from oplevering_documenten d join project_contacten pc on pc.project_id = d.project_id and pc.rol in ('bouwheer','contactpersoon') join contacten k on k.id = pc.contact_id where d.id = %s and k.email <> '' order by k.email", (b.get("id"),)).fetchall()
                        naar = [r[0] for r in rs]
                        if naar: c.execute("update oplevering_documenten set gemaild_op = now(), gemaild_naar = %s where id = %s", (naar, b.get("id"))); c.commit()
                        return self._json(200, {"ok": True, "naar": naar})
                    if b.get("soort") == "punten":
                        rs = c.execute("select distinct k.email from vaststellingen v join contacten k on k.id = v.contact_id where v.oplevering_id = %s and v.status = 'open' and k.email <> '' order by 1", (b.get("id"),)).fetchall()
                        return self._json(200, {"ok": True, "naar": [r[0] for r in rs]})
                return self._json(200, {"ok": True, "naar": []})
            if a == "mwmail":   # 1.76: zoals het Drive-script: wie nog niet gemeld werd en een e-mailadres heeft
                with psycopg.connect(DSN) as c:
                    rs = c.execute("update goedkeuring_aannemers a set gemeld_op = now() from contacten k where k.id = a.contact_id and a.goedkeuring_id = %s and a.gemeld_op is null and k.email <> '' returning k.email", (b.get("id"),)).fetchall(); c.commit()
                return self._json(200, {"ok": True, "naar": [r[0] for r in rs], "zonder": []})
            return self._json(200, {"ok": True})
        if p.startswith("/app/"):
            f = os.path.join(APP, p[5:].split("?")[0]) or APP
            if os.path.isdir(f): f = os.path.join(f, "index.html")
            if not os.path.exists(f): self.send_response(404); self.end_headers(); return
            data = open(f, "rb").read(); self.send_response(200); self.send_header("Content-Type", mimetypes.guess_type(f)[0] or "application/octet-stream"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data); return
        self.send_response(404); self.end_headers()
    def _als(self, uid, sql, args):
        with psycopg.connect(DSN) as c:
            cur = c.cursor(); cur.execute("set local role authenticated"); cur.execute("select set_config('request.jwt.claim.sub',%s,true)", (uid,))
            cur.execute(sql, args); r = cur.fetchall() if cur.description else None; c.commit(); return r
    def _opslag(self, m, p):
        from urllib.parse import unquote, urlparse
        pad = unquote(urlparse(p).path); u = self._user()
        if m == "POST" and pad.startswith("/object/sign/"):   # createSignedUrl(s)
            bucket = pad[len("/object/sign/"):].split("/")[0]; b = json.loads(self._body() or b"{}")
            paden = b.get("paths") or ["/".join(pad[len("/object/sign/"):].split("/")[1:])]
            if not u: return self._json(400, {"error": "Unauthorized", "message": "geen login"})
            mag = {r[0] for r in (self._als(u["sub"], "select name from storage.objects where bucket_id=%s and name = any(%s)", (bucket, paden)) or [])}
            uit = [{"path": x, "signedURL": f"/object/sign/{bucket}/{x}?token=t" if x in mag else None, "error": None if x in mag else "Either the object does not exist or you do not have access to it"} for x in paden]
            return self._json(200, uit if b.get("paths") else (uit[0] if uit[0]["signedURL"] else {"error": "not found"}))
        if m in ("POST", "PUT") and pad.startswith("/object/"):
            bucket, naam = pad[len("/object/"):].split("/", 1); data = self._body()
            if not u: return self._json(400, {"statusCode": "403", "error": "Unauthorized", "message": "geen login"})
            ct = self.headers.get("Content-Type", "")
            if ct.startswith("multipart/form-data") and "boundary=" in ct:   # supabase-js stuurt een Blob als formulier: enkel het bestand telt
                bnd = ("--" + ct.split("boundary=")[1].split(";")[0].strip('"')).encode()
                for part in data.split(bnd):
                    kop, _, inhoud = part.partition(b"\r\n\r\n")
                    if inhoud and b"filename" in kop:
                        data = inhoud[:-2] if inhoud.endswith(b"\r\n") else inhoud; break
            try: self._als(u["sub"], "insert into storage.objects (bucket_id, name, owner, metadata) values (%s,%s,%s,jsonb_build_object('size', %s::bigint))", (bucket, naam, u["sub"], len(data)))
            except psycopg.Error as e: return self._json(400, {"statusCode": "403", "error": "Unauthorized", "message": "new row violates row-level security policy"})
            OPSLAG[bucket + "/" + naam] = data
            return self._json(200, {"Key": bucket + "/" + naam, "Id": str(uuid.uuid4())})
        if m == "GET" and (pad.startswith("/object/sign/") or pad.startswith("/object/public/")):
            k = pad.split("/", 3)[3]
            if k not in OPSLAG: self.send_response(404); self._cors(); self.end_headers(); return
            data = OPSLAG[k]; self.send_response(200); self._cors(); self.send_header("Content-Type", "image/jpeg"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data); return
        if m == "GET" and pad.startswith("/object/") and pad.count("/") >= 3:   # 1.84: download (met login) — enkel wat de RLS van storage.objects toelaat
            bucket, naam = pad[len("/object/"):].split("/", 1)
            if not u: return self._json(400, {"statusCode": "403", "error": "Unauthorized", "message": "geen login"})
            if not self._als(u["sub"], "select 1 from storage.objects where bucket_id=%s and name=%s", (bucket, naam)) or (bucket + "/" + naam) not in OPSLAG:
                return self._json(400, {"statusCode": "404", "error": "not_found", "message": "Object not found"})
            data = OPSLAG[bucket + "/" + naam]; self.send_response(200); self._cors(); self.send_header("Content-Type", "application/pdf" if naam.endswith(".pdf") else "application/octet-stream"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data); return
        return self._json(400, {"error": "niet ondersteund in de test"})
OPSLAG = {}
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
def start(port=55400):
    srv = S(("127.0.0.1", port), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv
