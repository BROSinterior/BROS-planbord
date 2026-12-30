// Code.gs 2.0: dagmail voor het team (dagmailTeam) — enkel verzonnen testgegevens
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const PROPS = {}; const mails = [];
const tz = (d, opt) => new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Europe/Brussels" }, opt)).formatToParts(d).reduce((o, p) => { o[p.type] = p.value; return o; }, {});
const Utilities = { formatDate: (d, z, f) => { const p = tz(new Date(d), { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" });
  if (f === "H") return String(Number(p.hour)); if (f === "u") return String(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1); return p.year + "-" + p.month + "-" + p.day; } };
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set, Intl, Utilities,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] || null, getProperties: () => Object.assign({}, PROPS), setProperty(k, v) { PROPS[k] = String(v); }, deleteProperty(k) { delete PROPS[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() { }, remove() { } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 }, GmailApp: { getAliases: () => [], sendEmail() { } } };
vm.createContext(ctx); vm.runInContext(src + "\n;this.__t = { dagmailTeam, onderhoud: typeof onderhoud === 'function' };", ctx);
ctx.portaalMail = (to, s, t, h) => mails.push({ to, s, t, h });
const B = "b", M = "m", N = "n", P1 = "p1", P2 = "p2";
let INST = []; const DAG = "2027-01-12";   // dinsdag
const DATA = {
  profiles: [{ id: B, name: "Phil Test", email: "beheer@test.local", role: "beheer" }, { id: M, name: "Sigma Sam", email: "medewerker@test.local", role: "medewerker" }, { id: N, name: "Tau Tim", email: "tim@test.local", role: "medewerker" }],
  taken: [{ id: "t1", project_id: P1, titel: "Offerte nakijken", assignee: B, start: "2027-01-05", eind: "2027-01-08" }, { id: "t2", project_id: P2, titel: "Werfbezoek", assignee: M, start: DAG, eind: DAG, afspraak: true, afspraak_van: "09:30:00", afspraak_team: [B] }],
  projecten: [{ id: P1, nummer: "270001", klant: "Delta Daan", lead: B, status: "lopend" }, { id: P2, nummer: "270002", klant: "Omega Olaf", lead: M, status: "lopend" }],
  taak_voorstellen: [{ project_id: P1, titel: "Lekkende kraan", onderwerp: "klacht" }, { project_id: P2, titel: "Wanneer komen de tegels?", onderwerp: "vraag" }],
  vaststellingen: [{ project_id: P2 }, { project_id: P2 }], meerwerk_aanvragen: [], keuzes: [], prijsaanvragen: [{ project_id: P1 }], naservice_punten: [],
  aannemer_facturen: [{ id: "f1" }], betaalherinneringen: [], werk_uren: [{ id: "w1" }], kastickets: [{ id: "k1" }],
};
ctx.pbAdmin = (p, m) => { if (p.startsWith("/rest/v1/instellingen")) return INST; const t = /\/rest\/v1\/([a-z_]+)/.exec(p)[1]; return JSON.parse(JSON.stringify(DATA[t] || [])); };
const T = ctx.__t; const om = (iso, h) => new Date(iso + "T" + String(h - 1).padStart(2, "0") + ":10:00Z");   // h uur in Brussel (winter)
let r = T.dagmailTeam(om(DAG, 6));
ok("vóór 7 u: niets", r.overgeslagen && !mails.length, r);
r = T.dagmailTeam(om("2027-01-16", 9));
ok("zaterdag: niets", r.overgeslagen && !mails.length, r);
r = T.dagmailTeam(om(DAG, 7));
ok("om 7 u: mail voor beheer en medewerker met iets, niet voor wie niets heeft", JSON.stringify(r.gemaild) === JSON.stringify(["beheer@test.local", "medewerker@test.local"]) && r.leeg.indexOf("tim@test.local") >= 0, r);
const mb = mails.find(x => x.to === "beheer@test.local") || {}, mm = mails.find(x => x.to === "medewerker@test.local") || {};
ok("beheer: te laat, afspraak met het team, klacht, prijs, facturen en arbeiders", /Offerte nakijken/.test(mb.t) && /09:30 Werfbezoek/.test(mb.t) && /Klacht: Lekkende kraan/.test(mb.t) && /1 prijs ontvangen — 270001/.test(mb.t) && /1 aannemersfactuur/.test(mb.t) && /2 uren en uitgaven van arbeiders/.test(mb.t) && /te laat/.test(mb.s), mb);
ok("medewerker: enkel zijn eigen projecten (lead) en taken, geen facturen", /Werfbezoek/.test(mm.t) && /Vraag: Wanneer komen de tegels/.test(mm.t) && /2 werfpunten te beoordelen — 270002/.test(mm.t) && !/Lekkende kraan/.test(mm.t) && !/aannemersfactu/.test(mm.t), mm);
ok("mail met knop naar het Planbord en HTML-veilig", /Openen in het Planbord/.test(mb.h) && !/<script/.test(mb.h), mb.h && mb.h.slice(0, 200));
r = T.dagmailTeam(om(DAG, 9));
ok("één keer per dag", r.overgeslagen && mails.length === 2, r);
delete PROPS.DAGMAIL_DAG; INST = [{ value: { aan: false } }]; r = T.dagmailTeam(om("2027-01-13", 8));
ok("uitgezet in de instellingen: geen mail", r.uit && mails.length === 2, r);
ok("onderhoud roept de dagmail op", /try \{ dagmailTeam\(\); \}/.test(src));
let n = 0; for (const [k, v] of Object.entries(R)) { console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : "  → " + v)); if (v === "OK") n++; }
console.log(`\n${n}/${Object.keys(R).length} OK`); if (n !== Object.keys(R).length) process.exitCode = 1;
