// Code.gs 1.86 (script 075): deelbetalingen — Yuki ziet het open bedrag dalen → één betaling (nooit dubbel), meer open in Yuki
// dan in het Planbord → melding, volledig betaald na deelbetalingen → de rest; herinneringen over de rest met wat al betaald is,
// een voorstel met een oud bedrag wordt vervangen, een goedgekeurde herinnering met een te hoog bedrag vertrekt niet.
// Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const props = { SERVICE_KEY: "sb_secret_test" }; const mails = [];
const VANDAAG = new Date().toISOString().slice(0, 10);
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, Set, Map, encodeURIComponent, decodeURIComponent, parseInt, isNaN,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] == null ? null : props[k], getProperties: () => Object.assign({}, props), setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() { }, remove() { } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() { }, releaseLock() { } }), getUserLock: () => ({ tryLock: () => true, releaseLock() { } }) },
  Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 10) }, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => mails.push({ to, subject, text, opt }) }, UrlFetchApp: {} };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { yukiBetalingen, herinneringTekst, herinneringenVoorstellen, herinneringenVersturen, herinneringOpen };", ctx); const T = ctx.__t;
vm.runInContext(`meldEenmaal = function () { return true; }; yukiApiSessie = function () { return { admin: "A" }; }; yukiOpen = function (s, nr) { return this.__yuki(nr); }; mailRuimte = function () { return true; }; PORTAAL.URL = "https://pb.example/klant/";`, ctx);
let db, log, yuki, betTabel;
function reset() {
  db = { vord: [], bet: [], her: [], proj: [{ id: "P1", nummer: "260099", klant: "Delta Daan", naam: "Renovatie", lead: "L" }], pc: [{ project_id: "P1", contact_id: "C1", rol: "bouwheer" }],
    con: [{ id: "C1", naam: "Delta Daan", contactpersoon: "Daan", email: "klant@x.be", taal: "nl" }] }; log = []; yuki = {}; betTabel = true; mails.length = 0;
}
ctx.__yuki = (nr) => yuki[nr] || { open: 0 };
const incl = (v) => Math.round((Number(v.bedrag_excl) + Number(v.btw_bedrag)) * 100) / 100;
const herreken = (v) => { const bs = db.bet.filter(b => b.vordering_id === v.id); if (!bs.length) return; const som = bs.reduce((t, b) => t + b.bedrag, 0); v.open_bedrag = Math.round((incl(v) - som) * 100) / 100; if (v.open_bedrag <= 0.01) { v.status = "betaald"; v.open_bedrag = 0; } };
const ids = (p, kol) => { const m = p.match(new RegExp(kol + "=in\\.\\(([^)]*)\\)")); return m ? m[1].split(",") : []; };
ctx.pbAdmin = (p0, m, body) => {
  const p = decodeURIComponent(p0); log.push([m, p, body]); let x;
  if (p.startsWith("/rest/v1/vordering_betalingen")) {
    if (!betTabel) throw new Error("Supabase 404: relation vordering_betalingen does not exist");
    if (m === "post") { const v = db.vord.find(z => z.id === body.vordering_id); db.bet.push(Object.assign({}, body)); herreken(v); return null; }
    return db.bet.filter(b => ids(p, "vordering_id").includes(b.vordering_id));
  }
  if (p.startsWith("/rest/v1/vorderingen?status=eq.verzonden&factuurnummer")) return db.vord.filter(v => v.status === "verzonden");
  if (p.startsWith("/rest/v1/vorderingen?status=eq.verzonden&herinneren")) return db.vord.filter(v => v.status === "verzonden" && v.vervaldag < VANDAAG);
  if ((x = p.match(/^\/rest\/v1\/vorderingen\?id=eq\.([^&]+)/))) { const v = db.vord.find(z => z.id === x[1]); if (m === "patch" && v) { if (!(db.bet.some(b => b.vordering_id === v.id) && "open_bedrag" in body && body.status === undefined)) Object.assign(v, body); if (body.status === "betaald" && db.bet.some(b => b.vordering_id === v.id)) { const rest = Math.round((incl(v) - db.bet.filter(b => b.vordering_id === v.id).reduce((t, b) => t + b.bedrag, 0)) * 100) / 100; if (rest > 0.01) db.bet.push({ vordering_id: v.id, bedrag: rest, bron: "yuki", automatisch: true }); v.open_bedrag = 0; } } return []; }
  if (p.startsWith("/rest/v1/vorderingen?")) return db.vord.filter(v => ids(p, "id").includes(v.id));
  if (p.startsWith("/rest/v1/betaalherinneringen")) {
    if (m === "post") { if (db.her.some(h => h.vordering_id === body.vordering_id && h.niveau === body.niveau)) throw new Error("Supabase 409: duplicate key 23505"); db.her.push(Object.assign({ id: "H" + (db.her.length + 1), status: "voorgesteld" }, body)); return null; }
    if ((x = p.match(/id=eq\.([^&]+)/))) { const h = db.her.find(z => z.id === x[1]); const sts = (p.match(/status=(?:eq|in)\.\(?([a-z,]+)/) || [])[1]; if (!h || (sts && !sts.split(",").includes(h.status))) return [];
      if (m === "delete") { db.her = db.her.filter(z => z !== h); return null; } if (m === "patch") { Object.assign(h, body); return [h]; } }
    if (m === "patch") { const v = (p.match(/vordering_id=eq\.([^&]+)/) || [])[1]; db.her.filter(h => h.vordering_id === v && ["voorgesteld", "goedgekeurd", "mislukt"].includes(h.status)).forEach(h => Object.assign(h, body)); return null; }
    if (p.includes("status=in.(voorgesteld,mislukt)")) return db.her.filter(h => h.status === "voorgesteld" || h.status === "mislukt");
    if (p.includes("status=eq.goedgekeurd")) return db.her.filter(h => h.status === "goedgekeurd");
    return db.her.filter(h => ids(p, "vordering_id").includes(h.vordering_id));
  }
  if (p.startsWith("/rest/v1/projecten")) return db.proj;
  if (p.startsWith("/rest/v1/project_contacten")) return db.pc;
  if (p.startsWith("/rest/v1/contacten")) return db.con;
  if (p.startsWith("/rest/v1/profiles")) return [{ id: "L", name: "Noa" }];
  if (p.startsWith("/rest/v1/instellingen")) return [{ value: { iban: "BE68539007547034", begunstigde: "BROS BV" } }];
  return [];
};
const rap = () => ({ betaald: [], deels: [], aandacht: [], verwerkt: [], opgemaakt: [], voorgesteld: [], bellen: [] });
const V = (o) => Object.assign({ id: "V1", project_id: "P1", nr: 1, factuurnummer: "2026-014", datum: "2026-10-20", vervaldag: "2026-11-04", bedrag_excl: 1260, btw_bedrag: 75.60, status: "verzonden", open_bedrag: null, herinneren: true, yuki_open_op: "2026-10-21T08:00:00Z" }, o || {});

// ---------- Yuki: deelbetaling ----------
reset(); db.vord.push(V()); yuki["2026-014"] = { open: 835.60 };
let r = rap(); T.yukiBetalingen(r);
ok("Yuki ziet € 500 minder open → één betaling van € 500 (bron yuki, datum vandaag)", db.bet.length === 1 && db.bet[0].bedrag === 500 && db.bet[0].bron === "yuki" && db.bet[0].datum === VANDAAG && db.vord[0].open_bedrag === 835.60, db.bet);
ok("vermeld in de dagmail onder 'Deels betaald'", r.deels.length === 1 && r.deels[0].bedrag === 500 && r.deels[0].open === 835.60, r.deels);
ok("het open bedrag wordt niet rechtstreeks overschreven als er betalingen zijn", !log.some(([m, p, b]) => m === "patch" && /vorderingen\?id=eq/.test(p) && b && "open_bedrag" in b), log.filter(x => x[0] === "patch"));
r = rap(); T.yukiBetalingen(r);
ok("volgende dag, zelfde stand in Yuki → geen tweede betaling (nooit dubbel)", db.bet.length === 1 && r.deels.length === 0, db.bet);
db.bet.push({ vordering_id: "V1", bedrag: 300, bron: "manueel" }); db.vord[0].open_bedrag = 535.60; yuki["2026-014"] = { open: 535.60 };
r = rap(); T.yukiBetalingen(r);
ok("BROS registreerde zelf € 300 en Yuki ziet hetzelfde → niets extra", db.bet.length === 2 && r.deels.length === 0, db.bet);
yuki["2026-014"] = { open: 700 };
r = rap(); T.yukiBetalingen(r);
ok("Yuki toont méér open dan het Planbord → melding, niets verwijderd", db.bet.length === 2 && r.aandacht.some(a => /Yuki toont nog € 700,00 open, het Planbord € 535,60/.test(a)), r.aandacht);
yuki["2026-014"] = { open: 0 }; db.vord[0].yuki_niet_open_sinds = "2026-11-01T08:00:00Z";
r = rap(); T.yukiBetalingen(r);
ok("daarna volledig betaald volgens Yuki → status betaald, de dagmail noemt enkel de rest (€ 535,60)", db.vord[0].status === "betaald" && r.betaald.length === 1 && Math.abs(r.betaald[0].bedrag - 535.60) < 0.001, r.betaald);
reset(); betTabel = false; db.vord.push(V()); yuki["2026-014"] = { open: 835.60 };
r = rap(); T.yukiBetalingen(r);
ok("zonder script 075 (geen tabel): zoals vroeger het open bedrag bijwerken", db.vord[0].open_bedrag === 835.60 && db.bet.length === 0 && r.deels.length === 0);
reset(); db.vord.push(V()); yuki["2026-014"] = { open: 1335.60 };
r = rap(); T.yukiBetalingen(r);
ok("niets betaald in Yuki → geen betaling, open bedrag = factuurbedrag", db.bet.length === 0 && db.vord[0].open_bedrag === 1335.60);

// ---------- herinneringen ----------
const t1 = T.herinneringTekst(1, "nl", { naam: "Daan", nr: "2026-014", datum: "2026-10-20", verval: "2026-11-04", open: 835.60, incl: 1335.60, betaald: 500, d: 5, wie: "Noa" });
ok("tekst 1e herinnering: dank voor de betaling, het factuurbedrag en wat nog open staat", /Bedankt voor je betaling van € 500,00/.test(t1.tekst) && /€ 1\.335,60/.test(t1.tekst) && /nog € 835,60 open/.test(t1.tekst) && /resterende bedrag/.test(t1.tekst), t1.tekst);
const t2 = T.herinneringTekst(2, "en", { naam: "Daan", nr: "2026-014", datum: "2026-10-20", verval: "2026-11-04", open: 835.60, incl: 1335.60, betaald: 500, d: 9, wie: "Noa" });
ok("tekst 2e herinnering (Engels): rest open, al ontvangen", /€ 835,60 of invoice 2026-014/.test(t2.tekst) && /we did receive € 500,00/.test(t2.tekst), t2.tekst);
const t0 = T.herinneringTekst(1, "nl", { naam: "Daan", nr: "2026-014", datum: "2026-10-20", verval: "2026-11-04", open: 1335.60, incl: 1335.60, betaald: 0, d: 5, wie: "Noa" });
ok("zonder betaling: de gewone tekst (ongewijzigd)", /staat factuur 2026-014 van 20\/10\/2026 \(€ 1\.335,60, te betalen tegen 04\/11\/2026\) nog open/.test(t0.tekst), t0.tekst);
reset(); db.vord.push(V({ open_bedrag: 835.60 })); db.bet.push({ vordering_id: "V1", bedrag: 500 });
r = rap(); T.herinneringenVoorstellen(r);
ok("voorstel na een deelbetaling: over de rest, met wat al betaald is", db.her.length === 1 && db.her[0].open_bedrag === 835.60 && /Bedankt voor je betaling van € 500,00/.test(db.her[0].tekst), db.her);
db.vord[0].open_bedrag = 535.60;
r = rap(); T.herinneringenVoorstellen(r);
ok("intussen opnieuw deels betaald → het oude voorstel (€ 835,60) vervangen door een nieuw (€ 535,60)", db.her.length === 1 && db.her[0].open_bedrag === 535.60 && db.her[0].niveau === 1 && /nog € 535,60 open/.test(db.her[0].tekst), db.her);
db.her[0].status = "goedgekeurd"; db.vord[0].open_bedrag = 335.60;
const res = T.herinneringenVersturen();
ok("goedgekeurd maar intussen minder open → niet verstuurd (mislukt met uitleg)", mails.length === 0 && db.her[0].status === "mislukt" && /intussen deels betaald \(nog € 335,60 open in plaats van € 535,60\)/.test(db.her[0].fout) && res.mislukt === 1, [db.her[0], res]);
db.her[0].status = "goedgekeurd"; db.her[0].open_bedrag = 335.60;
T.herinneringenVersturen();
ok("bedrag klopt → verstuurd met het openstaande bedrag", mails.length === 1 && /€ 335,60/.test(mails[0].text) && db.her[0].status === "verstuurd", mails.map(m => m.text));
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
