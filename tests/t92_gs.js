// Code.gs 1.92 (script 080): mail als de nachtelijke back-up op de Mac mini niet in orde is — één keer per probleem,
// niets zolang hij niet geïnstalleerd is, en opnieuw scherp zodra hij weer lukt. Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const props = { SERVICE_KEY: "sb_secret_test" }; const mails = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, Set, Map, encodeURIComponent, decodeURIComponent, parseInt, isNaN,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] == null ? null : props[k], getProperties: () => Object.assign({}, props), setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() { }, remove() { } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() { }, releaseLock() { } }) },
  Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 16).replace("T", " "), getUuid: () => "x" }, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  GmailApp: { getAliases: () => [], sendEmail(to, subject, text) { mails.push({ to, subject, text }); } }, UrlFetchApp: {} };
vm.createContext(ctx);
vm.runInContext(src + "\n;this.__t = { macminiBackupControle, onderhoud };", ctx); const T = ctx.__t;
let waarde = null;
ctx.pbAdmin = (p0) => { const p = decodeURIComponent(p0); if (p.startsWith("/rest/v1/instellingen?key=eq.backup_macmini")) return waarde ? [{ value: waarde }] : []; return []; };
const NU = Date.parse("2026-12-17T08:00:00Z"), uur = (h) => new Date(NU - h * 3600000).toISOString();
const stappen = (db, opslag) => ({ ssd: { status: "ok", detail: "1500 GB vrij" }, db: { status: db, detail: db === "ok" ? "90 tabellen" : "geen verbinding met de database" }, opslag: { status: opslag || "ok", detail: "852 bestanden" }, drive: { status: "uit", detail: "nog niet gekoppeld" } });

ok("niet geïnstalleerd (geen sleutel) → niets", T.macminiBackupControle(NU) === "" && mails.length === 0);
waarde = { laatste_poging: uur(5), laatste_ok: uur(5), ok: true, info: { stappen: stappen("ok") } };
ok("geslaagd vannacht → geen mail", T.macminiBackupControle(NU) === "ok" && mails.length === 0);
waarde = { laatste_poging: uur(5), laatste_ok: uur(29), ok: false, info: { stappen: stappen("fout") } };
let r = T.macminiBackupControle(NU);
ok("laatste poging mislukt → mail met de stap die faalde", r === "gemeld" && mails.length === 1 && /back-up Mac mini niet in orde/.test(mails[0].subject) && /db: geen verbinding met de database/.test(mails[0].text), [r, mails]);
ok("mail: geen 'drive' (nog niet gekoppeld is geen fout)", !/- drive/.test(mails[0].text));
r = T.macminiBackupControle(NU + 3600000);
ok("hetzelfde probleem een uur later → geen tweede mail", r === "al gemeld" && mails.length === 1, r);
waarde = { laatste_poging: uur(1), laatste_ok: uur(29), ok: false, info: { stappen: stappen("fout", "fout") } };
T.macminiBackupControle(NU);
ok("een bijkomend probleem → nieuwe mail", mails.length === 2 && /opslag/.test(mails[1].text));
waarde = { laatste_poging: uur(2), laatste_ok: uur(2), ok: true, info: { stappen: stappen("ok") } };
ok("weer geslaagd → melding gewist", T.macminiBackupControle(NU) === "ok" && !props.MACMINI_GEMELD);
waarde = { laatste_poging: uur(40), laatste_ok: uur(40), ok: true, info: { stappen: stappen("ok") } };
T.macminiBackupControle(NU);
ok("40 uur niets gemeld (Mac mini uit) → mail 'geen geslaagde back-up'", mails.length === 3 && /meer dan 30 uur/.test(mails[2].text));
T.macminiBackupControle(NU + 7200000);
ok("en niet elk uur opnieuw", mails.length === 3);
waarde = { laatste_poging: uur(3), ok: false, info: { stappen: stappen("fout") } };
T.macminiBackupControle(NU);
ok("nog nooit geslaagd → mail 'nog geen geslaagde back-up'", mails.length === 4 && /Nog geen geslaagde back-up/.test(mails[3].text));
ok("onderhoud(volledig) roept de controle aan", /macminiBackupControle\(\)/.test(src.slice(src.indexOf("function onderhoud(volledig)"), src.indexOf("function onderhoud(volledig)") + 900)));
for (const [k, v] of Object.entries(R)) console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v));
console.log(`\n${Object.values(R).filter(v => v === "OK").length}/${Object.keys(R).length} OK`);
