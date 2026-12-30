// (nep-Google en nep-Supabase overgenomen uit t95_gs.js) Code.gs 1.99 (script 087): per ingeplande dag een eigen agenda-item. Oorspronkelijk: Code.gs 1.95 (script 083): agenda "BROS - uitvoeringen", herinneringsmail om 20 u, uitgaven naar de Yuki-inbox van de vennootschap
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 600); };
// ---------- nep-Google ----------
const PROPS = {}; const cache = {}; let acl = [], gmails = [], portaal = [], patches = [];
const tzDeel = (d, opt) => new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Europe/Brussels" }, opt)).formatToParts(d).reduce((o, p) => { o[p.type] = p.value; return o; }, {});
const Utilities = {
  formatDate: (d, tz, f) => { const p = tzDeel(new Date(d), { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
    if (f === "yyyy-MM-dd") return p.year + "-" + p.month + "-" + p.day; if (f === "H") return String(Number(p.hour)); if (f === "u") return String(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1);
    if (f === "dd/MM/yyyy") return p.day + "/" + p.month + "/" + p.year; return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute; },
  parseDate: (s, tz, f) => { const [d, t] = s.split(" "); const proef = new Date(d + "T" + t + ":00Z"); const off = Number(tzDeel(proef, { hour: "2-digit", hourCycle: "h23" }).hour) - proef.getUTCHours(); return new Date(proef.getTime() - ((off + 24) % 24) * 3600000); },
};
let volg = 0; const KAL = [];
function Kalender(naam) {
  const c = { id: "cal" + KAL.length + "@group.calendar.google.com", naam, ev: {}, reeksen: {} };
  const maakEv = (titel, b, e, opt, hd) => { const ev = { id: "ev" + (++volg) + "@google.com", titel, b, e, hd, plaats: (opt || {}).location || "", besch: (opt || {}).description || "", tags: {},
    getId() { return this.id; }, setTitle(x) { this.titel = x; }, setLocation(x) { this.plaats = x; }, setDescription(x) { this.besch = x; },
    setTime(b2, e2) { this.b = b2; this.e = e2; this.hd = false; }, setAllDayDates(b2, e2) { this.b = b2; this.e = e2; this.hd = true; },
    setTag(k, v) { this.tags[k] = v; }, getTag(k) { return this.tags[k] || null; }, deleteEvent() { delete c.ev[this.id]; } }; c.ev[ev.id] = ev; return ev; };
  Object.assign(c, { getId: () => c.id, getName: () => c.naam,
    createEvent: (t, b, e, o) => maakEv(t, b, e, o, false),
    createAllDayEvent: (t, b, e, o) => e instanceof Date ? maakEv(t, b, e, o, true) : maakEv(t, b, new Date(b.getTime() + 86400000), e, true),
    getEventById: (id) => c.ev[id] || null,
    getEvents: (b, e) => Object.values(c.ev).filter(x => x.b < e && x.e > b),
    createEventSeries: (t, b, e, reg, o) => { const s = { id: "reeks" + (++volg), t, b, e, reg, o, tags: {}, getId() { return this.id; }, setTag(k, v) { this.tags[k] = v; }, getTag(k) { return this.tags[k] || null; } }; c.reeksen[s.id] = s; return s; },
    getEventSeriesById: (id) => c.reeksen[id] || null });
  KAL.push(c); return c;
}
const CalendarApp = { Weekday: { MONDAY: "MO", TUESDAY: "TU", WEDNESDAY: "WE", THURSDAY: "TH", FRIDAY: "FR" },
  getCalendarById: (id) => KAL.find(c => c.id === id) || null, getOwnedCalendarsByName: (n) => KAL.filter(c => c.naam === n), createCalendar: (n, o) => { const c = Kalender(n); c.opt = o; return c; },
  newRecurrence: () => ({ addWeeklyRule: () => ({ onlyOnWeekdays: (l) => ({ dagen: l }) }) }) };
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set, Intl, Utilities, CalendarApp,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] || null, getProperties: () => Object.assign({}, PROPS), setProperty(k, v) { PROPS[k] = String(v); }, deleteProperty(k) { delete PROPS[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }), getUserLock: () => ({ tryLock: () => true, releaseLock() { } }) },
  ScriptApp: { getOAuthToken: () => "tok" }, Session: { getEffectiveUser: () => ({ getEmail: () => "script@test.local" }) },
  UrlFetchApp: { fetch: (url, opt) => { acl.push({ url, methode: opt.method, body: opt.payload ? JSON.parse(opt.payload) : null }); return { getResponseCode: () => 200, getContentText: () => "{}" }; } },
  Logger: { log: (x) => { ctx.__log = (ctx.__log || []).concat(String(x)); } }, ContentService: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => gmails.push({ to, subject, text, opt: opt || {} }) } };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { uitvoeringenAgenda, uitvoeringSyncActie, werkdagHerinneringen, kasticketsMailen, uitvSpec, onderhoud };", ctx); const T = ctx.__t;
