// Code.gs 1.87 (script 076): het traject na de oplevering — herinneringen opleverpunten (3 werkdagen vóór, op de dag, wekelijks
// daarna, max 3, escalatie na de 2e keer te laat), financiële afsluiting (mail + taak), aannemers melden (voorlopig/definitief,
// wie punten heeft niet dubbel), automatisch definitief enkel zonder open punten (anders één melding), tevredenheid melden.
// Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const props = { SERVICE_KEY: "sb_secret_test" }; let cache = {}; const mails = [], gmails = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, Set, Map, encodeURIComponent, decodeURIComponent, parseInt, isNaN,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] == null ? null : props[k], getProperties: () => Object.assign({}, props), setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d, tz, f) => f === "H" ? "10" : new Date(d).toISOString().slice(0, 10) }, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => gmails.push({ to, subject, text, opt: opt || {} }) }, UrlFetchApp: {} };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { opleverpuntenHerinneren, finAfsluiting, trjAannemersMelden, naserviceOpleveringen, tevredenheidMelden, trjWerkdagen, opleveringTraject };", ctx); const T = ctx.__t;
vm.runInContext(`portaalMail = function (to, subject, text, html) { this.__mail({ to, subject, text, html }); }; mailRuimte = function () { return true }; opleveringPv = function (id) { this.__pv.push(id); return { ok: true }; };`, ctx);
ctx.__mail = (m) => mails.push(m); ctx.__pv = [];
let db, log;
const P = "P1", LEAD = "L1";
function reset() {
  db = { proj: [{ id: P, nummer: "260099", klant: "Delta Daan", naam: "Renovatie", adres: "Teststraat 12", lead: LEAD, fase_nr: 15, restpunten_af_op: "2026-12-07", voorlopig_opgeleverd_op: "2026-12-01", oplevering_termijn_maanden: 12, definitief_opgeleverd_op: null }],
    opl: [{ id: "O1", nr: 1, project_id: P, status: "getekend", besluit: "met", betaling: { inhouding: 1200 } }], punten: [], docs: [], ns: [],
    con: [{ id: "CA", naam: "Omega Olaf", contactpersoon: "Olaf", email: "aan@x.be", user_id: "UA" }, { id: "CB", naam: "Sigma Sam", contactpersoon: "", email: "aan2@x.be", user_id: null }],
    pc: [{ project_id: P, contact_id: "CA", rol: "aannemer" }, { project_id: P, contact_id: "CB", rol: "aannemer" }],
    vord: [], bet: [], taken: [], tv: [] };
  log = []; mails.length = 0; gmails.length = 0; cache = {}; delete props.OPL_PUNTEN_DAG; ctx.__pv.length = 0;
}
const ids = (p, kol) => { const m = p.match(new RegExp(kol + "=in\\.\\(([^)]*)\\)")); return m ? m[1].split(",") : []; };
ctx.pbAdmin = (p0, m, body) => {
  const p = decodeURIComponent(p0); log.push([m, p, body]); let x;
  if (p.startsWith("/rest/v1/klant_tevredenheid")) { if (m === "patch") { const t = db.tv.find(z => p.includes(z.id)); Object.assign(t, body); return null; } return p.includes("limit=1") ? [] : db.tv.filter(t => !t.gemeld_op); }
  if (p.startsWith("/rest/v1/projecten")) {
    if (m === "patch") { const pr = db.proj.find(z => p.includes("id=eq." + z.id)); if (pr) Object.assign(pr, body); return null; }
    if ((x = p.match(/id=eq\.([^&]+)/))) return db.proj.filter(z => z.id === x[1]);
    if (p.includes("restpunten_af_op=not.is.null&fin_check_op=is.null")) return db.proj.filter(z => z.restpunten_af_op && !z.fin_check_op && !z.definitief_opgeleverd_op);
    if (p.includes("aannemers_voorlopig_op.is.null")) return db.proj.filter(z => z.voorlopig_opgeleverd_op && (!z.aannemers_voorlopig_op || (z.definitief_opgeleverd_op && !z.aannemers_definitief_op)));
    if (p.includes("voorlopig_opgeleverd_op=not.is.null&definitief_pv_drive_id=is.null")) return db.proj.filter(z => z.voorlopig_opgeleverd_op && !z.definitief_pv_drive_id);
    return db.proj.filter(z => ids(p, "id").includes(z.id));
  }
  if (p.startsWith("/rest/v1/profiles")) return [{ id: LEAD, name: "Noa", email: "noa@test.local" }];
  if (p.startsWith("/rest/v1/project_contacten")) return db.pc.filter(z => p.includes("project_id=eq." + z.project_id));
  if (p.startsWith("/rest/v1/contacten")) return db.con.filter(c => ids(p, "id").includes(c.id));
  if (p.startsWith("/rest/v1/opleveringen")) return db.opl.filter(o => (!p.includes("project_id=eq.") || p.includes("project_id=eq." + o.project_id)) && ["getekend", "bevestigd"].includes(o.status));
  if (p.startsWith("/rest/v1/oplevering_documenten")) return db.docs.filter(d => ids(p, "oplevering_id").includes(d.oplevering_id));
  if (p.startsWith("/rest/v1/vaststellingen")) {
    if (m === "patch") { const v = db.punten.find(z => p.includes("id=eq." + z.id)); Object.assign(v, body); return null; }
    if (p.includes("project_id=eq.")) return db.punten.filter(v => v.contact_id);
    if (p.includes("status=not.in.(gecontroleerd,vervallen)")) return db.punten.filter(v => ids(p, "oplevering_id").includes(v.oplevering_id) && !["gecontroleerd", "vervallen"].includes(v.status));
    return db.punten.filter(v => ids(p, "oplevering_id").includes(v.oplevering_id) && v.status === "open" && v.contact_id && v.deadline);
  }
  if (p.startsWith("/rest/v1/naservice_punten")) return db.ns.filter(n => !["afgesloten", "geweigerd"].includes(n.status));
  if (p.startsWith("/rest/v1/vorderingen")) return db.vord;
  if (p.startsWith("/rest/v1/vordering_betalingen")) return db.bet;
  if (p.startsWith("/rest/v1/fasen")) return [{ nr: 15 }];
  if (p.startsWith("/rest/v1/taken")) { db.taken.push(body); return null; }
  return [];
};
let pn = 0; const punt = (o) => Object.assign({ id: "VP" + (++pn) + "x", project_id: P, oplevering_id: "O1", opl_nr: pn, aanvulling: 0, titel: "Kras werkblad", ruimte: "Keuken", status: "open", contact_id: "CA", opl_herinnerd_op: null, opl_herinnering: "", opl_escalatie_op: null }, o);

