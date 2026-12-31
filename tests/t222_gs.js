// Code.gs 2.2: tweestapsverificatie in de teamacties (caller + tokenAal) en het inbraakalarm (beveiligingAlarm) — enkel verzonnen gegevens
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(process.env.PB_REPO || path.join(__dirname, ".."), "drive/Code.gs"), "utf8");
const R = {}; const ok = (k, c, x) => { R[k] = c ? "OK" : "FOUT " + JSON.stringify(x === undefined ? null : x).slice(0, 700); };
const PROPS = {}; const mails = []; const cache = {};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwtMet = (aal) => b64({ alg: "HS256" }) + "." + b64({ sub: "b", aal }) + ".sig";
const ctx = { console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error, encodeURIComponent, Set, Intl,
  Utilities: { base64Decode: (s) => [...Buffer.from(s, "base64")], newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString("utf8") }), formatDate: () => "2027-01-12" },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] || null, setProperty(k, v) { PROPS[k] = String(v); }, deleteProperty(k) { delete PROPS[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put(k, v) { cache[k] = v; }, remove(k) { delete cache[k]; } }) },
  Logger: { log() { } }, MailApp: { getRemainingDailyQuota: () => 100 }, GmailApp: { getAliases: () => [], sendEmail: (to, s, t) => mails.push({ to, s, t }) } };
vm.createContext(ctx); vm.runInContext(src + "\n;this.__t = { caller, tokenAal, beveiligingAlarm };", ctx); const T = ctx.__t;
let MFA = false, SIGNALEN = {};
ctx.pbReq = (p) => p.startsWith("/auth/v1/user") ? { id: "b" } : [{ role: "beheer", name: "Phil", active: true }];
ctx.pbAdmin = (p, m, b) => { if (p.startsWith("/rest/v1/instellingen")) return [{ value: { verplicht: MFA } }]; if (p.includes("beveiliging_signalen")) return SIGNALEN; return []; };
ok("tokenAal leest de tweede stap uit het token", T.tokenAal(jwtMet("aal2")) === "aal2" && T.tokenAal(jwtMet("aal1")) === "aal1" && T.tokenAal("rommel") === "");
let fout = ""; try { T.caller(jwtMet("aal1"), false); } catch (e) { fout = e.message; }
ok("niet verplicht: teamactie lukt zonder code", fout === "", fout);
MFA = true; delete cache["mfa-verplicht"]; fout = ""; try { T.caller(jwtMet("aal1"), false); } catch (e) { fout = e.message; }
ok("verplicht: teamactie zonder code geweigerd", /Tweestapsverificatie vereist/.test(fout), fout);
fout = ""; try { T.caller(jwtMet("aal2"), true); } catch (e) { fout = e.message; }
ok("verplicht: met code lukt het", fout === "", fout);
SIGNALEN = { sinds: "2027-01-12T08:00:00Z", log: [{ ts: "2027-01-12T09:00:00Z", soort: "profiel_gewijzigd", wat: "medewerker@test.local", detail: { rol: ["medewerker", "beheer"], actief: [true, true], email: ["a", "a"] }, door: "beheer@test.local" }],
  massa_verwijderd: [{ door: "medewerker@test.local", aantal: 400, tabellen: "taken, notities" }], auth: { herstel: [], ip: [{ wie: "beheer@test.local", ips: 4 }], mfa_weg: [], aanmelden_zelf: [{ wie: "vreemd@test.local", ts: "2027-01-12T09:30:00Z" }] } };
let r = T.beveiligingAlarm();
ok("alarm: één mail met rolwijziging, massaal verwijderd, 4 plaatsen en zelf aangemaakt account", mails.length === 1 && /rol medewerker → beheer/.test(mails[0].t) && /MASSAAL VERWIJDERD: 400/.test(mails[0].t) && /4 verschillende plaatsen/.test(mails[0].t) && /maakte zichzelf aan/.test(mails[0].t) && /beveiligingsmelding \(4\)/.test(mails[0].s), { r, m: mails[0] });
r = T.beveiligingAlarm();
ok("alarm: dezelfde meldingen niet opnieuw", mails.length === 1 && r.nieuw.length === 0, r);
SIGNALEN.log.push({ ts: "2027-01-12T10:00:00Z", soort: "instelling", wat: "mfa", detail: { oud: { verplicht: true }, nieuw: { verplicht: false } }, door: "beheer@test.local" });
r = T.beveiligingAlarm();
ok("alarm: tweestapsverificatie uitgezet → nieuwe mail", mails.length === 2 && /NIET MEER verplicht/.test(mails[1].t), mails[1]);
ok("onderhoud roept het alarm op", /try \{ beveiligingAlarm\(\); \}/.test(src));
let n = 0; for (const [k, v] of Object.entries(R)) { console.log((v === "OK" ? "  " : "✗ ") + k + (v === "OK" ? "" : "  → " + v)); if (v === "OK") n++; }
console.log(`\n${n}/${Object.keys(R).length} OK`); if (n !== Object.keys(R).length) process.exitCode = 1;
