// Code.gs 1.95 (script 083): agenda "BROS - uitvoeringen", herinneringsmail om 20 u, uitgaven naar de Yuki-inbox van de vennootschap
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
let WD = [], WU = [], KT = [], VN = [{ code: "bros", naam: "BROS", yuki_inbox: "" }, { code: "bigr", naam: "BIGr", yuki_inbox: "" }];
const lijst = (p, k) => { const m = new RegExp(k + "=in\\.\\(([^)]*)\\)").exec(p); return m ? m[1].split(",") : null; };
const waarde = (p, k) => { const m = new RegExp("(?:[?&])" + k + "=(?:eq|gte|lte)\\.([0-9a-z-]+)").exec(p); return m ? m[1] : null; };
ctx.pbAdmin = (p, m, b) => {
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
// ---------- 1. agenda: eerste ronde ----------
const OUD = Kalender("BROS - uitvoeringen (oud, niet van ons)"); OUD.naam = "iets anders";
let r = T.uitvoeringenAgenda({});
const cal = KAL.find(c => c.naam === "BROS - uitvoeringen"); const ev = (tid) => cal && Object.values(cal.ev).find(x => x.tags.pbTaak === tid);
ok("agenda 'BROS - uitvoeringen' aangemaakt (tijdzone Brussel) en onthouden", !!cal && cal.opt.timeZone === "Europe/Brussels" && PROPS.UITVOERING_AGENDA_ID === cal.id, [KAL.map(c => c.naam), PROPS]);
ok("enkel taken van actieve arbeiders, niet lang voorbij", r.gezet === 2 && ev(TID(1)) && ev(TID(2)) && !ev(TID(3)) && !ev(TID(4)) && !ev(TID(5)), [r, cal && Object.values(cal.ev).map(x => x.titel)]);
const e1 = ev(TID(1)) || {}, e2 = ev(TID(2)) || {};
ok("taak over twee dagen: hele dagen (einde telt niet mee)", e1.hd === true && Utilities.formatDate(e1.b, "", "yyyy-MM-dd") === vandaag && Utilities.formatDate(e1.e, "", "yyyy-MM-dd") === plus(2), [e1.b, e1.e]);
ok("titel: voornaam · taak — klant", e1.titel === "Sigma · Kast plaatsen — Delta Daan", e1.titel);
ok("plaats = werfadres; beschrijving met project, uren, notitie en werkportaal", e1.plaats === "Teststraat 12, 2018 Antwerpen" && /260099 · Delta Daan · Renovatie/.test(e1.besch) && /Gepland: 12 u/.test(e1.besch) && /Let op de plint/.test(e1.besch) && /arbeider\//.test(e1.besch) && /wijzig de taak in het Planbord/.test(e1.besch), e1.besch);
ok("taak met een uur: afspraak 09:00–11:00 (Brussel)", e2.hd === false && Utilities.formatDate(e2.b, "", "x").endsWith("09:00") && Utilities.formatDate(e2.e, "", "x").endsWith("11:00"), [e2.b, e2.e]);
ok("event-id en hash bewaard op de taak", TAKEN[0].uitvoering_event_id === e1.id && !!TAKEN[0].uitvoering_hash && TAKEN[1].uitvoering_event_id === e2.id);
ok("taak van een inactieve arbeider: kolommen leeggemaakt", TAKEN[4].uitvoering_event_id === null && TAKEN[4].uitvoering_hash === null);
const reeks = cal && Object.values(cal.reeksen)[0];
ok("herinnering op werkdagen om 17:30", r.herinnering === "gemaakt" && reeks && reeks.t === "Uren en uitgaven ingeven" && JSON.stringify(reeks.reg.dagen) === '["MO","TU","WE","TH","FR"]' && Utilities.formatDate(reeks.b, "", "x").endsWith("17:30") && /#dag/.test(reeks.o.description) && reeks.tags.pbHerinnering, reeks);
ok("gedeeld (alleen lezen) met het agenda-adres van de actieve arbeider", acl.length === 1 && acl[0].methode === "post" && acl[0].body.role === "reader" && acl[0].body.scope.value === "sam.agenda@test.local" && /sendNotifications=true/.test(acl[0].url) && r.gedeeld.join() === "sam.agenda@test.local", acl);
// ---------- 2. niets gewijzigd ----------
acl = []; patches = []; r = T.uitvoeringenAgenda({});
ok("tweede ronde zonder wijzigingen: niets aangeraakt", r.gezet === 0 && r.gewijzigd === 0 && r.verwijderd === 0 && !patches.length && !acl.length && r.herinnering === "bestaat" && Object.keys(cal.reeksen).length === 1, [r, patches, acl]);
// ---------- 3. wijzigingen ----------
TAKEN[0].titel = "Kast plaatsen en afwerken"; r = T.uitvoeringenAgenda({ id: TID(1) });
ok("titel gewijzigd → zelfde agenda-item bijgewerkt", r.gewijzigd === 1 && ev(TID(1)).id === e1.id && ev(TID(1)).titel === "Sigma · Kast plaatsen en afwerken — Delta Daan", [r, ev(TID(1)) && ev(TID(1)).titel]);
Object.assign(TAKEN[1], { afspraak_van: null, eind: plus(2) }); r = T.uitvoeringenAgenda({ id: TID(2) });
ok("van een uur naar meerdere dagen", r.gewijzigd === 1 && ev(TID(2)).hd === true && Utilities.formatDate(ev(TID(2)).e, "", "yyyy-MM-dd") === plus(3), [r, ev(TID(2))]);
TAKEN[1].status = "done"; T.uitvoeringenAgenda({ id: TID(2) });
ok("afgewerkte taak blijft staan met ✓", /^✓ Sigma · Opmeting/.test(ev(TID(2)).titel), ev(TID(2)).titel);
// ---------- 4. opruimen ----------
const zelf = cal.createEvent("Zelf toegevoegd", new Date(), new Date(Date.now() + 3600000), {});
const wees = cal.createAllDayEvent("Verwijderde taak", Utilities.parseDate(vandaag + " 12:00"), {}); wees.setTag("pbTaak", TID(9));
r = T.uitvoeringenAgenda({});
ok("item van een verwijderde taak opgeruimd, eigen items ongemoeid", !cal.ev[wees.id] && !!cal.ev[zelf.id] && r.verwijderd === 1, r);
const wees2 = cal.createAllDayEvent("Verwijderd", Utilities.parseDate(vandaag + " 12:00"), {}); wees2.setTag("pbTaak", TID(8));
r = T.uitvoeringenAgenda({ id: TID(7), event: wees2.id });
ok("actie na verwijderen: item met een ander merkteken blijft", !!cal.ev[wees2.id] && r.verwijderd === 0);
r = T.uitvoeringenAgenda({ id: TID(8), event: wees2.id });
ok("actie na verwijderen: item van die taak weg", !cal.ev[wees2.id] && r.verwijderd === 1);
r = T.uitvoeringenAgenda({ id: TID(8), event: zelf.id });
ok("eigen item nooit verwijderd via de actie", !!cal.ev[zelf.id]);
TAKEN[0].assignee = M; const ev1id = TAKEN[0].uitvoering_event_id; r = T.uitvoeringenAgenda({ id: TID(1) });
ok("taak naar een medewerker → uit de agenda", !cal.ev[ev1id] && TAKEN[0].uitvoering_event_id === null && r.verwijderd === 1, r);
TAKEN[0].assignee = SAM; T.uitvoeringenAgenda({ id: TID(1) });
ok("en terug naar de arbeider → opnieuw in de agenda", !!ev(TID(1)));
// ---------- 5. arbeider niet meer actief ----------
acl = []; PROF[0].active = false; r = T.uitvoeringenAgenda({});
ok("inactieve arbeider: leesrecht ingetrokken en zijn taken weg", acl.length === 1 && acl[0].methode === "delete" && /acl\/user%3Asam\.agenda%40test\.local$/.test(acl[0].url) && !ev(TID(1)) && !ev(TID(2)), [acl, r]);
PROF[0].active = true; PROF[0].agenda_email = ""; acl = []; r = T.uitvoeringenAgenda({});
ok("weer actief zonder agenda-adres: gedeeld met zijn login", acl.length === 1 && acl[0].body && acl[0].body.scope.value === "sam@test.local", acl);
// ---------- 6. actie: enkel het team ----------
ctx.caller = (tok, beheer) => { if (tok !== "team") throw new Error("Geen toegang."); return { id: M, name: "Noa", role: "medewerker" }; };
let fout; try { T.uitvoeringSyncActie({ token: "klant" }); } catch (e) { fout = e.message; }
ok("actie uitvoeringsync: enkel met een teamlogin", fout === "Geen toegang.");
ok("actie uitvoeringsync: ongeldige taak-id geweigerd", (() => { try { T.uitvoeringSyncActie({ token: "team", id: "x" }); return false; } catch (e) { return /Ongeldige/.test(e.message); } })());
ok("actie uitvoeringsync (team): bijgewerkt", T.uitvoeringSyncActie({ token: "team", id: TID(1) }).ok === true);
ok("router en uurlijks onderhoud", /body\.action === "uitvoeringsync"\) return json\(uitvoeringSyncActie\(body\)\)/.test(src) && /function onderhoud\(volledig\)[\s\S]{0,1500}uitvoeringenAgendaUur\(\)[\s\S]{0,300}werkdagHerinneringen\(\)/.test(src));
// ---------- 7. mail om 20 u ----------
TAKEN = [{ id: TID(1), project_id: P, titel: "Kast plaatsen", start: "2026-12-23", eind: "2026-12-23", status: "todo", assignee: SAM }];
PROF.push({ id: "77777777-7777-7777-7777-777777777779", name: "Omega Olaf", email: "olaf@test.local", active: true, role: "arbeider" });
PROF[1].active = true;   // Tim: niets gepland en niets ingegeven
WU = [{ user_id: SAM, datum: "2026-12-23", uren: 6.5, soort: "werk", status: "ingediend" }, { user_id: SAM, datum: "2026-12-23", uren: 0.5, soort: "rijtijd", status: "ingediend" }];
WD = [{ user_id: "77777777-7777-7777-7777-777777777779", datum: "2026-12-23", afgesloten_op: "2026-12-23T17:00:00Z" }];
WU.push({ user_id: "77777777-7777-7777-7777-777777777779", datum: "2026-12-23", uren: 8, soort: "werk", status: "ingediend" });
r = T.werkdagHerinneringen(new Date("2026-12-23T18:30:00Z"));   // 19:30 in Brussel
ok("vóór 20 u: geen mail", r.gemaild.length === 0 && !portaal.length);
r = T.werkdagHerinneringen(new Date("2026-12-23T19:15:00Z"));   // 20:15
const pm = portaal[0] || { text: "", html: "", subject: "" };
ok("20 u: mail enkel aan wie zijn dag niet afsloot en die dag werk had", r.gemaild.join() === "sam@test.local" && portaal.length === 1, [r, portaal.map(x => x.to)]);
ok("mail: stand van de dag en de knop naar Mijn dag", /6,5 u werk en 0,5 u rijtijd, geen uitgaven/.test(pm.text) && /Dag Sigma/.test(pm.text) && /arbeider\/#dag/.test(pm.html) && /23\/12\/2026 is nog niet afgesloten/.test(pm.subject), [pm.subject, pm.text]);
r = T.werkdagHerinneringen(new Date("2026-12-23T20:15:00Z"));
ok("maar één keer per dag", r.gemaild.length === 0 && portaal.length === 1);
r = T.werkdagHerinneringen(new Date("2026-12-26T19:15:00Z"));
ok("zaterdag: geen mail", r.gemaild.length === 0);
// ---------- 8. uitgaven naar de Yuki-inbox van de vennootschap ----------
ctx.pbOpslag = (bucket, pad) => ({ setName(n) { this.naam = n; return this; }, pad });
KT = [{ id: "abababab-9500-0000-0000-0000000000a1", user_id: SAM, project_id: P, datum: "2026-12-23", winkel: "Tankstation Test", bedrag: 61.2, betaald: "tankkaart", vennootschap: "bigr", fotos: [{ path: SAM + "/a.jpg" }], status: "goedgekeurd", beoordeeld_door: M, gemaild_op: null },
  { id: "abababab-9500-0000-0000-0000000000a2", user_id: SAM, project_id: null, datum: "2026-12-23", winkel: "Hubo", bedrag: 12, betaald: "op_rekening", vennootschap: "bros", fotos: [{ path: SAM + "/b.jpg" }], status: "goedgekeurd", beoordeeld_door: M, gemaild_op: null }];
r = T.kasticketsMailen({});
ok("BIGr zonder inbox: ticket wacht, BROS-ticket naar de standaardinbox", r.aantal === 1 && r.wacht.join() === "BIGr" && gmails.length === 1 && gmails[0].to === "bros@yukiworks.be" && !KT[0].gemaild_op, [r, gmails.map(g => g.to)]);
ok("op rekening: duidelijk dat de factuur nog volgt", /op rekening/.test(gmails[0].subject) && /Op rekening bij de leverancier — de factuur volgt nog/.test(gmails[0].text), [gmails[0].subject, gmails[0].text]);
VN[1].yuki_inbox = "inbox@test.local"; gmails = []; r = T.kasticketsMailen({});
const g = gmails[0] || { subject: "", text: "" };
ok("met inbox: BIGr-ticket naar de inbox van BIGr", r.aantal === 1 && g.to === "inbox@test.local" && KT[0].gemaild_naar === "inbox@test.local" && r.naar.join() === "inbox@test.local", [r, gmails.map(x => x.to)]);
ok("tankkaart van BIGr in onderwerp en tekst", / · tankkaart · BIGr$/.test(g.subject) && /Betaald met de tankkaart van BIGr/.test(g.text) && /^Kasticket — aankoop werfmateriaal \(BIGr\)/.test(g.text), [g.subject, g.text.slice(0, 300)]);
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : "  → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
