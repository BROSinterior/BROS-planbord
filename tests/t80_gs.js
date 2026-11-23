// Code.gs 1.80: arbeiders — login met uitnodiging, kastickets naar de Yuki-inbox, naservicemails voor een arbeider
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 500); };
const cache = {}; let mails = [], gmails = [], patches = [], portaal = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, getProperties: () => ({}), setProperty() { }, deleteProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 10) }, Logger: { log: (x) => { ctx.__log = (ctx.__log || []).concat(String(x)); } }, ContentService: {}, Session: {},
  MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => (opt && opt.name === "BROS Planbord" ? gmails : mails).push({ to, subject, text, opt: opt || {} }) } };
vm.createContext(ctx); vm.runInContext(src + "\n;this.__t = { arbeiderLogin, kasticketsMailen, naserviceMeldingen, urlArbeider, yukiInbox };", ctx); const T = ctx.__t;
const W = "77777777-7777-7777-7777-777777777777", P = "aaaaaaaa-0000-0000-0000-000000000001", K1 = "abababab-0000-0000-0000-000000000001", K2 = "abababab-0000-0000-0000-000000000002", B = "11111111-1111-1111-1111-111111111111";
ok("werkportaal-URL naast het klantenportaal", T.urlArbeider() === "https://brosinterior.github.io/BROS-planbord/arbeider/", T.urlArbeider());
ok("Yuki-inbox standaard bros@yukiworks.be", T.yukiInbox() === "bros@yukiworks.be");
// --- login ---
ctx.caller = (tok, beheer) => { if (tok !== "ok") throw new Error("Geen login"); if (!beheer) throw new Error("beheer verwacht"); return { id: B, name: "Phil", role: "beheer" }; };
ctx.portaalMail = (to, subject, text, html) => portaal.push({ to, subject, text, html });
let PROF = { role: "medewerker", active: false }, bestaat = false;
ctx.pbAdmin = (p, m, b) => {
  if (p.startsWith("/auth/v1/admin/generate_link")) { if (b.type === "invite" && bestaat) throw new Error("A user with this email address has already been registered"); return { id: W, action_link: "https://x.supabase.co/auth/v1/verify?type=" + b.type, redirect: b.redirect_to }; }
  if (m === "patch") { patches.push([p, b]); return []; }
  if (p.startsWith("/rest/v1/profiles?id=eq.")) return [PROF];
  return [];
};
let r = T.arbeiderLogin({ token: "ok", naam: "Sigma Sam", email: "Sam@Test.local " });
ok("nieuwe arbeider: profiel → rol arbeider, actief, niet op Wie is wie", r.ok && patches.some(([p, b]) => p === "/rest/v1/profiles?id=eq." + W && b.role === "arbeider" && b.active === true && b.portaal_zichtbaar === false && b.name === "Sigma Sam"), [r, patches]);
ok("uitnodiging per mail met de link en het werkportaal", portaal.length === 1 && portaal[0].to === "sam@test.local" && /werkportaal/.test(portaal[0].subject) && /verify\?type=invite/.test(portaal[0].text) && portaal[0].html.includes("/arbeider/") && /kastickets/.test(portaal[0].text), portaal);
ok("ongeldig e-mailadres of geen naam", !T.arbeiderLogin({ token: "ok", naam: "Sam", email: "geen-adres" }).ok && !T.arbeiderLogin({ token: "ok", naam: "", email: "a@b.be" }).ok);
bestaat = true; PROF = { role: "klant", active: true }; patches = []; portaal = [];
r = T.arbeiderLogin({ token: "ok", naam: "Sigma Sam", email: "klant@test.local" });
ok("bestaande login van een klant wordt nooit omgezet", !r.ok && /login als klant/.test(r.error) && !patches.length && !portaal.length, r);
PROF = { role: "arbeider", active: true };
r = T.arbeiderLogin({ token: "ok", naam: "Sigma Sam", email: "sam@test.local" });
ok("bestaande arbeider: nieuwe link (recovery)", r.ok && r.bestaand && /type=recovery/.test(portaal[0].text), [r, portaal]);
PROF = { role: "arbeider", active: false }; portaal = [];
r = T.arbeiderLogin({ token: "ok", naam: "Sigma Sam", email: "sam@test.local" });
ok("inactieve arbeider wordt niet stilzwijgend terug actief", !r.ok && /inactief/.test(r.error) && !portaal.length, r);
let fout; try { T.arbeiderLogin({ token: "x", naam: "A B", email: "a@b.be" }); } catch (e) { fout = e.message; }
ok("enkel met een login van beheer", !!fout);
// --- kastickets ---
const TICKETS = [{ id: K1, user_id: W, project_id: P, datum: "2026-11-20", winkel: "Bouwmarkt Test", omschrijving: "Schroeven", bedrag: 23.45, betaald: "prive", fotos: [{ path: W + "/a.jpg" }, { path: W + "/b.jpg" }], status: "goedgekeurd", beoordeeld_door: B, gemaild_op: null },
  { id: K2, user_id: W, project_id: null, datum: "2026-11-21", winkel: "", omschrijving: "", bedrag: 8, betaald: "bros_kaart", fotos: [{ path: W + "/c.jpg" }], status: "goedgekeurd", beoordeeld_door: B, gemaild_op: null }];
