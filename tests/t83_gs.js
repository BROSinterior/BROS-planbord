// Code.gs 1.83: in mails aan aannemers heet een project naar het werfadres (straat + nummer) i.p.v. de klantnaam.
// Zonder adres blijft de klantnaam; meldingen aan BROS zelf en mails aan de klant houden de klantnaam. Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 500); };
let cache = {}; const mails = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, getProperties: () => ({}), setProperty() { }, deleteProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: () => "2026-12-02" }, Logger: { log() { } }, ContentService: {}, Session: { getScriptTimeZone: () => "Europe/Brussels" },
  MailApp: { getRemainingDailyQuota: () => 100 },
  DriveApp: { getFileById: (id) => ({ getBlob: () => ({ id, setContentType() { return this; } }) }) },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text, opt) => mails.push({ to, subject, text, opt: opt || {} }) } };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { projAan, meerwerkMail, koppelMail, prijsaanvraagMail, antwoordMail, werfpuntAntwoord, werfpuntReactie, aanPrijsMail };", ctx); const T = ctx.__t;
const P = "dddddddd-8300-0000-0000-000000000001", CA = "cccccccc-8300-0000-0000-000000000001", CK = "cccccccc-8300-0000-0000-000000000002", ID = "aaaaaaaa-8300-0000-0000-000000000001";
const MET = { nummer: "260099", klant: "Delta Daan", naam: "Renovatie", adres: "Teststraat 12", postcode: "2018", gemeente: "Antwerpen", lead: "lead" };
const ZONDER = { nummer: "260098", klant: "Sigma Sam", naam: "Sigma Sam", adres: "", gemeente: "Gent", lead: "lead" };
let PROJ = MET, gekoppeld = true, rij = {};
const AAN = { id: CA, naam: "Omega Olaf", contactpersoon: "Olaf", bedrijf: "", email: "olaf@test.local", user_id: "ua", soort: "aannemer", taal: "nl" };
const KLANT = { id: CK, naam: "Delta Daan", contactpersoon: "", email: "klant@test.local", user_id: "uk", soort: "klant", taal: "nl" };
ctx.caller = (tok) => { if (tok !== "ok") throw new Error("Geen toegang."); return { id: "b", name: "Phil", role: "beheer" }; };
ctx.callerAny = (tok) => { if (tok !== "aan") throw new Error("Geen toegang."); return { id: "ua", name: "Omega Olaf", role: "aannemer" }; };
ctx.pbAdmin = (p, m) => {
  if (m === "patch") return [];
  if (p.startsWith("/rest/v1/projecten")) return [Object.assign({}, PROJ)];
  if (p.startsWith("/rest/v1/project_contacten?id=")) return [{ id: ID, project_id: P, contact_id: CA, rol: "aannemer", loten: [9], notitie: "" }];
  if (p.startsWith("/rest/v1/project_contacten")) return gekoppeld ? [{ id: "x" }] : [];
  if (p.startsWith("/rest/v1/contacten")) return [rij.contact === "klant" ? KLANT : AAN];
  if (p.startsWith("/rest/v1/loten")) return [{ nr: 9, naam: "VLOEREN" }];
  if (p.startsWith("/rest/v1/goedkeuringen")) return [{ id: ID, project_id: P, soort: "meerwerk", status: "akkoord", titel: "Meerwerk trap", posten: [], beslist_op: "2026-12-01T09:00:00Z", beslist_naam: "Delta Daan", bevestiging_drive_id: "drv" }];
  if (p.startsWith("/rest/v1/goedkeuring_aannemers")) return [{ id: "g1", contact_id: CA }];
  if (p.startsWith("/rest/v1/prijsaanvragen")) return [{ id: ID, project_id: P, contact_id: CA, loten: [9], titel: "Parket", status: "open", ingediend_op: "2026-12-01", created_by: "lead" }];
  if (p.startsWith("/rest/v1/profiles")) return [{ id: "lead", name: "Noa", email: "noa@test.local", role: "beheer", active: true }];
  if (p.startsWith("/rest/v1/prijsaanvraag_regels")) return [];
  if (p.startsWith("/rest/v1/aannemer_meetstaten")) return [{ id: ID, project_id: P, contact_id: CA, versie: 1, gedeeld: true, status: rij.ms || "gedeeld", gedeeld_door: "lead", beslist_naam: "Omega Olaf", regels: [{ code: "9.1", omschrijving: "Parket", hoeveelheid: 26, eenheid: "m2", prijs: 165, status: "offerte" }] }];
  if (p.startsWith("/rest/v1/taak_voorstellen")) return [{ id: ID, project_id: P, bron: "aannemer", contact_id: CA, titel: "Vraag over de trap", vraag: "Welke kleur?", bros_antwoord: "Naturel", beantwoord_op: "2026-12-01" }];
  if (p.startsWith("/rest/v1/vaststellingen")) return [{ id: ID, nr: 4, titel: "Plint los", status: "open", project_id: P, contact_id: CA, gemeld_door_aannemer: rij.contact === "klant" ? null : CA, gemeld_door_klant: rij.contact === "klant" ? CK : null, bros_antwoord: "Wordt nagekeken", beantwoord_op: "2026-12-01", opmerking: "01/12 10:00 · Noa · BROS (team): Graag morgen" }];
  return [];
};
const laatste = () => mails[mails.length - 1];
const alles = (m) => m.subject + "\n" + m.text + "\n" + (m.opt.htmlBody || "");
// helper
ok("projAan: adres als het er is", T.projAan(MET) === "Teststraat 12");
ok("projAan: zonder adres de klantnaam (zoals vroeger)", T.projAan(ZONDER) === "Sigma Sam" && T.projAan({ klant: "Tau Tim", naam: "Keuken", adres: "  " }) === "Tau Tim · Keuken");
// meer-/minderwerk
T.meerwerkMail({ id: ID, token: "ok" }); let m = laatste();
ok("meerwerk: onderwerp met het adres, geen klantnaam als projectnaam", /Goedgekeurd meer-\/minderwerk · Teststraat 12 · Meerwerk trap/.test(m.subject) && /voor Teststraat 12 \(Antwerpen\)/.test(m.text), [m.subject, m.text.slice(0, 160)]);
// koppelmail
T.koppelMail({ id: ID, token: "ok" }); m = laatste();
ok("nieuw project: 'Nieuw project · Teststraat 12'", /^Nieuw project · Teststraat 12 · 9\. VLOEREN$/.test(m.subject) && !/Delta Daan/.test(alles(m)) && /Teststraat 12<\/b> \(Antwerpen\)/.test(m.opt.htmlBody), [m.subject, m.opt.htmlBody.slice(0, 300)]);
PROJ = ZONDER; cache = {}; T.koppelMail({ id: ID, token: "ok" }); m = laatste();
ok("nieuw project zonder adres: klantnaam zoals vroeger", /^Nieuw project · Sigma Sam/.test(m.subject), m.subject);
PROJ = MET;
// prijsaanvraag
cache = {}; T.prijsaanvraagMail({ id: ID, soort: "nieuw", token: "ok" }); m = laatste();
ok("prijsaanvraag (gekoppeld): adres, gemeente erachter, geen klantnaam", /^Prijsaanvraag · Teststraat 12/.test(m.subject) && /Teststraat 12<\/b> \(Antwerpen\)/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), [m.subject, m.opt.htmlBody.slice(0, 300)]);
gekoppeld = false; cache = {}; T.prijsaanvraagMail({ id: ID, soort: "nieuw", token: "ok" }); m = laatste();
ok("prijsaanvraag (kandidaat): ongewijzigd — projectnummer en gemeente, adres in de tekst", /^Prijsaanvraag · project 260099 in Antwerpen/.test(m.subject) && /\(Teststraat 12, Antwerpen\)/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), [m.subject, m.opt.htmlBody.slice(0, 300)]);
gekoppeld = true; cache = {}; T.prijsaanvraagMail({ id: ID, soort: "ingediend", token: "aan" }); m = laatste();
ok("prijsopgave ingediend (melding aan BROS): klantnaam blijft", m.to === "noa@test.local" && /Prijsopgave ingediend · Delta Daan · Renovatie/.test(m.subject), [m.to, m.subject]);
// meetstaat met prijzen voor de aannemer
cache = {}; T.aanPrijsMail({ id: ID, soort: "gedeeld", token: "ok" }); m = laatste();
ok("meetstaat met prijzen gedeeld: adres in onderwerp en tekst", m.to === "olaf@test.local" && /ter goedkeuring · Teststraat 12$/.test(m.subject) && /Teststraat 12<\/b> \(Antwerpen\)/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), [m.subject, m.opt.htmlBody.slice(0, 300)]);
rij.ms = "akkoord"; cache = {}; T.aanPrijsMail({ id: ID, soort: "akkoord", token: "aan" }); m = laatste(); rij.ms = null;
ok("akkoord van de aannemer (melding aan BROS): klantnaam blijft", m.to === "noa@test.local" && /Akkoord meetstaat · Delta Daan · Renovatie/.test(m.subject), [m.to, m.subject]);
// antwoord op een vraag van een aannemer
cache = {}; T.antwoordMail({ id: ID, token: "ok" }); m = laatste();
ok("antwoord op een vraag: (260099 · Teststraat 12)", m.to === "olaf@test.local" && /260099 · Teststraat 12/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), m.opt.htmlBody.slice(0, 300));
// werfpunt: antwoord en reactie
cache = {}; T.werfpuntAntwoord({ id: ID, token: "ok" }); m = laatste();
ok("werfpunt gemeld door de aannemer: antwoord met het adres", m.to === "olaf@test.local" && /260099 · Teststraat 12/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), m.opt.htmlBody.slice(0, 300));
cache = {}; T.werfpuntReactie({ id: ID, token: "ok" }); m = laatste();
ok("reactie van BROS op een werfpunt (aannemer): adres", m.to === "olaf@test.local" && /260099 · Teststraat 12/.test(m.opt.htmlBody) && !/Delta Daan/.test(alles(m)), m.opt.htmlBody.slice(0, 300));
rij.contact = "klant"; cache = {}; T.werfpuntReactie({ id: ID, token: "ok" }); m = laatste();
ok("reactie aan een klant-contact: klantnaam blijft", m.to === "klant@test.local" && /260099 · Delta Daan/.test(m.opt.htmlBody), m.opt.htmlBody.slice(0, 300));
cache = {}; T.werfpuntAntwoord({ id: ID, token: "ok" }); m = laatste();
ok("werfpunt gemeld door de klant: geen projectnaam (zoals vroeger)", m.to === "klant@test.local" && !/Teststraat 12/.test(m.opt.htmlBody), m.opt.htmlBody.slice(0, 300));
Object.entries(R).forEach(([k, v]) => console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v)));
console.log(`\n${Object.values(R).filter(x => x === "OK").length}/${Object.keys(R).length} OK`);