// ---------- herinneringen opleverpunten (maandag 07/12/2026) ----------
reset();
ok("werkdagen: vrijdag → woensdag = 3", T.trjWerkdagen("2026-12-04", "2026-12-09") === 3);
db.punten.push(punt({ deadline: "2026-12-10" }), punt({ deadline: "2026-12-11", titel: "Ver weg" }), punt({ deadline: "2026-12-07", contact_id: "CB", titel: "Vandaag" }));
let r = T.opleverpuntenHerinneren("2026-12-07", true);
ok("3 werkdagen vóór de deadline → herinnering; 4 werkdagen → nog niet; vandaag → herinnering (gebundeld per aannemer)", mails.length === 2 && db.punten[0].opl_herinnering === "voor" && db.punten[1].opl_herinnering === "" && db.punten[2].opl_herinnering === "dag", [mails.map(m => m.to), db.punten.map(v => v.opl_herinnering)]);
ok("mail aannemer: punt met datum en knop naar het portaal; zonder login: antwoorden met een foto", /tegen 10\/12\/2026/.test(mails.find(m => m.to === "aan@x.be").text) && /aannemersportaal/.test(mails.find(m => m.to === "aan@x.be").text) && /antwoorden/.test(mails.find(m => m.to === "aan2@x.be").text));
mails.length = 0; T.opleverpuntenHerinneren("2026-12-07", false);
ok("dezelfde dag niet opnieuw", mails.length === 0);
mails.length = 0; T.opleverpuntenHerinneren("2026-12-10", true);
ok("op de deadline: 'dag' (na 'voor')", db.punten[0].opl_herinnering === "dag" && /vandaag/.test(mails[0].text), db.punten.map(v => v.opl_herinnering));
mails.length = 0; T.opleverpuntenHerinneren("2026-12-14", true);
ok("4 dagen later: nog geen nieuwe herinnering (wekelijks)", !mails.some(m => /Kras werkblad — /.test(m.text) && m.to === "aan@x.be" && /4 dagen te laat/.test(m.text)) && db.punten[0].opl_herinnering === "dag");
mails.length = 0; gmails.length = 0; T.opleverpuntenHerinneren("2026-12-17", true);
ok("een week te laat: 2e herinnering te laat → ook de projectleider (escalatie)", db.punten[0].opl_herinnering === "na1" && db.punten[0].opl_escalatie_op && gmails.some(g => g.to === "noa@test.local" && /blijven liggen/.test(g.subject) && /Omega Olaf/.test(g.text)), [db.punten[0], gmails.map(g => g.subject)]);
T.opleverpuntenHerinneren("2026-12-24", true); T.opleverpuntenHerinneren("2026-12-31", true); gmails.length = 0; mails.length = 0;
T.opleverpuntenHerinneren("2027-01-07", true);
ok("maximum 3 herinneringen na de deadline, escalatie maar één keer", db.punten[0].opl_herinnering === "na3" && !mails.some(m => /Kras werkblad/.test(m.text)) && !gmails.some(g => /Kras werkblad/.test(g.text)), [db.punten[0].opl_herinnering, mails.map(m => m.text), gmails.length]);
mails.length = 0; reset(); db.punten.push(punt({ deadline: "2026-12-08" }));
r = T.opleverpuntenHerinneren("2026-12-05", false);
ok("in het weekend geen herinneringen", r === null && mails.length === 0);
reset(); db.punten.push(punt({ deadline: "2026-12-08", aanvulling: 1 }));
T.opleverpuntenHerinneren("2026-12-07", true);
ok("nagekomen punt dat nog niet in een aanvulling staat: niet herinneren", mails.length === 0);

