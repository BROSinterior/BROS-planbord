// Code.gs 1.84 (script 073): mails over productietekeningen — voorgelegd (één mail per klant), akkoord voor productie
// (melding aan de projectleider + bevestiging aan de klant), geannuleerd (klant + aannemers die ze al kregen) en de goedgekeurde
// tekening naar de aannemer (mwmail). Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 500); };
let cache = {}; const mails = []; const patches = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, getProperties: () => ({}), setProperty() { }, deleteProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: () => "2026-12-03" }, Logger: { log() { } }, ContentService: {}, Session: { getScriptTimeZone: () => "Europe/Brussels" },
  MailApp: { getRemainingDailyQuota: () => 100 },
  DriveApp: { getFileById: (id) => ({ getBlob: () => ({ id, setContentType(t) { this.type = t; return this; } }) }) },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => mails.push({ to, subject, text, opt: opt || {} }) } };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { productieMail, meerwerkMail };", ctx); const T = ctx.__t;
const P = "dddddddd-8400-0000-0000-000000000001", G1 = "aaaaaaaa-8400-0000-0000-000000000001", G2 = "aaaaaaaa-8400-0000-0000-000000000002", G3 = "aaaaaaaa-8400-0000-0000-000000000003";
const CK = "cccccccc-8400-0000-0000-000000000001", CA = "cccccccc-8400-0000-0000-000000000002";
const PROJ = { nummer: "260099", klant: "Delta Daan", naam: "Renovatie", adres: "Teststraat 12", gemeente: "Antwerpen", lead: "lead" };
const GK = {
  [G1]: { id: G1, project_id: P, soort: "productie", titel: "Keuken R1", bestand_naam: "BRO_KEUKEN_R1.pdf", status: "open", geldig_tot: "2026-12-10", toelichting: "Kijk de bovenkasten na." },
  [G2]: { id: G2, project_id: P, soort: "productie", titel: "Dressing R2", bestand_naam: "BRO_DRESSING_R2.pdf", status: "open", geldig_tot: "2026-12-12", toelichting: "" },
  [G3]: { id: G3, project_id: "anders", soort: "productie", titel: "Ander project", bestand_naam: "x.pdf", status: "open" } };