const gevraagd = []; patches = [];
ctx.pbOpslag = (bucket, pad) => { gevraagd.push(bucket + "/" + pad); return { setName(n) { this.naam = n; return this; }, pad }; };
ctx.pbAdmin = (p, m, b) => {
  if (m === "patch") { patches.push([p, b]); const t = TICKETS.find(k => p.includes(k.id)); if (t) Object.assign(t, b); return []; }
  if (p.startsWith("/rest/v1/kastickets")) { const id = /&id=eq\.([0-9a-f-]+)/.exec(p); return TICKETS.filter(k => k.status === "goedgekeurd" && !k.gemaild_op && (!id || k.id === id[1])); }
  if (p.startsWith("/rest/v1/profiles")) return [{ id: W, name: "Sigma Sam" }, { id: B, name: "Phil" }];
  if (p.startsWith("/rest/v1/projecten")) return [{ id: P, nummer: "260099", klant: "Delta Daan", naam: "Renovatie" }];
  return [];
};
r = T.kasticketsMailen({ id: K1 });
const m1 = gmails[0] || { text: "", subject: "", opt: {} };
ok("goedgekeurd ticket → mail naar de Yuki-inbox met de foto's", r.aantal === 1 && gmails.length === 1 && m1.to === "bros@yukiworks.be" && m1.opt.attachments.length === 2 && gevraagd.join() === "kastickets/" + W + "/a.jpg,kastickets/" + W + "/b.jpg", [r, gmails.map(m => m.to), gevraagd]);
ok("privé betaald: 'terug te betalen aan' in onderwerp en tekst", /privé betaald/.test(m1.subject) && /Privé betaald door Sigma Sam — terug te betalen aan Sigma Sam/.test(m1.text) && /23,45/.test(m1.text) && /260099/.test(m1.subject), [m1.subject, m1.text]);
ok("bijlagen met een duidelijke naam", m1.opt.attachments[0].naam === "kasticket-2026-11-20-1.jpg", m1.opt.attachments.map(a => a.naam));
ok("gemaild_op en gemaild_naar bewaard", TICKETS[0].gemaild_op && TICKETS[0].gemaild_naar === "bros@yukiworks.be");
gmails = []; r = T.kasticketsMailen({});
ok("vangnet (elk uur): enkel wat nog niet gemaild is", r.aantal === 1 && gmails.length === 1 && /kaart BROS/.test(gmails[0].subject) && /Betaald met de kaart van BROS/.test(gmails[0].text) && /algemeen/.test(gmails[0].text), gmails.map(m => m.subject));
gmails = []; r = T.kasticketsMailen({});
ok("niets dubbel", r.aantal === 0 && !gmails.length);
ok("documentenDigest roept kasticketsMailen aan (elk uur)", /function documentenDigest[\s\S]{0,4000}kasticketsMailen\(/.test(src));
// --- naservice: arbeider als uitvoerder ---
mails = []; gmails = []; patches = []; portaal = [];
const N = "bbbbbbbb-0000-0000-0000-000000000009", oud = new Date(Date.now() - 600000).toISOString();
const EV = [{ id: "a1", project_id: P, punt_id: N, soort: "toegewezen", door_rol: "bros", door_naam: "Phil", op: oud, created_at: oud, tekst: "Toegewezen aan Sigma Sam", fotos: [], zichtbaar_klant: false, zichtbaar_aannemer: true, melden: true },
  { id: "a2", project_id: P, punt_id: N, soort: "opgelost", door_rol: "arbeider", door_naam: "Sigma Sam", op: oud, created_at: oud, tekst: "Deur bijgesteld", fotos: [], zichtbaar_klant: false, zichtbaar_aannemer: true, melden: true }];
ctx.pbAdmin = (p, m, b) => {
  if (m === "patch") { patches.push([p, b]); return []; }
  if (p.startsWith("/rest/v1/naservice_gebeurtenissen")) return EV;
  if (p.startsWith("/rest/v1/naservice_punten")) return [{ id: N, project_id: P, nr: 9, titel: "Deur klemt", status: "opgelost", klant_zichtbaar: false, contact_id: null, arbeider_id: W }];
  if (p.startsWith("/rest/v1/projecten")) return [{ id: P, nummer: "260099", klant: "Delta Daan", naam: "Renovatie", lead: B }];
  if (p.startsWith("/rest/v1/profiles")) return [{ id: B, name: "Phil", email: "phil@test.local" }, { id: W, name: "Sigma Sam", email: "sam@test.local" }].filter(x => p.includes(x.id));
  return [];
};
T.naserviceMeldingen();
const alle = mails.concat(gmails).concat(portaal.map(m => ({ to: m.to, subject: m.subject, text: m.text, opt: { htmlBody: m.html } }))); const sam = alle.filter(m => m.to === "sam@test.local"), bros = alle.filter(m => m.to === "phil@test.local");
ok("arbeider krijgt de toewijzing met de knop naar het werkportaal", sam.length === 1 && /plan een datum/i.test(sam[0].text) && sam[0].opt.htmlBody.includes("/arbeider/") && /Naar het werkportaal/.test(sam[0].opt.htmlBody), alle.map(m => m.to + " " + m.subject));
ok("zijn eigen melding 'opgelost' gaat naar BROS, niet terug naar hem", bros.length === 1 && /Sigma Sam/.test(bros[0].text) && !sam.some(m => /Deur bijgesteld/.test(m.text)), bros.map(m => m.text.slice(0, 200)));
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : "  → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
