// Code.gs 1.84.1: de wekelijkse bewaking (gezondheid) rekent met de limieten van het Supabase Pro-plan (8 GB databank,
// 100 GB opslag), instelbaar met de scripteigenschappen SUPABASE_DB_MB en SUPABASE_OPSLAG_MB. Enkel verzonnen testgegevens.
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 400); };
const MB = 1048576; let props = {}, gebruik = {}; const mails = [];
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, getProperties: () => Object.assign({}, props), setProperty() { }, deleteProperty() { } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() { } }) }, LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
  Utilities: {}, Logger: { log() { } }, ContentService: {}, Session: {}, MailApp: { getRemainingDailyQuota: () => 100 },
  DriveApp: { getStorageLimit: () => 2097152 * MB, getStorageUsed: () => 746176 * MB },
  GmailApp: { getAliases: () => [], sendEmail: (to, subject, text) => mails.push({ to, subject, text }) } };
const nieuw = () => { const c = vm.createContext(Object.assign({}, ctx)); vm.runInContext(src + "\n;this.__t = { gezondheid };", c); c.pbAdmin = (p) => p.includes("pb_gebruik") ? gebruik : []; c.scriptAccount = () => "test@x.be"; c.backupFouten = () => ""; return c.__t; };   // nieuwe context: de scripteigenschappen worden per uitvoering gelezen
let T = nieuw();
gebruik = { db: 36 * MB, storage: 1039 * MB }; T.gezondheid(false);
ok("1 GB opslag op het Pro-plan: geen alarm meer", mails.length === 0, mails.map(m => m.text));
T.gezondheid(true);
ok("verslag op vraag: 1039 MB van 102400 MB (1 %), databank van 8192 MB", mails.length === 1 && /1039 MB van 102400 MB \(1 %\)/.test(mails[0].text) && /36 MB van 8192 MB/.test(mails[0].text) && !/⚠/.test(mails[0].text), mails[0] && mails[0].text);
mails.length = 0; gebruik = { db: 36 * MB, storage: 85000 * MB }; T.gezondheid(false);
ok("boven 80 % van 100 GB: wel een waarschuwing", mails.length === 1 && /opslag bijna vol/.test(mails[0].subject) && /⚠ Supabase-opslag/.test(mails[0].text), mails.map(m => m.subject));
mails.length = 0; props = { SUPABASE_OPSLAG_MB: "1024" }; T = nieuw(); gebruik = { db: 36 * MB, storage: 1039 * MB }; T.gezondheid(false);
ok("ander plan via scripteigenschap SUPABASE_OPSLAG_MB", mails.length === 1 && /1039 MB van 1024 MB/.test(mails[0].text), mails.map(m => m.text));
Object.entries(R).forEach(([k, v]) => console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : " → " + v)));
console.log(`\n${Object.values(R).filter(x => x === "OK").length}/${Object.keys(R).length} OK`);
