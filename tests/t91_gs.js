// Code.gs 1.91 (script 079): uitbetaling van een commissie → mail aan de partner met de stand (één keer per uitbetaling),
// geen mail zonder e-mailadres, link naar het juiste portaal; uitnodiging 'enkel commissie' met een eigen tekst.
// Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const props = { SERVICE_KEY: "sb_secret_test" }; let cache = {}; const mails = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, Set, Map, encodeURIComponent, decodeURIComponent, parseInt, isNaN,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] == null ? null : props[k], getProperties: () => Object.assign({}, props), setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d, tz, f) => new Date(d).toISOString().slice(0, 10), getUuid: () => "x" }, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail() { } }, UrlFetchApp: {} };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { commissieMail, portaalInvite };", ctx); const T = ctx.__t;
vm.runInContext(`portaalMail = function (to, subject, text, html) { this.__mail({ to, subject, text, html }); }; caller = function (token, beheer) { if (!beheer) throw new Error("x"); return { id: "B", name: "Phil", role: "beheer" }; };
  portaalLink = function () { return { link: "https://link.test/x", userId: "U9", bestaand: false }; };`, ctx);
ctx.__mail = (m) => mails.push(m);
const B1 = "aaaaaaaa-0000-0000-0000-0000000000b1", B2 = "aaaaaaaa-0000-0000-0000-0000000000b2";
let db;
function reset() {
  db = { bet: [{ id: B1, commissie_id: "C1", datum: "2026-12-06", bedrag: 250, omschrijving: "factuur 2026-031" }, { id: B2, commissie_id: "C2", datum: "2026-12-06", bedrag: 10, omschrijving: "" }],
    cm: [{ id: "C1", project_id: "P1", contact_id: "K1" }, { id: "C2", project_id: "P1", contact_id: "K2" }],
    con: [{ id: "K1", naam: "Omega Olaf", contactpersoon: "Olaf", email: "partner@x.be", user_id: "U1" }, { id: "K2", naam: "Sigma Sam", contactpersoon: "", email: "", user_id: null }],
    prof: [{ id: "U1", role: "aannemer", active: true }] };
  mails.length = 0; cache = {};
}
ctx.pbAdmin = (p0, m, body) => {
  const p = decodeURIComponent(p0); let x;
  if (p.startsWith("/rest/v1/rpc/commissie_stand")) return [{ totaal: 1450.4, gefact: 900, verschuldigd: 600.5, uitbetaald: 250 }];
  if (p.startsWith("/rest/v1/commissie_betalingen")) return db.bet.filter(b => p.includes("id=eq." + b.id));
  if (p.startsWith("/rest/v1/commissies")) return db.cm.filter(c => p.includes("id=eq." + c.id));
  if (p.startsWith("/rest/v1/contacten")) return db.con.filter(c => p.includes("id=eq." + c.id));
  if (p.startsWith("/rest/v1/projecten")) return [{ nummer: "260099", klant: "Delta Daan", naam: "Renovatie" }];
  if (p.startsWith("/rest/v1/profiles")) return db.prof.filter(u => p.includes("id=eq." + u.id));
  return [];
};
reset();
let r = T.commissieMail({ token: "t", id: B1 });
const m = mails[0] || {};
ok("uitbetaling → mail aan de partner", r.ok && mails.length === 1 && m.to === "partner@x.be" && /Uitbetaling commissie · Delta Daan · Renovatie/.test(m.subject), [r, mails]);
ok("mail: bedrag, datum, omschrijving en de stand (nog te goed = verdiend − uitbetaald)", /€ 250,00/.test(m.text) && /06\/12\/2026/.test(m.text) && /factuur 2026-031/.test(m.text) && /Verdiend .*€ 600,50/.test(m.text) && /Nog te goed: € 350,50/.test(m.text) && /Voorzien: € 1\.450,40/.test(m.text), m.text);
ok("mail: link naar het aannemersportaal (login met rol aannemer) en aanhef met de contactpersoon", /aannemer\//.test(m.html) && /^Beste Olaf,/.test(m.text));
ok("mail: geen posten of prijzen", !/meetstaat|marge/i.test(m.text));
mails.length = 0; r = T.commissieMail({ token: "t", id: B1 });
ok("dezelfde uitbetaling niet twee keer mailen", r.ok && r.al && mails.length === 0, r);
r = T.commissieMail({ token: "t", id: B2 });
ok("partner zonder e-mailadres → geen mail, geen fout", r.ok && r.naar.length === 0 && mails.length === 0, r);
reset(); db.prof[0].role = "klant"; T.commissieMail({ token: "t", id: B1 });
ok("login met rol klant → link naar het klantenportaal", mails.length === 1 && /\/klant\//.test(mails[0].html) && !/aannemer\//.test(mails[0].html));
reset(); db.con[0].user_id = null; T.commissieMail({ token: "t", id: B1 });
ok("zonder login → mail zonder portaallink", mails.length === 1 && !/github\.io/.test(mails[0].html));
let fout = null; try { T.commissieMail({ token: "t", id: "geen-uuid" }); } catch (e) { fout = e.message; }
ok("ongeldige verwijzing wordt geweigerd", !!fout);
// ---------- uitnodiging 'enkel commissie' ----------
reset(); r = T.portaalInvite({ token: "t", email: "partner@x.be", naam: "Olaf", contact_id: "", rol: "aannemer", commissie: true });
ok("uitnodiging enkel commissie: eigen onderwerp en tekst, link naar het aannemersportaal", r.ok && mails.length === 1 && /Je commissie bij BROS/.test(mails[0].subject) && /commissie van de projecten die je bij ons aanbracht/.test(mails[0].text) && !/werfpunten/i.test(mails[0].text) && /https:\/\/link\.test\/x/.test(mails[0].text), [r, mails[0] && mails[0].subject]);
mails.length = 0; T.portaalInvite({ token: "t", email: "aan@x.be", naam: "Jan", contact_id: "", rol: "aannemer" });
ok("gewone aannemersuitnodiging ongewijzigd (werfpunten)", mails.length === 1 && /werfpunten/i.test(mails[0].text) && /aannemersportaal/.test(mails[0].subject));
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
