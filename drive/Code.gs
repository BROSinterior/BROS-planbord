/**
 * BROS Planbord — Drive-script (Google Apps Script)
 * Draait als brosburo@gmail.com en maakt/koppelt projectmappen in BROS/PROJECTEN.
 *
 * Installatie (eenmalig):
 *  1. Log in als brosburo@gmail.com op https://script.google.com → Nieuw project → plak dit bestand.
 *  2. Vul de map-ID's in CONFIG in (het deel van de URL na /folders/) en de rest van YUKI en PORTAAL (geen geheimen).
 *  3. Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone → Deploy.
 *     Kopieer de "Web app URL" naar het Planbord onder Instellingen → Drive.
 *  4. Geheimen staan NIET in deze code maar in de Scripteigenschappen (tandwiel "Projectinstellingen" → Scripteigenschappen):
 *     zet daar SERVICE_KEY = de secret key van Supabase (sb_secret_…) en voer dan één keer sleutelsInstellen() uit.
 *     Die maakt zelf een nieuw Drive-secret (en zet het ook in het Planbord) en een nieuw wachtwoord voor de bot-login.
 *     Een nieuwe versie van dit script plakken wist de geheimen dus niet meer.
 *  Bij een latere wijziging aan dit script: Deploy → Manage deployments → potlood → Version: New → Deploy.
 *  Afspraken in de Google Agenda (script 041): kies bovenaan de functie agendaMachtiging, klik Uitvoeren en geef toestemming voor Agenda
 *  (melding "Google heeft deze app niet geverifieerd" → Geavanceerd → Ga naar … (onveilig) → Toestaan). Daarna een nieuwe versie online zetten.
 *  Controle: Planbord › Instellingen › Drive-koppeling › Agenda testen.
 */
/* ---- Geheimen: uit de Scripteigenschappen, nooit in de code (en dus nooit in git) ---- */
let _geheimen = null;
function geheim(naam) {
  if (!_geheimen) _geheimen = PropertiesService.getScriptProperties().getProperties();
  return String(_geheimen[naam] || "").trim();
}
/** 1.70: een vaste instelling — eerst de scripteigenschap, anders wat (vroeger) in de code ingevuld werd. Zo kan elke nieuwe Code.gs
 *  ongewijzigd geplakt worden, zodra instellingenBewaren() één keer uitgevoerd is. */
function instelling(naam, inCode) { const v = geheim(naam); return v || (inCode && inCode !== "VUL-IN" ? inCode : ""); }
function willekeurig() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); }   // 64 tekens, cryptografisch willekeurig
const CONFIG = {
  get SECRET() { return geheim("DRIVE_SECRET"); },   // scripteigenschap, gezet door sleutelsInstellen() (zelfde waarde staat in Planbord → Instellingen → Drive)
  get PROJECTEN_FOLDER_ID() { return instelling("PROJECTEN_FOLDER_ID", "VUL-IN"); },   // map BROS/PROJECTEN (scripteigenschap sinds 1.70)
  get SJABLOON_FOLDER_ID() { return instelling("SJABLOON_FOLDER_ID", "VUL-IN"); },     // map BROS/PROJECTEN/A SJABLOON
};

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    try { onderhoudZeker(); } catch (x) { }   // 1.48: de onderhoudstrigger bestaat (zonder dat iemand iets moet uitvoeren)
    if (body.action === "reset") return json(portaalReset(body));   // klantenportaal: "wachtwoord vergeten" — bewust zonder secret, stuurt enkel een mail naar een bestaande klantlogin
    if (body.action === "gkmail") return json(goedkeuringMail(body));
    if (body.action === "mwmail") return json(meerwerkMail(body));   // 1.84: ook een goedgekeurde productietekening (zelfde weg naar de aannemer)
    if (body.action === "productiemail") return json(productieMail(body));   // 1.84 (script 073): productietekeningen voorgelegd / goedgekeurd / geannuleerd
    if (body.action === "opleveringmail") return json(opleveringMail(body));   // 1.85 (script 074): PV/aanvulling/bevestiging naar de klant, punten per aannemer, akkoord op afstand
    if (body.action === "naservicemail") return json(naserviceMail(body));   // 1.77: naservice — meteen mailen na een melding/reactie in een portaal
    if (body.action === "oplevering") return json(opleveringActie(body));    // 1.77: pv van de definitieve oplevering (beheer)   // 1.76: goedgekeurd meer-/minderwerk → pdf-bevestiging aan de aannemer(s) // portaal (klant beslist) én Planbord: identiteit en rol via het meegestuurde login-token
    if (body.action === "voorstelmail") return json(voorstelMailAannemer(body)); // aannemersportaal: melding van een vraag/opmerking (token-gecontroleerd, aannemer)
    if (body.action === "prijsaanvraagmail") return json(prijsaanvraagMail(body)); // prijsaanvragen: team (token) → aannemer, of aannemer (token) → BROS
    if (body.action === "koppelmail") return json(koppelMail(body));
    if (body.action === "aanprijsmail") return json(aanPrijsMail(body)); // meetstaat met prijzen (script 032): team (beheer) → aannemer bij delen, aannemer → BROS bij akkoord/tegenvoorstel
    if (body.action === "klantmelding") return json(klantMelding(body));
    if (body.action === "ovmail") return json(overeenkomstMail(body)); // overeenkomsten (script 039): voorgelegd (team), code en beslist (klant) // klantenportaal (script 035): keuze gemaakt, meerwerk aangevraagd of werfpunt gemeld → mail aan de projectverantwoordelijke
    if (body.action === "werfpuntmelding") return json(werfpuntMelding(body));
    if (body.action === "werfpuntfeedback") return json(werfpuntFeedback(body));   // aannemer (script 044): opmerking/foto bij een toegewezen werfpunt zonder het op te lossen → mail aan de projectverantwoordelijke   // aannemer (script 043): nieuw werfpunt gemeld in de werfmodus → mail aan de projectverantwoordelijke (token-gecontroleerd)
    if (body.action === "opname") return json(opnameDrive(body));   // 1.54 (script 051): de verwerkingscomputer (login met rol verwerker, lopende opdracht) bewaart opnames en transcripten in de projectmap
    if (body.action === "plan") return json(planDrive(body));
    if (body.action === "render") return json(renderDrive(body));   // 1.59 (script 055): de verwerkingscomputer bewaart renders en A3-presentaties in Renders/ van de projectmap   // 1.57 (script 054): de verwerkingscomputer bewaart omgezette plannen (Plan2CAD) in Plannen/DXF van de projectmap
    if (body.action === "bestand") return json(portaalBestand(body));
    if (body.action === "yukimails" || body.action === "yukizoeklijst") {   // 1.50.1: het archief-script (archief@bros.be) — met een EIGEN secret (ARCHIEF_SECRET), niet het Drive-secret van het team
      if (!archiefSecretOk(body.archief_secret)) return json({ ok: false, error: "Geen toegang (ARCHIEF_SECRET klopt niet)." });
      return json(body.action === "yukimails" ? yukiMailsVanArchief(body) : { ok: true, nummers: yukiZoeklijst(body.dagen) });
    }
    if (!body.secret || body.secret !== CONFIG.SECRET) return json({ ok: false, error: "Geen toegang (secret klopt niet)." });
    if (body.action === "factuurpdf") return json(factuurPdf(body));   // 1.66 (script 062): beheer (secret + token) koppelt een factuur-pdf (wachtende Yuki-pdf of zelf opgeladen) aan een verstuurde factuur → Documenten/Facturen, gedeeld met de klant
    if (body.action === "ping") return json({ ok: true, info: "Verbinding en secret in orde.", projecten: DriveApp.getFolderById(CONFIG.PROJECTEN_FOLDER_ID).getName(), sjabloon: DriveApp.getFolderById(CONFIG.SJABLOON_FOLDER_ID).getName() });
    // Drive-acties: naast het secret ook een geldig teamlogin vereist (het secret alleen volstaat niet meer), en enkel mappen onder PROJECTEN
    if (body.action === "create") { caller(body.token, false); return json(createOrLink(String(body.klant || "").trim(), true)); }
    if (body.action === "link") { caller(body.token, false); return json(createOrLink(String(body.klant || "").trim(), false)); }
    if (body.action === "list") { caller(body.token, false); onderProjecten(String(body.folderId || "")); return json(listById(String(body.folderId || ""))); }
    if (body.action === "template") { caller(body.token, false); return json(getTemplate(String(body.match || "MEETSTAAT"))); }
    if (body.action === "put") { caller(body.token, false); onderProjecten(String(body.folderId || "")); return json(putFile(body)); }
    if (body.action === "invite") return json(portaalInvite(body));
    if (body.action === "arbeiderlogin") return json(arbeiderLogin(body));   // 1.80: login voor een arbeider (beheer)
    if (body.action === "kasticketmail") return json(kasticketMail(body));   // 1.80: goedgekeurd kasticket meteen naar Yuki (beheer)
    if (body.action === "uitvoeringsync") return json(uitvoeringSyncActie(body));   // 1.95 (script 083): taken van arbeiders → agenda "BROS - uitvoeringen" (team)
    if (body.action === "share") return json(portaalShare(body));
    if (body.action === "notitiemail") return json(notitieMail(body));
    if (body.action === "commissiemail") return json(commissieMail(body));   // 1.91 (script 079): uitbetaling van een commissie → mail aan de partner
    if (body.action === "ontwerpmail") return json(ontwerpMail(body));   // 1.63 (script 059): ontwerpronde gepubliceerd → mail aan de klant(en) met portaaltoegang
    if (body.action === "assistentmail") return json(assistentMail(body));   // vanuit de Edge Function (secret), melding aan de verantwoordelijke
    if (body.action === "werfverslagmail") return json(werfverslagMail(body));
    if (body.action === "afspraak") return json(afspraakSync(body));
    if (body.action === "agendatest") return json(agendaStatus(body));   // Instellingen › Agenda testen (1.47)
    if (body.action === "agendaweek") return json(agendaWeek(body));
    if (body.action === "yukifactuur") return json(yukiFactuur(body));   // 1.73: rechtstreeks factureren in Yuki (1.79: btw-codes, omzetrekening en 6 %-vermelding volgens dnf)   // 1.73: afspraken uit de Google Agenda in de weekagenda van Uren
    if (body.action === "herinneringen") { try { caller(body.token, true); } catch (x) { return json({ ok: false, error: "Alleen beheerders kunnen herinneringen versturen." }); } return json(Object.assign({ ok: true }, herinneringenVersturen())); }   // 1.50 (script 048): goedgekeurde betalingsherinneringen nu versturen (enkel beheer)
    if (body.action === "antwoordmail") return json(antwoordMail(body));
    if (body.action === "werfpuntantwoord") return json(werfpuntAntwoord(body));
    if (body.action === "werfpuntdoorgeven") return json(werfpuntDoorgeven(body));   // 1.97 (script 085): vraag of klacht als werfpunt naar een aannemer → mail aan hem
    if (body.action === "werfpuntreactie") return json(werfpuntReactie(body));   // werfpunt (script 044): reactie van BROS → mail aan de toegewezen aannemer   // werfpunt (script 043): antwoord van BROS aan de aannemer of klant die het meldde   // vragen beantwoorden (script 042): mail met het antwoord aan de aannemer of klant   // afspraken ter plaatse (script 041): Google Agenda van brosburo + mail met agendabestand aan de deelnemers
    return json({ ok: false, error: "Onbekende actie." });
  } catch (err) {
    const msg = String(err && err.message || err); console.error(msg);
    return json({ ok: false, error: /^(Supabase|Planbord|Drive:|Exception|TypeError|ReferenceError)/.test(msg) ? "Er ging iets mis in het Drive-script. Probeer het opnieuw of verwittig BROS." : msg });
  }
}
function doGet() { return json({ ok: true, info: "BROS Planbord Drive-script actief." }); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
/* ---- beveiliging (v1.30) ---- */
/** HTML-escape voor alles wat in een mail terechtkomt (namen, titels, opmerkingen van klanten en aannemers). */
function H(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
/** 1.83: zo heet een project in mails aan aannemers — het werfadres (straat + nummer) in plaats van de klantnaam; zonder adres de klantnaam zoals vroeger. */
function projAan(p) { const a = String((p && p.adres) || "").trim(); return a || ((p && p.klant) || "") + (p && p.naam && p.naam !== p.klant ? " · " + p.naam : ""); }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(x) { const v = String(x || "").trim(); if (!UUID_RE.test(v)) throw new Error("Ongeldige verwijzing."); return v; }
/** Teller tegen misbruik (mailbommen, dagquotum Gmail): max `max` keer per `sec` seconden per sleutel. */
function quotum(key, max, sec) {
  const lock = LockService.getScriptLock(); lock.waitLock(5000);
  try { const c = CacheService.getScriptCache(); const k = "q:" + key; const n = Number(c.get(k) || 0); if (n >= max) return false; c.put(k, String(n + 1), sec); return true; }
  finally { lock.releaseLock(); }
}
/** Eénmalig per sleutel binnen `sec` seconden (bv. één mail per beslissing). */
function eenmalig(key, sec) { return quotum("1:" + key, 1, sec); }
/** Beveiliging: een map-id moet onder BROS/PROJECTEN liggen (max. 8 niveaus diep), anders geen toegang. */
function onderProjecten(folderId) {
  if (!folderId) throw new Error("Geen map-id.");
  let id = folderId;
  for (let i = 0; i < 8; i++) {
    if (id === CONFIG.PROJECTEN_FOLDER_ID) return true;
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?supportsAllDrives=true&fields=id,parents", { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    const f = JSON.parse(r.getContentText() || "{}"); if (f.error || !f.parents || !f.parents.length) break;
    id = f.parents[0];
  }
  throw new Error("Deze map ligt niet onder PROJECTEN.");
}

/** Maakt de projectmap aan uit het sjabloon (create=true) of koppelt een bestaande map met die naam. */
function createOrLink(klant, create) {
  if (!klant) return { ok: false, error: "Geen klantnaam." };
  const existing = driveQuery("mimeType='application/vnd.google-apps.folder' and trashed=false and '" + CONFIG.PROJECTEN_FOLDER_ID + "' in parents and name='" + klant.replace(/'/g, "\\'") + "'", "id,name,webViewLink");
  if (existing.length) { const f = existing[0]; return { ok: true, created: false, folder: { id: f.id, url: f.webViewLink, name: f.name }, files: listFiles(f.id, "") }; }
  // Geen exacte naam: zoek een map die op hoofdletters, spaties en leestekens na hetzelfde heet (bv. "Delta - Daan" ↔ "Delta Daan")
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
  const alle = driveQuery("mimeType='application/vnd.google-apps.folder' and trashed=false and '" + CONFIG.PROJECTEN_FOLDER_ID + "' in parents", "id,name,webViewLink");
  const lijkend = alle.filter(f => norm(f.name) === norm(klant));
  if (lijkend.length === 1) { const f = lijkend[0]; return { ok: true, created: false, folder: { id: f.id, url: f.webViewLink, name: f.name }, files: listFiles(f.id, "") }; }
  if (lijkend.length > 1) return { ok: false, error: "Meerdere mappen lijken op \"" + klant + "\": " + lijkend.map(f => f.name).join(", ") + ". Vul de exacte mapnaam in bij Drive-map." };
  if (!create) return { ok: false, error: "Geen map gevonden met de naam \"" + klant + "\" in PROJECTEN." };
  const root = driveCreateFolders([{ name: klant, parent: CONFIG.PROJECTEN_FOLDER_ID }])[0];
  const files = copyTemplate(root.id, klant);
  return { ok: true, created: true, folder: { id: root.id, url: root.webViewLink, name: root.name }, files: files };
}

/* ---- Sjabloon kopiëren via de Drive REST API: mappen per laag en alle bestanden tegelijk (fetchAll = parallel) ---- */
const SKIP = (name) => name.indexOf("~$") === 0 || name.indexOf("._") === 0 || name.indexOf("Icon") === 0 || name === ".DS_Store";
function driveReq(url, method, payload) {
  return { url: url, method: method, contentType: "application/json", payload: JSON.stringify(payload), headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
}
function driveFetchAll(reqs) {
  const out = [];
  chunks(reqs, 40).forEach(batch => {
    UrlFetchApp.fetchAll(batch).forEach(r => { const j = JSON.parse(r.getContentText() || "{}"); if (j.error) throw new Error("Drive API: " + (j.error.message || r.getResponseCode())); out.push(j); });
  });
  return out;
}
/** Maakt mappen aan ({name, parent}) en geeft ze terug in dezelfde volgorde. */
function driveCreateFolders(specs) {
  if (!specs.length) return [];
  return driveFetchAll(specs.map(s => driveReq("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name,webViewLink", "post", { name: s.name, mimeType: "application/vnd.google-apps.folder", parents: [s.parent] })));
}
/** Kopieert de volledige inhoud van A SJABLOON naar de nieuwe projectmap; geeft de lijst van gekopieerde bestanden terug. */
function copyTemplate(dstRootId, klant) {
  const srcId = CONFIG.SJABLOON_FOLDER_ID;
  const map = {}; map[srcId] = { dst: dstRootId, path: "" };   // sjabloonmap-id → nieuwe map-id + pad
  let level = [srcId];
  while (level.length) {                                       // mappenboom laag per laag
    let subs = [];
    chunks(level, 20).forEach(ids => {
      const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and (" + ids.map(i => "'" + i + "' in parents").join(" or ") + ")";
      driveQuery(q, "id,name,parents").forEach(f => { const parent = (f.parents || []).find(p => map[p]); if (parent) subs.push({ src: f.id, name: f.name, parent: parent }); });
    });
    if (!subs.length) break;
    const made = driveCreateFolders(subs.map(s => ({ name: s.name, parent: map[s.parent].dst })));
    subs.forEach((s, i) => { map[s.src] = { dst: made[i].id, path: map[s.parent].path ? map[s.parent].path + "/" + s.name : s.name }; });
    level = subs.map(s => s.src);
    if (Object.keys(map).length > 300) break;
  }
  const srcIds = Object.keys(map);                             // alle bestanden in één keer opzoeken …
  let files = [];
  chunks(srcIds, 20).forEach(ids => {
    const q = "mimeType!='application/vnd.google-apps.folder' and trashed=false and (" + ids.map(i => "'" + i + "' in parents").join(" or ") + ")";
    driveQuery(q, "id,name,parents").forEach(f => { if (SKIP(f.name)) return; const parent = (f.parents || []).find(p => map[p]); if (parent) files.push({ src: f.id, name: renameFor(f.name, klant), parent: parent }); });
  });
  const copied = driveFetchAll(files.map(f => driveReq("https://www.googleapis.com/drive/v3/files/" + f.src + "/copy?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink", "post", { name: f.name, parents: [map[f.parent].dst] })));
  return copied.map((c, i) => ({ id: c.id, name: c.name, path: map[files[i].parent].path, url: c.webViewLink, mime: c.mimeType, size: Number(c.size) || 0, updated: c.modifiedTime })).filter(f => !/^image\/|^video\//.test(f.mime || ""));
}
/** "SJABLOON MEETSTAAT 2026 DEF.xlsx" → "MEETSTAAT 2026 DEF Delta Daan.xlsx"; "TEMPLATE_BROS.skp" → "Delta Daan.skp" */
function renameFor(name, klant) {
  const dot = name.lastIndexOf("."); const base = dot > 0 ? name.slice(0, dot) : name; const ext = dot > 0 ? name.slice(dot) : "";
  let b = base.replace(/SJABLOON/ig, "").replace(/TEMPLATE_?BROS/ig, "").replace(/TEMPLATE/ig, "").replace(/[\s_]+/g, " ").trim();
  return (b ? b + " " : "") + klant + ext;
}
function listById(folderId) {
  if (!folderId) return { ok: false, error: "Geen map-id." };
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + folderId + "?supportsAllDrives=true&fields=id,name,webViewLink", { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  const f = JSON.parse(r.getContentText()); if (f.error) throw new Error("Map niet gevonden: " + (f.error.message || ""));
  const lijst = { volledig: true }; const files = listFiles(f.id, "", lijst);
  return { ok: true, folder: { id: f.id, url: f.webViewLink, name: f.name }, files: files, volledig: lijst.volledig };   // volledig: geen limiet geraakt (dan mag het Planbord verdwenen bestanden opruimen)
}

/* ---- Snel oplijsten via de Drive REST API (DriveApp is te traag per map) ---- */
const MAX_FILES = 1200;
const MAX_IMG_PER_MAP = 60;   // afbeeldingen per map (renders, plannen als png); fotomappen van de werf blijven zo hanteerbaar
function driveQuery(q, fields) {
  let out = [], pageToken = null;
  do {
    const url = "https://www.googleapis.com/drive/v3/files?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&q=" + encodeURIComponent(q) + "&fields=" + encodeURIComponent("nextPageToken,files(" + fields + ")") + (pageToken ? "&pageToken=" + pageToken : "");
    const r = UrlFetchApp.fetch(url, { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    const j = JSON.parse(r.getContentText());
    if (j.error) throw new Error("Drive API: " + (j.error.message || r.getResponseCode()));
    out = out.concat(j.files || []); pageToken = j.nextPageToken;
  } while (pageToken);
  return out;
}
function chunks(arr, n) { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; }
/* 1.48: "kol=in.(…)" in stukken van 25 — een URL van Apps Script mag niet langer dan ±2 kB zijn (anders "URLFetch URL Length") */
function pbIn(voor, kol, ids, na) { let o = []; chunks([...new Set((ids || []).filter(Boolean))], 25).forEach(c => { o = o.concat(pbAdmin(voor + kol + "=in.(" + c.join(",") + ")" + (na || ""), "get") || []); }); return o; }
/* 1.48: genoeg dagquotum voor mails over? (gmail.com: ±100 ontvangers per dag) — houdt een reserve voor de belangrijke mails (codes, uitnodigingen, goedkeuringen) */
function mailRuimte(n) { try { return MailApp.getRemainingDailyQuota() >= (n || 1) + 20; } catch (e) { return true; } }
function listFiles(rootId, path, info) {
  info = info || {};
  const paths = {}; paths[rootId] = path || "";
  let level = [rootId], allIds = [rootId];
  // mappenboom in de breedte (één aanvraag per laag van max. 20 mappen)
  while (level.length) {
    let next = [];
    chunks(level, 20).forEach(ids => {
      const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and (" + ids.map(i => "'" + i + "' in parents").join(" or ") + ")";
      driveQuery(q, "id,name,parents").forEach(f => { const parent = (f.parents || []).find(p => paths[p] !== undefined); if (parent === undefined) return; paths[f.id] = paths[parent] ? paths[parent] + "/" + f.name : f.name; next.push(f.id); allIds.push(f.id); });
    });
    level = next;
    if (allIds.length > 300) { info.volledig = false; break; }
  }
  // bestanden van alle mappen (video's overslaan; afbeeldingen wel, maar max. MAX_IMG_PER_MAP per map — de recentste)
  let out = []; const imgs = {};
  chunks(allIds, 20).forEach(ids => {
    if (out.length >= MAX_FILES) { info.volledig = false; return; }
    const q = "mimeType!='application/vnd.google-apps.folder' and trashed=false and not mimeType contains 'video/' and (" + ids.map(i => "'" + i + "' in parents").join(" or ") + ")";
    driveQuery(q, "id,name,mimeType,size,modifiedTime,webViewLink,parents").forEach(f => {
      if (f.name.indexOf("~$") === 0 || f.name.indexOf("._") === 0 || f.name.indexOf("Icon") === 0 || f.name === ".DS_Store") return;
      const parent = (f.parents || []).find(p => paths[p] !== undefined);
      const row = { id: f.id, name: f.name, path: parent !== undefined ? paths[parent] : "", url: f.webViewLink, mime: f.mimeType, size: Number(f.size) || 0, updated: f.modifiedTime };
      if ((f.mimeType || "").indexOf("image/") === 0) { (imgs[row.path] = imgs[row.path] || []).push(row); } else out.push(row);
    });
  });
  Object.keys(imgs).forEach(p => { const l = imgs[p].sort((a, b) => String(b.updated).localeCompare(String(a.updated))); if (l.length > MAX_IMG_PER_MAP) info.volledig = false; out = out.concat(l.slice(0, MAX_IMG_PER_MAP)); });
  if (out.length > MAX_FILES) info.volledig = false;
  return out.slice(0, MAX_FILES);
}

/* ---- Sjabloonbestand ophalen en een bestand in de projectmap wegschrijven (voor de meetstaat-export) ---- */
/** Zoekt in A SJABLOON het Excel-bestand waarvan de naam `match` bevat en geeft het terug als base64. */
function getTemplate(match) {
  const files = listFiles(CONFIG.SJABLOON_FOLDER_ID, "").filter(f => f.name.toUpperCase().indexOf(match.toUpperCase()) >= 0 && /\.xlsx$/i.test(f.name) && f.name.indexOf("~$") !== 0);
  if (!files.length) return { ok: false, error: "Geen sjabloon gevonden met \"" + match + "\" in de naam (map A SJABLOON)." };
  const jaar = (n) => Math.max(0, ...(String(n).match(/\b20\d\d\b/g) || []).map(Number));
  files.sort((a, b) => jaar(b.name) - jaar(a.name) || String(b.updated).localeCompare(String(a.updated)));   // 1.48: bij "…2026" en "…2027" het nieuwste jaar, anders het laatst gewijzigde
  const f = files[0];
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + f.id + "?alt=media&supportsAllDrives=true", { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, error: "Sjabloon niet leesbaar (" + r.getResponseCode() + ")." };
  return { ok: true, name: f.name, path: f.path, base64: Utilities.base64Encode(r.getContent()) };
}
/** Schrijft een bestand (base64) in de projectmap, in de submap `subpath` (bv. "Documenten/Meetstaat/DEF"); submappen worden aangemaakt als ze ontbreken.
 *  Met `archiveTo` (bv. "Documenten/Meetstaat") verhuizen bestaande Excel-bestanden uit de doelmap eerst naar die map, met hun wijzigingsdatum vóór de naam (logboek van versies). */
function putFile(body) {
  const folderId = String(body.folderId || ""); if (!folderId) return { ok: false, error: "Geen projectmap gekoppeld." };
  const root = DriveApp.getFolderById(folderId);
  const folder = subfolder(root, String(body.subpath || ""));
  const archived = [];
  if (body.archiveTo) {
    const dest = subfolder(root, String(body.archiveTo));
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next(); const n = f.getName();
      if (!/\.xlsx$/i.test(n) || n.indexOf("~$") === 0 || n.indexOf("._") === 0) continue;
      const d = f.getLastUpdated(); const stamp = ("0" + d.getDate()).slice(-2) + ("0" + (d.getMonth() + 1)).slice(-2) + d.getFullYear();
      let newName = /^\d{8}\s/.test(n) ? n : stamp + " " + n; const base = newName.replace(/\.xlsx$/i, ""); let k = 2;
      while (dest.getFilesByName(newName).hasNext()) newName = base + " (" + (k++) + ").xlsx";
      f.moveTo(dest); f.setName(newName);
      archived.push({ id: f.getId(), name: newName, url: f.getUrl(), path: String(body.archiveTo), size: f.getSize(), mime: f.getMimeType(), updated: d.toISOString() });
    }
  }
  let name = String(body.name || "bestand.xlsx"); const mExt = name.match(/^(.*?)(\.[A-Za-z0-9]{1,5})?$/); const base = mExt[1], ext = mExt[2] || ""; let k = 2;   // extensie behouden (ook .pdf)
  while (folder.getFilesByName(name).hasNext()) { name = base + " (" + (k++) + ")" + ext; }
  const blob = Utilities.newBlob(Utilities.base64Decode(String(body.base64 || "")), body.mime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name);
  const file = folder.createFile(blob);
  return { ok: true, archived: archived, file: { id: file.getId(), name: file.getName(), url: file.getUrl(), path: String(body.subpath || ""), size: file.getSize(), mime: file.getMimeType(), updated: new Date().toISOString() } };
}
/** Zoekt (of maakt) een submappad; mapnamen worden vergeleken zonder hoofdletters en zonder punt/spatie op het einde ("DEF." = "DEF"). */
function subfolder(root, path) {
  let folder = root;
  const norm = (s) => String(s).trim().replace(/[.\s]+$/, "").toLowerCase();
  path.split("/").filter(Boolean).forEach(seg => {
    const it = folder.getFolders(); let found = null;
    while (it.hasNext()) { const f = it.next(); if (norm(f.getName()) === norm(seg)) { found = f; break; } }
    folder = found || folder.createFolder(seg);
  });
  return folder;
}

/* =====================================================================
   Yuki-koppeling: verkoopfacturen uit de mail koppelen aan vorderingen in het Planbord
   - Yuki mailt "Factuur van BROS: Factuur voor <klant>" (afzender via yukiworks.be); die mails moeten in deze
     Gmail (brosburo@gmail.com) toekomen — via een doorstuurfilter vanuit accounting@bros.be.
   - yukiSync() leest de nieuwe mails, haalt nummer/datum/klant/bedrag uit mail en pdf, zoekt de juiste vordering
     via de Planbord-database (login als bot-gebruiker) en vult factuurnummer, datum en bedrag in (status verzonden).
   - Verwerkte mails krijgen het label "Planbord/verwerkt"; een samenvatting gaat per mail naar YUKI.REPORT_TO.
   Installatie: YUKI invullen, éénmaal yukiInstall() uitvoeren (maakt de uurlijkse trigger + het label).
   ===================================================================== */
const YUKI = {
  get PLANBORD_URL() { return instelling("PLANBORD_URL", "VUL-IN"); },   // Supabase Project URL (scripteigenschap sinds 1.70)
  get PLANBORD_KEY() { return instelling("PLANBORD_KEY", "VUL-IN"); },   // publishable/anon key (zelfde als in config.js)
  get BOT_EMAIL() { return instelling("BOT_EMAIL", "VUL-IN"); },         // Planbord-gebruiker voor de koppeling
  get BOT_PASSWORD() { return geheim("BOT_PASSWORD"); },   // scripteigenschap, gezet door sleutelsInstellen()
  REPORT_TO: "info@bros.be",       // samenvatting na elke run met resultaat
  QUERY: 'subject:"Factuur van BROS" newer_than:60d -label:planbord-verwerkt -label:planbord-te-bekijken',   // Yuki verstuurt "namens" accounting@bros.be via yukiworks.be
  LABEL: "Planbord/verwerkt",
  LABEL_CHECK: "Planbord/te bekijken",   // niet gekoppeld: één keer gemeld; label weghalen in Gmail = opnieuw proberen
  TOL: 1.0,                        // toegelaten verschil in euro tussen factuur en berekend bedrag
};
/* =====================================================================
   Klantenportaal — uitnodigen en bestanden delen (vanuit het Planbord, actie "invite" en "share")
   Vereist de scripteigenschap SERVICE_KEY: Supabase → Project Settings → API Keys → Secret keys → een sb_secret_…-key.
   Die sleutel staat ALLEEN in de Scripteigenschappen van dit script — nooit in de code, de app of config.js.
   De uitnodigingsmail vertrekt uit de Gmail van het script (brosburo@gmail.com), zodat er geen SMTP-instelling nodig is.
   ===================================================================== */
const PORTAAL = {
  get SERVICE_KEY() { return geheim("SERVICE_KEY"); },   // scripteigenschap: de secret key van Supabase (sb_secret_…), zelf in te vullen
  URL: "https://brosinterior.github.io/BROS-planbord/klant/",   // ook toevoegen bij Supabase → Authentication → URL Configuration → Redirect URLs
  URL_AANNEMER: "https://brosinterior.github.io/BROS-planbord/aannemer/",   // aannemersportaal — idem bij Redirect URLs
  AFZENDER: "BROS",
  VAN: "archief@bros.be",   // afzender van de mails naar klanten — moet in Gmail van brosburo@gmail.com ingesteld staan als "E-mail verzenden als"-alias; anders vertrekt de mail van brosburo met dit adres als antwoordadres
  ONDERWERP: "Welkom in je BROS-klantenportaal",
};
/** Mail naar de klant: vanuit PORTAAL.VAN als dat een Gmail-alias is, anders vanuit het scriptaccount met PORTAAL.VAN als reply-to. */
function portaalMail(to, subject, text, html, bijlagen) {
  subject = String(subject || "").replace(/[\r\n]+/g, " ").slice(0, 240);
  const opt = { htmlBody: html, name: PORTAAL.AFZENDER };
  if (bijlagen && bijlagen.length) opt.attachments = bijlagen;   // 1.76: bv. de bevestiging van meer-/minderwerk (pdf)
  if (PORTAAL.VAN) { const aliases = GmailApp.getAliases(); if (aliases.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; else opt.replyTo = PORTAAL.VAN; }
  GmailApp.sendEmail(to, subject, text, opt);
}
/** Controle: welke afzenders kan dit account gebruiken? (Uitvoeren in de editor → Logboek.) */
function portaalAliassen() { Logger.log("Aliassen van " + Session.getActiveUser().getEmail() + ": " + JSON.stringify(GmailApp.getAliases()) + " — PORTAAL.VAN = " + PORTAAL.VAN); }
function pbAdmin(path, method, body, prefer) {
  if (!PORTAAL.SERVICE_KEY) throw new Error("De secret key van Supabase ontbreekt: zet ze als scripteigenschap SERVICE_KEY (Projectinstellingen → Scripteigenschappen).");
  const headers = { apikey: PORTAAL.SERVICE_KEY };
  if (PORTAAL.SERVICE_KEY.indexOf("sb_") !== 0) headers.Authorization = "Bearer " + PORTAAL.SERVICE_KEY;   // enkel de oude service_role-JWT hoort ook als Bearer; een sb_secret_-key niet
  const opt = { method: method || "get", contentType: "application/json", headers: headers, muteHttpExceptions: true };
  if (prefer) headers.Prefer = prefer;
  if (body) opt.payload = JSON.stringify(body);
  const r = UrlFetchApp.fetch(YUKI.PLANBORD_URL + path, opt); const t = r.getContentText();
  if (r.getResponseCode() >= 300) throw new Error("Supabase " + r.getResponseCode() + ": " + t.slice(0, 300));
  return t ? JSON.parse(t) : null;
}
/** Wie roept het script aan? Het Planbord stuurt het login-token mee; we lezen zijn profiel (rol) met dat token. */
function caller(token, beheerOnly) {
  if (!token) throw new Error("Geen login meegestuurd — log opnieuw in op het Planbord.");
  const u = pbReq("/auth/v1/user", "get", null, token);
  const prof = pbReq("/rest/v1/profiles?id=eq." + u.id + "&select=role,name,active", "get", null, token);
  const role = prof && prof[0] && prof[0].active !== false ? prof[0].role : "";
  if (beheerOnly ? role !== "beheer" : (role !== "beheer" && role !== "medewerker")) throw new Error(beheerOnly ? "Alleen beheerders kunnen portaaltoegang geven." : "Geen toegang.");
  if (mfaVerplichtGS() && tokenAal(token) !== "aal2") throw new Error("Tweestapsverificatie vereist — log opnieuw in op het Planbord en geef je code in.");   // 2.2 (script 090)
  return { id: u.id, name: prof[0].name, role: role };
}
/* 2.2 (script 090): tweestapsverificatie. Het token is hierboven al door Supabase gecontroleerd (/auth/v1/user); hier enkel de claim aal lezen. */
function tokenAal(token) {
  try { let d = String(token || "").split(".")[1] || ""; d = d.replace(/-/g, "+").replace(/_/g, "/"); while (d.length % 4) d += "=";
    return JSON.parse(Utilities.newBlob(Utilities.base64Decode(d)).getDataAsString()).aal || ""; } catch (e) { return ""; }
}
function mfaVerplichtGS() {
  const c = CacheService.getScriptCache(); const k = c.get("mfa-verplicht"); if (k != null) return k === "1";
  let aan = false; try { const r = pbAdmin("/rest/v1/instellingen?key=eq.mfa&select=value", "get") || []; aan = !!(r[0] && r[0].value && r[0].value.verplicht === true); } catch (e) { aan = false; }
  c.put("mfa-verplicht", aan ? "1" : "0", 300); return aan;
}
/** Uitnodigings- of herstellink voor een portaallogin (klant of aannemer); koppelt de login aan het contact. */
function portaalLink(email, naam, contactId, rol) {
  const url = rol === "aannemer" ? PORTAAL.URL_AANNEMER : PORTAAL.URL;
  let j, bestaand = false;
  if (contactId) contactId = uuid(contactId);
  try { j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "invite", email: email, data: { name: String(naam || "").slice(0, 80) }, redirect_to: url }); }
  catch (e) {
    if (!/already|exists|registered|duplicate/i.test(String(e))) throw e;
    bestaand = true;
    j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "recovery", email: email, redirect_to: url });
  }
  const link = j.action_link || (j.properties && j.properties.action_link); let userId = j.id || (j.user && j.user.id);
  if (!link) throw new Error("Geen uitnodigingslink gekregen van Supabase.");
  if (!userId) { const pr = pbAdmin("/rest/v1/profiles?email=eq." + encodeURIComponent(email) + "&select=id", "get") || []; userId = pr[0] && pr[0].id; }
  if (!userId) throw new Error("Geen gebruiker gekregen van Supabase.");
  if (bestaand) {
    const prof = pbAdmin("/rest/v1/profiles?id=eq." + userId + "&select=role,active", "get");
    const r0 = prof && prof[0];
    // een inactieve 'medewerker' is een (al dan niet ongewenste) registratie zonder toegang: die mag een portaallogin worden
    if (r0 && r0.role !== rol && !(r0.role === "medewerker" && !r0.active)) throw new Error("Dit e-mailadres hoort al bij een " + (r0.role === "beheer" || r0.role === "medewerker" ? "teamlid van het Planbord" : "login als " + r0.role) + "; gebruik een ander adres.");
    // 1.48: een inactieve 'medewerker' kan iemand zijn die zich zelf registreerde met het adres van de klant (en dus het wachtwoord kent):
    // nooit zo'n login overnemen — eerst verwijderen, dan een verse uitnodiging (enkel wie de mail ontvangt kiest het wachtwoord)
    const gebruikt = r0 && r0.role === "medewerker" && !r0.active && ["uren?user_id", "taken?assignee", "projecten?lead"].some(q => (pbAdmin("/rest/v1/" + q + "=eq." + userId + "&select=id&limit=1", "get") || []).length);
    if (r0 && r0.role === "medewerker" && !r0.active && !gebruikt) {   // (een oud-teamlid met uren/taken wordt gewoon omgezet, zoals vroeger)
      pbAdmin("/auth/v1/admin/users/" + userId, "delete");
      j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "invite", email: email, data: { name: String(naam || "").slice(0, 80) }, redirect_to: url });
      const l2 = j.action_link || (j.properties && j.properties.action_link); const u2 = j.id || (j.user && j.user.id);
      if (!l2 || !u2) throw new Error("Geen nieuwe uitnodigingslink gekregen van Supabase.");
      return portaalKoppelAf(l2, u2, false, url, rol, contactId);
    }
  }
  return portaalKoppelAf(link, userId, bestaand, url, rol, contactId);
}
function portaalKoppelAf(link, userId, bestaand, url, rol, contactId) {
  pbAdmin("/rest/v1/rpc/portaal_koppel", "post", { p_user: userId, p_rol: rol, p_contact: contactId || null });   // rol + koppeling (script 030)
  if (contactId) pbAdmin("/rest/v1/contacten?id=eq." + contactId, "patch", { portaal_sinds: new Date().toISOString() });
  return { link: link, userId: userId || null, bestaand: bestaand, url: url };
}
function portaalInvite(body) {
  const wie = caller(body.token, true);
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Geen geldig e-mailadres: " + email };
  const naam = String(body.naam || "").trim(); const contactId = String(body.contact_id || ""); const rol = body.rol === "aannemer" ? "aannemer" : "klant";
  let r; try { r = portaalLink(email, naam, contactId, rol); } catch (e) { return { ok: false, error: String(e.message || e) }; }
  const link = r.link, userId = r.userId, bestaand = r.bestaand;
  const aanhef = naam ? "Beste " + naam : "Beste";
  if (rol === "aannemer" && body.commissie) {   // 1.91 (script 079): een aanbrenger ziet enkel zijn commissie
    const tekstC = aanhef + ",\n\nBROS geeft je toegang tot je persoonlijke portaal. Daar volg je de commissie van de projecten die je bij ons aanbracht: wat er voorzien is, wat je verdiend hebt naargelang de klant betaalt, en wat al uitbetaald is.\n\nKies je wachtwoord via deze link:\n" + link + "\n\nDaarna log je altijd in op " + PORTAAL.URL_AANNEMER + " met je e-mailadres en wachtwoord.\nDe link hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".\n\nMet vriendelijke groeten,\n" + wie.name + " — BROS";
    const htmlC = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>" + H(aanhef) + ",</p><p>BROS geeft je toegang tot je persoonlijke <b>portaal</b>. Daar volg je de commissie van de projecten die je bij ons aanbracht: wat er voorzien is, wat je verdiend hebt naargelang de klant betaalt, en wat al uitbetaald is.</p>"
      + "<p style=\"margin:24px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Kies je wachtwoord</a></p>"
      + "<p>Daarna log je altijd in op <a href=\"" + PORTAAL.URL_AANNEMER + "\">" + PORTAAL.URL_AANNEMER + "</a> met je e-mailadres en wachtwoord.<br><span style=\"color:#767D78;font-size:13px\">De knop hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".</span></p>"
      + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p></div>";
    portaalMail(email, "Je commissie bij BROS — toegang tot je portaal", tekstC, htmlC);
    return { ok: true, bestaand: bestaand, user_id: userId };
  }
  if (rol === "aannemer") {
    const tekstA = aanhef + ",\n\nBROS geeft je toegang tot het aannemersportaal. Daar vind je per project de werfpunten die aan jou toegewezen zijn (met foto's en plannen), de werfverslagen, de documenten die we delen en de prijsaanvragen die we je sturen. Werfpunten meld je er als opgelost, met een bewijsfoto.\n\nKies je wachtwoord via deze link:\n" + link + "\n\nDaarna log je altijd in op " + PORTAAL.URL_AANNEMER + " met je e-mailadres en wachtwoord. Op de werf gebruik je dezelfde login in de werfmodus (" + PORTAAL.URL_AANNEMER.replace(/aannemer\/?$/, "werf/") + "), die ook zonder bereik werkt.\nDe link hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".\n\nMet vriendelijke groeten,\n" + wie.name + " — BROS";
    const htmlA = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>" + H(aanhef) + ",</p><p>BROS geeft je toegang tot het <b>aannemersportaal</b>. Daar vind je per project de werfpunten die aan jou toegewezen zijn (met foto's en plannen), de werfverslagen, de documenten die we delen en de prijsaanvragen die we je sturen. Werfpunten meld je er als opgelost, met een bewijsfoto.</p>"
      + "<p style=\"margin:24px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Kies je wachtwoord</a></p>"
      + "<p>Daarna log je altijd in op <a href=\"" + PORTAAL.URL_AANNEMER + "\">" + PORTAAL.URL_AANNEMER + "</a> met je e-mailadres en wachtwoord. Op de werf gebruik je dezelfde login in de <a href=\"" + PORTAAL.URL_AANNEMER.replace(/aannemer\/?$/, "werf/") + "\">werfmodus</a> op je smartphone, die ook zonder bereik werkt.<br><span style=\"color:#767D78;font-size:13px\">De knop hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".</span></p>"
      + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p></div>";
    portaalMail(email, "Toegang tot het BROS-aannemersportaal", tekstA, htmlA);
    return { ok: true, bestaand: bestaand, user_id: userId };
  }
  const tekst = aanhef + ",\n\nWelkom in je persoonlijke BROS-klantenportaal. Daar volg je je project op de voet: de meetstaat, de facturatie, de planning en de documenten die we met je delen.\n\nKies je wachtwoord via deze link:\n" + link + "\n\nDaarna log je altijd in op " + PORTAAL.URL + " met je e-mailadres en wachtwoord.\nDe link hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\" en je krijgt een nieuwe.\n\nTot snel,\n" + wie.name + " — BROS";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>" + H(aanhef) + ",</p><p>Welkom in je persoonlijke <b>BROS-klantenportaal</b>. Daar volg je je project op de voet: de meetstaat, de facturatie, de planning en de documenten die we met je delen.</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Kies je wachtwoord</a></p>"
    + "<p>Daarna log je altijd in op <a href=\"" + PORTAAL.URL + "\">" + PORTAAL.URL + "</a> met je e-mailadres en wachtwoord.<br><span style=\"color:#767D78;font-size:13px\">De knop hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\" en je krijgt een nieuwe link.</span></p>"
    + "<p>Tot snel,<br>" + H(wie.name) + " — BROS</p></div>";
  portaalMail(email, PORTAAL.ONDERWERP, tekst, html);
  return { ok: true, bestaand: bestaand, user_id: userId || null };
}
/** "Wachtwoord vergeten" op het portaal: herstellink per Gmail, enkel voor klantlogins; geeft nooit prijs of een adres bestaat. */
function portaalReset(body) {
  const t0 = Date.now();
  try { return portaalResetIntern(body); }
  finally { const rest = 3500 - (Date.now() - t0); if (rest > 0) Utilities.sleep(rest); }   // altijd even lang: verraadt niet of er een account bestaat
}
function portaalResetIntern(body) {
  const email = String(body.email || "").trim().toLowerCase();
  if (email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true };
  if (!eenmalig("reset:" + email, 600)) return { ok: true };          // max. één mail per 10 minuten per adres
  if (!quotum("reset-dag:" + email, 4, 86400) || !mailRuimte(1)) return { ok: true };   // 1.48: max. 4 per dag per adres, en nooit het laatste dagquotum (reserve voor codes en uitnodigingen)
  if (!quotum("reset-alle", 30, 3600)) return { ok: true };           // en hoogstens 30 per uur in totaal
  try {
    const prof = pbAdmin("/rest/v1/profiles?email=eq." + encodeURIComponent(email) + "&role=in.(klant,aannemer,arbeider)&active=eq.true&select=id,name,role", "get");
    if (!prof || !prof.length) return { ok: true };
    const url = prof[0].role === "aannemer" ? PORTAAL.URL_AANNEMER : prof[0].role === "arbeider" ? urlArbeider() : PORTAAL.URL;
    const j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "recovery", email: email, redirect_to: url });
    const link = j.action_link || (j.properties && j.properties.action_link); if (!link) return { ok: true };
    const naam = prof[0].name || "";
    const pnaam = prof[0].role === "aannemer" ? "BROS-aannemersportaal" : prof[0].role === "arbeider" ? "BROS-werkportaal" : "BROS-klantenportaal";
    portaalMail(email, "Nieuw wachtwoord voor je " + pnaam, "Beste " + naam + ",\n\nVia deze link kies je een nieuw wachtwoord voor het " + pnaam + ":\n" + link + "\n\nVroeg je dit niet aan, dan mag je deze mail negeren.\n\nBROS",
      "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>Beste " + H(naam) + ",</p><p>Via de knop hieronder kies je een nieuw wachtwoord voor het " + pnaam + ".</p><p style=\"margin:24px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Nieuw wachtwoord kiezen</a></p><p style=\"color:#767D78;font-size:13px\">Vroeg je dit niet aan, dan mag je deze mail negeren.</p><p>BROS</p></div>");
  } catch (e) { Logger.log("reset: " + e); }
  return { ok: true };
}
/** Wie roept aan (team of klant)? Geeft {id, name, role}; gooit als het token niet klopt. */
function callerAny(token) {
  if (!token) throw new Error("Geen login meegestuurd.");
  const u = pbReq("/auth/v1/user", "get", null, token);
  const prof = pbReq("/rest/v1/profiles?id=eq." + u.id + "&select=role,name,email,active", "get", null, token);
  if (!prof || !prof[0] || prof[0].active === false) throw new Error("Geen actieve login.");
  return { id: u.id, name: prof[0].name, role: prof[0].role, email: prof[0].email || u.email };
}
/** Klantenportaal (script 035): melding aan BROS als de klant een keuze maakt, meerwerk aanvraagt of een werfpunt meldt.
 *  Enkel een actieve klant, enkel records die hij via zijn eigen views ziet; max. 30 per uur per login. */
function klantMelding(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "klant") return { ok: false, error: "Geen toegang." };
  if (!quotum("klantmelding:" + wie.id, 30, 3600)) return { ok: false, error: "Te veel meldingen in korte tijd." };
  const id = uuid(body.id); const soort = String(body.soort || "");
  const view = { keuze: "klant_keuzes", meerwerk: "klant_meerwerk_aanvragen", werfpunt: "klant_vaststellingen", ontwerp: "klant_ontwerp_rondes", ontwerp_bevestigd: "klant_ontwerp_rondes" }[soort];
  if (!view) return { ok: false, error: "Onbekende melding." };
  const rij = (pbReq("/rest/v1/" + view + "?id=eq." + id + "&select=*", "get", null, body.token) || [])[0];
  if (!rij) return { ok: false, error: "Niet gevonden." };
  if ((soort === "keuze" && rij.status !== "gekozen") || (soort === "meerwerk" && rij.status !== "ingediend") || (soort === "werfpunt" && !rij.te_beoordelen) || (soort === "ontwerp_bevestigd" && !rij.bevestigd_op)) return { ok: true, overgeslagen: true };
  // 1.63: feedback op een ontwerpronde — wat deze klant de laatste 15 minuten verstuurde (één mail per verzending)
  const fb = soort === "ontwerp" ? (pbReq("/rest/v1/klant_ontwerp_feedback?ronde_id=eq." + id + "&eigen=is.true&verstuurd_op=gte." + encodeURIComponent(new Date(Date.now() - 900000).toISOString()) + "&select=tekst,vraag_id,document_id,pagina,verstuurd_op&order=created_at", "get", null, body.token) || []) : [];
  if (soort === "ontwerp" && !fb.length) return { ok: true, overgeslagen: true };
  if (!eenmalig("klantmelding:" + soort + ":" + id + (soort === "ontwerp" ? ":" + fb.map(x => x.verstuurd_op).sort().pop() : ""), 21600)) return { ok: true, al: true };   // één mail per record (per verzending)
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + rij.project_id + "&select=id,nummer,klant,naam,lead", "get") || [])[0] || {};
  const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null;
  const naar = (lead && lead.email) || YUKI.REPORT_TO; const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  let onderwerp, lijnen = [];
  if (soort === "keuze") {
    const o = rij.gekozen_optie ? (pbReq("/rest/v1/klant_keuze_opties?id=eq." + rij.gekozen_optie + "&select=naam,meerprijs", "get", null, body.token) || [])[0] : null;
    onderwerp = "Keuze gemaakt: " + rij.onderwerp;
    lijnen = [(rij.ruimte ? rij.ruimte + " · " : "") + rij.onderwerp, "Gekozen: " + (o ? o.naam + (Number(o.meerprijs) ? " (" + (Number(o.meerprijs) > 0 ? "+" : "−") + " € " + Math.abs(Number(o.meerprijs)).toFixed(2).replace(".", ",") + " excl. btw — staat als meer-/minwerk in de meetstaat)" : " (inbegrepen)") : "?"), "Door: " + (rij.gekozen_naam || wie.name)].concat(rij.gekozen_opmerking ? ["Opmerking: " + rij.gekozen_opmerking] : []);
  } else if (soort === "ontwerp") {
    onderwerp = "Feedback op ontwerp V" + rij.nummer + (rij.titel ? " — " + rij.titel : "");
    const vr = {}; (rij.vragen || []).forEach(q => vr[q.id] = q.tekst);
    lijnen = fb.slice(0, 40).map(x => (x.vraag_id && vr[x.vraag_id] ? "Vraag \"" + vr[x.vraag_id] + "\": " : x.document_id ? "Op het ontwerp" + (x.pagina > 1 ? " (p." + x.pagina + ")" : "") + ": " : "") + x.tekst)
      .concat([fb.length + " punt" + (fb.length === 1 ? "" : "en") + " — antwoorden en budgetimpact in het Planbord › Ontwerp (er staat een to-do voor de projectlead)."]);
  } else if (soort === "ontwerp_bevestigd") {
    onderwerp = "Ontwerp V" + rij.nummer + " bevestigd";
    lijnen = ["Ontwerp V" + rij.nummer + (rij.titel ? " — " + rij.titel : "") + " werd bevestigd door " + (rij.bevestigd_naam || wie.name) + "."];
  } else if (soort === "meerwerk") {
    onderwerp = "Meerwerk aangevraagd: " + rij.titel;
    lijnen = [rij.titel + (rij.ruimte ? " (" + rij.ruimte + ")" : ""), rij.omschrijving || "", (rij.fotos || []).length ? (rij.fotos.length + " foto('s) — zie het Planbord › Meetstaat") : ""].filter(Boolean);
  } else {
    onderwerp = "Werfpunt gemeld: " + rij.titel;
    lijnen = ["V-" + ("00" + rij.nr).slice(-3) + " · " + rij.titel + (rij.ruimte ? " (" + rij.ruimte + ")" : ""), rij.omschrijving || "", "Te beoordelen in het Planbord › Werf: goedkeuren en een verantwoordelijke kiezen."].filter(Boolean);
  }
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p><b>" + H(wie.name || "De klant") + "</b> (" + H(proj) + ") via het klantenportaal:</p><ul>" + lijnen.map(l => "<li style=\"white-space:pre-line\">" + H(l) + "</li>").join("") + "</ul>"
    + ((rij.fotos || []).slice(0, 6).map(f => String(f.url || "").indexOf(YUKI.PLANBORD_URL + "/storage/v1/object/public/werf/") === 0 ? "<a href=\"" + H(f.url) + "\"><img src=\"" + H(f.url) + "\" width=\"120\" style=\"border-radius:6px;margin:2px\"></a>" : "").join("")) + "</div>";
  GmailApp.sendEmail(naar, "Portaal · " + proj + " · " + onderwerp, wie.name + " (" + proj + ") via het klantenportaal:\n\n- " + lijnen.join("\n- "), { htmlBody: html, name: "BROS Planbord" });
  return { ok: true };
}
/** Goedkeuringsmails: "voorgelegd" (team → klant: er wacht een voorstel) en "beslist" (klant → BROS-melding + bevestiging aan de klant). */
function goedkeuringMail(body) {
  const wie = callerAny(body.token); const soort = String(body.soort || "");
  if (soort !== "voorgelegd" && soort !== "beslist" && soort !== "geannuleerd") return { ok: false, error: "Onbekende soort." };
  if (soort === "geannuleerd" && wie.role !== "beheer") return { ok: false, error: "Geen toegang." };   // 1.53: enkel beheer annuleert
  if (soort === "voorgelegd" && wie.role !== "beheer" && wie.role !== "medewerker") return { ok: false, error: "Geen toegang." };
  if (soort === "beslist" && wie.role !== "klant") return { ok: false, error: "Geen toegang." };
  const g = (pbAdmin("/rest/v1/goedkeuringen?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!g) return { ok: false, error: "Voorstel niet gevonden." };
  if (soort === "beslist" && g.beslist_door !== wie.id) return { ok: false, error: "Geen toegang." };
  if (soort === "beslist" && !eenmalig("gk:" + g.id + ":" + g.status + ":" + (g.beslist_op || ""), 21600)) return { ok: true };   // één mail per beslissing
  if (soort === "voorgelegd" && !quotum("gkv:" + g.id, 3, 3600)) return { ok: false, error: "Dit voorstel werd net al gemaild; probeer het later opnieuw." };
  if (soort === "geannuleerd" && g.status !== "geannuleerd") return { ok: false, error: "Dit voorstel is niet geannuleerd." };
  if (soort === "geannuleerd" && !eenmalig("gka:" + g.id, 21600)) return { ok: false, error: "De klant kreeg over deze annulering al een mail." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + g.project_id + "&select=nummer,klant,naam,lead", "get") || [])[0] || {};
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + g.project_id + "&rol=in.(bouwheer,contactpersoon)&select=contact_id", "get") || [];
  const klanten = pcs.length ? (pbAdmin("/rest/v1/contacten?id=in.(" + pcs.map(x => x.contact_id).join(",") + ")&user_id=not.is.null&select=naam,email", "get") || []).filter(c => c.email) : [];
  const eur = (n) => "€ " + Number(n || 0).toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nl = (n) => Number(n || 0).toLocaleString("nl-BE", { maximumFractionDigits: 2 });
  const rows = (g.posten || []).map(x => "<tr><td style=\"padding:4px 8px;color:#767D78;font-family:monospace\">" + H(x.code) + "</td><td style=\"padding:4px 8px\">" + String(x.omschrijving || "").replace(/</g, "&lt;") + (x.locatie ? " <span style=\"color:#767D78\">· " + H(x.locatie) + "</span>" : "") + "</td><td style=\"padding:4px 8px;text-align:right;white-space:nowrap\">" + nl(x.hoeveelheid) + " " + H(x.eenheid) + "</td><td style=\"padding:4px 8px;text-align:right;white-space:nowrap\">" + eur(x.prijs) + "</td><td style=\"padding:4px 8px;text-align:right;white-space:nowrap\">" + eur(x.totaal) + "</td></tr>").join("");
  const tabel = "<table style=\"border-collapse:collapse;width:100%;font-size:13px\"><thead><tr style=\"color:#767D78;font-size:11px;text-transform:uppercase\"><th align=\"left\" style=\"padding:4px 8px\">Nr</th><th align=\"left\" style=\"padding:4px 8px\">Omschrijving</th><th align=\"right\" style=\"padding:4px 8px\">Hoev.</th><th align=\"right\" style=\"padding:4px 8px\">Prijs</th><th align=\"right\" style=\"padding:4px 8px\">Totaal</th></tr></thead><tbody>" + rows
    + "<tr><td colspan=\"4\" style=\"padding:6px 8px;border-top:2px solid #C6C3B9\"><b>Totaal excl. btw</b></td><td style=\"padding:6px 8px;text-align:right;border-top:2px solid #C6C3B9\"><b>" + eur(g.totaal_excl) + "</b></td></tr><tr><td colspan=\"4\" style=\"padding:2px 8px\">Btw</td><td style=\"padding:2px 8px;text-align:right\">" + eur(g.btw) + "</td></tr><tr><td colspan=\"4\" style=\"padding:2px 8px\"><b>Totaal incl. btw</b></td><td style=\"padding:2px 8px;text-align:right\"><b>" + eur(g.totaal_incl) + "</b></td></tr></tbody></table>";
  const kop = (g.soort === "meerwerk" ? "Meerwerkvoorstel" : "Offerte") + " · " + (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\">" + inner + "</div>";
  const naar = [];
  if (soort === "voorgelegd") {
    klanten.forEach(c => {
      const tot = g.geldig_tot ? " Graag je reactie vóór <b>" + g.geldig_tot.split("-").reverse().join("/") + "</b>." : "";
      const html = wrap("<p>Beste " + H(c.naam || "") + ",</p><p>Er staat een voorstel voor je klaar in je BROS-klantenportaal: <b>" + H(g.titel) + "</b>." + tot + (g.toelichting ? "</p><p style=\"white-space:pre-line\">" + H(g.toelichting) : "") + "</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Bekijken en goedkeuren</a></p>" + tabel + "<p style=\"margin-top:20px\">Vragen? Antwoord gerust op deze mail.<br>" + H(wie.name) + " — BROS</p>");
      portaalMail(c.email, "Voorstel ter goedkeuring: " + g.titel, "Beste " + (c.naam || "") + ",\n\nEr staat een voorstel voor je klaar in je BROS-klantenportaal: " + g.titel + " (" + eur(g.totaal_incl) + " incl. btw).\nBekijken en goedkeuren: " + PORTAAL.URL + "\n\n" + wie.name + " — BROS", html); naar.push(c.email);
    });
  } else if (soort === "geannuleerd") {
    const reden = String(g.annuleer_reden || "");
    klanten.forEach(c => {
      const html = wrap("<p>Beste " + H(c.naam || "") + ",</p><p>Het voorstel <b>" + H(g.titel) + "</b> (" + eur(g.totaal_incl) + " incl. btw) dat je eerder goedkeurde, werd door BROS <b>geannuleerd</b>." + (reden ? "</p><p style=\"white-space:pre-line\">" + H(reden) : "") + "</p><p>Je akkoord blijft bewaard als historiek in je klantenportaal; als er een nieuw voorstel komt, krijg je opnieuw een mail.</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je portaal</a></p><p style=\"margin-top:20px\">Vragen? Antwoord gerust op deze mail.<br>" + H(wie.name) + " — BROS</p>");
      portaalMail(c.email, "Voorstel geannuleerd: " + g.titel, "Beste " + (c.naam || "") + ",\n\nHet voorstel " + g.titel + " (" + eur(g.totaal_incl) + " incl. btw) dat je eerder goedkeurde, werd door BROS geannuleerd." + (reden ? "\n\n" + reden : "") + "\n\nJe portaal: " + PORTAAL.URL + "\n\n" + wie.name + " — BROS", html); naar.push(c.email);
    });
  } else {
    const ok = g.status === "akkoord"; const wanneer = g.beslist_op ? new Date(g.beslist_op).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" }) : "";
    const melding = wrap("<p>" + (ok ? "<b>Akkoord</b> van de klant" : "<b>Niet akkoord</b> / vraag van de klant") + " voor <b>" + H(kop) + "</b>.</p><p>Voorstel: <b>" + H(g.titel) + "</b> (" + eur(g.totaal_incl) + " incl. btw)<br>Beslist door: " + H(g.beslist_naam) + " (" + H(g.beslist_email) + ") op " + wanneer + "</p>" + (g.opmerking ? "<p style=\"padding:10px 14px;border-left:3px solid #B93A34;background:#F7DEDC\">“" + H(g.opmerking) + "”</p>" : "") + tabel + "<p style=\"color:#767D78;font-size:13px\">Automatische melding uit het BROS Planbord — de posten staan " + (ok ? "op Akkoord" : "ongewijzigd") + " in de meetstaat van project " + (p.nummer || "") + ".</p>");
    portaalMail(YUKI.REPORT_TO, (ok ? "✔ Akkoord" : "✖ Niet akkoord") + " — " + kop + " — " + g.titel, (ok ? "Akkoord" : "Niet akkoord") + " van " + g.beslist_naam + " voor " + g.titel + " (" + kop + ")" + (g.opmerking ? "\n\nOpmerking: " + g.opmerking : ""), melding); naar.push(YUKI.REPORT_TO);
    if (g.beslist_email) {
      const bevestiging = wrap("<p>Beste " + H(g.beslist_naam) + ",</p>" + (ok ? "<p>Bedankt voor je akkoord op <b>" + H(g.titel) + "</b>. Dit is je bevestiging; hieronder staat wat je hebt goedgekeurd.</p>" : "<p>We hebben je reactie op <b>" + H(g.titel) + "</b> goed ontvangen en nemen contact met je op.</p><p style=\"padding:10px 14px;border-left:3px solid #C6C3B9;background:#ECEAE3\">“" + (g.opmerking || "").replace(/</g, "&lt;") + "”</p>") + tabel + "<p style=\"color:#767D78;font-size:13px\">Vastgelegd op " + wanneer + " door " + H(g.beslist_naam) + " (" + H(g.beslist_email) + ").</p><p>BROS</p>");
      portaalMail(g.beslist_email, (ok ? "Bevestiging van je akkoord: " : "Je reactie op: ") + g.titel, (ok ? "Bedankt voor je akkoord op " : "We ontvingen je reactie op ") + g.titel + " (" + eur(g.totaal_incl) + " incl. btw).\n\nBROS", bevestiging); naar.push(g.beslist_email);
    }
  }
  return { ok: true, naar: naar };
}
/* 1.76 (script 068): de klant keurde meer-/minderwerk goed → het Planbord maakte de bevestiging (pdf, ZONDER prijzen) en vraagt
   hier om ze te mailen, met de pdf in bijlage, naar de gekoppelde aannemer(s) die nog geen mail kregen (gemeld_op leeg). */
function meerwerkMail(body) {
  const wie = caller(body.token);
  const g = (pbAdmin("/rest/v1/goedkeuringen?id=eq." + uuid(body.id) + "&select=id,project_id,soort,status,titel,toelichting,posten,beslist_op,beslist_naam,bevestiging_drive_id,bestand_naam", "get") || [])[0];
  if (!g || (g.soort !== "meerwerk" && g.soort !== "productie")) return { ok: false, error: "Meer-/minderwerk niet gevonden." };
  const pt = g.soort === "productie";   // 1.84: goedgekeurde productietekening
  if (g.status !== "akkoord") return { ok: false, error: pt ? "Deze productietekening is niet (meer) goedgekeurd door de klant." : "Dit meer-/minderwerk is niet (meer) goedgekeurd door de klant." };
  if (!g.bevestiging_drive_id) return { ok: false, error: "De bevestiging (pdf) is nog niet gemaakt." };
  const rijen = pbAdmin("/rest/v1/goedkeuring_aannemers?goedkeuring_id=eq." + g.id + "&gemeld_op=is.null&select=id,contact_id", "get") || [];
  if (!rijen.length) return { ok: true, naar: [], zonder: [] };
  if (!eenmalig("mw:" + g.id + ":" + rijen.map(r => r.id).sort().join(","), 120)) return { ok: false, error: "Deze mail wordt net al verstuurd; probeer het zo dadelijk opnieuw." };
  const contacten = pbIn("/rest/v1/contacten?", "id", rijen.map(r => r.contact_id), "&select=id,naam,contactpersoon,email,user_id");
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + g.project_id + "&select=nummer,klant,naam,adres,gemeente", "get") || [])[0] || {};
  const pdf = DriveApp.getFileById(g.bevestiging_drive_id).getBlob().setContentType("application/pdf");
  const proj = projAan(p);
  const adres = String(p.adres || "").trim() ? (p.gemeente || "") : [p.adres, p.gemeente].filter(Boolean).join(", ");
  const wanneer = g.beslist_op ? new Date(g.beslist_op).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }) : "";
  const nl = (n) => Number(n || 0).toLocaleString("nl-BE", { maximumFractionDigits: 2 });
  const ST = { meerwerk: "Meerwerk", minwerk: "Minwerk" };
  const rows = (g.posten || []).map(x => "<tr><td style=\"padding:4px 8px;color:#767D78;font-family:monospace\">" + H(x.code) + "</td><td style=\"padding:4px 8px\">" + H(x.omschrijving) + (x.locatie ? " <span style=\"color:#767D78\">· " + H(x.locatie) + "</span>" : "") + "</td><td style=\"padding:4px 8px;text-align:right;white-space:nowrap\">" + nl(x.hoeveelheid) + " " + H(x.eenheid) + "</td><td style=\"padding:4px 8px;color:#767D78\">" + H(ST[x.status] || x.status || "") + "</td></tr>").join("");
  const tabel = "<table style=\"border-collapse:collapse;width:100%;font-size:13px\"><thead><tr style=\"color:#767D78;font-size:11px;text-transform:uppercase\"><th align=\"left\" style=\"padding:4px 8px\">Nr</th><th align=\"left\" style=\"padding:4px 8px\">Omschrijving</th><th align=\"right\" style=\"padding:4px 8px\">Hoev.</th><th align=\"left\" style=\"padding:4px 8px\">Soort</th></tr></thead><tbody>" + rows + "</tbody></table>";
  const lijstTxt = (g.posten || []).map(x => "- " + (x.code ? x.code + " " : "") + (x.omschrijving || "") + (x.locatie ? " (" + x.locatie + ")" : "") + ": " + nl(x.hoeveelheid) + " " + (x.eenheid || "") + (ST[x.status] ? " · " + ST[x.status] : "")).join("\n");
  const naar = [], zonder = [];
  for (let i = 0; i < rijen.length; i++) {
    const r = rijen[i]; const c = contacten.find(x => x.id === r.contact_id); const email = c ? String(c.email || "").trim() : "";
    if (!email) { zonder.push(c ? c.naam : "onbekend contact"); continue; }
    if (!mailRuimte(1)) return { ok: false, naar: naar, zonder: zonder, error: "Het dagelijkse mailquotum is bereikt; probeer het morgen opnieuw." };
    const naam = c.contactpersoon || c.naam;
    const portaal = c.user_id ? "<p>Bevestig in het aannemersportaal dat je het ontvangen hebt (knop <b>Ontvangen</b>); de pdf staat daar ook onder Documenten.</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL_AANNEMER + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar het aannemersportaal</a></p>"
      : "<p>Bevestig je graag de ontvangst door op deze mail te antwoorden?</p>";
    if (pt) { const m = productieAannemerMail(g, naam, proj, adres, wanneer, c.user_id, wie); portaalMail(email, m.onderwerp, m.tekst, m.html, [pdf]); pbAdmin("/rest/v1/goedkeuring_aannemers?id=eq." + r.id, "patch", { gemeld_op: new Date().toISOString() }); naar.push(email); continue; }
    const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Beste " + H(naam) + ",</p><p>De klant heeft het volgende <b>meer-/minderwerk goedgekeurd</b> voor <b>" + H(proj) + "</b>" + (adres ? " (" + H(adres) + ")" : "") + ". Jij voert het uit.</p>"
      + "<p><b>" + H(g.titel) + "</b>" + (wanneer ? "<br><span style=\"color:#767D78;font-size:13px\">Goedgekeurd door " + H(g.beslist_naam) + " op " + H(wanneer) + "</span>" : "") + "</p>" + (g.toelichting ? "<p style=\"white-space:pre-line\">" + H(g.toelichting) + "</p>" : "") + tabel
      + "<p style=\"margin-top:18px\">In bijlage vind je de <b>bevestiging in pdf</b> met de volledige goedkeuring door de klant (naam, login, tijdstip en controlecode). Ze vermeldt geen prijzen; de prijsafspraken met BROS blijven zoals overeengekomen.</p>" + portaal
      + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p></div>";
    const tekst = "Beste " + naam + ",\n\nDe klant heeft het volgende meer-/minderwerk goedgekeurd voor " + proj + (adres ? " (" + adres + ")" : "") + ". Jij voert het uit.\n\n" + g.titel + (wanneer ? " — goedgekeurd door " + g.beslist_naam + " op " + wanneer : "") + "\n" + lijstTxt + "\n\nIn bijlage: de bevestiging in pdf (zonder prijzen) met de volledige goedkeuring door de klant."
      + (c.user_id ? "\nBevestig de ontvangst in het aannemersportaal: " + PORTAAL.URL_AANNEMER : "\nBevestig je de ontvangst door op deze mail te antwoorden?") + "\n\n" + wie.name + " — BROS";
    portaalMail(email, "Goedgekeurd meer-/minderwerk · " + proj + " · " + g.titel, tekst, html, [pdf]);
    pbAdmin("/rest/v1/goedkeuring_aannemers?id=eq." + r.id, "patch", { gemeld_op: new Date().toISOString() });
    naar.push(email);
  }
  return { ok: true, naar: naar, zonder: zonder };
}
/* =====================================================================
   1.84 (script 073) — productietekeningen ter goedkeuring aan de klant
   - productieMail "voorgelegd" (team): één mail per klant met de tekeningen die op zijn akkoord wachten.
   - productieMail "beslist" (klant, na "Akkoord voor productie"): melding aan de projectleider (anders het algemene adres)
     en een bevestiging aan de klant. Per goedkeuring hoogstens één keer.
   - productieMail "geannuleerd" (beheer): de klant en de aannemers die de tekening al kregen, horen dat ze niet meer geldt.
   - De goedgekeurde tekening zelf (pdf + akkoordpagina) gaat naar de aannemer via meerwerkMail (actie mwmail).
   ===================================================================== */
function productieAannemerMail(g, naam, proj, adres, wanneer, metLogin, wie) {
  const tekening = g.bestand_naam || g.titel || "productietekening";
  const portaal = metLogin ? "<p>Bevestig in het aannemersportaal dat je ze ontvangen hebt (knop <b>Ontvangen</b>); de tekening staat daar ook bij Documenten.</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL_AANNEMER + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar het aannemersportaal</a></p>"
    : "<p>Bevestig je graag de ontvangst door op deze mail te antwoorden?</p>";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Beste " + H(naam) + ",</p><p>De klant heeft de <b>productietekening goedgekeurd voor productie</b> voor <b>" + H(proj) + "</b>" + (adres ? " (" + H(adres) + ")" : "") + ".</p>"
    + "<p><b>" + H(g.titel || tekening) + "</b><br><span style=\"color:#767D78;font-size:13px\">" + H(tekening) + (wanneer ? " · goedgekeurd door " + H(g.beslist_naam) + " op " + H(wanneer) : "") + "</span></p>" + (g.toelichting ? "<p style=\"white-space:pre-line\">" + H(g.toelichting) + "</p>" : "")
    + "<p>In bijlage vind je de <b>goedgekeurde tekening</b> met op de laatste pagina de goedkeuring door de klant (naam, login, tijdstip en controlecode). Produceer volgens precies deze versie.</p>" + portaal
    + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p></div>";
  const tekst = "Beste " + naam + ",\n\nDe klant heeft de productietekening goedgekeurd voor productie voor " + proj + (adres ? " (" + adres + ")" : "") + ".\n\n" + (g.titel || tekening) + " (" + tekening + ")" + (wanneer ? " — goedgekeurd door " + g.beslist_naam + " op " + wanneer : "")
    + "\n\nIn bijlage: de goedgekeurde tekening met de goedkeuring door de klant op de laatste pagina. Produceer volgens precies deze versie."
    + (metLogin ? "\nBevestig de ontvangst in het aannemersportaal: " + PORTAAL.URL_AANNEMER : "\nBevestig je de ontvangst door op deze mail te antwoorden?") + "\n\n" + wie.name + " — BROS";
  return { onderwerp: "Goedgekeurde productietekening · " + proj + " · " + (g.titel || tekening), tekst: tekst, html: html };
}
function productieMail(body) {
  const wie = callerAny(body.token); const soort = String(body.soort || "");
  if (["voorgelegd", "beslist", "geannuleerd"].indexOf(soort) < 0) return { ok: false, error: "Onbekende soort." };
  if (soort === "voorgelegd" && wie.role !== "beheer" && wie.role !== "medewerker") return { ok: false, error: "Geen toegang." };
  if (soort === "geannuleerd" && wie.role !== "beheer") return { ok: false, error: "Geen toegang." };
  if (soort === "beslist" && wie.role !== "klant") return { ok: false, error: "Geen toegang." };
  const ids = [].concat(body.ids || body.id || []).slice(0, 40).map(uuid);
  if (!ids.length) return { ok: false, error: "Geen tekeningen." };
  let gs = pbIn("/rest/v1/goedkeuringen?", "id", ids, "&soort=eq.productie&select=id,project_id,titel,toelichting,status,bestand_naam,bestand_sha256,voorgelegd_op,geldig_tot,beslist_op,beslist_door,beslist_naam,beslist_email,beslist_ip,annuleer_reden");
  if (!gs.length) return { ok: false, error: "Productietekening niet gevonden." };
  const pid = gs[0].project_id; if (gs.some(g => g.project_id !== pid)) return { ok: false, error: "Tekeningen van verschillende projecten." };
  if (soort === "voorgelegd") gs = gs.filter(g => g.status === "open" && quotum("ptv:" + g.id, 3, 3600));
  if (soort === "beslist") gs = gs.filter(g => g.status === "akkoord" && g.beslist_door === wie.id && eenmalig("ptb:" + g.id, 21600));
  if (soort === "geannuleerd") gs = gs.filter(g => g.status === "geannuleerd" && eenmalig("pta:" + g.id, 21600));
  if (!gs.length) return { ok: true, naar: [] };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + pid + "&select=nummer,klant,naam,adres,gemeente,lead", "get") || [])[0] || {};
  const projKlant = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + pid + "&rol=in.(bouwheer,contactpersoon)&select=contact_id", "get") || [];
  const klanten = pcs.length ? pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&user_id=not.is.null&actief=eq.true&select=naam,contactpersoon,email").filter(c => c.email) : [];
  const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null;
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + inner + "</div>";
  const knop = (url, t) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + t + "</a></p>";
  const wanneer = (x) => x ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" }) : "";
  const lijstHtml = "<ul>" + gs.map(g => "<li><b>" + H(g.titel || g.bestand_naam) + "</b>" + (g.bestand_naam && g.bestand_naam !== g.titel ? " <span style=\"color:#767D78\">(" + H(g.bestand_naam) + ")</span>" : "") + "</li>").join("") + "</ul>";
  const lijstTxt = gs.map(g => "- " + (g.titel || g.bestand_naam) + (g.bestand_naam && g.bestand_naam !== g.titel ? " (" + g.bestand_naam + ")" : "")).join("\n");
  const een = gs.length === 1; const naar = [];
  if (soort === "voorgelegd") {
    const tot = gs.map(g => g.geldig_tot).filter(Boolean).sort()[0];
    const toel = [...new Set(gs.map(g => String(g.toelichting || "").trim()).filter(Boolean))].join("\n\n");
    klanten.forEach(c => {
      if (!mailRuimte(1)) return;
      const aanhef = "Beste " + (c.contactpersoon || c.naam || "");
      const html = wrap("<p>" + H(aanhef) + ",</p><p>" + (een ? "Er staat een <b>productietekening</b>" : "Er staan <b>" + gs.length + " productietekeningen</b>") + " voor je klaar in je BROS-klantenportaal. De schrijnwerker maakt de kasten exact volgens " + (een ? "deze tekening" : "deze tekeningen") + ": kijk de maten, de indeling en de materialen goed na en geef je akkoord voor productie." + (tot ? " Graag vóór <b>" + tot.split("-").reverse().join("/") + "</b>." : "") + "</p>" + lijstHtml
        + (toel ? "<p style=\"white-space:pre-line\">" + H(toel) + "</p>" : "") + knop(PORTAAL.URL, "Tekeningen bekijken en goedkeuren") + "<p>Heb je een vraag of wil je iets aanpassen? Antwoord gerust op deze mail.<br>" + H(wie.name) + " — BROS</p>");
      portaalMail(c.email, (een ? "Productietekening ter goedkeuring: " + (gs[0].titel || gs[0].bestand_naam) : gs.length + " productietekeningen ter goedkeuring"), aanhef + ",\n\n" + (een ? "Er staat een productietekening" : "Er staan " + gs.length + " productietekeningen") + " voor je klaar in je BROS-klantenportaal:\n" + lijstTxt + (tot ? "\n\nGraag je akkoord vóór " + tot.split("-").reverse().join("/") + "." : "") + "\nBekijken en goedkeuren: " + PORTAAL.URL + "\n\n" + wie.name + " — BROS", html);
      naar.push(c.email);
    });
    return { ok: true, naar: naar };
  }
  if (soort === "beslist") {
    const g0 = gs[0]; const bros = (lead && lead.email) || YUKI.REPORT_TO;
    const melding = wrap("<p><b>Akkoord voor productie</b> van de klant voor " + (een ? "een productietekening" : gs.length + " productietekeningen") + " van <b>" + H((p.nummer ? p.nummer + " · " : "") + projKlant) + "</b>.</p>" + lijstHtml
      + "<p>Goedgekeurd door: " + H(g0.beslist_naam) + " (" + H(g0.beslist_email) + ") op " + wanneer(g0.beslist_op) + (g0.beslist_ip ? " · IP " + H(g0.beslist_ip) : "") + "</p>"
      + "<p style=\"color:#767D78;font-size:13px\">Automatische melding uit het BROS Planbord. Zodra het Planbord openstaat, gaat de goedgekeurde tekening naar de gekozen aannemer(s) (Ontwerp › Productie).</p>");
    portaalMail(bros, "✔ Akkoord voor productie — " + (p.nummer ? p.nummer + " · " : "") + projKlant + " — " + (een ? (g0.titel || g0.bestand_naam) : gs.length + " tekeningen"), "Akkoord voor productie van " + g0.beslist_naam + " voor:\n" + lijstTxt, melding); naar.push(bros);
    if (g0.beslist_email && mailRuimte(1)) {
      const bev = wrap("<p>Beste " + H(g0.beslist_naam) + ",</p><p>Bedankt voor je akkoord. Dit is je bevestiging: je gaf je <b>akkoord voor productie</b> van " + (een ? "deze tekening" : "deze tekeningen") + ".</p>" + lijstHtml
        + "<p style=\"color:#767D78;font-size:13px\">Vastgelegd op " + wanneer(g0.beslist_op) + " door " + H(g0.beslist_naam) + " (" + H(g0.beslist_email) + "). Je vindt " + (een ? "de tekening" : "de tekeningen") + " terug in je klantenportaal, tabblad Akkoord.</p><p>BROS</p>");
      portaalMail(g0.beslist_email, "Bevestiging van je akkoord: " + (een ? (g0.titel || g0.bestand_naam) : gs.length + " productietekeningen"), "Bedankt voor je akkoord voor productie van:\n" + lijstTxt + "\n\nBROS", bev); naar.push(g0.beslist_email);
    }
    return { ok: true, naar: naar };
  }
  // geannuleerd: de klant en de aannemers die de tekening al kregen
  gs.forEach(g => {
    const reden = String(g.annuleer_reden || "");
    klanten.forEach(c => {
      if (!mailRuimte(1)) return;
      const aanhef = "Beste " + (c.contactpersoon || c.naam || "");
      portaalMail(c.email, "Productietekening geannuleerd: " + (g.titel || g.bestand_naam), aanhef + ",\n\nDe productietekening " + (g.titel || g.bestand_naam) + " die je goedkeurde, werd door BROS geannuleerd." + (reden ? "\n\n" + reden : "") + "\n\nJe akkoord blijft bewaard als historiek in je portaal. Komt er een nieuwe versie, dan krijg je opnieuw een mail.\n\n" + wie.name + " — BROS",
        wrap("<p>" + H(aanhef) + ",</p><p>De productietekening <b>" + H(g.titel || g.bestand_naam) + "</b> die je goedkeurde, werd door BROS <b>geannuleerd</b>.</p>" + (reden ? "<p style=\"white-space:pre-line\">" + H(reden) + "</p>" : "") + "<p>Je akkoord blijft bewaard als historiek in je portaal. Komt er een nieuwe versie, dan krijg je opnieuw een mail.</p><p>" + H(wie.name) + " — BROS</p>"));
      naar.push(c.email);
    });
    const rijen = pbAdmin("/rest/v1/goedkeuring_aannemers?goedkeuring_id=eq." + g.id + "&gemeld_op=not.is.null&select=contact_id", "get") || [];
    const aan = rijen.length ? pbIn("/rest/v1/contacten?", "id", rijen.map(x => x.contact_id), "&select=naam,contactpersoon,email").filter(c => c.email) : [];
    aan.forEach(c => {
      if (!mailRuimte(1)) return;
      const aanhef = "Beste " + (c.contactpersoon || c.naam || ""); const proj = projAan(p);
      portaalMail(String(c.email).trim(), "GEANNULEERD — productietekening · " + proj + " · " + (g.titel || g.bestand_naam), aanhef + ",\n\nDe goedgekeurde productietekening " + (g.titel || g.bestand_naam) + " voor " + proj + " geldt niet meer: BROS heeft ze geannuleerd. Produceer niet (verder) volgens deze versie." + (reden ? "\n\n" + reden : "") + "\n\nVragen? Antwoord op deze mail.\n\n" + wie.name + " — BROS",
        wrap("<p>" + H(aanhef) + ",</p><p>De goedgekeurde productietekening <b>" + H(g.titel || g.bestand_naam) + "</b> voor <b>" + H(proj) + "</b> <b style=\"color:#B93A34\">geldt niet meer</b>: BROS heeft ze geannuleerd. Produceer niet (verder) volgens deze versie.</p>" + (reden ? "<p style=\"white-space:pre-line\">" + H(reden) + "</p>" : "") + "<p>Vragen? Antwoord op deze mail.<br>" + H(wie.name) + " — BROS</p>"));
      naar.push(String(c.email).trim());
    });
  });
  return { ok: true, naar: naar };
}
/* =====================================================================
   1.85 (script 074) — oplevering: mails
   - soort "document" (team): de pdf van een document van de oplevering (PV, PV van uitstel, aanvulling, bevestiging) gaat in
     bijlage naar de klant (bouwheer en contactpersonen met een e-mailadres), met de controlecode (SHA-256) en de weg naar het
     portaal om de ontvangst te bevestigen. De bijlage is exact het bewaarde bestand: de SHA-256 wordt vóór het versturen
     nagerekend. Wacht het PV op een goedkeuring op afstand, dan vraagt de mail om het in het portaal goed te keuren.
   - soort "punten" (team): elke aannemer met open punten krijgt enkel zijn eigen punten (geen PV, geen bedragen).
   - soort "akkoord" (klant, na zijn goedkeuring op afstand): melding aan de projectleider en een bevestiging aan de klant.
   - opleveringHerinneringen (onderhoud, hoogstens één keer per dag): een document dat 7 dagen na de mail nog niet als
     ontvangen bevestigd is, krijgt één herinnering.
   ===================================================================== */
const OPL_DOC = { pv: "Proces-verbaal van voorlopige oplevering", uitstel: "Proces-verbaal van uitstel van de oplevering", aanvulling: "Aanvulling", bevestiging: "Bevestiging van de afwerking van de opleverpunten" };
function oplDocNaam(d, o) { return (d.soort === "aanvulling" ? "Aanvulling " + d.nr + " bij het proces-verbaal" : OPL_DOC[d.soort] || "Document") + (o ? " O" + o.nr : ""); }
function oplHex(bytes) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(b => ("0" + ((b + 256) % 256).toString(16)).slice(-2)).join(""); }
/** de bewaarde pdf (Drive-kopie, anders de private opslag), enkel als de vingerafdruk klopt */
function oplDocBlob(d, o) {
  let blob = null;
  if (d.drive_id) { try { blob = DriveApp.getFileById(d.drive_id).getBlob(); } catch (e) { blob = null; } }
  if (!blob || oplHex(blob.getBytes()) !== d.sha256) {
    const headers = { apikey: PORTAAL.SERVICE_KEY }; if (PORTAAL.SERVICE_KEY.indexOf("sb_") !== 0) headers.Authorization = "Bearer " + PORTAAL.SERVICE_KEY;
    const r = UrlFetchApp.fetch(YUKI.PLANBORD_URL + "/storage/v1/object/opleveringen/" + String(d.pad).split("/").map(encodeURIComponent).join("/"), { headers: headers, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("De pdf staat niet in de opslag (" + r.getResponseCode() + ").");
    blob = r.getBlob();
  }
  if (oplHex(blob.getBytes()) !== d.sha256) throw new Error("De bewaarde pdf komt niet overeen met zijn vingerafdruk: niet verstuurd.");
  return blob.setContentType("application/pdf").setName(oplDocNaam(d, o).replace(/[\\/:*?"<>|]/g, "-") + ".pdf");
}
function oplKlanten(pid) {
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + pid + "&rol=in.(bouwheer,contactpersoon)&select=contact_id", "get") || [];
  return pcs.length ? pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&actief=eq.true&select=id,naam,contactpersoon,email,user_id").filter(c => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || "").trim())) : [];
}
function opleveringMail(body) {
  const wie = callerAny(body.token); const soort = String(body.soort || ""); const id = uuid(body.id);
  const team = wie.role === "beheer" || wie.role === "medewerker";
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + inner + "</div>";
  const knop = (url, t) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + t + "</a></p>";
  const datum = (x) => x ? String(x).slice(0, 10).split("-").reverse().join("/") : "";
  const wanneer = (x) => x ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" }) : "";
  const projVan = (pid) => (pbAdmin("/rest/v1/projecten?id=eq." + pid + "&select=id,nummer,klant,naam,adres,postcode,gemeente,lead", "get") || [])[0] || {};
  const werf = (p) => [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ") || (p.klant || "");
  if (soort === "document") {
    if (!team) return { ok: false, error: "Geen toegang." };
    const d = (pbAdmin("/rest/v1/oplevering_documenten?id=eq." + id + "&select=*", "get") || [])[0]; if (!d) return { ok: false, error: "Document niet gevonden." };
    const o = (pbAdmin("/rest/v1/opleveringen?id=eq." + d.oplevering_id + "&select=id,nr,datum,besluit,status,omvang,nieuwe_datum,klant_teken", "get") || [])[0] || {};
    if (!quotum("opld:" + id, 3, 3600)) return { ok: false, error: "Dit document werd net al verstuurd. Probeer het later opnieuw." };
    const p = projVan(d.project_id); const klanten = oplKlanten(d.project_id);
    if (!klanten.length) return { ok: true, naar: [], waarschuwing: "geen e-mailadres bij de klant (Dossier › Contacten)" };
    const blob = oplDocBlob(d, o); const naam = oplDocNaam(d, o);
    const terGoedkeuring = o.status === "ter_ondertekening" && (d.soort === "pv" || d.soort === "uitstel");
    const geweigerd = o.klant_teken && o.klant_teken.wijze === "geweigerd";
    const uitleg = terGoedkeuring ? "BROS heeft het proces-verbaal getekend. Lees het na en keur het goed in je klantenportaal (tabblad Oplevering) met je naam. Tot dan is de oplevering niet afgerond."
      : geweigerd && (d.soort === "pv" || d.soort === "uitstel") ? "Je tekende het proces-verbaal niet. Hierbij bezorgen we het je zoals het door BROS opgemaakt en getekend werd."
      : d.soort === "pv" ? (o.besluit === "met" ? "De punten in het proces-verbaal worden hersteld binnen de vermelde termijn. De stand van elk punt volg je in je klantenportaal." : "De werken zijn voorlopig opgeleverd zonder opmerkingen.")
      : d.soort === "uitstel" ? "De oplevering is uitgesteld" + (o.nieuwe_datum ? " tot " + datum(o.nieuwe_datum) : "") + "."
      : d.soort === "aanvulling" ? "Deze aanvulling bevat punten die na de oplevering vastgesteld werden. Ze worden opgevolgd zoals de andere punten; het proces-verbaal zelf blijft ongewijzigd."
      : "Alle punten van de oplevering zijn afgewerkt.";
    const naar = [];
    klanten.forEach(c => {
      if (!mailRuimte(1)) return;
      const aanhef = "Beste " + (c.contactpersoon || c.naam || ""); const login = !!c.user_id;
      const ontv = login ? (terGoedkeuring ? "" : "Wil je in je klantenportaal (tabblad Oplevering) even op <b>Ik heb dit ontvangen</b> klikken? Zo weten we dat het goed toegekomen is.") : "Wil je de ontvangst bevestigen door op deze mail te antwoorden?";
      const html = wrap("<p>" + H(aanhef) + ",</p><p>In bijlage vind je het document <b>" + H(naam) + "</b> van de oplevering op <b>" + H(werf(p)) + "</b>" + (o.datum ? " (rondgang van " + datum(o.datum) + ")" : "") + ".</p><p>" + H(uitleg) + "</p>"
        + (ontv ? "<p>" + ontv + "</p>" : "") + (login ? knop(PORTAAL.URL, terGoedkeuring ? "Proces-verbaal nalezen en goedkeuren" : "Naar je klantenportaal") : "")
        + "<p style=\"color:#767D78;font-size:12px\">Controlecode van de pdf (SHA-256): " + H(d.sha256) + "<br>Dezelfde pdf staat in je klantenportaal; de controlecode bewijst dat het om exact hetzelfde document gaat.</p><p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p>");
      const tekst = aanhef + ",\n\nIn bijlage: " + naam + " van de oplevering op " + werf(p) + (o.datum ? " (rondgang van " + datum(o.datum) + ")" : "") + ".\n\n" + uitleg
        + (login ? (terGoedkeuring ? "\nGoedkeuren in je klantenportaal: " + PORTAAL.URL : "\nBevestig de ontvangst in je klantenportaal (tabblad Oplevering): " + PORTAAL.URL) : "\nBevestig je de ontvangst door op deze mail te antwoorden?")
        + "\n\nControlecode van de pdf (SHA-256): " + d.sha256 + "\n\n" + wie.name + " — BROS";
      portaalMail(String(c.email).trim(), (terGoedkeuring ? "Ter goedkeuring: " : "") + naam + " · " + werf(p), tekst, html, [blob]);
      naar.push(String(c.email).trim());
    });
    if (naar.length) pbAdmin("/rest/v1/oplevering_documenten?id=eq." + id, "patch", { gemaild_op: new Date().toISOString(), gemaild_naar: naar });
    return { ok: true, naar: naar };
  }
  if (soort === "punten") {
    if (!team) return { ok: false, error: "Geen toegang." };
    const o = (pbAdmin("/rest/v1/opleveringen?id=eq." + id + "&select=id,nr,datum,status,project_id", "get") || [])[0]; if (!o || o.status === "concept") return { ok: false, error: "Oplevering niet gevonden of nog niet ondertekend." };
    const aanv = (pbAdmin("/rest/v1/oplevering_documenten?oplevering_id=eq." + id + "&soort=eq.aanvulling&select=nr", "get") || []).map(x => x.nr);
    const ps = (pbAdmin("/rest/v1/vaststellingen?oplevering_id=eq." + id + "&status=eq.open&contact_id=not.is.null&select=id,nr,opl_nr,aanvulling,titel,omschrijving,ruimte,deadline,contact_id,teruggezet&order=aanvulling,opl_nr", "get") || [])
      .filter(v => !v.aanvulling || aanv.indexOf(v.aanvulling) >= 0);
    if (!ps.length) return { ok: true, naar: [] };
    const p = projVan(o.project_id); const proj = projAan(p);
    let vo = null; try { vo = (pbAdmin("/rest/v1/projecten?id=eq." + o.project_id + "&select=voorlopig_opgeleverd_op,oplevering_termijn_maanden", "get") || [])[0]; } catch (e) { }   // 1.87
    const voTxt = vo && vo.voorlopig_opgeleverd_op ? "Het project is op " + datum(vo.voorlopig_opgeleverd_op) + " voorlopig opgeleverd; de waarborgtermijn loopt tot " + datum(nsPlusMaanden(String(vo.voorlopig_opgeleverd_op), vo.oplevering_termijn_maanden || 12)) + "." : "";
    const cs = pbIn("/rest/v1/contacten?", "id", ps.map(v => v.contact_id), "&select=id,naam,contactpersoon,email,user_id");
    const naar = [];
    cs.forEach(c => {
      const email = String(c.email || "").trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !mailRuimte(1) || !quotum("oplp:" + id + ":" + c.id, 2, 3600)) return;
      const mijn = ps.filter(v => v.contact_id === c.id); if (!mijn.length) return;
      const aanhef = "Beste " + (c.contactpersoon || c.naam || "");
      const rij = (v) => "<li style=\"margin-bottom:8px\"><b>#" + (v.aanvulling ? "A" + v.aanvulling + "." : "") + v.opl_nr + " " + H(v.titel || "") + "</b>" + (v.ruimte ? " <span style=\"color:#767D78\">· " + H(v.ruimte) + "</span>" : "") + (v.omschrijving && v.omschrijving !== v.titel ? "<br>" + H(v.omschrijving) : "") + (v.deadline ? "<br><span style=\"color:#B93A34\">Tegen " + datum(v.deadline) + "</span>" : "") + (v.teruggezet ? "<br><b>Teruggezet door BROS — zie de opmerking in het portaal.</b>" : "") + "</li>";
      const html = wrap("<p>" + H(aanhef) + ",</p><p>Bij de oplevering van <b>" + H(proj) + "</b>" + (o.datum ? " op " + datum(o.datum) : "") + " werden " + (mijn.length === 1 ? "dit punt" : "deze " + mijn.length + " punten") + " aan jou toegewezen:</p><ul>" + mijn.map(rij).join("") + "</ul>" + (voTxt ? "<p>" + H(voTxt) + "</p>" : "")
        + "<p>Werk ze af tegen de vermelde datum en meld elk punt klaar <b>met een foto</b> in het aannemersportaal of de werfmodus. BROS controleert en sluit het punt af.</p>" + (c.user_id ? knop(PORTAAL.URL_AANNEMER, "Naar het aannemersportaal") : "<p>Antwoord op deze mail met een foto zodra een punt klaar is.</p>") + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p>");
      const tekst = aanhef + ",\n\nBij de oplevering van " + proj + (o.datum ? " op " + datum(o.datum) : "") + " werden deze punten aan jou toegewezen:\n" + mijn.map(v => "- #" + (v.aanvulling ? "A" + v.aanvulling + "." : "") + v.opl_nr + " " + (v.titel || "") + (v.ruimte ? " (" + v.ruimte + ")" : "") + (v.deadline ? " — tegen " + datum(v.deadline) : "")).join("\n") + (voTxt ? "\n\n" + voTxt : "")
        + "\n\nMeld elk punt klaar met een foto" + (c.user_id ? " in het aannemersportaal: " + PORTAAL.URL_AANNEMER : " door op deze mail te antwoorden.") + "\n\n" + wie.name + " — BROS";
      portaalMail(email, "Opleverpunten · " + proj, tekst, html); naar.push(email);
    });
    return { ok: true, naar: naar };
  }
  if (soort === "akkoord") {
    if (wie.role !== "klant") return { ok: false, error: "Geen toegang." };
    const o = (pbAdmin("/rest/v1/opleveringen?id=eq." + id + "&select=id,nr,datum,status,project_id,klant_teken", "get") || [])[0];
    const k = (o && o.klant_teken) || {};
    if (!o || o.status !== "getekend" || k.wijze !== "portaal" || k.door !== wie.id) return { ok: true, naar: [] };
    if (!eenmalig("opla:" + id, 86400)) return { ok: true, naar: [] };
    const p = projVan(o.project_id); const naar = [];
    const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null; const bros = (lead && lead.email) || YUKI.REPORT_TO;
    const regel = H(k.naam) + " (" + H(k.hoedanigheid || "") + ", login " + H(k.email || "") + ") op " + wanneer(k.op) + (k.ip ? " · IP " + H(k.ip) : "");
    portaalMail(bros, "✔ PV van de oplevering goedgekeurd — " + (p.nummer ? p.nummer + " · " : "") + (p.klant || "") + " — O" + o.nr, "Het proces-verbaal O" + o.nr + " werd in het portaal goedgekeurd door " + k.naam + " op " + wanneer(k.op) + ".",
      wrap("<p>Het <b>proces-verbaal van de oplevering O" + o.nr + "</b> van <b>" + H((p.nummer ? p.nummer + " · " : "") + (p.klant || "")) + "</b> werd in het klantenportaal goedgekeurd.</p><p>" + regel + "</p><p style=\"color:#767D78;font-size:13px\">SHA-256 van het goedgekeurde document: " + H(k.sha256 || "") + "<br>Automatische melding uit het BROS Planbord.</p>"));
    naar.push(bros);
    if (k.email && mailRuimte(1)) {
      portaalMail(String(k.email).trim(), "Bevestiging: je keurde het proces-verbaal van de oplevering goed", "Beste " + k.naam + ",\n\nJe keurde het proces-verbaal van de oplevering O" + o.nr + " (" + werf(p) + ") goed op " + wanneer(k.op) + ".\nControlecode van het document (SHA-256): " + (k.sha256 || "") + "\n\nBROS",
        wrap("<p>Beste " + H(k.naam) + ",</p><p>Dit is je bevestiging: je keurde het <b>proces-verbaal van de oplevering O" + o.nr + "</b> van <b>" + H(werf(p)) + "</b> goed.</p><p style=\"color:#767D78;font-size:13px\">Vastgelegd op " + wanneer(k.op) + " door " + H(k.naam) + " (" + H(k.hoedanigheid || "") + ", login " + H(k.email || "") + ").<br>Controlecode van het document (SHA-256): " + H(k.sha256 || "") + "<br>Je vindt het document in je klantenportaal, tabblad Oplevering.</p><p>BROS</p>"));
      naar.push(String(k.email).trim());
    }
    return { ok: true, naar: naar };
  }
  return { ok: false, error: "Onbekende soort." };
}
function opleveringHerinneringen() {
  const props = PropertiesService.getScriptProperties(); const nu = Date.now();
  if (nu - Number(props.getProperty("OPL_HERINNERING") || 0) < 20 * 3600000) return;
  props.setProperty("OPL_HERINNERING", String(nu));
  const grens = new Date(nu - 7 * 86400000).toISOString();
  const docs = pbAdmin("/rest/v1/oplevering_documenten?ontvangen_op=is.null&herinnerd_op=is.null&gemaild_op=lt." + encodeURIComponent(grens) + "&select=id,project_id,oplevering_id,soort,nr,sha256&limit=40", "get") || [];
  docs.forEach(d => {
    const o = (pbAdmin("/rest/v1/opleveringen?id=eq." + d.oplevering_id + "&select=nr,status", "get") || [])[0] || {};
    if (o.status === "ter_ondertekening" && (d.soort === "pv" || d.soort === "uitstel")) return;   // daar gaat het om de goedkeuring, niet om de ontvangst
    const p = (pbAdmin("/rest/v1/projecten?id=eq." + d.project_id + "&select=adres,postcode,gemeente,klant", "get") || [])[0] || {};
    const werfTxt = [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ") || p.klant || "";
    const naar = [];
    oplKlanten(d.project_id).filter(c => c.user_id).forEach(c => {
      if (!mailRuimte(1)) return; const naam = oplDocNaam(d, o); const aanhef = "Beste " + (c.contactpersoon || c.naam || "");
      portaalMail(String(c.email).trim(), "Herinnering: bevestig de ontvangst — " + naam, aanhef + ",\n\nVorige week bezorgden we je het document " + naam + " van de oplevering op " + werfTxt + ". Wil je in je klantenportaal (tabblad Oplevering) bevestigen dat je het ontvangen hebt?\n" + PORTAAL.URL + "\n\nBROS",
        "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>" + H(aanhef) + ",</p><p>Vorige week bezorgden we je het document <b>" + H(naam) + "</b> van de oplevering op <b>" + H(werfTxt) + "</b>. Wil je in je klantenportaal (tabblad Oplevering) op <b>Ik heb dit ontvangen</b> klikken?</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je klantenportaal</a></p><p>BROS</p></div>");
      naar.push(c.email);
    });
    pbAdmin("/rest/v1/oplevering_documenten?id=eq." + d.id, "patch", { herinnerd_op: new Date().toISOString() });
  });
}
/* =====================================================================
   1.80 (script 071) — arbeiders: login, kastickets naar Yuki
   - arbeiderLogin (beheer): login voor een arbeider van BROS (werkportaal arbeider/), met een uitnodiging per mail.
   - kasticketsMailen: een goedgekeurd kasticket (foto) gaat naar de Yuki-inbox (scripteigenschap YUKI_INBOX, standaard
     bros@yukiworks.be) met "betaald met de kaart van BROS" of "privé betaald door … — terug te betalen". Meteen na de
     goedkeuring (actie "kasticketmail") en elk uur als vangnet.
   ===================================================================== */
function urlArbeider() { return PORTAAL.URL.replace(/klant\/?$/, "arbeider/"); }
function yukiInbox() { return instelling("YUKI_INBOX", "bros@yukiworks.be"); }
function arbeiderLogin(body) {
  const wie = caller(body.token, true);
  const email = String(body.email || "").trim().toLowerCase(); const naam = String(body.naam || "").trim().slice(0, 80);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Geen geldig e-mailadres: " + email };
  if (naam.length < 2) return { ok: false, error: "Vul de naam van de arbeider in." };
  const url = urlArbeider(); let j, bestaand = false;
  try { j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "invite", email: email, data: { name: naam }, redirect_to: url }); }
  catch (e) {
    if (!/already|exists|registered|duplicate/i.test(String(e))) return { ok: false, error: String(e.message || e) };
    bestaand = true;
    j = pbAdmin("/auth/v1/admin/generate_link", "post", { type: "recovery", email: email, redirect_to: url });
  }
  const link = j.action_link || (j.properties && j.properties.action_link); let userId = j.id || (j.user && j.user.id);
  if (!userId) { const pr = pbAdmin("/rest/v1/profiles?email=eq." + encodeURIComponent(email) + "&select=id", "get") || []; userId = pr[0] && pr[0].id; }
  if (!link || !userId) return { ok: false, error: "Geen uitnodigingslink gekregen van Supabase." };
  const prof = (pbAdmin("/rest/v1/profiles?id=eq." + userId + "&select=role,active", "get") || [])[0];
  // een bestaande login van iemand anders (team, klant, aannemer) nooit omzetten; een nieuwe (inactieve) registratie wel
  if (bestaand && prof && prof.role !== "arbeider" && !(prof.role === "medewerker" && !prof.active))
    return { ok: false, error: "Dit e-mailadres hoort al bij een " + (prof.role === "beheer" || prof.role === "medewerker" ? "teamlid van het Planbord" : "login als " + prof.role) + "; gebruik een ander adres." };
  if (bestaand && prof && prof.role === "medewerker" && !prof.active && ["uren?user_id", "taken?assignee", "projecten?lead"].some(q => (pbAdmin("/rest/v1/" + q + "=eq." + userId + "&select=id&limit=1", "get") || []).length))
    return { ok: false, error: "Dit e-mailadres hoort bij een oud-teamlid met uren of taken; zet die login om in Supabase of gebruik een ander adres." };
  if (bestaand && prof && prof.role === "arbeider" && prof.active === false)   // 1.80b: een uitgeschakelde arbeider niet stilzwijgend terug actief zetten
    return { ok: false, error: "Deze arbeider staat op inactief. Zet hem eerst weer actief bij Team en stuur dan de login opnieuw." };
  pbAdmin("/rest/v1/profiles?id=eq." + userId, "patch", { role: "arbeider", active: true, name: naam, portaal_zichtbaar: false });
  const tekst = "Beste " + naam + ",\n\nBROS geeft je toegang tot het werkportaal. Daar vind je je taken met de planning, het werfadres en de gegevens van de klant. Je bevestigt er je uren en je laadt er de kastickets op van werfmateriaal dat je aankocht.\n\nKies je wachtwoord via deze link:\n" + link + "\n\nDaarna log je altijd in op " + url + " met je e-mailadres en wachtwoord (zet de pagina gerust op het beginscherm van je gsm).\nDe link hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".\n\n" + wie.name + " — BROS";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>Beste " + H(naam) + ",</p><p>BROS geeft je toegang tot het <b>werkportaal</b>. Daar vind je je taken met de planning, het werfadres en de gegevens van de klant. Je bevestigt er je uren en je laadt er de kastickets op van werfmateriaal dat je aankocht.</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Kies je wachtwoord</a></p>"
    + "<p>Daarna log je altijd in op <a href=\"" + url + "\">" + url + "</a> met je e-mailadres en wachtwoord. Zet de pagina gerust op het beginscherm van je gsm.<br><span style=\"color:#767D78;font-size:13px\">De knop hierboven is beperkt geldig; is hij vervallen, klik dan op het portaal op \"Wachtwoord vergeten\".</span></p><p>" + H(wie.name) + " — BROS</p></div>";
  portaalMail(email, "Toegang tot het BROS-werkportaal", tekst, html);
  return { ok: true, user_id: userId, bestaand: bestaand };
}
/** bestand uit een privé opslag (service key) */
function pbOpslag(bucket, pad) {
  const headers = { apikey: PORTAAL.SERVICE_KEY };
  if (PORTAAL.SERVICE_KEY.indexOf("sb_") !== 0) headers.Authorization = "Bearer " + PORTAAL.SERVICE_KEY;
  const r = UrlFetchApp.fetch(YUKI.PLANBORD_URL + "/storage/v1/object/" + bucket + "/" + String(pad).split("/").map(encodeURIComponent).join("/"), { method: "get", headers: headers, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error("Opslag " + r.getResponseCode() + " voor " + pad);
  return r.getBlob();
}
function kasticketMail(body) {
  caller(body.token, true);
  return kasticketsMailen({ id: uuid(body.id) });
}
function kasticketsMailen(opt) {
  opt = opt || {};
  let ks; try { ks = pbAdmin("/rest/v1/kastickets?status=eq.goedgekeurd&gemaild_op=is.null" + (opt.id ? "&id=eq." + opt.id : "") + "&select=*&order=created_at.asc&limit=20", "get") || []; }
  catch (e) { return { ok: true, naar: [], overgeslagen: "script 071 ontbreekt" }; }
  const profs = pbIn("/rest/v1/profiles?", "id", ks.map(k => k.user_id).concat(ks.map(k => k.beoordeeld_door)), "&select=id,name");
  const projs = pbIn("/rest/v1/projecten?", "id", ks.map(k => k.project_id), "&select=id,nummer,klant,naam");
  // 1.95 (script 083): naar de Yuki-inbox van de vennootschap van de arbeider (BROS: YUKI_INBOX; BIGr: in te vullen in het Planbord)
  let vns = []; if (ks.length) { try { vns = pbAdmin("/rest/v1/vennootschappen?select=code,naam,yuki_inbox", "get") || []; } catch (e) { vns = []; } }
  const vnVan = (code) => { const c = code || "bros"; return vns.find(v => v.code === c) || { code: c, naam: c === "bros" ? "BROS" : String(c).toUpperCase(), yuki_inbox: "" }; };
  const gemaild = [], naarLijst = [], wacht = [];
  const eur = (n) => "€ " + Number(n || 0).toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ks.forEach(k => { try {
    const v = vnVan(k.vennootschap); const naar = String(v.yuki_inbox || "").trim() || (v.code === "bros" ? yukiInbox() : "");
    if (!naar) { if (wacht.indexOf(v.naam) < 0) wacht.push(v.naam); return; }   // inbox van deze vennootschap nog niet ingevuld: blijft staan tot ze er is
    if (!eenmalig("kt:" + k.id, 600) || !mailRuimte(1)) return;
    const wie = (profs.find(x => x.id === k.user_id) || {}).name || "arbeider"; const ok = (profs.find(x => x.id === k.beoordeeld_door) || {}).name || "BROS";
    const p = projs.find(x => x.id === k.project_id); const proj = p ? [p.nummer, p.klant, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ") : "algemeen (geen project)";
    const betaald = k.betaald === "prive" ? "Privé betaald door " + wie + " — terug te betalen aan " + wie : String(KT_BETAALD[k.betaald] || k.betaald).replace("{zaak}", v.naam);
    const blobs = (k.fotos || []).map((f, i) => pbOpslag("kastickets", f.path).setName("kasticket-" + k.datum + (k.fotos.length > 1 ? "-" + (i + 1) : "") + ".jpg"));
    if (!blobs.length) throw new Error("geen foto");
    const tekst = "Kasticket — aankoop werfmateriaal" + (v.code !== "bros" ? " (" + v.naam + ")" : "") + "\n\nDatum: " + nsDatum(k.datum) + "\nWinkel: " + (k.winkel || "—") + "\nBedrag (incl. btw): " + eur(k.bedrag) + "\nProject: " + proj
      + (k.omschrijving ? "\nOmschrijving: " + k.omschrijving : "") + "\n\n" + betaald + "\nIngediend door " + wie + ", goedgekeurd door " + ok + ".\n\nBROS Planbord";
    GmailApp.sendEmail(naar, "Kasticket " + (k.winkel ? k.winkel + " " : "") + nsDatum(k.datum) + " · " + eur(k.bedrag) + (p && p.nummer ? " · project " + p.nummer : "") + " · " + (KT_KORT[k.betaald] || k.betaald) + (v.code !== "bros" ? " · " + v.naam : ""), tekst, { attachments: blobs, name: "BROS Planbord" });
    pbAdmin("/rest/v1/kastickets?id=eq." + k.id, "patch", { gemaild_op: new Date().toISOString(), gemaild_naar: naar });
    gemaild.push(k.id); if (naarLijst.indexOf(naar) < 0) naarLijst.push(naar);
  } catch (e) { Logger.log("Kasticket " + k.id + ": " + e); } });
  if (wacht.length) Logger.log("Kastickets wachten op de Yuki-inbox van: " + wacht.join(", ") + " (Planbord › Meer › Arbeiders › Vennootschappen).");
  return { ok: true, naar: naarLijst, aantal: gemaild.length, wacht: wacht };
}
/* 1.95 (script 083): betaalwijzen — {zaak} = de vennootschap van de arbeider (BROS of BIGr) */
const KT_BETAALD = { op_rekening: "Op rekening bij de leverancier — de factuur volgt nog en wordt apart geboekt (dit ticket is het bewijs van de aankoop)", overschrijving: "Betaald met een overschrijving van {zaak}",
  bankkaart: "Betaald met de bankkaart van {zaak}", kredietkaart: "Betaald met de kredietkaart van {zaak}", tankkaart: "Betaald met de tankkaart van {zaak}", kas: "Contant betaald uit de kas van {zaak}",
  bros_kaart: "Betaald met de kaart van BROS" };
const KT_KORT = { op_rekening: "op rekening", overschrijving: "overschrijving", bankkaart: "bankkaart", kredietkaart: "kredietkaart", tankkaart: "tankkaart", kas: "kas", prive: "privé betaald", bros_kaart: "kaart BROS" };
/* =====================================================================
   1.95 (script 083) — werkdag van de arbeider
   - uitvoeringenAgenda: de taken van de arbeiders staan in de Google-agenda "BROS - uitvoeringen" (eigendom van het
     scriptaccount, brosburo). Een taak met een uur (afspraak) als afspraak met dat uur, anders als dag(en). Elke actieve
     arbeider krijgt leesrecht (agenda_email, anders zijn login). Op werkdagen staat om 17:30 "Uren en uitgaven ingeven".
     Elk uur (onderhoudUur) en meteen na een wijziging aan een taak van een arbeider (actie "uitvoeringsync").
     Wat in de agenda staat zonder merkteken (bv. zelf toegevoegd) blijft ongemoeid.
   - werkdagHerinneringen: op werkdagen vanaf 20 u één mail aan de arbeider die zijn dag nog niet afsloot,
     enkel als hij die dag een taak, uren of uitgaven had (geen mails op een vrije dag).
   ===================================================================== */
const UITV = { NAAM: "BROS - uitvoeringen", HER_VAN: "17:30", HER_TOT: "17:45", MAIL_UUR: 20, VERLEDEN: 14, VOORUIT: 200, MAX: 150,
  KOL: "id,project_id,titel,notitie,start,eind,uren_gepland,status,assignee,afspraak_van,afspraak_tot,afspraak_adres,uitvoering_event_id,uitvoering_hash" };
function uitvVandaag(nu) { return Utilities.formatDate(nu || new Date(), "Europe/Brussels", "yyyy-MM-dd"); }
function uitvPlus(iso, n) { const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n)); return d.toISOString().slice(0, 10); }
function uitvDatum(iso, uur) { return Utilities.parseDate(iso + " " + (uur || "12:00"), "Europe/Brussels", "yyyy-MM-dd HH:mm"); }
function uitvHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16) + "-" + s.length; }
function uitvKalender(maak) {
  const props = PropertiesService.getScriptProperties(); const id = props.getProperty("UITVOERING_AGENDA_ID"); let cal = null;
  try {
    if (id) cal = CalendarApp.getCalendarById(id);
    if (!cal) cal = (CalendarApp.getOwnedCalendarsByName(UITV.NAAM) || [])[0] || null;
    if (!cal && maak) cal = CalendarApp.createCalendar(UITV.NAAM, { timeZone: "Europe/Brussels", summary: "Taken van de arbeiders, automatisch vanuit het BROS Planbord. Wijzigen doe je in het Planbord." });
  } catch (e) { throw agendaFout(e); }
  if (cal && cal.getId() !== id) props.setProperty("UITVOERING_AGENDA_ID", cal.getId());
  return cal;
}
function uitvSpec(t, p, arb, inz) {
  const voornaam = String((arb && arb.name) || "").trim().split(/\s+/)[0] || "Arbeider";
  const adres = p ? [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].map(x => String(x || "").trim()).filter(Boolean).join(", ") : "";
  const eind = t.eind && t.eind >= t.start ? t.eind : t.start; const metUur = !!t.afspraak_van && eind === t.start;
  return { titel: (t.status === "done" ? "✓ " : "") + voornaam + " · " + String(t.titel || "Taak").slice(0, 120) + (p && p.klant ? " — " + p.klant : ""),
    plaats: String(t.afspraak_adres || "").trim() || adres,
    besch: [p ? [p.nummer, p.klant, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ") : "", Number(t.uren_gepland) ? "Gepland: " + String(t.uren_gepland).replace(".", ",") + " u" : "",
      t.notitie ? String(t.notitie).slice(0, 1500) : "", (inz && inz.length ? "Ingepland: " + inz.map(i => ["zo", "ma", "di", "wo", "do", "vr", "za"][new Date(i.datum + "T12:00:00Z").getUTCDay()] + " " + nsDatum(i.datum).slice(0, 5) + " " + String(Number(i.uren)).replace(".", ",") + " u").join(" · ") : ""),   // 1.98 (script 086): inzet per dag
      "Werkportaal: " + urlArbeider(), "(Automatisch vanuit het BROS Planbord — wijzig de taak in het Planbord, niet hier.)"].filter(Boolean).join("\n"),
    start: t.start, eind: eind, van: metUur ? String(t.afspraak_van).slice(0, 5) : "", tot: metUur && t.afspraak_tot ? String(t.afspraak_tot).slice(0, 5) : "" };
}
function uitvZet(cal, ev, s) {
  const opt = { location: s.plaats, description: s.besch };
  if (s.van) {
    const b = uitvDatum(s.start, s.van); let e = s.tot ? uitvDatum(s.start, s.tot) : new Date(b.getTime() + 3600000); if (e <= b) e = new Date(b.getTime() + 3600000);
    if (!ev) return cal.createEvent(s.titel, b, e, opt);
    ev.setTime(b, e);
  } else {
    const b = uitvDatum(s.start), e = uitvDatum(uitvPlus(s.eind, 1));   // hele dag(en): het einde telt niet mee
    if (!ev) return s.eind === s.start ? cal.createAllDayEvent(s.titel, b, opt) : cal.createAllDayEvent(s.titel, b, e, opt);
    ev.setAllDayDates(b, e);
  }
  ev.setTitle(s.titel); ev.setLocation(s.plaats); ev.setDescription(s.besch); return ev;
}
function uitvAcl(cal, wat, email) {
  const base = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(cal.getId()) + "/acl";
  const opt = { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }; let r;
  if (wat === "weg") { opt.method = "delete"; r = UrlFetchApp.fetch(base + "/" + encodeURIComponent("user:" + email), opt); if (r.getResponseCode() === 404 || r.getResponseCode() === 410) return; }
  else { opt.method = "post"; opt.contentType = "application/json"; opt.payload = JSON.stringify({ role: "reader", scope: { type: "user", value: email } }); r = UrlFetchApp.fetch(base + "?sendNotifications=true", opt); }
  if (r.getResponseCode() >= 300) { const t = String(r.getContentText() || ""); throw new Error(/accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED/i.test(t)
    ? "zet in de scripteditor bij Services (+) de Google Calendar API aan" : "Google Agenda (" + r.getResponseCode() + "): " + t.slice(0, 160)); }
}
/** leesrecht voor elke actieve arbeider; wie niet meer actief is (of een ander adres kreeg), verliest het. Enkel wat het script zelf deelde. */
function uitvDelen(cal, actief) {
  const props = PropertiesService.getScriptProperties(); let vorig = {}; try { vorig = JSON.parse(props.getProperty("UITVOERING_GEDEELD") || "{}") || {}; } catch (e) { vorig = {}; }
  const eigen = [String(cal.getId() || "").toLowerCase(), scriptAccount().toLowerCase()]; const nu = {}; const res = { gedeeld: [], ingetrokken: [], fouten: [] };
  actief.forEach(a => { const m = String(a.agenda_email || a.email || "").trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) && eigen.indexOf(m) < 0) nu[a.id] = m; });
  const blijft = Object.keys(nu).map(k => nu[k]);
  Object.keys(vorig).forEach(uid => { const m = vorig[uid]; if (nu[uid] === m || blijft.indexOf(m) >= 0) return;
    try { uitvAcl(cal, "weg", m); res.ingetrokken.push(m); } catch (e) { res.fouten.push(m + ": " + e.message); nu["weg:" + uid] = m; } });   // mislukt: volgende keer opnieuw
  Object.keys(nu).forEach(uid => { if (uid.indexOf("weg:") === 0 || vorig[uid] === nu[uid]) return;
    try { uitvAcl(cal, "deel", nu[uid]); res.gedeeld.push(nu[uid]); } catch (e) { res.fouten.push(nu[uid] + ": " + e.message); delete nu[uid]; } });
  props.setProperty("UITVOERING_GEDEELD", JSON.stringify(nu));
  return res;
}
/** de dagelijkse herinnering (werkdagen 17:30) — één reeks, met merkteken */
function uitvHerinnering(cal) {
  const props = PropertiesService.getScriptProperties(); const id = props.getProperty("UITVOERING_HERINNERING_ID");
  if (id) { try { const s = cal.getEventSeriesById(id); if (s && s.getTag("pbHerinnering")) return "bestaat"; } catch (e) { } }
  const dag = uitvVandaag(); const W = CalendarApp.Weekday;
  const s = cal.createEventSeries("Uren en uitgaven ingeven", uitvDatum(dag, UITV.HER_VAN), uitvDatum(dag, UITV.HER_TOT),
    CalendarApp.newRecurrence().addWeeklyRule().onlyOnWeekdays([W.MONDAY, W.TUESDAY, W.WEDNESDAY, W.THURSDAY, W.FRIDAY]),
    { description: "Open je werkportaal › Mijn dag: geef je uren, rijtijd, kilometers en uitgaven (met foto) in en klik op Dag afsluiten.\n" + urlArbeider() + "#dag" });
  s.setTag("pbHerinnering", "1"); props.setProperty("UITVOERING_HERINNERING_ID", s.getId());
  return "gemaakt";
}
function uitvoeringenAgenda(opt) {
  opt = opt || {}; const res = { ok: true, agenda: "", gezet: 0, gewijzigd: 0, verwijderd: 0 };
  let arbs; try { arbs = pbAdmin("/rest/v1/profiles?role=eq.arbeider&select=id,name,email,agenda_email,active", "get") || []; }
  catch (e) { return { ok: true, overgeslagen: "script 083 ontbreekt" }; }
  const actief = arbs.filter(a => a.active !== false); const vandaag = uitvVandaag(); const vanaf = uitvPlus(vandaag, -UITV.VERLEDEN);
  let taken;
  try {
    taken = opt.id ? (pbAdmin("/rest/v1/taken?id=eq." + opt.id + "&select=" + UITV.KOL, "get") || [])
      : pbIn("/rest/v1/taken?", "assignee", actief.map(a => a.id), "&start=not.is.null&or=(eind.gte." + vanaf + ",and(eind.is.null,start.gte." + vanaf + "))&select=" + UITV.KOL + "&limit=2000");
  } catch (e) { return { ok: true, overgeslagen: "script 083 ontbreekt" }; }
  const wil = (t) => !!t && !!t.start && actief.some(a => a.id === t.assignee) && (t.eind && t.eind >= t.start ? t.eind : t.start) >= vanaf;
  const goed = taken.filter(wil);
  const metEvent = opt.id ? taken.filter(t => t.uitvoering_event_id && !wil(t)) : (pbAdmin("/rest/v1/taken?uitvoering_event_id=not.is.null&select=" + UITV.KOL + "&limit=3000", "get") || []).filter(t => !goed.some(x => x.id === t.id));
  const cal = uitvKalender(goed.length > 0 || (!opt.id && actief.length > 0));
  if (!cal) return res;
  res.agenda = cal.getName();
  const evVan = (eid) => { if (!eid) return null; try { return cal.getEventById(eid); } catch (e) { return null; } };
  // 1.99: item van een ingeplande dag weg — en in die inzet vergeten (als ze nog naar dit item wees), zodat het terugkomt als het weer nodig is
  const dagWeg = (ev) => { const iid = ev.getTag("pbInzet"), eid = ev.getId(); ev.deleteEvent(); res.verwijderd++;
    if (iid) { try { pbAdmin("/rest/v1/inzet?id=eq." + iid + "&agenda_event_id=eq." + encodeURIComponent(eid), "patch", { agenda_event_id: null, agenda_hash: null }, "return=minimal"); } catch (e) { } } };
  // 1. taak verwijderd (actie met het agenda-item van vóór het verwijderen): enkel een item met het merkteken van die taak
  if (opt.id && !taken.length && opt.event) { const ev = evVan(opt.event); if (ev && ev.getTag("pbTaak") === opt.id) { ev.deleteEvent(); res.verwijderd++; }
    try { cal.getEvents(uitvDatum(vanaf, "00:00"), uitvDatum(uitvPlus(vandaag, UITV.VOORUIT), "23:59")).forEach(e2 => { if (e2.getTag("pbDag") === opt.id) dagWeg(e2); }); } catch (e) { }   // 1.99: ook de items per dag
    return res; }
  // 2. niet meer voor een (actieve) arbeider, geen datum meer of lang voorbij: weg uit de agenda
  metEvent.forEach(t => { try { const ev = evVan(t.uitvoering_event_id); if (ev) { ev.deleteEvent(); res.verwijderd++; }
    pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", { uitvoering_event_id: null, uitvoering_hash: null }); } catch (e) { Logger.log("Uitvoering weg " + t.id + ": " + e); } });
  // 3. nieuw of gewijzigd
  const projs = pbIn("/rest/v1/projecten?", "id", goed.map(t => t.project_id), "&select=id,nummer,klant,naam,adres,postcode,gemeente");
  // 1.98 (script 086): inzet per dag · 1.99 (script 087): met agenda_event_id → per ingeplande dag een eigen item
  let inzet = [], perDag = false;
  try { inzet = goed.length ? pbIn("/rest/v1/inzet?", "taak_id", goed.map(t => t.id), "&select=id,taak_id,user_id,datum,uren,agenda_event_id,agenda_hash&order=datum.asc") : []; perDag = true; }
  catch (e) { try { inzet = goed.length ? pbIn("/rest/v1/inzet?", "taak_id", goed.map(t => t.id), "&select=taak_id,user_id,datum,uren&order=datum.asc") : []; } catch (x) { inzet = []; } }
  let n = 0;
  goed.forEach(t => {
    const eigen = inzet.filter(i => i.taak_id === t.id && i.user_id === t.assignee);
    if (perDag && eigen.length) {   // per ingeplande dag een item; het item over de hele periode verdwijnt
      if (t.uitvoering_event_id) { try { const ev = evVan(t.uitvoering_event_id); if (ev) { ev.deleteEvent(); res.verwijderd++; } pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", { uitvoering_event_id: null, uitvoering_hash: null }); } catch (e) { Logger.log("Uitvoering periode weg " + t.id + ": " + e); } }
      const p = projs.find(x => x.id === t.project_id), arb = actief.find(a => a.id === t.assignee);
      eigen.filter(i => i.datum >= vanaf && i.datum <= uitvPlus(vandaag, UITV.VOORUIT)).forEach(i => {
        const sd = uitvSpec(Object.assign({}, t, { start: i.datum, eind: i.datum, afspraak_van: t.start === i.datum ? t.afspraak_van : null, afspraak_tot: t.start === i.datum ? t.afspraak_tot : null }), p, arb, [i]);
        sd.titel += " · " + String(Number(i.uren)).replace(".", ",") + " u"; const hd = uitvHash(JSON.stringify(sd));
        if (i.agenda_event_id && i.agenda_hash === hd) return;
        if (++n > UITV.MAX) return;
        try {
          let ev = evVan(i.agenda_event_id); const nieuw = !ev;
          try { ev = uitvZet(cal, ev, sd); } catch (e) { if (nieuw) throw e; try { ev.deleteEvent(); } catch (x) { } ev = uitvZet(cal, null, sd); }
          ev.setTag("pbInzet", i.id); ev.setTag("pbDag", t.id);
          pbAdmin("/rest/v1/inzet?id=eq." + i.id, "patch", { agenda_event_id: ev.getId(), agenda_hash: hd }, "return=minimal");
          if (nieuw) res.gezet++; else res.gewijzigd++;
        } catch (e) { Logger.log("Uitvoering dag " + i.id + ": " + e); res.fout = String(agendaFout(e).message).slice(0, 300); }
      });
      if (opt.id) {   // meteen na een wijziging: items van dagen die niet meer ingepland zijn, weg
        try { const geldig = {}; eigen.forEach(i => { if (i.agenda_event_id) geldig[i.id] = i.agenda_event_id; });
          (pbAdmin("/rest/v1/inzet?taak_id=eq." + t.id + "&select=id,agenda_event_id", "get") || []).forEach(i => { if (i.agenda_event_id) geldig[i.id] = i.agenda_event_id; });
          cal.getEvents(uitvDatum(vanaf, "00:00"), uitvDatum(uitvPlus(vandaag, UITV.VOORUIT), "23:59")).forEach(ev => {
            if (ev.getTag("pbDag") === t.id && geldig[ev.getTag("pbInzet")] !== ev.getId()) dagWeg(ev); }); } catch (e) { Logger.log("Uitvoering dagen opruimen " + t.id + ": " + e); }
      }
      return;
    }
    const s = uitvSpec(t, projs.find(p => p.id === t.project_id), actief.find(a => a.id === t.assignee), inzet.filter(i => i.taak_id === t.id && i.user_id === t.assignee).sort((a, b) => a.datum.localeCompare(b.datum))); const h = uitvHash(JSON.stringify(s));
    if (t.uitvoering_event_id && t.uitvoering_hash === h) return;
    if (++n > UITV.MAX) return;   // de rest bij de volgende ronde
    try {
      let ev = evVan(t.uitvoering_event_id); const nieuw = !ev;
      try { ev = uitvZet(cal, ev, s); } catch (e) { if (nieuw) throw e; try { ev.deleteEvent(); } catch (x) { } ev = uitvZet(cal, null, s); }   // van een dag naar een uur (of omgekeerd): opnieuw
      ev.setTag("pbTaak", t.id);
      pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", { uitvoering_event_id: ev.getId(), uitvoering_hash: h });
      if (nieuw) res.gezet++; else res.gewijzigd++;
    } catch (e) { Logger.log("Uitvoering " + t.id + ": " + e); res.fout = String(agendaFout(e).message).slice(0, 300); }
  });
  if (opt.id && !goed.length && perDag) {   // 1.99: taak niet (meer) bij een actieve arbeider: ook de items per dag weg
    try { cal.getEvents(uitvDatum(vanaf, "00:00"), uitvDatum(uitvPlus(vandaag, UITV.VOORUIT), "23:59")).forEach(ev => { if (ev.getTag("pbDag") === opt.id) dagWeg(ev); }); } catch (e) { Logger.log("Uitvoering dagen weg " + opt.id + ": " + e); }
  }
  if (opt.id) return res;
  // 4. opruimen: items met het merkteken van een taak die er niet (meer) bij hoort — bv. een taak die verwijderd werd
  try {
    const ids = {}; goed.forEach(t => { ids[t.id] = 1; });
    const nu = {}; (pbAdmin("/rest/v1/taken?uitvoering_event_id=not.is.null&select=id,uitvoering_event_id&limit=3000", "get") || []).forEach(t => { nu[t.uitvoering_event_id] = t.id; });
    const dagEv = {}; if (perDag) { try { (pbAdmin("/rest/v1/inzet?agenda_event_id=not.is.null&select=id,taak_id,agenda_event_id&limit=5000", "get") || []).forEach(i => { if (ids[i.taak_id]) dagEv[i.id] = i.agenda_event_id; }); } catch (e) { } }
    cal.getEvents(uitvDatum(vanaf, "00:00"), uitvDatum(uitvPlus(vandaag, UITV.VOORUIT), "23:59")).forEach(ev => {
      const dagTag = ev.getTag("pbInzet");   // 1.99: item van een ingeplande dag — weg als die inzet er niet meer is (of een ander item kreeg)
      if (dagTag) { if (perDag && dagEv[dagTag] !== ev.getId()) dagWeg(ev); return; }
      const tag = ev.getTag("pbTaak"); if (!tag) return;
      if (!ids[tag] || nu[ev.getId()] !== tag) { ev.deleteEvent(); res.verwijderd++; }
    });
  } catch (e) { Logger.log("Uitvoeringen opruimen: " + e); }
  // 5. herinnering 17:30 en leesrecht voor de arbeiders (ook zonder actieve arbeiders: wie niet meer actief is, verliest het leesrecht)
  if (actief.length) { try { res.herinnering = uitvHerinnering(cal); } catch (e) { Logger.log("Herinnering 17:30: " + e); res.fout = String(agendaFout(e).message).slice(0, 300); } }
  try { const d = uitvDelen(cal, actief); res.gedeeld = d.gedeeld; res.ingetrokken = d.ingetrokken; if (d.fouten.length) res.deelfout = d.fouten.join(" · ").slice(0, 400); } catch (e) { res.deelfout = String(e.message || e).slice(0, 300); }
  return res;
}
/** actie "uitvoeringsync" (team): meteen na een wijziging aan een taak van een arbeider, of alles (knop in Meer › Arbeiders) */
function uitvoeringSyncActie(body) {
  caller(body.token, false);
  const id = body.id ? uuid(body.id) : "";
  if (!quotum("uitv:" + (id || "alles"), id ? 40 : 20, 3600)) return { ok: false, error: "De agenda werd het voorbije uur al heel vaak bijgewerkt; het Drive-script doet het straks vanzelf." };
  const lock = LockService.getUserLock(); if (!lock.tryLock(30000)) return { ok: false, error: "Het Drive-script is bezig; probeer het zo opnieuw." };
  try { return uitvoeringenAgenda(id ? { id: id, event: String(body.event || "").slice(0, 300) } : {}); }
  catch (e) { return { ok: false, error: agendaFout(e).message }; }
  finally { lock.releaseLock(); }
}
function uitvoeringenAgendaUur() {   // vanuit onderhoud (elk uur): niet tegelijk met een actie
  const lock = LockService.getUserLock(); if (!lock.tryLock(5000)) return;
  try { const r = uitvoeringenAgenda({}); if (r.fout || r.deelfout) Logger.log("Agenda uitvoeringen: " + (r.fout || "") + " " + (r.deelfout || "")); } finally { lock.releaseLock(); }
  try { planningWijzigingenMelden(); } catch (e) { Logger.log("Planning gewijzigd melden: " + e); }   // 1.98 (script 086)
}
/* 1.98 (script 086): een wijziging aan de planning van vandaag tot overmorgen → één mail aan de arbeider (tussen 7 en 21 u).
   Vergelijkt per arbeider en per dag wat hij doet (inzet, of een taak die die dag loopt) met de vorige ronde (scripteigenschap). */
function planningWijzigingenMelden(nu) {
  nu = nu || new Date(); const tz = "Europe/Brussels"; const uur = Number(Utilities.formatDate(nu, tz, "H")); const vandaag = Utilities.formatDate(nu, tz, "yyyy-MM-dd");
  const dagen = [0, 1, 2].map(i => uitvPlus(vandaag, i));
  let arbs, inzet; try { arbs = pbAdmin("/rest/v1/profiles?role=eq.arbeider&active=eq.true&select=id,name,email", "get") || []; inzet = arbs.length ? pbIn("/rest/v1/inzet?", "user_id", arbs.map(a => a.id), "&datum=gte." + dagen[0] + "&datum=lte." + dagen[2] + "&select=taak_id,user_id,datum,uren") : []; }
  catch (e) { return { ok: true, overgeslagen: "script 086 ontbreekt" }; }
  if (!arbs.length) return { ok: true, gemaild: [] };
  const taken = pbIn("/rest/v1/taken?", "assignee", arbs.map(a => a.id), "&start=lte." + dagen[2] + "&or=(eind.gte." + dagen[0] + ",and(eind.is.null,start.gte." + dagen[0] + "))&status=neq.done&select=id,project_id,titel,start,eind,assignee")
    .concat(inzet.length ? pbIn("/rest/v1/taken?", "id", inzet.map(i => i.taak_id), "&select=id,project_id,titel,start,eind,assignee") : []);
  const projs = pbIn("/rest/v1/projecten?", "id", taken.map(t => t.project_id), "&select=id,klant,adres,gemeente");
  const props = PropertiesService.getScriptProperties(); const gemaild = [];
  arbs.forEach(a => {
    const stand = {};
    dagen.forEach(d => {
      const eigen = inzet.filter(i => i.user_id === a.id && i.datum === d).map(i => { const t = taken.find(x => x.id === i.taak_id) || {}; const p = projs.find(x => x.id === t.project_id) || {};
        return (p.klant || "") + " · " + (t.titel || "") + " · " + String(Number(i.uren)).replace(".", ",") + " u" + (p.adres ? " (" + p.adres + (p.gemeente ? ", " + p.gemeente : "") + ")" : ""); });
      const periode = taken.filter(t => t.assignee === a.id && t.start && t.start <= d && (t.eind || t.start) >= d && !inzet.some(i => i.taak_id === t.id && i.user_id === a.id)).map(t => { const p = projs.find(x => x.id === t.project_id) || {};
        return (p.klant || "") + " · " + (t.titel || "") + (p.adres ? " (" + p.adres + (p.gemeente ? ", " + p.gemeente : "") + ")" : ""); });
      stand[d] = [...new Set(eigen.concat(periode))].sort();
    });
    const sleutel = "PLAN_SNAP_" + a.id; let vorig = null; try { vorig = JSON.parse(props.getProperty(sleutel) || "null"); } catch (e) { vorig = null; }
    const gewijzigd = vorig ? dagen.filter(d => d in vorig && JSON.stringify(vorig[d]) !== JSON.stringify(stand[d])) : [];
    if (gewijzigd.length && (uur < 7 || uur >= 21)) return;   // 's nachts niet mailen: de vergelijking blijft staan tot de ochtend
    if (gewijzigd.length && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a.email || "").trim()) && mailRuimte(1)) {
      const voornaam = String(a.name || "").trim().split(/\s+/)[0] || "";
      const dagTxt = (d) => ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"][new Date(d + "T12:00:00Z").getUTCDay()] + " " + nsDatum(d) + (d === vandaag ? " (vandaag)" : "");
      const blok = dagen.filter(d => gewijzigd.indexOf(d) >= 0).map(d => dagTxt(d) + ":\n" + (stand[d].length ? stand[d].map(x => "  - " + x).join("\n") : "  - niets meer ingepland")).join("\n\n");
      const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Dag " + H(voornaam) + ",</p><p>Je planning is gewijzigd. Zo ziet ze er nu uit:</p>"
        + dagen.filter(d => gewijzigd.indexOf(d) >= 0).map(d => "<p><b>" + H(dagTxt(d)) + "</b><br>" + (stand[d].length ? stand[d].map(x => "• " + H(x)).join("<br>") : "<span style=\"color:#767D78\">niets meer ingepland</span>") + "</p>").join("")
        + "<p style=\"margin:24px 0\"><a href=\"" + urlArbeider() + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je werkportaal</a></p><p>BROS</p></div>";
      try { portaalMail(String(a.email).trim(), "Je planning is gewijzigd: " + dagTxt(gewijzigd[0]), "Dag " + voornaam + ",\n\nJe planning is gewijzigd. Zo ziet ze er nu uit:\n\n" + blok + "\n\n" + urlArbeider() + "\n\nBROS", html); gemaild.push(String(a.email).trim()); }
      catch (e) { Logger.log("Planning gewijzigd " + a.id + ": " + e); return; }   // mislukt: niet bewaren, volgende ronde opnieuw
    }
    props.setProperty(sleutel, JSON.stringify(stand));
  });
  return { ok: true, gemaild: gemaild };
}
/* 1.98 (script 086): taken met een datum voor een aannemer (komende 3 weken) die hij nog niet bevestigde → één gebundelde mail per
   aannemer, één keer per datum (taken.aannemer_gemeld). Hij bevestigt in zijn portaal ("Datum OK" of "Kan niet"). */
function aannemerPlanningMelden(nu) {
  nu = nu || new Date(); const vandaag = Utilities.formatDate(nu, "Europe/Brussels", "yyyy-MM-dd"); const tot = uitvPlus(vandaag, 21);
  let ts; try { ts = pbAdmin("/rest/v1/taken?contact_id=not.is.null&status=neq.done&start=gte." + vandaag + "&start=lte." + tot + "&select=id,project_id,titel,start,eind,contact_id,aannemer_bevestiging,aannemer_bevestigd_start,aannemer_bevestigd_eind,aannemer_gemeld&limit=500", "get") || []; }
  catch (e) { return { ok: true, overgeslagen: "script 086 ontbreekt" }; }
  const sl = (t) => (t.start || "") + "|" + (t.eind || "");
  ts = ts.filter(t => sl(t) !== t.aannemer_gemeld && !(t.aannemer_bevestiging && t.aannemer_bevestigd_start === t.start && t.aannemer_bevestigd_eind === t.eind));
  if (!ts.length) return { ok: true, gemaild: [] };
  const cs = pbIn("/rest/v1/contacten?", "id", ts.map(t => t.contact_id), "&select=id,naam,contactpersoon,email,soort,actief");
  const projs = pbIn("/rest/v1/projecten?", "id", ts.map(t => t.project_id), "&select=id,nummer,klant,naam,adres,postcode,gemeente");
  const gemaild = [];
  cs.filter(c => c.soort !== "klant" && c.actief !== false).forEach(c => {
    const l = ts.filter(t => t.contact_id === c.id).sort((a, b) => a.start.localeCompare(b.start)); if (!l.length) return;
    const email = String(c.email || "").trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !mailRuimte(1)) return;
    const regel = (t) => { const p = projs.find(x => x.id === t.project_id) || {}; return nsDatum(t.start) + (t.eind && t.eind !== t.start ? " – " + nsDatum(t.eind) : "") + " · " + (t.titel || "") + " · " + (p.nummer ? p.nummer + " · " : "") + projAan(p); };
    const naam = c.contactpersoon || c.naam || "";
    const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + H(naam) + ",</p><p>BROS plant je in op deze " + (l.length === 1 ? "datum" : "datums") + ". Bevestig in je portaal of het past (\"Datum OK\"), of laat weten wanneer wel (\"Kan niet\").</p><ul>"
      + l.map(t => "<li>" + H(regel(t)) + "</li>").join("") + "</ul><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL_AANNEMER + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je portaal</a></p><p>BROS</p></div>";
    try { portaalMail(email, "Planning BROS: " + (l.length === 1 ? "bevestig je datum" : "bevestig je " + l.length + " datums"), "Beste " + naam + ",\n\nBROS plant je in op:\n" + l.map(t => "- " + regel(t)).join("\n") + "\n\nBevestig in je portaal of het past, of laat weten wanneer wel:\n" + PORTAAL.URL_AANNEMER + "\n\nBROS", html); }
    catch (e) { Logger.log("Aannemer planning " + c.id + ": " + e); return; }
    l.forEach(t => pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", { aannemer_gemeld: sl(t) }, "return=minimal"));
    gemaild.push(email);
  });
  return { ok: true, gemaild: gemaild };
}
function werkdagHerinneringen(nu) {
  nu = nu || new Date(); const tz = "Europe/Brussels";
  const uur = Number(Utilities.formatDate(nu, tz, "H")), wd = Number(Utilities.formatDate(nu, tz, "u"));   // u: 1 = maandag … 7 = zondag
  if (uur < UITV.MAIL_UUR || uur >= 23 || wd > 5) return { ok: true, gemaild: [] };
  const dag = Utilities.formatDate(nu, tz, "yyyy-MM-dd");
  let arbs, dicht;
  try { arbs = pbAdmin("/rest/v1/profiles?role=eq.arbeider&active=eq.true&select=id,name,email", "get") || [];
    dicht = arbs.length ? (pbAdmin("/rest/v1/werk_dagen?datum=eq." + dag + "&afgesloten_op=not.is.null&select=user_id", "get") || []) : []; }
  catch (e) { return { ok: true, overgeslagen: "script 083 ontbreekt" }; }
  const open = arbs.filter(a => !dicht.some(d => d.user_id === a.id) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a.email || "").trim()));
  if (!open.length) return { ok: true, gemaild: [] };
  const ids = open.map(a => a.id);
  const uren = pbIn("/rest/v1/werk_uren?", "user_id", ids, "&datum=eq." + dag + "&status=neq.teruggestuurd&select=user_id,uren,soort");
  const tickets = pbIn("/rest/v1/kastickets?", "user_id", ids, "&datum=eq." + dag + "&status=neq.afgekeurd&select=user_id,bedrag");
  const taken = pbIn("/rest/v1/taken?", "assignee", ids, "&start=lte." + dag + "&or=(eind.gte." + dag + ",and(eind.is.null,start.eq." + dag + "))&select=assignee,titel");
  const url = urlArbeider() + "#dag"; const gemaild = []; const nl = (x) => String(Math.round(x * 100) / 100).replace(".", ",");
  open.forEach(a => { try {
    const u = uren.filter(x => x.user_id === a.id), k = tickets.filter(x => x.user_id === a.id), t = taken.filter(x => x.assignee === a.id);
    if (!u.length && !k.length && !t.length) return;   // vrije dag: geen mail
    if (!mailRuimte(1) || !eenmalig("werkdag:" + a.id + ":" + dag, 21600)) return;
    const werk = u.filter(x => x.soort !== "rijtijd").reduce((s, x) => s + Number(x.uren), 0), rij = u.filter(x => x.soort === "rijtijd").reduce((s, x) => s + Number(x.uren), 0);
    const voornaam = String(a.name || "").trim().split(/\s+/)[0] || "";
    const stand = (u.length ? nl(werk) + " u werk" + (rij ? " en " + nl(rij) + " u rijtijd" : "") : "nog geen uren") + ", " + (k.length ? k.length + (k.length === 1 ? " uitgave" : " uitgaven") : "geen uitgaven");
    const tekst = "Dag " + voornaam + ",\n\nJe werkdag van vandaag (" + nsDatum(dag) + ") is nog niet afgesloten in het werkportaal.\nIngegeven: " + stand + ".\n\nOpen Mijn dag, vul aan wat ontbreekt (uren, rijtijd, kilometers, uitgaven met foto) en klik op Dag afsluiten:\n" + url + "\n\nBROS";
    const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>Dag " + H(voornaam) + ",</p><p>Je werkdag van vandaag (" + H(nsDatum(dag)) + ") is nog <b>niet afgesloten</b> in het werkportaal.<br>Ingegeven: " + H(stand) + ".</p>"
      + "<p>Vul aan wat ontbreekt (uren, rijtijd, kilometers, uitgaven met foto) en klik op <b>Dag afsluiten</b>.</p><p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Mijn dag openen</a></p><p>BROS</p></div>";
    portaalMail(String(a.email).trim(), "Je werkdag van " + nsDatum(dag) + " is nog niet afgesloten", tekst, html);
    gemaild.push(String(a.email).trim());
  } catch (e) { Logger.log("Werkdag herinnering " + a.id + ": " + e); } });
  return { ok: true, gemaild: gemaild };
}
/* =====================================================================
   Naservice (script 069, v1.77)
   - naserviceMeldingen: mails over naservicepunten (klant, aannemer, BROS) — per punt en per ontvanger gebundeld.
     Elk uur (documentenDigest, tussen 7 en 21 u) en meteen na een melding uit een portaal (actie "naservicemail").
   - naserviceOpleveringen: na de termijn (standaard 12 maanden na de voorlopige oplevering) wordt het project
     definitief opgeleverd, met een proces-verbaal (pdf) in Documenten/Oplevering: open punten staan erin als voorbehoud.
   ===================================================================== */
const NS = { WACHT_MIN: 4, MAX_DAGEN: 7 };
const NS_LABEL = { ontvangen: "Melding ontvangen", aanvaard: "Aanvaard als naservice", geweigerd: "Valt niet onder de naservice", toegewezen: "Vakman ingeschakeld",
  ingepland: "Herstelling ingepland", opgelost: "Gemeld als opgelost", afgesloten: "Afgesloten", heropend: "Heropend", bericht: "Bericht", registratie: "Actie",
  voorlopig: "Voorlopig opgeleverd", definitief: "Definitief opgeleverd", voorbehoud: "Voorbehoud bij de definitieve oplevering", termijn: "Termijn" };
const NS_STATUS = { ontvangen: "Ontvangen — BROS bekijkt het", aanvaard: "Aanvaard", ingepland: "Ingepland", opgelost: "Opgelost — wordt nagekeken", afgesloten: "Afgesloten", geweigerd: "Niet onder naservice" };
function nsDatum(d) { return d ? String(d).slice(0, 10).split("-").reverse().join("/") : ""; }
function nsPlusMaanden(iso, n) {   // zoals Postgres: 31/01 + 1 maand = 28/02 (of 29/02)
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + Number(n), d = Number(iso.slice(8, 10));
  const jy = y + Math.floor(m / 12), jm = ((m % 12) + 12) % 12; const max = new Date(Date.UTC(jy, jm + 1, 0)).getUTCDate();
  return jy + "-" + ("0" + (jm + 1)).slice(-2) + "-" + ("0" + Math.min(d, max)).slice(-2);
}
function nsVandaag() { return Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd"); }
/** actie "naservicemail": meteen mailen wat er voor dit punt klaarstaat (na een melding of reactie in een portaal) */
function naserviceMail(body) {
  const wie = callerAny(body.token);
  if (!quotum("nsmail:" + wie.id, 40, 3600)) return { ok: false, error: "Te veel meldingen in korte tijd." };
  const id = uuid(body.id);
  // enkel een punt dat deze login zelf ziet (klant/aannemer via de eigen views, het team via de tabel)
  const view = wie.role === "klant" ? "klant_naservice_punten" : wie.role === "aannemer" ? "aan_naservice_punten" : wie.role === "arbeider" ? "arb_naservice_punten" : "naservice_punten";
  const rij = (pbReq("/rest/v1/" + view + "?id=eq." + id + "&select=id", "get", null, body.token) || [])[0];
  if (!rij) return { ok: false, error: "Niet gevonden." };
  return naserviceMeldingen({ punt: id, direct: true });
}
function naserviceMeldingen(opt) {
  opt = opt || {};
  const sinds = new Date(Date.now() - NS.MAX_DAGEN * 86400000).toISOString(), tot = new Date(Date.now() - (opt.direct ? 0 : NS.WACHT_MIN * 60000)).toISOString();
  let ev;
  try { ev = pbAdmin("/rest/v1/naservice_gebeurtenissen?melden=is.true&gemeld_op=is.null&created_at=gte." + encodeURIComponent(sinds) + "&created_at=lte." + encodeURIComponent(tot)
    + (opt.punt ? "&punt_id=eq." + opt.punt : "") + "&select=*&order=op.asc&limit=300", "get") || []; }
  catch (e) { return { ok: true, naar: [], overgeslagen: "script 069 ontbreekt" }; }
  if (!ev.length) return { ok: true, naar: [] };
  const puntIds = [...new Set(ev.map(e => e.punt_id).filter(Boolean))], projIds = [...new Set(ev.map(e => e.project_id))];
  const punten = pbIn("/rest/v1/naservice_punten?", "id", puntIds, "&select=*");
  const projecten = pbIn("/rest/v1/projecten?", "id", projIds, "&select=id,nummer,klant,naam,adres,gemeente,lead,voorlopig_opgeleverd_op,oplevering_termijn_maanden");
  const pcs = pbIn("/rest/v1/project_contacten?", "project_id", projIds, "&select=project_id,contact_id,rol");
  const contacten = pbIn("/rest/v1/contacten?", "id", [...new Set(pcs.map(x => x.contact_id).concat(punten.map(n => n.contact_id)).filter(Boolean))], "&select=id,naam,contactpersoon,email,user_id,actief");
  const leads = pbIn("/rest/v1/profiles?", "id", projecten.map(p => p.lead).concat(punten.map(n => n.arbeider_id)), "&select=id,name,email");
  const planbord = PORTAAL.URL.replace(/klant\/?$/, "");
  const naar = [], gemeld = {};   // gebeurtenis-id → [adressen]
  // per project + punt + ontvanger bundelen
  const bundels = {};
  const voeg = (wieSoort, adres, naam, e) => { if (!adres) return; const k = e.project_id + "|" + (e.punt_id || "") + "|" + wieSoort + "|" + adres.toLowerCase(); (bundels[k] = bundels[k] || { wieSoort: wieSoort, adres: adres, naam: naam, project_id: e.project_id, punt_id: e.punt_id, ev: [] }).ev.push(e); };
  ev.forEach(e => {
    const p = projecten.find(x => x.id === e.project_id); if (!p) return; const n = e.punt_id ? punten.find(x => x.id === e.punt_id) : null; if (e.punt_id && !n) return;
    const klanten = pcs.filter(x => x.project_id === p.id && (x.rol === "bouwheer" || x.rol === "contactpersoon")).map(x => contacten.find(c => c.id === x.contact_id)).filter(c => c && c.actief !== false && c.email);
    const arb = n && n.arbeider_id ? leads.find(x => x.id === n.arbeider_id) : null;   // 1.80: of een arbeider van BROS
    const aan = n && n.contact_id ? contacten.find(c => c.id === n.contact_id) : arb ? { naam: arb.name, email: arb.email, arbeider: true } : null;
    const lead = leads.find(x => x.id === p.lead); const bros = (lead && lead.email) || YUKI.REPORT_TO;
    const klantZiet = e.zichtbaar_klant && (!n || n.klant_zichtbaar);
    if (e.door_rol !== "klant" && klantZiet && ["ontvangen", "aanvaard", "geweigerd", "toegewezen", "ingepland", "opgelost", "afgesloten", "heropend", "bericht", "voorlopig"].indexOf(e.soort) >= 0)
      klanten.forEach(c => voeg("klant", String(c.email).trim(), c.contactpersoon || c.naam, e));
    if (e.door_rol === "klant" && e.soort === "ontvangen") klanten.forEach(c => voeg("klant", String(c.email).trim(), c.contactpersoon || c.naam, e));   // ontvangstbevestiging
    if (aan && aan.email && e.zichtbaar_aannemer && e.door_rol !== "aannemer" && e.door_rol !== "arbeider" && ["toegewezen", "heropend", "bericht", "afgesloten"].indexOf(e.soort) >= 0 && (e.soort !== "bericht" || e.door_rol === "bros"))
      voeg(aan.arbeider ? "arbeider" : "aannemer", String(aan.email).trim(), aan.contactpersoon || aan.naam, e);
    if (e.door_rol === "klant" || e.door_rol === "aannemer" || e.door_rol === "arbeider") voeg("bros", bros, lead ? lead.name : "BROS", e);
    gemeld[e.id] = gemeld[e.id] || [];
  });
  const lijn = (e) => {
    const t = e.soort === "ingepland" && e.datum ? "Herstelling ingepland op " + nsDatum(e.datum) : e.soort === "bericht" ? "Bericht van " + (e.door_naam || "BROS") : NS_LABEL[e.soort] || e.soort;
    return { t: t, sub: (e.door_naam && e.soort !== "bericht" ? e.door_naam + " · " : "") + Utilities.formatDate(new Date(e.op), "Europe/Brussels", "dd/MM/yyyy HH:mm"), tekst: e.tekst || "", fotos: e.fotos || [] };
  };
  const foto = (f) => String(f.url || "").indexOf(YUKI.PLANBORD_URL + "/storage/v1/object/public/werf/") === 0 ? "<a href=\"" + H(f.url) + "\"><img src=\"" + H(f.url) + "\" width=\"110\" style=\"border-radius:6px;margin:2px\"></a>" : "";
  Object.keys(bundels).forEach(k => { const b = bundels[k];
    try {
      if (!mailRuimte(1)) { b.ev.forEach(x => delete gemeld[x.id]); return; }   // quotum op: volgende ronde
      const p = projecten.find(x => x.id === b.project_id); const n = b.punt_id ? punten.find(x => x.id === b.punt_id) : null;
      const proj = b.wieSoort === "aannemer" ? projAan(p) : (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
      const code = n ? "NS-" + ("00" + n.nr).slice(-3) : "";
      const url = b.wieSoort === "klant" ? PORTAAL.URL : b.wieSoort === "aannemer" ? PORTAAL.URL_AANNEMER : b.wieSoort === "arbeider" ? urlArbeider() : planbord;
      const knop = b.wieSoort === "klant" ? "Bekijk het in je klantenportaal" : b.wieSoort === "aannemer" ? "Naar het aannemersportaal" : b.wieSoort === "arbeider" ? "Naar het werkportaal" : "Openen in het Planbord";
      const ls = b.ev.map(lijn); let intro;
      if (!n) intro = b.wieSoort === "klant" ? "Je woning is voorlopig opgeleverd. Vanaf nu loopt de naservice: zie je iets dat niet in orde is, meld het dan in je klantenportaal (tabblad Naservice) met een foto. Je volgt er ook elke stap van de opvolging. De definitieve oplevering volgt na " + p.oplevering_termijn_maanden + " maanden (" + nsDatum(nsPlusMaanden(String(p.voorlopig_opgeleverd_op), p.oplevering_termijn_maanden)) + ")." : "Nieuw bij " + proj + ".";
      else if (b.wieSoort === "klant") intro = b.ev.some(e => e.soort === "ontvangen") && b.ev.length === 1 ? "We hebben je melding goed ontvangen. BROS bekijkt ze en houdt je op de hoogte." : "Er is nieuws over je naservicepunt.";
      else if (b.wieSoort === "aannemer" || b.wieSoort === "arbeider") intro = b.ev.some(e => e.soort === "toegewezen") ? "BROS vraagt je dit naservicepunt op te lossen. Plan een datum in het portaal en meld het als opgelost (met een foto) zodra het klaar is." : "Er is nieuws over een naservicepunt dat aan jou is toegewezen.";
      else intro = (b.ev[0].door_rol === "klant" ? "De klant" : b.ev[0].door_rol === "arbeider" ? (b.ev[0].door_naam || "De arbeider") : "De aannemer") + " heeft gereageerd op een naservicepunt.";
      const titel = n ? code + " · " + n.titel : "Naservice";
      const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + H(b.naam || "") + ",</p><p>" + H(intro) + "</p>"
        + (n ? "<div style=\"border:1px solid #E2E0D8;border-radius:10px;padding:12px 16px;margin:16px 0\"><div style=\"font-size:12px;color:#767D78\">" + H(proj) + "</div><div style=\"font-weight:700;font-size:16px\">" + H(titel) + "</div>"
          + (n.ruimte ? "<div style=\"color:#767D78;font-size:13px\">" + H(n.ruimte) + "</div>" : "") + "<div style=\"margin-top:6px;font-size:13px\">Status: <b>" + H(NS_STATUS[n.status] || n.status) + "</b>" + (n.gepland_op && n.status === "ingepland" ? " · " + nsDatum(n.gepland_op) : "") + "</div></div>" : "")
        + ls.map(l => "<div style=\"border-left:3px solid #1B1E1C;padding:2px 0 2px 12px;margin:10px 0\"><div style=\"font-weight:600\">" + H(l.t) + "</div><div style=\"color:#767D78;font-size:12px\">" + H(l.sub) + "</div>" + (l.tekst ? "<div style=\"white-space:pre-line;margin-top:4px\">" + H(l.tekst) + "</div>" : "") + l.fotos.slice(0, 6).map(foto).join("") + "</div>").join("")
        + "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + knop + "</a></p><p>BROS</p></div>";
      const tekst = "Beste " + (b.naam || "") + ",\n\n" + intro + (n ? "\n\n" + proj + " — " + titel + "\nStatus: " + (NS_STATUS[n.status] || n.status) : "") + "\n\n" + ls.map(l => "- " + l.t + " (" + l.sub + ")" + (l.tekst ? ": " + l.tekst : "")).join("\n") + "\n\n" + knop + ": " + url + "\n\nBROS";
      const onderwerp = "Naservice · " + proj + (n ? " · " + titel : "");
      if (b.wieSoort === "bros") GmailApp.sendEmail(b.adres, onderwerp, tekst, { htmlBody: html, name: "BROS Planbord" }); else portaalMail(b.adres, onderwerp, tekst, html);
      naar.push(b.adres); b.ev.forEach(e => gemeld[e.id].push(b.wieSoort + ": " + b.adres));
    } catch (e) { Logger.log("Naservicemail " + k + ": " + e); b.ev.forEach(x => delete gemeld[x.id]); }
  });
  Object.keys(gemeld).forEach(id => { try { pbAdmin("/rest/v1/naservice_gebeurtenissen?id=eq." + id, "patch", { gemeld_op: new Date().toISOString(), gemeld_naar: gemeld[id].join(", ").slice(0, 500) }); } catch (e) { Logger.log("Naservice gemeld " + id + ": " + e); } });
  return { ok: true, naar: [...new Set(naar)] };
}
/** elk uur: projecten waarvan de termijn verstreken is → definitief opgeleverd + proces-verbaal; manueel definitief zonder pv → pv.
 *  1.87 (script 076): staan er dan nog naservicepunten of opleverpunten open, dan niet automatisch — BROS krijgt één melding en beslist. */
function naserviceOpleveringen() {
  let ps; try { ps = pbAdmin("/rest/v1/projecten?voorlopig_opgeleverd_op=not.is.null&definitief_pv_drive_id=is.null&select=id,voorlopig_opgeleverd_op,oplevering_termijn_maanden,definitief_opgeleverd_op&limit=200", "get") || []; }
  catch (e) { return; }   // vóór script 069
  const vandaag = nsVandaag();
  ps.forEach(p => { try {
    const einde = nsPlusMaanden(String(p.voorlopig_opgeleverd_op), p.oplevering_termijn_maanden);
    if (!p.definitief_opgeleverd_op) {
      if (einde > vandaag) return;
      const open = opleveringOpenPunten(p.id);
      if (open) { opleveringWacht(p.id, einde, open); return; }
      pbAdmin("/rest/v1/projecten?id=eq." + p.id + "&definitief_opgeleverd_op=is.null", "patch", { definitief_opgeleverd_op: einde, definitief_automatisch: true });
    }
    opleveringPv(p.id, null);
  } catch (e) { Logger.log("Definitieve oplevering " + p.id + ": " + e); } });
}
/* =====================================================================
   1.87 (script 076) — het traject na de oplevering (elk uur overdag, via documentenDigest):
   - aannemers: melding bij de voorlopige oplevering (wie opleverpunten heeft, kreeg ze al in de puntenmail) en bij de definitieve;
   - opleverpunten bij aannemers: herinnering 3 werkdagen vóór de deadline, op de deadline, daarna wekelijks (max. 3);
     na de 2e herinnering te laat ook een melding aan de projectleider — gebundeld per aannemer per dag, enkel op werkdagen;
   - alle restpunten afgewerkt → financiële afsluiting: per factuur betaald (op tijd of hoeveel dagen te laat), wat nog openstaat,
     wat nog op te maken is en de inhouding; mail aan de projectleider en BROS, en een taak als er iets openstaat;
   - termijn verstreken met open punten → één melding: BROS beslist (naserviceOpleveringen);
   - tevredenheid ingevuld in het klantenportaal → melding aan de projectleider.
   ===================================================================== */
const TRAJECT = { VOOR_WERKDAGEN: 3, NA_DAGEN: 7, NA_MAX: 3, RECENT_DAGEN: 30 };
function trjWerkdagen(van, tot) {   // werkdagen na 'van' tot en met 'tot' (ISO-datums)
  let n = 0; const d = new Date(van + "T12:00:00Z"), e = new Date(tot + "T12:00:00Z");
  while (d < e) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
function trjAannemers(pid) {
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + pid + "&rol=eq.aannemer&select=contact_id", "get") || [];
  return pcs.length ? pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&actief=eq.true&select=id,naam,contactpersoon,email,user_id").filter(c => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || "").trim())) : [];
}
function trjLead(p) { const l = p && p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=id,name,email", "get") || [])[0] : null; return l || null; }
function trjWrap(inner) { return "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + inner + "</div>"; }
function trjKnop(url, t) { return "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + t + "</a></p>"; }
function trjEu(n) { return "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
/** open naservicepunten (zichtbaar voor de klant) en opleverpunten van een project — 0 = niets meer open */
function opleveringOpenPunten(pid) {
  let n = 0;
  try { n += (pbAdmin("/rest/v1/naservice_punten?project_id=eq." + pid + "&klant_zichtbaar=is.true&status=not.in.(afgesloten,geweigerd)&select=id", "get") || []).length; } catch (e) { }
  try {
    const os = (pbAdmin("/rest/v1/opleveringen?project_id=eq." + pid + "&status=in.(getekend,bevestigd)&besluit=eq.met&select=id", "get") || []).map(o => o.id);
    if (os.length) n += pbIn("/rest/v1/vaststellingen?", "oplevering_id", os, "&status=not.in.(gecontroleerd,vervallen)&select=id").length;
  } catch (e) { }
  return n;
}
/** termijn verstreken met open punten: één melding aan BROS (opnieuw als BROS de termijn verlengt en die weer verstrijkt) */
function opleveringWacht(pid, einde, open) {
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + pid + "&select=id,nummer,klant,naam,adres,lead,definitief_wacht_op", "get") || [])[0];
  if (!p || p.definitief_wacht_op) return;
  const lead = trjLead(p); const proj = [p.nummer, p.klant].filter(Boolean).join(" · ");
  const tekst = "De termijn tot de definitieve oplevering van " + proj + " liep af op " + nsDatum(einde) + ", maar er " + (open === 1 ? "staat nog 1 punt" : "staan nog " + open + " punten") + " open (naservice of oplevering). Het Planbord levert daarom niet automatisch definitief op.\n\nBeslis in het Planbord (project › Naservice): definitief opleveren met de open punten als voorbehoud, of de termijn verlengen.";
  try {
    GmailApp.sendEmail((lead && lead.email) || YUKI.REPORT_TO, "Beslissen: definitieve oplevering · " + proj, tekst, { htmlBody: trjWrap("<p>" + H(tekst).replace(/\n/g, "<br>") + "</p>" + trjKnop(PORTAAL.URL.replace(/klant\/?$/, "") + "#naservice", "Openen in het Planbord")), name: "BROS Planbord", cc: lead && lead.email && lead.email !== YUKI.REPORT_TO ? YUKI.REPORT_TO : "" });
    pbAdmin("/rest/v1/projecten?id=eq." + pid, "patch", { definitief_wacht_op: new Date().toISOString() });
  } catch (e) { Logger.log("Melding definitieve oplevering " + pid + ": " + e); }
}
function opleveringTraject() {
  try { pbAdmin("/rest/v1/klant_tevredenheid?select=id&limit=1", "get"); } catch (e) { return; }   // vóór script 076
  const vandaag = nsVandaag(), recent = new Date(new Date(vandaag + "T12:00:00Z").getTime() - TRAJECT.RECENT_DAGEN * 864e5).toISOString().slice(0, 10);
  // 1. aannemers: voorlopig en definitief opgeleverd
  const ps = pbAdmin("/rest/v1/projecten?voorlopig_opgeleverd_op=not.is.null&or=(aannemers_voorlopig_op.is.null,and(definitief_opgeleverd_op.not.is.null,aannemers_definitief_op.is.null))&select=id,nummer,klant,naam,adres,postcode,gemeente,lead,voorlopig_opgeleverd_op,oplevering_termijn_maanden,definitief_opgeleverd_op,aannemers_voorlopig_op,aannemers_definitief_op&limit=50", "get") || [];
  ps.forEach(p => { try { trjAannemersMelden(p, vandaag, recent); } catch (e) { Logger.log("Aannemers melden " + p.id + ": " + e); } });
  // 2. financiële afsluiting
  const af = pbAdmin("/rest/v1/projecten?restpunten_af_op=not.is.null&fin_check_op=is.null&definitief_opgeleverd_op=is.null&select=id,nummer,klant,naam,lead,fase_nr,restpunten_af_op&limit=20", "get") || [];
  af.forEach(p => { try { finAfsluiting(p); } catch (e) { Logger.log("Financiële afsluiting " + p.id + ": " + e); } });
  // 3. herinneringen opleverpunten (één ronde per werkdag)
  try { opleverpuntenHerinneren(vandaag); } catch (e) { Logger.log("Opleverpunten herinneren: " + e); }
  // 4. tevredenheid
  try { tevredenheidMelden(); } catch (e) { Logger.log("Tevredenheid melden: " + e); }
}
function trjAannemersMelden(p, vandaag, recent) {
  const proj = projAan(p); const einde = nsPlusMaanden(String(p.voorlopig_opgeleverd_op), p.oplevering_termijn_maanden || 12);
  const definitief = !!p.definitief_opgeleverd_op;
  const nu = new Date().toISOString(); const markeer = definitief ? { aannemers_definitief_op: nu, aannemers_voorlopig_op: p.aannemers_voorlopig_op || nu } : { aannemers_voorlopig_op: nu };   // definitief: nooit nog een voorlopige melding achteraf
  const datumMoment = definitief ? p.definitief_opgeleverd_op : p.voorlopig_opgeleverd_op;
  if (String(datumMoment) < recent) { pbAdmin("/rest/v1/projecten?id=eq." + p.id, "patch", markeer); return; }   // oude oplevering: niet meer melden
  const cs = trjAannemers(p.id);
  let metPunten = [];
  if (!definitief) { try { metPunten = (pbAdmin("/rest/v1/vaststellingen?project_id=eq." + p.id + "&oplevering_id=not.is.null&contact_id=not.is.null&select=contact_id", "get") || []).map(v => v.contact_id); } catch (e) { } }
  const naar = [];
  cs.filter(c => metPunten.indexOf(c.id) < 0).forEach(c => {
    if (!mailRuimte(1)) return;
    const aanhef = "Beste " + (c.contactpersoon || c.naam || "");
    const zin = definitief
      ? "Het project " + proj + " is op " + nsDatum(p.definitief_opgeleverd_op) + " definitief opgeleverd. De waarborgtermijn is afgelopen; vanaf nu gelden de wettelijke waarborgen (verborgen gebreken en de tienjarige aansprakelijkheid)."
      : "Het project " + proj + " is op " + nsDatum(p.voorlopig_opgeleverd_op) + " voorlopig opgeleverd. De waarborgtermijn loopt tot " + nsDatum(einde) + ": wat de klant in die periode meldt over jouw werk, bezorgen we je via het aannemersportaal.";
    portaalMail(String(c.email).trim(), (definitief ? "Definitief opgeleverd · " : "Voorlopig opgeleverd · ") + proj, aanhef + ",\n\n" + zin + "\n\nBedankt voor de samenwerking.\n\nBROS",
      trjWrap("<p>" + H(aanhef) + ",</p><p>" + H(zin) + "</p>" + (c.user_id ? trjKnop(PORTAAL.URL_AANNEMER, "Naar het aannemersportaal") : "") + "<p>Bedankt voor de samenwerking.<br>BROS</p>"));
    naar.push(String(c.email).trim());
  });
  pbAdmin("/rest/v1/projecten?id=eq." + p.id, "patch", markeer);
  return naar;
}
/** financiële afsluiting van één project (alle restpunten afgewerkt) */
function finAfsluiting(p) {
  if (!eenmalig("fin:" + p.id, 3600)) return null;
  const vandaag = nsVandaag(); const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const vs = pbAdmin("/rest/v1/vorderingen?project_id=eq." + p.id + "&select=id,nr,soort,omschrijving,factuurnummer,status,datum,vervaldag,bedrag_excl,btw_bedrag,open_bedrag,betaald_op&order=nr", "get") || [];
  let bet = []; try { bet = vs.length ? pbIn("/rest/v1/vordering_betalingen?", "vordering_id", vs.map(v => v.id), "&select=vordering_id,datum,bedrag") : []; } catch (e) { bet = []; }
  const facturen = vs.filter(v => v.status !== "opgemaakt" && Number(v.bedrag_excl || 0) > 0).map(v => {
    const incl = r2(Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0)); const bs = bet.filter(b => b.vordering_id === v.id).sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
    const open = v.status === "betaald" ? 0 : v.open_bedrag != null && Number(v.open_bedrag) < incl ? r2(v.open_bedrag) : incl;
    const laatste = v.status === "betaald" ? (bs.length ? bs[bs.length - 1].datum : v.betaald_op) : null;
    const teLaat = v.vervaldag ? (v.status === "betaald" ? (laatste ? Math.max(0, dagenTussen(v.vervaldag, String(laatste).slice(0, 10))) : null) : Math.max(0, dagenTussen(v.vervaldag, vandaag))) : null;
    return { nr: v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr), incl: incl, open: open, status: v.status, vervaldag: v.vervaldag, betaald_op: laatste, te_laat: teLaat, delen: bs.length };
  });
  const opgemaakt = vs.filter(v => v.status === "opgemaakt").length;
  let inhouding = 0; try { (pbAdmin("/rest/v1/opleveringen?project_id=eq." + p.id + "&betaling=not.is.null&select=betaling", "get") || []).forEach(o => { inhouding += Number((o.betaling || {}).inhouding || 0); }); } catch (e) { }
  const open = r2(facturen.reduce((t, f) => t + f.open, 0)), laat = facturen.filter(f => f.te_laat > 0);
  const samen = { op: new Date().toISOString(), facturen: facturen, open: open, te_laat: laat.length, opgemaakt: opgemaakt, inhouding: r2(inhouding) };
  const proj = [p.nummer, p.klant].filter(Boolean).join(" · "); const lead = trjLead(p);
  const regel = (f) => "Factuur " + f.nr + " · " + trjEu(f.incl) + " · " + (f.status === "betaald" ? "betaald" + (f.betaald_op ? " op " + nsDatum(f.betaald_op) : "") + (f.te_laat > 0 ? " — " + f.te_laat + " dagen na de vervaldag" : f.te_laat === 0 ? " — op tijd" : "") : "nog " + trjEu(f.open) + " open" + (f.te_laat > 0 ? " — " + f.te_laat + " dagen over de vervaldag" : f.vervaldag ? " — vervaldag " + nsDatum(f.vervaldag) : "")) + (f.delen > 1 ? " (" + f.delen + " betalingen)" : "");
  const besluit = open > 0.01 ? "Er staat nog " + trjEu(open) + " open." : "Alle facturen zijn betaald.";
  const extra = [opgemaakt ? opgemaakt + " factu" + (opgemaakt === 1 ? "ur staat" : "ren staan") + " nog op 'op te maken'." : "", inhouding > 0.01 ? "Inhouding van de oplevering: " + trjEu(inhouding) + " — vrijgeven en factureren (zie de taak in het project)." : ""].filter(Boolean);
  const tekst = "Alle opleverpunten van " + proj + " zijn afgewerkt (" + nsDatum(p.restpunten_af_op) + "). Het dossier gaat naar de waarborgtermijn.\n\nFinanciële afsluiting: " + besluit + "\n" + (facturen.length ? facturen.map(regel).join("\n") : "Nog geen verzonden facturen.") + (extra.length ? "\n\n" + extra.join("\n") : "") + "\n\nDe volledige stand staat in het Planbord (project › Facturatie).";
  const html = trjWrap("<p>Alle opleverpunten van <b>" + H(proj) + "</b> zijn afgewerkt (" + nsDatum(p.restpunten_af_op) + "). Het dossier gaat naar de <b>waarborgtermijn</b>.</p><h3 style=\"font-size:15px;margin:16px 0 6px\">Financiële afsluiting — " + H(besluit) + "</h3><ul>" + (facturen.length ? facturen.map(f => "<li style=\"margin:3px 0;" + (f.open > 0.01 || f.te_laat > 0 ? "color:#B93A34" : "") + "\">" + H(regel(f)) + "</li>").join("") : "<li>Nog geen verzonden facturen.</li>") + "</ul>" + extra.map(x => "<p>" + H(x) + "</p>").join("") + trjKnop(PORTAAL.URL.replace(/klant\/?$/, ""), "Openen in het Planbord"));
  GmailApp.sendEmail((lead && lead.email) || YUKI.REPORT_TO, (open > 0.01 ? "Financiële afsluiting: nog " + trjEu(open) + " open · " : "Financiële afsluiting in orde · ") + proj, tekst, { htmlBody: html, name: "BROS Planbord", cc: lead && lead.email && lead.email !== YUKI.REPORT_TO ? YUKI.REPORT_TO : "" });
  if (open > 0.01 || opgemaakt) {
    let fase = p.fase_nr; try { const f = (pbAdmin("/rest/v1/fasen?actief=is.true&naam=ilike.oplevering&select=nr", "get") || [])[0]; if (f) fase = f.nr; } catch (e) { }
    const eind = new Date(new Date(vandaag + "T12:00:00Z").getTime() + 3 * 864e5).toISOString().slice(0, 10);
    pbAdmin("/rest/v1/taken", "post", { project_id: p.id, titel: open > 0.01 ? "Saldo opvolgen: nog " + trjEu(open) + " open (financiële afsluiting)" : "Financiële afsluiting: facturen op 'op te maken' versturen", fase_nr: fase, assignee: lead ? lead.id : null, status: "todo", start: eind, eind: eind, uren_gepland: 0, volgorde: 9950, notitie: (besluit + (extra.length ? " " + extra.join(" ") : "")).slice(0, 500) }, "return=minimal");
  }
  pbAdmin("/rest/v1/projecten?id=eq." + p.id, "patch", { fin_check_op: samen.op, fin_check: samen });
  return samen;
}
/** opleverpunten bij aannemers: herinneren rond de deadline (één ronde per werkdag, vanaf 8 uur) */
function opleverpuntenHerinneren(vandaag, forceer) {
  const props = PropertiesService.getScriptProperties();
  const nu = new Date(); const w = new Date(vandaag + "T12:00:00Z").getUTCDay();
  if (!forceer && (w === 0 || w === 6 || Number(Utilities.formatDate(nu, "Europe/Brussels", "H")) < 8 || props.getProperty("OPL_PUNTEN_DAG") === vandaag)) return null;
  props.setProperty("OPL_PUNTEN_DAG", vandaag);
  const os = pbAdmin("/rest/v1/opleveringen?status=in.(getekend,bevestigd)&besluit=eq.met&select=id,nr,project_id&limit=300", "get") || [];
  if (!os.length) return { naar: [] };
  const ps = pbIn("/rest/v1/vaststellingen?", "oplevering_id", os.map(o => o.id), "&status=eq.open&contact_id=not.is.null&deadline=not.is.null&select=id,project_id,oplevering_id,opl_nr,aanvulling,titel,ruimte,deadline,contact_id,opl_herinnerd_op,opl_herinnering,opl_escalatie_op");
  if (!ps.length) return { naar: [] };
  const aanv = pbIn("/rest/v1/oplevering_documenten?", "oplevering_id", [...new Set(ps.filter(v => v.aanvulling).map(v => v.oplevering_id))], "&soort=eq.aanvulling&select=oplevering_id,nr");
  const teDoen = [];
  ps.filter(v => !v.aanvulling || aanv.some(a => a.oplevering_id === v.oplevering_id && a.nr === v.aanvulling)).forEach(v => {
    const d = String(v.deadline).slice(0, 10), h = v.opl_herinnering || ""; let soort = "";
    if (d > vandaag) { if (!h && trjWerkdagen(vandaag, d) <= TRAJECT.VOOR_WERKDAGEN) soort = "voor"; }
    else if (!h || h === "voor") soort = "dag";
    else if (/^(dag|na1|na2)$/.test(h) && v.opl_herinnerd_op && dagenTussen(String(v.opl_herinnerd_op), vandaag) >= TRAJECT.NA_DAGEN) soort = h === "dag" ? "na1" : h === "na1" ? "na2" : "na3";
    if (soort) teDoen.push(Object.assign({}, v, { soort: soort }));
  });
  if (!teDoen.length) return { naar: [] };
  const cs = pbIn("/rest/v1/contacten?", "id", [...new Set(teDoen.map(v => v.contact_id))], "&select=id,naam,contactpersoon,email,user_id");
  const projs = pbIn("/rest/v1/projecten?", "id", [...new Set(teDoen.map(v => v.project_id))], "&select=id,nummer,klant,naam,adres,lead");
  const label = (v) => { const d = String(v.deadline).slice(0, 10); return v.soort === "voor" ? "tegen " + nsDatum(d) : d === vandaag ? "vandaag (" + nsDatum(d) + ")" : dagenTussen(d, vandaag) + " dagen te laat (deadline " + nsDatum(d) + ")"; };
  const naar = [], escal = [];
  cs.forEach(c => {
    const email = String(c.email || "").trim(); const mijn = teDoen.filter(v => v.contact_id === c.id);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !mijn.length || !mailRuimte(1)) return;
    const aanhef = "Beste " + (c.contactpersoon || c.naam || ""); const laat = mijn.some(v => v.soort !== "voor");
    const perProj = {}; mijn.forEach(v => (perProj[v.project_id] = perProj[v.project_id] || []).push(v));
    const blokH = Object.keys(perProj).map(pid => { const p = projs.find(x => x.id === pid) || {}; return "<p style=\"margin:14px 0 4px\"><b>" + H(projAan(p)) + "</b></p><ul>" + perProj[pid].map(v => "<li style=\"margin-bottom:6px\">#" + (v.aanvulling ? "A" + v.aanvulling + "." : "") + v.opl_nr + " " + H(v.titel || "") + (v.ruimte ? " <span style=\"color:#767D78\">· " + H(v.ruimte) + "</span>" : "") + " — <span style=\"color:" + (v.soort === "voor" ? "#1B1E1C" : "#B93A34") + "\">" + H(label(v)) + "</span></li>").join("") + "</ul>"; }).join("");
    const blokT = Object.keys(perProj).map(pid => { const p = projs.find(x => x.id === pid) || {}; return projAan(p) + ":\n" + perProj[pid].map(v => "- #" + (v.aanvulling ? "A" + v.aanvulling + "." : "") + v.opl_nr + " " + (v.titel || "") + " — " + label(v)).join("\n"); }).join("\n\n");
    const intro = laat ? "Deze opleverpunten zijn nog niet klaar gemeld, terwijl de afgesproken datum bereikt of voorbij is:" : "Een herinnering: deze opleverpunten moeten binnenkort klaar zijn:";
    portaalMail(email, (laat ? "Opleverpunten te laat" : "Herinnering opleverpunten") + " · BROS", aanhef + ",\n\n" + intro + "\n\n" + blokT + "\n\nMeld elk punt klaar met een foto" + (c.user_id ? " in het aannemersportaal: " + PORTAAL.URL_AANNEMER : " door op deze mail te antwoorden.") + " Lukt de datum niet, laat het ons dan weten.\n\nBROS",
      trjWrap("<p>" + H(aanhef) + ",</p><p>" + H(intro) + "</p>" + blokH + "<p>Meld elk punt klaar <b>met een foto</b>" + (c.user_id ? " in het aannemersportaal of de werfmodus." : " door op deze mail te antwoorden.") + " Lukt de datum niet, laat het ons dan weten.</p>" + (c.user_id ? trjKnop(PORTAAL.URL_AANNEMER, "Naar het aannemersportaal") : "") + "<p>BROS</p>"));
    naar.push(email);
    mijn.forEach(v => {
      const patch = { opl_herinnerd_op: vandaag, opl_herinnering: v.soort };
      if (v.soort === "na1" && !v.opl_escalatie_op) { patch.opl_escalatie_op = new Date().toISOString(); escal.push(Object.assign({}, v, { aannemer: c.naam })); }
      pbAdmin("/rest/v1/vaststellingen?id=eq." + v.id, "patch", patch, "return=minimal");
    });
  });
  // escalatie: per projectleider één mail
  const perLead = {}; escal.forEach(v => { const p = projs.find(x => x.id === v.project_id) || {}; const k = p.lead || "-"; (perLead[k] = perLead[k] || []).push({ v: v, p: p }); });
  Object.keys(perLead).forEach(k => { try {
    const lead = k !== "-" ? trjLead({ lead: k }) : null; const l = perLead[k];
    const tekst = "Deze opleverpunten zijn nu twee keer herinnerd na de deadline en nog niet klaar gemeld:\n\n" + l.map(x => "- " + projAan(x.p) + " · #" + (x.v.aanvulling ? "A" + x.v.aanvulling + "." : "") + x.v.opl_nr + " " + (x.v.titel || "") + " · " + x.v.aannemer + " · deadline " + nsDatum(x.v.deadline)).join("\n") + "\n\nBel de aannemer of zoek een andere oplossing; de klant ziet de stand van elk punt in zijn portaal.";
    GmailApp.sendEmail((lead && lead.email) || YUKI.REPORT_TO, "Opleverpunten blijven liggen (" + l.length + ")", tekst, { htmlBody: trjWrap("<p>" + H(tekst).replace(/\n/g, "<br>") + "</p>"), name: "BROS Planbord" });
  } catch (e) { Logger.log("Escalatie opleverpunten: " + e); } });
  return { naar: naar, escalatie: escal.length };
}
function tevredenheidMelden() {
  const ts = pbAdmin("/rest/v1/klant_tevredenheid?gemeld_op=is.null&select=id,project_id,naam,totaal,communicatie,afwerking,opmerking,review_klik&limit=20", "get") || [];
  ts.forEach(t => { try {
    const p = (pbAdmin("/rest/v1/projecten?id=eq." + t.project_id + "&select=id,nummer,klant,lead", "get") || [])[0] || {};
    const lead = trjLead(p); const proj = [p.nummer, p.klant].filter(Boolean).join(" · ");
    const ster = (n) => n ? "★".repeat(n) + "☆".repeat(5 - n) + " (" + n + "/5)" : "—";
    const tekst = (t.naam || "De klant") + " vulde de tevredenheidsvraag in voor " + proj + ".\n\nAlgemeen: " + ster(t.totaal) + "\nCommunicatie: " + ster(t.communicatie) + "\nAfwerking: " + ster(t.afwerking) + (t.opmerking ? "\n\nOpmerking: " + t.opmerking : "") + (t.review_klik ? "\n\nKlikte door naar de Google-review." : "");
    GmailApp.sendEmail((lead && lead.email) || YUKI.REPORT_TO, "Tevredenheid " + t.totaal + "/5 · " + proj, tekst, { htmlBody: trjWrap("<p>" + H(tekst).replace(/\n/g, "<br>") + "</p>"), name: "BROS Planbord" });
    pbAdmin("/rest/v1/klant_tevredenheid?id=eq." + t.id, "patch", { gemeld_op: new Date().toISOString() });
  } catch (e) { Logger.log("Tevredenheid " + t.id + ": " + e); } });
}
/** actie "oplevering": het pv meteen maken na een manuele definitieve oplevering (enkel beheer) */
function opleveringActie(body) {
  const wie = callerAny(body.token); if (wie.role !== "beheer") return { ok: false, error: "Enkel een beheerder kan het proces-verbaal laten maken." };
  return opleveringPv(uuid(body.id), wie);
}
function opleveringPv(pid, wie) {
  if (!eenmalig("pv:" + pid, 600)) return { ok: false, error: "Het proces-verbaal wordt al gemaakt." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + pid + "&select=id,nummer,klant,naam,adres,postcode,gemeente,lead,drive_folder_id,voorlopig_opgeleverd_op,oplevering_termijn_maanden,oplevering_opmerking,definitief_opgeleverd_op,definitief_automatisch,definitief_pv_drive_id", "get") || [])[0];
  if (!p || !p.definitief_opgeleverd_op) return { ok: false, error: "Dit project is nog niet definitief opgeleverd." };
  if (p.definitief_pv_drive_id) return { ok: true, al: true };
  if (!p.drive_folder_id) return { ok: false, error: "Geen projectmap op Drive gekoppeld." };
  const punten = pbAdmin("/rest/v1/naservice_punten?project_id=eq." + pid + "&select=nr,titel,ruimte,status,ontvangen_op,gepland_op,afgesloten_op,klant_zichtbaar&order=nr", "get") || [];
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + pid + "&rol=in.(bouwheer,contactpersoon)&select=contact_id,rol", "get") || [];
  const klanten = pcs.length ? pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&select=id,naam,contactpersoon,email,actief").filter(c => c.actief !== false) : [];
  const bouwheren = klanten.filter(c => pcs.some(x => x.contact_id === c.id && x.rol === "bouwheer"));
  const open = punten.filter(n => n.klant_zichtbaar && n.status !== "afgesloten" && n.status !== "geweigerd"), af = punten.filter(n => n.status === "afgesloten");
  const proj = [p.nummer, p.klant, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ");
  const adres = [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const gemaakt = Utilities.formatDate(new Date(), "Europe/Brussels", "dd/MM/yyyy 'om' HH:mm");
  const rij = (k, v) => "<tr><td style=\"padding:6px 0;color:#767D78;width:220px;vertical-align:top\">" + H(k) + "</td><td style=\"padding:6px 0\"><b>" + H(v) + "</b></td></tr>";
  const html = "<html><head><meta charset=\"utf-8\"><style>body{font-family:Helvetica,Arial,sans-serif;font-size:11pt;color:#1B1E1C;margin:36px 44px}h1{font-size:20pt;margin:4px 0 18px}h2{font-size:12.5pt;margin:22px 0 8px}table{border-collapse:collapse;width:100%}.t td,.t th{border-bottom:1px solid #DDD;padding:6px 4px;text-align:left;font-size:10pt}.t th{color:#767D78;font-weight:600}.klein{color:#767D78;font-size:9pt}</style></head><body>"
    + "<div style=\"font-weight:700;font-size:15pt;letter-spacing:2px\">BROS</div><h1>Proces-verbaal van definitieve oplevering</h1>"
    + "<table>" + rij("Project", proj) + (adres ? rij("Adres van de werken", adres) : "") + (bouwheren.length ? rij("Bouwheer", bouwheren.map(c => c.naam).join(", ")) : "")
    + rij("Voorlopige oplevering", nsDatum(p.voorlopig_opgeleverd_op)) + rij("Termijn tot de definitieve oplevering", p.oplevering_termijn_maanden + " maanden")
    + rij("Definitieve oplevering", nsDatum(p.definitief_opgeleverd_op) + (p.definitief_automatisch ? " (na afloop van de termijn)" : "")) + "</table>"
    + "<p>" + (p.definitief_automatisch ? "De termijn van " + p.oplevering_termijn_maanden + " maanden na de voorlopige oplevering is verstreken. " : "") + "De werken worden op " + nsDatum(p.definitief_opgeleverd_op) + " definitief opgeleverd. De definitieve oplevering geldt als aanvaarding van de werken, onverminderd de wettelijke aansprakelijkheid voor verborgen gebreken en de tienjarige aansprakelijkheid.</p>"
    + (p.oplevering_opmerking ? "<p style=\"white-space:pre-line\">" + H(p.oplevering_opmerking) + "</p>" : "")
    + "<h2>Voorbehoud — punten die nog opgevolgd worden</h2>" + (open.length ? "<table class=\"t\"><tr><th>Nr</th><th>Punt</th><th>Ruimte</th><th>Gemeld op</th><th>Stand</th></tr>" + open.map(n => "<tr><td>NS-" + ("00" + n.nr).slice(-3) + "</td><td>" + H(n.titel) + "</td><td>" + H(n.ruimte || "") + "</td><td>" + nsDatum(n.ontvangen_op) + "</td><td>" + H(NS_STATUS[n.status] || n.status) + (n.gepland_op && n.status === "ingepland" ? " (" + nsDatum(n.gepland_op) + ")" : "") + "</td></tr>").join("") + "</table><p>BROS volgt deze punten verder op; je ziet de stand van zaken in je klantenportaal.</p>" : "<p>Er staan geen naservicepunten meer open.</p>")
    + "<h2>Naservice tijdens de termijn</h2><p>" + punten.filter(n => n.klant_zichtbaar).length + " gemelde punten, waarvan " + af.length + " afgehandeld" + (punten.some(n => n.status === "geweigerd") ? " en " + punten.filter(n => n.status === "geweigerd").length + " buiten de naservice" : "") + ". De volledige historiek van elk punt staat in het klantenportaal.</p>"
    + "<p style=\"margin-top:26px\">Heb je opmerkingen bij dit proces-verbaal, laat het ons dan binnen 15 dagen schriftelijk weten.</p>"
    + "<p class=\"klein\" style=\"margin-top:30px\">Opgemaakt door het BROS Planbord op " + gemaakt + (wie ? " op vraag van " + H(wie.name) : "") + ".</p></body></html>";
  const naam = "PV definitieve oplevering " + (p.nummer ? p.nummer + " " : "") + String(p.klant || "").replace(/[\\/:*?"<>|]/g, "-") + " " + p.definitief_opgeleverd_op + ".pdf";
  const pdf = Utilities.newBlob(html, "text/html", "pv.html").getAs("application/pdf").setName(naam);
  const map = subfolder(DriveApp.getFolderById(p.drive_folder_id), "Documenten/Oplevering");
  const f = map.createFile(pdf);
  pbAdmin("/rest/v1/projecten?id=eq." + pid, "patch", { definitief_pv_drive_id: f.getId() });
  let docId = null;
  try {
    const d = (pbAdmin("/rest/v1/documenten?on_conflict=project_id,drive_id", "post", [{ project_id: pid, drive_id: f.getId(), naam: f.getName(), pad: "Documenten/Oplevering", url: f.getUrl(), mime: "application/pdf", grootte: f.getSize(), gewijzigd: new Date().toISOString(), gesynct_op: new Date().toISOString(), gedeeld: true }], "resolution=merge-duplicates,return=representation") || [])[0];
    if (d) { docId = d.id; pbAdmin("/rest/v1/documenten?id=eq." + d.id, "patch", { gemeld_klant: true }); pbAdmin("/rest/v1/projecten?id=eq." + pid, "patch", { definitief_pv_document: d.id }); }
  } catch (e) { Logger.log("PV document " + pid + ": " + e); }
  // mail: klant (enkel bij een recente oplevering — een oude oplevering die BROS nu pas aanvinkt, mailen we niet) + BROS
  // 1.87: na afloop van de termijn (automatisch of door BROS na de melding) gebeurt de definitieve oplevering stil voor de klant —
  // het pv staat in zijn portaal (Documenten), zonder mail. Enkel een vervroegde oplevering door BROS wordt de klant nog gemaild.
  const naTermijn = !!p.definitief_automatisch || p.definitief_opgeleverd_op >= nsPlusMaanden(String(p.voorlopig_opgeleverd_op), p.oplevering_termijn_maanden);
  const recent = !naTermijn && p.definitief_opgeleverd_op >= nsPlusMaanden(nsVandaag(), -1);
  const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null;
  const naarLijst = [];
  const intro = "Je woning (" + proj + ") is op " + nsDatum(p.definitief_opgeleverd_op) + " definitief opgeleverd" + (p.definitief_automatisch ? ", na afloop van de termijn van " + p.oplevering_termijn_maanden + " maanden na de voorlopige oplevering" : "") + ". In bijlage vind je het proces-verbaal" + (open.length ? "; de " + open.length + " punt" + (open.length === 1 ? " dat nog openstaat, volgen we" : "en die nog openstaan, volgen we") + " verder op (voorbehoud)." : ".");
  if (recent && mailRuimte(klanten.length + 1)) klanten.filter(c => c.email).forEach(c => {
    const html2 = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + H(c.contactpersoon || c.naam) + ",</p><p>" + H(intro) + "</p><p>Bedankt voor het vertrouwen. Het proces-verbaal staat ook in je klantenportaal onder Documenten.</p><p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je klantenportaal</a></p><p>" + H(lead ? lead.name : "Het team") + " — BROS</p></div>";
    portaalMail(String(c.email).trim(), "Definitieve oplevering · " + proj, "Beste " + (c.contactpersoon || c.naam) + ",\n\n" + intro + "\n\nJe klantenportaal: " + PORTAAL.URL + "\n\nBROS", html2, [pdf]); naarLijst.push(String(c.email).trim());
  });
  try { GmailApp.sendEmail((lead && lead.email) || YUKI.REPORT_TO, "Definitief opgeleverd · " + proj, intro.replace(/^Je woning/, "Het project") + (open.length ? "\n\nVoorbehoud: " + open.map(n => "NS-" + ("00" + n.nr).slice(-3) + " " + n.titel).join(", ") : "") + (recent ? (naarLijst.length ? "\n\nDe klant kreeg het pv per mail: " + naarLijst.join(", ") : "\n\nGeen klant met e-mailadres: bezorg het pv zelf.") : naTermijn ? "\n\nNa afloop van de termijn: de klant werd niet gemaild (stilzwijgend). Het pv staat in zijn klantenportaal onder Documenten. De aannemers krijgen een melding." : "\n\nDe oplevering ligt al meer dan een maand achter ons: de klant werd niet gemaild."), { attachments: [pdf], name: "BROS Planbord" }); } catch (e) { Logger.log("PV-mail BROS: " + e); }
  try { const g = (pbAdmin("/rest/v1/naservice_gebeurtenissen?project_id=eq." + pid + "&soort=eq.definitief&select=id&order=created_at.desc&limit=1", "get") || [])[0];
    if (g) pbAdmin("/rest/v1/naservice_gebeurtenissen?id=eq." + g.id, "patch", { gemeld_op: new Date().toISOString(), gemeld_naar: naarLijst.length ? "klant: " + naarLijst.join(", ") + " (met pv)" : naTermijn ? "pv in het klantenportaal (stilzwijgend, geen mail)" : "pv bewaard" }); } catch (e) { }
  return { ok: true, file: { id: f.getId(), url: f.getUrl(), name: f.getName() }, document: docId, naar: naarLijst };
}
/* =====================================================================
   Vergaderingen & opnames (script 051, v1.54) — voor de verwerkingscomputer (Mac mini)
   Enkel een actieve login met rol 'verwerker' die nu een opdracht voor deze vergadering verwerkt.
   soort 'start': map Vergaderingen/<datum onderwerp> in de projectmap + een uploadsessie (de verwerkingscomputer stuurt het
                  bestand rechtstreeks naar Google; het script ziet de inhoud niet). Bestaat het bestand al (zelfde naam en
                  grootte), dan krijg je dat terug (hervatten na een onderbreking).
   soort 'info':  id, md5 en grootte van een bestand in die map (controle vóór de uploaddelen weg mogen).
   soort 'lees':  een stuk (max. 8 MB) van het origineel, om opnieuw te verwerken als de uploaddelen al opgeruimd zijn.
   ===================================================================== */
function opnameDrive(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "verwerker") return { ok: false, error: "Geen toegang (enkel de verwerkingscomputer)." };
  const vid = uuid(body.vergadering_id);
  const job = (pbAdmin("/rest/v1/verwerkingen?vergadering_id=eq." + vid + "&status=eq.bezig&worker_user=eq." + uuid(wie.id) + "&claim=eq." + uuid(body.claim) + "&lease_tot=gt." + encodeURIComponent(new Date().toISOString()) + "&select=id", "get") || [])[0];
  if (!job) return { ok: false, error: "Geen lopende opdracht voor deze vergadering." };
  const v = (pbAdmin("/rest/v1/vergaderingen?id=eq." + vid + "&select=id,project_id,onderwerp,datum,drive_file_id", "get") || [])[0];
  if (!v) return { ok: false, error: "Vergadering niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + uuid(v.project_id) + "&select=drive_folder_id,klant", "get") || [])[0] || {};
  if (!p.drive_folder_id) return { ok: false, geen_map: true, error: "Dit project heeft nog geen projectmap op Drive (Dossier › Projectmap koppelen)." };
  onderProjecten(p.drive_folder_id);
  const auth = { Authorization: "Bearer " + ScriptApp.getOAuthToken() };
  const schoon = (t, max) => String(t || "").replace(/[\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const map = subfolder(DriveApp.getFolderById(p.drive_folder_id), "Vergaderingen/" + schoon(String(v.datum || "") + " " + v.onderwerp, 90));
  const soort = String(body.soort || "");
  const fileInfo = (id) => {
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?supportsAllDrives=true&fields=id,name,md5Checksum,size,webViewLink,parents,trashed", { headers: auth, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("Bestand niet gevonden op Drive.");
    return JSON.parse(r.getContentText());
  };
  if (soort === "start") {
    const naam = schoon(body.naam, 150) || "opname"; const grootte = Number(body.grootte) || 0; const mime = /^[\w.+-]{1,60}\/[\w.+-]{1,60}$/.test(String(body.mime || "").trim()) ? String(body.mime).trim() : "application/octet-stream";   // 1.56.2: niet via schoon() — die haalde de "/" uit "audio/mp4" en Drive weigerde (400)
    if (!(grootte > 0) || grootte > 4 * 1024 * 1024 * 1024) return { ok: false, error: "Ongeldige bestandsgrootte." };
    const it = map.getFilesByName(naam);
    while (it.hasNext()) { const f = it.next(); if (f.getSize() === grootte && !f.isTrashed()) { const i = fileInfo(f.getId()); return { ok: true, bestaand: { id: i.id, md5: i.md5Checksum || "", url: i.webViewLink, size: Number(i.size) }, map_url: map.getUrl() }; } }
    const r = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,md5Checksum,size,webViewLink", {
      method: "post", contentType: "application/json; charset=UTF-8", payload: JSON.stringify({ name: naam, parents: [map.getId()], mimeType: mime }),
      headers: Object.assign({ "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(grootte) }, auth), muteHttpExceptions: true });
    const h = r.getHeaders(); const loc = h.Location || h.location;
    if (r.getResponseCode() !== 200 || !loc) { let w = ""; try { w = String((JSON.parse(r.getContentText()).error || {}).message || "").slice(0, 160); } catch (e) { } return { ok: false, error: "Drive gaf geen uploadsessie (" + r.getResponseCode() + (w ? ": " + w : "") + ")." }; }
    return { ok: true, upload_url: loc, map_url: map.getUrl() };
  }
  if (soort === "info") {
    const i = fileInfo(String(body.file_id || ""));
    if (i.trashed || (i.parents || []).indexOf(map.getId()) < 0) return { ok: false, error: "Dit bestand staat niet in de map van deze vergadering." };
    return { ok: true, id: i.id, md5: i.md5Checksum || "", size: Number(i.size), url: i.webViewLink, map_url: map.getUrl() };
  }
  if (soort === "lees") {
    if (!v.drive_file_id) return { ok: false, error: "Er is nog geen origineel op Drive." };
    const start = Math.max(0, Math.floor(Number(body.start) || 0)); const len = Math.min(8 * 1024 * 1024, Math.max(1, Math.floor(Number(body.lengte) || 0)));
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(v.drive_file_id) + "?alt=media&supportsAllDrives=true", { headers: Object.assign({ Range: "bytes=" + start + "-" + (start + len - 1) }, auth), muteHttpExceptions: true });
    if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) return { ok: false, error: "Lezen van Drive mislukt (" + r.getResponseCode() + ")." };
    const bytes = r.getBlob().getBytes();
    return { ok: true, base64: Utilities.base64Encode(bytes), lengte: bytes.length, bereik: String(r.getHeaders()["Content-Range"] || "") };
  }
  return { ok: false, error: "Onbekende soort." };
}

/* =====================================================================
   Plannen omzetten met Plan2CAD (script 054, v1.57) — voor de verwerkingscomputer (Mac mini)
   Enkel een actieve login met rol 'verwerker' die nu deze omzetting verwerkt (claim + lease, zoals bij de opnames).
   Map: projectmap › Plannen/DXF (origineel + DXF/DWG op ware grootte).
   soort 'start': uploadsessie (de verwerkingscomputer stuurt het bestand rechtstreeks naar Google). Staat er al een bestand
                  met dezelfde naam en hetzelfde controlegetal (md5), dan krijg je dat terug (hervatten). Met vervang=true
                  gaan bestanden met dezelfde naam maar een andere inhoud naar de prullenbak (opnieuw op een andere schaal).
   soort 'info':  id, md5 en grootte van een bestand in die map (controle na het opladen).
   soort 'lees':  een stuk (max. 8 MB) van het origineel op Drive, om opnieuw om te zetten als het niet meer in de opslag staat.
   ===================================================================== */
function planDrive(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "verwerker") return { ok: false, error: "Geen toegang (enkel de verwerkingscomputer)." };
  const id = uuid(body.omzetting_id);
  const job = (pbAdmin("/rest/v1/plan_omzettingen?id=eq." + id + "&status=eq.bezig&worker_user=eq." + uuid(wie.id) + "&claim=eq." + uuid(body.claim) + "&lease_tot=gt." + encodeURIComponent(new Date().toISOString()) + "&select=id,project_id,drive_bron", "get") || [])[0];
  if (!job) return { ok: false, error: "Geen lopende omzetting." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + uuid(job.project_id) + "&select=drive_folder_id,klant", "get") || [])[0] || {};
  if (!p.drive_folder_id) return { ok: false, geen_map: true, error: "Dit project heeft nog geen projectmap op Drive (Dossier › Projectmap koppelen)." };
  onderProjecten(p.drive_folder_id);
  const auth = { Authorization: "Bearer " + ScriptApp.getOAuthToken() };
  const schoon = (t, max) => String(t || "").replace(/[\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const map = subfolder(DriveApp.getFolderById(p.drive_folder_id), "Plannen/DXF");
  const soort = String(body.soort || "");
  const fileInfo = (fid) => {
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(fid) + "?supportsAllDrives=true&fields=id,name,md5Checksum,size,webViewLink,parents,trashed", { headers: auth, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("Bestand niet gevonden op Drive.");
    return JSON.parse(r.getContentText());
  };
  if (soort === "start") {
    const naam = schoon(body.naam, 150) || "plan"; const grootte = Number(body.grootte) || 0;
    const mime = /^[\w.+-]{1,60}\/[\w.+-]{1,60}$/.test(String(body.mime || "").trim()) ? String(body.mime).trim() : "application/octet-stream";
    const md5 = /^[0-9a-f]{32}$/.test(String(body.md5 || "")) ? String(body.md5) : "";
    if (!(grootte > 0) || grootte > 1024 * 1024 * 1024) return { ok: false, error: "Ongeldige bestandsgrootte." };
    const it = map.getFilesByName(naam); const anders = [];
    while (it.hasNext()) {
      const f = it.next(); if (f.isTrashed()) continue;
      const i = fileInfo(f.getId());
      if (md5 ? i.md5Checksum === md5 : Number(i.size) === grootte) return { ok: true, bestaand: { id: i.id, md5: i.md5Checksum || "", url: i.webViewLink, size: Number(i.size) }, map_url: map.getUrl() };
      anders.push(f);
    }
    if (body.vervang === true) anders.forEach(f => f.setTrashed(true));   // naar de prullenbak (30 dagen terug te halen), niet definitief weg
    const r = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,md5Checksum,size,webViewLink", {
      method: "post", contentType: "application/json; charset=UTF-8", payload: JSON.stringify({ name: naam, parents: [map.getId()], mimeType: mime }),
      headers: Object.assign({ "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(grootte) }, auth), muteHttpExceptions: true });
    const h = r.getHeaders(); const loc = h.Location || h.location;
    if (r.getResponseCode() !== 200 || !loc) { let w = ""; try { w = String((JSON.parse(r.getContentText()).error || {}).message || "").slice(0, 160); } catch (e) { } return { ok: false, error: "Drive gaf geen uploadsessie (" + r.getResponseCode() + (w ? ": " + w : "") + ")." }; }
    return { ok: true, upload_url: loc, map_url: map.getUrl() };
  }
  if (soort === "info") {
    const i = fileInfo(String(body.file_id || ""));
    if (i.trashed || (i.parents || []).indexOf(map.getId()) < 0) return { ok: false, error: "Dit bestand staat niet in Plannen/DXF van dit project." };
    return { ok: true, id: i.id, md5: i.md5Checksum || "", size: Number(i.size), url: i.webViewLink, map_url: map.getUrl() };
  }
  if (soort === "lees") {
    const bron = job.drive_bron || {};
    if (!bron.id) return { ok: false, error: "Er is nog geen origineel op Drive." };
    const start = Math.max(0, Math.floor(Number(body.start) || 0)); const len = Math.min(8 * 1024 * 1024, Math.max(1, Math.floor(Number(body.lengte) || 0)));
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(bron.id) + "?alt=media&supportsAllDrives=true", { headers: Object.assign({ Range: "bytes=" + start + "-" + (start + len - 1) }, auth), muteHttpExceptions: true });
    if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) return { ok: false, error: "Lezen van Drive mislukt (" + r.getResponseCode() + ")." };
    const bytes = r.getBlob().getBytes();
    return { ok: true, base64: Utilities.base64Encode(bytes), lengte: bytes.length };
  }
  return { ok: false, error: "Onbekende soort." };
}

/* =====================================================================
   Renders (script 055, v1.59) — voor de verwerkingscomputer (Mac mini)
   Enkel een actieve login met rol 'verwerker' die nu deze render- of presentatieopdracht verwerkt (claim + lease).
   Map: projectmap › Renders/<ruimte> (renders) of Renders/Presentaties (A3-pdf's). Bestanden worden nooit overschreven.
   1.60 (script 056): ook stalenborden per ruimte in Renders/<ruimte>, met ernaast een tekstbestand (text/plain) met de
   bevestigde materialen, de gebruikte afspraken en de referentiebeelden.
   soort 'start': uploadsessie (de verwerkingscomputer stuurt het bestand rechtstreeks naar Google). Staat er al een bestand
                  met dezelfde naam en hetzelfde controlegetal (md5), dan krijg je dat terug (hervatten).
   soort 'info':  id, md5 en grootte van een bestand in die map (controle na het opladen).
   ===================================================================== */
function renderDrive(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "verwerker") return { ok: false, error: "Geen toegang (enkel de verwerkingscomputer)." };
  const id = uuid(body.opdracht_id); const pres = body.type === "presentatie";
  const tabel = pres ? "render_presentaties" : "render_opdrachten";
  const job = (pbAdmin("/rest/v1/" + tabel + "?id=eq." + id + "&status=eq.bezig&worker_user=eq." + uuid(wie.id) + "&claim=eq." + uuid(body.claim) + "&lease_tot=gt." + encodeURIComponent(new Date().toISOString()) + "&select=id,project_id" + (pres ? "" : ",ruimte"), "get") || [])[0];
  if (!job) return { ok: false, error: "Geen lopende " + (pres ? "presentatie" : "render") + "." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + uuid(job.project_id) + "&select=drive_folder_id,klant", "get") || [])[0] || {};
  if (!p.drive_folder_id) return { ok: false, geen_map: true, error: "Dit project heeft nog geen projectmap op Drive (Dossier › Projectmap koppelen)." };
  onderProjecten(p.drive_folder_id);
  const auth = { Authorization: "Bearer " + ScriptApp.getOAuthToken() };
  const schoon = (t, max) => String(t || "").replace(/[\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const map = subfolder(DriveApp.getFolderById(p.drive_folder_id), pres ? "Renders/Presentaties" : "Renders/" + (schoon(job.ruimte, 60) || "Algemeen"));
  const soort = String(body.soort || "");
  const fileInfo = (fid) => {
    const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(fid) + "?supportsAllDrives=true&fields=id,name,md5Checksum,size,webViewLink,parents,trashed", { headers: auth, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("Bestand niet gevonden op Drive.");
    return JSON.parse(r.getContentText());
  };
  if (soort === "start") {
    const naam = schoon(body.naam, 150) || "render"; const grootte = Number(body.grootte) || 0;
    const mime = /^(image\/(png|jpeg|webp)|application\/pdf|text\/plain)$/.test(String(body.mime || "").trim()) ? String(body.mime).trim() : "application/octet-stream";
    const md5 = /^[0-9a-f]{32}$/.test(String(body.md5 || "")) ? String(body.md5) : "";
    if (!(grootte > 0) || grootte > 200 * 1024 * 1024) return { ok: false, error: "Ongeldige bestandsgrootte." };
    const it = map.getFilesByName(naam);
    while (it.hasNext()) {
      const f = it.next(); if (f.isTrashed()) continue;
      const i = fileInfo(f.getId());
      if (md5 && i.md5Checksum === md5) return { ok: true, bestaand: { id: i.id, md5: i.md5Checksum || "", url: i.webViewLink, size: Number(i.size) }, map_url: map.getUrl() };
    }
    const r = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,md5Checksum,size,webViewLink", {
      method: "post", contentType: "application/json; charset=UTF-8", payload: JSON.stringify({ name: naam, parents: [map.getId()], mimeType: mime }),
      headers: Object.assign({ "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(grootte) }, auth), muteHttpExceptions: true });
    const h = r.getHeaders(); const loc = h.Location || h.location;
    if (r.getResponseCode() !== 200 || !loc) { let w = ""; try { w = String((JSON.parse(r.getContentText()).error || {}).message || "").slice(0, 160); } catch (e) { } return { ok: false, error: "Drive gaf geen uploadsessie (" + r.getResponseCode() + (w ? ": " + w : "") + ")." }; }
    return { ok: true, upload_url: loc, map_url: map.getUrl() };
  }
  if (soort === "info") {
    const i = fileInfo(String(body.file_id || ""));
    if (i.trashed || (i.parents || []).indexOf(map.getId()) < 0) return { ok: false, error: "Dit bestand staat niet in de map Renders van dit project." };
    return { ok: true, id: i.id, md5: i.md5Checksum || "", size: Number(i.size), url: i.webViewLink, map_url: map.getUrl() };
  }
  return { ok: false, error: "Onbekende soort." };
}

/* =====================================================================
   Overeenkomsten goedkeuren in het klantenportaal (script 039)
   'voorgelegd' (team → iedere tekenaar), 'code' (klant: eenmalige code van 6 cijfers per mail, 15 min geldig),
   'beslist' (klant: melding aan BROS, bevestiging aan de tekenaar; als iedereen akkoord is ook aan alle tekenaars).
   ===================================================================== */
function overeenkomstMail(body) {
  const soort = String(body.soort || "");
  if (["voorgelegd", "code", "beslist"].indexOf(soort) < 0) return { ok: false, error: "Onbekende soort." };
  const wie = callerAny(body.token);
  if (soort === "voorgelegd" && wie.role !== "beheer" && wie.role !== "medewerker") return { ok: false, error: "Geen toegang." };
  if (soort !== "voorgelegd" && wie.role !== "klant") return { ok: false, error: "Geen toegang." };
  const g = (pbAdmin("/rest/v1/goedkeuringen?id=eq." + uuid(body.id) + "&soort=eq.overeenkomst&select=*", "get") || [])[0];
  if (!g) return { ok: false, error: "Overeenkomst niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + g.project_id + "&select=nummer,klant,naam,lead", "get") || [])[0] || {};
  const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const ts = pbAdmin("/rest/v1/goedkeuring_tekenaars?goedkeuring_id=eq." + g.id + "&select=id,contact_id,status,beslist_naam,beslist_email,beslist_op,code_tot,created_at&order=created_at,id", "get") || [];
  const cs = ts.length ? (pbAdmin("/rest/v1/contacten?id=in.(" + ts.map(t => t.contact_id).join(",") + ")&select=id,naam,contactpersoon,email,user_id,actief", "get") || []) : [];
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + inner + "</div>";
  const knop = (url, txt) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + txt + "</a></p>";
  const tot = g.geldig_tot ? String(g.geldig_tot).split("-").reverse().join("/") : "";
  if (soort === "voorgelegd") {
    if (!quotum("ovv:" + g.id, 3, 3600)) return { ok: false, error: "Deze overeenkomst werd net al gemaild; probeer het later opnieuw." };
    const naar = [];
    ts.filter(t => t.status === "open").forEach(t => { const c = cs.find(x => x.id === t.contact_id); if (!c || !c.email || !c.user_id) return;
      const naam = c.contactpersoon || c.naam;
      const html = wrap("<p>Beste " + H(naam) + ",</p><p>In je BROS-klantenportaal staat een overeenkomst klaar om goed te keuren: <b>" + H(g.titel) + "</b>" + (tot ? " (graag vóór <b>" + tot + "</b>)" : "") + ".</p>"
        + (g.toelichting ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + H(g.toelichting) + "</p>" : "")
        + "<p>Je leest de overeenkomst (pdf) in het portaal onder <b>Akkoord</b>. Ga je akkoord, dan bevestig je met je naam en een code die je per mail krijgt." + (ts.length > 1 ? " Iedere bouwheer keurt zelf goed." : "") + "</p>"
        + knop(PORTAAL.URL, "Overeenkomst bekijken") + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p>");
      portaalMail(String(c.email).trim(), "Overeenkomst ter goedkeuring: " + g.titel, "Beste " + naam + ",\n\nIn je BROS-klantenportaal staat een overeenkomst klaar om goed te keuren: " + g.titel + (tot ? " (graag vóór " + tot + ")" : "") + ".\nBekijken: " + PORTAAL.URL + "\n\n" + wie.name + " — BROS", html);
      naar.push(c.email); });
    return { ok: true, naar: naar };
  }
  const mijn = cs.filter(c => c.user_id === wie.id && c.actief !== false).map(c => c.id);   // zoals overeenkomst_beslis (mijn_contacten: enkel actieve)
  const t = ts.find(x => mijn.indexOf(x.contact_id) >= 0 && (soort === "code" ? x.status === "open" : true));
  if (!t) return { ok: false, error: "Je hoeft deze overeenkomst niet (meer) goed te keuren." };
  if (soort === "code") {
    if (g.status !== "open") return { ok: false, error: "Over deze overeenkomst is al beslist." };
    if (!quotum("ovc:" + t.id, 5, 3600)) return { ok: false, error: "Je vroeg al enkele codes aan; wacht even en probeer het dan opnieuw." };
    if (!wie.email) return { ok: false, error: "Geen e-mailadres bij je login." };
    let code = ""; while (code.length < 6) { const b = Utilities.getUuid().replace(/\D/g, ""); code += b; } code = code.slice(0, 6);
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, code + t.id, Utilities.Charset.UTF_8).map(b => ("0" + (b & 0xff).toString(16)).slice(-2)).join("");
    // de code zelf in goedkeuring_codes (niemand met een login kan die lezen); geldigheid en pogingen bij de tekenaar
    pbAdmin("/rest/v1/goedkeuring_codes?tekenaar_id=eq." + t.id, "delete");
    pbAdmin("/rest/v1/goedkeuring_codes", "post", { tekenaar_id: t.id, code_hash: hash });
    pbAdmin("/rest/v1/goedkeuring_tekenaars?id=eq." + t.id, "patch", { code_tot: new Date(Date.now() + 15 * 60000).toISOString(), code_pogingen: 0, code_email: wie.email });
    const html = wrap("<p>Je code om de overeenkomst <b>" + H(g.titel) + "</b> goed te keuren:</p><p style=\"font-size:30px;font-weight:700;letter-spacing:6px;margin:18px 0\">" + code.slice(0, 3) + " " + code.slice(3) + "</p><p>De code is 15 minuten geldig. Heb je ze niet zelf aangevraagd? Dan hoef je niets te doen — zonder code gebeurt er niets.</p><p>BROS</p>");
    portaalMail(wie.email, "Je code voor " + g.titel + ": " + code, "Je code om de overeenkomst " + g.titel + " goed te keuren: " + code + "\nDe code is 15 minuten geldig.\n\nBROS", html);
    const e = String(wie.email); return { ok: true, naar: e.replace(/^(.).*(@.*)$/, "$1…$2") };
  }
  // beslist
  if (!t.beslist_op || !eenmalig("ovb:" + t.id + ":" + t.status + ":" + t.beslist_op, 21600)) return { ok: true };
  const ok = t.status === "akkoord"; const wanneer = new Date(t.beslist_op).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" });
  const profs = pbAdmin("/rest/v1/profiles?select=id,name,email,role&active=eq.true", "get") || [];
  const lead = profs.find(x => x.id === p.lead); const maker = profs.find(x => x.id === g.voorgelegd_door);
  const team = [...new Set([YUKI.REPORT_TO, lead && lead.email, maker && maker.email].filter(Boolean))].join(",");
  const stand = ts.map(x => { const c = cs.find(y => y.id === x.contact_id) || {}; return "<li>" + H(c.naam || "?") + ": " + (x.status === "akkoord" ? "akkoord (" + H(x.beslist_naam) + ")" : x.status === "geweigerd" ? "niet akkoord" : "nog niet") + "</li>"; }).join("");
  const opm = (pbAdmin("/rest/v1/goedkeuring_tekenaars?id=eq." + t.id + "&select=opmerking", "get") || [])[0] || {};
  portaalMail(team, (ok ? "✔ Akkoord" : "✖ Niet akkoord") + " — overeenkomst " + g.titel + " — " + proj, (ok ? "Akkoord" : "Niet akkoord") + " van " + t.beslist_naam + " op " + g.titel + " (" + proj + ")." + (opm.opmerking ? "\n\nOpmerking: " + opm.opmerking : ""),
    wrap("<p>" + (ok ? "<b>Akkoord</b>" : "<b>Niet akkoord</b>") + " op de overeenkomst <b>" + H(g.titel) + "</b> (" + H(proj) + ").</p><p>Door: " + H(t.beslist_naam) + " (" + H(t.beslist_email) + ") op " + H(wanneer) + "</p>" + (opm.opmerking ? "<p style=\"white-space:pre-line\">Opmerking: " + H(opm.opmerking) + "</p>" : "")
      + "<p>Stand:</p><ul>" + stand + "</ul>" + (g.status === "akkoord" ? "<p>Iedereen is akkoord. Het Planbord maakt de getekende pdf en bewaart die in de projectmap (Documenten/Overeenkomsten) zodra het open staat.</p>" : "")));
  if (t.beslist_email) portaalMail(t.beslist_email, (ok ? "Bevestiging van je akkoord: " : "Je reactie op: ") + g.titel,
    (ok ? "Bedankt voor je akkoord op " : "We ontvingen je reactie op ") + g.titel + ".\n\nBROS",
    wrap("<p>Beste " + H(t.beslist_naam) + ",</p>" + (ok ? "<p>Bedankt voor je akkoord op de overeenkomst <b>" + H(g.titel) + "</b>, vastgelegd op " + H(wanneer) + ".</p><p>Controlecode van het document (SHA-256): <span style=\"font-family:monospace;font-size:12px\">" + H(g.bestand_sha256) + "</span></p>"
      + (g.status === "akkoord" ? "<p>Iedereen heeft nu goedgekeurd. De getekende versie verschijnt in je portaal onder Documenten.</p>" : "<p>De overeenkomst is goedgekeurd zodra ook de andere bouwheer(en) akkoord gaven.</p>")
      : "<p>We ontvingen je reactie op <b>" + H(g.titel) + "</b> en nemen contact met je op.</p>") + "<p>BROS</p>"));
  return { ok: true };
}
/* =====================================================================
   Afspraken ter plaatse (script 041)
   Het Planbord roept 'afspraak' aan na elke wijziging aan een taak met een afspraak (en vóór het verwijderen, met weg: true).
   - Google Agenda van dit account (brosburo): "PB/Klant, onderwerp" met het adres; bijgewerkt of verwijderd als de afspraak wijzigt.
   - Deelnemers (contacten met e-mail): mail met agendabestand (.ics) bij een nieuwe/gewijzigde afspraak, annulering als ze vervalt
     of als iemand niet meer aangevinkt is. Wat gemaild werd, staat in taken.afspraak_mail ({hash, aan, seq}).
   Eerste keer: voer agendaMachtiging() één keer uit in de editor (toestemming voor Google Agenda), en zet daarna een nieuwe versie online.
   ===================================================================== */
const AFS_BROS_ADRES = "BROS, Kloosterstraat 165, 2000 Antwerpen";
const AFS_AGENDA_ID = "brosburo@gmail.com";   // de agenda waarin de afspraken komen (scripteigenschap AGENDA_ID overschrijft dit)
const AFS_MACHTIGING = "Het Drive-script heeft nog geen toestemming voor Google Agenda. Open het script als brosburo@gmail.com, kies bovenaan de functie agendaMachtiging, klik Uitvoeren en geef toestemming (bij \"niet geverifieerd\": Geavanceerd → Ga naar … → Toestaan). Zet daarna een nieuwe versie online.";
function agendaFout(e) {   // Google-foutmelding → wat je moet doen
  const m = String((e && e.message) || e || "");
  if (/permission|toestemming|authori[sz]|Required permissions|machtiging|gemachtigd|scope/i.test(m)) return new Error(AFS_MACHTIGING + " [Google: " + m.slice(0, 220) + "]");
  return e instanceof Error ? e : new Error(m);
}
function scriptAccount() { try { return Session.getEffectiveUser().getEmail() || ""; } catch (e) { return ""; } }
function agendaKalender() {
  const id = geheim("AGENDA_ID") || AFS_AGENDA_ID; let cal = null;
  try {
    cal = CalendarApp.getCalendarById(id);
    if (!cal && scriptAccount().toLowerCase() === id.toLowerCase()) cal = CalendarApp.getDefaultCalendar();
  } catch (e) { throw agendaFout(e); }
  if (!cal) { const me = scriptAccount(); throw new Error("De agenda " + id + " is niet bereikbaar voor het Drive-script" + (me ? " (dat draait als " + me + ")" : "") + ". Zet het script onder " + id + ", of deel die agenda met dat account (Wijzigingen aanbrengen in afspraken)."); }
  return cal;
}
/* één keer uitvoeren in de editor: vraagt de toestemming voor Google Agenda en test meteen of een afspraak aanmaken lukt */
const AFS_SCOPE = "https://www.googleapis.com/auth/calendar";
function agendaMachtiging() {
  // vraagt (in de editor) uitdrukkelijk de toestemming voor Google Agenda, ook als die vroeger werd uitgevinkt
  if (ScriptApp.requireScopes) ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, [AFS_SCOPE]);
  const cal = agendaKalender(); const t0 = new Date(Date.now() + 86400000);
  const ev = cal.createEvent("BROS Planbord — test (mag weg)", t0, new Date(t0.getTime() + 900000)); ev.deleteEvent();
  Logger.log("Agenda in orde: " + cal.getName() + " (" + cal.getId() + "), script draait als " + scriptAccount() + ". Zet nu een nieuwe versie online: Implementeren → Implementaties beheren → potlood → Versie: Nieuwe versie → Implementeren.");
}
/* Planbord › Instellingen › Agenda testen */
/* 1.73: afspraken uit de BROS-agenda die NIET via het Planbord gemaakt zijn, voor de weekagenda van Uren (alleen lezen).
   Het Planbord toont ze bij wie ze horen: een deelnemer (e-mail), de maker, of de initialen vooraan in de titel ("PB/ …", "PB + NDK/ …").
   Privé-afspraken komen door als "Bezet", zonder titel of plaats. */
function agendaWeek(body) {
  const wie = caller(body.token, false);
  if (!quotum("agendaweek:" + wie.id, 240, 3600)) return { ok: false, error: "Even geduld: te veel aanvragen." };
  const d = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.test(String(body.van || "")) || !d.test(String(body.tot || ""))) return { ok: false, error: "Ongeldige periode." };
  const van = new Date(body.van + "T00:00:00"), tot = new Date(body.tot + "T23:59:59");
  if (!(tot > van) || tot - van > 43 * 86400000) return { ok: false, error: "Ongeldige periode." };
  let cal; try { cal = agendaKalender(); } catch (e) { return { ok: false, error: e.message }; }
  const tz = Session.getScriptTimeZone() || "Europe/Brussels"; const f = (x, p) => Utilities.formatDate(x, tz, p);
  const evs = cal.getEvents(van, tot).slice(0, 400);
  // afspraken die het Planbord zelf in de agenda zette, staan al in de weekagenda (als taak)
  const ids = evs.map(e => e.getId());
  const vanPb = {};
  for (let i = 0; i < ids.length; i += 40) {
    const deel = ids.slice(i, i + 40).map(x => '"' + String(x).replace(/["\\]/g, "") + '"').join(",");
    (pbAdmin("/rest/v1/taken?select=agenda_event_id&agenda_event_id=in.(" + encodeURIComponent(deel) + ")", "get") || []).forEach(r => { vanPb[r.agenda_event_id] = 1; });
  }
  const uit = evs.filter(e => !vanPb[e.getId()]).map(e => {
    const prive = String(e.getVisibility && e.getVisibility()) === "PRIVATE"; const hd = e.isAllDayEvent();
    const s = hd ? e.getAllDayStartDate() : e.getStartTime(), t = hd ? e.getAllDayEndDate() : e.getEndTime();
    return { id: e.getId(), titel: prive ? "Bezet" : String(e.getTitle() || "").slice(0, 200), plaats: prive ? "" : String(e.getLocation() || "").slice(0, 200),
      dag: f(s, "yyyy-MM-dd"), van: hd ? null : f(s, "HH:mm"), tot: hd ? null : (f(t, "yyyy-MM-dd") === f(s, "yyyy-MM-dd") ? f(t, "HH:mm") : "23:59"), heledag: hd,
      gasten: e.getGuestList().map(g => String(g.getEmail() || "").toLowerCase()).slice(0, 30), maker: String((e.getCreators() || [])[0] || "").toLowerCase() };
  });
  return { ok: true, items: uit };
}
function agendaStatus(body) {
  caller(body.token, false);
  try { const cal = agendaKalender(); return { ok: true, agenda: cal.getName(), id: cal.getId(), account: scriptAccount() }; }
  catch (e) { return { ok: false, error: agendaFout(e).message }; }
}
function afsIcs(a, weg, organisator, deelnemer) {
  const pad = (n) => ("0" + n).slice(-2);
  const e = (x) => String(x == null ? "" : x).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // regels van max. 75 bytes (UTF-8), nooit midden in een teken
  const vouw = (l) => { const o = []; let cur = "", n = 0; for (const ch of l) { const c = ch.codePointAt(0); const b = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; if (n + b > 74) { o.push(cur); cur = " "; n = 1; } cur += ch; n += b; } o.push(cur); return o.join("\r\n"); };
  const d = String(a.datum).replace(/-/g, ""); const v = String(a.van).slice(0, 5).split(":").map(Number);
  let t = a.tot ? String(a.tot).slice(0, 5).split(":").map(Number) : null;
  if (!t || t[0] * 60 + t[1] <= v[0] * 60 + v[1]) { const m = Math.min(v[0] * 60 + v[1] + 60, 23 * 60 + 59); t = [Math.floor(m / 60), m % 60]; }
  const n = new Date(); const stamp = n.getUTCFullYear() + pad(n.getUTCMonth() + 1) + pad(n.getUTCDate()) + "T" + pad(n.getUTCHours()) + pad(n.getUTCMinutes()) + pad(n.getUTCSeconds()) + "Z";
  const r = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BROS//Planbord//NL", "CALSCALE:GREGORIAN", "METHOD:" + (weg ? "CANCEL" : "PUBLISH"),
    "BEGIN:VTIMEZONE", "TZID:Europe/Brussels", "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE",
    "BEGIN:VEVENT", "UID:taak-" + a.id + "@bros.be", "DTSTAMP:" + stamp, "SEQUENCE:" + (a.seq || 0),
    "DTSTART;TZID=Europe/Brussels:" + d + "T" + pad(v[0]) + pad(v[1]) + "00", "DTEND;TZID=Europe/Brussels:" + d + "T" + pad(t[0]) + pad(t[1]) + "00",
    "SUMMARY:" + e(a.titel), "LOCATION:" + e(a.adres), "DESCRIPTION:" + e(a.omschrijving), "STATUS:" + (weg ? "CANCELLED" : "CONFIRMED"),
    ...(organisator ? ["ORGANIZER;CN=BROS:mailto:" + organisator] : []), ...(deelnemer ? ["ATTENDEE;CN=\"" + String(deelnemer.naam || deelnemer.email).replace(/["\r\n]/g, "") + "\":mailto:" + deelnemer.email] : []), "END:VEVENT", "END:VCALENDAR"];
  return r.map(vouw).join("\r\n") + "\r\n";
}
function afspraakSync(body) {
  caller(body.token, false);
  const id = uuid(body.id);
  if (!quotum("afs:" + id, 30, 3600)) return { ok: false, error: "Deze afspraak werd het voorbije uur al heel vaak bijgewerkt; probeer het later opnieuw." };
  // één tegelijk: twee snelle bewaringen na elkaar mogen geen dubbel agenda-item of dubbele mails geven
  // 1.48: een eigen slot (UserLock — het script draait altijd als hetzelfde account) i.p.v. het scriptslot, zodat quotum()/eenmalig() van andere acties (codes, goedkeuringen) niet moeten wachten
  const lock = LockService.getUserLock(); if (!lock.tryLock(30000)) return { ok: false, error: "Het Drive-script is bezig; probeer het zo opnieuw." };
  try { return afspraakSyncIn(body, id); } finally { lock.releaseLock(); }
}
/** 1.74.1: de Google Calendar-API rechtstreeks, altijd met sendUpdates=none — zo krijgt NIEMAND een uitnodigings-,
 *  wijzigings- of annuleringsmail. (CalendarApp.addGuest stuurt wel uitnodigingen; dat gebruiken we dus niet meer.) */
function agendaRest(cal, ev, methode, body) {
  const url = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(cal.getId()) + "/events/" + encodeURIComponent(String(ev.getId()).replace(/@google\.com$/, "")) + "?sendUpdates=none";
  const opt = { method: methode, headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body) { opt.contentType = "application/json"; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(url, opt); const c = r.getResponseCode(); const t = r.getContentText() || "";
  if (methode === "delete" && (c === 404 || c === 410)) return {};
  if (c >= 300) { const e = new Error("Google Agenda (" + c + "): " + t.slice(0, 200)); e.code = c; e.nietAan = /accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED/i.test(t); throw e; }
  return t ? JSON.parse(t) : {};
}
/** gasten = de mensen van BROS die meegaan (verantwoordelijke + afspraak_team). Enkel e-mailadressen van BROS-profielen worden
 *  toegevoegd of weggehaald; andere gasten (zelf toegevoegd in Google Agenda) en de eigenaar van de agenda blijven ongemoeid. */
function afsGasten(huidig, cal, team) {
  const eigen = String(cal.getId() || "").toLowerCase(); const geldig = (m) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m);
  const wil = team.filter(r => r.active !== false).map(r => String(r.email || "").trim().toLowerCase()).filter((m, i, a) => geldig(m) && m !== eigen && a.indexOf(m) === i);
  const alle = (pbAdmin("/rest/v1/profiles?role=in.(beheer,medewerker)&select=email", "get") || []).map(r => String(r.email || "").trim().toLowerCase()).filter(Boolean);
  const blijf = (huidig || []).filter(x => { const m = String(x.email || "").toLowerCase(); return x.self || x.organizer || m === eigen || alle.indexOf(m) < 0 || wil.indexOf(m) >= 0; });
  wil.forEach(m => { if (!blijf.some(x => String(x.email || "").toLowerCase() === m)) blijf.push({ email: m }); });
  return blijf;
}
function afspraakSyncIn(body, id) {
  const t = (pbAdmin("/rest/v1/taken?id=eq." + id + "&select=*", "get") || [])[0];
  if (!t) return { ok: false, error: "Taak niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + t.project_id + "&select=nummer,klant,naam", "get") || [])[0] || {};
  const actief = !body.weg && !!t.afspraak && !!t.start && !!t.afspraak_van;
  const onderwerpRuw = String(t.afspraak_onderwerp || "").trim() || t.titel;
  // 1.48.2: begint het onderwerp al met initialen ("PB/ …", "PB + NDK/ …"): die gebruiken in de agendatitel, en ze weglaten in de mail aan de klant
  const voor = String(onderwerpRuw).match(/^\s*([A-Z]{1,4}(?:\s*\+\s*[A-Z]{1,4})*)\s*\/\s*/);
  const onderwerp = voor ? String(onderwerpRuw).slice(voor[0].length).trim() || onderwerpRuw : onderwerpRuw;
  const prof = t.assignee ? ((pbAdmin("/rest/v1/profiles?id=eq." + t.assignee + "&select=name,initials,email", "get") || [])[0] || null) : null;
  // 1.74 (script 067): ook mee van BROS (afspraak_team) — initialen in de titel, als gast op het agenda-item, namen in de mail
  const teamIds = [t.assignee].concat(t.afspraak_team || []).filter((x, i, a) => x && UUID_RE.test(String(x)) && a.indexOf(x) === i);
  const teamRij = teamIds.length ? (pbAdmin("/rest/v1/profiles?id=in.(" + teamIds.join(",") + ")&select=id,name,initials,email,role,active", "get") || []) : [];
  const team = teamIds.map(id => teamRij.find(r => r.id === id)).filter(r => r && (r.role === "beheer" || r.role === "medewerker"));
  const iniVan = (r) => String(r.initials || String(r.name || "").slice(0, 2)).toUpperCase();
  const ini = team.length ? team.map(iniVan).join(" + ") : prof ? iniVan(prof) : "BROS";
  const teamNamen = team.map(r => r.name).filter(Boolean);
  const namenTxt = (en) => teamNamen.length <= 1 ? (teamNamen[0] || "") : teamNamen.slice(0, -1).join(", ") + (en ? " and " : " en ") + teamNamen[teamNamen.length - 1];
  const ids = (t.afspraak_contacten || []).filter(x => UUID_RE.test(String(x)));
  const cs = ids.length ? (pbAdmin("/rest/v1/contacten?id=in.(" + ids.join(",") + ")&select=id,naam,contactpersoon,email,taal,actief", "get") || []) : [];
  const van = String(t.afspraak_van || "").slice(0, 5), tot = t.afspraak_tot ? String(t.afspraak_tot).slice(0, 5) : "";
  const res = { ok: true, agenda: "", gemaild: [], geannuleerd: [] };
  const patch = {};
  // ---- 1. Google Agenda van brosburo
  const wilAgenda = actief && t.afspraak_agenda !== false;
  try {   // agendafouten (bv. nog geen toestemming: agendaMachtiging()) mogen de mails niet tegenhouden
  const cal = wilAgenda || t.agenda_event_id ? agendaKalender() : null;
  let ev = null; if (cal && t.agenda_event_id) { try { ev = cal.getEventById(t.agenda_event_id); } catch (e) { ev = null; } }
  if (wilAgenda) {
    const begin = Utilities.parseDate(t.start + " " + van, "Europe/Brussels", "yyyy-MM-dd HH:mm");
    let einde = tot ? Utilities.parseDate(t.start + " " + tot, "Europe/Brussels", "yyyy-MM-dd HH:mm") : new Date(begin.getTime() + 3600000);
    if (einde <= begin) einde = new Date(begin.getTime() + 3600000);
    const titel = (voor ? voor[1].replace(/\s*\+\s*/g, " + ") : ini) + "/" + (p.klant || "") + ", " + onderwerp;   // "PB/Klant, onderwerp" (of "PB + NDK/…")
    const besch = [(p.nummer ? p.nummer + " · " : "") + (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : ""),
      teamNamen.length ? "BROS: " + teamNamen.join(", ") : prof ? "BROS: " + prof.name : "", cs.length ? "Deelnemers: " + cs.map(c => c.naam).join(", ") : "", t.notitie ? "Notitie: " + t.notitie : "", "(Aangemaakt vanuit het BROS Planbord — wijzig de afspraak in het Planbord, niet hier.)"].filter(Boolean).join("\n");
    const nieuw = !ev;
    if (nieuw) { ev = cal.createEvent(titel, begin, einde, { location: t.afspraak_adres || "", description: besch }); res.agenda = "gezet"; } else res.agenda = "gewijzigd";   // nieuw item: nog zonder gasten → geen mail
    if (ev.getId() !== t.agenda_event_id) pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", { agenda_event_id: ev.getId() });   // meteen bewaren (geen dubbel item als iets hierna misloopt)
    // 1.74.1: de mensen van BROS als gast (zo staat de afspraak in hun eigen agenda) — via de Calendar-API met sendUpdates=none: geen mails
    try {
      const huidig = agendaRest(cal, ev, "get");
      const gasten = afsGasten(huidig.attendees || [], cal, team);
      agendaRest(cal, ev, "patch", { summary: titel, location: t.afspraak_adres || "", description: besch, attendees: gasten,
        start: { dateTime: begin.toISOString(), timeZone: "Europe/Brussels" }, end: { dateTime: einde.toISOString(), timeZone: "Europe/Brussels" } });
      res.gasten = gasten.map(x => x.email);
    } catch (e) {
      console.error("agenda-API: " + e);
      // zonder Calendar-API: titel en tijd via CalendarApp, maar enkel als er geen gasten op staan (anders zou Google hen mailen)
      if (!nieuw && !ev.getGuestList().length) { ev.setTitle(titel); ev.setTime(begin, einde); ev.setLocation(t.afspraak_adres || ""); ev.setDescription(besch); }
      res.waarschuwing = e.nietAan ? "De collega's staan nog niet in hun eigen agenda: zet in de scripteditor bij Services (+) de Google Calendar API aan en bewaar de afspraak opnieuw."
        : "De collega's konden niet op het agenda-item gezet worden: " + String(e.message || e).slice(0, 150);
    }
  } else if (ev || t.agenda_event_id) {
    if (ev) { try { if (ev.getGuestList().length) agendaRest(cal, ev, "delete"); else ev.deleteEvent(); } catch (e) { try { ev.deleteEvent(); } catch (x) { } } res.agenda = "verwijderd"; }   // 1.74.1: met gasten via de API, zonder annuleringsmail
    patch.agenda_event_id = null;
  }
  } catch (e) { console.error("agenda: " + e); const f = agendaFout(e); res.agendaFout = true; res.waarschuwing = "Niet in de Google Agenda gezet: " + (f.message.indexOf(AFS_MACHTIGING) === 0 ? f.message : String(f.message).slice(0, 200)); }
  // ---- 2. mails aan de deelnemers
  const vorig = t.afspraak_mail || {}; const vorigAan = (vorig.aan || []).map(String);
  const mailen = t.afspraak_mailen !== false && t.start >= Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd");
  const ontvangers = actief ? cs.filter(c => c.actief !== false && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || "").trim())) : [];
  const aan = ontvangers.map(c => String(c.email).trim().toLowerCase());
  const hash = actief ? JSON.stringify([t.start, van, tot, t.afspraak_adres || "", onderwerpRuw]) : "";   // ruw: bestaande afspraken worden niet opnieuw gemaild
  let seq = Number(vorig.seq) || 0; const gewijzigd = !!vorig.hash && hash !== vorig.hash;
  const datumTxt = (en) => { const d = Utilities.parseDate(t.start + " 12:00", "Europe/Brussels", "yyyy-MM-dd HH:mm"); const dagen = en ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] : ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"]; return dagen[Number(Utilities.formatDate(d, "Europe/Brussels", "u")) % 7] + " " + Utilities.formatDate(d, "Europe/Brussels", "dd/MM/yyyy") + ", " + van + (tot ? "–" + tot : ""); };
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + inner + "</div>";
  const stuur = (c, weg, nieuwsoort) => {
    const en = String(c.taal || "") === "en"; const naam = c.contactpersoon || c.naam;
    const a = { id: t.id, seq: seq, datum: t.start, van: van, tot: tot, adres: t.afspraak_adres || "", titel: "BROS: " + onderwerp,
      omschrijving: (en ? "Appointment with " : "Afspraak met ") + (teamNamen.length ? namenTxt(en) + " (BROS)" : prof ? prof.name + " (BROS)" : "BROS") + "\n" + (en ? "Questions? info@bros.be" : "Vragen? info@bros.be") };
    const ics = Utilities.newBlob(afsIcs(a, weg, PORTAAL.VAN, weg ? { naam: naam, email: String(c.email).trim() } : null), "text/calendar; charset=utf-8; method=" + (weg ? "CANCEL" : "PUBLISH"), weg ? "annulering-bros.ics" : "afspraak-bros.ics");
    const kop = weg ? (en ? "Cancelled: appointment with BROS" : "Geannuleerd: afspraak met BROS") : nieuwsoort === "gewijzigd" ? (en ? "Changed appointment with BROS" : "Gewijzigde afspraak met BROS") : (en ? "Appointment with BROS" : "Afspraak met BROS");
    const onderwerpMail = kop + ": " + onderwerp + " — " + datumTxt(en);
    const tekst = (en ? "Dear " : "Beste ") + naam + ",\n\n" + (weg ? (en ? "The following appointment has been cancelled:" : "Deze afspraak gaat niet door:") : (en ? "Here are the details of your appointment with BROS:" : "Hierbij de gegevens van je afspraak met BROS:"))
      + "\n\n" + onderwerp + "\n" + datumTxt(en) + "\n" + (t.afspraak_adres || "") + "\n\n" + (weg ? (en ? "If it is in your calendar, you can remove it.\n\n" : "Staat ze in je agenda, dan kan je ze verwijderen.\n\n") : (en ? "The attachment adds it to your calendar. You can also find it in your BROS portal." : "Met de bijlage zet je ze in je agenda. Je vindt ze ook in je BROS-portaal.") + "\n\n") + (prof ? prof.name + " — " : "") + "BROS";
    const html = wrap("<p>" + (en ? "Dear " : "Beste ") + H(naam) + ",</p><p>" + (weg ? (en ? "The following appointment has been <b>cancelled</b>:" : "Deze afspraak gaat <b>niet door</b>:") : nieuwsoort === "gewijzigd" ? (en ? "Your appointment with BROS has <b>changed</b>:" : "Je afspraak met BROS is <b>gewijzigd</b>:") : (en ? "Here are the details of your appointment with BROS:" : "Hierbij de gegevens van je afspraak met BROS:")) + "</p>"
      + "<table style=\"border-collapse:collapse;margin:12px 0\"><tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + (en ? "What" : "Wat") + "</td><td style=\"padding:4px 0\"><b>" + H(onderwerp) + "</b></td></tr><tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + (en ? "When" : "Wanneer") + "</td><td style=\"padding:4px 0\">" + H(datumTxt(en)) + "</td></tr><tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + (en ? "Where" : "Waar") + "</td><td style=\"padding:4px 0\">" + H(t.afspraak_adres || "") + "</td></tr>" + (prof ? "<tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + (en ? "With" : "Met") + "</td><td style=\"padding:4px 0\">" + H(prof.name) + "</td></tr>" : "") + "</table>"
      + (weg ? "<p>" + (en ? "If it is in your calendar, you can remove it." : "Staat ze in je agenda, dan kan je ze verwijderen.") + "</p>" : "<p>" + (en ? "Open the attachment to add it to your calendar. You can also find it in your BROS portal." : "Open de bijlage om de afspraak in je agenda te zetten. Je vindt ze ook in je BROS-portaal.") + "</p>") + "<p>" + (prof ? H(prof.name) + " — " : "") + "BROS</p>");
    const opt = { htmlBody: html, name: PORTAAL.AFZENDER, attachments: [ics] };
    if (PORTAAL.VAN) { const al = GmailApp.getAliases(); if (al.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; else opt.replyTo = PORTAAL.VAN; }
    GmailApp.sendEmail(String(c.email).trim(), onderwerpMail.replace(/[\r\n]+/g, " ").slice(0, 240), tekst, opt);
  };
  if (mailen) try {
    const weg = vorigAan.filter(m => aan.indexOf(m) < 0);
    if (weg.length && vorig.hash) {
      const wie = vorig.wie || {}; seq += 1;
      weg.forEach(m => { const w = wie[m] || {}; try { stuur({ naam: w.naam || "", taal: w.taal || "", email: m }, true); res.geannuleerd.push(m); } catch (e) { console.error("annulering " + m + ": " + e); } });
    }
    const naar = ontvangers.filter(c => gewijzigd || vorigAan.indexOf(String(c.email).trim().toLowerCase()) < 0 || !vorig.hash);
    if (naar.length) {
      if (gewijzigd && !weg.length) seq += 1;
      naar.forEach(c => { const m = String(c.email).trim().toLowerCase(); try { stuur(c, false, gewijzigd && vorigAan.indexOf(m) >= 0 ? "gewijzigd" : "nieuw"); res.gemaild.push(m); } catch (e) { console.error("afspraakmail " + m + ": " + e); } });
    }
    const blijft = aan.filter(m => res.gemaild.indexOf(m) >= 0 || vorigAan.indexOf(m) >= 0); const wie = {};
    blijft.forEach(m => { const c = ontvangers.find(x => String(x.email).trim().toLowerCase() === m); if (c) wie[m] = { naam: c.contactpersoon || c.naam, taal: c.taal || "" }; });
    patch.afspraak_mail = actief ? { hash: hash, aan: blijft, seq: seq, wie: wie } : (res.geannuleerd.length || !vorigAan.length ? {} : vorig);
  } finally {
    if (!patch.afspraak_mail && (res.gemaild.length || res.geannuleerd.length)) {   // fout halverwege: bewaren wie al gemaild werd (anders mailt de volgende keer opnieuw)
      const aanNu = vorigAan.filter(m => res.geannuleerd.indexOf(m) < 0).concat(res.gemaild.filter(m => vorigAan.indexOf(m) < 0));
      patch.afspraak_mail = { hash: hash, aan: aanNu, seq: seq, wie: vorig.wie || {} };
    }
  }
  if (Object.keys(patch).length) pbAdmin("/rest/v1/taken?id=eq." + t.id, "patch", patch);
  return res;
}
/* =====================================================================
   Vragen beantwoorden (script 042): BROS antwoordt in het Planbord (voorstel_beantwoord); dit mailt het antwoord
   naar de aannemer (contact van de vraag) of de klant (login van het gesprek met de assistent).
   ===================================================================== */
function antwoordMail(body) {
  const wie = caller(body.token, false);
  const v = (pbAdmin("/rest/v1/taak_voorstellen?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!v || !String(v.bros_antwoord || "").trim()) return { ok: false, error: "Geen antwoord gevonden bij deze vraag." };
  if (!eenmalig("antw:" + v.id + ":" + v.beantwoord_op, 21600)) return { ok: true, naar: "" };   // dit antwoord werd al gemaild
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam,adres", "get") || [])[0] || {};
  let c = null, url = PORTAAL.URL;
  if (v.bron === "aannemer") {
    if (v.contact_id) c = (pbAdmin("/rest/v1/contacten?id=eq." + v.contact_id + "&select=naam,contactpersoon,email,taal", "get") || [])[0] || null;
    url = PORTAAL.URL_AANNEMER;
  } else if (v.bericht_id) {
    const b = (pbAdmin("/rest/v1/assistent_berichten?id=eq." + v.bericht_id + "&select=gesprek_id", "get") || [])[0];
    const g = b ? (pbAdmin("/rest/v1/assistent_gesprekken?id=eq." + b.gesprek_id + "&select=user_id,contact_id", "get") || [])[0] : null;
    if (g) {
      c = (pbAdmin("/rest/v1/contacten?" + (g.contact_id ? "id=eq." + g.contact_id : "user_id=eq." + g.user_id) + "&select=naam,contactpersoon,email,taal&limit=1", "get") || [])[0] || null;
      if (!c || !c.email) { const pr = (pbAdmin("/rest/v1/profiles?id=eq." + g.user_id + "&select=name,email", "get") || [])[0]; if (pr && pr.email) c = { naam: (c && c.naam) || pr.name || "", email: pr.email, taal: c && c.taal }; }
    }
  }
  const email = c && String(c.email || "").trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, naar: "", waarschuwing: "geen e-mailadres gekend — enkel in het portaal" };
  const en = String(c.taal || "") === "en"; const naam = c.contactpersoon || c.naam || "";
  const proj = (p.nummer ? p.nummer + " · " : "") + (v.bron === "aannemer" ? projAan(p) : (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : ""));
  const vraag = String(v.vraag || v.titel || "").trim();
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>" + (en ? "Dear " : "Beste ") + H(naam) + ",</p>"
    + "<p>" + (en ? "Here is our answer to your question" : "Hierbij ons antwoord op je vraag") + (v.bron === "aannemer" && proj ? " (" + H(proj) + ")" : "") + ":</p>"
    + (vraag ? "<p style=\"padding:8px 12px;border-left:3px solid #DAD8D0;color:#767D78;white-space:pre-line\">" + H(vraag.slice(0, 1500)) + "</p>" : "")
    + "<p style=\"white-space:pre-line\">" + H(v.bros_antwoord) + "</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + (en ? "Open your portal" : "Naar je portaal") + "</a></p>"
    + "<p>" + H(wie.name) + " — BROS</p></div>";
  const tekst = (en ? "Dear " : "Beste ") + naam + ",\n\n" + (en ? "Here is our answer to your question:" : "Hierbij ons antwoord op je vraag:") + "\n\n" + (vraag ? "> " + vraag.slice(0, 1500).replace(/\n/g, "\n> ") + "\n\n" : "") + v.bros_antwoord + "\n\n" + url + "\n\n" + wie.name + " — BROS";
  try { portaalMail(email, (en ? "Reply from BROS: " : "Antwoord van BROS: ") + (v.titel || ""), tekst, html); }
  catch (e) { CacheService.getScriptCache().remove("q:1:antw:" + v.id + ":" + v.beantwoord_op); throw e; }   // mislukt: later opnieuw kunnen proberen
  return { ok: true, naar: email };
}
/* =====================================================================
   Werfpunten gemeld door een aannemer (script 043)
   - werfpuntMelding: de aannemer (eigen token) meldt een nieuw punt → mail aan de projectverantwoordelijke (één keer per punt)
   - werfpuntAntwoord: BROS antwoordt (Planbord) → mail aan wie het punt meldde (aannemer of klant)
   ===================================================================== */
function werfpuntMelding(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "aannemer") return { ok: false, error: "Geen toegang." };
  if (!quotum("werfpuntmelding:" + wie.id, 40, 3600)) return { ok: false, error: "Te veel meldingen in korte tijd." };
  const id = uuid(body.id);
  const rij = (pbReq("/rest/v1/aan_vaststellingen?id=eq." + id + "&select=*", "get", null, body.token) || [])[0];
  if (!rij || !rij.door_mij || !rij.te_beoordelen) return { ok: true, overgeslagen: true };
  if (!eenmalig("werfpuntmelding:" + id, 86400)) return { ok: true, al: true };
  const v = (pbAdmin("/rest/v1/vaststellingen?id=eq." + id + "&select=gemeld_door_aannemer", "get") || [])[0] || {};
  const c = v.gemeld_door_aannemer ? (pbAdmin("/rest/v1/contacten?id=eq." + v.gemeld_door_aannemer + "&select=naam,contactpersoon", "get") || [])[0] : null;
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + rij.project_id + "&select=nummer,klant,naam,lead", "get") || [])[0] || {};
  const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null;
  const naar = (lead && lead.email) || YUKI.REPORT_TO; const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const van = (c && (c.naam + (c.contactpersoon ? " (" + c.contactpersoon + ")" : ""))) || wie.name || "Een aannemer";
  const lijnen = ["V-" + ("00" + (rij.nr || 0)).slice(-3) + " · " + rij.titel + (rij.ruimte ? " (" + rij.ruimte + ")" : ""), rij.omschrijving || "", "Te beoordelen in het Planbord › project › Werf: goedkeuren (en een verantwoordelijke kiezen), antwoorden of niet weerhouden."].filter(Boolean);
  const fotos = (rij.fotos || []).slice(0, 6).filter(f => String(f.url || "").indexOf(YUKI.PLANBORD_URL + "/storage/v1/object/public/werf/") === 0);
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p><b>" + H(van) + "</b> meldde een werfpunt in de werfmodus (" + H(proj) + "):</p><ul>" + lijnen.map(l => "<li style=\"white-space:pre-line\">" + H(l) + "</li>").join("") + "</ul>"
    + fotos.map(f => "<a href=\"" + H(f.url) + "\"><img src=\"" + H(f.url) + "\" width=\"120\" style=\"border-radius:6px;margin:2px\"></a>").join("") + "</div>";
  try { GmailApp.sendEmail(naar, "Werf · " + proj + " · punt gemeld door " + van + ": " + rij.titel, van + " meldde een werfpunt (" + proj + "):\n\n- " + lijnen.join("\n- "), { htmlBody: html, name: "BROS Planbord" }); }
  catch (e) { CacheService.getScriptCache().remove("q:1:werfpuntmelding:" + id); throw e; }
  return { ok: true };
}
function werfpuntAntwoord(body) {
  const wie = caller(body.token, false);
  const v = (pbAdmin("/rest/v1/vaststellingen?id=eq." + uuid(body.id) + "&select=id,nr,titel,omschrijving,status,te_beoordelen,project_id,gemeld_door_aannemer,gemeld_door_klant,bros_antwoord,beantwoord_op", "get") || [])[0];
  if (!v || !String(v.bros_antwoord || "").trim()) return { ok: false, error: "Geen antwoord bij dit punt." };
  const cid = v.gemeld_door_aannemer || v.gemeld_door_klant; if (!cid) return { ok: true, naar: "", waarschuwing: "niemand te mailen (punt van BROS)" };
  const key = "werfpuntantwoord:" + v.id + ":" + v.beantwoord_op;
  if (!eenmalig(key, 21600)) return { ok: true, naar: "" };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + cid + "&select=naam,contactpersoon,email,taal", "get") || [])[0] || {};
  const email = String(c.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, naar: "", waarschuwing: "geen e-mailadres gekend — enkel in het portaal" };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam,adres", "get") || [])[0] || {};
  const aannemer = !!v.gemeld_door_aannemer; const en = String(c.taal || "") === "en"; const naam = c.contactpersoon || c.naam || "";
  const nr = "V-" + ("00" + (v.nr || 0)).slice(-3); const url = aannemer ? PORTAAL.URL_AANNEMER : PORTAAL.URL;
  const stand = v.status === "vervallen" ? (en ? "not retained" : "niet weerhouden") : v.te_beoordelen ? (en ? "still being reviewed" : "nog in beoordeling") : (en ? "accepted" : "opgenomen in de werfopvolging");
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>" + (en ? "Dear " : "Beste ") + H(naam) + ",</p>"
    + "<p>" + (en ? "About the site issue you reported" : "Over het werfpunt dat je meldde") + " — <b>" + H(nr + " " + (v.titel || "")) + "</b>" + (aannemer && (p.nummer || projAan(p)) ? " (" + H((p.nummer ? p.nummer + " · " : "") + projAan(p)) + ")" : "") + ", " + stand + ":</p>"
    + "<p style=\"white-space:pre-line\">" + H(v.bros_antwoord) + "</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + (en ? "Open your portal" : "Naar je portaal") + "</a></p><p>" + H(wie.name) + " — BROS</p></div>";
  const tekst = (en ? "Dear " : "Beste ") + naam + ",\n\n" + (en ? "About the site issue you reported" : "Over het werfpunt dat je meldde") + " — " + nr + " " + (v.titel || "") + ", " + stand + ":\n\n" + v.bros_antwoord + "\n\n" + url + "\n\n" + wie.name + " — BROS";
  try { portaalMail(email, (en ? "Reply from BROS: " : "Antwoord van BROS: ") + nr + " " + (v.titel || ""), tekst, html); }
  catch (e) { CacheService.getScriptCache().remove("q:1:" + key); throw e; }
  return { ok: true, naar: email };
}
/* ---- reacties op werfpunten (script 044): aannemer ⇄ BROS in vaststellingen.opmerking ---- */
const laatsteRegels = (t, n) => String(t || "").split("\n").filter(Boolean).slice(-n);
function werfpuntFeedback(body) {
  const wie = callerAny(body.token);
  if (wie.role !== "aannemer") return { ok: false, error: "Geen toegang." };
  const id = uuid(body.id);
  const rij = (pbReq("/rest/v1/aan_vaststellingen?id=eq." + id + "&select=*", "get", null, body.token) || [])[0];
  if (!rij || rij.aan_mij === false) return { ok: true, overgeslagen: true };
  const laatste = laatsteRegels(rij.opmerking, 1)[0] || "";
  if (!laatste || / · BROS \(/.test(laatste)) return { ok: true, overgeslagen: true };   // enkel als het laatste bericht van de aannemer komt
  if (!quotum("werfpuntfeedback-user:" + wie.id, 20, 3600) || !eenmalig("werfpuntfeedback:" + id + ":" + laatste.slice(0, 120), 86400)) return { ok: true, overgeslagen: true };   // geen herhaalde mails
  const v = (pbAdmin("/rest/v1/vaststellingen?id=eq." + id + "&select=contact_id", "get") || [])[0] || {};
  const c = v.contact_id ? (pbAdmin("/rest/v1/contacten?id=eq." + v.contact_id + "&select=naam,contactpersoon", "get") || [])[0] : null;
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + rij.project_id + "&select=nummer,klant,naam,lead", "get") || [])[0] || {};
  const lead = p.lead ? (pbAdmin("/rest/v1/profiles?id=eq." + p.lead + "&select=name,email", "get") || [])[0] : null;
  const naar = (lead && lead.email) || YUKI.REPORT_TO; const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const van = (c && (c.naam + (c.contactpersoon ? " (" + c.contactpersoon + ")" : ""))) || wie.name || "De aannemer";
  const nr = "V-" + ("00" + (rij.nr || 0)).slice(-3);
  const regels = laatsteRegels(rij.opmerking, 4);
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p><b>" + H(van) + "</b> reageerde op werfpunt <b>" + H(nr + " " + (rij.titel || "")) + "</b> (" + H(proj) + ")" + (rij.status === "opgelost" ? " en meldde het als opgelost" : " — het punt is nog niet opgelost") + ":</p>"
    + "<div style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + H(regels.join("\n")) + "</div>"
    + "<p style=\"color:#767D78\">Antwoorden: Planbord › project › Werf › " + H(nr) + " › Reactie aan de aannemer.</p></div>";
  GmailApp.sendEmail(naar, "Werf · " + proj + " · reactie van " + van + " op " + nr + " " + (rij.titel || ""), van + " reageerde op " + nr + " (" + proj + "):\n\n" + regels.join("\n"), { htmlBody: html, name: "BROS Planbord" });
  return { ok: true };
}
function werfpuntReactie(body) {
  const wie = caller(body.token, false);
  const v = (pbAdmin("/rest/v1/vaststellingen?id=eq." + uuid(body.id) + "&select=id,nr,titel,status,project_id,contact_id,opmerking", "get") || [])[0];
  if (!v) return { ok: false, error: "Werfpunt niet gevonden." };
  if (!v.contact_id) return { ok: true, naar: "", waarschuwing: "niet toegewezen aan een aannemer — niet gemaild" };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + v.contact_id + "&select=naam,contactpersoon,email,soort", "get") || [])[0] || {};
  const email = String(c.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, naar: "", waarschuwing: "geen e-mailadres gekend — enkel in het portaal" };
  if (!quotum("werfpuntreactie:" + v.id, 10, 3600)) return { ok: true, naar: "" };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam,adres", "get") || [])[0] || {};
  const nr = "V-" + ("00" + (v.nr || 0)).slice(-3); const laatste = laatsteRegels(v.opmerking, 1)[0] || "";
  const tekst = laatste.replace(/^\d\d\/\d\d \d\d:\d\d · [^:]*: /, "");
  const url = c.soort === "klant" ? PORTAAL.URL : PORTAAL.URL_AANNEMER;
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + H(c.contactpersoon || c.naam || "") + ",</p>"
    + "<p>BROS reageerde op werfpunt <b>" + H(nr + " " + (v.titel || "")) + "</b>" + (p.nummer || p.klant ? " (" + H((p.nummer ? p.nummer + " · " : "") + (c.soort === "klant" ? (p.klant || "") : projAan(p))) + ")" : "") + ":</p>"
    + "<p style=\"white-space:pre-line\">" + H(tekst) + "</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je portaal</a></p><p>" + H(wie.name) + " — BROS</p></div>";
  portaalMail(email, "Reactie van BROS: " + nr + " " + (v.titel || ""), "Beste " + (c.contactpersoon || c.naam || "") + ",\n\nBROS reageerde op werfpunt " + nr + " " + (v.titel || "") + ":\n\n" + tekst + "\n\n" + url + "\n\n" + wie.name + " — BROS", html);
  return { ok: true, naar: email };
}
/** 1.97 (script 085): een vraag of klacht werd als werfpunt aan een aannemer doorgegeven (Planbord › Voorstellen) → één mail aan hem,
 *  met het punt, de deadline en de knop naar zijn portaal (daar meldt hij het opgelost, met een foto). Enkel een teamlogin. */
function werfpuntDoorgeven(body) {
  const wie = caller(body.token, false);
  const v = (pbAdmin("/rest/v1/vaststellingen?id=eq." + uuid(body.id) + "&select=id,nr,titel,omschrijving,ruimte,deadline,status,project_id,contact_id,prioriteit", "get") || [])[0];
  if (!v) return { ok: false, error: "Werfpunt niet gevonden." };
  if (!v.contact_id || v.status !== "open") return { ok: true, naar: "", waarschuwing: "niet (meer) open bij een aannemer — niet gemaild" };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + v.contact_id + "&select=naam,contactpersoon,email,soort,taal", "get") || [])[0] || {};
  const email = String(c.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, naar: "", waarschuwing: "geen e-mailadres gekend bij de aannemer — enkel in zijn portaal" };
  if (!eenmalig("werfpuntdoorgeven:" + v.id, 21600)) return { ok: true, naar: "" };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam,adres,postcode,gemeente", "get") || [])[0] || {};
  const nr = "V-" + ("00" + (v.nr || 0)).slice(-3); const naam = c.contactpersoon || c.naam || "";
  const werf = [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(x => String(x || "").trim()).join(", ");
  const regels = [["Werfpunt", nr + " · " + (v.titel || "")], ["Werf", (p.nummer ? p.nummer + " · " : "") + (werf || projAan(p))], v.ruimte ? ["Ruimte", v.ruimte] : null,
    v.deadline ? ["Op te lossen tegen", nsDatum(v.deadline)] : null, v.prioriteit === "hoog" ? ["Prioriteit", "dringend"] : null].filter(Boolean);
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + H(naam) + ",</p>"
    + "<p>BROS vraagt je dit punt op te lossen:</p><table style=\"border-collapse:collapse;margin:8px 0 12px;font-size:14px\">" + regels.map(r => "<tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + H(r[0]) + "</td><td style=\"padding:4px 0\"><b>" + H(r[1]) + "</b></td></tr>").join("") + "</table>"
    + (v.omschrijving ? "<p style=\"padding:8px 12px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + H(String(v.omschrijving).slice(0, 2000)) + "</p>" : "")
    + "<p>Is het in orde, meld het dan in je portaal als opgelost, met een foto. BROS kijkt het daarna na.</p>"
    + "<p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL_AANNEMER + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Naar je portaal</a></p><p>" + H(wie.name) + " — BROS</p></div>";
  const tekst = "Beste " + naam + ",\n\nBROS vraagt je dit punt op te lossen:\n" + regels.map(r => r[0] + ": " + r[1]).join("\n") + (v.omschrijving ? "\n\n" + String(v.omschrijving).slice(0, 2000) : "")
    + "\n\nIs het in orde, meld het dan in je portaal als opgelost, met een foto:\n" + PORTAAL.URL_AANNEMER + "\n\n" + wie.name + " — BROS";
  try { portaalMail(email, "Werfpunt " + nr + ": " + (v.titel || "") + (p.nummer ? " · " + p.nummer : ""), tekst, html); }
  catch (e) { CacheService.getScriptCache().remove("q:1:werfpuntdoorgeven:" + v.id); throw e; }
  return { ok: true, naar: email };
}
/** Verslag gedeeld met de klant: mail met het verslag en de actiepunten naar de klanten met portaal-toegang. */
function notitieMail(body) {
  const wie = caller(body.token, false);
  const n = (pbAdmin("/rest/v1/notities?id=eq." + encodeURIComponent(String(body.id || "")) + "&select=*", "get") || [])[0];
  if (!n || !n.klant_zichtbaar) return { ok: false, error: "Notitie niet gevonden of niet gedeeld." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + n.project_id + "&select=nummer,klant,naam", "get") || [])[0] || {};
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + n.project_id + "&rol=in.(bouwheer,contactpersoon)&select=contact_id", "get") || [];
  const klanten = pcs.length ? (pbAdmin("/rest/v1/contacten?id=in.(" + pcs.map(x => x.contact_id).join(",") + ")&user_id=not.is.null&select=naam,email", "get") || []).filter(c => c.email) : [];
  const taken = pbAdmin("/rest/v1/taken?notitie_id=eq." + n.id + "&select=id,titel,eind,status,assignee,bundel", "get") || [];
  // 1.63 (script 059): een to-dotaak (één per verantwoordelijke) → haar punten
  const bIds = taken.filter(t => t.bundel).map(t => t.id); const punten = {};
  if (bIds.length) (pbAdmin("/rest/v1/taak_punten?taak_id=in.(" + bIds.join(",") + ")&los_taak_id=is.null&select=taak_id,tekst,klaar,deadline&order=volgorde", "get") || []).forEach(x => (punten[x.taak_id] = punten[x.taak_id] || []).push(x));
  const namen = {}; (pbAdmin("/rest/v1/profiles?select=id,name", "get") || []).forEach(u => namen[u.id] = u.name);
  const SOORT = { vergadering: "Vergadering", werfverslag: "Werfverslag", bespreking: "Bespreking", feedback: "Feedback", notitie: "Notitie" };
  const datum = String(n.datum || "").split("-").reverse().join("/");
  const dmy = (x) => String(x || "").split("-").reverse().join("/");
  const lijst = taken.length ? "<h3 style=\"font-size:15px;margin:18px 0 6px\">Actiepunten</h3><ul style=\"padding-left:18px;margin:0\">" + taken.map(t => t.bundel
      ? "<li><b>" + H(t.assignee && namen[t.assignee] ? namen[t.assignee] : "To do's") + "</b><ul style=\"padding-left:18px;margin:2px 0 6px\">" + (punten[t.id] || []).map(x => "<li>" + (x.klaar ? "✅ " : "") + H(x.tekst) + (x.deadline ? " <span style=\"color:#767D78\">· " + dmy(x.deadline) + "</span>" : "") + "</li>").join("") + "</ul></li>"
      : "<li>" + (t.status === "done" ? "✅ " : "") + String(t.titel).replace(/</g, "&lt;") + (t.assignee && namen[t.assignee] ? " <span style=\"color:#767D78\">· " + H(namen[t.assignee]) + "</span>" : "") + (t.eind ? " <span style=\"color:#767D78\">· " + dmy(t.eind) + "</span>" : "") + "</li>").join("") + "</ul>" : "";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Beste,</p><p>Hierbij het verslag <b>" + String(n.titel || SOORT[n.soort]).replace(/</g, "&lt;") + "</b> (" + (SOORT[n.soort] || n.soort) + " van " + datum + ") voor " + H(p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + H(p.naam) : "") + "." + (n.deelnemers ? "<br><span style=\"color:#767D78\">Aanwezig: " + String(n.deelnemers).replace(/</g, "&lt;") + "</span>" : "") + "</p>"
    + "<div style=\"white-space:pre-line;padding:14px 16px;border:1px solid #DAD8D0;border-radius:10px;background:#F5F4F0\">" + String(n.inhoud || "").replace(/</g, "&lt;") + "</div>" + lijst
    + "<p style=\"margin-top:20px\">Je vindt dit verslag ook terug in je klantenportaal: <a href=\"" + PORTAAL.URL + "\">" + PORTAAL.URL + "</a></p><p>" + H(wie.name) + " — BROS</p></div>";
  const tekst = "Beste,\n\nHierbij het verslag " + (n.titel || "") + " (" + datum + ").\n\n" + (n.inhoud || "") + (taken.length ? "\n\nActiepunten:\n" + taken.map(t => t.bundel ? (punten[t.id] || []).map(x => "- " + x.tekst + (t.assignee && namen[t.assignee] ? " (" + namen[t.assignee] + ")" : "")).join("\n") : "- " + t.titel + (t.assignee && namen[t.assignee] ? " (" + namen[t.assignee] + ")" : "")).filter(Boolean).join("\n") : "") + "\n\nOok in je portaal: " + PORTAAL.URL + "\n\n" + wie.name + " — BROS";
  const naar = []; klanten.forEach(c => { portaalMail(c.email, "Verslag: " + (n.titel || SOORT[n.soort]) + " · " + datum, tekst.replace("Beste,", "Beste " + c.naam + ","), html.replace("Beste,", "Beste " + String(c.naam).replace(/</g, "&lt;") + ",")); naar.push(c.email); });
  return { ok: true, naar: naar };
}
/** 1.91 (script 079): een uitbetaling van een commissie geregistreerd (beheer) → korte mail aan de partner met de stand. Eén keer per uitbetaling. */
function commissieMail(body) {
  const wie = caller(body.token, true);
  const b = (pbAdmin("/rest/v1/commissie_betalingen?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!b) return { ok: false, error: "Uitbetaling niet gevonden." };
  const c = (pbAdmin("/rest/v1/commissies?id=eq." + b.commissie_id + "&select=*", "get") || [])[0];
  if (!c) return { ok: false, error: "Commissie niet gevonden." };
  const k = c.contact_id ? (pbAdmin("/rest/v1/contacten?id=eq." + c.contact_id + "&select=naam,contactpersoon,email,user_id", "get") || [])[0] : null;
  if (!k || !k.email) return { ok: true, naar: [], overgeslagen: "geen e-mailadres" };
  if (!eenmalig("cmbet:" + b.id, 21600)) return { ok: true, al: true, naar: [] };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + c.project_id + "&select=nummer,klant,naam", "get") || [])[0] || {};
  const s = (pbAdmin("/rest/v1/rpc/commissie_stand", "post", { p_id: c.id }) || [])[0] || {};
  let url = "";
  if (k.user_id) { const pr = (pbAdmin("/rest/v1/profiles?id=eq." + k.user_id + "&select=role,active", "get") || [])[0]; if (pr && pr.active !== false) url = pr.role === "klant" ? PORTAAL.URL : pr.role === "aannemer" ? PORTAAL.URL_AANNEMER : ""; }
  const eur = (n) => "€ " + Number(n || 0).toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const d = (x) => String(x || "").slice(0, 10).split("-").reverse().join("/");
  const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const tegoed = Math.max(0, Math.round((Number(s.verschuldigd || 0) - Number(s.uitbetaald || 0)) * 100) / 100);
  const aanhef = "Beste " + (k.contactpersoon || k.naam || "");
  const rijen = [["Voorzien", s.totaal], ["Verdiend (naargelang de klant betaalt)", s.verschuldigd], ["Uitbetaald", s.uitbetaald], ["Nog te goed", tegoed]];
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>" + H(aanhef) + ",</p>"
    + "<p>We betaalden je <b>" + eur(b.bedrag) + "</b> commissie uit voor " + H(proj) + (p.nummer ? " (" + H(p.nummer) + ")" : "") + " op " + d(b.datum) + (b.omschrijving ? " — " + H(b.omschrijving) : "") + ".</p>"
    + "<table style=\"border-collapse:collapse;margin:10px 0 16px\">" + rijen.map(r => "<tr><td style=\"padding:4px 16px 4px 0;color:#767D78\">" + r[0] + "</td><td style=\"padding:4px 0;text-align:right;font-weight:600\">" + eur(r[1]) + "</td></tr>").join("") + "</table>"
    + "<p style=\"color:#767D78;font-size:13px\">Bedragen excl. btw. Het voorziene bedrag kan nog wijzigen door meer- of minwerk.</p>"
    + (url ? "<p>Je volgt je commissie ook in je portaal: <a href=\"" + url + "\">" + url + "</a></p>" : "")
    + "<p>Met vriendelijke groeten,<br>" + H(wie.name) + " — BROS</p></div>";
  const tekst = aanhef + ",\n\nWe betaalden je " + eur(b.bedrag) + " commissie uit voor " + proj + " op " + d(b.datum) + (b.omschrijving ? " — " + b.omschrijving : "") + ".\n\n" + rijen.map(r => r[0] + ": " + eur(r[1])).join("\n")
    + "\n\nBedragen excl. btw." + (url ? "\nJe portaal: " + url : "") + "\n\n" + wie.name + " — BROS";
  portaalMail(k.email, "Uitbetaling commissie · " + proj, tekst, html);
  return { ok: true, naar: [k.email] };
}
/** 1.63 (script 059): een ontwerpronde staat klaar in het portaal → mail aan de bouwheer/contactpersoon met portaaltoegang (één keer per publicatie). */
function ontwerpMail(body) {
  const wie = caller(body.token, false);
  const r = (pbAdmin("/rest/v1/ontwerp_rondes?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!r || r.status === "concept") return { ok: false, error: "Ontwerpronde niet gevonden of nog niet gepubliceerd." };
  if (!eenmalig("ontwerp:" + r.id + ":" + (r.gepubliceerd_op || ""), 21600)) return { ok: true, al: true, naar: [] };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + r.project_id + "&select=nummer,klant,naam", "get") || [])[0] || {};
  const pcs = pbAdmin("/rest/v1/project_contacten?project_id=eq." + r.project_id + "&rol=in.(bouwheer,contactpersoon)&select=contact_id", "get") || [];
  const klanten = pcs.length ? (pbAdmin("/rest/v1/contacten?id=in.(" + pcs.map(x => x.contact_id).join(",") + ")&user_id=not.is.null&select=naam,email,taal", "get") || []).filter(c => c.email) : [];
  const docs = pbAdmin("/rest/v1/ontwerp_documenten?ronde_id=eq." + r.id + "&select=titel,soort,paginas&order=volgorde", "get") || [];
  const vragen = Array.isArray(r.vragen) ? r.vragen : [];
  const d = (s) => String(s || "").slice(0, 10).split("-").reverse().join("/");
  const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const naar = [];
  klanten.forEach(c => {
    const en = c.taal === "en";
    const titel = "V" + r.nummer + (r.titel ? " — " + r.titel : "");
    const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:680px\"><p>" + (en ? "Dear " : "Beste ") + H(c.naam) + ",</p>"
      + "<p>" + (en ? "After our design meeting of " + d(r.datum) + ", design <b>" + H(titel) + "</b> for " + H(proj) + " is ready in your client portal."
                    : "Na ons ontwerpgesprek van " + d(r.datum) + " staat ontwerp <b>" + H(titel) + "</b> voor " + H(proj) + " klaar in je klantenportaal.") + "</p>"
      + (r.verslag ? "<div style=\"white-space:pre-line;padding:14px 16px;border:1px solid #DAD8D0;border-radius:10px;background:#F5F4F0\">" + H(String(r.verslag).slice(0, 1500)) + (String(r.verslag).length > 1500 ? " …" : "") + "</div>" : "")
      + (docs.length ? "<p>" + (en ? "In the portal: " : "In het portaal: ") + docs.map(x => H(x.titel || (en ? "document" : "document"))).join(", ") + ".</p>" : "")
      + (vragen.length ? "<p>" + (en ? "We have " + vragen.length + " question" + (vragen.length === 1 ? "" : "s") + " for you:" : "We hebben " + (vragen.length === 1 ? "een vraag" : vragen.length + " vragen") + " voor je:") + "</p><ul>" + vragen.map(q => "<li>" + H(q.tekst) + "</li>").join("") + "</ul>" : "")
      + "<p>" + (en ? "Tap the design where you want to comment, and send your feedback when you're done" : "Tik op het ontwerp waar je iets wil zeggen en verstuur je feedback als je klaar bent") + (r.feedback_tot ? (en ? " — preferably by " : " — graag vóór ") + d(r.feedback_tot) : "") + ".</p>"
      + "<p><a href=\"" + PORTAAL.URL + "\" style=\"display:inline-block;background:#1D1D1F;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none\">" + (en ? "View the design" : "Bekijk het ontwerp") + "</a></p><p>" + H(wie.name) + " — BROS</p></div>";
    const tekst = (en ? "Dear " : "Beste ") + c.naam + ",\n\n" + (en ? "Design " + titel + " for " + proj + " is ready in your client portal: " : "Ontwerp " + titel + " voor " + proj + " staat klaar in je klantenportaal: ") + PORTAAL.URL + "\n\n" + (r.verslag || "") + "\n\n" + wie.name + " — BROS";
    portaalMail(c.email, (en ? "New design ready: " : "Nieuw ontwerp klaar: ") + titel + " · " + proj, tekst, html); naar.push(c.email);
  });
  return { ok: true, naar: naar };
}
/** Werfverslag (pdf gemaakt in het Planbord, in de Supabase-bucket 'werf'): mailen naar aannemers/klant als bijlage, optioneel kopie in de Drive-map Werfcontrole. */
function werfverslagMail(body) {
  const wie = caller(body.token, false);
  const w = (pbAdmin("/rest/v1/werfverslagen?id=eq." + encodeURIComponent(String(body.id || "")) + "&select=*", "get") || [])[0];
  if (!w) return { ok: false, error: "Werfverslag niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + w.project_id + "&select=nummer,klant,naam,adres,gemeente", "get") || [])[0] || {};
  if (String(w.pdf_url || "").indexOf(YUKI.PLANBORD_URL + "/storage/v1/object/public/werf/") !== 0) return { ok: false, error: "Pdf staat niet in de werf-opslag." };
  const r = UrlFetchApp.fetch(w.pdf_url, { muteHttpExceptions: true }); if (r.getResponseCode() >= 300) throw new Error("Pdf niet gevonden (" + r.getResponseCode() + ").");
  const naam = "Werfverslag " + w.nr + " - " + (p.klant || "") + " - " + String(w.datum || "").split("-").reverse().join("-") + ".pdf";
  const pdf = r.getBlob().setName(naam).setContentType("application/pdf");
  const datum = String(w.datum || "").split("-").reverse().join("/"); const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const aan = (body.aan || []).map(e => String(e).trim()).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  const bericht = String(w.bericht || "").trim();
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Beste,</p>"
    + (bericht ? "<p style=\"white-space:pre-line\">" + bericht.replace(/</g, "&lt;") + "</p>" : "<p>In bijlage het werfverslag " + w.nr + " van " + datum + " voor <b>" + proj.replace(/</g, "&lt;") + "</b>" + (p.adres ? " (" + H(p.adres) + (p.gemeente ? ", " + H(p.gemeente) : "") + ")" : "") + ".</p>")
    + "<p>Het verslag bevat " + w.punten + " vaststelling" + (w.punten === 1 ? "" : "en") + " met foto's, verantwoordelijke en uiterste datum, en de plannen met de locatie van elk punt. Gelieve de open punten die aan jou toegewezen zijn tegen de vermelde datum in orde te brengen en ons te verwittigen zodra dat gebeurd is.</p>"
    + (w.klant_zichtbaar ? "<p>Als klant vind je dit verslag ook terug in je portaal: <a href=\"" + PORTAAL.URL + "\">" + PORTAAL.URL + "</a></p>" : "")
    + "<p>" + H(wie.name) + " — BROS</p></div>";
  const tekst = "Beste,\n\n" + (bericht || "In bijlage het werfverslag " + w.nr + " van " + datum + " voor " + proj + ".") + "\n\nHet verslag bevat " + w.punten + " vaststellingen met foto's, verantwoordelijke en uiterste datum, en de plannen met de locatie van elk punt.\n\n" + wie.name + " — BROS";
  const naar = [];
  aan.forEach(e => { const opt = { htmlBody: html, name: PORTAAL.AFZENDER, attachments: [pdf] }; if (PORTAAL.VAN) { const al = GmailApp.getAliases(); if (al.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; else opt.replyTo = PORTAAL.VAN; } GmailApp.sendEmail(e, "Werfverslag " + w.nr + " · " + proj + " · " + datum, tekst, opt); naar.push(e); });
  let driveUrl = "";
  if (body.drive && body.folderId) { try { onderProjecten(String(body.folderId)); const folder = subfolder(DriveApp.getFolderById(String(body.folderId)), "Werfcontrole"); let n = naam, k = 2; while (folder.getFilesByName(n).hasNext()) n = naam.replace(/\.pdf$/, " (" + (k++) + ").pdf"); const f = folder.createFile(pdf.copyBlob().setName(n)); driveUrl = f.getUrl(); } catch (e) { Logger.log("Drive-kopie mislukt: " + e); } }
  const patch = { aan: naar }; if (naar.length) patch.verzonden_op = new Date().toISOString(); if (driveUrl) patch.drive_url = driveUrl;
  pbAdmin("/rest/v1/werfverslagen?id=eq." + w.id, "patch", patch);
  return { ok: true, naar: naar, drive_url: driveUrl };
}
/** Taakvoorstel van de AI-assistent: mail naar de voorgestelde verantwoordelijke, beheer in kopie. */
function assistentMail(body) {
  const v = (pbAdmin("/rest/v1/taak_voorstellen?id=eq." + encodeURIComponent(String(body.id || "")) + "&select=*", "get") || [])[0];
  if (!v) return { ok: false, error: "Voorstel niet gevonden." };
  if (!quotum("am:" + v.project_id, 8, 86400)) return { ok: true, info: "Al veel meldingen vandaag voor dit project — de vraag staat wel bij Voorstellen." };   // 1.48: mailquotum beschermen
  return voorstelMail(v, null);
}
/** Vraag of melding van een aannemer uit zijn portaal (script 025): de aannemer stuurt zijn token mee; het voorstel moet van hem zijn. */
function voorstelMailAannemer(body) {
  const wie = callerAny(body.token); if (wie.role !== "aannemer") return { ok: false, error: "Geen toegang." };
  if (!quotum("vm-user:" + wie.id, 10, 3600)) return { ok: true };
  const v = (pbAdmin("/rest/v1/taak_voorstellen?id=eq." + uuid(body.id) + "&bron=eq.aannemer&select=*", "get") || [])[0];
  if (!v) return { ok: false, error: "Voorstel niet gevonden." };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + v.contact_id + "&select=id,naam,bedrijf,email,user_id", "get") || [])[0];
  if (!c || c.user_id !== wie.id) return { ok: false, error: "Geen toegang." };
  if (!eenmalig("vm:" + v.id, 3600)) return { ok: true };
  const r = voorstelMail(v, c); return { ok: !!(r && r.ok) };
}
function voorstelMail(v, aannemer) {
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam", "get") || [])[0] || {};
  const profs = pbAdmin("/rest/v1/profiles?select=id,name,email,role,active&active=eq.true", "get") || [];
  const naar = profs.find(x => x.id === v.voorgestelde_user && x.role !== "arbeider"); const beheer = profs.filter(x => x.role === "beheer" && x.email);
  const to = naar && naar.email ? naar.email : (beheer[0] ? beheer[0].email : "");
  if (!to) return { ok: false, error: "Geen e-mailadres voor de verantwoordelijke." };
  const cc = beheer.map(x => x.email).filter(e => e && e !== to).join(",");
  const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const link = PORTAAL.URL.replace(/klant\/?$/, "") + "#voorstellen";
  const esc = H;
  const wieTxt = aannemer ? "De aannemer <b>" + esc(aannemer.naam) + "</b>" + (aannemer.bedrijf && aannemer.bedrijf !== aannemer.naam ? " (" + esc(aannemer.bedrijf) + ")" : "") + " stelt via het aannemersportaal een vraag of melding" : "De assistent in het klantenportaal stelt een taak voor";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Dag " + esc(naar ? naar.name : "team") + ",</p>"
    + "<p>" + wieTxt + " bij <b>" + esc(proj) + "</b>" + (v.urgentie === "hoog" ? " <span style=\"color:#B93A34;font-weight:700\">(hoge urgentie)</span>" : "") + ":</p>"
    + "<div style=\"padding:12px 16px;border:1px solid #DAD8D0;border-radius:10px;background:#F5F4F0\"><b>" + esc(v.titel) + "</b><br><span style=\"color:#767D78\">" + esc(v.onderwerp) + (v.eind ? " · tegen " + String(v.eind).split("-").reverse().join("/") : "") + "</span>" + (v.omschrijving && !aannemer ? "<p style=\"margin:8px 0 0\">" + esc(v.omschrijving) + "</p>" : "") + "</div>"
    + (aannemer ? "<p style=\"margin-top:14px;white-space:pre-line\">" + esc(v.vraag) + "</p>" + (aannemer.email ? "<p style=\"color:#767D78;font-size:13px\">Rechtstreeks antwoorden kan op " + esc(aannemer.email) + "; het antwoord dat je in het Planbord bij 'weigeren' invult, leest hij in zijn portaal.</p>" : "")
        : "<p style=\"margin-top:14px\"><b>Vraag van de klant:</b><br>" + esc(v.vraag) + "</p><p><b>Antwoord van de assistent:</b><br>" + esc(v.antwoord) + "</p>")
    + "<p><a href=\"" + link + "\" style=\"display:inline-block;padding:10px 16px;background:#1D1D1F;color:#fff;border-radius:8px;text-decoration:none\">Voorstel bekijken in het Planbord</a></p><p style=\"color:#767D78;font-size:13px\">Bevestig, pas aan of weiger het voorstel in het Planbord; pas dan wordt het een taak.</p></div>";
  const tekst = (aannemer ? "Aannemer " + aannemer.naam + " stelt een vraag bij " : "De assistent stelt een taak voor bij ") + proj + ": " + v.titel + "\n\n" + v.vraag + (aannemer ? "" : "\nAntwoord: " + v.antwoord) + "\n\nBekijken: " + link;
  const opt = { htmlBody: html, name: PORTAAL.AFZENDER }; if (cc) opt.cc = cc; if (aannemer && aannemer.email) opt.replyTo = aannemer.email;
  if (PORTAAL.VAN && !(aannemer && aannemer.email)) { const al = GmailApp.getAliases(); if (al.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; else opt.replyTo = PORTAAL.VAN; }
  else if (PORTAAL.VAN) { const al = GmailApp.getAliases(); if (al.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; }
  GmailApp.sendEmail(to, (v.urgentie === "hoog" ? "[Dringend] " : "") + (aannemer ? "Vraag van aannemer · " : "Taakvoorstel · ") + proj + " · " + v.titel, tekst, opt);
  return { ok: true, naar: [to].concat(cc ? cc.split(",") : []) };
}
/** Prijsaanvragen (script 025): 'nieuw'/'herinnering' (team → aannemer, met uitnodiging als hij nog geen login heeft), 'ingediend' (aannemer → BROS), 'gekozen' (team → aannemer). */
function prijsaanvraagMail(body) {
  const soort = String(body.soort || "nieuw");
  if (["nieuw", "herinnering", "gekozen", "ingediend", "niet_weerhouden"].indexOf(soort) < 0) return { ok: false, error: "Onbekende soort." };
  // eerst wie er belt (vóór we iets opzoeken): aannemer voor 'ingediend', anders een teamlid (of de automatische herinnering)
  const beller = soort === "ingediend" ? callerAny(body.token) : null;
  if (beller && beller.role !== "aannemer") return { ok: false, error: "Geen toegang." };
  const team = soort !== "ingediend" ? (AUTO_WIE || caller(body.token, false)) : null;
  const a = (pbAdmin("/rest/v1/prijsaanvragen?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!a) return { ok: false, error: "Prijsaanvraag niet gevonden." };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + a.contact_id + "&select=id,naam,bedrijf,contactpersoon,email,user_id", "get") || [])[0];
  if (!c) return { ok: false, error: "Contact niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + a.project_id + "&select=nummer,klant,naam,adres,gemeente,lead", "get") || [])[0] || {};
  // script 037: een kandidaat (niet aan het project gekoppeld) krijgt geen klantnaam, enkel projectnummer en gemeente
  const gekoppeld = soort === "ingediend" || (pbAdmin("/rest/v1/project_contacten?project_id=eq." + a.project_id + "&contact_id=eq." + a.contact_id + "&select=id", "get") || []).length > 0;
  const proj = gekoppeld ? (soort === "ingediend" ? (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "") : projAan(p)) : "project " + (p.nummer || "") + (p.gemeente ? " in " + p.gemeente : "");
  const pv = a.prijsvraag_id ? ((pbAdmin("/rest/v1/prijsvragen?id=eq." + a.prijsvraag_id + "&select=richtprijs_marge,status", "get") || [])[0] || {}) : {};
  const metPrijzen = pv.richtprijs_marge != null;
  const loten = pbAdmin("/rest/v1/loten?nr=in.(" + (a.loten || []).join(",") + ")&select=nr,naam", "get") || [];
  const lotTxt = (a.loten || []).map(n => { const l = loten.find(x => x.nr === n); return l ? n + ". " + l.naam : String(n); }).join(", ") + (a.posten && a.posten.length ? " — " + a.posten.length + " post" + (a.posten.length === 1 ? "" : "en") : "");
  const esc = H;
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\">" + inner + "</div>";
  const knop = (url, txt) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + txt + "</a></p>";
  const dl = a.deadline ? String(a.deadline).split("-").reverse().join("/") : "";
  if (soort === "ingediend") {
    const wie = beller; if (c.user_id !== wie.id) return { ok: false, error: "Geen toegang." };
    if (!eenmalig("pai:" + a.id + ":" + (a.ingediend_op || ""), 3600)) return { ok: true };
    const profs = pbAdmin("/rest/v1/profiles?select=id,name,email,role,active&active=eq.true", "get") || [];
    const maker = profs.find(x => x.id === a.created_by) || profs.find(x => x.id === p.lead); const beheer = profs.filter(x => x.role === "beheer" && x.email);
    const to = maker && maker.email ? maker.email : (beheer[0] ? beheer[0].email : ""); if (!to) return { ok: false, error: "Geen ontvanger." };
    const cc = beheer.map(x => x.email).filter(e => e !== to).join(",");
    const regels = pbAdmin("/rest/v1/prijsaanvraag_regels?aanvraag_id=eq." + a.id + "&eenheidsprijs=not.is.null&select=post_id", "get") || [];
    const link = PORTAAL.URL.replace(/klant\/?$/, "");
    const html = wrap("<p>Dag " + esc(maker ? maker.name : "team") + ",</p><p><b>" + esc(c.naam) + "</b>" + (c.bedrijf && c.bedrijf !== c.naam ? " (" + esc(c.bedrijf) + ")" : "") + " heeft zijn prijsopgave ingediend voor <b>" + esc(proj) + "</b> — " + esc(a.titel || "prijsaanvraag") + " (" + esc(lotTxt) + "): " + regels.length + " posten met prijs.</p>" + (a.opmerking ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + esc(a.opmerking) + "</p>" : "") + knop(link, "Vergelijken in het Planbord") + "<p style=\"color:#767D78;font-size:13px\">Projectfiche › Meetstaat › Prijsvragen › Vergelijken en gunnen: per post de winnaar kiezen; zijn prijs wordt de kostprijs.</p>");
    const opt = { htmlBody: html, name: PORTAAL.AFZENDER }; if (cc) opt.cc = cc; if (c.email) opt.replyTo = c.email;
    GmailApp.sendEmail(to, "Prijsopgave ingediend · " + proj + " · " + c.naam, c.naam + " diende zijn prijzen in voor " + proj + " (" + lotTxt + "). Bekijken: " + link, opt);
    return { ok: true };
  }
  const wie = team;
  if (!c.email) return { ok: false, error: "Dit contact heeft geen e-mailadres." };
  const naam = c.contactpersoon || c.naam; const aanhef = "Beste " + naam;
  const verstreken = !!(a.deadline && a.deadline < Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"));
  let uitgenodigd = false, linkHtml = "", linkTxt = "";
  if (!c.user_id && soort !== "gekozen" && soort !== "niet_weerhouden") {
    const r = portaalLink(String(c.email).trim().toLowerCase(), naam, c.id, "aannemer"); uitgenodigd = !r.bestaand;
    linkHtml = "<p>Je hebt nog geen login voor het aannemersportaal van BROS. Kies eerst je wachtwoord:</p>" + knop(r.link, "Kies je wachtwoord") + "<p style=\"color:#767D78;font-size:13px\">Daarna log je in op <a href=\"" + PORTAAL.URL_AANNEMER + "\">" + PORTAAL.URL_AANNEMER + "</a> met je e-mailadres en wachtwoord. Die link is beperkt geldig; vervallen? Klik op het portaal op \"Wachtwoord vergeten\".</p>";
    linkTxt = "\n\nJe hebt nog geen login: kies eerst je wachtwoord via " + r.link + " en log daarna in op " + PORTAAL.URL_AANNEMER;
  } else { linkHtml = knop(PORTAAL.URL_AANNEMER, "Prijzen invullen in het portaal"); linkTxt = "\n\nInvullen: " + PORTAAL.URL_AANNEMER; }
  let onderwerp, html, tekst;
  if (soort === "gekozen") {
    if (!eenmalig("pag:" + a.id + ":" + Math.floor(Date.now() / 600000), 600)) return { ok: true };
    const gun = a.prijsvraag_id ? (pbAdmin("/rest/v1/prijsvraag_gunningen?aanvraag_id=eq." + a.id + "&select=post_id", "get") || []).length : 0;
    const wat = gun ? "je prijs voor " + gun + " post" + (gun === 1 ? "" : "en") + " uit je prijsopgave" : "je prijsopgave";
    onderwerp = "Je prijzen zijn weerhouden · " + proj;
    html = wrap("<p>" + H(aanhef) + ",</p><p>Goed nieuws: BROS heeft " + esc(wat) + " voor <b>" + esc(proj) + "</b> (" + esc(lotTxt) + ") weerhouden" + (gun ? " — in het portaal staan ze aangeduid met ✓" : "") + ". " + esc(wie.name) + " neemt contact met je op over de verdere afspraken en de planning.</p>" + knop(PORTAAL.URL_AANNEMER, "Naar het aannemersportaal") + "<p>Met vriendelijke groeten,<br>" + esc(wie.name) + " — BROS</p>");
    tekst = aanhef + ",\n\nBROS heeft " + wat + " voor " + proj + " (" + lotTxt + ") weerhouden. " + wie.name + " neemt contact met je op.\n\n" + wie.name + " — BROS";
  } else if (soort === "niet_weerhouden") {
    if (a.status !== "niet_weerhouden") return { ok: false, error: "Deze aanvraag staat niet op 'niet weerhouden'." };
    if (!eenmalig("panw:" + a.id, 86400)) return { ok: true };
    onderwerp = "Je prijsopgave · " + proj;
    html = wrap("<p>" + H(aanhef) + ",</p><p>Bedankt voor je prijsopgave voor <b>" + esc(proj) + "</b> (" + esc(lotTxt) + "). We hebben deze keer voor een andere offerte gekozen. We nemen je graag opnieuw mee bij een volgende prijsvraag.</p><p>Met vriendelijke groeten,<br>" + esc(wie.name) + " — BROS</p>");
    tekst = aanhef + ",\n\nBedankt voor je prijsopgave voor " + proj + " (" + lotTxt + "). We hebben deze keer voor een andere offerte gekozen. We nemen je graag opnieuw mee bij een volgende prijsvraag.\n\n" + wie.name + " — BROS";
  } else {
    const her = soort === "herinnering";
    onderwerp = (her ? "Herinnering: prijsaanvraag" : "Prijsaanvraag") + " · " + proj + (dl ? (her && verstreken ? " · gevraagd tegen " : " · vóór ") + dl : "");
    const herTxt = her ? (verstreken ? "We wachten nog op je prijsopgave voor <b>" + esc(proj) + "</b> (" + esc(lotTxt) + "). De gevraagde datum, <b>" + dl + "</b>, is intussen verstreken — laat ons weten wanneer we je prijzen mogen verwachten, of dat je deze keer niet meedoet, dan plannen wij verder." : "Een korte herinnering: we wachten nog op je prijsopgave voor <b>" + esc(proj) + "</b> (" + esc(lotTxt) + ")" + (dl ? ", graag vóór <b>" + dl + "</b>" : "") + ".")
      + " <b>Staan je prijzen al ingevuld" + (metPrijzen ? " (of ga je akkoord met de prijzen die BROS voorstelt)" : "") + "?</b> Dan ontbreekt enkel nog de bevestiging: open de aanvraag in het portaal en klik op <b>Prijsopgave indienen</b>. Pas dan krijgen wij je prijzen en stoppen deze herinneringen." : "";
    html = wrap("<p>" + H(aanhef) + ",</p>" + (her ? "<p>" + herTxt + "</p>" : "<p>BROS vraagt je een prijsopgave voor <b>" + esc(proj) + "</b>" + (p.adres ? (gekoppeld && proj === String(p.adres).trim() ? (p.gemeente ? " (" + esc(p.gemeente) + ")" : "") : " (" + esc(p.adres) + (p.gemeente ? ", " + esc(p.gemeente) : "") + ")") : "") + ": <b>" + esc(lotTxt) + "</b>." + (dl ? " Graag je prijzen vóór <b>" + dl + "</b>." : "") + "</p>")
      + (a.bericht ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + esc(a.bericht) + "</p>" : "")
      + (metPrijzen ? "<p>In het aannemersportaal zie je de posten met hoeveelheden, eenheden en <b>de prijs die BROS voorstelt</b>; je past aan waar nodig (of vinkt 'niet aangeboden' aan), voegt eventueel je offerte als pdf toe en dient in als alles klopt.</p>"
        : "<p>In het aannemersportaal zie je de posten met hoeveelheden en eenheden; je vult per post je eenheidsprijs (excl. btw) in — of vinkt 'niet aangeboden' aan — met eventueel een opmerking, voegt je offerte als pdf toe als je wil, en dient in als alles klopt.</p>") + linkHtml
      + "<p>Met vriendelijke groeten,<br>" + esc(wie.name) + " — BROS</p>");
    tekst = aanhef + ",\n\n" + (her ? "Herinnering: we wachten nog op je prijsopgave voor " + proj + " (" + lotTxt + ")" + (dl ? (verstreken ? " — de gevraagde datum " + dl + " is verstreken; laat ons weten wanneer we je prijzen mogen verwachten" : " (vóór " + dl + ")") : "") + ". Staan je prijzen al ingevuld? Klik dan in het portaal op 'Prijsopgave indienen' — pas dan krijgen wij ze en stoppen de herinneringen" : "BROS vraagt je een prijsopgave voor " + proj + ": " + lotTxt + (dl ? " (vóór " + dl + ")" : "")) + ".\n" + (a.bericht ? "\n" + a.bericht + "\n" : "") + linkTxt + "\n\n" + wie.name + " — BROS";
  }
  portaalMail(String(c.email).trim(), onderwerp, tekst, html);
  if (soort === "herinnering") { try { pbAdmin("/rest/v1/prijsaanvragen?id=eq." + a.id, "patch", { herinnerd_op: new Date().toISOString(), herinneringen: (Number(a.herinneringen) || 0) + 1 }); } catch (e) { } }
  return { ok: true, naar: c.email, uitgenodigd: uitgenodigd };
}
/* =====================================================================
   Meetstaat met prijzen voor de aannemer (script 032)
   'gedeeld' (beheer → aannemer; met uitnodiging voor het portaal als hij nog geen login heeft),
   'akkoord' / 'tegenvoorstel' (aannemer → wie deelde, beheer in kopie). Identiteit en rol via het login-token.
   ===================================================================== */
function aanPrijsMail(body) {
  const soort = String(body.soort || "");
  if (["gedeeld", "akkoord", "tegenvoorstel"].indexOf(soort) < 0) return { ok: false, error: "Onbekende soort." };
  const aannemerKant = soort !== "gedeeld";
  const beller = aannemerKant ? callerAny(body.token) : caller(body.token, true);
  if (aannemerKant && beller.role !== "aannemer") return { ok: false, error: "Geen toegang." };
  const a = (pbAdmin("/rest/v1/aannemer_meetstaten?id=eq." + uuid(body.id) + "&select=*", "get") || [])[0];
  if (!a) return { ok: false, error: "Meetstaat niet gevonden." };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + a.contact_id + "&select=id,naam,bedrijf,contactpersoon,email,user_id", "get") || [])[0];
  if (!c) return { ok: false, error: "Contact niet gevonden." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + a.project_id + "&select=nummer,klant,naam,adres,gemeente,lead", "get") || [])[0] || {};
  const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
  const regels = a.regels || []; const totaal = regels.reduce((s, r) => { const v = yukiR2((Number(r.prijs) || 0) * (Number(r.hoeveelheid) || 0)); return s + (r.status === "minwerk" ? -Math.abs(v) : v); }, 0);
  const geld = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const esc = H;
  const wrap = (inner) => "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\">" + inner + "</div>";
  const knop = (url, txt) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + txt + "</a></p>";
  if (aannemerKant) {
    if (c.user_id !== beller.id) return { ok: false, error: "Geen toegang." };
    if (a.status !== soort) return { ok: false, error: "De status klopt niet." };
    if (!eenmalig("apm:" + a.id + ":" + a.versie + ":" + soort, 3600)) return { ok: true };
    const profs = pbAdmin("/rest/v1/profiles?select=id,name,email,role,active&active=eq.true", "get") || [];
    const deler = profs.find(x => x.id === a.gedeeld_door) || profs.find(x => x.id === p.lead); const beheer = profs.filter(x => x.role === "beheer" && x.email);
    const to = deler && deler.email ? deler.email : (beheer[0] ? beheer[0].email : ""); if (!to) return { ok: false, error: "Geen ontvanger." };
    const cc = beheer.map(x => x.email).filter(e => e !== to).join(",");
    const reacties = Object.keys(a.reactie || {}).length;
    const link = PORTAAL.URL.replace(/klant\/?$/, "");
    const wat = soort === "akkoord"
      ? "is <b>akkoord</b> met de meetstaat met prijzen (versie " + a.versie + ", totaal " + geld(totaal) + " excl. btw). De prijzen staan nu als kostprijs in de meetstaat; de klantprijzen zijn ongewijzigd."
      : "dient een <b>tegenvoorstel</b> in op de meetstaat met prijzen (versie " + a.versie + "): " + reacties + " post" + (reacties === 1 ? "" : "en") + " met een opmerking of tegenprijs.";
    const html = wrap("<p>Dag " + esc(deler ? deler.name : "team") + ",</p><p><b>" + esc(c.naam) + "</b>" + (c.bedrijf && c.bedrijf !== c.naam ? " (" + esc(c.bedrijf) + ")" : "") + " " + wat + "</p><p>Project: <b>" + esc(proj) + "</b> · beslist door " + esc(a.beslist_naam || c.naam) + "</p>"
      + (a.opmerking ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + esc(a.opmerking) + "</p>" : "")
      + knop(link, "Bekijken in het Planbord") + "<p style=\"color:#767D78;font-size:13px\">Planbord › project › Meetstaat › Meetstaat voor aannemers.</p>");
    const opt = { htmlBody: html, name: PORTAAL.AFZENDER }; if (cc) opt.cc = cc; if (c.email) opt.replyTo = c.email;
    GmailApp.sendEmail(to, (soort === "akkoord" ? "Akkoord meetstaat · " : "Tegenvoorstel meetstaat · ") + proj + " · " + c.naam, c.naam + (soort === "akkoord" ? " is akkoord met de meetstaat met prijzen voor " : " dient een tegenvoorstel in voor ") + proj + ". Bekijken: " + link, opt);
    return { ok: true, naar: to };
  }
  // gedeeld: team → aannemer
  if (!a.gedeeld || a.status !== "gedeeld") return { ok: false, error: "Deze meetstaat is niet gedeeld." };
  if (!c.email) return { ok: false, error: "Dit contact heeft geen e-mailadres." };
  if (!eenmalig("apm:" + a.id + ":" + a.versie + ":gedeeld", 600)) return { ok: true, naar: c.email };
  const naam = c.contactpersoon || c.naam; const aanhef = "Beste " + naam;
  let uitgenodigd = false, linkHtml, linkTxt;
  if (!c.user_id) {
    const r = portaalLink(String(c.email).trim().toLowerCase(), naam, c.id, "aannemer"); uitgenodigd = !r.bestaand;
    linkHtml = "<p>Je hebt nog geen login voor het aannemersportaal van BROS. Kies eerst je wachtwoord:</p>" + knop(r.link, "Kies je wachtwoord") + "<p style=\"color:#767D78;font-size:13px\">Daarna log je in op <a href=\"" + PORTAAL.URL_AANNEMER + "\">" + PORTAAL.URL_AANNEMER + "</a> met je e-mailadres en wachtwoord.</p>";
    linkTxt = "\n\nJe hebt nog geen login: kies eerst je wachtwoord via " + r.link + " en log daarna in op " + PORTAAL.URL_AANNEMER;
  } else { linkHtml = knop(PORTAAL.URL_AANNEMER, "Meetstaat bekijken en goedkeuren"); linkTxt = "\n\nBekijken en goedkeuren: " + PORTAAL.URL_AANNEMER; }
  const nieuw = a.versie > 1 ? "een aangepaste versie (versie " + a.versie + ") van " : "";
  const html = wrap("<p>" + H(aanhef) + ",</p><p>BROS deelt " + nieuw + "de meetstaat met prijzen voor <b>" + esc(projAan(p)) + "</b>" + (p.adres && p.gemeente ? " (" + esc(p.gemeente) + ")" : "") + ": " + regels.length + " posten, samen <b>" + geld(totaal) + "</b> excl. btw.</p>"
    + (a.bericht ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + esc(a.bericht) + "</p>" : "")
    + "<p>In het aannemersportaal (tabblad Meetstaat) zie je per post de hoeveelheid en jouw eenheidsprijs. Je kan per post een opmerking of tegenvoorstel zetten, en daarna akkoord gaan of je tegenvoorstel indienen.</p>" + linkHtml
    + "<p>Met vriendelijke groeten,<br>" + esc(beller.name) + " — BROS</p>");
  const tekst = aanhef + ",\n\nBROS deelt " + nieuw + "de meetstaat met prijzen voor " + projAan(p) + ": " + regels.length + " posten, samen " + geld(totaal) + " excl. btw. Bekijk en keur goed in het aannemersportaal (tabblad Meetstaat)." + linkTxt + "\n\n" + beller.name + " — BROS";
  portaalMail(String(c.email).trim(), (a.versie > 1 ? "Aangepaste meetstaat" : "Meetstaat") + " met prijzen ter goedkeuring · " + projAan(p), tekst, html);
  return { ok: true, naar: c.email, uitgenodigd: uitgenodigd };
}
/* =====================================================================
   Aannemer verwittigen (script 028)
   koppelmail: het Planbord roept dit aan wanneer een partij aan een project gekoppeld wordt (vinkje in het koppelformulier).
   Heeft ze al een login voor het aannemersportaal, dan gaat een korte melding; anders vertrekt meteen de uitnodiging.
   ===================================================================== */
function koppelMail(body) {
  const wie = caller(body.token, false);
  const pc = (pbAdmin("/rest/v1/project_contacten?id=eq." + uuid(body.id) + "&select=id,project_id,contact_id,rol,loten,notitie", "get") || [])[0];
  if (!pc) return { ok: false, error: "Koppeling niet gevonden." };
  if (pc.rol === "bouwheer" || pc.rol === "contactpersoon") return { ok: false, error: "Voor de klant gebruik je 'Portaal-toegang geven'." };
  const c = (pbAdmin("/rest/v1/contacten?id=eq." + pc.contact_id + "&select=id,naam,bedrijf,contactpersoon,email,user_id,soort", "get") || [])[0];
  if (!c) return { ok: false, error: "Contact niet gevonden." };
  if (c.soort === "klant") return { ok: false, error: "Dit contact is een klant." };
  if (!c.email) return { ok: false, error: "Dit contact heeft geen e-mailadres." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + pc.project_id + "&select=nummer,klant,naam,adres,gemeente", "get") || [])[0] || {};
  const proj = projAan(p);
  const loten = (pc.loten || []).length ? (pbAdmin("/rest/v1/loten?nr=in.(" + pc.loten.join(",") + ")&select=nr,naam", "get") || []) : [];
  const lotTxt = (pc.loten || []).map(n => { const l = loten.find(x => x.nr === n); return l ? n + ". " + l.naam : String(n); }).join(", ");
  const esc = H;
  const knop = (url, txt) => "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + txt + "</a></p>";
  const naam = c.contactpersoon || c.naam; const aanhef = "Beste " + naam;
  const waar = p.adres && p.gemeente ? " (" + esc(p.gemeente) + ")" : "";
  const intro = "<p>BROS werkt met je samen op het project <b>" + esc(proj) + "</b>" + waar + (lotTxt ? " voor <b>" + esc(lotTxt) + "</b>" : "") + ".</p>"
    + "<p>In het aannemersportaal vind je vanaf nu per project de werfpunten die aan jou toegewezen zijn (met foto's en plannen), de werfverslagen, de documenten die we delen, de planning en de prijsaanvragen die we je sturen. Werfpunten meld je er als opgelost, met een bewijsfoto.</p>"
    + (pc.notitie ? "<p style=\"padding:10px 14px;border-left:3px solid #DAD8D0;white-space:pre-line\">" + esc(pc.notitie) + "</p>" : "");
  let uitgenodigd = false, html, tekst;
  if (!c.user_id) {
    const r = portaalLink(String(c.email).trim().toLowerCase(), naam, c.id, "aannemer"); uitgenodigd = !r.bestaand;
    html = "<p>" + H(aanhef) + ",</p>" + intro + "<p>Kies eerst je wachtwoord:</p>" + knop(r.link, "Kies je wachtwoord")
      + "<p style=\"color:#767D78;font-size:13px\">Daarna log je altijd in op <a href=\"" + PORTAAL.URL_AANNEMER + "\">" + PORTAAL.URL_AANNEMER + "</a> met je e-mailadres en wachtwoord. Op de werf gebruik je dezelfde login in de werfmodus (" + PORTAAL.URL_AANNEMER.replace(/aannemer\/?$/, "werf/") + "). De link is beperkt geldig; vervallen? Klik op het portaal op \"Wachtwoord vergeten\".</p>";
    tekst = aanhef + ",\n\nBROS werkt met je samen op het project " + proj + (lotTxt ? " voor " + lotTxt : "") + ". In het aannemersportaal vind je de werfpunten, verslagen, documenten, planning en prijsaanvragen van je projecten.\n\nKies eerst je wachtwoord via " + r.link + " en log daarna in op " + PORTAAL.URL_AANNEMER;
  } else {
    html = "<p>" + H(aanhef) + ",</p>" + intro + knop(PORTAAL.URL_AANNEMER, "Naar het aannemersportaal") + "<p style=\"color:#767D78;font-size:13px\">Je logt in met je bestaande e-mailadres en wachtwoord; het project staat in je lijst.</p>";
    tekst = aanhef + ",\n\nBROS werkt met je samen op het project " + proj + (lotTxt ? " voor " + lotTxt : "") + ". Het staat vanaf nu in je aannemersportaal: " + PORTAAL.URL_AANNEMER;
  }
  html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:720px\">" + html + "<p>Met vriendelijke groeten,<br>" + esc(wie.name) + " — BROS</p></div>";
  portaalMail(String(c.email).trim(), "Nieuw project · " + proj + (lotTxt ? " · " + lotTxt : ""), tekst + "\n\n" + wie.name + " — BROS", html);
  try { pbAdmin("/rest/v1/project_contacten?id=eq." + pc.id, "patch", { verwittigd_op: new Date().toISOString() }); } catch (e) { }
  return { ok: true, naar: c.email, uitgenodigd: uitgenodigd };
}
/* =====================================================================
   Prijsaanvragen — automatische wekelijkse herinnering (script 028)
   Loopt mee met de uurlijkse trigger van documentenDigest (digestInstall). Een prijsaanvraag die HERINNERING.DAGEN dagen open staat
   zonder indiening krijgt een herinnering, en daarna elke week opnieuw (op werkdagen, vanaf HERINNERING.VAN_UUR). Na HERINNERING.MAX
   herinneringen stopt het en krijgt de projectlead één mail dat de aannemer niet reageert. Afsluiten of indienen stopt het altijd.
   ===================================================================== */
const HERINNERING = { DAGEN: 7, VAN_UUR: 8, MAX: 4 };
let AUTO_WIE = null;   // afzender voor automatische mails (geen login-token beschikbaar in een trigger)
function prijsaanvraagHerinneringen() {
  const nu = new Date(); const dag = nu.getDay(); if (dag === 0 || dag === 6 || nu.getHours() < HERINNERING.VAN_UUR) return 0;
  let open; try { open = pbAdmin("/rest/v1/prijsaanvragen?status=eq.open&select=id,project_id,contact_id,titel,deadline,created_at,herinnerd_op,herinneringen,created_by,herinnerd_deadline", "get") || []; }
  catch (e) { open = pbAdmin("/rest/v1/prijsaanvragen?status=eq.open&select=id,project_id,contact_id,titel,deadline,created_at,herinnerd_op,herinneringen,created_by", "get") || []; }   // vóór script 037
  const vandaagIso = Utilities.formatDate(nu, "Europe/Brussels", "yyyy-MM-dd"); const binnen2 = Utilities.formatDate(new Date(nu.getTime() + 2 * 86400000), "Europe/Brussels", "yyyy-MM-dd");
  const grens = nu.getTime() - HERINNERING.DAGEN * 86400000; let n = 0;
  const profs = open.length ? (pbAdmin("/rest/v1/profiles?select=id,name,email,role&active=eq.true", "get") || []) : [];
  open.forEach(a => {
    // script 037: één herinnering in de laatste 2 dagen vóór de deadline (niet als de aanvraag pas verstuurd of net herinnerd werd)
    const kortVoor = "herinnerd_deadline" in a && !a.herinnerd_deadline && a.deadline && a.deadline >= vandaagIso && a.deadline <= binnen2 && (Number(a.herinneringen) || 0) < HERINNERING.MAX
      && nu.getTime() - new Date(a.herinnerd_op || a.created_at).getTime() > 2 * 86400000;
    if (kortVoor) {
      const p0 = (pbAdmin("/rest/v1/projecten?id=eq." + a.project_id + "&select=lead", "get") || [])[0] || {};
      const lead0 = profs.find(x => x.id === a.created_by) || profs.find(x => x.id === p0.lead) || profs.find(x => x.role === "beheer");
      AUTO_WIE = { id: lead0 ? lead0.id : null, name: lead0 ? lead0.name : "Het team van BROS", role: "beheer" };
      try { const r = prijsaanvraagMail({ id: a.id, soort: "herinnering" }); if (r && r.ok) { n++; pbAdmin("/rest/v1/prijsaanvragen?id=eq." + a.id, "patch", { herinnerd_deadline: nu.toISOString() }); } }
      catch (e) { Logger.log("Herinnering (deadline) mislukt (" + a.id + "): " + e); }
      AUTO_WIE = null; return;
    }
    const ref = new Date(a.herinnerd_op || a.created_at).getTime(); if (ref > grens) return;
    const p = (pbAdmin("/rest/v1/projecten?id=eq." + a.project_id + "&select=klant,naam,lead", "get") || [])[0] || {};
    const lead = profs.find(x => x.id === a.created_by) || profs.find(x => x.id === p.lead) || profs.find(x => x.role === "beheer");
    if ((Number(a.herinneringen) || 0) >= HERINNERING.MAX) {
      if ((Number(a.herinneringen) || 0) === HERINNERING.MAX) {
        const c = (pbAdmin("/rest/v1/contacten?id=eq." + a.contact_id + "&select=naam,email", "get") || [])[0] || {};
        const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "");
        if (lead && lead.email) portaalMail(lead.email, "Geen reactie op prijsaanvraag · " + proj + " · " + (c.naam || ""), "Dag " + lead.name + ",\n\n" + (c.naam || "De aannemer") + " heeft na " + HERINNERING.MAX + " herinneringen nog geen prijzen ingediend voor " + proj + " (" + (a.titel || "prijsaanvraag") + "). Mogelijk staan de prijzen wel ingevuld maar werd er niet op 'Prijsopgave indienen' geklikt. Het Planbord stuurt geen herinneringen meer; bel hem even, of sluit de aanvraag af (projectfiche › Meetstaat › Prijsaanvragen).\n\nBROS Planbord", "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C\"><p>Dag " + lead.name + ",</p><p><b>" + String(c.naam || "De aannemer").replace(/</g, "&lt;") + "</b> heeft na " + HERINNERING.MAX + " herinneringen nog geen prijzen ingediend voor <b>" + proj.replace(/</g, "&lt;") + "</b> (" + String(a.titel || "prijsaanvraag").replace(/</g, "&lt;") + "). Mogelijk staan de prijzen wel ingevuld maar werd er niet op 'Prijsopgave indienen' geklikt. Het Planbord stuurt geen herinneringen meer; bel hem even, of sluit de aanvraag af (projectfiche › Meetstaat › Prijsaanvragen).</p><p>BROS Planbord</p></div>");
        pbAdmin("/rest/v1/prijsaanvragen?id=eq." + a.id, "patch", { herinneringen: HERINNERING.MAX + 1, herinnerd_op: nu.toISOString() });
      }
      return;
    }
    AUTO_WIE = { id: lead ? lead.id : null, name: lead ? lead.name : "Het team van BROS", role: "beheer" };
    try { const r = prijsaanvraagMail({ id: a.id, soort: "herinnering" }); if (r && r.ok) n++; else Logger.log("Herinnering niet verstuurd (" + a.id + "): " + (r && r.error)); }
    catch (e) { Logger.log("Herinnering mislukt (" + a.id + "): " + e); }
    AUTO_WIE = null;
  });
  Logger.log(n + " herinnering(en) voor prijsaanvragen verstuurd."); return n;
}
/* =====================================================================
   Gedeelde documenten — verzamelmail (script 027)
   documentenDigest() draait elk uur (digestInstall() eenmalig uitvoeren): per project één mail aan de klant(en) en één aan
   de aannemers met de bestanden die sinds de vorige mail gedeeld zijn — pas als er DIGEST.WACHT_MIN minuten niets meer bijkwam,
   zodat een reeks bestanden in één mail belandt. Verstuurt enkel aan contacten met een portaallogin (de link gaat naar het portaal).
   ===================================================================== */
/* =====================================================================
   Onderhoud zonder omkijken (1.48) — loopt mee met de bestaande uurlijkse triggers (yukiSync, documentenDigest)
   - hartslag: elk uur een schrijfactie in Supabase (instellingen.hartslag), zodat een gratis project nooit gepauzeerd wordt
     na een week zonder gebruik (bv. bouwverlof); het Planbord toont beheerders een melding als de hartslag stilvalt.
   - back-up: elke week alle tabellen als .json.gz in Drive (map "BROS Planbord back-ups"), de laatste 12 weken blijven bewaard.
   - bewaking: elke week database- en opslaggebruik (Supabase), Drive/Gmail-opslag en het mailquotum; een mail aan
     YUKI.REPORT_TO enkel als iets boven 80 % zit.
   - zelfherstel: ontbreekt een van de vaste triggers, dan wordt hij opnieuw aangemaakt.
   ===================================================================== */
const ONDERHOUD = { BACKUP_MAP: "BROS Planbord back-ups", BACKUP_WEKEN: 12, DREMPEL: 0.8 };
const BACKUP_TABELLEN = ["profiles", "tarieven", "fasen", "standaardtaken", "projecten", "taken", "uren", "documenten", "instellingen", "loten", "posten", "meetstaat_posten", "meetstaat_prijzen",
  "vorderingen", "vordering_regels", "contacten", "project_contacten", "goedkeuringen", "goedkeuring_tekenaars", "notities", "werfbezoeken", "vaststellingen", "klant_timing", "werfplannen", "werfverslagen",
  "taak_voorstellen", "assistent_gesprekken", "assistent_berichten", "prijsaanvragen", "prijsaanvraag_regels", "prijsvragen", "prijsvraag_gunningen", "tekenplannen", "plan_objecten", "plan_versies", "plan_symbolen",
  "aannemer_meetstaten", "aannemer_meetstaat_posten", "keuzes", "keuze_opties", "meerwerk_aanvragen", "werf_fotos", "werf_updates", "woningdossier",
  "aannemer_facturen", "aannemer_hulp", "betaalherinneringen", "fin_plan", "fin_vaste_kosten", "fin_instellingen",
  "vergaderingen", "verwerkingen", "vergadering_uitvoer", "vergadering_punten", "vergadering_feedback", "verwerker_status", "ms_raming", "document_aannemers", "goedkeuring_aannemers", "naservice_punten", "naservice_gebeurtenissen", "project_arbeiders", "werk_uren", "kastickets", "opleveringen", "oplevering_documenten", "oplevering_log", "vordering_betalingen", "klant_tevredenheid", "werk_dagen", "vennootschappen", "project_lot_vennootschap", "inzet", "afwezigheden", "taak_posten", "urenstaten"];   // 2.1 (script 089) · 1.98 (script 086) · 1.96 (script 084) · 1.95 (script 083) · 1.87 (script 076) · 1.86 (script 075) · 1.85 (script 074) · 1.49 (script 047), 1.50 (048), 1.52 (049), 1.54 (051), 1.55 (052), 1.56 (053)
const BACKUP_OPTIONEEL = ["aannemer_facturen", "aannemer_hulp", "betaalherinneringen", "fin_plan", "fin_vaste_kosten", "fin_instellingen", "vergaderingen", "verwerkingen", "vergadering_uitvoer", "vergadering_punten", "vergadering_feedback", "verwerker_status", "ms_raming", "document_aannemers", "goedkeuring_aannemers", "naservice_punten", "naservice_gebeurtenissen", "project_arbeiders", "werk_uren", "kastickets", "opleveringen", "oplevering_documenten", "oplevering_log", "vordering_betalingen", "klant_tevredenheid", "werk_dagen", "vennootschappen", "project_lot_vennootschap", "inzet", "afwezigheden", "taak_posten", "urenstaten"];   // bestaan pas na script 047/049: ontbreken is dan geen back-upfout
const BACKUP_ORDE = { fasen: "nr", loten: "nr", tarieven: "user_id", instellingen: "key", klant_timing: "project_id,fase_nr", prijsvraag_gunningen: "prijsvraag_id,post_id", meetstaat_prijzen: "post_id", plan_symbolen: "code", verwerker_status: "naam", document_aannemers: "document_id,contact_id", werk_dagen: "user_id,datum", vennootschappen: "code", project_lot_vennootschap: "project_id,lot" };
/* =====================================================================
   2.0 — Dagmail voor het team: elke werkdag vanaf 7 u één mail per teamlid (beheer en medewerker, actief) met wat op
   hem of haar wacht — te laat, vandaag, vragen en klachten, werfpunten te beoordelen, meerwerk, keuzes, prijzen,
   naservice; beheer ook facturen en arbeiders te keuren. Niets → geen mail. Medewerkers krijgen de projectmeldingen
   van de projecten waarvan ze lead zijn. Uitzetten: instellingen 'dagmail' {"aan": false} (Planbord › Instellingen).
   Facturen opvolgen, de back-up- en bewakingsmails en de mails per gebeurtenis blijven zoals ze zijn.
   Voorbeeld zonder te versturen: dagmailProef() — alles naar YUKI.REPORT_TO.
   ===================================================================== */
/* =====================================================================
   2.2 — Inbraakalarm (script 090): elk uur beveiliging_signalen() lezen en één mail sturen bij iets nieuws:
   een nieuw teamaccount, een gewijzigde rol of e-mail, tweestapsverificatie uit- of aangezet, iemand die meer dan 150
   rijen verwijderde (ransomware of een gestolen login die alles wist), veel wachtwoordherstel-aanvragen, aanmelden van
   3+ verschillende plaatsen in 2 uur, een verwijderde tweede stap of een account dat zichzelf aanmaakte.
   Elke melding komt één keer (scripteigenschap BEV_GEMELD). Voorbeeld zonder mail: beveiligingAlarm(null, true).
   ===================================================================== */
function beveiligingAlarm(nu, proef) {
  let r; try { r = pbAdmin("/rest/v1/rpc/beveiliging_signalen", "post", { p_uren: 2 }); } catch (e) { return { overgeslagen: "script 090 ontbreekt" }; }
  if (!r || typeof r !== "object") return { overgeslagen: "geen antwoord" };
  const reg = [];   // [sleutel, tekst]
  (r.log || []).forEach(l => {
    const d = l.detail || {}; const door = l.door ? " — door " + l.door : " — door het systeem of de beheerder in Supabase";
    if (l.soort === "nieuw_teamaccount") reg.push(["log|" + l.ts + "|" + l.wat, "Nieuw teamaccount: " + l.wat + " (rol " + (d.rol || "?") + ")" + door]);
    else if (l.soort === "profiel_gewijzigd") { const w = []; if (d.rol && d.rol[0] !== d.rol[1]) w.push("rol " + d.rol[0] + " → " + d.rol[1]); if (d.actief && d.actief[0] !== d.actief[1]) w.push(d.actief[1] ? "opnieuw actief" : "gedeactiveerd"); if (d.email && d.email[0] !== d.email[1]) w.push("e-mail " + d.email[0] + " → " + d.email[1]);
      if (w.length) reg.push(["log|" + l.ts + "|" + l.wat, "Account " + l.wat + ": " + w.join(", ") + door]); }
    else if (l.soort === "instelling" && l.wat === "mfa") reg.push(["log|" + l.ts + "|mfa", "Tweestapsverificatie voor het team " + (l.detail && l.detail.nieuw && l.detail.nieuw.verplicht ? "verplicht gemaakt" : "NIET MEER verplicht") + door]);
    else if (l.soort === "instelling" && l.wat === "drive") reg.push(["log|" + l.ts + "|drive", "De Drive-koppeling (adres of secret) werd gewijzigd in de instellingen" + door]);
  });
  (r.massa_verwijderd || []).forEach(m => reg.push(["massa|" + m.door + "|" + String(r.sinds || "").slice(0, 13), "MASSAAL VERWIJDERD: " + m.aantal + " rijen in 2 uur door " + m.door + " (" + m.tabellen + "). Was dit bewust? Zo niet: zet die login meteen op inactief en zie backup/HERSTEL.md."]));
  const a = r.auth || {};
  (a.herstel || []).forEach(x => reg.push(["herstel|" + x.wie + "|" + String(r.sinds || "").slice(0, 13), x.aantal + " keer 'wachtwoord vergeten' voor " + x.wie + " in 2 uur."]));
  (a.ip || []).forEach(x => reg.push(["ip|" + x.wie + "|" + String(r.sinds || "").slice(0, 13), x.wie + " meldde zich aan vanaf " + x.ips + " verschillende plaatsen (IP-adressen) in 2 uur."]));
  (a.mfa_weg || []).forEach(x => reg.push(["mfaweg|" + x.wie + "|" + x.ts, "Tweede stap (authenticator) verwijderd voor " + x.wie + "."]));
  (a.aanmelden_zelf || []).forEach(x => reg.push(["zelf|" + x.wie + "|" + x.ts, "Een account maakte zichzelf aan: " + x.wie + ". Dat hoort niet (enkel uitnodigingen) — zet 'Allow new users to sign up' uit in Supabase › Authentication."]));
  const props = PropertiesService.getScriptProperties(); let gemeld = {}; try { gemeld = JSON.parse(props.getProperty("BEV_GEMELD") || "{}") || {}; } catch (e) { gemeld = {}; }
  const nieuw = reg.filter(x => !gemeld[x[0]]);
  const res = { signalen: reg.length, nieuw: nieuw.map(x => x[1]) };
  if (!nieuw.length || proef) return res;
  const txt = "Planbord — beveiligingsmelding\n\nHet Planbord zag de voorbije 2 uur:\n\n" + nieuw.map(x => "- " + x[1]).join("\n")
    + "\n\nWas jij (of een collega) dit? Dan hoef je niets te doen. Zo niet:\n1. Zet de betrokken login op inactief (Planbord › Team, of Supabase › Authentication).\n2. Wijzig het wachtwoord en zet tweestapsverificatie aan.\n3. Bekijk Instellingen › Beveiliging in het Planbord en backup/HERSTEL.md.\n\nElke melding komt één keer.";
  GmailApp.sendEmail(YUKI.REPORT_TO, "Planbord: beveiligingsmelding (" + nieuw.length + ")", txt);
  const nuMs = Date.now(); nieuw.forEach(x => { gemeld[x[0]] = nuMs; });
  Object.keys(gemeld).forEach(k => { if (nuMs - gemeld[k] > 3 * 86400000) delete gemeld[k]; });
  props.setProperty("BEV_GEMELD", JSON.stringify(gemeld).slice(0, 8000));
  return res;
}
const DAGMAIL = { UUR: 7 };
function dagmailProef() { return dagmailTeam(new Date(), true, true); }
function dagmailTeam(nu, forceer, proef) {
  nu = nu || new Date(); const props = PropertiesService.getScriptProperties();
  const dag = Utilities.formatDate(nu, "Europe/Brussels", "yyyy-MM-dd"), wd = Number(Utilities.formatDate(nu, "Europe/Brussels", "u")), uur = Number(Utilities.formatDate(nu, "Europe/Brussels", "H"));
  if (!forceer && (wd > 5 || uur < DAGMAIL.UUR || props.getProperty("DAGMAIL_DAG") === dag)) return { overgeslagen: true };
  let inst = {}; try { const r = pbAdmin("/rest/v1/instellingen?key=eq.dagmail&select=value", "get") || []; inst = (r[0] && r[0].value) || {}; } catch (e) { }
  if (inst.aan === false && !proef) { props.setProperty("DAGMAIL_DAG", dag); return { uit: true }; }
  if (!mailRuimte(6)) return { quotum: true };
  if (!proef) props.setProperty("DAGMAIL_DAG", dag);   // eerst noteren: een fout halverwege geeft geen tweede ronde
  const lees = (pad) => { try { return pbAdmin(pad, "get") || []; } catch (e) { return []; } };
  const team = lees("/rest/v1/profiles?role=in.(beheer,medewerker)&active=eq.true&select=id,name,email,role").filter(u => u.email);
  let open; try { open = pbAdmin("/rest/v1/taken?status=neq.done&select=id,project_id,titel,assignee,start,eind,afspraak,afspraak_van,afspraak_team&limit=5000", "get") || []; }
  catch (e) { open = lees("/rest/v1/taken?status=neq.done&select=id,project_id,titel,assignee,start,eind,afspraak,afspraak_van&limit=5000"); }
  const projecten = lees("/rest/v1/projecten?select=id,nummer,klant,naam,lead,status&limit=3000");
  const pr = {}; projecten.forEach(x => { pr[x.id] = x; });
  const actief = (pid) => pr[pid] && ["offerte", "lopend", "voorlopig", "on_hold"].indexOf(pr[pid].status) >= 0;
  const voorstellen = lees("/rest/v1/taak_voorstellen?status=eq.open&select=project_id,titel,onderwerp,voorgestelde_user");
  const vs = lees("/rest/v1/vaststellingen?status=eq.open&te_beoordelen=eq.true&select=project_id");
  const mw = lees("/rest/v1/meerwerk_aanvragen?status=eq.ingediend&select=project_id");
  const kz = lees("/rest/v1/keuzes?status=eq.gekozen&select=project_id");
  const pa = lees("/rest/v1/prijsaanvragen?status=eq.ingediend&select=project_id");
  const ns = lees("/rest/v1/naservice_punten?status=in.(ontvangen,opgelost)&select=project_id");
  const afb = lees("/rest/v1/aannemer_facturen?status=eq.ontvangen&select=id").length;
  const her = lees("/rest/v1/betaalherinneringen?status=in.(voorgesteld,mislukt)&select=id").length;
  const arb = lees("/rest/v1/werk_uren?status=eq.ingediend&select=id").length + lees("/rest/v1/kastickets?status=eq.ingediend&select=id").length;
  const pn = (pid) => { const x = pr[pid]; return x ? (x.nummer ? x.nummer + " · " : "") + (x.klant || "") : ""; };
  const d = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "";
  const tel = (lijst, mag, woord1, woordN) => { const per = {}; lijst.filter(x => mag(x.project_id)).forEach(x => { per[x.project_id] = (per[x.project_id] || 0) + 1; });
    return Object.keys(per).map(pid => (per[pid] === 1 ? "1 " + woord1 : per[pid] + " " + woordN) + " — " + pn(pid)); };
  const basis = PORTAAL.URL.replace(/klant\/?$/, "");
  const res = { gemaild: [], leeg: [] };
  team.forEach(u => {
    const beheer = u.role === "beheer"; const mag = (pid) => actief(pid) && (beheer || pr[pid].lead === u.id);
    const dagT = (t) => t.afspraak ? (t.start || t.eind) : t.eind;
    const laat = open.filter(t => t.assignee === u.id && t.eind && t.eind < dag && !t.afspraak).sort((a, b) => a.eind.localeCompare(b.eind));
    const vandaag = open.filter(t => (t.assignee === u.id || (t.afspraak_team || []).indexOf(u.id) >= 0) && (dagT(t) === dag || t.start === dag)).sort((a, b) => String(a.afspraak_van || "").localeCompare(String(b.afspraak_van || "")));
    const vragen = voorstellen.filter(v => mag(v.project_id) || v.voorgestelde_user === u.id).map(v => (v.onderwerp === "klacht" ? "Klacht: " : "Vraag: ") + (v.titel || "") + " — " + pn(v.project_id));
    const extern = vragen.concat(tel(vs, mag, "werfpunt te beoordelen", "werfpunten te beoordelen"), tel(mw, mag, "meerwerkaanvraag", "meerwerkaanvragen"), tel(kz, mag, "keuze te bevestigen", "keuzes te bevestigen"),
      tel(pa, mag, "prijs ontvangen", "prijzen ontvangen"), tel(ns, mag, "naservicepunt vraagt actie", "naservicepunten vragen actie"));
    const geld = beheer ? [].concat(her ? [her + (her === 1 ? " betalingsherinnering wacht" : " betalingsherinneringen wachten") + " op je akkoord"] : [], afb ? [afb + (afb === 1 ? " aannemersfactuur" : " aannemersfacturen") + " te behandelen"] : [], arb ? [arb + " uren en uitgaven van arbeiders te keuren"] : []) : [];
    if (!laat.length && !vandaag.length && !extern.length && !geld.length) { res.leeg.push(u.email); return; }
    const naam = String(u.name || "").split(" ")[0];
    const blok = (titel, regels) => regels.length ? "<h3 style=\"font-size:15px;margin:18px 0 4px\">" + titel + "</h3><ul style=\"padding-left:18px;margin:4px 0\">" + regels.map(r => "<li style=\"margin:3px 0\">" + H(r) + "</li>").join("") + "</ul>" : "";
    const rLaat = laat.slice(0, 15).map(t => t.titel + " — " + pn(t.project_id) + " (sinds " + d(t.eind) + ")").concat(laat.length > 15 ? ["en nog " + (laat.length - 15)] : []);
    const rNu = vandaag.slice(0, 15).map(t => (t.afspraak && t.afspraak_van ? String(t.afspraak_van).slice(0, 5) + " " : "") + t.titel + " — " + pn(t.project_id));
    const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1B1E1C;max-width:680px\"><p>Dag " + H(naam) + ",</p><p>Dit wacht vandaag op jou in het Planbord.</p>"
      + blok("Te laat", rLaat) + blok("Vandaag", rNu) + blok("Van klanten en aannemers", extern) + blok("Facturen en arbeiders", geld)
      + "<p style=\"margin:22px 0\"><a href=\"" + basis + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;display:inline-block\">Openen in het Planbord (Vandaag)</a></p>"
      + "<p style=\"color:#767D78;font-size:12px\">Je krijgt deze mail elke werkdag rond 7 u, enkel als er iets op je wacht.</p></div>";
    const sam = [laat.length ? laat.length + " te laat" : "", vandaag.length ? vandaag.length + " vandaag" : "", extern.length + geld.length ? (extern.length + geld.length) + " te behandelen" : ""].filter(Boolean).join(" · ");
    const tekst = html.replace(/<li[^>]*>/g, "- ").replace(/<\/(li|p|h3)>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'") + "\n" + basis;
    if (!mailRuimte(1)) return;
    try { portaalMail(proef ? YUKI.REPORT_TO : u.email, (proef ? "[PROEF voor " + u.email + "] " : "") + "Vandaag in het Planbord: " + sam, tekst, html); res.gemaild.push(u.email); } catch (e) { Logger.log("Dagmail " + u.email + ": " + e); }
  });
  return res;
}
function onderhoud(volledig) {
  const cache = CacheService.getScriptCache();
  if (!cache.get("hartslag")) { cache.put("hartslag", "1", 3000); try { hartslag(); } catch (e) { Logger.log("Hartslag: " + e); } try { triggersHerstellen(); } catch (e) { Logger.log("Triggers: " + e); } }
  if (!volledig) return;   // yukiSync/documentenDigest: enkel de hartslag (hun eigen werk heeft de tijd nodig); back-up en bewaking via onderhoudUur
  try { macminiBackupControle(); } catch (e) { Logger.log("Back-up Mac mini: " + e); }   // 1.92 (script 080): mail als de nachtelijke back-up niet in orde is
  try { opleveringHerinneringen(); } catch (e) { Logger.log("Oplevering herinneringen: " + e); }   // 1.85 (script 074): één herinnering per niet-bevestigd document
  try { uitvoeringenAgendaUur(); } catch (e) { Logger.log("Agenda uitvoeringen: " + e); }   // 1.95 (script 083): taken van de arbeiders → agenda "BROS - uitvoeringen"
  try { werkdagHerinneringen(); } catch (e) { Logger.log("Werkdag herinneringen: " + e); }   // 1.95 (script 083): 20 u — dag nog niet afgesloten
  try { dagmailTeam(); } catch (e) { Logger.log("Dagmail team: " + e); }   // 2.0: elke werkdag rond 7 u één mail per teamlid
  try { beveiligingAlarm(); } catch (e) { Logger.log("Beveiligingsalarm: " + e); }   // 2.2 (script 090): inbraakalarm
  const props = PropertiesService.getScriptProperties(); const nu = Date.now(), WEEK = 7 * 86400000;
  if (nu - Number(props.getProperty("BACKUP_LAATST") || 0) > WEEK) {
    try { const f = backup(); props.setProperty("BACKUP_LAATST", String(nu)); props.setProperty("BACKUP_GEMELD", ""); props.setProperty("BACKUP_FOUTEN", Object.keys(f).length ? JSON.stringify(f).slice(0, 800) : ""); return; }   // bewaking in een volgende run (elk een eigen 6-minutenvenster)
    catch (e) { Logger.log("Back-up: " + e); const fout = String(e).slice(0, 300); if (props.getProperty("BACKUP_FOUTEN") !== fout) props.setProperty("BACKUP_GEMELD", ""); props.setProperty("BACKUP_FOUTEN", fout); props.setProperty("BACKUP_LAATST", String(nu - WEEK + 86400000)); }   // mislukt (bv. Drive vol): morgen opnieuw, en de bewaking hieronder meldt het meteen   // (zelfde fout: geen nieuwe mail)
  }
  if (nu - Number(props.getProperty("GEZONDHEID_LAATST") || 0) > WEEK || (props.getProperty("BACKUP_FOUTEN") && !props.getProperty("BACKUP_GEMELD"))) {
    try { gezondheid(); props.setProperty("GEZONDHEID_LAATST", String(nu)); props.setProperty("BACKUP_GEMELD", props.getProperty("BACKUP_FOUTEN") ? "1" : ""); } catch (e) { Logger.log("Bewaking: " + e); }
  }
}
/* 1.92 (script 080): de nachtelijke back-up op de Mac mini meldt zich in instellingen 'backup_macmini' (backup/bros-backup.sh).
   Mail (één keer per probleem) als er 30 uur geen geslaagde back-up was of als de laatste poging mislukte. Niet geïnstalleerd: niets. */
function macminiBackupControle(nu) {
  nu = nu || Date.now();
  const r = pbAdmin("/rest/v1/instellingen?key=eq.backup_macmini&select=value", "get") || [];
  const b = r[0] && r[0].value; if (!b || !b.laatste_poging) return "";
  const props = PropertiesService.getScriptProperties();
  const okUur = b.laatste_ok ? (nu - new Date(b.laatste_ok).getTime()) / 3600000 : Infinity;
  if (okUur <= 30 && b.ok !== false) { if (props.getProperty("MACMINI_GEMELD")) props.deleteProperty("MACMINI_GEMELD"); return "ok"; }
  const st = (b.info && b.info.stappen) || {};
  const mis = Object.keys(st).filter(k => st[k] && (st[k].status === "fout" || st[k].status === "onvolledig"));
  const sleutel = (b.laatste_ok || "nooit") + "|" + (okUur > 30 ? "stil" : "") + "|" + mis.join(",");
  if (props.getProperty("MACMINI_GEMELD") === sleutel) return "al gemeld";
  const tijd = (t) => Utilities.formatDate(new Date(t), "Europe/Brussels", "dd/MM/yyyy HH:mm");
  const txt = "Planbord — back-up op de Mac mini\n\n" + (b.laatste_ok ? "Laatste geslaagde back-up: " + tijd(b.laatste_ok) : "Nog geen geslaagde back-up.") + "\nLaatste poging: " + tijd(b.laatste_poging) + "\n\n"
    + (mis.length ? "Wat niet lukte:\n" + mis.map(k => "- " + k + ": " + String(st[k].detail || st[k].status).slice(0, 300)).join("\n") + "\n\n" : "")
    + (okUur > 30 ? "De Mac mini heeft sinds meer dan 30 uur geen geslaagde back-up gemeld (uitgeschakeld, geen stroom, SSD los of geen internet?).\n\n" : "")
    + "Wat te doen: backup/LEESMIJ.md in de repository, hoofdstuk 'Als de back-up niet lukt'. Deze mail komt één keer per probleem; in het Planbord staat de stand onder Instellingen › Back-up (Mac mini).";
  GmailApp.sendEmail(YUKI.REPORT_TO, "Planbord: back-up Mac mini niet in orde", txt);
  props.setProperty("MACMINI_GEMELD", sleutel);
  return "gemeld";
}
/* eigen uurtrigger voor het onderhoud — wordt automatisch aangemaakt bij het eerste gebruik van het Planbord na deze versie (doPost) */
function onderhoudUur() { onderhoud(true); }
function onderhoudZeker() {
  const cache = CacheService.getScriptCache(); if (cache.get("onderhoud-trigger")) return;
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "onderhoudUur")) ScriptApp.newTrigger("onderhoudUur").timeBased().everyHours(1).create();
  cache.put("onderhoud-trigger", "1", 21600);
}
function onderhoudInstall() { CacheService.getScriptCache().remove("onderhoud-trigger"); onderhoudZeker(); CacheService.getScriptCache().remove("hartslag"); onderhoud(false); Logger.log("OK — onderhoud draait elk uur (hartslag), back-up en bewaking wekelijks."); }
function hartslag() {
  pbAdmin("/rest/v1/instellingen?on_conflict=key", "post", { key: "hartslag", value: { drive: new Date().toISOString(), versie: "1.63.0" } }, "resolution=merge-duplicates,return=minimal");
}
function triggersHerstellen() {   // enkel triggers die er eerder al waren (nooit iets aanzetten dat BROS zelf niet installeerde)
  const props = PropertiesService.getScriptProperties();
  const er = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  const gezien = (props.getProperty("TRIGGERS_GEZIEN") || "").split(",").filter(Boolean);
  const alle = [...new Set(gezien.concat(er.filter(h => ["yukiSync", "documentenDigest", "weekoverzicht"].indexOf(h) >= 0)))];
  props.setProperty("TRIGGERS_GEZIEN", alle.join(","));
  if (alle.indexOf("yukiSync") >= 0 && er.indexOf("yukiSync") < 0) ScriptApp.newTrigger("yukiSync").timeBased().everyHours(1).create();
  if (alle.indexOf("documentenDigest") >= 0 && er.indexOf("documentenDigest") < 0) ScriptApp.newTrigger("documentenDigest").timeBased().everyHours(1).create();
  if (alle.indexOf("weekoverzicht") >= 0 && er.indexOf("weekoverzicht") < 0) ScriptApp.newTrigger("weekoverzicht").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
}
/* alle rijen van een tabel met de service key (per 1000) */
function pbAdminAll(tabel) {
  let all = []; const orde = BACKUP_ORDE[tabel] || "id";
  for (let off = 0; ; off += 1000) {
    const d = pbAdmin("/rest/v1/" + tabel + "?select=*&order=" + orde + "&limit=1000&offset=" + off, "get") || [];
    all = all.concat(d); if (d.length < 1000) return all;
  }
}
/** Elke week automatisch (via onderhoud); mag ook met de hand uitgevoerd worden. */
function backup() {
  const t0 = Date.now(); const data = { gemaakt: new Date().toISOString(), tabellen: {}, fouten: {} };
  BACKUP_TABELLEN.forEach(t => { if (Date.now() - t0 > 240000) { data.fouten[t] = "tijd op"; return; } try { data.tabellen[t] = pbAdminAll(t); } catch (e) { if (BACKUP_OPTIONEEL.indexOf(t) >= 0 && /does not exist|42P01|PGRST205|schema cache|404/i.test(String(e))) return; data.fouten[t] = String(e).slice(0, 200); } });
  const it = DriveApp.getRootFolder().getFoldersByName(ONDERHOUD.BACKUP_MAP); const map = it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(ONDERHOUD.BACKUP_MAP);
  const naam = "planbord-" + Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd") + ".json.gz";
  map.createFile(Utilities.gzip(Utilities.newBlob(JSON.stringify(data), "application/json", naam.replace(/\.gz$/, "")), naam));
  // oude back-ups (enkel de eigen planbord-*.json.gz in deze map) naar de prullenbak
  const grens = Date.now() - ONDERHOUD.BACKUP_WEKEN * 7 * 86400000; const fs = map.getFiles();
  while (fs.hasNext()) { const f = fs.next(); if (/^planbord-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f.getName()) && f.getDateCreated().getTime() < grens) f.setTrashed(true); }
  Logger.log("Back-up " + naam + ": " + Object.keys(data.tabellen).length + " tabellen" + (Object.keys(data.fouten).length ? ", fouten: " + JSON.stringify(data.fouten) : ""));
  return data.fouten;
}
/** Elke week: gebruik t.o.v. de limieten; mail enkel als iets boven 80 % zit. */
function gezondheid(altijd) {
  const regels = [];
  try { const g = pbAdmin("/rest/v1/rpc/pb_gebruik", "post", {}) || {};   // script 045
    // 1.84.1: limieten van het Supabase Pro-plan (8 GB databank, 100 GB bestandsopslag) — vroeger stonden hier die van het gratis plan
    // (500 MB / 1 GB), waardoor de mail "opslag bijna vol" onterecht kwam. Ander plan? Zet de scripteigenschappen SUPABASE_DB_MB en SUPABASE_OPSLAG_MB.
    const DB = (Number(geheim("SUPABASE_DB_MB")) || 8192) * 1048576, OPSLAG = (Number(geheim("SUPABASE_OPSLAG_MB")) || 102400) * 1048576;
    if (g.db != null) regels.push(["Supabase-database", g.db, DB]); if (g.storage != null) regels.push(["Supabase-opslag (foto's, plannen, pdf's)", g.storage, OPSLAG]); } catch (e) { Logger.log("pb_gebruik: " + e); }
  try { const lim = DriveApp.getStorageLimit(); if (lim > 0) regels.push(["Google-opslag van " + scriptAccount() + " (Drive + Gmail)", DriveApp.getStorageUsed(), lim]); } catch (e) { }
  const mb = (b) => Math.round(b / 1048576) + " MB";
  const te = regels.filter(r => r[1] / r[2] >= ONDERHOUD.DREMPEL);
  let back = ""; try { const f = backupFouten(); if (f) back = f; } catch (e) { }
  Logger.log(regels.map(r => r[0] + ": " + mb(r[1]) + " / " + mb(r[2])).join(" · "));
  if (!te.length && !back && !altijd) return;
  const txt = "Planbord — bewaking\n\n" + regels.map(r => (r[1] / r[2] >= ONDERHOUD.DREMPEL ? "⚠ " : "") + r[0] + ": " + mb(r[1]) + " van " + mb(r[2]) + " (" + Math.round(r[1] / r[2] * 100) + " %)").join("\n")
    + (back ? "\n\nBack-up: " + back : "") + "\n\nWat te doen: oude foto's/plannen opruimen of het plan uitbreiden (Supabase), of oude mails met grote bijlagen verwijderen (Gmail). Deze mail komt hooguit één keer per week (en één keer per nieuwe back-upfout).";
  GmailApp.sendEmail(YUKI.REPORT_TO, "Planbord: " + (te.length ? "opslag bijna vol" : "melding"), txt);
}
function backupFouten() {
  const f = PropertiesService.getScriptProperties().getProperty("BACKUP_FOUTEN") || ""; if (f) return "niet volledig — " + f;
  const it = DriveApp.getRootFolder().getFoldersByName(ONDERHOUD.BACKUP_MAP); if (!it.hasNext()) return "nog geen back-up gemaakt"; return "";
}
const DIGEST = { WACHT_MIN: 45, VAN_UUR: 7, TOT_UUR: 21 };   // niet 's nachts mailen; wat 's avonds gedeeld wordt, gaat 's ochtends
function digestInstall() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "documentenDigest").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("documentenDigest").timeBased().everyHours(1).create();
  Logger.log("OK — uurlijkse trigger voor documentenDigest aangemaakt (verzamelmail documenten + herinneringen prijsaanvragen). Test nu met documentenDigest().");
}
function documentenDigest() {
  onderhoud(false);   // 1.48: hartslag (back-up en bewaking via de eigen uurtrigger onderhoudUur)
  const uur = new Date().getHours(); if (uur < DIGEST.VAN_UUR || uur >= DIGEST.TOT_UUR) return;
  const dag = new Date().getDay(); if (((dag === 1 && uur >= 10) || dag === 2) && ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "weekoverzicht")) { try { weekoverzicht(); } catch (e) { Logger.log("Weekoverzicht inhalen: " + e); } }   // 1.48: gemiste maandagmails (quotum, storing) zelf inhalen; wie al gemaild werd, slaat het over
  try { prijsaanvraagHerinneringen(); } catch (e) { Logger.log("Herinneringen prijsaanvragen: " + e); }   // script 028
  try { aannemerFacturenMelden(); } catch (e) { Logger.log("Aannemersfacturen melden: " + e); }   // 1.49 (script 047)
  try { debiteurenDagelijks(); } catch (e) { Logger.log("Opvolging klantfacturen: " + e); }   // 1.50 (script 048): één keer per werkdag
  try { herinneringenVersturen(); } catch (e) { Logger.log("Herinneringen versturen: " + e); }   // vangnet: goedgekeurde herinneringen die nog niet vertrokken
  try { documentenDigestAannemers(); } catch (e) { Logger.log("Documenten per aannemer melden: " + e); }   // 1.56 (script 053)
  try { naserviceOpleveringen(); } catch (e) { Logger.log("Definitieve opleveringen: " + e); }   // 1.77 (script 069)
  try { opleveringTraject(); } catch (e) { Logger.log("Traject na de oplevering: " + e); }   // 1.87 (script 076)
  try { aannemerPlanningMelden(); } catch (e) { Logger.log("Planning aannemers melden: " + e); }   // 1.98 (script 086): datum bevestigen
  try { naserviceMeldingen(); } catch (e) { Logger.log("Naservice melden: " + e); }   // 1.77 (script 069)
  try { kasticketsMailen(); } catch (e) { Logger.log("Kastickets naar Yuki: " + e); }   // 1.80 (script 071): vangnet
  const docs = pbAdmin("/rest/v1/documenten?or=(gemeld_klant.eq.false,gemeld_aannemers.eq.false)&select=id,project_id,naam,pad,url,gedeeld,gedeeld_aannemers,gedeeld_op,gedeeld_aannemers_op,gemeld_klant,gemeld_aannemers&limit=500", "get") || [];
  if (!docs.length) { Logger.log("Niets te melden."); return; }
  const grens = Date.now() - DIGEST.WACHT_MIN * 60000; let mails = 0;
  const projIds = [...new Set(docs.map(d => d.project_id))];
  const projecten = pbIn("/rest/v1/projecten?", "id", projIds, "&select=id,nummer,klant,naam,lead");
  const pcs = pbIn("/rest/v1/project_contacten?", "project_id", projIds, "&select=project_id,contact_id,rol");
  const cIds = [...new Set(pcs.map(x => x.contact_id))];
  const contacten = pbIn("/rest/v1/contacten?", "id", cIds, "&user_id=not.is.null&actief=eq.true&select=id,naam,contactpersoon,email,user_id");
  const profs = pbAdmin("/rest/v1/profiles?select=id,name,email&active=eq.true", "get") || [];
  const esc = H;
  projecten.forEach(p => {
    const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : ""); const lead = profs.find(x => x.id === p.lead);
    [["klant", "gemeld_klant", "gedeeld", "gedeeld_op", PORTAAL.URL, (x) => x.rol === "bouwheer" || x.rol === "contactpersoon", "je BROS-klantenportaal"],
     ["aannemers", "gemeld_aannemers", "gedeeld_aannemers", "gedeeld_aannemers_op", PORTAAL.URL_AANNEMER, (x) => x.rol !== "bouwheer" && x.rol !== "contactpersoon", "het BROS-aannemersportaal"]].forEach(([wie, gemeld, gedeeld, op, url, rolOk, portaalNaam]) => {
      const lijst = docs.filter(d => d.project_id === p.id && !d[gemeld] && d[gedeeld]);
      if (!lijst.length) return;
      if (lijst.some(d => d[op] && new Date(d[op]).getTime() > grens)) return;   // nog bezig met delen: volgend uur
      const ids = lijst.map(d => d.id);
      const naar = pcs.filter(x => x.project_id === p.id && rolOk(x)).map(x => contacten.find(c => c.id === x.contact_id)).filter(c => c && c.email);
      const uniek = [...new Map(naar.map(c => [String(c.email).toLowerCase(), c])).values()];
      if (uniek.length && !mailRuimte(uniek.length)) { Logger.log("Dagquotum voor mails bijna op — " + proj + " volgt later."); return; }   // niet als gemeld zetten: volgend uur/morgen opnieuw
      if (uniek.length) {
        const groepen = {}; lijst.forEach(d => (groepen[d.pad || ""] = groepen[d.pad || ""] || []).push(d));
        const rows = Object.keys(groepen).sort().map(g => (g ? "<div style=\"color:#767D78;font-size:12px;margin-top:10px\">" + esc(g.replace(/\//g, " › ")) + "</div>" : "") + groepen[g].map(d => "<div style=\"padding:6px 0;border-bottom:1px solid #EEE\">" + esc(d.naam) + "</div>").join("")).join("");
        uniek.forEach(c => {
          const naam = c.contactpersoon || c.naam;
          const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + esc(naam) + ",</p><p>BROS heeft " + (lijst.length === 1 ? "een nieuw document" : lijst.length + " nieuwe documenten") + " voor je klaargezet bij <b>" + esc(proj) + "</b>:</p>" + rows
            + "<p style=\"margin:24px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Bekijken in " + portaalNaam + "</a></p><p style=\"color:#767D78;font-size:13px\">Je vindt ze onder Documenten; het portaal toont altijd de laatste versie.</p><p>" + esc(lead ? lead.name : "Het team") + " — BROS</p></div>";
          const tekst = "Beste " + naam + ",\n\nBROS heeft " + lijst.length + " nieuwe document(en) voor je klaargezet bij " + proj + ":\n" + lijst.map(d => "- " + (d.pad ? d.pad + "/" : "") + d.naam).join("\n") + "\n\nBekijken: " + url + "\n\nBROS";
          try { portaalMail(String(c.email).trim(), (lijst.length === 1 ? "Nieuw document" : lijst.length + " nieuwe documenten") + " · " + proj, tekst, html); mails++; } catch (e) { Logger.log("Digest " + c.email + ": " + e); }   // 1.48: één fout adres stopt de rest niet
        });
      }
      const patch = {}; patch[gemeld] = true;
      chunks(ids, 25).forEach(c => pbAdmin("/rest/v1/documenten?id=in.(" + c.join(",") + ")", "patch", patch));
    });
  });
  Logger.log(mails + " mail(s) verstuurd.");
}
/** 1.56 (script 053): documenten worden per aannemer gedeeld (document_aannemers). Elke aannemer krijgt per project één
 *  mail met enkel zijn eigen nieuwe documenten — nooit de namen van wat met een ander gedeeld is. Zelfde wachttijd als hierboven. */
function documentenDigestAannemers() {
  let rijen; try { rijen = pbAdmin("/rest/v1/document_aannemers?gemeld=eq.false&select=document_id,contact_id,gedeeld_op&order=gedeeld_op.asc&limit=1000", "get") || []; }
  catch (e) { return; }   // vóór script 053: de tabel bestaat nog niet
  if (!rijen.length) return;
  const grens = Date.now() - DIGEST.WACHT_MIN * 60000; const esc = H; let mails = 0;
  const docs = pbIn("/rest/v1/documenten?", "id", rijen.map(r => r.document_id), "&select=id,project_id,naam,pad");
  const contacten = pbIn("/rest/v1/contacten?", "id", rijen.map(r => r.contact_id), "&select=id,naam,contactpersoon,email,user_id,actief");
  const projecten = pbIn("/rest/v1/projecten?", "id", docs.map(d => d.project_id), "&select=id,nummer,klant,naam,adres,lead");
  const profs = pbAdmin("/rest/v1/profiles?select=id,name&active=eq.true", "get") || [];
  const groepen = {};   // per aannemer en project
  rijen.forEach(r => { const d = docs.find(x => x.id === r.document_id); if (!d) return; const k = r.contact_id + "|" + d.project_id; (groepen[k] = groepen[k] || []).push({ r: r, d: d }); });
  Object.keys(groepen).forEach(k => { try {
    const lijst = groepen[k]; const c = contacten.find(x => x.id === k.split("|")[0]); const p = projecten.find(x => x.id === k.split("|")[1]);
    if (lijst.some(x => new Date(x.r.gedeeld_op).getTime() > grens)) return;   // nog bezig met delen: volgend uur
    const kanMail = c && c.actief && c.user_id && c.email && p;
    if (kanMail && !mailRuimte(1)) return;   // dagquotum: later opnieuw
    if (kanMail) {
      const proj = projAan(p); const lead = profs.find(x => x.id === p.lead); const naam = c.contactpersoon || c.naam;
      const g = {}; lijst.forEach(x => (g[x.d.pad || ""] = g[x.d.pad || ""] || []).push(x.d));
      const rows = Object.keys(g).sort().map(m => (m ? "<div style=\"color:#767D78;font-size:12px;margin-top:10px\">" + esc(m.replace(/\//g, " › ")) + "</div>" : "") + g[m].map(d => "<div style=\"padding:6px 0;border-bottom:1px solid #EEE\">" + esc(d.naam) + "</div>").join("")).join("");
      const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>Beste " + esc(naam) + ",</p><p>BROS heeft " + (lijst.length === 1 ? "een nieuw document" : lijst.length + " nieuwe documenten") + " voor je klaargezet bij <b>" + esc(proj) + "</b>:</p>" + rows
        + "<p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL_AANNEMER + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">Bekijken in het BROS-aannemersportaal</a></p><p style=\"color:#767D78;font-size:13px\">Je vindt ze onder Documenten; het portaal toont altijd de laatste versie.</p><p>" + esc(lead ? lead.name : "Het team") + " — BROS</p></div>";
      const tekst = "Beste " + naam + ",\n\nBROS heeft " + lijst.length + " nieuwe document(en) voor je klaargezet bij " + proj + ":\n" + lijst.map(x => "- " + (x.d.pad ? x.d.pad + "/" : "") + x.d.naam).join("\n") + "\n\nBekijken: " + PORTAAL.URL_AANNEMER + "\n\nBROS";
      try { portaalMail(String(c.email).trim(), (lijst.length === 1 ? "Nieuw document" : lijst.length + " nieuwe documenten") + " · " + proj, tekst, html); mails++; } catch (e) { Logger.log("Digest aannemer " + c.email + ": " + e); }
    }
    // gemeld (ook zonder login/e-mail: die aannemer ziet ze bij zijn eerste aanmelding)
    chunks(lijst.map(x => x.d.id), 25).forEach(ids => pbAdmin("/rest/v1/document_aannemers?contact_id=eq." + encodeURIComponent(k.split("|")[0]) + "&document_id=in.(" + ids.join(",") + ")", "patch", { gemeld: true }));
  } catch (e) { Logger.log("Documentenmail aannemer " + k + ": " + e); } });   // één fout houdt de andere aannemers niet tegen
  Logger.log(mails + " documentenmail(s) aan aannemers verstuurd.");
}
/** 1.49 (script 047): één keer per dag (vanaf DIGEST.VAN_UUR) een mail aan BROS met de facturen die aannemers in hun portaal
 *  oplaadden of verbeterden sinds de vorige mail. Niets nieuw → geen mail. Opvolgen doe je in het Planbord (tabblad Aankoop). */
function aannemerFacturenMelden() {
  const props = PropertiesService.getScriptProperties(); const vandaag = Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd");
  if (props.getProperty("AF_MAIL_DAG") === vandaag) return;
  let rijen; try { rijen = pbAdmin("/rest/v1/aannemer_facturen?gemeld=eq.false&select=id,project_id,contact_id,aannemer_naam,nummer,datum,vervaldag,bedrag_excl,btw_bedrag,omschrijving,status,created_at&order=created_at.asc&limit=200", "get") || []; }
  catch (e) { Logger.log("aannemer_facturen (script 047 nog niet uitgevoerd?): " + e); return; }
  if (!rijen.length) return;   // niets nieuw: later vandaag opnieuw kijken
  if (!mailRuimte(1)) { Logger.log("Dagquotum voor mails bijna op — aannemersfacturen volgen later."); return; }
  const projecten = pbIn("/rest/v1/projecten?", "id", rijen.map(r => r.project_id), "&select=id,nummer,klant,naam");
  const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const d = (x) => x ? String(x).slice(8, 10) + "/" + String(x).slice(5, 7) + "/" + String(x).slice(0, 4) : "";
  const pn = (id) => { const p = projecten.find(x => x.id === id); return p ? (p.nummer ? p.nummer + " · " : "") + (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : "") : ""; };
  const incl = (r) => Number(r.bedrag_excl || 0) + Number(r.btw_bedrag || 0); const tot = rijen.reduce((s, r) => s + incl(r), 0);
  const url = PORTAAL.URL.replace(/klant\/?$/, "") + "#aankoop-aannemers";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1B1E1C;max-width:760px\"><p>" + (rijen.length === 1 ? "Een aannemer laadde een factuur op" : rijen.length + " facturen van aannemers opgeladen of verbeterd") + " in het aannemersportaal (samen " + eu(tot) + " incl. btw):</p>"
    + "<table style=\"border-collapse:collapse;width:100%\"><tr style=\"color:#767D78;font-size:12px;text-align:left\"><th style=\"padding:4px 6px\">Project</th><th style=\"padding:4px 6px\">Aannemer</th><th style=\"padding:4px 6px\">Factuur</th><th style=\"padding:4px 6px;text-align:right\">Incl. btw</th><th style=\"padding:4px 6px\">Vervalt</th></tr>"
    + rijen.map(r => "<tr style=\"border-top:1px solid #EEE\"><td style=\"padding:6px\">" + H(pn(r.project_id)) + "</td><td style=\"padding:6px\">" + H(r.aannemer_naam || "") + "</td><td style=\"padding:6px\"><b>" + H(r.nummer || "") + "</b>" + (r.omschrijving ? "<div style=\"color:#767D78;font-size:12px\">" + H(String(r.omschrijving).slice(0, 140)) + "</div>" : "") + "</td><td style=\"padding:6px;text-align:right;white-space:nowrap\">" + eu(incl(r)) + "</td><td style=\"padding:6px;white-space:nowrap\">" + d(r.vervaldag) + "</td></tr>").join("") + "</table>"
    + "<p style=\"margin:22px 0\"><a href=\"" + url + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;display:inline-block\">Opvolgen in het Planbord (Facturen › Aannemers)</a></p><p style=\"color:#767D78;font-size:12px\">Deze mail komt hooguit één keer per dag, enkel als er iets nieuws is.</p></div>";
  const tekst = rijen.length + " factuur/facturen van aannemers:\n" + rijen.map(r => "- " + pn(r.project_id) + " · " + (r.aannemer_naam || "") + " · " + (r.nummer || "") + " · " + eu(incl(r)) + (r.vervaldag ? " · vervalt " + d(r.vervaldag) : "")).join("\n") + "\n\nOpvolgen: " + url;
  portaalMail(YUKI.REPORT_TO, (rijen.length === 1 ? "Nieuwe aannemersfactuur" : rijen.length + " nieuwe aannemersfacturen") + " · " + eu(tot), tekst, html);
  props.setProperty("AF_MAIL_DAG", vandaag);   // eerst noteren: mislukt het markeren hieronder, dan vandaag geen tweede mail
  chunks(rijen.map(r => r.id), 25).forEach(c => { try { pbAdmin("/rest/v1/aannemer_facturen?id=in.(" + c.join(",") + ")", "patch", { gemeld: true }); } catch (e) { Logger.log("gemeld zetten: " + e); } });
}
/* =====================================================================
   Yuki-mails uit archief@bros.be (v1.50.1) — het kleine script drive/YukiArchief.gs draait in het account archief@bros.be,
   leest daar de Yuki-factuurmails (met handtekeningcontrole) en stuurt ze met een eigen secret (ARCHIEF_SECRET) naar dit script.
   Vanaf de eerste echte Yuki-mail die het doorstuurt, leest dit script de mailbox van brosburo niet meer voor Yuki (scripteigenschap
   YUKI_MAILBOX = "archief"; terugzetten = eerst de trigger in archief@ wissen, dan die eigenschap verwijderen).
   ===================================================================== */
/** Eenmalig in de editor uitvoeren: maakt het aparte secret voor het archief-script (scripteigenschap ARCHIEF_SECRET) en toont het in het logboek
 *  om over te nemen in het archief-script. Bestaat het al, dan wordt hetzelfde getoond (opnieuw maken: eerst de eigenschap verwijderen). */
function archiefSecretMaken() {
  const p = PropertiesService.getScriptProperties(); let s = p.getProperty("ARCHIEF_SECRET");
  if (!s || s.length < 32) { s = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); p.setProperty("ARCHIEF_SECRET", s); }
  Logger.log("ARCHIEF_SECRET = " + s + "\nZet deze waarde in het archief-script (archief@bros.be) als scripteigenschap ARCHIEF_SECRET. Deel ze met niemand.");
}
function archiefSecretOk(x) {
  const s = PropertiesService.getScriptProperties().getProperty("ARCHIEF_SECRET"); x = String(x || "");
  if (!s || s.length < 32 || x.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ x.charCodeAt(i); return d === 0;
}
const yukiMailbox = () => PropertiesService.getScriptProperties().getProperty("YUKI_MAILBOX") || "brosburo";
const ARCH_RAPPORT = "YUKI_ARCH_RAPPORT";
/** Een doorgestuurde mail zo verpakken dat yukiParse/yukiPdfText ze lezen zoals een Gmail-bericht. */
function yukiBerichtShim(x) {
  let pdf = null;
  if (x.pdf && x.pdf.b64) { const b = Utilities.newBlob(Utilities.base64Decode(String(x.pdf.b64)), "application/pdf", String(x.pdf.naam || "factuur.pdf").slice(0, 120)); pdf = { getName: () => b.getName(), getBytes: () => b.getBytes(), copyBlob: () => b.copyBlob() }; }
  return { getId: () => "archief:" + String(x.id || ""), getPlainBody: () => String(x.tekst || ""), getSubject: () => String(x.onderwerp || ""), getFrom: () => String(x.van || ""), getAttachments: () => pdf ? [pdf] : [] };
}
/** Meldingen van één run van het archief-script bundelen: één rapportmail per run (bij de afsluitende oproep, of uiterlijk de volgende ochtend). */
function yukiRapportBewaren(lijnen) {
  if (!lijnen.length) return;
  const lock = LockService.getUserLock(); if (!lock.tryLock(10000)) return yukiRapporteer(lijnen);   // geen slot: meteen versturen (liever een mail te veel dan een melding kwijt)
  try { yukiRapportBewarenZonderSlot(lijnen); } finally { lock.releaseLock(); }
}
function yukiRapportBewarenZonderSlot(lijnen) {
  const props = PropertiesService.getScriptProperties(); let oud = []; try { oud = JSON.parse(props.getProperty(ARCH_RAPPORT) || "[]"); } catch (e) { }
  const keep = ["factuurnummer", "klant", "totaal_incl", "resultaat", "project", "projectnummer", "vordering_nr", "vordering_soort", "bedrag_excl", "opmerking", "reden", "pdf_fout"];
  lijnen.forEach(r => { const o = {}; keep.forEach(k => { if (r[k] != null) o[k] = typeof r[k] === "string" ? r[k].slice(0, 300) : r[k]; }); oud.push(o); });
  const s = JSON.stringify(oud);
  if (Utilities.newBlob(s).getBytes().length > 6000) { props.deleteProperty(ARCH_RAPPORT); yukiRapporteer(oud); } else props.setProperty(ARCH_RAPPORT, s);   // limiet 9 kB per eigenschap
}
function yukiRapportVersturen() {
  const lock = LockService.getUserLock(); if (!lock.tryLock(10000)) return;   // volgende keer
  let l = [];
  try { const props = PropertiesService.getScriptProperties(); const s = props.getProperty(ARCH_RAPPORT); if (!s) return; props.deleteProperty(ARCH_RAPPORT); try { l = JSON.parse(s); } catch (e) { } }
  finally { lock.releaseLock(); }
  if (l.length) yukiRapporteer(l);
}
function yukiMailsVanArchief(body) {
  const props = PropertiesService.getScriptProperties(); props.setProperty("YUKI_ARCHIEF_LAATST", new Date().toISOString());
  if (body.einde) { yukiRapportVersturen(); return { ok: true, resultaten: {} }; }
  const mails = (Array.isArray(body.mails) ? body.mails : []).slice(0, 10); const res = {}; const facturen = [], melden = [];
  // pas omschakelen bij de eerste echte Yuki-mail die in archief@ aankomt (tot dan blijft brosburo ook lezen; dubbel is onschadelijk: "al gekoppeld")
  if (yukiMailbox() !== "archief" && mails.some(x => x && x.echt === true && String(x.onderwerp || "").indexOf("Factuur van BROS") >= 0)) { props.setProperty("YUKI_MAILBOX", "archief"); props.setProperty("YUKI_MAILBOX_SINDS", brusselsDag()); }
  const sinds = props.getProperty("YUKI_MAILBOX_SINDS") || "";
  const oud = (datum) => !!(sinds && datum && dagenTussen(datum, sinds) > 3);   // factuur van vóór de omschakeling: een probleem ermee werd al vanuit brosburo gemeld
  mails.forEach(x => {
    const id = String(x.id || "");
    if (String(x.onderwerp || "").indexOf("Factuur van BROS") < 0) { res[id] = "overgeslagen"; return; }
    if (x.echt !== true) {   // handtekening niet bevestigd in archief@: nooit automatisch verwerken
      const t = String(x.tekst || ""); const dat = t.match(/Datum\s*:\s*(\d{2})-(\d{2})-(\d{4})/); res[id] = "verdacht"; const vnr = ((t.match(/Factuurnummer\s*:\s*([0-9A-Za-z\-\/]+)/) || [])[1] || "").trim();
      if (body.zoek && vnr) yukiZoekResultaat(vnr, "verdacht");
      if (!body.zoek && vnr) yukiBewaarVerdacht({ factuurnummer: vnr, tekst: t, klant: (String(x.onderwerp || "").match(/Factuur voor\s+(.+)$/) || [])[1] || "" });   // 1.66: zichtbaar in het Planbord (Facturen › Yuki-koppeling)   // gevonden maar handtekening niet bevestigd: niet elke 6 uur opnieuw zoeken, apart melden
      if (!body.zoek && !oud(dat ? dat[3] + "-" + dat[2] + "-" + dat[1] : null) && meldEenmaal("archrap-" + (vnr || id) + "-verdacht", 7)) melden.push({ factuurnummer: ((t.match(/Factuurnummer\s*:\s*([0-9A-Za-z\-\/]+)/) || [])[1] || "?").trim(), klant: (String(x.onderwerp).match(/Factuur voor\s+(.+)$/) || [])[1] || String(x.van || ""), totaal_incl: yukiNum((t.match(/Totaalbedrag\s*:\s*EUR\s*([0-9\.\s]+,\d{2})/) || [])[1] || "0,00"), resultaat: "te bekijken", reden: "afzender niet bevestigd door Gmail in archief@bros.be (geen geldige Yuki-handtekening) — niet automatisch verwerkt. Komt hij echt van Yuki, koppel hem dan zelf in het Planbord." });
      return; }
    let f = null; try { f = yukiParse(yukiBerichtShim(x)); } catch (e) { }
    if (!f) { res[id] = "niet herkend"; return; }
    f.mailId = id; facturen.push(f);
  });
  if (body.zoek) { facturen.forEach(f => { try { res[f.mailId] = yukiPdfAanvullen(f); } catch (e) { res[f.mailId] = "fout: " + String(e.message || e).slice(0, 120); } }); return { ok: true, resultaten: res }; }
  // per factuur apart koppelen: een fout bij één factuur houdt de andere niet tegen (de mail blijft zonder label en wordt opnieuw geprobeerd)
  const perNr = {}; facturen.forEach(f => { (perNr[f.factuurnummer] = perNr[f.factuurnummer] || []).push(f); });
  Object.keys(perNr).forEach(nr => {
    const f = perNr[nr][0];
    try {
      const r = (yukiKoppel([f]) || [])[0] || { factuurnummer: nr, resultaat: "niet herkend" };
      perNr[nr].forEach(g => { res[g.mailId] = r.resultaat; });
      if (r.resultaat === "gekoppeld" || (!oud(f.datum) && meldEenmaal("archrap-" + nr + "-" + r.resultaat, 7))) melden.push(r);   // zelfde probleem hooguit één keer per week
    } catch (e) {
      const fout = String(e.message || e).slice(0, 160); perNr[nr].forEach(g => { res[g.mailId] = "fout: " + fout; });
      if (meldEenmaal("archfout-" + nr, 1)) melden.push({ factuurnummer: nr, klant: f.klant, totaal_incl: f.totaal_incl, resultaat: "fout", reden: fout + " — het archief-script probeert het opnieuw (na 3 pogingen: label Planbord/te bekijken)." });
    }
  });
  try { yukiRapportBewaren(melden); } catch (e) { try { yukiRapporteer(melden); } catch (x) { console.error("rapport: " + x); } }
  return { ok: true, resultaten: res };
}
/** Verzonden facturen zonder pdf (laatste 120 dagen, minstens een dag oud) die het archief-script in archief@bros.be moet opzoeken.
 *  Een factuur die al gevonden werd (bedrag wijkt af, geen Drive-map, …) wordt pas na 7 dagen opnieuw gezocht. */
function yukiZoeklijst(dagen) {
  const props = PropertiesService.getScriptProperties(); props.setProperty("YUKI_ARCHIEF_LAATST", new Date().toISOString());
  const d = Math.min(400, Math.max(120, Number(dagen) || 120));   // 1.56.3: archiefInhalen vraagt eenmalig tot 400 dagen terug
  const vandaag = brusselsDag(); const grens = Utilities.formatDate(new Date(Date.now() - d * 86400000), "Europe/Brussels", "yyyy-MM-dd");
  const alle = props.getProperties(); Object.keys(alle).filter(k => k.indexOf("YZ_") === 0).forEach(k => { let d = ""; try { d = JSON.parse(alle[k]).d; } catch (e) { } if (!d || dagenTussen(d, vandaag) > 30) { try { props.deleteProperty(k); } catch (e) { } } });
  let rijen = []; try { rijen = pbAdmin("/rest/v1/vorderingen?status=in.(verzonden,betaald)&factuurnummer=neq.&factuur_document=is.null" + vnBros() + "&datum=gte." + grens + "&select=factuurnummer,datum&order=datum.desc&limit=" + (d > 120 ? 80 : 30), "get") || []; } catch (e) { return []; }
  const wacht = yukiPdfWachtNummers();   // 1.67: de pdf staat al klaar in het Planbord (één klik): niet opnieuw zoeken
  return rijen.filter(v => v.datum && dagenTussen(v.datum, vandaag) >= DEBITEUREN.MAIL_ZOEKEN_NA_DAGEN).map(v => String(v.factuurnummer).trim())
    .filter(nr => { if (!nr || wacht.has(nr)) return false; const z = yukiZoekResultaat(nr); return !z || dagenTussen(z.d, vandaag) >= 7 || (String(z.r).indexOf(YUKI_GEEN_MAP) >= 0 && dagenTussen(z.d, vandaag) >= 1); });   // geen Drive-map: hooguit dagelijks opnieuw (de pdf gaat dan naar het Planbord)
}
function yukiZoekResultaat(nr, r) {
  const props = PropertiesService.getScriptProperties(); const k = "YZ_" + String(nr).slice(0, 60);
  if (r === undefined) { try { return JSON.parse(props.getProperty(k) || "null"); } catch (e) { return null; } }
  try { props.setProperty(k, JSON.stringify({ d: brusselsDag(), r: String(r).slice(0, 200) })); } catch (e) { }
  return r;
}
/** Pdf en betaalgegevens van een gevonden Yuki-mail bij een factuur zonder pdf zetten — enkel als bedrag, factuurnummer en rekening kloppen. */
function yukiPdfAanvullen(f) {
  const nr = f.factuurnummer;
  const v = (pbAdmin("/rest/v1/vorderingen?factuurnummer=eq." + encodeURIComponent(nr) + vnBros() + "&status=in.(verzonden,betaald)&select=id,project_id,nr,factuurnummer,datum,bedrag_excl,btw_bedrag,mededeling,vervaldag,factuur_document&limit=2", "get") || []);
  if (v.length !== 1) return v.length ? "meerdere facturen met dit nummer" : "geen factuur met dit nummer";
  const r = v[0]; if (r.factuur_document && r.mededeling && r.vervaldag) return "al in orde";
  const incl = Number(r.bedrag_excl || 0) + Number(r.btw_bedrag || 0); const melden = (res, reden) => { if (meldEenmaal("afw-" + nr, 7)) yukiRapportBewaren([{ factuurnummer: nr, klant: f.klant, totaal_incl: f.totaal_incl || 0, resultaat: "niet aangevuld", reden: reden }]); return yukiZoekResultaat(nr, res); };
  if (r.bedrag_excl == null || r.btw_bedrag == null || f.totaal_incl == null) return melden("bedrag niet te vergelijken", "het bedrag kon niet vergeleken worden (geen bedrag of btw in het Planbord). Vul het aan of zet de pdf zelf bij de factuur.");
  if (Math.abs(Number(f.totaal_incl) - incl) > YUKI.TOL) return melden("bedrag wijkt af", "de Yuki-factuur is € " + Number(f.totaal_incl).toFixed(2) + " incl., het Planbord € " + incl.toFixed(2) + ". Kijk het factuurnummer of het bedrag na.");
  const pdfNiet = f.pdfBlob ? yukiPdfVerdacht(f) : "";   // extra zekerheid: ander nummer of andere rekening in de pdf → niets aanvullen, melden
  if (pdfNiet) return melden(/rekening/.test(pdfNiet) ? "andere rekening in pdf" : "pdf zonder dit nummer", pdfNiet + " — niet gedeeld met de klant. Kijk de mail na in archief@bros.be.");
  const token = pbLogin(); const p = (pbAll("/rest/v1/projecten?select=id,nummer,klant,drive_folder_id,drive_map&id=eq." + r.project_id, token) || [])[0] || {};
  const opm = yukiBetaalgegevens(f, r, p, token, r.bedrag_excl);
  // 1.67: kon de pdf niet bij de klant (geen Drive-map, …), dan wacht ze in het Planbord (Facturen › Yuki-koppeling) op één klik
  let geplaatst = !!r.factuur_document; if (f.pdfBlob && !geplaatst) { try { geplaatst = !!((pbAdmin("/rest/v1/vorderingen?id=eq." + r.id + "&select=factuur_document", "get") || [])[0] || {}).factuur_document; } catch (e) { } }
  let wacht = false; if (f.pdfBlob && !geplaatst) { try { yukiBewaar(f, { resultaat: "gekoppeld", vordering_id: r.id, project_id: r.project_id, reden: "" }); wacht = true; } catch (e) { } }
  return yukiZoekResultaat(nr, "aangevuld" + (!f.pdfBlob ? " zonder pdf (mail zonder factuur-pdf of pdf te groot)" : !p.drive_folder_id ? " zonder pdf (" + YUKI_GEEN_MAP + (wacht ? "; " + YUKI_PDF_WACHT : "") + ")" : !geplaatst ? " zonder pdf (" + (wacht ? YUKI_PDF_WACHT : "pdf niet bewaard") + ")" : "") + (opm ? " (" + opm + ")" : ""));
}
/* =====================================================================
   Opvolging van klantfacturen (script 048, v1.50) — loopt mee met de uurlijkse trigger van documentenDigest
   Elke werkdag één keer (vanaf DEBITEUREN.VAN_UUR):
   1. Betalingen uit Yuki (webservice, CheckOutstandingItemAdmin per verzonden factuur). Een factuur gaat pas naar 'betaald' als
      Yuki ze eerder als openstaand toonde en daarna op TWEE verschillende dagen niet meer; kantelen er in één ronde opvallend
      veel facturen tegelijk (storing, ander antwoord), dan wordt niets aangepast en enkel gemeld.
   2. Controle mailbox: een factuur die in het Planbord als verzonden staat maar waarvan de Yuki-mail (pdf, mededeling, vervaldag)
      nog niet verwerkt is, wordt opgezocht in Gmail en — enkel als het bedrag klopt — alsnog verwerkt; anders gemeld.
   3. Herinneringen VOORSTELLEN (DEBITEUREN.H1 en .H2 dagen na de vervaldag). Ze vertrekken pas als BROS ze goedkeurt in het
      Planbord (tabblad Facturen › Klanten). Na de tweede herinnering: één melding aan BROS om zelf op te volgen.
   4. Eén overzichtsmail aan YUKI.REPORT_TO (enkel als er iets nieuws te melden is; dezelfde melding hooguit één keer per week).
   Installatie: scripteigenschap YUKI_API_KEY (toegangscode van de Yuki-webservice; optioneel YUKI_ADMIN_NAAM of YUKI_ADMIN_ID)
   → in de editor één keer yukiApiTest() uitvoeren (verandert niets, toont wat Yuki teruggeeft).
   ===================================================================== */
const DEBITEUREN = { VAN_UUR: 8, H1: 3, H2: 7, MELDING_NA_H2: 7, OPGEMAAKT_DAGEN: 7, MAIL_ZOEKEN_NA_DAGEN: 1, BULK_MAX: 3,
  YUKI_URLS: ["https://api.yukiworks.be/ws/Accounting.asmx", "https://api.yukiworks.nl/ws/Accounting.asmx"], YUKI_NS: "http://www.theyukicompany.com/" };
const brusselsDag = (d) => Utilities.formatDate(d ? new Date(d) : new Date(), "Europe/Brussels", "yyyy-MM-dd");
const dagenTussen = (a, b) => Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);
/* 1.96 (script 084): Yuki per vennootschap. BROS gebruikt de scripteigenschappen YUKI_… (zoals vroeger); een andere
   vennootschap YUKI_<CODE>_… — voor BIGr: YUKI_BIGR_API_KEY (toegangscode van de Yuki-webservice van BIGr), optioneel
   YUKI_BIGR_ADMIN_NAAM of YUKI_BIGR_ADMIN_ID, en YUKI_BIGR_FACTUUR_ADMIN_ID om facturen echt naar Yuki te sturen.
   Btw-codes, omzetrekening, betaaltermijn en de tekst bij 6 %: eerst YUKI_BIGR_…, anders die van BROS.
   De verwerking van de Yuki-mails ("Factuur van BROS") blijft voor BROS; een BIGr-factuurnummer vul je in bij de vordering. */
function ykVn(vn) { const c = String(vn || "bros").toLowerCase(); return /^[a-z0-9_]{2,20}$/.test(c) ? c : "bros"; }
function ykNaam(vn, naam) { const c = ykVn(vn); return c === "bros" ? "YUKI_" + naam : "YUKI_" + c.toUpperCase() + "_" + naam; }
function ykProp(vn, naam, ookBros) { const props = PropertiesService.getScriptProperties(); const v = props.getProperty(ykNaam(vn, naam)); return v || (ookBros ? props.getProperty("YUKI_" + naam) : v); }
let vn84Memo = null;   // bestaat vorderingen.vennootschap (script 084)? één keer per uitvoering nakijken
function vn84() { if (vn84Memo === null) { try { pbAdmin("/rest/v1/vorderingen?select=vennootschap&limit=1", "get"); vn84Memo = true; } catch (e) { vn84Memo = false; } } return vn84Memo; }
function vnBros() { return vn84() ? "&vennootschap=eq.bros" : ""; }   // de Yuki-mails ("Factuur van BROS") gaan enkel over BROS
function yukiSoap(methode, params, url) {
  url = url || PropertiesService.getScriptProperties().getProperty("YUKI_API_URL") || DEBITEUREN.YUKI_URLS[0];
  const x = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const body = '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>'
    + "<" + methode + ' xmlns="' + DEBITEUREN.YUKI_NS + '">' + params.map(p => "<" + p[0] + ">" + (p[2] ? String(p[1]) : x(p[1])) + "</" + p[0] + ">").join("") + "</" + methode + "></soap:Body></soap:Envelope>";
  const r = UrlFetchApp.fetch(url, { method: "post", contentType: "text/xml; charset=utf-8", payload: body, headers: { SOAPAction: '"' + DEBITEUREN.YUKI_NS + methode + '"' }, muteHttpExceptions: true });
  const t = r.getContentText();
  if (r.getResponseCode() !== 200) { const f = (t.match(/<faultstring>([\s\S]*?)<\/faultstring>/) || [])[1]; throw new Error("Yuki " + methode + ": " + (f || "HTTP " + r.getResponseCode()).slice(0, 300)); }
  if (new RegExp("<(?:\\w+:)?" + methode + "Result\\s*/>").test(t)) return "";
  let res = (t.match(new RegExp("<(?:\\w+:)?" + methode + "Result[^>]*>([\\s\\S]*?)</(?:\\w+:)?" + methode + "Result>")) || [])[1];
  if (res == null) throw new Error("Yuki " + methode + ": onverwacht antwoord");
  if (/&lt;/.test(res)) res = res.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");   // xml als tekst
  return res;
}
/** Parameternamen van een methode uit de WSDL (bv. administrationID of adminID) — één keer opgezocht en bewaard. */
function yukiParams(methode, standaard) {
  const props = PropertiesService.getScriptProperties(); const sleutel = "YUKI_P_" + methode; const bewaard = props.getProperty(sleutel);
  if (bewaard) { try { return JSON.parse(bewaard); } catch (e) { } }
  const cache = CacheService.getScriptCache(); if (cache.get("WSDL_MIS_" + methode)) return standaard;   // WSDL onlangs onbereikbaar: niet per factuur opnieuw proberen
  try {
    const url = (props.getProperty("YUKI_API_URL") || DEBITEUREN.YUKI_URLS[0]) + "?WSDL"; const w = UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText();
    const blok = (w.match(new RegExp('<(?:\\w+:)?element name="' + methode + '">([\\s\\S]*?)</(?:\\w+:)?element>\\s*<(?:\\w+:)?element name="' + methode + 'Response"')) || [])[1] || "";
    const namen = []; const re = /<(?:\w+:)?element[^>]*\bname="([^"]+)"/g; let m; while ((m = re.exec(blok))) namen.push(m[1]);
    if (namen.length === standaard.length) { props.setProperty(sleutel, JSON.stringify(namen)); return namen; }
  } catch (e) { }
  cache.put("WSDL_MIS_" + methode, "1", 21600);
  return standaard;
}
function yukiApiSessie(vn) {
  vn = ykVn(vn); const props = PropertiesService.getScriptProperties(); const key = props.getProperty(ykNaam(vn, "API_KEY"));
  if (!key) return null;
  const urlNaam = ykNaam(vn, "API_URL"), sidNaam = vn === "bros" ? "YUKI_SID" : "YUKI_SID_" + vn.toUpperCase();
  const cache = CacheService.getScriptCache(); let sid = cache.get(sidNaam);
  if (!sid) {
    let fout = null;
    const urls = props.getProperty(urlNaam) ? [props.getProperty(urlNaam)] : DEBITEUREN.YUKI_URLS;
    for (const u of urls) { try { sid = yukiSoap("Authenticate", [["accessKey", key]], u).trim(); if (sid) { if (!props.getProperty(urlNaam)) props.setProperty(urlNaam, u); break; } } catch (e) { fout = e; } }
    if (!sid) throw new Error("Yuki: aanmelden met " + ykNaam(vn, "API_KEY") + " lukte niet" + (fout ? " (" + fout.message + ")" : "") + ".");
    cache.put(sidNaam, sid, 1200);
  }
  const url = props.getProperty(urlNaam) || DEBITEUREN.YUKI_URLS[0];
  let admin = props.getProperty(ykNaam(vn, "ADMIN_ID"));
  if (!admin) {
    const xml = yukiSoap("Administrations", [["sessionID", sid]], url);
    const lijst = []; const re = /<(?:\w+:)?Administration\b[^>]*\bID="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?Administration>/g; let m;
    while ((m = re.exec(xml))) lijst.push({ id: m[1], naam: ((m[2].match(/<(?:\w+:)?Name>([\s\S]*?)<\/(?:\w+:)?Name>/) || [])[1] || "").trim() });
    const wil = (props.getProperty(ykNaam(vn, "ADMIN_NAAM")) || "").toLowerCase();
    const keuze = wil ? lijst.filter(a => a.naam.toLowerCase().indexOf(wil) >= 0) : lijst;
    if (keuze.length !== 1) throw new Error("Yuki: " + lijst.length + " administratie(s) gevonden (" + lijst.map(a => a.naam).join(", ") + ") — zet de scripteigenschap " + ykNaam(vn, "ADMIN_NAAM") + " (of " + ykNaam(vn, "ADMIN_ID") + ").");
    admin = keuze[0].id; props.setProperty(ykNaam(vn, "ADMIN_ID"), admin);
  }
  return { sid: sid, admin: admin, url: url, vn: vn, sidNaam: sidNaam };
}
/* =====================================================================
   1.73 — Rechtstreeks factureren in Yuki (Sales-webservice, ProcessSalesInvoices).
   - Zonder scripteigenschap YUKI_FACTUUR_ADMIN_ID gaat er NIETS naar Yuki: het Planbord krijgt terug wat Yuki zou krijgen (proef).
   - Met YUKI_FACTUUR_ADMIN_ID = het id van de administratie van BROS: de factuur komt in Yuki bij "Te verzenden"
     (Process = false, geen mail aan de klant). Jij kijkt ze na en verwerkt ze in Yuki; daarna koppelt het script ze zoals altijd.
     1.79: dnf kan geen proefadministratie aanmaken (vraagt een eigen btw-nummer) en raadt aan in de eigen administratie te
     testen — veilig, omdat de factuur enkel bij Te verzenden komt.
   - 1.79: btw-codes (VATType) volgens Yuki Support België: 21 % = 1, 12 % = 21, 6 % = 2 (YUKI_BTW_STANDAARD). Een scripteigenschap
     YUKI_BTW_<tarief> gaat voor; 0 % (verlegd/medecontractant) heeft geen standaardcode en vraagt YUKI_BTW_0.
   - 1.79: omzetrekening standaard 700000 (Omzet, zoals dnf boekt); YUKI_OMZET_REKENING gaat voor. Betaaltermijn 15 dagen
     (zoals in Yuki ingesteld); YUKI_BETAALTERMIJN gaat voor. Bij 6 % komt de wettelijke vermelding (dnf) in de opmerkingen
     van de factuur (YUKI_TEKST_6 gaat voor). YUKI_SALES_URL: standaard dezelfde server als YUKI_API_URL, met Sales.asmx.
   - Enkel beheer, enkel een vordering die "Klaar voor Yuki" staat, en het bedrag moet exact het vastgezette bedrag zijn.
   ===================================================================== */
const YUKI_BTW_STANDAARD = { 21: "1", 12: "21", 6: "2" };   // VATType per btw-tarief (Yuki Support België, 17/11/2026)
const YUKI_TEKST_6 = "Btw-tarief: Bij gebrek aan schriftelijke betwisting binnen een termijn van één maand vanaf de ontvangst van de factuur, wordt de klant geacht te erkennen dat (1) de werken worden verricht aan een woning waarvan de eerste ingebruikneming heeft plaatsgevonden in een kalenderjaar dat ten minste tien jaar voorafgaat aan de datum van de eerste factuur met betrekking tot die werken, (2) de woning, na uitvoering van die werken, uitsluitend of hoofdzakelijk als privéwoning wordt gebruikt en (3) de werken worden verstrekt en gefactureerd aan een eindverbruiker. Wanneer minstens één van die voorwaarden niet is voldaan, zal het normale btw-tarief van 21 pct. van toepassing zijn en is de afnemer ten aanzien van die voorwaarden aansprakelijk voor de betaling van de verschuldigde belasting, interesten en geldboeten.";
function yukiSalesUrl(vn) {
  return ykProp(vn, "SALES_URL") || String(ykProp(vn, "API_URL") || PropertiesService.getScriptProperties().getProperty("YUKI_API_URL") || DEBITEUREN.YUKI_URLS[0]).replace(/Accounting\.asmx$/i, "Sales.asmx");
}
function yukiSalesSessie(vn) {
  vn = ykVn(vn); const key = ykProp(vn, "API_KEY"); if (!key) throw new Error("Yuki: scripteigenschap " + ykNaam(vn, "API_KEY") + " ontbreekt.");
  const naam = vn === "bros" ? "YUKI_SID_SALES" : "YUKI_SID_SALES_" + vn.toUpperCase();
  const cache = CacheService.getScriptCache(); let sid = cache.get(naam);
  if (!sid) { sid = yukiSoap("Authenticate", [["accessKey", key]], yukiSalesUrl(vn)).trim(); if (!sid) throw new Error("Yuki: aanmelden op de Sales-webservice lukte niet."); cache.put(naam, sid, 1200); }
  return sid;
}
function yukiFactuurXml(o) {
  const e = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const el = (n, v) => v == null || v === "" ? "" : "<" + n + ">" + e(v) + "</" + n + ">";
  return '<SalesInvoices xmlns="urn:xmlns:http://www.theyukicompany.com:salesinvoices" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><SalesInvoice>'
    + el("Subject", o.onderwerp) + "<PaymentMethod>ElectronicTransfer</PaymentMethod><Process>false</Process><EmailToCustomer>false</EmailToCustomer>"
    + el("Date", o.datum) + el("DueDate", o.vervaldag) + "<Currency>EUR</Currency>" + el("Remarks", o.opmerking)
    + "<Contact>" + el("ContactCode", o.klantcode) + el("FullName", o.klant) + "<CountryCode>BE</CountryCode>" + el("City", o.gemeente) + el("Zipcode", o.postcode)
    + el("AddressLine_1", o.adres) + el("EmailAddress", o.email) + el("VATNumber", o.btwnr) + "<ContactType>" + (o.bedrijf ? "Company" : "Person") + "</ContactType></Contact>"
    + "<InvoiceLines>" + o.regels.map(r => "<InvoiceLine>" + el("Description", r.omschrijving) + "<ProductQuantity>1</ProductQuantity><Product>"
      + el("Description", r.omschrijving.slice(0, 60)) + el("Reference", r.ref.slice(0, 40)) + "<SalesPrice>" + r.excl.toFixed(2) + "</SalesPrice>"
      + "<VATPercentage>" + r.tarief.toFixed(2) + "</VATPercentage><VATIncluded>false</VATIncluded>" + el("VATType", r.btwcode) + el("GLAccountCode", o.rekening)
      + "</Product></InvoiceLine>").join("") + "</InvoiceLines></SalesInvoice></SalesInvoices>";
}
function yukiFactuur(body) {
  caller(body.token, true);
  const vid = uuid(body.id); const props = PropertiesService.getScriptProperties();
  const v = (pbAdmin("/rest/v1/vorderingen?id=eq." + vid + "&select=*", "get") || [])[0];
  if (!v) return { ok: false, error: "Vordering niet gevonden." };
  if (v.status !== "opgemaakt" || !v.vast_op || v.bedrag_excl == null || v.btw_bedrag == null) return { ok: false, error: "Enkel een vordering op \"Op te maken\" die klaar staat voor Yuki (vastgezet) kan naar Yuki." };
  if (v.yuki_verstuurd_op) return { ok: false, error: "Deze vordering werd al naar Yuki gestuurd (" + brusselsDag(v.yuki_verstuurd_op) + ")." };
  const vn = ykVn(v.vennootschap); const vnNaam = vn === "bros" ? "BROS" : (((pbAdmin("/rest/v1/vennootschappen?code=eq." + vn + "&select=naam", "get") || [])[0] || {}).naam || vn.toUpperCase());   // 1.96 (script 084)
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=nummer,klant,naam,bedrijf,btw_nummer,adres,postcode,gemeente,email1,factuur_email1", "get") || [])[0] || {};
  const regels = (Array.isArray(body.regels) ? body.regels : []).slice(0, 6).map(r => ({ tarief: Number(r && r.tarief), excl: Math.round(Number(r && r.excl) * 100) / 100 }));
  if (!regels.length || regels.some(r => [0, 6, 12, 21].indexOf(r.tarief) < 0 || !isFinite(r.excl))) return { ok: false, error: "Ongeldige factuurregels." };
  const som = regels.reduce((a, r) => a + r.excl, 0), btw = regels.reduce((a, r) => a + Math.round(r.excl * r.tarief) / 100, 0);
  if (Math.abs(som - Number(v.bedrag_excl)) > 0.011) return { ok: false, error: "De regels (€ " + som.toFixed(2) + ") komen niet overeen met het vastgezette bedrag (€ " + Number(v.bedrag_excl).toFixed(2) + ") — herlaad het Planbord." };
  if (Math.abs(btw - Number(v.btw_bedrag)) > 0.05) return { ok: false, error: "De btw (€ " + btw.toFixed(2) + ") komt niet overeen met de vastgezette btw (€ " + Number(v.btw_bedrag).toFixed(2) + ")." };
  const oms = String(body.omschrijving || "Factuur").replace(/[\r\n]+/g, " ").slice(0, 200);
  const datum = brusselsDag(); const termijn = Math.max(0, Math.min(90, Number(ykProp(vn, "BETAALTERMIJN", true) || 15)));
  const vervaldag = brusselsDag(new Date(new Date(datum + "T12:00:00Z").getTime() + termijn * 86400000));
  const w = [];
  const lijnen = regels.map(r => ({ tarief: r.tarief, excl: r.excl, omschrijving: regels.length > 1 ? oms.slice(0, 180) + " — " + r.tarief + " % btw" : oms, ref: "PB-" + (p.nummer || "") + "-" + r.tarief, btwcode: ykProp(vn, "BTW_" + r.tarief, true) || YUKI_BTW_STANDAARD[r.tarief] || "" }));
  lijnen.filter(r => !r.btwcode).forEach(r => w.push("Btw-code voor " + r.tarief + " % ontbreekt (verlegde btw / medecontractant): vraag dnf de juiste code en zet ze als scripteigenschap " + ykNaam(vn, "BTW_" + r.tarief) + "."));
  if (!p.adres || !p.postcode || !p.gemeente) w.push("Het project heeft geen volledig adres: Yuki gebruikt dan het adres dat al bij de klant staat (of geen).");
  w.push("Zonder klantcode zoekt Yuki de klant op naam (\"" + String(p.bedrijf || p.klant || "").trim() + "\"); bestaat die niet exact zo, dan maakt Yuki een nieuwe klant aan. Kijk de klant na bij Te verzenden; een dubbele klant kan dnf samenvoegen.");
  const zes = regels.some(r => r.tarief === 6);   // 1.79: wettelijke vermelding bij 6 % (tekst van dnf)
  const opmerking = [p.nummer ? "Project " + p.nummer : "", zes ? (ykProp(vn, "TEKST_6", true) || YUKI_TEKST_6) : ""].filter(Boolean).join("\n\n");
  const o = { onderwerp: oms, datum, vervaldag, opmerking: opmerking, klantcode: "", klant: String(p.bedrijf || p.klant || "").trim(), bedrijf: !!String(p.bedrijf || "").trim(),
    adres: p.adres || "", postcode: p.postcode || "", gemeente: p.gemeente || "", email: p.factuur_email1 ? "" : (p.email1 || ""), btwnr: p.btw_nummer || "", regels: lijnen, rekening: ykProp(vn, "OMZET_REKENING", true) || "700000" };
  const xml = yukiFactuurXml(o);
  const uit = { regels: lijnen, klant: o.klant, klantcode: o.klantcode, datum, vervaldag, opmerking: o.opmerking, rekening: o.rekening, waarschuwingen: w, xml, vennootschap: vnNaam };
  const admin = ykProp(vn, "FACTUUR_ADMIN_ID");
  if (!admin && vn !== "bros") w.unshift("Proef: voor " + vnNaam + " staat de scripteigenschap " + ykNaam(vn, "FACTUUR_ADMIN_ID") + " nog niet — er ging niets naar Yuki.");
  if (!admin) return Object.assign({ ok: true, proef: true }, uit);
  if (lijnen.some(r => !r.btwcode)) return { ok: false, error: w[0] };
  if (!eenmalig("yukifactuur:" + vid, 600)) return { ok: false, error: "Deze vordering werd net al doorgestuurd — wacht even." };
  const res = yukiSoap("ProcessSalesInvoices", [["sessionId", yukiSalesSessie(vn)], ["administrationId", admin], ["xmlDoc", xml, true]], yukiSalesUrl(vn));
  const veld = (n) => ((res.match(new RegExp("<(?:\\w+:)?" + n + "\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?" + n + ">")) || [])[1] || "").trim();
  const gelukt = Number(veld("TotalSucceeded") || 0) >= 1 && veld("Succeeded") !== "false";
  const bericht = (veld("Message") || "").slice(0, 300);
  if (!gelukt) return { ok: false, error: bericht || "Yuki maakte de factuur niet aan." };
  pbAdmin("/rest/v1/vorderingen?id=eq." + vid, "patch", { yuki_verstuurd_op: new Date().toISOString(), yuki_bericht: bericht || "aangemaakt bij Te verzenden" });
  return { ok: true, bericht: bericht, vennootschap: vnNaam };
}
/** Openstaand in Yuki voor één factuurnummer. { open: bedrag } of { open: 0 } (niets openstaand) of { onbekend: reden }. Werpt een fout bij een onleesbaar antwoord. */
function yukiOpen(s, nr) {
  const namen = yukiParams("CheckOutstandingItemAdmin", ["sessionID", "administrationID", "Reference"]);
  const xml = yukiSoap("CheckOutstandingItemAdmin", [[namen[0], s.sid], [namen[1], s.admin], [namen[2], nr]], s.url);
  const items = []; const re = /<(?:\w+:)?Item\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Item>/g; let m;
  const veld = (b, n) => ((b.match(new RegExp("<(?:\\w+:)?" + n + "\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?" + n + ">")) || [])[1] || "").trim();
  while ((m = re.exec(xml))) {
    const ruw = veld(m[1], "OpenAmount"); if (!/^-?\d+(\.\d+)?$/.test(ruw)) throw new Error("Yuki gaf een onleesbaar bedrag (" + ruw.slice(0, 30) + ")");
    items.push({ open: Number(ruw), ref: veld(m[1], "Reference") });
  }
  if (!items.length) {
    const leeg = !xml.trim() || /^\s*<(?:\w+:)?OutstandingItems\s*(\/>|>\s*<\/(?:\w+:)?OutstandingItems>)\s*$/.test(xml);
    if (!leeg) throw new Error("Yuki gaf een onverwacht antwoord voor factuur " + nr);
    return { open: 0 };
  }
  const eigen = items.filter(i => i.ref.replace(/\s/g, "") === nr.replace(/\s/g, ""));   // enkel exact dit factuurnummer
  if (!eigen.length) return { onbekend: "Yuki toont openstaande posten, maar geen met nummer " + nr };
  return { open: Math.round(eigen.reduce((t, i) => t + i.open, 0) * 100) / 100 };
}
/** Eénmalig in de editor: verbinding met Yuki testen. Verandert NIETS — toont voor de laatste verzonden facturen wat Yuki teruggeeft. */
function yukiApiTestBigr() { yukiApiTest("bigr"); }   // 1.96: de Yuki-koppeling van BIGr testen (YUKI_BIGR_API_KEY)
function yukiApiTest(vn) {
  vn = ykVn(typeof vn === "string" ? vn : "bros");
  CacheService.getScriptCache().remove(vn === "bros" ? "YUKI_SID" : "YUKI_SID_" + vn.toUpperCase()); PropertiesService.getScriptProperties().deleteProperty("YUKI_P_CheckOutstandingItemAdmin");
  const s = yukiApiSessie(vn); if (!s) throw new Error("Zet eerst de scripteigenschap " + ykNaam(vn, "API_KEY") + " (Yuki-webservice-toegangscode).");
  Logger.log("Aangemeld bij Yuki (" + s.url + ") — " + vn.toUpperCase() + ", administratie " + s.admin + " · parameters: " + yukiParams("CheckOutstandingItemAdmin", ["sessionID", "administrationID", "Reference"]).join(", "));
  const vs = pbAdmin("/rest/v1/vorderingen?status=in.(verzonden,betaald)&factuurnummer=neq.&select=factuurnummer,status,bedrag_excl,btw_bedrag,vervaldag" + (vn84() ? "&vennootschap=eq." + vn : "") + "&order=datum.desc.nullslast&limit=8", "get") || [];
  vs.forEach(v => { try { const r = yukiOpen(s, String(v.factuurnummer).trim()); Logger.log("Factuur " + v.factuurnummer + " (Planbord: " + v.status + ") → Yuki: " + (r.onbekend ? r.onbekend : r.open > 0.01 ? "open € " + r.open.toFixed(2) : "niets openstaand")); } catch (e) { Logger.log("Factuur " + v.factuurnummer + ": " + e.message); } });
  Logger.log("Klopt dit (openstaande facturen tonen een bedrag, betaalde 'niets openstaand')? Dan draait de opvolging vanaf nu elke werkdag vanzelf.");
}
/** Dezelfde melding hooguit één keer per 'dagen' (standaard 7) in de overzichtsmail. */
function meldEenmaal(sleutel, dagen) {   // één scripteigenschap per sleutel (kort, gehasht): geen limiet van 9 kB per eigenschap
  const props = PropertiesService.getScriptProperties(); const vandaag = brusselsDag();
  const k = "DEBM_" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, sleutel)).slice(0, 16);
  const vorig = props.getProperty(k); if (vorig && dagenTussen(vorig, vandaag) < (dagen || 7)) return false;
  try { props.setProperty(k, vandaag); } catch (e) { }
  return true;
}
function meldOpruimen() {   // eens per dag: oude meldsleutels (> 45 dagen) weg
  const props = PropertiesService.getScriptProperties(); const vandaag = brusselsDag(); const alle = props.getProperties();
  Object.keys(alle).filter(k => k.indexOf("DEBM_") === 0 && dagenTussen(alle[k], vandaag) > 45).forEach(k => { try { props.deleteProperty(k); } catch (e) { } });
}
function yukiBetalingen(rapport) {
  // 1.96 (script 084): per vennootschap een eigen Yuki-sessie; zonder sleutel voor die vennootschap: die facturen overslaan
  const sessies = {}; const sessie = (vn) => { vn = ykVn(vn); if (vn in sessies) return sessies[vn];
    try { sessies[vn] = yukiApiSessie(vn); } catch (e) { sessies[vn] = null; if (meldEenmaal("yuki-sessie" + (vn === "bros" ? "" : "-" + vn), 3)) rapport.aandacht.push("Yuki-webservice" + (vn === "bros" ? "" : " (" + vn.toUpperCase() + ")") + ": " + e.message); }
    if (!sessies[vn] && vn === "bros") rapport.geenYuki = true; return sessies[vn]; };
  if (!sessie("bros") && !vn84()) return;
  const vs = (pbAdmin("/rest/v1/vorderingen?status=eq.verzonden&factuurnummer=neq.&select=id,project_id,nr,factuurnummer,datum,bedrag_excl,btw_bedrag,open_bedrag,yuki_open_op,yuki_niet_open_sinds,yuki_gecheckt_op" + (vn84() ? ",vennootschap" : "") + "&order=yuki_gecheckt_op.asc.nullsfirst&limit=300", "get") || [])
    .filter(v => Number(v.bedrag_excl || 0) > 0);   // creditnota's niet opvolgen
  const t0 = Date.now(), nu = new Date().toISOString(), vandaag = brusselsDag(); let fouten = 0;
  const naarBetaald = [];
  // 1.86 (script 075): geregistreerde (deel)betalingen per factuur — null = de tabel bestaat nog niet (oude werking)
  let bet = null; try { bet = vs.length ? pbIn("/rest/v1/vordering_betalingen?", "vordering_id", vs.map(v => v.id), "&select=vordering_id,bedrag") : []; } catch (e) { bet = null; }
  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const geregistreerd = (vid) => r2((bet || []).filter(b => b.vordering_id === vid).reduce((t, b) => t + Number(b.bedrag || 0), 0));
  for (const v of vs) {
    if (Date.now() - t0 > 120000 || fouten >= 3) break;   // tijdslimiet; bij herhaalde fouten stoppen (één melding)
    const nr = String(v.factuurnummer).trim(); if (!nr) continue; let r;
    const s = sessie(v.vennootschap); if (!s) continue;   // geen Yuki-koppeling voor deze vennootschap: niets aanpassen
    try { r = yukiOpen(s, nr); } catch (e) { fouten++; if (fouten >= 3) { CacheService.getScriptCache().remove(s.sidNaam || "YUKI_SID"); if (meldEenmaal("yuki-fout", 3)) rapport.aandacht.push("Betalingen uit Yuki: " + e.message + " — vandaag niets op betaald gezet."); } else if (meldEenmaal("yuki-fout-" + nr, 7)) rapport.aandacht.push("Yuki-check factuur " + nr + ": " + e.message); continue; }
    if (r.onbekend) { pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", { yuki_gecheckt_op: nu }, "return=minimal"); if (meldEenmaal("yuki-onbekend-" + nr, 30)) rapport.aandacht.push("Factuur " + nr + ": " + r.onbekend + " — niets aangepast."); continue; }
    if (r.open > 0.01) {
      if (bet) {   // 1.86: wat Yuki minder open ziet dan het Planbord = een nieuwe (deel)betaling — één keer, zonder dubbel te tellen
        const incl = r2(Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0)), som = geregistreerd(v.id), verschil = r2(incl - som - r.open); let geboekt = false;
        if (verschil > 0.01 && v.btw_bedrag != null) {
          try {
            pbAdmin("/rest/v1/vordering_betalingen", "post", { vordering_id: v.id, project_id: v.project_id, datum: vandaag, bedrag: verschil, bron: "yuki", opmerking: "deelbetaling volgens Yuki (nog € " + r.open.toFixed(2).replace(".", ",") + " open)" }, "return=minimal");
            geboekt = true; (rapport.deels = rapport.deels || []).push({ v: v, bedrag: verschil, open: r.open });
          } catch (e) { if (meldEenmaal("yuki-deel-" + nr, 7)) rapport.aandacht.push("Factuur " + nr + ": deelbetaling van € " + verschil.toFixed(2).replace(".", ",") + " volgens Yuki niet geregistreerd — " + e.message); }
        } else if (verschil < -0.01 && som > 0 && meldEenmaal("yuki-meer-open-" + nr, 7)) rapport.aandacht.push("Factuur " + nr + ": Yuki toont nog € " + r.open.toFixed(2).replace(".", ",") + " open, het Planbord € " + Math.max(0, r2(incl - som)).toFixed(2).replace(".", ",") + " (na de geregistreerde betalingen). Kijk de betalingen na (Facturatie › Betalingen).");
        const patch = { yuki_open_op: nu, yuki_niet_open_sinds: null, yuki_gecheckt_op: nu };
        if (!som && !geboekt) patch.open_bedrag = r.open;   // zonder betalingen zoals vroeger; met betalingen bepaalt de databank het open bedrag
        pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", patch, "return=minimal"); continue;
      }
      pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", { yuki_open_op: nu, yuki_niet_open_sinds: null, yuki_gecheckt_op: nu, open_bedrag: r.open }, "return=minimal"); continue;
    }
    if (!v.yuki_open_op) {   // nooit als openstaand gezien: niets aannemen (ander nummer in Yuki, of al betaald vóór de eerste controle)
      pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", { yuki_gecheckt_op: nu }, "return=minimal");
      if (v.datum && dagenTussen(v.datum, vandaag) > 3 && meldEenmaal("yuki-nooit-" + nr, 30)) rapport.aandacht.push("Factuur " + nr + " staat als verzonden in het Planbord, maar Yuki toont ze niet als openstaand (al betaald, of een ander nummer in Yuki?). Zet ze zelf op betaald als dat klopt.");
      continue;
    }
    if (!v.yuki_niet_open_sinds) { pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", { yuki_niet_open_sinds: nu, yuki_gecheckt_op: nu }, "return=minimal"); continue; }   // eerste keer niet open: morgen bevestigen
    if (brusselsDag(v.yuki_niet_open_sinds) < vandaag) naarBetaald.push(v);   // bevestigd op een volgende dag
  }
  if (fouten >= 3) return;   // herhaalde fouten: vandaag niets op betaald zetten
  const gezienOpen = vs.filter(v => v.yuki_open_op).length;
  if (naarBetaald.length > Math.max(DEBITEUREN.BULK_MAX, Math.ceil(gezienOpen * 0.3)) || (naarBetaald.length >= 2 && naarBetaald.length >= gezienOpen)) {   // te veel tegelijk, of alles wat openstond in één keer   // te veel tegelijk: niets aanpassen, enkel melden
    rapport.aandacht.push(naarBetaald.length + " facturen zouden volgens Yuki tegelijk betaald zijn (" + naarBetaald.slice(0, 8).map(v => v.factuurnummer).join(", ") + (naarBetaald.length > 8 ? ", …" : "") + "). Uit voorzorg is niets aangepast — kijk ze na in Yuki en zet ze zelf op betaald.");
    return;
  }
  naarBetaald.forEach(v => {
    pbAdmin("/rest/v1/vorderingen?id=eq." + v.id + "&status=eq.verzonden", "patch", { status: "betaald", open_bedrag: 0, yuki_gecheckt_op: nu }, "return=minimal");
    pbAdmin("/rest/v1/betaalherinneringen?vordering_id=eq." + v.id + "&status=in.(voorgesteld,goedgekeurd,mislukt)", "patch", { status: "geannuleerd", fout: "intussen betaald" }, "return=minimal");
    rapport.betaald.push({ v: v, bedrag: Math.max(0, r2(Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0) - geregistreerd(v.id))) });   // 1.86: na deelbetalingen enkel de rest
  });
}
/** Planbord ⇄ mailbox: verzonden facturen zonder verwerkte Yuki-mail opzoeken in Gmail (enkel verwerken als het bedrag klopt); lang 'op te maken' melden. */
function factuurControle(rapport) {
  const vandaag = brusselsDag(), t0 = Date.now(); const grens = Utilities.formatDate(new Date(Date.now() - 120 * 86400000), "Europe/Brussels", "yyyy-MM-dd");
  const zonder = pbAdmin("/rest/v1/vorderingen?status=in.(verzonden,betaald)&factuurnummer=neq.&factuur_document=is.null" + vnBros() + "&datum=gte." + grens + "&select=id,project_id,nr,factuurnummer,datum,bedrag_excl,btw_bedrag,mededeling,vervaldag,factuur_document&order=datum.desc&limit=30", "get") || [];
  let token = null, projecten = null;
  if (yukiMailbox() === "archief") {   // 1.50.1: het archief-script zoekt elk uur; staat de pdf er na 2 dagen nog niet, dan melden
    const laatst = PropertiesService.getScriptProperties().getProperty("YUKI_ARCHIEF_LAATST");
    if (!laatst || Date.now() - new Date(laatst).getTime() > 2 * 86400000) { if (meldEenmaal("archief-stil", 3)) rapport.aandacht.push("Het archief-script (Yuki-mails in archief@bros.be) heeft " + (laatst ? "sinds " + brusselsDag(laatst).split("-").reverse().join("/") : "nog nooit") + " niets meer doorgestuurd. Kijk na of het nog draait (script.google.com als archief@bros.be, functie archiefInstall)."); }
    try { yukiRapportVersturen(); } catch (e) { }   // meldingen van een run die niet netjes afsloot
    const klaar = yukiPdfWachtNummers();   // 1.67: de pdf wacht al in het Planbord (één klik) — staat in de teller bovenaan de mail
    zonder.filter(v => v.datum && dagenTussen(v.datum, vandaag) >= 2 && dagenTussen(v.datum, vandaag) <= 45).forEach(v => {
      const nr = String(v.factuurnummer).trim(); if (klaar.has(nr)) return; const z = yukiZoekResultaat(nr);
      if (z && /^(bedrag|pdf zonder|andere rekening)/.test(z.r)) return;   // gevonden maar niet aangevuld: al apart gemeld
      if (!meldEenmaal("geenmail-" + nr, 7)) return;
      rapport.aandacht.push(z && z.r === "verdacht" ? "Factuur " + nr + ": de factuurmail staat in archief@bros.be, maar Gmail bevestigde niet dat ze van Yuki komt — niet automatisch verwerkt. Kijk ze na en zet de pdf zelf bij de factuur."
        : z && /^aangevuld/.test(z.r) ? "Factuur " + nr + ": betaalgegevens aangevuld uit archief@bros.be, maar de pdf staat nog niet bij de klant (" + z.r.replace(/^aangevuld zonder pdf \(?/, "").replace(/\)$/, "") + "). Het script probeert het opnieuw; lukt het niet, laad de pdf dan op in het Planbord (Facturen › Yuki-koppeling)."
        : "Factuur " + nr + " staat in het Planbord als verzonden, maar de factuurmail van Yuki is niet gevonden in archief@bros.be (geen pdf voor de klant). Is ze echt verstuurd vanuit Yuki, en klopt het nummer?");
    });
  } else
  zonder.filter(v => v.datum && dagenTussen(v.datum, vandaag) >= DEBITEUREN.MAIL_ZOEKEN_NA_DAGEN).forEach(v => {
    if (Date.now() - t0 > 60000) return;
    const nr = String(v.factuurnummer).trim(); if (!nr || !meldEenmaal("zoek-" + nr, 3)) return;   // per factuur hooguit om de 3 dagen zoeken
    let gevonden = false, afwijking = "";
    try {
      GmailApp.search('subject:"Factuur van BROS" "' + nr.replace(/"/g, "") + '" newer_than:180d', 0, 5).forEach(t => t.getMessages().forEach(m => {
        if (gevonden || !yukiEcht(m)) return; const f = yukiParse(m); if (!f || f.factuurnummer !== nr) return;
        const incl = Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0);
        if (v.bedrag_excl == null || v.btw_bedrag == null || f.totaal_incl == null || Math.abs(Number(f.totaal_incl) - incl) > YUKI.TOL) { afwijking = v.btw_bedrag == null || f.totaal_incl == null ? "het bedrag kon niet vergeleken worden" : "de Yuki-factuur " + nr + " is € " + Number(f.totaal_incl).toFixed(2) + " incl., het Planbord € " + incl.toFixed(2); return; }   // ander bedrag: nooit een pdf delen met (mogelijk) de verkeerde klant
        token = token || pbLogin(); projecten = projecten || pbAll("/rest/v1/projecten?select=id,nummer,klant,drive_folder_id,drive_map", token);
        const opm = yukiBetaalgegevens(f, v, projecten.find(p => p.id === v.project_id) || {}, token, v.bedrag_excl); gevonden = true;
        rapport.verwerkt.push("Factuur " + nr + ": pdf en betaalgegevens alsnog uit de mailbox gehaald" + (opm ? " (" + opm + ")" : ""));
      }));
    } catch (e) { rapport.aandacht.push("Mailbox doorzoeken voor factuur " + nr + ": " + e.message); return; }
    if (afwijking && !gevonden) { if (meldEenmaal("afw-" + nr, 7)) rapport.aandacht.push("Factuur " + nr + ": niet automatisch gekoppeld — " + afwijking + ". Kijk het factuurnummer of het bedrag na."); return; }
    if (!gevonden && dagenTussen(v.datum, vandaag) <= 45 && meldEenmaal("geenmail-" + nr, 7)) rapport.aandacht.push("Factuur " + nr + " staat in het Planbord als verzonden, maar de factuurmail van Yuki is niet gevonden in de mailbox (geen pdf voor de klant). Is ze echt verstuurd vanuit Yuki, en klopt het nummer?");
  });
  const op = pbAdmin("/rest/v1/vorderingen?status=eq.opgemaakt&datum=not.is.null&select=id,project_id,nr,omschrijving,datum,bedrag_excl&limit=200", "get") || [];
  let openY = []; try { if (PORTAAL.SERVICE_KEY && yukiTabelOk()) openY = pbAdmin("/rest/v1/yuki_facturen?resultaat=in.(niet_gevonden,twijfel,verdacht)&genegeerd=is.false&voorstel_project=not.is.null&select=factuurnummer,totaal_incl,voorstel_project&limit=200", "get") || []; } catch (e) { }
  op.filter(v => v.datum <= vandaag && dagenTussen(v.datum, vandaag) >= DEBITEUREN.OPGEMAAKT_DAGEN && meldEenmaal("opgemaakt-" + v.id, 7)).forEach(v => { v.yuki = openY.filter(y => y.voorstel_project === v.project_id); rapport.opgemaakt.push(v); });   // 1.67: klaarstaande Yuki-factuur van dat project
}
/** Herinneringen voorstellen (niet versturen): H1 en H2 dagen na de vervaldag; daarna één melding aan BROS. */
function herinneringenVoorstellen(rapport) {
  const vandaag = brusselsDag();
  // opruimen: voorstellen bij facturen die intussen betaald zijn of waarvoor herinneren uit staat
  const hangend = pbAdmin("/rest/v1/betaalherinneringen?status=in.(voorgesteld,mislukt)&select=id,vordering_id,open_bedrag", "get") || [];
  if (hangend.length) { const hv = pbIn("/rest/v1/vorderingen?", "id", hangend.map(h => h.vordering_id), "&select=id,status,herinneren,open_bedrag,bedrag_excl,btw_bedrag");
    const weg = hangend.filter(h => { const v = hv.find(x => x.id === h.vordering_id); return !v || v.status !== "verzonden" || v.herinneren === false; });
    weg.forEach(h => pbAdmin("/rest/v1/betaalherinneringen?id=eq." + h.id + "&status=in.(voorgesteld,mislukt)", "patch", { status: "geannuleerd", fout: "factuur betaald of herinneren uitgezet" }, "return=minimal"));
    // 1.86 (script 075): intussen deels betaald → het (nooit verstuurde) voorstel weg; hieronder komt meteen een nieuw met het juiste bedrag
    hangend.filter(h => weg.indexOf(h) < 0 && h.open_bedrag != null).forEach(h => { const v = hv.find(x => x.id === h.vordering_id);
      if (herinneringOpen(v) < Number(h.open_bedrag) - 0.01) { try { pbAdmin("/rest/v1/betaalherinneringen?id=eq." + h.id + "&status=in.(voorgesteld,mislukt)", "delete", null, "return=minimal"); } catch (e) { rapport.aandacht.push("Herinnering met een oud bedrag niet vervangen: " + e.message); } } }); }
  const vs = (pbAdmin("/rest/v1/vorderingen?status=eq.verzonden&herinneren=eq.true&vervaldag=lt." + vandaag + "&select=id,project_id,nr,soort,omschrijving,factuurnummer,datum,vervaldag,bedrag_excl,btw_bedrag,open_bedrag,mededeling,opvolging_gemeld_op&limit=300", "get") || [])
    .filter(v => Number(v.bedrag_excl || 0) > 0 && (v.open_bedrag == null || Number(v.open_bedrag) > 0.01));   // geen creditnota's, niets wat al betaald is
  if (!vs.length) return;
  const ids = vs.map(v => v.id); const bestaand = pbIn("/rest/v1/betaalherinneringen?", "vordering_id", ids, "&select=vordering_id,niveau,status,verstuurd_op");
  const pIds = [...new Set(vs.map(v => v.project_id))];
  const projecten = pbIn("/rest/v1/projecten?", "id", pIds, "&select=id,nummer,klant,naam,lead");
  const pcs = pbIn("/rest/v1/project_contacten?", "project_id", pIds, "&rol=in.(bouwheer,contactpersoon)&select=project_id,contact_id,rol");
  let contacten = []; try { contacten = pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&actief=eq.true&select=id,naam,contactpersoon,email,taal"); } catch (e) { contacten = pbIn("/rest/v1/contacten?", "id", pcs.map(x => x.contact_id), "&actief=eq.true&select=id,naam,contactpersoon,email"); }
  const profs = pbAdmin("/rest/v1/profiles?select=id,name&active=eq.true", "get") || [];
  vs.forEach(v => {
    const d = dagenTussen(v.vervaldag, vandaag); const h = bestaand.filter(x => x.vordering_id === v.id); const n1 = h.find(x => x.niveau === 1), n2 = h.find(x => x.niveau === 2);
    const p = projecten.find(x => x.id === v.project_id) || {};
    let niveau = 0;
    if (d >= DEBITEUREN.H1 && !n1) niveau = 1;
    else if (d >= DEBITEUREN.H2 && n1 && !n2 && (n1.status === "geannuleerd" || (n1.status === "verstuurd" && dagenTussen(brusselsDag(n1.verstuurd_op), vandaag) >= 2))) niveau = 2;
    else if (n2 && n2.status === "verstuurd" && !v.opvolging_gemeld_op && dagenTussen(brusselsDag(n2.verstuurd_op), vandaag) >= DEBITEUREN.MELDING_NA_H2) {
      rapport.bellen.push({ v: v, p: p, d: d, id: v.id }); return;   // wordt pas als gemeld gezet nadat de overzichtsmail vertrok
    }
    if (!niveau) return;
    const cs = pcs.filter(x => x.project_id === v.project_id).sort((a, b) => (a.rol === "bouwheer" ? 0 : 1) - (b.rol === "bouwheer" ? 0 : 1)).map(x => contacten.find(c => c.id === x.contact_id)).filter(c => c && String(c.email || "").trim());
    const gezien = {}; const uniek = cs.filter(c => { const k = String(c.email).trim().toLowerCase(); if (gezien[k]) return false; gezien[k] = true; return true; });   // één keer per adres; de bouwheer eerst
    const taal = uniek.length && uniek.every(c => c.taal === "en") ? "en" : "nl";
    const naam = uniek.length === 1 ? (uniek[0].contactpersoon || uniek[0].naam) : (p.klant || "");
    const open = herinneringOpen(v), incl = Math.round((Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0)) * 100) / 100;
    const betaald = open < incl - 0.01 ? Math.round((incl - open) * 100) / 100 : 0;   // 1.86: al (deels) betaald → in de tekst vermelden
    const lead = profs.find(u => u.id === p.lead);
    const tekstNiveau = niveau === 2 && n1 && n1.status === "geannuleerd" ? 1 : niveau;   // eerste herinnering niet verstuurd → de klant krijgt de vriendelijke tekst
    const t = herinneringTekst(tekstNiveau, taal, { naam: naam, nr: v.factuurnummer, datum: v.datum, verval: v.vervaldag, open: open, incl: incl, betaald: betaald, d: d, wie: lead ? lead.name : "" });
    try {
      pbAdmin("/rest/v1/betaalherinneringen", "post", { vordering_id: v.id, project_id: v.project_id, niveau: niveau, aan: uniek.map(c => String(c.email).trim()).join(", "), taal: taal, onderwerp: t.onderwerp, tekst: t.tekst, dagen_te_laat: d, open_bedrag: Math.round(open * 100) / 100 }, "return=minimal");
      rapport.voorgesteld.push({ v: v, p: p, niveau: niveau, d: d, open: open, zonderAdres: !uniek.length });
    } catch (e) { if (!/duplicate|23505|409/i.test(String(e))) rapport.aandacht.push("Herinnering voor factuur " + v.factuurnummer + ": " + e.message); }
  });
}
/** 1.86: wat nog openstaat op een factuur (incl. btw): het open bedrag van de databank (Yuki of geregistreerde betalingen), anders het factuurbedrag */
function herinneringOpen(v) { if (!v) return 0; const incl = Math.round((Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0)) * 100) / 100; return v.open_bedrag != null && v.open_bedrag !== "" ? Number(v.open_bedrag) : incl; }
function herinneringTekst(niveau, taal, x) {
  const d = (s) => s ? String(s).slice(8, 10) + "/" + String(s).slice(5, 7) + "/" + String(s).slice(0, 4) : "";
  const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const wie = x.wie || (taal === "en" ? "The BROS team" : "het team van BROS");
  if (Number(x.betaald) > 0.01) {   // 1.86 (script 075): deels betaald — de herinnering gaat over de rest en vermeldt wat al betaald is
    if (taal === "en") return niveau === 1
      ? { onderwerp: "Payment reminder · invoice " + x.nr, tekst: "Dear " + x.naam + ",\n\nThank you for your payment of " + eu(x.betaald) + " for invoice " + x.nr + " of " + d(x.datum) + " (" + eu(x.incl) + ", due on " + d(x.verval) + "). According to our records, " + eu(x.open) + " is still outstanding. It may have slipped through, or your payment may have crossed this message.\n\nCould you please arrange payment of the remaining amount? You will find the payment details below, and the invoice in your client portal (with a QR code to scan).\n\nIf you have already paid, please disregard this reminder.\n\nKind regards,\n" + wie }
      : { onderwerp: "Second reminder · invoice " + x.nr + " overdue", tekst: "Dear " + x.naam + ",\n\nDespite our earlier reminder, " + eu(x.open) + " of invoice " + x.nr + " of " + d(x.datum) + " (" + eu(x.incl) + ") is still outstanding; we did receive " + eu(x.betaald) + ". The invoice was due on " + d(x.verval) + " — now " + x.d + " days ago.\n\nWe kindly ask you to pay the remaining amount within 5 days. If there is a problem or a question about this invoice, please let us know right away so we can find a solution together.\n\nKind regards,\n" + wie };
    return niveau === 1
      ? { onderwerp: "Herinnering · factuur " + x.nr, tekst: "Beste " + x.naam + ",\n\nBedankt voor je betaling van " + eu(x.betaald) + " voor factuur " + x.nr + " van " + d(x.datum) + " (" + eu(x.incl) + ", te betalen tegen " + d(x.verval) + "). Volgens onze gegevens staat er nog " + eu(x.open) + " open. Misschien is het er even tussen geglipt, of heeft je betaling deze mail gekruist.\n\nWil je het resterende bedrag in orde brengen? De betaalgegevens vind je hieronder, de factuur in je klantenportaal (daar ook met een QR-code om te scannen).\n\nHeb je intussen al betaald, dan mag je deze herinnering als niet verzonden beschouwen.\n\nMet vriendelijke groeten,\n" + wie }
      : { onderwerp: "Tweede herinnering · factuur " + x.nr + " vervallen", tekst: "Beste " + x.naam + ",\n\nOndanks onze eerdere herinnering staat van factuur " + x.nr + " van " + d(x.datum) + " (" + eu(x.incl) + ") nog " + eu(x.open) + " open; " + eu(x.betaald) + " hebben we al ontvangen. De vervaldag was " + d(x.verval) + ", intussen " + x.d + " dagen geleden.\n\nWe vragen je vriendelijk maar dringend om het resterende bedrag binnen de 5 dagen over te maken. Is er een probleem of een vraag over deze factuur, laat het ons dan meteen weten, dan zoeken we samen een oplossing.\n\nMet vriendelijke groeten,\n" + wie };
  }
  if (taal === "en") return niveau === 1
    ? { onderwerp: "Payment reminder · invoice " + x.nr, tekst: "Dear " + x.naam + ",\n\nAccording to our records, invoice " + x.nr + " of " + d(x.datum) + " (" + eu(x.open) + ", due on " + d(x.verval) + ") has not been paid yet. It may have slipped through, or your payment may have crossed this message.\n\nCould you please arrange payment? You will find the payment details below, and the invoice in your client portal (with a QR code to scan).\n\nIf you have already paid, please disregard this reminder.\n\nKind regards,\n" + wie }
    : { onderwerp: "Second reminder · invoice " + x.nr + " overdue", tekst: "Dear " + x.naam + ",\n\nWe have not yet received payment for invoice " + x.nr + " of " + d(x.datum) + " (" + eu(x.open) + "), which was due on " + d(x.verval) + " — now " + x.d + " days ago — despite our earlier reminder.\n\nWe kindly ask you to pay the amount within 5 days. If there is a problem or a question about this invoice, please let us know right away so we can find a solution together.\n\nKind regards,\n" + wie };
  return niveau === 1
    ? { onderwerp: "Herinnering · factuur " + x.nr, tekst: "Beste " + x.naam + ",\n\nVolgens onze gegevens staat factuur " + x.nr + " van " + d(x.datum) + " (" + eu(x.open) + ", te betalen tegen " + d(x.verval) + ") nog open. Misschien is ze er even tussen geglipt, of heeft je betaling deze mail gekruist.\n\nWil je de betaling in orde brengen? De betaalgegevens vind je hieronder, de factuur in je klantenportaal (daar ook met een QR-code om te scannen).\n\nHeb je intussen al betaald, dan mag je deze herinnering als niet verzonden beschouwen.\n\nMet vriendelijke groeten,\n" + wie }
    : { onderwerp: "Tweede herinnering · factuur " + x.nr + " vervallen", tekst: "Beste " + x.naam + ",\n\nOndanks onze eerdere herinnering hebben we de betaling van factuur " + x.nr + " van " + d(x.datum) + " (" + eu(x.open) + ") nog niet ontvangen. De vervaldag was " + d(x.verval) + ", intussen " + x.d + " dagen geleden.\n\nWe vragen je vriendelijk maar dringend om het bedrag binnen de 5 dagen over te maken. Is er een probleem of een vraag over deze factuur, laat het ons dan meteen weten, dan zoeken we samen een oplossing.\n\nMet vriendelijke groeten,\n" + wie };
}
/** Goedgekeurde herinneringen versturen (actie "herinneringen" vanuit het Planbord, en elk uur als vangnet).
 *  Met een slot (nooit twee rondes tegelijk) en per herinnering eerst 'claimen' (goedgekeurd → verstuurd) vóór de mail vertrekt:
 *  zo kan een herinnering nooit twee keer vertrekken. Mislukt de mail, dan → 'mislukt' (opnieuw te proberen in het Planbord). */
function herinneringenVersturen() {
  const lock = LockService.getUserLock(); if (!lock.tryLock(20000)) return { verstuurd: 0, mislukt: 0, bezig: true };   // eigen slot (zoals afspraakSync): blokkeert de andere mails van het script niet
  try {
    let rijen; try { rijen = pbAdmin("/rest/v1/betaalherinneringen?status=eq.goedgekeurd&select=*&limit=50", "get") || []; } catch (e) { return { verstuurd: 0, mislukt: 0, fout: "script 048 nog niet uitgevoerd?" }; }
    if (!rijen.length) return { verstuurd: 0, mislukt: 0 };
    const vs = pbIn("/rest/v1/vorderingen?", "id", rijen.map(r => r.vordering_id), "&select=id,project_id,status,herinneren,factuurnummer,mededeling,vervaldag,bedrag_excl,btw_bedrag,open_bedrag" + (vn84() ? ",vennootschap" : ""));
    const inst = ((pbAdmin("/rest/v1/instellingen?key=eq.portaal&select=value", "get") || [])[0] || {}).value || {};
    // 1.96 (script 084): een factuur van een andere vennootschap (BIGr) krijgt diens rekening — nooit die van BROS
    let vns = []; if (vs.some(v => v.vennootschap && v.vennootschap !== "bros")) { try { vns = pbAdmin("/rest/v1/vennootschappen?select=code,naam,begunstigde,iban,bic", "get") || []; } catch (e) { vns = []; } }
    const betaalVan = (v) => v.vennootschap && v.vennootschap !== "bros" ? (vns.find(x => x.code === v.vennootschap) || {}) : inst;
    const ibanF = (x) => String(x || "").replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
    const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    let ok = 0, nok = 0;
    rijen.forEach(r => {
      const v = vs.find(x => x.id === r.vordering_id);
      if (!v || v.status !== "verzonden" || v.herinneren === false) { pbAdmin("/rest/v1/betaalherinneringen?id=eq." + r.id + "&status=eq.goedgekeurd", "patch", { status: "geannuleerd", fout: "factuur intussen betaald, gewijzigd of herinneren uitgezet" }, "return=minimal"); return; }
      if (r.open_bedrag != null && herinneringOpen(v) < Number(r.open_bedrag) - 0.01) {   // 1.86: intussen deels betaald — nooit een herinnering met een te hoog bedrag
        pbAdmin("/rest/v1/betaalherinneringen?id=eq." + r.id + "&status=eq.goedgekeurd", "patch", { status: "mislukt", fout: "Niet verstuurd: intussen deels betaald (nog € " + herinneringOpen(v).toFixed(2).replace(".", ",") + " open in plaats van € " + Number(r.open_bedrag).toFixed(2).replace(".", ",") + "). Bij de volgende ronde (werkdag, 's ochtends) komt een nieuw voorstel met het juiste bedrag." }, "return=minimal");
        nok++; return;
      }
      const aan = String(r.aan || "").split(/[,;]/).map(a => a.trim()).filter(Boolean);
      if (!aan.length || !mailRuimte(aan.length + 1)) { nok++; return; }   // quotum: blijft goedgekeurd, volgend uur
      const claim = pbAdmin("/rest/v1/betaalherinneringen?id=eq." + r.id + "&status=eq.goedgekeurd", "patch", { status: "verstuurd", verstuurd_op: new Date().toISOString(), fout: "" }, "return=representation") || [];
      if (!claim.length) return;   // al door een andere ronde opgepikt
      const en = r.taal === "en"; const open = r.open_bedrag != null ? Number(r.open_bedrag) : Number(v.bedrag_excl || 0) + Number(v.btw_bedrag || 0);
      const bi = betaalVan(v);
      const betaal = [[en ? "Amount" : "Bedrag", eu(open)], bi.iban ? [en ? "Account" : "Rekening", ibanF(bi.iban) + (bi.bic ? " · BIC " + String(bi.bic).replace(/\s+/g, "") : "")] : null, bi.begunstigde || bi.naam ? [en ? "Beneficiary" : "Begunstigde", bi.begunstigde || bi.naam] : null,
        [en ? "Reference" : "Mededeling", v.mededeling || (en ? "invoice " : "factuur ") + v.factuurnummer]].filter(Boolean);
      const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\">" + H(r.tekst).replace(/\n/g, "<br>")
        + "<table style=\"margin:18px 0;border-collapse:collapse;font-size:14px\">" + betaal.map(b => "<tr><td style=\"padding:4px 14px 4px 0;color:#767D78\">" + H(b[0]) + "</td><td style=\"padding:4px 0\"><b>" + H(b[1]) + "</b></td></tr>").join("") + "</table>"
        + "<p style=\"margin:20px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + (en ? "Open your client portal" : "Naar je klantenportaal") + "</a></p></div>";
      const tekst = r.tekst + "\n\n" + betaal.map(b => b[0] + ": " + b[1]).join("\n") + "\n\n" + (en ? "Client portal: " : "Klantenportaal: ") + PORTAAL.URL;
      try {
        const opt = { htmlBody: html, name: PORTAAL.AFZENDER, bcc: YUKI.REPORT_TO };
        if (PORTAAL.VAN) { const al = GmailApp.getAliases(); if (al.indexOf(PORTAAL.VAN) >= 0) opt.from = PORTAAL.VAN; else opt.replyTo = PORTAAL.VAN; }
        GmailApp.sendEmail(aan.join(","), String(r.onderwerp || "").replace(/[\r\n]+/g, " ").slice(0, 240), tekst, opt); ok++;
      } catch (e) { nok++; try { pbAdmin("/rest/v1/betaalherinneringen?id=eq." + r.id, "patch", { status: "mislukt", verstuurd_op: null, fout: String(e.message || e).slice(0, 300) }, "return=minimal"); } catch (x) { } }
    });
    return { verstuurd: ok, mislukt: nok };
  } finally { lock.releaseLock(); }
}
/** Elke werkdag één keer: betalingen, mailboxcontrole, voorstellen, overzicht. */
function debiteurenDagelijks(forceer) {
  const props = PropertiesService.getScriptProperties(); const nu = new Date(); const vandaag = brusselsDag(nu);
  const dag = Number(Utilities.formatDate(nu, "Europe/Brussels", "u")), uur = Number(Utilities.formatDate(nu, "Europe/Brussels", "H"));
  if (!forceer && (dag > 5 || uur < DEBITEUREN.VAN_UUR || props.getProperty("DEB_DAG") === vandaag)) return;
  try { pbAdmin("/rest/v1/betaalherinneringen?select=id&limit=1", "get"); } catch (e) { return; }   // vóór script 048: niets doen
  if (!mailRuimte(3)) return;   // mailquotum bijna op: volgend uur opnieuw (dan pas als gedaan noteren)
  props.setProperty("DEB_DAG", vandaag);   // eerst noteren: een fout halverwege geeft geen tweede ronde vandaag
  try { meldOpruimen(); } catch (e) { }
  const rapport = { betaald: [], deels: [], aandacht: [], verwerkt: [], opgemaakt: [], voorgesteld: [], bellen: [], geenYuki: false };
  try { yukiBetalingen(rapport); } catch (e) { rapport.aandacht.push("Betalingen uit Yuki: " + e.message); }
  try { yukiHerkoppelen(rapport); } catch (e) { rapport.aandacht.push("Yuki-facturen opnieuw koppelen: " + e.message); }   // 1.67
  try { factuurControle(rapport); } catch (e) { rapport.aandacht.push("Controle mailbox: " + e.message); }
  try { herinneringenVoorstellen(rapport); } catch (e) { rapport.aandacht.push("Herinneringen voorstellen: " + e.message); }
  let wacht = 0; try { wacht = (pbAdmin("/rest/v1/betaalherinneringen?status=in.(voorgesteld,mislukt)&select=id", "get") || []).length; } catch (e) { }
  let klik = 0; try { if (PORTAAL.SERVICE_KEY && yukiTabelOk()) klik = (pbAdmin("/rest/v1/yuki_facturen?resultaat=neq.gekoppeld&genegeerd=is.false&select=id", "get") || []).length + yukiPdfWachtNummers().size; } catch (e) { }   // 1.67
  if (!rapport.betaald.length && !rapport.deels.length && !rapport.aandacht.length && !rapport.verwerkt.length && !rapport.opgemaakt.length && !rapport.voorgesteld.length && !rapport.bellen.length) return;   // enkel nieuws (wat al gemeld werd en nog wacht, staat in het Planbord)
  const pIds = [...new Set([].concat(rapport.betaald.map(x => x.v.project_id), rapport.deels.map(x => x.v.project_id), rapport.opgemaakt.map(v => v.project_id)))];
  const projecten = pIds.length ? pbIn("/rest/v1/projecten?", "id", pIds, "&select=id,nummer,klant,naam") : [];
  const pn = (p) => p ? (p.nummer ? p.nummer + " · " : "") + (p.klant || "") : "";
  const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const link = PORTAAL.URL.replace(/klant\/?$/, "") + "#aankoop"; const linkY = PORTAAL.URL.replace(/klant\/?$/, "") + "#aankoop-yuki";
  const blok = (titel, regels) => regels.length ? "<h3 style=\"font-size:15px;margin:18px 0 4px\">" + titel + "</h3><ul style=\"padding-left:18px;margin:4px 0\">" + regels.map(r => "<li style=\"margin:3px 0\">" + r + "</li>").join("") + "</ul>" : "";
  const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1B1E1C;max-width:720px\"><p>Opvolging klantfacturen — " + vandaag.split("-").reverse().join("/") + "</p>"
    + (wacht ? "<p style=\"padding:10px 14px;background:#F8EBD2;border-radius:8px\"><b>" + wacht + " herinnering" + (wacht === 1 ? "" : "en") + " wacht" + (wacht === 1 ? "" : "en") + " op je goedkeuring</b> — niets vertrekt zonder jouw klik. <a href=\"" + link + "\">Nakijken in het Planbord</a></p>" : "")
    + (klik ? "<p style=\"padding:10px 14px;background:#E6EEF5;border-radius:8px\"><b>" + klik + " factu" + (klik === 1 ? "ur wacht" : "ren wachten") + " op één klik</b> om te koppelen of de pdf bij de klant te zetten — alles staat al klaar, niets in te vullen. <a href=\"" + linkY + "\">Facturen › Yuki-koppeling</a></p>" : "")
    + blok("Betaald (volgens Yuki)", rapport.betaald.map(x => "Factuur " + H(x.v.factuurnummer) + " · " + H(pn(projecten.find(p => p.id === x.v.project_id))) + " · " + eu(x.bedrag)))
    + blok("Deels betaald (volgens Yuki)", rapport.deels.map(x => "Factuur " + H(x.v.factuurnummer) + " · " + H(pn(projecten.find(p => p.id === x.v.project_id))) + " · " + eu(x.bedrag) + " ontvangen, nog " + eu(x.open) + " open"))
    + blok("Zelf opvolgen (twee herinneringen, nog niet betaald)", rapport.bellen.map(x => "Factuur " + H(x.v.factuurnummer) + " · " + H(pn(x.p)) + " · " + x.d + " dagen na de vervaldag"))
    + blok("Nieuw voorgesteld", rapport.voorgesteld.map(x => (x.niveau === 1 ? "1e" : "2e") + " herinnering factuur " + H(x.v.factuurnummer) + " · " + H(pn(x.p)) + " · " + eu(x.open) + " · " + x.d + " dagen te laat" + (x.zonderAdres ? " — <b>geen e-mailadres gevonden</b>" : "")))
    + blok("Aandacht", rapport.aandacht.map(H).concat(rapport.opgemaakt.map(v => "Vordering " + (v.nr === 0 ? "voorschot" : "#" + v.nr) + (v.omschrijving ? " (" + H(v.omschrijving) + ")" : "") + " · " + H(pn(projecten.find(p => p.id === v.project_id))) + " staat sinds " + H(String(v.datum).split("-").reverse().join("/")) + " op 'Op te maken'" + (v.yuki && v.yuki.length ? " — Yuki-factuur " + v.yuki.map(y => H(y.factuurnummer) + " (" + eu(y.totaal_incl) + ")").join(", ") + " van dit project staat klaar: <a href=\"" + linkY + "\">koppelen met één klik</a>" : " — geen Yuki-factuur van dit project gevonden. Nog niet gefactureerd in Yuki? Al wel: zie <a href=\"" + linkY + "\">Facturen › Yuki-koppeling</a> (Op te maken)."))))
    + blok("Automatisch verwerkt", rapport.verwerkt.map(H))
    + (rapport.geenYuki ? "<p style=\"color:#767D78;font-size:12px\">Betalingen worden nog niet uit Yuki gehaald: zet de scripteigenschap YUKI_API_KEY en voer yukiApiTest() uit.</p>" : "")
    + "<p style=\"margin:22px 0\"><a href=\"" + link + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;display:inline-block\">Openen in het Planbord (Facturen)</a></p></div>";
  portaalMail(YUKI.REPORT_TO, "Facturen opvolgen" + (wacht ? " · " + wacht + " herinnering" + (wacht === 1 ? "" : "en") + " ter goedkeuring" : "") + (rapport.betaald.length ? " · " + rapport.betaald.length + " betaald" : ""), html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), html);
  rapport.bellen.forEach(x => { try { pbAdmin("/rest/v1/vorderingen?id=eq." + x.id, "patch", { opvolging_gemeld_op: new Date().toISOString() }, "return=minimal"); } catch (e) { } });   // pas na het versturen als gemeld noteren
}
/* =====================================================================
   Wekelijkse samenvatting voor klanten (script 034) — elke maandag rond 8 uur
   Per klant (contact met portaaltoegang, weekmail aan) en per lopend project: nieuwe verslagen, werfverslagen,
   documenten en facturen van de voorbije week, plus wat op hem wacht (akkoord, actiepunten, openstaande facturen).
   Niets nieuws en niets open → geen mail. De klant zet ze zelf uit in het portaal (Welkom › Op de hoogte blijven).
   Installatie: éénmaal weekoverzichtInstall() uitvoeren. Voorbeeld zonder iets te versturen naar klanten:
   weekoverzichtProef() — stuurt alle mails van deze week naar YUKI.REPORT_TO.
   ===================================================================== */
function weekoverzichtInstall() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "weekoverzicht").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("weekoverzicht").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  Logger.log("OK — wekelijkse trigger (maandag 8–9 u) aangemaakt. Voorbeeld bekijken: weekoverzichtProef().");
}
function weekoverzichtProef() { weekoverzicht(true); }
function weekoverzicht(proef) {
  const nu = Date.now(), DAG = 86400000; const iso = (t) => encodeURIComponent(new Date(t).toISOString());
  let contacten; try { contacten = pbAdmin("/rest/v1/contacten?weekmail=eq.true&actief=eq.true&user_id=not.is.null&email=not.is.null&select=id,naam,contactpersoon,email,user_id,weekmail_laatst,taal", "get") || []; }
  catch (e) { contacten = pbAdmin("/rest/v1/contacten?weekmail=eq.true&actief=eq.true&user_id=not.is.null&email=not.is.null&select=id,naam,contactpersoon,email,user_id,weekmail_laatst", "get") || []; }   // vóór script 036 (geen kolom taal)
  if (!contacten.length) return Logger.log("Geen klanten met de weekmail aan.");
  const klantIds = pbIn("/rest/v1/profiles?role=eq.klant&active=eq.true&", "id", contacten.map(c => c.user_id), "&select=id").map(x => x.id);
  const klanten = contacten.filter(c => klantIds.indexOf(c.user_id) >= 0 && (proef || !c.weekmail_laatst || nu - new Date(c.weekmail_laatst).getTime() > 5 * DAG));
  if (!klanten.length) return Logger.log("Niemand te mailen (al gemaild deze week of geen klantlogin).");
  const pcs = pbIn("/rest/v1/project_contacten?", "contact_id", klanten.map(c => c.id), "&rol=in.(bouwheer,contactpersoon)&select=project_id,contact_id");
  const pIds = [...new Set(pcs.map(x => x.project_id))]; if (!pIds.length) return Logger.log("Geen projecten.");
  const projecten = pbIn("/rest/v1/projecten?", "id", pIds, "&status=in.(lopend,offerte,on_hold)&select=id,nummer,klant,naam,lead,fase_nr,status");
  if (!projecten.length) return Logger.log("Geen lopende projecten.");
  const pidL = projecten.map(p => p.id); const vanaf = nu - 14 * DAG;
  const fasen = pbAdmin("/rest/v1/fasen?select=nr,naam", "get") || [];
  const profs = pbAdmin("/rest/v1/profiles?select=id,name&active=eq.true", "get") || [];
  const notities = pbIn("/rest/v1/notities?", "project_id", pidL, "&klant_zichtbaar=eq.true&gedeeld_op=gt." + iso(vanaf) + "&select=project_id,titel,soort,datum,gedeeld_op");
  const wvs = pbIn("/rest/v1/werfverslagen?", "project_id", pidL, "&klant_zichtbaar=eq.true&verzonden_op=gt." + iso(vanaf) + "&select=project_id,nr,titel,datum,verzonden_op");
  const docs = (pbIn("/rest/v1/documenten?", "project_id", pidL, "&gedeeld=eq.true&gedeeld_op=gt." + iso(vanaf) + "&select=project_id,naam,pad,gedeeld_op")).filter(x => x.pad !== "Documenten/Facturen");   // facturen staan al bij "Factuur …"
  const vords = pbIn("/rest/v1/vorderingen?", "project_id", pidL, "&status=neq.opgemaakt&select=project_id,nr,soort,omschrijving,datum,factuurnummer,bedrag_excl,btw_bedrag,status,vervaldag");
  const gks = pbIn("/rest/v1/goedkeuringen?", "project_id", pidL, "&status=eq.open&select=project_id,titel,totaal_incl,geldig_tot");
  const kIds = klanten.map(c => c.id); const taken = pbIn("/rest/v1/taken?", "project_id", pidL, "&contact_id=not.is.null&status=neq.done&select=project_id,contact_id,titel,eind").filter(t => kIds.indexOf(t.contact_id) >= 0);
  let wfotos = []; try { wfotos = pbIn("/rest/v1/werf_fotos?", "project_id", pidL, "&gedeeld_klant=eq.true&gedeeld_op=gt." + iso(vanaf) + "&select=project_id,gedeeld_op"); } catch (e) { }   // script 036 (gedeeld_op = moment van delen met de klant)
  let kzOpen = []; try { kzOpen = pbIn("/rest/v1/keuzes?", "project_id", pidL, "&status=eq.open&select=project_id,onderwerp,deadline"); } catch (e) { }   // script 035
  const vandaag = Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd");
  const d = (s) => s ? String(s).slice(8, 10) + "/" + String(s).slice(5, 7) + "/" + String(s).slice(0, 4) : "";
  const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const na = (t, since) => t && new Date(t).getTime() > since;
  const FASE_EN = { "Ondertekenen contract": "Contract signing", "Opmeting": "Survey", "Ontwerpfase": "Design phase", "Bespreking voorontwerp": "Preliminary design review", "Definitief ontwerp": "Final design", "Ruwbouw": "Structural works", "Buitenschrijnwerk": "Exterior joinery", "Technieken": "Building services", "Bezetting": "Plastering", "Vloeren": "Flooring", "Opmeting maatwerk": "Custom joinery survey", "Installatie maatwerk": "Custom joinery installation", "Afwerking": "Finishing", "Kennismaking": "Introduction", "Voorontwerp": "Preliminary design", "Meetstaat en offerte": "Bill of quantities and quotation", "Uitvoering": "Execution", "Oplevering": "Handover", "Waarborgtermijn": "Warranty period" };   // fasenamen in de Engelse mail (zelfde als klant/i18n-en.js)
  const TXT = {
    nl: { beste: "Beste", week: "Je week bij BROS voor", stap: "je project zit in stap", nieuw: "Nieuw sinds de vorige keer", wacht: "Wat op je wacht", knop: "Naar je klantenportaal", voet: "Je krijgt deze samenvatting elke maandag als er iets nieuws is. Liever niet? Zet ze uit in je portaal onder Welkom › Op de hoogte blijven.", onderwerp: "Je week bij BROS", verslag: "Verslag", werfverslag: "Werfverslag", doc1: "Nieuw document", docs: "nieuwe documenten", factuur: "Factuur", incl: "incl. btw", excl: "excl. btw", akkoord: "Wacht op je akkoord", voor: "graag vóór", open: "staat open", vervallen: "vervallen sinds", tebetalen: "te betalen vóór", actie1: "Jouw actiepunt", acties: "actiepunten voor jou", tegen: "tegen", fotos: "nieuwe foto's van de werf", foto1: "nieuwe foto van de werf", keuze: "Wacht op je keuze", team: "Het team", portaal: "Portaal" },
    en: { beste: "Dear", week: "Your week with BROS for", stap: "your project is in step", nieuw: "New since last time", wacht: "Waiting for you", knop: "Go to your client portal", voet: "You receive this summary every Monday when there is something new. Prefer not to? Turn it off in your portal under Welcome › Stay informed.", onderwerp: "Your week with BROS", verslag: "Report", werfverslag: "Site report", doc1: "New document", docs: "new documents", factuur: "Invoice", incl: "incl. VAT", excl: "excl. VAT", akkoord: "Awaiting your approval", voor: "please before", open: "is open", vervallen: "overdue since", tebetalen: "due by", actie1: "Your action item", acties: "action items for you", tegen: "by", fotos: "new photos from the site", foto1: "new photo from the site", keuze: "Awaiting your choice", team: "The team", portaal: "Portal" } };
  let mails = 0; const gemaild = {};   // één mail per e-mailadres en project (ook bij twee rollen of twee contactfiches)
  let quotumOp = false;
  klanten.forEach(c => { if (quotumOp) return; let fout = false, verstuurd = false; try {
    const since = Math.max(nu - 14 * DAG, c.weekmail_laatst ? new Date(c.weekmail_laatst).getTime() : nu - 7 * DAG); const T = TXT[c.taal === "en" ? "en" : "nl"];
    [...new Set(pcs.filter(x => x.contact_id === c.id).map(x => x.project_id))].forEach(pid => {
      const p = projecten.find(y => y.id === pid); if (!p) return;
      const sleutel = String(c.email).trim().toLowerCase() + "|" + p.id; if (gemaild[sleutel]) return;
      const nieuw = [], wacht = [];
      notities.filter(n => n.project_id === p.id && na(n.gedeeld_op, since)).forEach(n => nieuw.push(T.verslag + ": " + H(n.titel || T.verslag.toLowerCase()) + (n.datum ? " (" + d(n.datum) + ")" : "")));
      wvs.filter(w => w.project_id === p.id && na(w.verzonden_op, since)).forEach(w => nieuw.push(T.werfverslag + " " + H(w.nr || "") + (w.titel ? ": " + H(w.titel) : "") + (w.datum ? " (" + d(w.datum) + ")" : "")));
      const nd = docs.filter(x2 => x2.project_id === p.id && na(x2.gedeeld_op, since)); if (nd.length) nieuw.push(nd.length === 1 ? T.doc1 + ": " + H(nd[0].naam) : nd.length + " " + T.docs + " (" + nd.slice(0, 3).map(x2 => H(x2.naam)).join(", ") + (nd.length > 3 ? ", …" : "") + ")");
      const nf = wfotos.filter(x2 => x2.project_id === p.id && na(x2.gedeeld_op, since)).length; if (nf) nieuw.push(nf + " " + (nf === 1 ? T.foto1 : T.fotos));
      const bedrag = (v) => v.btw_bedrag != null && v.bedrag_excl != null ? eu(Number(v.bedrag_excl) + Number(v.btw_bedrag)) + " " + T.incl : v.bedrag_excl != null ? eu(v.bedrag_excl) + " " + T.excl : "";
      vords.filter(v => v.project_id === p.id && v.datum && new Date(v.datum + "T23:59:59Z").getTime() > since).forEach(v => nieuw.push(T.factuur + " " + H(v.factuurnummer || v.nr) + " · " + bedrag(v)));
      gks.filter(g => g.project_id === p.id && !(g.geldig_tot && g.geldig_tot < vandaag)).forEach(g => wacht.push(T.akkoord + ": " + H(g.titel) + " · " + eu(g.totaal_incl) + " " + T.incl + (g.geldig_tot ? " — " + T.voor + " " + d(g.geldig_tot) : "")));
      kzOpen.filter(k => k.project_id === p.id).forEach(k => wacht.push(T.keuze + ": " + H(k.onderwerp) + (k.deadline ? " — " + T.voor + " " + d(k.deadline) : "")));
      vords.filter(v => v.project_id === p.id && v.status === "verzonden").forEach(v => wacht.push(T.factuur + " " + H(v.factuurnummer || v.nr) + " " + T.open + " · " + bedrag(v) + (v.vervaldag ? (v.vervaldag < vandaag ? " — <b>" + T.vervallen + " " + d(v.vervaldag) + "</b>" : " — " + T.tebetalen + " " + d(v.vervaldag)) : "")));
      const mt = taken.filter(t => t.project_id === p.id && t.contact_id === c.id); if (mt.length) wacht.push((mt.length === 1 ? T.actie1 + ": " : mt.length + " " + T.acties + ": ") + mt.slice(0, 4).map(t => H(t.titel) + (t.eind ? " (" + T.tegen + " " + d(t.eind) + ")" : "")).join(", "));
      if (!nieuw.length && !wacht.length) return;
      const proj = (p.klant || "") + (p.naam && p.naam !== p.klant ? " · " + p.naam : ""); const fase = fasen.find(f => f.nr === p.fase_nr); const lead = profs.find(u => u.id === p.lead);
      const naam = c.contactpersoon || c.naam; const lijst = (a) => "<ul style=\"padding-left:18px;margin:6px 0 16px\">" + a.map(t => "<li style=\"margin:4px 0\">" + t + "</li>").join("") + "</ul>";
      const html = "<div style=\"font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1E1C;max-width:640px\"><p>" + T.beste + " " + H(naam) + ",</p>"
        + "<p>" + T.week + " <b>" + H(proj) + "</b>" + (fase && (p.status === "lopend" || p.status === "voorlopig") ? " — " + T.stap + " " + fase.nr + ": " + H((T === TXT.en && FASE_EN[fase.naam]) || fase.naam) : "") + ".</p>"
        + (nieuw.length ? "<h3 style=\"font-size:15px;margin:18px 0 0\">" + T.nieuw + "</h3>" + lijst(nieuw) : "")
        + (wacht.length ? "<h3 style=\"font-size:15px;margin:18px 0 0\">" + T.wacht + "</h3>" + lijst(wacht) : "")
        + "<p style=\"margin:24px 0\"><a href=\"" + PORTAAL.URL + "\" style=\"background:#1B1E1C;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block\">" + T.knop + "</a></p>"
        + "<p>" + H(lead ? lead.name : T.team) + " — BROS</p><p style=\"color:#767D78;font-size:12px\">" + T.voet + "</p></div>";
      const tekst = T.beste + " " + naam + ",\n\n" + T.week + " " + proj + ".\n\n" + (nieuw.length ? T.nieuw + ":\n- " + nieuw.join("\n- ") + "\n\n" : "") + (wacht.length ? T.wacht + ":\n- " + wacht.join("\n- ") + "\n\n" : "") + T.portaal + ": " + PORTAAL.URL + "\n\nBROS";
      const naar = proef ? YUKI.REPORT_TO : String(c.email).trim();
      if (!mailRuimte(1)) { quotumOp = true; fout = true; return; }   // 1.48: quotum op — deze klant (en de rest) later, niet als gemaild zetten
      gemaild[sleutel] = true;
      portaalMail(naar, (proef ? "[PROEF voor " + c.email + "] " : "") + T.onderwerp + " · " + proj, tekst.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"), html); mails++; verstuurd = true;
    });
    } catch (e) { fout = true; Logger.log("Weekoverzicht " + c.email + ": " + e); }
    if (!proef && (!fout || verstuurd)) { try { pbAdmin("/rest/v1/contacten?id=eq." + c.id, "patch", { weekmail_laatst: new Date().toISOString() }); } catch (e) { Logger.log("weekmail_laatst " + c.email + ": " + e); } }   // 1.48: al iets verstuurd → als gemaild markeren (geen dubbele mails bij het inhalen)
  });
  Logger.log(mails + " weekoverzicht(en) " + (proef ? "als proef naar " + YUKI.REPORT_TO : "verstuurd") + ".");
}
/** Pdf-dossier in het portaal: één gedeeld document ophalen (pdf, afbeelding als jpg ≤2000 px, Google-document als pdf).
 *  Enkel voor een actieve klant/aannemer, enkel documenten die hij via zijn eigen view (klant_documenten / aan_documenten)
 *  mag zien, max. 25 MB, max. 150 per uur per login. */
function portaalBestand(body) {
  const wie = callerAny(body.token);
  const team = wie.role === "beheer" || wie.role === "medewerker";   // script 039: het team haalt een pdf uit de projectmap om als overeenkomst voor te leggen
  if (wie.role !== "klant" && wie.role !== "aannemer" && !team) return { ok: false, error: "Geen toegang." };
  if (!quotum("bestand:" + wie.id, 150, 3600)) return { ok: false, error: "Even geduld: te veel bestanden in korte tijd." };
  const docId = uuid(body.id);
  if (!team) {
    const view = wie.role === "klant" ? "klant_documenten" : "aan_documenten";
    const zicht = (pbReq("/rest/v1/" + view + "?id=eq." + docId + "&select=id,naam", "get", null, body.token) || [])[0];
    if (!zicht) return { ok: false, error: "Geen toegang tot dit document." };
  }
  const d = (pbAdmin("/rest/v1/documenten?id=eq." + docId + "&select=drive_id,naam", "get") || [])[0];
  if (!d || !d.drive_id) return { ok: false, error: "Document niet gevonden." };
  onderProjecten(d.drive_id);
  const token = ScriptApp.getOAuthToken(); const hdr = { Authorization: "Bearer " + token };
  const base = "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(d.drive_id);
  const meta = JSON.parse(UrlFetchApp.fetch(base + "?supportsAllDrives=true&fields=mimeType,size,thumbnailLink", { headers: hdr, muteHttpExceptions: true }).getContentText() || "{}");
  const mt = String(meta.mimeType || ""); let r;
  if (mt === "application/pdf") {
    if (Number(meta.size) > 25e6) return { ok: false, error: "Te groot voor een dossier (max. 25 MB): " + d.naam };
    r = UrlFetchApp.fetch(base + "?alt=media&supportsAllDrives=true", { headers: hdr, muteHttpExceptions: true });
  } else if (/^image\//.test(mt)) {
    if (meta.thumbnailLink) r = UrlFetchApp.fetch(String(meta.thumbnailLink).replace(/=s\d+(-[a-z]+)?$/, "=s2000"), { headers: hdr, muteHttpExceptions: true });
    if ((!r || r.getResponseCode() >= 300) && /^image\/(jpeg|png)$/.test(mt) && Number(meta.size) <= 15e6) r = UrlFetchApp.fetch(base + "?alt=media&supportsAllDrives=true", { headers: hdr, muteHttpExceptions: true });
  } else if (/^application\/vnd\.google-apps\.(document|presentation|spreadsheet|drawing)$/.test(mt)) {
    r = UrlFetchApp.fetch(base + "/export?mimeType=application%2Fpdf", { headers: hdr, muteHttpExceptions: true });
  } else return { ok: false, overslaan: true, error: "Dit bestandstype kan niet in een pdf: " + d.naam };
  if (!r || r.getResponseCode() >= 300) return { ok: false, error: "Bestand kon niet gelezen worden: " + d.naam };
  const blob = r.getBlob(); const bytes = blob.getBytes();
  if (bytes.length > 25e6) return { ok: false, error: "Te groot voor een dossier (max. 25 MB): " + d.naam };
  let mime = String(blob.getContentType() || "").split(";")[0];
  if (mt === "application/pdf" || /google-apps/.test(mt)) mime = "application/pdf";
  else if ((bytes[0] & 0xff) === 0x89 && (bytes[1] & 0xff) === 0x50) mime = "image/png"; else mime = "image/jpeg";
  return { ok: true, naam: d.naam, mime: mime, b64: Utilities.base64Encode(bytes) };
}
/** 1.71: documenten die het portaal zelf kan tonen (pdf, beeld, Google-document) worden NIET meer openbaar gedeeld: het portaal haalt
 *  ze op via de actie "bestand" (enkel na login). Scripteigenschap DOCUMENTEN_PRIVE = "nee" zet het oude gedrag terug. */
const docPrive = () => instelling("DOCUMENTEN_PRIVE", "ja") !== "nee";
const docPortaalBaar = (mt) => mt === "application/pdf" || /^image\/(jpeg|png)$/.test(mt) || /^application\/vnd\.google-apps\.(document|presentation|spreadsheet|drawing)$/.test(mt);
/** Bestand delen met de klant: "iedereen met de link mag lezen" aan- of uitzetten. */
function portaalShare(body) {
  caller(body.token, false);
  const id = String(body.fileId || ""); if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return { ok: false, error: "Geen bestand." };
  if (id === CONFIG.PROJECTEN_FOLDER_ID || id === CONFIG.SJABLOON_FOLDER_ID) return { ok: false, error: "Een map kan je niet delen." };
  onderProjecten(id);
  const token = ScriptApp.getOAuthToken(); const base = "https://www.googleapis.com/drive/v3/files/" + id;
  const meta = JSON.parse(UrlFetchApp.fetch(base + "?supportsAllDrives=true&fields=mimeType", { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true }).getContentText() || "{}");
  if (!meta.mimeType || meta.mimeType === "application/vnd.google-apps.folder") return { ok: false, error: "Een map kan je niet delen, enkel losse bestanden." };
  if (body.on && docPrive() && docPortaalBaar(meta.mimeType)) {   // 1.71: geen openbare link nodig — het portaal toont het via de actie "bestand"
    const r = UrlFetchApp.fetch(base + "/permissions/anyoneWithLink?supportsAllDrives=true", { method: "delete", headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300 && r.getResponseCode() !== 404) throw new Error("Drive: " + r.getContentText().slice(0, 200));
    return { ok: true, prive: true };
  }
  if (body.on) {
    const r = UrlFetchApp.fetch(base + "/permissions?supportsAllDrives=true", { method: "post", contentType: "application/json", payload: JSON.stringify({ role: "reader", type: "anyone" }), headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) throw new Error("Drive: " + r.getContentText().slice(0, 200));
  } else {
    const r = UrlFetchApp.fetch(base + "/permissions/anyoneWithLink?supportsAllDrives=true", { method: "delete", headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300 && r.getResponseCode() !== 404) throw new Error("Drive: " + r.getContentText().slice(0, 200));
  }
  return { ok: true };
}

/** Eénmalig (en na elk lek) uitvoeren in de editor, nadat de scripteigenschap SERVICE_KEY gezet is:
 *  test de secret key, maakt een nieuw Drive-secret (scripteigenschap + Planbord → Instellingen → Drive) en een nieuw
 *  bot-wachtwoord (scripteigenschap + Supabase), en test de bot-login. Niets geheims komt in het Logboek.
 *  Daarna: Implementeren → Implementaties beheren → potlood → Nieuwe versie. */
function sleutelsInstellen() {
  if (!geheim("SERVICE_KEY")) throw new Error("Zet eerst de secret key van Supabase als scripteigenschap: tandwiel 'Projectinstellingen' (links) → onderaan 'Scripteigenschappen' → 'Scripteigenschap toevoegen' → naam SERVICE_KEY, waarde sb_secret_… → Opslaan. Voer daarna sleutelsInstellen opnieuw uit.");
  if (geheim("SERVICE_KEY").indexOf("sb_secret_") !== 0) Logger.log("Let op: SERVICE_KEY begint niet met sb_secret_ — is het wel de secret key?");
  pbAdmin("/rest/v1/instellingen?key=eq.app&select=key", "get");   // secret key werkt?
  Logger.log("1/3 Secret key van Supabase werkt.");
  const secret = willekeurig(); const nu = new Date().toISOString();
  const cur = (pbAdmin("/rest/v1/instellingen?key=eq.drive&select=value", "get") || [])[0];
  const value = Object.assign({}, (cur && cur.value) || {}, { secret: secret });
  if (cur) pbAdmin("/rest/v1/instellingen?key=eq.drive", "patch", { value: value, updated_at: nu });
  else pbAdmin("/rest/v1/instellingen", "post", { key: "drive", value: value, updated_at: nu });
  PropertiesService.getScriptProperties().setProperty("DRIVE_SECRET", secret); _geheimen = null;
  Logger.log("2/3 Nieuw Drive-secret bewaard in het script en in het Planbord (Instellingen → Drive)" + (value.url ? "." : " — vul daar nog de Web app-URL in."));
  botWachtwoordVernieuwen(); pbLogin();
  Logger.log("3/3 Nieuw wachtwoord voor de bot-login " + YUKI.BOT_EMAIL + " gezet en getest.\nKlaar. Nu nog: Implementeren → Implementaties beheren → potlood → Nieuwe versie → Implementeren. Wie het Planbord open heeft, herlaadt één keer.");
}
/** Nieuw wachtwoord voor de bot-login (YUKI.BOT_EMAIL): in Supabase en als scripteigenschap BOT_PASSWORD; heft een eventuele ban op.
 *  Wordt aangeroepen door sleutelsInstellen(); het wachtwoord komt nergens in beeld. */
function botWachtwoordVernieuwen() {
  const email = String(YUKI.BOT_EMAIL || "").trim().toLowerCase(); if (!email || email === "vul-in") throw new Error("YUKI.BOT_EMAIL is niet ingevuld.");
  const users = pbAdmin("/auth/v1/admin/users?page=1&per_page=1000", "get"); const lijst = (users && users.users) || users || [];
  const u = lijst.find(x => String(x.email || "").toLowerCase() === email); if (!u) throw new Error("Geen login gevonden voor " + email);
  const pw = willekeurig();
  pbAdmin("/auth/v1/admin/users/" + u.id, "put", { password: pw, ban_duration: "none" });
  PropertiesService.getScriptProperties().setProperty("BOT_PASSWORD", pw); _geheimen = null;
}
function yukiInstall() {
  GmailApp.createLabel(YUKI.LABEL); GmailApp.createLabel(YUKI.LABEL_CHECK);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "yukiSync").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("yukiSync").timeBased().everyHours(1).create();
  Logger.log("OK — label en uurlijkse trigger aangemaakt. Test nu met yukiSync().");
}
function yukiSync() {
  onderhoud(false);   // 1.48: hartslag — draait elk uur, ook 's nachts en in het weekend
  if (yukiMailbox() === "archief") return Logger.log("Yuki-mails worden gelezen door het archief-script (archief@bros.be) — hier niets te doen.");   // 1.50.1
  const label = GmailApp.getUserLabelByName(YUKI.LABEL) || GmailApp.createLabel(YUKI.LABEL);
  const labelCheck = GmailApp.getUserLabelByName(YUKI.LABEL_CHECK) || GmailApp.createLabel(YUKI.LABEL_CHECK);
  const threads = GmailApp.search(YUKI.QUERY, 0, 30);
  if (!threads.length) return Logger.log("Geen nieuwe Yuki-facturen.");
  const facturen = [], verdacht = [], t0 = Date.now();
  threads.forEach(t => t.getMessages().forEach(m => {
    if (Date.now() - t0 > 240000) return;   // 1.48: binnen de 6-minutenlimiet blijven; de rest (zonder label) volgt bij de volgende run
    // enkel mails die echt via Yuki verstuurd zijn (afzender, antwoordadres, Sender of Return-Path bij yukiworks); het onderwerp alleen volstaat niet
    const kop = [m.getFrom(), m.getReplyTo(), m.getHeader("Sender"), m.getHeader("Return-Path")].join(" ");
    if (!/yukiworks\./i.test(kop) || m.getSubject().indexOf("Factuur van BROS") < 0) { Logger.log("Overgeslagen (niet van Yuki): " + m.getFrom() + " · " + m.getSubject()); return; }
    // 1.48: "yukiworks" in een kopregel kan iedereen zelf zetten — enkel automatisch verwerken als Gmail de handtekening (DKIM/SPF/DMARC) van yukiworks bevestigde
    if (!yukiEcht(m)) { const body = m.getPlainBody() || ""; verdacht.push({ thread: t, factuurnummer: ((body.match(/Factuurnummer\s*:\s*([0-9A-Za-z\-\/]+)/) || [])[1] || "?").trim(), klant: (m.getSubject().match(/Factuur voor\s+(.+)$/) || [])[1] || m.getFrom(), totaal_incl: yukiNum((body.match(/Totaalbedrag\s*:\s*EUR\s*([0-9\.\s]+,\d{2})/) || [])[1] || "0,00"), resultaat: "te bekijken", reden: "afzender niet bevestigd door Gmail (geen geldige Yuki-handtekening) — niet automatisch verwerkt. Komt hij echt van Yuki, koppel hem dan zelf in het Planbord." }); return; }
    const f = yukiParse(m); if (f) { f.thread = t; facturen.push(f); }
  }));
  verdacht.forEach(v => { v.thread.addLabel(labelCheck); yukiBewaarVerdacht(v); });
  if (!facturen.length) { if (verdacht.length) yukiRapporteer(verdacht.map(v => { const o = Object.assign({}, v); delete o.thread; return o; })); return Logger.log("Geen facturen herkend in " + threads.length + " mails."); }
  // zelfde factuur in meerdere mails (bv. doorgestuurd én via filter): één keer verwerken, alle mails labelen
  const perNr = {}; facturen.forEach(f => { (perNr[f.factuurnummer] = perNr[f.factuurnummer] || []).push(f); });
  const uniek = Object.keys(perNr).map(nr => perNr[nr][0]);
  const rapport = yukiKoppel(uniek);
  rapport.forEach(r => { const ok = r.resultaat === "gekoppeld" || r.resultaat === "al gekoppeld"; perNr[r.factuurnummer].forEach(f => f.thread.addLabel(ok ? label : labelCheck)); });
  yukiRapporteer(rapport.concat(verdacht.map(v => { const o = Object.assign({}, v); delete o.thread; return o; })));
}
/** Heeft Gmail bevestigd dat de mail echt van Yuki komt? Enkel de bovenste resultaten (door Gmail zelf toegevoegd), met een verankerd domein:
 *  - DKIM of SPF geslaagd voor (een subdomein van) yukiworks.be/.nl, of
 *  - DMARC geslaagd voor bros.be (Yuki verstuurt "namens" accounting@bros.be — enkel wie bros.be toelaat, haalt dat) samen met een yukiworks-spoor
 *    (zo komt ook een via info@bros.be doorgestuurde factuur door). */
const YUKI_DOM = "(?:[\\w-]+\\.)*yukiworks\\.(?:be|nl)(?![\\w.-])";
function yukiEcht(m) {
  let ar = "", arc = ""; try { ar = String(m.getHeader("Authentication-Results") || ""); arc = String(m.getHeader("ARC-Authentication-Results") || ""); } catch (e) { }
  const yuki = (re) => new RegExp(re.replace("YUKI", YUKI_DOM), "i");
  const direct = yuki("dkim=pass[^;]*header\\.[di]=@?YUKI").test(ar) || yuki("spf=pass[^;]*smtp\\.mailfrom=(?:[^;\\s@]*@)?YUKI").test(ar) || yuki("dmarc=pass[^;]*header\\.from=YUKI").test(ar);
  const brosDmarc = /dmarc=pass[^;]*header\.from=bros\.be(?![\w.-])/i.test(ar) && (yuki("(?:dkdomain|spfdomain|header\\.[di]|mailfrom)=@?(?:[^;\\s@]*@)?YUKI").test(ar + " " + arc));
  return direct || brosDmarc;   // (viaArc alleen volstaat niet: de samenvatting kan door een vreemde ARC-server beweerd worden)
}
/** Haalt nummer, datum, klant en bedragen uit de mail (en de pdf-bijlage als die leesbaar is). */
function yukiParse(m) {
  const body = m.getPlainBody() || ""; const subj = m.getSubject() || "";
  const nr = (body.match(/Factuurnummer\s*:\s*([0-9A-Za-z\-\/]+)/) || [])[1];
  const dat = (body.match(/Datum\s*:\s*(\d{2})-(\d{2})-(\d{4})/) || []);
  const tot = (body.match(/Totaalbedrag\s*:\s*EUR\s*([0-9\.\s]+,\d{2})/) || [])[1];
  if (!nr || !tot) return null;
  const f = { factuurnummer: nr.trim(), datum: dat.length ? dat[3] + "-" + dat[2] + "-" + dat[1] : null, totaal_incl: yukiNum(tot), klant: (subj.match(/Factuur voor\s+(.+)$/) || [])[1] || "", onderwerp: subj, mail: m.getId() };
  // betaalgegevens voor het klantenportaal (script 034): gestructureerde mededeling en vervaldag uit de mail
  f.mededeling = yukiOgm(body); f.vervaldag = yukiVervaldag(body);
  // pdf lezen via Drive (OCR/conversie naar Google Doc): klant, maatstaf, btw, omschrijvingen
  try {
    const pdf = m.getAttachments().find(a => /\.pdf$/i.test(a.getName()) && /factuur/i.test(a.getName()));
    if (pdf) f.pdfBlob = pdf.copyBlob();
    if (pdf) { const txt = yukiPdfText(pdf); if (txt) { f.pdf_tekst = txt.slice(0, 4000); f.pdf_vol = txt.slice(0, 40000);
      if (!f.mededeling) f.mededeling = yukiOgm(txt); if (!f.vervaldag) f.vervaldag = yukiVervaldag(txt);
      const tot2 = txt.match(/Totaal\s+€\s*([0-9\.\s]+,\d{2})\s+€\s*([0-9\.\s]+,\d{2})\s+€\s*([0-9\.\s]+,\d{2})/);
      if (tot2) { f.excl = yukiNum(tot2[1]); f.btw = yukiNum(tot2[2]); }
      const first = txt.split("\n").map(s => s.trim()).filter(Boolean)[0]; if (first && !f.klant) f.klant = first;
      f.projectnummers = txt.match(/\b\d{6}\b/g) || []; } }
  } catch (e) { f.pdf_fout = String(e); }
  return f;
}
/** Belgische gestructureerde mededeling (+++123/4567/89012+++), enkel met een geldig controlegetal (modulo 97). */
/** Extra zekerheid vóór een factuur-pdf bij de klant komt: vermeldt de pdf het factuurnummer niet, of een geldige Belgische rekening
 *  die niet die van BROS is (Instellingen › Klantenportaal), dan niet delen. Geeft de reden terug, of "" als alles klopt of de pdf niet leesbaar was. */
function yukiPdfVerdacht(f) {
  const t = String(f.pdf_vol || f.pdf_tekst || ""); if (!t.trim()) return "";
  if (t.replace(/\s+/g, "").indexOf(String(f.factuurnummer || "").replace(/\s+/g, "")) < 0) return "de factuur-pdf vermeldt het factuurnummer niet";
  let eigen = ""; try { eigen = String((((pbAdmin("/rest/v1/instellingen?key=eq.portaal&select=value", "get") || [])[0] || {}).value || {}).iban || "").replace(/\s+/g, "").toUpperCase(); } catch (e) { }
  if (!eigen) return "";
  const geldig = (x) => { const r = (x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55)); let m = 0; for (let i = 0; i < r.length; i++) m = (m * 10 + Number(r[i])) % 97; return m === 1; };
  const vreemd = (t.toUpperCase().match(/\bBE\d{2}(?:[ \u00A0]?\d{4}){3}\b/g) || []).map(x => x.replace(/\s+/g, "")).filter(x => geldig(x) && x !== eigen);
  return vreemd.length ? "de factuur-pdf vermeldt een andere rekening (" + vreemd[0].slice(0, 4) + "…" + vreemd[0].slice(-4) + ") dan die van BROS" : "";
}
function yukiOgm(txt) {
  const re = /(?:\+{3}|\*{3})\s*(\d{3})\s*\/\s*(\d{4})\s*\/\s*(\d{5})\s*(?:\+{3}|\*{3})/g; let m;
  while ((m = re.exec(String(txt || "")))) { const d = m[1] + m[2] + m[3]; if ((Number(d.slice(0, 10)) % 97 || 97) === Number(d.slice(10))) return "+++" + m[1] + "/" + m[2] + "/" + m[3] + "+++"; }
  return null;
}
/** Vervaldag zoals Yuki ze vermeldt (vervaldatum / te betalen voor / uiterste betaaldatum …), als jjjj-mm-dd. */
function yukiVervaldag(txt) {
  const m = String(txt || "").match(/(?:verval\s*(?:datum|dag)|uiterste\s*betaal\s*(?:datum|dag)|te\s+betalen\s+(?:voor|tegen|uiterlijk(?:\s+op)?)|betaalbaar\s+(?:voor|tegen)|due\s*date)\s*:?\s*(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/i);
  if (!m) return null; const p2 = (x) => ("0" + x).slice(-2); const iso = m[3] + "-" + p2(m[2]) + "-" + p2(m[1]);
  return isNaN(new Date(iso + "T12:00:00Z").getTime()) ? null : iso;
}
/** Factuur-pdf in de projectmap (Documenten/Facturen) zetten, delen met de klant en als document in het Planbord registreren. */
function yukiPdfBewaren(f, p, token) {
  if (!f.pdfBlob || !p) return null;
  if (!p.drive_folder_id) { try { projectMapAuto(p); } catch (e) { } }   // 1.67: bestaande map met exact die naam → automatisch koppelen
  if (!p.drive_folder_id) { f.pdfReden = YUKI_GEEN_MAP; return null; }
  onderProjecten(p.drive_folder_id);
  const map = subfolder(DriveApp.getFolderById(p.drive_folder_id), "Documenten/Facturen");
  const naam = "Factuur " + String(f.factuurnummer).replace(/[\\\/:*?"<>|]/g, "-") + ".pdf";
  const bestaand = map.getFilesByName(naam); let file = null;
  while (bestaand.hasNext() && !file) { const x = bestaand.next(); if (!x.isTrashed()) file = x; }   // niet uit de prullenbak
  if (!file) file = map.createFile(f.pdfBlob.setName(naam));
  if (!docPrive()) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);   // 1.71: enkel nog als DOCUMENTEN_PRIVE = "nee" (het portaal toont de pdf via de actie "bestand")
  const nu = new Date().toISOString();
  const rij = { project_id: p.id, drive_id: file.getId(), naam: naam, pad: "Documenten/Facturen", url: file.getUrl(), mime: "application/pdf", grootte: file.getSize(), gewijzigd: nu, gesynct_op: nu, gedeeld: true, gedeeld_op: nu, gemeld_klant: true };
  const r = pbReq("/rest/v1/documenten?on_conflict=project_id,drive_id", "post", rij, token, "resolution=merge-duplicates,return=representation");
  return r && r[0] ? r[0].id : null;
}
/** Betaalgegevens (mededeling, vervaldag, pdf) bewaren bij een gekoppelde vordering — los van de koppeling zelf,
 *  zodat een ontbrekend script 034 de koppeling nooit doet mislukken. Geeft een opmerking terug als iets niet lukte. */
function yukiBetaalgegevens(f, v, p, token, bedrag) {
  const extra = {}; let opm = "";
  // te betalen bedrag = het totaal op de Yuki-factuur: btw = totaal − excl (dan klopt de QR-code in het portaal op de cent)
  if (bedrag != null && f.totaal_incl != null && v.btw_bedrag == null) { const b = yukiR2(Number(f.totaal_incl) - Number(bedrag)); if (Math.abs(b) < Math.abs(Number(f.totaal_incl))) extra.btw_bedrag = b; }
  if (f.mededeling && !v.mededeling) extra.mededeling = f.mededeling;
  if (f.vervaldag && !v.vervaldag) extra.vervaldag = f.vervaldag;
  const pdfNiet = f.pdfBlob && !v.factuur_document ? yukiPdfVerdacht(f) : ""; if (pdfNiet) opm += "pdf niet gedeeld met de klant: " + pdfNiet + " — kijk de mail na ";
  try { if (f.pdfBlob && !v.factuur_document && !pdfNiet) { const doc = yukiPdfBewaren(f, p, token); if (doc) extra.factuur_document = doc; } } catch (e) { opm += "factuur-pdf niet bewaard (" + String(e.message || e).slice(0, 120) + ") "; }
  if (Object.keys(extra).length) { try { pbReq("/rest/v1/vorderingen?id=eq." + v.id, "patch", extra, token, "return=minimal"); } catch (e) { opm += "betaalgegevens niet bewaard — is script 034 uitgevoerd? "; } }
  if (!f.mededeling && !v.mededeling) opm += "geen gestructureerde mededeling gevonden ";
  if (p && p.mapGekoppeld) opm += "Drive-map PROJECTEN/" + p.mapGekoppeld + " automatisch gekoppeld aan het project ";
  return opm.trim();
}
/** Eenmalig (editor): betaalgegevens aanvullen voor facturen die al vóór script 034 gekoppeld werden (laatste 180 dagen). */
function yukiBetaalgegevensAanvullen() {
  const token = pbLogin();
  const vorderingen = pbAll("/rest/v1/vorderingen?select=*&factuurnummer=not.is.null", token);
  const projecten = pbAll("/rest/v1/projecten?select=id,nummer,klant,drive_folder_id,drive_map", token);
  const threads = GmailApp.search('subject:"Factuur van BROS" newer_than:180d', 0, 100); let n = 0;
  threads.forEach(t => t.getMessages().forEach(m => {
    const kop = [m.getFrom(), m.getReplyTo(), m.getHeader("Sender"), m.getHeader("Return-Path")].join(" ");
    if (!/yukiworks\./i.test(kop)) return;
    const f = yukiParse(m); if (!f) return;
    const v = vorderingen.find(x => String(x.factuurnummer).trim() === f.factuurnummer); if (!v || (v.mededeling && v.vervaldag && v.factuur_document)) return;
    const opm = yukiBetaalgegevens(f, v, projecten.find(p => p.id === v.project_id), token); n++;
    Object.assign(v, { mededeling: v.mededeling || f.mededeling, vervaldag: v.vervaldag || f.vervaldag, factuur_document: v.factuur_document || "x" });
    Logger.log("Factuur " + f.factuurnummer + ": " + (opm || "aangevuld"));
  }));
  Logger.log(n + " factuur/facturen aangevuld.");
}
function yukiNum(s) { return Number(String(s).replace(/[\s\.]/g, "").replace(",", ".")); }
/** Pdf → tekst: uploaden als Google Doc (conversie + OCR), exporteren als tekst, weer verwijderen. */
function yukiPdfText(blob) {
  const token = ScriptApp.getOAuthToken(); const boundary = "planbord" + Date.now();
  const meta = JSON.stringify({ name: "tmp-" + blob.getName(), mimeType: "application/vnd.google-apps.document" });
  const body = Utilities.newBlob("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + boundary + "\r\nContent-Type: application/pdf\r\n\r\n").getBytes()
    .concat(blob.getBytes()).concat(Utilities.newBlob("\r\n--" + boundary + "--").getBytes());
  const up = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=nl", { method: "post", contentType: "multipart/related; boundary=" + boundary, payload: body, headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
  const j = JSON.parse(up.getContentText()); if (!j.id) throw new Error("pdf-conversie: " + up.getContentText().slice(0, 200));
  try { const ex = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + j.id + "/export?mimeType=text/plain", { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true }); return ex.getContentText(); }
  finally { UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + j.id, { method: "delete", headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true }); }
}
/* ---- Planbord-database (Supabase REST) ---- */
function pbReq(path, method, body, token, prefer) {
  const headers = { apikey: YUKI.PLANBORD_KEY }; if (token) headers.Authorization = "Bearer " + token; else if (YUKI.PLANBORD_KEY.indexOf("sb_") !== 0) headers.Authorization = "Bearer " + YUKI.PLANBORD_KEY;
  const opt = { method: method || "get", contentType: "application/json", headers: headers, muteHttpExceptions: true };
  if (prefer) opt.headers.Prefer = prefer; if (body) opt.payload = JSON.stringify(body);
  const r = UrlFetchApp.fetch(YUKI.PLANBORD_URL + path, opt); const t = r.getContentText();
  if (r.getResponseCode() >= 300) throw new Error("Planbord " + r.getResponseCode() + ": " + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}
/* alles ophalen, per 1000 rijen en in een vaste volgorde (de databank geeft max. 1000 rijen per aanvraag) */
function pbAll(path, token, orde) {
  let all = []; const sep = path.indexOf("?") >= 0 ? "&" : "?";
  for (let off = 0; ; off += 1000) {
    const d = pbReq(path + sep + "order=" + (orde || "id") + ".asc&limit=1000&offset=" + off, "get", null, token) || [];
    all = all.concat(d); if (d.length < 1000) return all;
  }
}
function pbLogin() { return pbReq("/auth/v1/token?grant_type=password", "post", { email: YUKI.BOT_EMAIL, password: YUKI.BOT_PASSWORD }).access_token; }
function yukiNorm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\b(bv|bvba|nv|vof|cv|srl|sa|invest|group)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
/* dezelfde rekenregels als app.js (vordCalc) */
function yukiR2(n) { const v = Number(n) || 0; return (v < 0 ? -1 : 1) * Math.round(Number((Math.abs(v) * 100).toFixed(6))) / 100; }
function yukiCalc(v, rows, regels, loten) {
  const mw = v.soort === "meerwerk"; const lotRg = {}, postRg = {};
  regels.filter(r => r.vordering_id === v.id).forEach(r => { if (r.post_id) postRg[r.post_id] = Number(r.pct); else lotRg[r.lot] = Number(r.pct); });
  let excl = 0, btw = 0;
  rows.forEach(r => { if (r.project_id !== v.project_id || r.status === "vervallen") return; if ((r.status === "meerwerk" || r.status === "minwerk") !== mw) return;
    const pct = postRg[r.id] != null ? postRg[r.id] : lotRg[r.lot]; if (pct == null) return;
    // verkoopprijs: sinds script 012 berekend in de view (verkoop_ep); daarvoor kostprijs × (1 + marge)
    // op de cent afgerond zoals het Planbord en het klantenportaal; minwerk altijd negatief
    const marge = r.marge != null && r.marge !== "" ? Number(r.marge) : Number((loten[r.lot] || {}).marge) || 0;
    const ep = yukiR2(r.verkoop_ep != null ? Number(r.verkoop_ep) : Number(r.eenheidsprijs || 0) * (1 + marge));
    const tot = yukiR2(Number(r.hoeveelheid || 0) * ep);
    const a = pct * (r.status === "minwerk" ? -Math.abs(tot) : tot);
    excl += a; btw += a * (Number(r.btw) || 0); });
  return { excl: Math.round(excl * 100) / 100, btw: Math.round(btw * 100) / 100, incl: Math.round((excl + btw) * 100) / 100 };
}
/* 1.56.3: een Yuki-factuur koppelt aan een vordering die op 'opgemaakt' staat, of aan een vordering die zelf al op verzonden/betaald
   gezet werd zonder factuurnummer (bv. manueel ingegeven) — telkens enkel bij exact hetzelfde bedrag. */
const yukiKoppelbaar = (v) => v.status === "opgemaakt" || ((v.status === "verzonden" || v.status === "betaald") && !String(v.factuurnummer || "").trim());
// een vordering die pas (ruim) na de factuurdatum aangemaakt werd, hoort niet bij die (oude) factuur
const yukiNaFactuur = (v, f) => !!(f.datum && v.created_at && String(v.created_at).slice(0, 10) > yukiPlusDagen(f.datum, 14));
function yukiPlusDagen(iso, n) { const d = new Date(iso + "T12:00:00Z"); return isNaN(d) ? "9999-12-31" : new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10); }
function yukiKoppel(facturen) {
  const token = pbLogin();
  const projecten = pbAll("/rest/v1/projecten?select=id,nummer,klant,naam,bedrijf,status,drive_folder_id,drive_map", token);
  const vorderingen = pbAll("/rest/v1/vorderingen?select=*", token).filter(v => (v.vennootschap || "bros") === "bros");   // 1.96: de Yuki-mails zijn facturen van BROS
  const regels = pbAll("/rest/v1/vordering_regels?select=*", token);
  let rows, loten = {};
  try { rows = pbAll("/rest/v1/meetstaat_posten_v?select=id,project_id,lot,status,hoeveelheid,verkoop_ep,btw", token); }
  catch (e) { rows = pbAll("/rest/v1/meetstaat_posten?select=id,project_id,lot,status,hoeveelheid,eenheidsprijs,marge,btw", token); pbAll("/rest/v1/loten?select=nr,marge", token, "nr").forEach(l => loten[l.nr] = l); }
  // 1.48: enkel berekenen wat nodig is · 1.56.3: een verzonden/betaalde vordering heeft een bevroren bedrag (zoals in het Planbord)
  const bevroren = (v) => (v.status !== "opgemaakt" || (v.vast_op && v.btw_bedrag != null && v.btw_bedrag !== "")) && v.bedrag_excl != null && v.bedrag_excl !== "" ?   // 1.70: ook "klaar voor Yuki" (script 064)
    { excl: Number(v.bedrag_excl), btw: Number(v.btw_bedrag || 0), incl: Math.round((Number(v.bedrag_excl) + Number(v.btw_bedrag || 0)) * 100) / 100 } : null;
  const calcMemo = {}; const calcOf = (v) => calcMemo[v.id] || (calcMemo[v.id] = bevroren(v) || yukiCalc(v, rows, regels, loten));
  const bestaand = {}; vorderingen.forEach(v => { if (v.factuurnummer) bestaand[String(v.factuurnummer).trim()] = v; });
  const TOL = YUKI.TOL; const rapport = [];
  facturen.forEach(f => {
    const nr = f.factuurnummer, incl = f.totaal_incl; const out = Object.assign({}, f); delete out.pdfBlob;
    if (bestaand[nr]) { out.resultaat = "al gekoppeld"; out.vordering_id = bestaand[nr].id || null; out.project_id = bestaand[nr].project_id || null;
      // factuurnummer stond er al (manueel ingevuld): de betaalgegevens wel nog aanvullen
      const bv = bestaand[nr]; if (bv.id && (!bv.mededeling || !bv.vervaldag || !bv.factuur_document)) { try { yukiBetaalgegevens(f, bv, projecten.find(x => x.id === bv.project_id) || {}, token, bv.bedrag_excl); } catch (e) { } }
      rapport.push(out); return; }
    let proj = null; const pn = (f.projectnummers || []).concat((f.klant + " " + f.onderwerp).match(/\b\d{6}\b/g) || []).find(n => projecten.some(p => p.nummer === n));
    if (pn) proj = projecten.find(p => p.nummer === pn) || null;
    if (!proj) { const k = yukiNorm(f.klant); const kand = projecten.filter(p => k && [p.klant, p.bedrijf, p.naam].map(yukiNorm).some(n => n && (k.indexOf(n) >= 0 || n.indexOf(k) >= 0)));
      if (kand.length === 1) proj = kand[0];
      else if (kand.length > 1) { const fit = kand.filter(p => vorderingen.some(v => v.project_id === p.id && yukiKoppelbaar(v) && !yukiNaFactuur(v, f) && Math.abs(calcOf(v).incl - incl) <= TOL)); if (fit.length === 1) proj = fit[0]; else { out.resultaat = "twijfel"; out.reden = "meerdere projecten passen: " + kand.map(p => p.klant).join(", "); rapport.push(out); return; } } }
    const kandV = vorderingen.filter(v => yukiKoppelbaar(v) && !yukiNaFactuur(v, f) && (v.status === "opgemaakt" ? (!proj || v.project_id === proj.id) : !!proj && v.project_id === proj.id) && Math.abs(calcOf(v).incl) > TOL);   // 1.56.3: al verzonden/betaald enkel binnen het herkende project   // 1.48: nooit een lege vordering (€ 0) koppelen
    let v = null, opm = "";
    const exact = kandV.filter(x => Math.abs(calcOf(x).incl - incl) <= TOL);
    if (exact.length === 1) v = exact[0];
    else if (!exact.length && f.excl != null) { const e2 = kandV.filter(x => (x.status === "opgemaakt" || x.btw_bedrag == null || x.btw_bedrag === "") && Math.abs(calcOf(x).excl - f.excl) <= TOL); if (e2.length === 1) v = e2[0]; }   // bevroren bedrag mét btw: enkel op het totaal
    // geen automatische koppeling meer bij een afwijkend bedrag (veiligheid: een vervalste mail kan zo niets wijzigen) — wel melden
    if (!v) { out.resultaat = "niet gevonden"; out.project = proj ? proj.klant : null; out.project_id = proj ? proj.id : null; out.reden = proj ? (exact.length > 1 ? exact.length + " vorderingen met precies dit bedrag — koppel ze zelf in het Planbord" : kandV.length === 1 ? "bedrag wijkt af van de openstaande vordering (berekend " + calcOf(kandV[0]).incl.toFixed(2) + " incl.) — koppel ze zelf in het Planbord" : "geen openstaande vordering met dit bedrag") : "project niet herkend"; rapport.push(out); return; }
    const c = calcOf(v);
    const bedrag = f.excl != null ? f.excl : (Math.abs(c.incl - incl) <= TOL ? c.excl : Math.round(incl / (1 + (c.excl ? c.btw / c.excl : 0.06)) * 100) / 100);
    const patch = { factuurnummer: nr, datum: f.datum || v.datum, bedrag_excl: bedrag, status: v.status === "betaald" ? "betaald" : "verzonden" };   // 1.56.3: een al betaalde factuur blijft betaald
    // 1.56.3: een oude factuur die nu pas gekoppeld wordt (vervaldag al voorbij): geen automatische herinneringsvoorstellen
    const oudLaat = v.status !== "opgemaakt" && v.status !== "betaald" && (f.vervaldag || v.vervaldag) && String(f.vervaldag || v.vervaldag) < brusselsDag() && v.herinneren !== false;
    if (oudLaat) { patch.herinneren = false; opm = "oude factuur: betalingsherinneringen staan uit — zet ze aan in het Planbord als ze nog openstaat"; }
    // (vorderingen heeft geen kolom opmerking: opm komt enkel in het rapport)
    pbReq("/rest/v1/vorderingen?id=eq." + v.id, "patch", patch, token, "return=minimal");
    Object.assign(v, patch); bestaand[nr] = v;
    const p = projecten.find(x => x.id === v.project_id) || {};
    const betaal = yukiBetaalgegevens(f, v, p, token, bedrag); if (betaal) opm = (opm ? opm + "; " : "") + betaal;
    Object.assign(out, { resultaat: "gekoppeld", project: p.klant, projectnummer: p.nummer, project_id: p.id, vordering_id: v.id, vordering_nr: v.nr, vordering_soort: v.soort, berekend_incl: c.incl, bedrag_excl: bedrag, opmerking: opm });
    rapport.push(out);
  });
  // 1.66 (script 062): elke factuur bewaren in yuki_facturen — wat niet gekoppeld raakte, verschijnt in het Planbord (Facturen › Yuki-koppeling)
  facturen.forEach(f => { const out = rapport.find(r => r.factuurnummer === f.factuurnummer); if (!out) return;
    try { yukiBewaar(f, out); } catch (e) { out.opmerking = (out.opmerking ? out.opmerking + "; " : "") + "niet bewaard voor het Planbord (" + String(e.message || e).slice(0, 100) + ")"; } });
  return rapport;
}
/** 1.66: één Yuki-factuur in yuki_facturen zetten (upsert op factuurnummer; genegeerd/notitie/handmatig blijven staan).
 *  Is ze niet gekoppeld, of wel maar zonder gedeelde pdf, dan wacht de pdf in PROJECTEN/_Yuki facturen te koppelen. */
const YUKI_WACHTMAP = "_Yuki facturen te koppelen";
let yukiTabelMemo = null;   // bestaat yuki_facturen (script 062)? één keer per uitvoering nakijken
function yukiTabelOk() {
  if (yukiTabelMemo === null) { try { pbAdmin("/rest/v1/yuki_facturen?select=id&limit=1", "get"); yukiTabelMemo = true; } catch (e) { yukiTabelMemo = false; } }
  return yukiTabelMemo;
}
function yukiBewaar(f, out) {
  if (!PORTAAL.SERVICE_KEY || !yukiTabelOk()) return;   // script 062 nog niet uitgevoerd: niets doen (de rapportmail blijft)
  const lock = LockService.getScriptLock(); const slot = lock.tryLock(20000);   // brosburo en archief tegelijk: na elkaar
  try {
    const nr = String(f.factuurnummer).trim();
    const res = out.resultaat === "gekoppeld" || out.resultaat === "al gekoppeld" ? "gekoppeld" : out.resultaat === "twijfel" ? "twijfel" : "niet_gevonden";
    const oud = (pbAdmin("/rest/v1/yuki_facturen?factuurnummer=eq." + encodeURIComponent(nr) + vnBros() + "&select=id,resultaat,pdf_drive_id", "get") || [])[0] || null;
    if (oud && oud.resultaat === "gekoppeld" && res !== "gekoppeld") return;   // al gekoppeld (automatisch of door BROS): nooit terugdraaien
    const rij = { factuurnummer: nr, datum: f.datum || null, klant: String(f.klant || "").slice(0, 200), onderwerp: String(f.onderwerp || "").slice(0, 300),
      totaal_incl: f.totaal_incl != null ? f.totaal_incl : null, excl: f.excl != null ? f.excl : null, btw: f.btw != null ? f.btw : null, mededeling: f.mededeling || null, vervaldag: f.vervaldag || null,
      projectnummers: (f.projectnummers || []).slice(0, 10), resultaat: res, reden: String(out.reden || out.opmerking || "").slice(0, 500), voorstel_project: out.project_id || null,
      vordering_id: res === "gekoppeld" ? (out.vordering_id || null) : null, mail_id: String(f.mail || f.mailId || "").slice(0, 200) || null, updated_at: new Date().toISOString() };
    if (oud) Object.keys(rij).forEach(k => { const leeg = rij[k] === null || ((k === "klant" || k === "onderwerp") && rij[k] === "") || (k === "projectnummers" && !rij[k].length); if (leeg && k !== "vordering_id" && k !== "voorstel_project") delete rij[k]; });   // bestaande gegevens niet leegmaken
    let zonderPdf = res !== "gekoppeld";
    if (res === "gekoppeld" && out.vordering_id) { try { const v = (pbAdmin("/rest/v1/vorderingen?id=eq." + out.vordering_id + "&select=factuur_document", "get") || [])[0]; zonderPdf = !!v && !v.factuur_document; } catch (e) { } }
    if (f.pdfBlob && zonderPdf && !(oud && oud.pdf_drive_id)) {
      try { const map = subfolder(DriveApp.getFolderById(CONFIG.PROJECTEN_FOLDER_ID), YUKI_WACHTMAP); const naam = "Factuur " + nr.replace(/[\\\/:*?"<>|]/g, "-") + ".pdf";
        const b = map.getFilesByName(naam); let file = null; while (b.hasNext() && !file) { const x = b.next(); if (!x.isTrashed()) file = x; }
        if (!file) file = map.createFile(f.pdfBlob.copyBlob ? f.pdfBlob.copyBlob().setName(naam) : f.pdfBlob.setName(naam));
        rij.pdf_drive_id = file.getId();
      } catch (e) { rij.reden = (rij.reden ? rij.reden + "; " : "") + "pdf niet bewaard (" + String(e.message || e).slice(0, 80) + ")"; }
    }
    if (f.pdfBlob && zonderPdf) { try { rij.pdf_verdacht = yukiPdfVerdacht(f) || f.pdfReden || (res === "gekoppeld" ? "pdf niet automatisch gedeeld" : ""); } catch (e) { } }
    pbAdmin("/rest/v1/yuki_facturen?on_conflict=" + (vn84() ? "vennootschap,factuurnummer" : "factuurnummer"), "post", rij, "resolution=merge-duplicates,return=minimal");
  } finally { if (slot) lock.releaseLock(); }
}
/** 1.66: een mail die niet bevestigd van Yuki komt (handtekening) — enkel melden, nooit automatisch iets wijzigen. Een bestaande rij blijft. */
function yukiBewaarVerdacht(x) {
  if (!PORTAAL.SERVICE_KEY || !x || !x.factuurnummer || x.factuurnummer === "?" || !yukiTabelOk()) return;
  const tot = x.totaal_incl != null ? x.totaal_incl : (String(x.tekst || "").match(/Totaalbedrag\s*:\s*EUR\s*([0-9\.\s]+,\d{2})/) || [])[1];
  try { pbAdmin("/rest/v1/yuki_facturen?on_conflict=" + (vn84() ? "vennootschap,factuurnummer" : "factuurnummer"), "post", { factuurnummer: String(x.factuurnummer).trim(), klant: String(x.klant || "").slice(0, 200), totaal_incl: tot != null ? (typeof tot === "number" ? tot : yukiNum(tot)) : null,
    resultaat: "verdacht", reden: "De handtekening van Yuki werd niet bevestigd (mogelijk vervalst of doorgestuurd): niets automatisch gedaan. Kijk de mail na voor je koppelt." }, "resolution=ignore-duplicates,return=minimal"); } catch (e) { }
}
/** 1.66: factuur-pdf bij een verstuurde factuur zetten (enkel beheer): de wachtende Yuki-pdf ({ yuki }) of een opgeladen pdf ({ vordering, base64 }).
 *  De pdf gaat naar Documenten/Facturen van het project, wordt gedeeld met de klant (zoals bij Yuki) en hangt aan de factuur (bankdossier, betalen). */
function factuurPdf(body) {
  try { caller(body.token, true); } catch (e) { return { ok: false, error: "Enkel een beheerder kan een factuur-pdf koppelen." }; }
  let y = null, vid = null, blob = null, file = null;
  if (body.yuki) { y = (pbAdmin("/rest/v1/yuki_facturen?id=eq." + uuid(body.yuki) + "&select=*", "get") || [])[0]; if (!y) return { ok: false, error: "Yuki-factuur niet gevonden." };
    if (!y.vordering_id || y.resultaat !== "gekoppeld") return { ok: false, error: "Koppel de factuur eerst aan een vordering." }; vid = y.vordering_id;
    if (y.pdf_drive_id) { try { file = DriveApp.getFileById(y.pdf_drive_id); } catch (e) { file = null; } }
    if (!file && y.mail_id && !/^archief:/.test(y.mail_id)) { try { const m = GmailApp.getMessageById(y.mail_id); const a = m && m.getAttachments().find(x => /\.pdf$/i.test(x.getName()) && /factuur/i.test(x.getName())); if (a) blob = a.copyBlob(); } catch (e) { } }
    if (!file && !blob) return { ok: false, error: "De pdf van deze Yuki-factuur is niet (meer) beschikbaar. Laad ze zelf op bij de factuur." };
  } else {
    vid = uuid(body.vordering); const b64 = String(body.base64 || ""); if (!b64) return { ok: false, error: "Geen pdf meegestuurd." };
    blob = Utilities.newBlob(Utilities.base64Decode(b64), "application/pdf", "factuur.pdf");
    if (blob.getBytes().length > 20e6) return { ok: false, error: "De pdf is te groot (max. 20 MB)." };
    if (String.fromCharCode.apply(null, blob.getBytes().slice(0, 4)) !== "%PDF") return { ok: false, error: "Dit is geen pdf." };
  }
  return factuurPdfPlaatsen(vid, y, file, blob, body.maakMap === true);
}
const YUKI_GEEN_MAP = "project heeft geen Drive-map";
const YUKI_PDF_WACHT = "de pdf wacht in het Planbord op één klik (Facturen › Yuki-koppeling)";
const yukiMapNaam = (p) => String((p && p.drive_map) || "").replace(/^PROJECTEN\//, "").trim() || String((p && p.klant) || "").trim();
/** 1.67: de factuur-pdf (wachtend bestand of blob) naar Documenten/Facturen van het project, delen met de klant, registreren en aan de vordering hangen.
 *  Heeft het project geen Drive-map: eerst een bestaande map met exact die naam koppelen; enkel met maakMap (klik in het Planbord) een map aanmaken. */
function factuurPdfPlaatsen(vid, y, file, blob, maakMap) {
  const v = (pbAdmin("/rest/v1/vorderingen?id=eq." + vid + "&select=id,project_id,nr,factuurnummer,status,factuur_document", "get") || [])[0];
  if (!v) return { ok: false, error: "Factuur niet gevonden." };
  if (v.status === "opgemaakt") return { ok: false, error: "Deze vordering is nog niet verstuurd." };
  if (y && String(v.factuurnummer || "").trim() !== String(y.factuurnummer).trim()) return { ok: false, error: "Het factuurnummer van de vordering verschilt van de Yuki-factuur." };
  const p = (pbAdmin("/rest/v1/projecten?id=eq." + v.project_id + "&select=id,nummer,klant,drive_folder_id,drive_map", "get") || [])[0];
  if (!p) return { ok: false, error: "Project niet gevonden." };
  let map = null;
  if (!p.drive_folder_id) { try { projectMapAuto(p); } catch (e) { } if (p.mapGekoppeld) map = { naam: p.mapGekoppeld, gemaakt: false }; }
  if (!p.drive_folder_id) {
    if (!maakMap) return { ok: false, geen_map: true, mapnaam: yukiMapNaam(p), error: "Dit project heeft nog geen Drive-map." };
    const r = createOrLink(yukiMapNaam(p), true); if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Projectmap niet aangemaakt." };
    const ander = pbAdmin("/rest/v1/projecten?drive_folder_id=eq." + encodeURIComponent(r.folder.id) + "&id=neq." + p.id + "&select=id,klant", "get") || [];
    if (ander.length) return { ok: false, error: "De map PROJECTEN/" + r.folder.name + " hoort al bij een ander project (" + ander[0].klant + "). Koppel de juiste map in de projectfiche (Dossier)." };
    pbAdmin("/rest/v1/projecten?id=eq." + p.id + "&or=(drive_folder_id.is.null,drive_folder_id.eq.)", "patch", { drive_folder_id: r.folder.id, drive_url: r.folder.url, drive_map: "PROJECTEN/" + r.folder.name }, "return=minimal");
    p.drive_folder_id = r.folder.id; map = { naam: r.folder.name, gemaakt: !!r.created };
  }
  onderProjecten(p.drive_folder_id);
  const doel = subfolder(DriveApp.getFolderById(p.drive_folder_id), "Documenten/Facturen");
  const naam = "Factuur " + String(v.factuurnummer || (v.nr === 0 ? "voorschot" : v.nr)).replace(/[\\\/:*?"<>|]/g, "-") + ".pdf";
  if (file) { file.moveTo(doel); file.setName(naam); } else file = doel.createFile(blob.setName(naam));
  if (!docPrive()) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);   // 1.71: zie docPrive
  const nu = new Date().toISOString();
  const rij = { project_id: p.id, drive_id: file.getId(), naam: naam, pad: "Documenten/Facturen", url: file.getUrl(), mime: "application/pdf", grootte: file.getSize(), gewijzigd: nu, gesynct_op: nu, gedeeld: true, gedeeld_op: nu, gemeld_klant: true };
  const d = pbAdmin("/rest/v1/documenten?on_conflict=project_id,drive_id", "post", rij, "resolution=merge-duplicates,return=representation");
  const docId = d && d[0] ? d[0].id : null; if (!docId) return { ok: false, error: "Document niet geregistreerd." };
  pbAdmin("/rest/v1/vorderingen?id=eq." + v.id, "patch", { factuur_document: docId }, "return=minimal");
  if (y) pbAdmin("/rest/v1/yuki_facturen?id=eq." + y.id, "patch", { pdf_drive_id: file.getId(), pdf_verdacht: "", updated_at: nu }, "return=minimal");
  return { ok: true, document: docId, url: file.getUrl(), naam: naam, map: map };
}
/** 1.67: een map in PROJECTEN met (op hoofdletters, accenten, spaties en leestekens na) precies deze naam. Eén → die map; geen → null;
 *  meerdere → fout (dan nooit automatisch kiezen). Leest geen bestanden. */
function mapZoeken(naam) {
  naam = String(naam || "").trim(); if (!naam) return null;
  const velden = "id,name,webViewLink";
  const exact = driveQuery("mimeType='application/vnd.google-apps.folder' and trashed=false and '" + CONFIG.PROJECTEN_FOLDER_ID + "' in parents and name='" + naam.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'", velden);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) throw new Error("meerdere mappen heten \"" + naam + "\"");
  const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
  const n = norm(naam); if (n.length < 4) return null;   // te korte naam: niet raden
  const lijkend = driveQuery("mimeType='application/vnd.google-apps.folder' and trashed=false and '" + CONFIG.PROJECTEN_FOLDER_ID + "' in parents", velden).filter(f => norm(f.name) === n);
  if (lijkend.length > 1) throw new Error("meerdere mappen lijken op \"" + naam + "\"");
  return lijkend[0] || null;
}
/** 1.67: project zonder Drive-map → een BESTAANDE map in PROJECTEN met exact de mapnaam of klantnaam van het project automatisch koppelen.
 *  Nooit een map aanmaken; nooit kiezen bij twijfel (meerdere mappen, of de map hangt al aan een ander project). Geeft het project terug. */
function projectMapAuto(p) {
  if (!p || !p.id || p.drive_folder_id || !PORTAAL.SERVICE_KEY) return p;
  const schoon = (x) => String(x || "").replace(/^PROJECTEN\//, "").replace(/\s*-\s*/g, " ").replace(/\s+/g, " ").trim();
  const namen = [...new Set([yukiMapNaam(p), String(p.klant || "").trim(), schoon(p.drive_map), schoon(p.klant)].filter(Boolean))];
  let gevonden = null;
  for (const n of namen) { let f = null; try { f = mapZoeken(n); } catch (e) { return p; } if (f) { if (gevonden && gevonden.id !== f.id) return p; gevonden = f; } }
  if (!gevonden) return p;
  if ((pbAdmin("/rest/v1/projecten?drive_folder_id=eq." + encodeURIComponent(gevonden.id) + "&id=neq." + p.id + "&select=id", "get") || []).length) return p;   // map van een ander project
  pbAdmin("/rest/v1/projecten?id=eq." + p.id + "&or=(drive_folder_id.is.null,drive_folder_id.eq.)", "patch", { drive_folder_id: gevonden.id, drive_url: gevonden.webViewLink || "", drive_map: "PROJECTEN/" + gevonden.name }, "return=minimal");
  const nu = (pbAdmin("/rest/v1/projecten?id=eq." + p.id + "&select=drive_folder_id", "get") || [])[0] || {};
  if (nu.drive_folder_id !== gevonden.id) return p;   // intussen anders gekoppeld: niets aannemen
  p.drive_folder_id = gevonden.id; p.drive_map = "PROJECTEN/" + gevonden.name; p.mapGekoppeld = gevonden.name;
  return p;
}
/** 1.67: factuurnummers waarvan de pdf in het Planbord wacht (gekoppeld, pdf in de wachtmap, nog niet bij de factuur). */
function yukiPdfWachtNummers() {
  const uit = new Set(); if (!PORTAAL.SERVICE_KEY || !yukiTabelOk()) return uit;
  try {
    const ys = (pbAdmin("/rest/v1/yuki_facturen?resultaat=eq.gekoppeld&pdf_drive_id=not.is.null&genegeerd=is.false&vordering_id=not.is.null&select=factuurnummer,vordering_id&limit=1000", "get") || []);
    const vs = ys.length ? pbIn("/rest/v1/vorderingen?", "id", ys.map(y => y.vordering_id), "&select=id,factuur_document") : [];
    ys.filter(y => { const v = vs.find(x => x.id === y.vordering_id); return v && !v.factuur_document; }).forEach(y => uit.add(String(y.factuurnummer).trim()));
  } catch (e) { }
  return uit;
}
/** 1.67: elke werkdag (debiteurenDagelijks) wat in de Yuki-koppeling wacht opnieuw proberen — met DEZELFDE strenge regels als bij ontvangst:
 *  1. open Yuki-facturen opnieuw koppelen (de vordering kan intussen aangemaakt of aangepast zijn; of het factuurnummer werd zelf ingevuld);
 *  2. wachtende pdf's van gekoppelde facturen alsnog bij de klant zetten — enkel als de pdf het factuurnummer vermeldt, geen andere
 *     rekening dan die van BROS, en het project een (bestaande) Drive-map heeft. Al de rest blijft één klik in het Planbord. */
function yukiHerkoppelen(rapport) {
  if (!PORTAAL.SERVICE_KEY || !yukiTabelOk()) return;
  const t0 = Date.now(); const eu = (n) => "€ " + Number(n || 0).toFixed(2).replace(".", ",");
  const open = (pbAdmin("/rest/v1/yuki_facturen?resultaat=in.(niet_gevonden,twijfel)&genegeerd=is.false&totaal_incl=not.is.null" + vnBros() + "&select=*&order=datum.desc.nullslast&limit=40", "get") || []).filter(y => Math.abs(Number(y.totaal_incl)) > 0.005);
  // strenger dan bij ontvangst: een factuur waarvan het project niet herkend werd, nooit automatisch (dan zou een gelijk bedrag in een ander project volstaan)
  let nrs = new Set(); try { nrs = new Set((pbAdmin("/rest/v1/vorderingen?factuurnummer=neq." + vnBros() + "&select=factuurnummer&limit=5000", "get") || []).map(v => String(v.factuurnummer || "").trim())); } catch (e) { }
  const herkend = open.filter(y => y.voorstel_project || nrs.has(String(y.factuurnummer).trim()));
  if (herkend.length) {
    const fs = herkend.map(y => { const f = { factuurnummer: String(y.factuurnummer).trim(), datum: y.datum || null, totaal_incl: Number(y.totaal_incl), klant: y.klant || "", onderwerp: y.onderwerp || "", projectnummers: y.projectnummers || [], mededeling: y.mededeling || null, vervaldag: y.vervaldag || null, mail: y.mail_id || "" };
      if (y.excl != null) f.excl = Number(y.excl); if (y.btw != null) f.btw = Number(y.btw); return f; });
    (yukiKoppel(fs) || []).filter(r => r.resultaat === "gekoppeld" || r.resultaat === "al gekoppeld").forEach(r => rapport.verwerkt.push("Factuur " + r.factuurnummer + " (" + eu(r.totaal_incl) + "): alsnog gekoppeld" + (r.project ? " aan " + r.project + (r.vordering_nr != null ? ", " + (r.vordering_nr === 0 ? "voorschot" : (r.vordering_soort || "vordering") + " #" + r.vordering_nr) : "") : "") + (r.resultaat === "al gekoppeld" ? " (factuurnummer stond al bij de vordering)" : " — de vordering past nu precies") + (r.opmerking ? " · " + r.opmerking : "")));
  }
  const wacht = pbAdmin("/rest/v1/yuki_facturen?resultaat=eq.gekoppeld&pdf_drive_id=not.is.null&genegeerd=is.false&vordering_id=not.is.null&select=*&limit=60", "get") || [];
  if (!wacht.length) return;
  const vs = pbIn("/rest/v1/vorderingen?", "id", wacht.map(y => y.vordering_id), "&select=id,factuur_document");
  wacht.filter(y => { const v = vs.find(x => x.id === y.vordering_id); return v && !v.factuur_document; }).slice(0, 12).forEach(y => {
    if (Date.now() - t0 > 150000) return;
    try { const r = yukiWachtPdfAuto(y); if (r) rapport.verwerkt.push("Factuur " + y.factuurnummer + ": pdf alsnog bij de klant gezet (" + r + ")"); } catch (e) { Logger.log("pdf " + y.factuurnummer + ": " + e); }
  });
}
/** 1.67: een wachtende pdf automatisch bij de klant — enkel na een nieuwe controle van de pdf zelf (nummer staat erin, geen vreemde rekening). Geeft "" als het niet mocht of lukte. */
function yukiWachtPdfAuto(y) {
  if (!y || !y.pdf_drive_id || !y.vordering_id || y.resultaat !== "gekoppeld") return "";
  let file; try { file = DriveApp.getFileById(y.pdf_drive_id); if (file.isTrashed()) return ""; } catch (e) { return ""; }
  let txt = ""; try { txt = yukiPdfText(file.getBlob()) || ""; } catch (e) { return ""; }
  const nr = String(y.factuurnummer || "").replace(/\s+/g, "");
  if (!nr || !txt.trim() || txt.replace(/\s+/g, "").indexOf(nr) < 0) return "";   // positief bevestigen: het nummer staat in de pdf
  if (yukiPdfVerdacht({ factuurnummer: y.factuurnummer, pdf_vol: txt })) return "";
  const r = factuurPdfPlaatsen(y.vordering_id, y, file, null, false);
  return r && r.ok ? (r.map ? "Drive-map PROJECTEN/" + r.map.naam + " automatisch gekoppeld" : "Documenten/Facturen") : "";
}
function yukiRapporteer(rapport) {
  const lijn = r => "• Factuur " + r.factuurnummer + " (" + (r.klant || "?") + ", € " + (r.totaal_incl || 0).toFixed(2) + " incl.): " + r.resultaat +
    (r.resultaat === "gekoppeld" ? " → " + r.project + " (" + r.projectnummer + "), " + (r.vordering_nr === 0 ? "voorschot" : r.vordering_soort + " #" + r.vordering_nr) + ", bedrag excl. € " + r.bedrag_excl.toFixed(2) + (r.opmerking ? " — LET OP: " + r.opmerking : "") : r.reden ? " — " + r.reden : "") + (r.pdf_fout ? " (pdf niet gelezen)" : "");
  const nieuw = rapport.filter(r => r.resultaat !== "al gekoppeld"); if (!nieuw.length) return;
  const txt = "Yuki-facturen verwerkt in het Planbord:\n\n" + nieuw.map(lijn).join("\n") + "\n\nNiet-gekoppelde facturen koppel je manueel (projectfiche → Facturatie → factuurnummer en bedrag bij de juiste vordering), of je maakt eerst de vordering aan en haalt " + (yukiMailbox() === "archief" ? "in de mailbox van archief@bros.be" : "in Gmail") + " het label \"Planbord/te bekijken\" van de mail — dan probeert het script het volgende uur opnieuw.";
  GmailApp.sendEmail(YUKI.REPORT_TO, "Planbord: " + nieuw.filter(r => r.resultaat === "gekoppeld").length + " factuur/facturen gekoppeld" + (nieuw.some(r => r.resultaat !== "gekoppeld") ? " — " + nieuw.filter(r => r.resultaat !== "gekoppeld").length + " te bekijken" : ""), txt);
  Logger.log(txt);
}

/** 1.71 — de openbare links weghalen van documenten die met klanten of aannemers gedeeld zijn en die het portaal zelf kan tonen
 *  (pdf, jpg/png, Google-documenten). Eerst openbareLinksProef() (verandert niets, toont de aantallen), dan openbareLinksOpruimen().
 *  Andere bestanden (bv. dwg, Excel) houden hun link: die kan het portaal niet zelf tonen.
 *  1.73.1: 25 bestanden tegelijk (i.p.v. één per één) en het onthoudt waar het was. Is het na 4 minuten niet klaar, dan gaat
 *  openbareLinksOpruimen() vanzelf verder (elke minuut een nieuwe ronde) tot alles nagekeken is — je hoeft niet te wachten. */
function openbareLinksProef() { return openbareLinksOpruimen(true); }
function openbareLinksOpruimen(proef) {
  if (!docPrive()) throw new Error("DOCUMENTEN_PRIVE staat op nee: niets te doen.");
  const props = PropertiesService.getScriptProperties(); const sleutel = proef ? "OPENBARE_LINKS_PROEF" : "OPENBARE_LINKS";
  const docs = []; for (let o = 0; o < 50000; o += 1000) { const deel = pbAdmin("/rest/v1/documenten?or=(gedeeld.eq.true,gedeeld_aannemers.eq.true)&drive_id=neq.&select=drive_id&order=drive_id&limit=1000&offset=" + o, "get") || []; deel.forEach(d => docs.push(d)); if (deel.length < 1000) break; }
  let pos = Number(props.getProperty(sleutel + "_POS") || 0); if (!(pos > 0 && pos < docs.length)) pos = 0;
  let tel = { weg: 0, al: 0, gelaten: 0, fout: 0 }; if (pos) { try { tel = JSON.parse(props.getProperty(sleutel + "_TEL")) || tel; } catch (e) { } }
  const hdr = { Authorization: "Bearer " + ScriptApp.getOAuthToken() }; const t0 = Date.now(); const STAP = 25;
  const url = (d) => "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(d.drive_id);
  while (pos < docs.length && Date.now() - t0 < 240000) {
    const deel = docs.slice(pos, pos + STAP);
    const metas = UrlFetchApp.fetchAll(deel.map(d => ({ url: url(d) + "?supportsAllDrives=true&fields=mimeType,permissions(id,type)", headers: hdr, muteHttpExceptions: true })));
    const teWeg = [];
    metas.forEach((r, i) => {
      try {
        if (r.getResponseCode() >= 300) { tel.fout++; return; }
        const meta = JSON.parse(r.getContentText() || "{}");
        if (!docPortaalBaar(String(meta.mimeType || ""))) tel.gelaten++;
        else if (!(meta.permissions || []).some(x => x.type === "anyone")) tel.al++;
        else teWeg.push(deel[i]);
      } catch (e) { tel.fout++; }
    });
    if (proef) tel.weg += teWeg.length;
    else if (teWeg.length) UrlFetchApp.fetchAll(teWeg.map(d => ({ url: url(d) + "/permissions/anyoneWithLink?supportsAllDrives=true", method: "delete", headers: hdr, muteHttpExceptions: true })))
      .forEach(r => { const c = r.getResponseCode(); if (c >= 300 && c !== 404) tel.fout++; else tel.weg++; });
    pos += deel.length;
  }
  const klaar = pos >= docs.length;
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "openbareLinksVerder").forEach(t => ScriptApp.deleteTrigger(t));
  if (klaar) { props.deleteProperty(sleutel + "_POS"); props.deleteProperty(sleutel + "_TEL"); }
  else {
    props.setProperty(sleutel + "_POS", String(pos)); props.setProperty(sleutel + "_TEL", JSON.stringify(tel));
    if (!proef) ScriptApp.newTrigger("openbareLinksVerder").timeBased().after(60000).create();   // vanzelf verder over een minuut
  }
  Logger.log((proef ? "PROEF — niets gewijzigd. " : "") + pos + " van " + docs.length + " gedeelde bestanden nagekeken: " + tel.weg + " openbare link(s) " + (proef ? "zouden weggehaald worden" : "weggehaald") + ", " + tel.al + " al privé, " + tel.gelaten + " gelaten (type dat het portaal niet zelf toont)" + (tel.fout ? ", " + tel.fout + " niet gelukt (bestand weg of geen rechten)" : "") + ". "
    + (klaar ? "KLAAR." : proef ? "Nog niet alles: voer openbareLinksProef() opnieuw uit om verder te tellen." : "Gaat vanzelf verder over een minuut (je mag dit venster sluiten)."));
  return Object.assign({ klaar: klaar, nagekeken: pos, totaal: docs.length }, tel);
}
/** 1.73.1: vervolgronde van openbareLinksOpruimen (via een tijdtrigger die het script zelf zet en weer opruimt). */
function openbareLinksVerder() { return openbareLinksOpruimen(false); }
/** 1.70 — EENMALIG uitvoeren (Uitvoeren ▷) met de laatste ingevulde versie (Code.ingevuld.gs): zet de 5 waarden die vroeger in de code
 *  stonden (mappen, Supabase-adres en -sleutel, bot-gebruiker) in de scripteigenschappen. Daarna plak je bij elke nieuwe versie gewoon
 *  Code.gs uit de repository: niets meer in te vullen. Toont geen geheimen in het logboek. */
function instellingenBewaren() {
  const w = { PROJECTEN_FOLDER_ID: CONFIG.PROJECTEN_FOLDER_ID, SJABLOON_FOLDER_ID: CONFIG.SJABLOON_FOLDER_ID, PLANBORD_URL: YUKI.PLANBORD_URL, PLANBORD_KEY: YUKI.PLANBORD_KEY, BOT_EMAIL: YUKI.BOT_EMAIL };
  const leeg = Object.keys(w).filter(k => !w[k]);
  if (leeg.length) throw new Error("Niet ingevuld: " + leeg.join(", ") + ". Voer deze functie uit met Code.ingevuld.gs, of zet de scripteigenschappen zelf.");
  const p = PropertiesService.getScriptProperties(); Object.keys(w).forEach(k => p.setProperty(k, String(w[k]).trim())); _geheimen = null;
  Logger.log("OK — " + Object.keys(w).length + " instellingen bewaard als scripteigenschap (" + Object.keys(w).join(", ") + "). Vanaf nu kan je Code.gs uit de repository ongewijzigd plakken.");
}
/** Eenmalig uitvoeren vanuit de editor (Uitvoeren ▷) om alle rechten te verlenen: Drive én de Drive-API. */
function autoriseer() {
  DriveApp.getRootFolder().getName();
  GmailApp.getInboxUnreadCount();        // Gmail-recht voor de Yuki-koppeling
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/about?fields=user", { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() } });
  Logger.log("OK — rechten in orde voor " + JSON.parse(r.getContentText()).user.emailAddress);
}
