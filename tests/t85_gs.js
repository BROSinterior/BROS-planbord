// Code.gs 1.85 (script 074): mails van de oplevering — het document (PV, aanvulling, bevestiging) naar de klant met de
// gecontroleerde pdf in bijlage, de punten per aannemer (zonder bedragen), de bevestiging na een goedkeuring op afstand en de
// herinnering voor een niet-bevestigde ontvangst. Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path"), crypto = require("crypto");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 600); };
let cache = {}; const mails = []; const patches = []; let props = { SERVICE_KEY: "sb_secret_test", PLANBORD_URL: "https://test.supabase.co" };
const PDF = Buffer.from("%PDF-1.4 test PV O1"), ANDER = Buffer.from("%PDF-1.4 gewijzigd");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const blob = (buf) => ({ buf, naam: "", type: "", getBytes() { return [...buf].map(x => x > 127 ? x - 256 : x); }, setContentType(t) { this.type = t; return this; }, setName(n) { this.naam = n; return this; } });
let driveBuf = PDF, opslagBuf = PDF, opslagCode = 200; const fetches = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, getProperties: () => Object.assign({}, props), setProperty(k, v) { props[k] = v; }, deleteProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { DigestAlgorithm: { SHA_256: "SHA_256" }, computeDigest: (a, bytes) => [...crypto.createHash("sha256").update(Buffer.from(bytes.map(x => (x + 256) % 256))).digest()].map(x => x > 127 ? x - 256 : x) },
  Logger: { log() { } }, ContentService: {}, Session: { getScriptTimeZone: () => "Europe/Brussels" }, MailApp: { getRemainingDailyQuota: () => 100 },
  DriveApp: { getFileById: (id) => ({ getBlob: () => blob(driveBuf) }) },
  UrlFetchApp: { fetch: (url) => { fetches.push(url); return { getResponseCode: () => opslagCode, getBlob: () => blob(opslagBuf) }; } },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => mails.push({ to, subject, text, opt: opt || {} }) } };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { opleveringMail, opleveringHerinneringen };", ctx); const T = ctx.__t;
const P = "dddddddd-8500-0000-0000-000000000001", O = "aaaaaaaa-8500-0000-0000-000000000001", D = "bbbbbbbb-8500-0000-0000-000000000001", D2 = "bbbbbbbb-8500-0000-0000-000000000002";
const CK = "cccccccc-8500-0000-0000-000000000001", CK2 = "cccccccc-8500-0000-0000-000000000002", CA = "cccccccc-8500-0000-0000-00000000000a", CB = "cccccccc-8500-0000-0000-00000000000b";
const DOCS = { [D]: { id: D, oplevering_id: O, project_id: P, soort: "pv", nr: 0, pad: P + "/" + O + "/pv.pdf", sha256: sha(PDF), drive_id: "drvPV" },
               [D2]: { id: D2, oplevering_id: O, project_id: P, soort: "aanvulling", nr: 1, pad: P + "/" + O + "/aanvulling-1.pdf", sha256: sha(PDF), drive_id: null, gemaild_op: "2026-11-20T10:00:00Z" } };
let OPL = { id: O, nr: 1, datum: "2026-12-07", besluit: "met", status: "getekend", omvang: "volledig", project_id: P, klant_teken: { wijze: "scherm" } };
const PUNTEN = [{ id: "v1", opl_nr: 1, aanvulling: 0, titel: "Kras werkblad", omschrijving: "Werkblad bijwerken", ruimte: "Keuken", deadline: "2026-12-31", contact_id: CA },
                { id: "v2", opl_nr: 2, aanvulling: 0, titel: "Plint", omschrijving: "", ruimte: "Living", deadline: null, contact_id: CB },
                { id: "v3", opl_nr: 3, aanvulling: 2, titel: "Nog niet in een aanvulling", omschrijving: "", ruimte: "Bad", deadline: null, contact_id: CA }];