let wie = { id: "b", name: "Phil", role: "beheer" };
ctx.callerAny = (tok) => { if (tok !== "ok") throw new Error("Geen login meegestuurd."); return wie; };
ctx.caller = (tok) => { if (tok !== "ok" || wie.role === "klant") throw new Error("Geen toegang."); return wie; };
ctx.pbAdmin = (p, m, b) => {
  if (m === "patch") { patches.push([p, b]); return []; }
  if (p.startsWith("/rest/v1/goedkeuringen")) { const id = (p.match(/id=(?:eq\.|in\.\()([0-9a-f-]{36})/) || [])[1]; return Object.values(GK).filter(g => p.includes(g.id)).map(g => Object.assign({ bevestiging_drive_id: "drvPT", posten: [] }, g)); }
  if (p.startsWith("/rest/v1/projecten")) return [Object.assign({}, PROJ)];
  if (p.startsWith("/rest/v1/project_contacten")) return [{ contact_id: CK }];
  if (p.startsWith("/rest/v1/contacten")) return p.includes(CA) ? [{ id: CA, naam: "Omega Olaf", contactpersoon: "Olaf", email: "olaf@test.local", user_id: "ua" }] : [{ id: CK, naam: "Delta Daan", contactpersoon: "", email: "klant@test.local", user_id: "uk" }];
  if (p.startsWith("/rest/v1/profiles")) return [{ name: "Noa", email: "noa@test.local" }];
  if (p.startsWith("/rest/v1/goedkeuring_aannemers")) return p.includes("gemeld_op=not.is.null") ? [{ contact_id: CA }] : [{ id: "r1", contact_id: CA }];
  return [];
};
const alles = (m) => m.subject + "\n" + m.text + "\n" + (m.opt.htmlBody || "");
let r;
// voorgelegd
try { T.productieMail({ ids: [G1], soort: "voorgelegd", token: "fout" }); r = "geen fout"; } catch (e) { r = e.message; }
ok("zonder login geen mail", /login/.test(r) && mails.length === 0, r);
wie = { id: "k", name: "Delta Daan", role: "klant" }; r = T.productieMail({ ids: [G1], soort: "voorgelegd", token: "ok" });
ok("een klant kan niet voorleggen", !r.ok && mails.length === 0, r);
wie = { id: "b", name: "Phil", role: "beheer" };
r = T.productieMail({ ids: [G1, G3], soort: "voorgelegd", token: "ok" });
ok("tekeningen van verschillende projecten → geweigerd", !r.ok && /verschillende projecten/.test(r.error), r);
r = T.productieMail({ ids: [G1, G2], soort: "voorgelegd", token: "ok" });
ok("voorgelegd: één mail aan de klant voor beide tekeningen", r.ok && mails.length === 1 && mails[0].to === "klant@test.local" && /2 productietekeningen ter goedkeuring/.test(mails[0].subject) && /Keuken R1/.test(mails[0].opt.htmlBody) && /Dressing R2/.test(mails[0].opt.htmlBody), [r, mails.map(m => m.subject)]);
ok("voorgelegd: vroegste datum en de toelichting, link naar het portaal, geen bedragen", /10\/12\/2026/.test(mails[0].opt.htmlBody) && /bovenkasten/.test(mails[0].opt.htmlBody) && /BROS-planbord\/klant/.test(mails[0].opt.htmlBody) && !/€/.test(alles(mails[0])), mails[0].opt.htmlBody.slice(0, 400));
// beslist (klant)
GK[G1].status = "akkoord"; Object.assign(GK[G1], { beslist_door: "k", beslist_naam: "Delta Daan", beslist_email: "klant@test.local", beslist_op: "2026-12-03T10:00:00Z", beslist_ip: "1.2.3.4" });
const n1 = mails.length; r = T.productieMail({ ids: [G1], soort: "beslist", token: "ok" });
ok("beslist door het team → geweigerd", !r.ok && mails.length === n1, r);
wie = { id: "x", name: "Iemand Anders", role: "klant" }; r = T.productieMail({ ids: [G1], soort: "beslist", token: "ok" });
ok("een andere klant-login → niets", r.ok && mails.length === n1, r);
wie = { id: "k", name: "Delta Daan", role: "klant" }; r = T.productieMail({ ids: [G1], soort: "beslist", token: "ok" });
const nieuw = mails.slice(n1);
ok("akkoord: melding aan de projectleider + bevestiging aan de klant", r.ok && nieuw.length === 2 && nieuw[0].to === "noa@test.local" && /Akkoord voor productie/.test(nieuw[0].subject) && /1\.2\.3\.4/.test(nieuw[0].opt.htmlBody) && nieuw[1].to === "klant@test.local" && /Bevestiging van je akkoord: Keuken R1/.test(nieuw[1].subject), nieuw.map(m => [m.to, m.subject]));
r = T.productieMail({ ids: [G1], soort: "beslist", token: "ok" });
ok("akkoord: maar één keer gemaild", r.ok && mails.length === n1 + 2, r);
// de goedgekeurde tekening naar de aannemer (mwmail)
wie = { id: "b", name: "Phil", role: "beheer" }; const n2 = mails.length; r = T.meerwerkMail({ id: G1, token: "ok" });
const am = mails[n2];
ok("aannemer: goedgekeurde tekening met pdf in bijlage, werfadres i.p.v. klantnaam", r.ok && am && am.to === "olaf@test.local" && /^Goedgekeurde productietekening · Teststraat 12 · Keuken R1$/.test(am.subject) && am.opt.attachments && am.opt.attachments[0].id === "drvPT" && !/Delta Daan/.test(am.subject) && /Produceer volgens precies deze versie/.test(am.text), am && [am.subject, am.text.slice(0, 300)]);
ok("aannemer: met login de knop naar het portaal, gemeld_op gezet", /BROS-planbord\/aannemer/.test(am.opt.htmlBody) && /Ontvangen/.test(am.opt.htmlBody) && patches.some(([p, b]) => p.includes("goedkeuring_aannemers?id=eq.r1") && b.gemeld_op), patches);
// geannuleerd (beheer)
GK[G1].status = "geannuleerd"; GK[G1].annuleer_reden = "Vervangen door R2."; wie = { id: "m", name: "Noa", role: "medewerker" };
const n3 = mails.length; r = T.productieMail({ ids: [G1], soort: "geannuleerd", token: "ok" });
ok("annuleren melden: enkel beheer", !r.ok && mails.length === n3, r);
wie = { id: "b", name: "Phil", role: "beheer" }; r = T.productieMail({ ids: [G1], soort: "geannuleerd", token: "ok" });
const an = mails.slice(n3);
ok("geannuleerd: de klant en de aannemer die de tekening al kreeg, met de reden", r.ok && an.length === 2 && an[0].to === "klant@test.local" && /geannuleerd/i.test(an[0].subject) && an[1].to === "olaf@test.local" && /^GEANNULEERD — productietekening · Teststraat 12/.test(an[1].subject) && an.every(m => /Vervangen door R2/.test(m.text)), an.map(m => [m.to, m.subject]));
r = T.productieMail({ ids: [G1], soort: "geannuleerd", token: "ok" });
ok("geannuleerd: maar één keer gemaild", r.ok && mails.length === n3 + 2, r);
Object.entries(R).forEach(([k, v]) => console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v)));
console.log(`\n${Object.values(R).filter(x => x === "OK").length}/${Object.keys(R).length} OK`);