// ---------- financiële afsluiting ----------
reset();
db.vord.push({ id: "V0", nr: 0, factuurnummer: "2026-010", status: "betaald", vervaldag: "2026-09-20", bedrag_excl: 792, btw_bedrag: 47.52, betaald_op: "2026-09-15", open_bedrag: 0 },
  { id: "V1", nr: 1, factuurnummer: "2026-014", status: "betaald", vervaldag: "2026-11-04", bedrag_excl: 1260, btw_bedrag: 75.60, betaald_op: "2026-11-20", open_bedrag: 0 },
  { id: "V2", nr: 2, factuurnummer: "2026-020", status: "verzonden", vervaldag: "2026-11-16", bedrag_excl: 120, btw_bedrag: 7.20, open_bedrag: null },
  { id: "V3", nr: 3, factuurnummer: "", status: "opgemaakt", bedrag_excl: 500, btw_bedrag: 30 });
db.bet.push({ vordering_id: "V1", datum: "2026-11-01", bedrag: 500 }, { vordering_id: "V1", datum: "2026-11-14", bedrag: 835.60 });
let f = T.finAfsluiting(db.proj[0]);
ok("per factuur: op tijd, 10 dagen te laat (laatste deelbetaling), nog open", f.facturen[0].te_laat === 0 && f.facturen[1].te_laat === 10 && f.facturen[1].delen === 2 && f.facturen[2].open === 127.2 && f.open === 127.2 && f.opgemaakt === 1 && f.inhouding === 1200, f);
ok("mail aan de projectleider (BROS in cc) met het besluit", gmails.length === 1 && gmails[0].to === "noa@test.local" && /nog € 127,20 open/.test(gmails[0].subject) && /10 dagen na de vervaldag/.test(gmails[0].text) && /Inhouding van de oplevering: € 1\.200,00/.test(gmails[0].text), gmails.map(g => [g.to, g.subject]));
ok("taak 'Saldo opvolgen' voor de projectleider in de fase Oplevering", db.taken.length === 1 && /Saldo opvolgen: nog € 127,20 open/.test(db.taken[0].titel) && db.taken[0].assignee === LEAD && db.taken[0].fase_nr === 15);
ok("gemeld en samenvatting bewaard (niet opnieuw)", db.proj[0].fin_check_op && db.proj[0].fin_check.open === 127.2 && T.finAfsluiting(db.proj[0]) === null);
reset(); db.vord.push({ id: "V0", nr: 0, factuurnummer: "2026-010", status: "betaald", vervaldag: "2026-09-20", bedrag_excl: 792, btw_bedrag: 47.52, betaald_op: "2026-09-15" });
db.opl[0].betaling = null; f = T.finAfsluiting(db.proj[0]);
ok("alles betaald → 'in orde', geen taak", f.open === 0 && /in orde/.test(gmails[0].subject) && db.taken.length === 0);