let wie = { id: "m", name: "Noa", role: "medewerker" };
ctx.callerAny = (tok) => { if (tok !== "ok") throw new Error("Geen login meegestuurd."); return wie; };
ctx.pbAdmin = (p, m, b) => {
  if (m === "patch") { patches.push([p, b]); return []; }
  if (p.startsWith("/rest/v1/oplevering_documenten?id=eq.")) { const id = p.match(/id=eq\.([0-9a-f-]{36})/)[1]; return DOCS[id] ? [Object.assign({}, DOCS[id])] : []; }
  if (p.startsWith("/rest/v1/oplevering_documenten?oplevering_id=")) return [];   // nog geen aanvulling
  if (p.startsWith("/rest/v1/oplevering_documenten?ontvangen_op=is.null")) return [DOCS[D2]];
  if (p.startsWith("/rest/v1/opleveringen")) return [Object.assign({}, OPL)];
  if (p.startsWith("/rest/v1/projecten")) return [{ id: P, nummer: "260099", klant: "Delta Daan", naam: "Renovatie", adres: "Teststraat 12", postcode: "2018", gemeente: "Antwerpen", lead: "lead" }];
  if (p.startsWith("/rest/v1/project_contacten")) return [{ contact_id: CK }, { contact_id: CK2 }];
  if (p.startsWith("/rest/v1/contacten")) return [{ id: CK, naam: "Delta Daan", contactpersoon: "", email: "klant@test.local", user_id: "uk" }, { id: CK2, naam: "Tau Tim", contactpersoon: "", email: "tim@test.local", user_id: null },
    { id: CA, naam: "Omega Olaf", contactpersoon: "Olaf", email: "olaf@test.local", user_id: "ua" }, { id: CB, naam: "Sigma Sam", contactpersoon: "", email: "sam@test.local", user_id: null }].filter(c => p.includes(c.id));
  if (p.startsWith("/rest/v1/vaststellingen")) return PUNTEN.map(x => Object.assign({}, x));
  if (p.startsWith("/rest/v1/profiles")) return [{ name: "Noa", email: "noa@test.local" }];
  return [];
};
const alles = (m) => m.subject + "\n" + m.text + "\n" + (m.opt.htmlBody || "");
let r;
// document
try { T.opleveringMail({ soort: "document", id: D, token: "fout" }); r = "geen fout"; } catch (e) { r = e.message; }
ok("zonder login geen mail", /login/.test(r) && !mails.length, r);
wie = { id: "k", name: "Delta Daan", role: "klant" }; r = T.opleveringMail({ soort: "document", id: D, token: "ok" });
ok("een klant kan geen document laten mailen", !r.ok && !mails.length, r);
wie = { id: "m", name: "Noa", role: "medewerker" }; r = T.opleveringMail({ soort: "document", id: D, token: "ok" });
const pv = mails.slice();
ok("PV naar beide klanten, met de pdf in bijlage (naam met O1)", r.ok && pv.length === 2 && pv.every(m => m.opt.attachments && m.opt.attachments[0].naam === "Proces-verbaal van voorlopige oplevering O1.pdf" && m.opt.attachments[0].type === "application/pdf"), [r, pv.map(m => [m.to, m.subject])]);
ok("mail: werfadres, controlecode (SHA-256), portaal en ontvangst bevestigen", pv.every(m => alles(m).includes(sha(PDF)) && /Teststraat 12/.test(m.subject)) && /Ik heb dit ontvangen/.test(pv[0].opt.htmlBody) && /BROS-planbord\/klant/.test(pv[0].opt.htmlBody) && /antwoorden/.test(pv[1].text), pv[0].text);
ok("gemaild_op en gemaild_naar in de databank", patches.some(([p, b]) => p.includes("oplevering_documenten?id=eq." + D) && b.gemaild_op && b.gemaild_naar.length === 2), patches);
ok("de bijlage komt van Drive als de vingerafdruk klopt (geen opslag nodig)", fetches.length === 0, fetches);
driveBuf = ANDER; mails.length = 0; cache = {};
r = T.opleveringMail({ soort: "document", id: D, token: "ok" });
ok("Drive-kopie gewijzigd → de exacte pdf uit de opslag", r.ok && fetches.length === 1 && /\/storage\/v1\/object\/opleveringen\//.test(fetches[0]) && mails.length === 2, [r, fetches]);
opslagBuf = ANDER; mails.length = 0; cache = {}; try { T.opleveringMail({ soort: "document", id: D, token: "ok" }); r = "geen fout"; } catch (e) { r = e.message; }
ok("klopt de vingerafdruk nergens → niets versturen", /vingerafdruk/.test(r) && !mails.length, r);
driveBuf = PDF; opslagBuf = PDF; cache = {}; OPL = Object.assign({}, OPL, { status: "ter_ondertekening" }); mails.length = 0;
r = T.opleveringMail({ soort: "document", id: D, token: "ok" });
ok("PV ter goedkeuring: onderwerp 'Ter goedkeuring', vraag om goed te keuren in het portaal", r.ok && /^Ter goedkeuring: Proces-verbaal/.test(mails[0].subject) && /keur het goed/.test(mails[0].text), mails[0] && [mails[0].subject, mails[0].text.slice(0, 300)]);
OPL = Object.assign({}, OPL, { status: "getekend" });
// punten per aannemer
mails.length = 0; r = T.opleveringMail({ soort: "punten", id: O, token: "ok" });
const olaf = mails.find(m => m.to === "olaf@test.local"), sam = mails.find(m => m.to === "sam@test.local");
ok("elke aannemer enkel zijn eigen punten, niet de punten van een nog niet opgemaakte aanvulling", r.ok && mails.length === 2 && /Kras werkblad/.test(olaf.text) && !/Plint/.test(olaf.text) && !/Nog niet in een aanvulling/.test(olaf.text) && /Plint/.test(sam.text) && !/Kras/.test(sam.text), mails.map(m => [m.to, m.text]));
ok("aannemer: werfadres i.p.v. klantnaam, foto vragen, geen bedragen", mails.every(m => /Teststraat 12/.test(m.subject) && !/Delta Daan/.test(alles(m)) && /met een foto/.test(m.text) && !/€/.test(alles(m))) && /BROS-planbord\/aannemer/.test(olaf.opt.htmlBody), mails.map(m => m.subject));
// akkoord op afstand
OPL = Object.assign({}, OPL, { status: "getekend", klant_teken: { wijze: "portaal", door: "k", naam: "Delta Daan", hoedanigheid: "eigenaar", email: "klant@test.local", op: "2026-12-08T09:00:00Z", ip: "1.2.3.4", sha256: sha(PDF) } });
mails.length = 0; r = T.opleveringMail({ soort: "akkoord", id: O, token: "ok" });
ok("akkoord: enkel door de klant zelf", r.ok === false && !mails.length, r);
wie = { id: "x", name: "Iemand", role: "klant" }; r = T.opleveringMail({ soort: "akkoord", id: O, token: "ok" });
ok("akkoord: een andere klant-login → niets", r.ok && !mails.length, r);
wie = { id: "k", name: "Delta Daan", role: "klant" }; r = T.opleveringMail({ soort: "akkoord", id: O, token: "ok" });
ok("akkoord: melding aan de projectleider (met IP) + bevestiging aan de klant (met SHA-256)", r.ok && mails.length === 2 && mails[0].to === "noa@test.local" && /1\.2\.3\.4/.test(mails[0].opt.htmlBody) && mails[1].to === "klant@test.local" && alles(mails[1]).includes(sha(PDF)), mails.map(m => [m.to, m.subject]));
r = T.opleveringMail({ soort: "akkoord", id: O, token: "ok" });
ok("akkoord: maar één keer", r.ok && mails.length === 2, r);
// herinnering
mails.length = 0; patches.length = 0; OPL = Object.assign({}, OPL, { status: "getekend" });
T.opleveringHerinneringen();
ok("herinnering: één mail aan de klant met login (niet aan wie geen portaal heeft), herinnerd_op gezet", mails.length === 1 && mails[0].to === "klant@test.local" && /Herinnering: bevestig de ontvangst/.test(mails[0].subject) && patches.some(([p, b]) => p.includes(D2) && b.herinnerd_op), [mails.map(m => m.to), patches]);
T.opleveringHerinneringen();
ok("herinnering: hoogstens één keer per dag", mails.length === 1, mails.length);
Object.entries(R).forEach(([k, v]) => console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v)));
console.log(`\n${Object.values(R).filter(x => x === "OK").length}/${Object.keys(R).length} OK`);