ctx.portaalMail = (to, subject, text, html) => portaal.push({ to, subject, text, html });
// ---------- nep-Supabase ----------
const SAM = "77777777-7777-7777-7777-777777777777", TIM = "77777777-7777-7777-7777-777777777778", M = "33333333-3333-3333-3333-333333333333", P = "aaaaaaaa-0000-0000-0000-000000000001";
const vandaag = Utilities.formatDate(new Date(), "", "yyyy-MM-dd"); const plus = (n) => new Date(Date.UTC(+vandaag.slice(0, 4), +vandaag.slice(5, 7) - 1, +vandaag.slice(8, 10) + n)).toISOString().slice(0, 10);
const PROF = [{ id: SAM, name: "Sigma Sam", email: "sam@test.local", agenda_email: "sam.agenda@test.local", active: true, role: "arbeider" }, { id: TIM, name: "Tau Tim", email: "tim@test.local", agenda_email: "", active: false, role: "arbeider" }];
const PROJ = [{ id: P, nummer: "260099", klant: "Delta Daan", naam: "Renovatie", adres: "Teststraat 12", postcode: "2018", gemeente: "Antwerpen" }];
const TID = (n) => "abababab-9500-0000-0000-00000000000" + n;
let TAKEN = [
  { id: TID(1), project_id: P, titel: "Kast plaatsen", notitie: "Let op de plint", start: vandaag, eind: plus(1), uren_gepland: 12, status: "todo", assignee: SAM },
  { id: TID(2), project_id: P, titel: "Opmeting", start: vandaag, eind: vandaag, uren_gepland: 2, status: "todo", assignee: SAM, afspraak_van: "09:00:00", afspraak_tot: "11:00:00", afspraak_adres: "" },
  { id: TID(3), project_id: P, titel: "Offerte", start: vandaag, eind: vandaag, status: "todo", assignee: M },
  { id: TID(4), project_id: P, titel: "Oud werk", start: plus(-30), eind: plus(-20), status: "done", assignee: SAM },
  { id: TID(5), project_id: P, titel: "Van Tim", start: vandaag, eind: vandaag, status: "todo", assignee: TIM, uitvoering_event_id: "oud" } ];