// ---------- aannemers melden ----------
reset(); db.punten.push(punt({ deadline: "2026-12-20" }));
T.trjAannemersMelden(db.proj[0], "2026-12-07", "2026-11-07");
ok("voorlopig: aannemer zonder punten krijgt de melding met de waarborgtermijn; wie punten heeft niet (kreeg de puntenmail)", mails.length === 1 && mails[0].to === "aan2@x.be" && /voorlopig opgeleverd/.test(mails[0].text) && /tot 01\/12\/2027/.test(mails[0].text) && db.proj[0].aannemers_voorlopig_op, mails.map(m => m.to));
mails.length = 0; db.proj[0].definitief_opgeleverd_op = "2027-12-01";
T.trjAannemersMelden(db.proj[0], "2027-12-02", "2027-11-02");
ok("definitief: alle aannemers krijgen een melding", mails.length === 2 && mails.every(m => /definitief opgeleverd/.test(m.text)) && db.proj[0].aannemers_definitief_op);
reset(); db.proj[0].definitief_opgeleverd_op = "2026-12-05"; mails.length = 0;
T.trjAannemersMelden(db.proj[0], "2026-12-07", "2026-11-07");
ok("definitief zonder eerdere voorlopige melding: enkel de definitieve melding, en nooit nog een voorlopige achteraf", mails.length === 2 && mails.every(m => /definitief/.test(m.text)) && db.proj[0].aannemers_voorlopig_op && db.proj[0].aannemers_definitief_op);
reset(); db.proj[0].voorlopig_opgeleverd_op = "2026-01-10"; mails.length = 0;
T.trjAannemersMelden(db.proj[0], "2026-12-07", "2026-11-07");
ok("een oude oplevering wordt niet meer gemeld (enkel gemarkeerd)", mails.length === 0 && db.proj[0].aannemers_voorlopig_op);

// ---------- definitief na de termijn ----------
const plus = (d, n) => { const x = new Date(); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
reset(); db.proj[0].voorlopig_opgeleverd_op = plus(0, -400); db.ns.push({ id: "N1", status: "aanvaard" });
T.naserviceOpleveringen();
ok("termijn verstreken met een open naservicepunt → niet automatisch, één melding aan de projectleider", !db.proj[0].definitief_opgeleverd_op && db.proj[0].definitief_wacht_op && gmails.length === 1 && /Beslissen/.test(gmails[0].subject) && ctx.__pv.length === 0, [db.proj[0], gmails.map(g => g.subject)]);
gmails.length = 0; T.naserviceOpleveringen();
ok("niet opnieuw melden", gmails.length === 0);
reset(); db.proj[0].voorlopig_opgeleverd_op = plus(0, -400);
T.naserviceOpleveringen();
ok("geen open punten → automatisch definitief op de einddatum + pv", db.proj[0].definitief_opgeleverd_op && db.proj[0].definitief_automatisch === true && ctx.__pv.length === 1);

// ---------- tevredenheid ----------
reset(); db.tv.push({ id: "T1", project_id: P, naam: "Daan", totaal: 5, communicatie: 4, afwerking: 5, opmerking: "Mooi werk", review_klik: null });
T.tevredenheidMelden();
ok("tevredenheid → mail aan de projectleider met sterren en opmerking", gmails.length === 1 && /Tevredenheid 5\/5/.test(gmails[0].subject) && /★★★★☆/.test(gmails[0].text) && /Mooi werk/.test(gmails[0].text) && db.tv[0].gemeld_op);
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