let INZ = [];
let WD = [], WU = [], KT = [], VN = [{ code: "bros", naam: "BROS", yuki_inbox: "" }, { code: "bigr", naam: "BIGr", yuki_inbox: "" }];
const lijst = (p, k) => { const m = new RegExp(k + "=in\\.\\(([^)]*)\\)").exec(p); return m ? m[1].split(",") : null; };
const waarde = (p, k) => { const m = new RegExp("(?:[?&])" + k + "=(?:eq|gte|lte)\\.([0-9a-z-]+)").exec(p); return m ? m[1] : null; };
ctx.pbAdmin = (p, m, b) => {
    if (m === "patch" && p.startsWith("/rest/v1/inzet")) { patches.push([p, b]); const i = INZ.find(x => x.id === /\?id=eq\.([0-9a-z-]+)/.exec(p)[1]); const ev = /agenda_event_id=eq\.([^&]+)/.exec(p); if (i && (!ev || decodeURIComponent(ev[1]) === i.agenda_event_id)) Object.assign(i, b); return []; }
  if (p.startsWith("/rest/v1/inzet")) { let l = INZ.slice(); if (p.includes("agenda_event_id=not.is.null")) l = l.filter(i => i.agenda_event_id); const t1 = waarde(p, "taak_id"); if (t1) l = l.filter(i => i.taak_id === t1); const ts = lijst(p, "taak_id"); if (ts) l = l.filter(i => ts.includes(i.taak_id)); return JSON.parse(JSON.stringify(l)); }
  if (m === "patch") { patches.push([p, b]); const id = /id=eq\.([0-9a-f-]+)/.exec(p); if (p.startsWith("/rest/v1/taken")) { const t = TAKEN.find(x => x.id === id[1]); if (t) Object.assign(t, b); } if (p.startsWith("/rest/v1/kastickets")) { const k = KT.find(x => x.id === id[1]); if (k) Object.assign(k, b); } return []; }
  if (p.startsWith("/rest/v1/profiles")) { let l = PROF.filter(x => x.role === "arbeider"); if (p.includes("active=eq.true")) l = l.filter(x => x.active); const ids = lijst(p, "id"); if (ids) l = PROF.filter(x => ids.includes(x.id)); return JSON.parse(JSON.stringify(l)); }
  if (p.startsWith("/rest/v1/projecten")) return PROJ;
  if (p.startsWith("/rest/v1/vennootschappen")) return JSON.parse(JSON.stringify(VN));
  if (p.startsWith("/rest/v1/taken")) {
    let l = TAKEN.slice(); const id = waarde(p, "id"); if (id) return JSON.parse(JSON.stringify(l.filter(t => t.id === id)));
    if (p.includes("uitvoering_event_id=not.is.null")) l = l.filter(t => t.uitvoering_event_id);
    const as = lijst(p, "assignee"); if (as) l = l.filter(t => as.includes(t.assignee));
    if (p.includes("start=not.is.null")) l = l.filter(t => t.start);
    const vanaf = /or=\(eind\.gte\.([0-9-]+)/.exec(p); if (vanaf && p.includes("start.gte")) l = l.filter(t => (t.eind && t.eind >= vanaf[1]) || (!t.eind && t.start >= vanaf[1]));
    const lte = waarde(p, "start"); if (p.includes("start=lte.")) l = l.filter(t => t.start <= lte && ((t.eind && t.eind >= lte) || (!t.eind && t.start === lte)));
    return JSON.parse(JSON.stringify(l));
  }
  if (p.startsWith("/rest/v1/werk_dagen")) { const d = waarde(p, "datum"); return WD.filter(x => x.datum === d && x.afgesloten_op); }
  if (p.startsWith("/rest/v1/werk_uren")) { const d = waarde(p, "datum"); const ids = lijst(p, "user_id"); return WU.filter(x => x.datum === d && ids.includes(x.user_id) && x.status !== "teruggestuurd"); }
  if (p.startsWith("/rest/v1/kastickets")) { if (p.includes("gemaild_op=is.null")) return KT.filter(k => k.status === "goedgekeurd" && !k.gemaild_op); const d = waarde(p, "datum"); const ids = lijst(p, "user_id"); return KT.filter(x => x.datum === d && ids.includes(x.user_id)); }
  return [];
};

// ---------- 1.99: per ingeplande dag een item ----------
const cal = () => KAL.find(c => c.naam === "BROS - uitvoeringen");
const dagEv = () => Object.values(cal().ev).filter(e => e.tags.pbInzet);
let r = T.uitvoeringenAgenda({});
const periode = TAKEN[0].uitvoering_event_id;
ok("zonder inzet: één item over de hele periode (zoals voorheen)", !!periode && !!cal().ev[periode] && dagEv().length === 0, r);
INZ = [{ id: "i1", taak_id: TID(1), user_id: SAM, datum: vandaag, uren: 7.5 }, { id: "i2", taak_id: TID(1), user_id: SAM, datum: plus(1), uren: 4 }];
r = T.uitvoeringenAgenda({ id: TID(1) });
ok("met inzet: het periode-item verdwijnt", !cal().ev[periode] && TAKEN[0].uitvoering_event_id == null, { r, ev: TAKEN[0].uitvoering_event_id });
ok("met inzet: per dag een item met de uren", dagEv().length === 2 && dagEv().some(e => /Sigma · Kast plaatsen — Delta Daan · 7,5 u$/.test(e.titel) && e.hd) && dagEv().some(e => / · 4 u$/.test(e.titel)), dagEv().map(e => e.titel));
ok("dag-items: merktekens en id bewaard in inzet", INZ.every(i => i.agenda_event_id && cal().ev[i.agenda_event_id] && cal().ev[i.agenda_event_id].tags.pbDag === TID(1) && i.agenda_hash), INZ);
const voor = patches.length; r = T.uitvoeringenAgenda({});
ok("geen wijziging: niets opnieuw gezet", r.gezet === 0 && r.gewijzigd === 0 && dagEv().length === 2, r);
INZ[1].uren = 6; INZ[1].datum = plus(2); r = T.uitvoeringenAgenda({ id: TID(1) });
ok("dag verzet en uren gewijzigd: item bijgewerkt (geen tweede)", dagEv().length === 2 && dagEv().some(e => / · 6 u$/.test(e.titel)) && r.gewijzigd === 1, { r, t: dagEv().map(e => e.titel) });
const weg = INZ.pop(); r = T.uitvoeringenAgenda({ id: TID(1) });
ok("dag niet meer ingepland: item weg", dagEv().length === 1 && !cal().ev[weg.agenda_event_id], { r, n: dagEv().length });
const wees = cal().createAllDayEvent("Oude dag", Utilities.parseDate(vandaag + " 12:00"), {}); wees.setTag("pbInzet", "bestaat-niet"); wees.setTag("pbDag", TID(1));
r = T.uitvoeringenAgenda({});
ok("uurlijkse ronde: item van een verdwenen dag opgeruimd", !cal().ev[wees.id] && dagEv().length === 1, r);
TAKEN[1].titel = "Opmeting ter plaatse"; INZ.push({ id: "i3", taak_id: TID(2), user_id: SAM, datum: vandaag, uren: 2 }); r = T.uitvoeringenAgenda({ id: TID(2) });
const afspr = dagEv().find(e => e.tags.pbInzet === "i3");
ok("afspraak met uur op de dag van de start blijft een item met uur", !!afspr && !afspr.hd && afspr.titel.endsWith(" · 2 u"), afspr && { t: afspr.titel, hd: afspr.hd });
TAKEN[0].assignee = M; r = T.uitvoeringenAgenda({ id: TID(1) });
ok("taak niet meer bij een arbeider: ook de dag-items weg", !dagEv().some(e => e.tags.pbDag === TID(1)), { r, l: dagEv().map(e => e.tags) });
TAKEN[0].assignee = SAM; T.uitvoeringenAgenda({ id: TID(1) });
const nu1 = dagEv().filter(e => e.tags.pbDag === TID(1)).length; TAKEN.shift(); r = T.uitvoeringenAgenda({ id: TID(1) });
ok("taak verwijderd: de dag-items weg", nu1 === 1 && !dagEv().some(e => e.tags.pbDag === TID(1)), { nu1, r });
const SRC = src;
ok("bron: inzet met agenda_event_id, val terug zonder script 087", /select=id,taak_id,user_id,datum,uren,agenda_event_id,agenda_hash/.test(SRC) && /catch \(e\) \{ try \{ inzet = goed\.length \? pbIn\("\/rest\/v1\/inzet\?", "taak_id", goed\.map\(t => t\.id\), "&select=taak_id,user_id,datum,uren/.test(SRC));
let n = 0; for (const [k, v] of Object.entries(R)) { console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : "  → " + v)); if (v === "OK") n++; }
console.log(`\n${n}/${Object.keys(R).length} OK`); if (n !== Object.keys(R).length) process.exitCode = 1;
