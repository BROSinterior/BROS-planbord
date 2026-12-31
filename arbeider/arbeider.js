/* =====================================================================
   BROS Werkportaal (v1.80, script 071) — voor arbeiders van BROS
   - Taken: wat er op je planning staat, met het werfadres (Google Maps) en de gegevens van de klant (bellen, mailen).
   - Uren: per taak de geplande uren bevestigen of aanpassen en indienen; BROS keurt goed of stuurt terug.
   - Kastickets: foto, bedrag, project, privé of met de kaart van BROS betaald; na goedkeuring gaat het naar de boekhouding.
   - Projecten: info, planning, plannen, en de werfpunten en naservicepunten die aan jou toegewezen zijn.
   - 1.95 (script 083) Mijn dag: per dag de uren (per taak of project), rijtijd, kilometers en uitgaven met foto en
     betaalwijze (op rekening, overschrijving, bankkaart, kredietkaart, tankkaart, kas, privé), en "Dag afsluiten".
     De herinnering (agenda 17:30, mail 20:00) stopt zodra de dag afgesloten is.
   Geen meetstaten, prijzen of facturatie. Alles komt uit de arb_*-views (enkel jouw projecten en taken).
   ===================================================================== */
const cfg = window.PLANBORD_CONFIG || {};
const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = (n, dec = 2) => Number(n || 0).toLocaleString("nl-BE", { minimumFractionDigits: 0, maximumFractionDigits: dec });
const eur = (n) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR" });
const vandaag = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
const plusDagen = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DAG = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const fmt = (s) => { if (!s) return "—"; const [y, m, d] = String(s).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const fmtDag = (s) => { if (!s) return ""; const d = new Date(String(s).slice(0, 10) + "T12:00:00"); return DAG[d.getDay()] + " " + fmt(s).slice(0, 5); };
const leesGetal = (v) => { const t = String(v ?? "").trim().replace(/\s/g, "").replace(",", "."); if (!t) return null; const n = Number(t); return isNaN(n) ? NaN : n; };
const URL_AUTH = (() => { const h = location.hash.startsWith("#") ? location.hash.slice(1) : ""; const p = new URLSearchParams(h.includes("=") ? h : location.search.slice(1));
  const err = p.get("error_description") || p.get("error_code") || p.get("error") || ""; if (err) history.replaceState(null, "", location.pathname); return { type: p.get("type") || "", error: err }; })();
const S = { session: null, me: null, ready: false, loadError: null, setPassword: false, tab: "dag", dag: null, project: null, data: null, urenVoor: null, bezig: false, v83: false };
let loginNotice = URL_AUTH.error ? (/expired|invalid|otp/i.test(URL_AUTH.error) ? "Deze link is vervallen of al gebruikt. Log in met je wachtwoord, of vraag hieronder een nieuwe link aan." : "Er ging iets mis met de link: " + URL_AUTH.error) : "";
function toast(msg, ms = 3500) { document.querySelectorAll(".toast").forEach(x => x.remove()); const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }

/* ---------- gegevens ---------- */
const ORDE = { arb_planning: ["project_id", "fase_nr"], fasen: ["nr"] };
async function q(v, opt) {
  let r = sb.from(v).select("*"); (ORDE[v] || ["id"]).forEach(c => { r = r.order(c, { ascending: true }); });
  const { data, error } = await r.limit(5000); if (error) { if (opt) return []; throw new Error(v + ": " + error.message); } return data || [];
}
async function loadAll() {
  const [me, projecten, contacten, taken, planning, plannen, werfpunten, nsPunten, nsTijdlijn, uren, tickets, fasen, dagen] = await Promise.all([
    sb.from("profiles").select("id,name,email,role").eq("id", S.session.user.id).maybeSingle().then(r => r.data),
    q("arb_projecten"), q("arb_contacten", true), q("arb_taken"), q("arb_planning", true), q("arb_werfplannen", true), q("arb_werfpunten", true),
    q("arb_naservice_punten", true), q("arb_naservice_tijdlijn", true),
    sb.from("werk_uren").select("*").order("datum", { ascending: false }).limit(1000).then(r => r.data || []),
    sb.from("kastickets").select("*").order("created_at", { ascending: false }).limit(300).then(r => r.data || []),
    q("fasen", true),
    sb.from("werk_dagen").select("*").order("datum", { ascending: false }).limit(120).then(r => r.error ? null : r.data || []),   // 1.95 (script 083)
  ]);
  S.me = me; S.v83 = dagen !== null; if (!S.v83 && S.tab === "dag") S.tab = "taken";
  S.data = { projecten: projecten.sort((a, b) => (b.nummer || "").localeCompare(a.nummer || "")), contacten, taken, planning, plannen, werfpunten, nsPunten, nsTijdlijn, uren, tickets, fasen, dagen: dagen || [] };
  if (S.project && !projecten.some(p => p.id === S.project)) S.project = null;
}
const D = () => S.data;
const proj = (id) => D().projecten.find(p => p.id === id);
const projNaam = (p) => p ? [p.nummer, p.klant, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ") : "";
const adres = (p) => p ? [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(x => String(x || "").trim()).join(", ") : "";
const faseNaam = (nr) => (D().fasen.find(f => f.nr === nr) || {}).naam || "";
const urenVanTaak = (tid) => D().uren.filter(u => u.taak_id === tid && u.status !== "teruggestuurd");
const restUren = (t) => Math.max(0, Math.round(((Number(t.uren_gepland) || 0) - urenVanTaak(t.id).reduce((s, u) => s + Number(u.uren), 0)) * 4) / 4);
const teDoenUren = () => D().taken.filter(t => t.status !== "done" && t.start && t.start <= vandaag() && !urenVanTaak(t.id).some(u => u.datum === vandaag()));
const teruggestuurd = () => D().uren.filter(u => u.status === "teruggestuurd");
/* 1.95 (script 083): betaalwijzen — telkens van de zaak (BROS of BIGr), behalve privé */
const BETAALWIJZEN = [["op_rekening", "Op rekening", "de leverancier stuurt de factuur"], ["overschrijving", "Overschrijving", "door de zaak"], ["bankkaart", "Bankkaart", "van de zaak"], ["kredietkaart", "Kredietkaart", "van de zaak"],
  ["tankkaart", "Tankkaart", ""], ["kas", "Contant uit de kas", "kasgeld van de zaak"], ["prive", "Privé", "eigen geld — je krijgt het terug"]];
const BETAALWIJZEN_OUD = [["bros_kaart", "Met de kaart van BROS", ""], ["prive", "Zelf (privé)", "terugbetalen"]];   // databank nog zonder script 083
const BETAALD_LABEL = { op_rekening: "Op rekening", overschrijving: "Overschrijving", bankkaart: "Bankkaart", kredietkaart: "Kredietkaart", tankkaart: "Tankkaart", kas: "Contant uit de kas", prive: "Privé betaald", bros_kaart: "Kaart BROS" };
const dagRij = (d) => (D().dagen || []).find(x => x.datum === d);
const formDatum = () => S.tab === "dag" && !S.project ? (S.dag || vandaag()) : null;
const eersteProject = (d) => { const t = D().taken.find(x => x.start && x.start <= d && (x.eind || x.start) >= d); return t ? t.project_id : ""; };
/** dagen van de voorbije week met iets ingegeven die nog niet afgesloten zijn */
function openDagen() {
  if (!S.v83) return []; const uit = [];
  for (let i = 1; i <= 7; i++) { const d = plusDagen(vandaag(), -i); const wd = dagRij(d); if (wd && wd.afgesloten_op) continue;
    if (D().uren.some(u => u.datum === d && u.status !== "teruggestuurd") || D().tickets.some(k => k.datum === d && k.status !== "afgekeurd")) uit.push(d); }
  return uit;
}

/* ---------- weergave ---------- */
function render() {
  if (!S.session) return renderLogin();
  if (S.setPassword) return renderSetPassword();
  if (!S.ready) { $("#app").innerHTML = S.loadError ? `<div class="login"><div class="card"><h1>Even geen verbinding</h1><p>${esc(S.loadError)}</p><button class="btn primary" data-herlaad="1">Opnieuw proberen</button></div></div>` : `<div class="loading">Je werkportaal wordt geladen…</div>`; return; }
  if (S.me && S.me.role !== "arbeider") { $("#app").innerHTML = `<div class="login"><div class="card"><div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Werkportaal</span></div><h1>Dit is het werkportaal</h1><p>Je bent ingelogd met een login die hier niet hoort (${esc(S.me.role)}).</p><p><a class="btn primary" href="../">Naar het Planbord</a> <button class="btn ghost" data-act="logout">Uitloggen</button></p></div></div>`; return; }
  const nTerug = teruggestuurd().length;
  const nOpen = openDagen().length;
  const tabs = (S.v83 ? [["dag", "Mijn dag" + (nOpen ? ` <span class="badge">${nOpen}</span>` : "")]] : []).concat([["taken", "Taken"], ["uren", "Uren" + (nTerug ? ` <span class="badge">${nTerug}</span>` : "")], ["tickets", S.v83 ? "Uitgaven" : "Kastickets"], ["projecten", "Projecten"]]);
  const body = S.project ? vProject(proj(S.project)) : ({ dag: vDag, taken: vTaken, uren: vUren, tickets: vTickets, projecten: vProjecten })[S.tab]();
  $("#app").innerHTML = `<header class="top"><div class="top-in"><div class="brand"><span class="mark">BROS</span><span class="name">Werkportaal</span></div>
      <div class="who"><span>${esc(S.me?.name || "")}</span><button class="btn ghost sm" data-act="vernieuw" title="Vernieuwen">↻</button><button class="btn ghost sm" data-act="logout">Uitloggen</button></div></div>
    <nav class="tabs">${tabs.map(([k, l]) => `<button class="${S.tab === k && !S.project ? "on" : ""}" data-tab="${k}">${l}</button>`).join("")}</nav></header><main>${body}</main>`;
  if ((S.tab === "tickets" || S.tab === "dag") && !S.project) ticketFotos();
}
function taakKaart(t, opties) {
  const p = proj(t.project_id); const laat = t.status !== "done" && t.eind && t.eind < vandaag(); const adr = adres(p);
  const ing = urenVanTaak(t.id).reduce((s, u) => s + Number(u.uren), 0);
  return `<div class="ap-taak${laat ? " laat" : ""}${t.status === "done" ? " klaar" : ""}">
    <div style="display:flex;justify-content:space-between;gap:10px"><div><h3>${esc(t.titel)}</h3><div class="ap-meta">${esc(projNaam(p))}${t.fase_nr ? " · " + esc(faseNaam(t.fase_nr)) : ""}</div></div>
      <div style="text-align:right;white-space:nowrap"><div class="ap-som"><b>${t.start ? esc(fmtDag(t.start)) : ""}${t.eind && t.eind !== t.start ? " → " + esc(fmtDag(t.eind)) : ""}</b></div><div class="ap-meta">${nl(t.uren_gepland)} u gepland${ing ? " · " + nl(ing) + " u ingediend" : ""}</div></div></div>
    ${t.afspraak_van ? `<div class="ap-meta" style="margin-top:4px">Afspraak ${esc(String(t.afspraak_van).slice(0, 5))}${t.afspraak_tot ? "–" + esc(String(t.afspraak_tot).slice(0, 5)) : ""}${t.afspraak_adres ? " · " + esc(t.afspraak_adres) : ""}</div>` : ""}
    ${t.notitie ? `<div style="white-space:pre-line;font-size:14px;margin-top:6px">${esc(t.notitie)}</div>` : ""}
    <div class="ap-rij">${adr ? `<a class="btn sm" href="${INFO.maps(adr)}" target="_blank" rel="noopener">⌖ ${esc(adr)}</a>` : ""}<button class="btn sm" data-act="proj" data-id="${esc(t.project_id)}">Klant &amp; info</button>
      ${opties === false || t.status === "done" ? "" : `<button class="btn sm primary" data-act="uren-voor" data-id="${esc(t.id)}">Uren ingeven</button>`}</div>
    ${S.urenVoor === t.id ? urenForm(t) : ""}</div>`;
}
function vTaken() {
  const ts = D().taken.slice().sort((a, b) => (a.start || "9").localeCompare(b.start || "9") || (a.titel || "").localeCompare(b.titel || ""));
  const open = ts.filter(t => t.status !== "done"); const v = vandaag(), week = plusDagen(v, 7);
  const grp = (titel, l) => l.length ? `<div class="ap-grp">${titel} · ${l.length}</div>${l.map(t => taakKaart(t)).join("")}` : "";
  const nTerug = teruggestuurd().length;
  return `<h1 style="margin-bottom:4px">Dag ${esc((S.me?.name || "").split(" ")[0])}</h1><p class="muted" style="margin-top:0">Je taken, met het werfadres en de klant. Geef na het werk je uren in${S.v83 ? ` bij <a href="#dag" data-tab="dag">Mijn dag</a>. Je planning staat ook in de Google-agenda "BROS - uitvoeringen"` : ""}.</p>
    ${nTerug ? `<div class="notice" style="border-color:var(--crit);background:var(--crit-soft)"><div><b>${nTerug === 1 ? "Eén urenregel kreeg" : nTerug + " urenregels kregen"} een opmerking van BROS</b><div class="muted" style="font-size:13px">Pas ze aan en dien ze opnieuw in.</div></div><button class="btn primary" data-tab="uren">Bekijken →</button></div>` : ""}
    ${open.length ? grp("Te laat", open.filter(t => t.eind && t.eind < v)) + grp("Vandaag", open.filter(t => !(t.eind && t.eind < v) && t.start && t.start <= v)) + grp("Komende week", open.filter(t => t.start && t.start > v && t.start <= week)) + grp("Later", open.filter(t => t.start && t.start > week)) + grp("Zonder datum", open.filter(t => !t.start))
      : `<div class="panel"><div class="empty"><b>Geen open taken</b>BROS zet je taken hier klaar, met de timing en de geplande uren.</div></div>`}
    ${ts.some(t => t.status === "done") ? `<details style="margin-top:18px"><summary class="muted" style="cursor:pointer">Afgewerkte taken (${ts.filter(t => t.status === "done").length})</summary>${ts.filter(t => t.status === "done").slice(-20).reverse().map(t => taakKaart(t, false)).join("")}</details>` : ""}`;
}
function urenForm(t, u, soort) {
  const rij = soort === "rijtijd"; const dagVast = formDatum();
  const standaardDatum = u ? u.datum : dagVast || (t && t.eind && t.eind < vandaag() ? t.eind : vandaag());
  const standaard = u ? u.uren : t ? (restUren(t) || "") : "";
  const pid = u ? u.project_id : eersteProject(standaardDatum);
  const projOpts = D().projecten.map(p => `<option value="${esc(p.id)}" ${pid === p.id ? "selected" : ""}>${esc(projNaam(p))}</option>`).join("");
  return `<form class="ap-form" data-uren="${esc(t ? t.id : "")}" data-id="${esc(u ? u.id : "")}" data-soort="${rij ? "rijtijd" : "werk"}">
    ${t ? "" : `<label class="breed">${rij ? "Rijtijd naar of voor het project" : "Project"}<select name="project" required><option value="">— kies —</option>${projOpts}</select></label>`}
    <label>Datum<input type="date" name="datum" value="${esc(standaardDatum)}" max="${vandaag()}" required></label>
    <label>${rij ? "Rijtijd (uren)" : "Uren"}${t ? ` <span class="muted" style="font-weight:400">(gepland ${nl(t.uren_gepland)} u)</span>` : ""}<input name="uren" inputmode="decimal" value="${esc(String(standaard).replace(".", ","))}" placeholder="${rij ? "bv. 0,75" : "bv. 7,5"}" required></label>
    ${rij ? "" : `<label>Van (optioneel)<input type="time" name="van" value="${esc(u && u.tijd_van ? String(u.tijd_van).slice(0, 5) : "")}"></label>
    <label>Tot (optioneel)<input type="time" name="tot" value="${esc(u && u.tijd_tot ? String(u.tijd_tot).slice(0, 5) : "")}"></label>`}
    <label class="breed">Opmerking (optioneel)<input name="opmerking" value="${esc(u ? u.opmerking : "")}" placeholder="${rij ? "bv. depot → werf → Hubo → werf" : "bv. extra tijd door aanpassing aan de kast"}"></label>
    ${t && !rij ? `<label class="breed" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="klaar" ${u && u.taak_klaar ? "checked" : ""}> De taak is klaar</label>` : ""}
    <div class="breed" style="display:flex;gap:8px"><button class="btn primary" type="submit">${u ? "Opnieuw indienen" : "Indienen"}</button><button class="btn ghost" type="button" data-act="uren-sluit">Annuleren</button></div><div class="msg breed"></div></form>`;
}
const UREN_ST = { ingediend: "Wacht op BROS", goedgekeurd: "Goedgekeurd", teruggestuurd: "Teruggestuurd" };
function urenRij(u) {
  const t = D().taken.find(x => x.id === u.taak_id); const p = proj(u.project_id);
  return `<div class="ap-taak" style="border-left-color:${u.status === "goedgekeurd" ? "var(--ok)" : u.status === "teruggestuurd" ? "var(--crit)" : "var(--warn)"}">
    <div style="display:flex;justify-content:space-between;gap:10px"><div><b>${esc(fmtDag(u.datum))}</b> · ${u.soort === "rijtijd" ? "Rijtijd" : t ? esc(t.titel) : "Andere uren"}<div class="ap-meta">${esc(projNaam(p))}${u.tijd_van ? " · " + esc(String(u.tijd_van).slice(0, 5)) + "–" + esc(String(u.tijd_tot || "").slice(0, 5)) : ""}${u.opmerking ? " · " + esc(u.opmerking) : ""}</div></div>
      <div style="text-align:right"><b class="ap-som">${nl(u.uren)} u</b><div><span class="ap-st ${u.status}">${UREN_ST[u.status]}</span></div></div></div>
    ${u.reden ? `<div style="margin-top:6px;font-size:13px;padding:6px 10px;border-radius:8px;background:var(--surface-2)"><b>BROS:</b> ${esc(u.reden)}</div>` : ""}
    ${u.status !== "goedgekeurd" ? `<div class="ap-rij"><button class="btn sm" data-act="uren-wijzig" data-id="${esc(u.id)}">Aanpassen</button><button class="btn sm ghost" data-act="uren-weg" data-id="${esc(u.id)}">Intrekken</button></div>` : ""}
    ${S.urenWijzig === u.id ? urenForm(u.soort === "rijtijd" ? null : t || null, u, u.soort) : ""}</div>`;
}
function vUren() {
  const l = D().uren; const terug = l.filter(u => u.status === "teruggestuurd"), wacht = l.filter(u => u.status === "ingediend"), ok = l.filter(u => u.status === "goedgekeurd");
  const teDoen = teDoenUren();
  const somWeek = (st) => l.filter(u => u.status === st && u.datum >= plusDagen(vandaag(), -6)).reduce((s, u) => s + Number(u.uren), 0);
  return `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div><h1 style="margin-bottom:4px">Uren</h1><p class="muted" style="margin-top:0">Bevestig of pas de geplande uren aan en dien ze in. BROS keurt ze goed.</p></div>
      ${S.urenVoor === "los" ? "" : `<button class="btn" data-act="uren-voor" data-id="los">+ Andere uren</button>`}</div>
    ${S.urenVoor === "los" ? `<div class="panel"><div class="panel-body"><b>Uren zonder taak</b>${urenForm(null)}</div></div>` : ""}
    <div class="ap-rij" style="margin:6px 0 4px"><span class="ap-st ingediend">Deze week ingediend: ${nl(somWeek("ingediend") + somWeek("goedgekeurd"))} u</span><span class="ap-st goedgekeurd">goedgekeurd: ${nl(somWeek("goedgekeurd"))} u</span></div>
    ${terug.length ? `<div class="ap-grp" style="color:var(--crit)">Teruggestuurd — pas aan</div>${terug.map(urenRij).join("")}` : ""}
    ${teDoen.length ? `<div class="ap-grp">Nog in te geven</div>${teDoen.map(t => taakKaart(t)).join("")}` : ""}
    ${wacht.length ? `<div class="ap-grp">Wacht op BROS</div>${wacht.map(urenRij).join("")}` : ""}
    ${ok.length ? `<div class="ap-grp">Goedgekeurd</div>${ok.slice(0, 30).map(urenRij).join("")}` : ""}
    ${!l.length && !teDoen.length ? `<div class="panel"><div class="empty"><b>Nog geen uren</b>Bij een taak klik je op "Uren ingeven".</div></div>` : ""}`;
}
const TICKET_ST = { ingediend: "Wacht op goedkeuring", goedgekeurd: "Goedgekeurd", afgekeurd: "Niet aanvaard" };
function ticketForm(dagVast) {
  const keuzes = S.v83 ? BETAALWIJZEN : BETAALWIJZEN_OUD; const pid = dagVast ? eersteProject(dagVast) : "";
  return `<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>${dagVast ? "Nieuwe uitgave · " + esc(fmtDag(dagVast)) : S.v83 ? "Nieuwe uitgave" : "Nieuw kasticket"}</h2></div><form id="ticketForm" class="panel-body ap-form" style="background:none;padding:0 18px 18px">
      <label class="breed">Foto van het ticket of de bon<input type="file" name="foto" accept="image/*" capture="environment" multiple required></label>
      ${dagVast ? `<input type="hidden" name="datum" value="${esc(dagVast)}">` : `<label>Datum<input type="date" name="datum" value="${vandaag()}" max="${vandaag()}" required></label>`}
      <label>Bedrag incl. btw<input name="bedrag" inputmode="decimal" placeholder="bv. 23,45" required></label>
      <label>Winkel<input name="winkel" placeholder="bv. Hubo, tankstation"></label>
      <label>Project<select name="project"><option value="">— algemeen —</option>${D().projecten.map(p => `<option value="${esc(p.id)}" ${pid === p.id ? "selected" : ""}>${esc(projNaam(p))}</option>`).join("")}</select></label>
      <div class="breed"><div style="font-size:12px;font-weight:600;color:var(--ink-2);margin-bottom:4px">Hoe betaalde je?</div><div class="ap-keuze">${keuzes.map(([v, l, uitleg], i) => `<label title="${esc(uitleg)}"><input type="radio" name="betaald" value="${v}" ${i === 0 ? "required" : ""}> ${esc(l)}${uitleg ? ` <span class="muted" style="font-weight:400">· ${esc(uitleg)}</span>` : ""}</label>`).join("")}</div></div>
      <label class="breed">Wat kocht je? (optioneel)<input name="omschrijving" placeholder="bv. schroeven en silicone voor de badkamer, diesel"></label>
      <div class="breed" style="display:flex;gap:8px"><button class="btn primary" type="submit">Versturen</button><button class="btn ghost" type="button" data-act="ticket-nieuw">Annuleren</button></div><div class="msg breed"></div></form></div>`;
}
function ticketKaart(k) {
  return `<div class="ap-taak ap-ticket" style="border-left-color:${k.status === "goedgekeurd" ? "var(--ok)" : k.status === "afgekeurd" ? "var(--crit)" : "var(--warn)"}"><div style="display:flex;gap:12px;align-items:flex-start">
        <img data-kt="${esc((k.fotos || [])[0]?.path || "")}" alt="">
        <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(k.winkel || "Kasticket")} · ${esc(fmt(k.datum))}</b><b class="ap-som">${eur(k.bedrag)}</b></div>
          <div class="ap-meta">${esc(BETAALD_LABEL[k.betaald] || k.betaald)}${k.project_id && proj(k.project_id) ? " · " + esc(projNaam(proj(k.project_id))) : ""}${k.omschrijving ? " · " + esc(k.omschrijving) : ""}</div>
          <div class="ap-rij" style="margin-top:4px"><span class="ap-st ${k.status}">${TICKET_ST[k.status]}</span>${k.status === "goedgekeurd" && k.betaald === "prive" ? `<span class="ap-st ${k.terugbetaald_op ? "goedgekeurd" : "ingediend"}">${k.terugbetaald_op ? "Terugbetaald " + esc(fmt(k.terugbetaald_op)) : "Terug te betalen"}</span>` : ""}
            ${k.status === "ingediend" ? `<button class="btn sm ghost" data-act="ticket-weg" data-id="${esc(k.id)}">Intrekken</button>` : ""}</div>
          ${k.reden ? `<div style="font-size:13px;margin-top:6px"><b>BROS:</b> ${esc(k.reden)}</div>` : ""}</div></div></div>`;
}
function vTickets() {
  const l = D().tickets;
  const terug = l.filter(k => k.status === "goedgekeurd" && k.betaald === "prive" && !k.terugbetaald_op).reduce((s, k) => s + Number(k.bedrag), 0);
  return `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div><h1 style="margin-bottom:4px">${S.v83 ? "Uitgaven" : "Kastickets"}</h1><p class="muted" style="margin-top:0">Kocht of tankte je iets voor het werk? Neem een foto van het ticket en duid aan hoe je betaalde. Na goedkeuring gaat het naar de boekhouding.</p></div>
      ${S.ticketNieuw ? "" : `<button class="btn primary" data-act="ticket-nieuw">+ Ticket</button>`}</div>
    ${terug ? `<div class="notice"><div><b>Terug te krijgen: ${eur(terug)}</b><div class="muted" style="font-size:13px">Privé betaalde tickets die BROS goedkeurde en nog terugbetaalt.</div></div></div>` : ""}
    ${S.ticketNieuw ? ticketForm(null) : ""}
    ${l.length ? l.map(ticketKaart).join("")
      : `<div class="panel"><div class="empty"><b>Nog geen tickets</b>Klik op "+ Ticket" en neem een foto.</div></div>`}`;
}
/* ---------- 1.95 (script 083): Mijn dag ---------- */
function vDag() {
  const d = S.dag || vandaag(); const wd = dagRij(d); const dicht = !!(wd && wd.afgesloten_op);
  const uren = D().uren.filter(u => u.datum === d); const werk = uren.filter(u => u.soort !== "rijtijd"), rij = uren.filter(u => u.soort === "rijtijd");
  const tickets = D().tickets.filter(k => k.datum === d); const tTel = tickets.filter(k => k.status !== "afgekeurd");
  const taken = D().taken.filter(t => t.status !== "done" && t.start && t.start <= d && (t.eind || t.start) >= d && !urenVanTaak(t.id).some(u => u.datum === d));
  const som = (l) => l.filter(u => u.status !== "teruggestuurd").reduce((s, u) => s + Number(u.uren), 0);
  const open = openDagen().filter(x => x !== d); const isVandaag = d === vandaag();
  const tijd = (ts) => new Date(ts).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });
  return `<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap"><div><h1 style="margin-bottom:2px">${isVandaag ? "Mijn dag" : "Dag " + esc(fmtDag(d))}</h1><p class="muted" style="margin:0 0 6px">Geef na het werk je uren, rijtijd, kilometers en uitgaven in en sluit je dag af.</p></div>
      <div class="ap-rij" style="margin:0 0 8px;align-items:center"><button class="btn sm" data-act="dag" data-d="${plusDagen(d, -1)}" aria-label="Vorige dag">‹</button><input type="date" id="dagKies" value="${esc(d)}" max="${vandaag()}" aria-label="Dag kiezen" style="padding:6px 8px;border:1px solid var(--line-2);border-radius:10px;font:inherit">${isVandaag ? "" : `<button class="btn sm" data-act="dag" data-d="${plusDagen(d, 1)}" aria-label="Volgende dag">›</button><button class="btn sm ghost" data-act="dag" data-d="${vandaag()}">Vandaag</button>`}</div></div>
    ${open.length ? `<div class="notice"><div><b>Nog niet afgesloten:</b> ${open.map(x => `<button class="btn sm" data-act="dag" data-d="${x}" style="margin:2px 4px 2px 0">${esc(fmtDag(x))}</button>`).join("")}</div></div>` : ""}
    ${dicht ? `<div class="notice" style="border-color:var(--ok);background:var(--ok-soft)"><div><b>✓ Dag afgesloten</b> om ${esc(tijd(wd.afgesloten_op))}<div class="muted" style="font-size:13px">${[wd.km != null ? nl(wd.km, 1) + " km" + (wd.traject ? " (" + esc(wd.traject) + ")" : "") : "", wd.opmerking ? esc(wd.opmerking) : ""].filter(Boolean).join(" · ") || "Bedankt!"}</div></div><button class="btn sm ghost" data-act="dag-heropen" data-d="${esc(d)}">Heropenen</button></div>` : ""}
    <div class="ap-grp">Uren · ${nl(som(werk))} u</div>
    ${taken.map(t => taakKaart(t)).join("")}
    ${werk.map(urenRij).join("")}
    ${S.urenVoor === "los" ? `<div class="panel"><div class="panel-body"><b>Uren zonder taak</b>${urenForm(null)}</div></div>` : `<div class="ap-rij"><button class="btn sm" data-act="uren-voor" data-id="los">+ Andere uren</button></div>`}
    <div class="ap-grp">Rijtijd · ${nl(som(rij))} u</div>
    ${rij.map(urenRij).join("")}
    ${S.urenVoor === "rij" ? `<div class="panel"><div class="panel-body"><b>Rijtijd</b>${urenForm(null, null, "rijtijd")}</div></div>` : `<div class="ap-rij"><button class="btn sm" data-act="uren-voor" data-id="rij">+ Rijtijd</button></div>`}
    <div class="ap-grp">Uitgaven · ${tTel.length}</div>
    ${tickets.map(ticketKaart).join("")}
    ${S.ticketNieuw ? ticketForm(d) : `<div class="ap-rij"><button class="btn sm" data-act="ticket-nieuw">+ Uitgave met foto</button></div>`}
    ${dicht ? "" : `<div class="ap-grp">Dag afsluiten</div>
    <form id="dagForm" class="ap-form" data-dag="${esc(d)}">
      <label>Kilometers (optioneel)<input name="km" inputmode="decimal" value="${esc(wd && wd.km != null ? String(wd.km).replace(".", ",") : "")}" placeholder="bv. 42"></label>
      <label>Traject (optioneel)<input name="traject" value="${esc(wd ? wd.traject : "")}" placeholder="bv. thuis → werf → Hubo → thuis"></label>
      <label class="breed">Opmerking (optioneel)<input name="opmerking" value="${esc(wd ? wd.opmerking : "")}" placeholder="bv. verlof, ziek, of iets dat BROS moet weten"></label>
      ${tTel.length ? "" : `<label class="breed" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="geen" ${wd && wd.geen_uitgaven ? "checked" : ""}> Ik had vandaag geen uitgaven</label>`}
      <div class="breed ap-meta">Ingegeven: <b>${nl(som(werk))} u</b> werk · <b>${nl(som(rij))} u</b> rijtijd · <b>${tTel.length}</b> ${tTel.length === 1 ? "uitgave" : "uitgaven"}</div>
      <div class="breed"><button class="btn primary" type="submit">Dag afsluiten</button></div><div class="msg breed"></div></form>`}`;
}
async function ticketFotos() {   // privé opslag: tijdelijke links voor de miniaturen
  const imgs = [...document.querySelectorAll("img[data-kt]")].filter(i => i.dataset.kt); if (!imgs.length) return;
  const { data } = await sb.storage.from("kastickets").createSignedUrls(imgs.map(i => i.dataset.kt), 600).catch(() => ({ data: null }));
  (data || []).forEach((x, i) => { if (x && x.signedUrl && imgs[i]) { imgs[i].src = x.signedUrl; imgs[i].dataset.lb = x.signedUrl; imgs[i].style.cursor = "zoom-in"; } });
}
function vProjecten() {
  return `<h1 style="margin-bottom:12px">Projecten</h1>${D().projecten.length ? D().projecten.map(p => { const n = D().taken.filter(t => t.project_id === p.id && t.status !== "done").length;
    return `<button class="ap-taak" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:inherit" data-act="proj" data-id="${esc(p.id)}"><h3>${esc(projNaam(p))}</h3><div class="ap-meta">${esc(adres(p))}${n ? " · " + n + " open " + (n === 1 ? "taak" : "taken") : ""}</div></button>`; }).join("")
    : `<div class="panel"><div class="empty"><b>Nog geen projecten</b>BROS koppelt je aan een project of geeft je een taak.</div></div>`}`;
}
function vProject(p) {
  if (!p) { S.project = null; return vProjecten(); }
  const ts = D().taken.filter(t => t.project_id === p.id && t.status !== "done");
  const pl = D().planning.filter(x => x.project_id === p.id && (x.start || x.eind)).sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")));
  const plannen = D().plannen.filter(x => x.project_id === p.id).sort((a, b) => (a.volgorde || 0) - (b.volgorde || 0));
  const wps = D().werfpunten.filter(v => v.project_id === p.id); const nps = D().nsPunten.filter(n => n.project_id === p.id);
  return `<p style="margin:0 0 8px"><button class="btn ghost sm" data-act="terug">‹ Terug</button></p><h1 style="margin-bottom:12px">${esc(projNaam(p))}</h1>
    ${INFO.kaart({ ...p, contacten: D().contacten.filter(c => c.project_id === p.id) })}
    ${ts.length ? `<div class="ap-grp">Jouw taken</div>${ts.map(t => taakKaart(t)).join("")}` : ""}
    ${wps.length ? `<div class="ap-grp">Werfpunten voor jou</div>${wps.map(v => wpKaart(v)).join("")}` : ""}
    ${nps.length && typeof NSW === "object" ? `<div class="ap-grp">Naservice voor jou</div>${nps.map(nsKaart).join("")}` : ""}
    ${pl.length ? `<div class="ap-grp">Planning</div><div class="panel"><div class="panel-body">${pl.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line)"><span>${esc(faseNaam(x.fase_nr) || "Fase " + x.fase_nr)}</span><span class="ap-som muted">${esc(fmt(x.start))} → ${esc(fmt(x.eind))}</span></div>`).join("")}</div></div>` : ""}
    ${plannen.length ? `<div class="ap-grp">Plannen</div><div class="ap-rij">${plannen.map(x => `<a class="btn sm" href="${esc(/^https:\/\//.test(x.url || "") ? x.url : "#")}" target="_blank" rel="noopener">${esc(x.naam || "Plan")}</a>`).join("")}</div>` : ""}`;
}
const WP_ST = { open: "Open", opgelost: "Opgelost — BROS controleert", gecontroleerd: "Afgewerkt", vervallen: "Vervallen" };
function wpKaart(v) {
  const fs = (v.fotos || []).filter(f => /^https:\/\//.test(f.url || ""));
  return `<div class="ap-taak${v.status === "open" && v.deadline && v.deadline < vandaag() ? " laat" : ""}"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(v.titel || "Werfpunt")}</b><span class="ap-st ${v.status === "open" ? "ingediend" : "goedgekeurd"}">${WP_ST[v.status] || v.status}</span></div>
    <div class="ap-meta">${esc([v.ruimte, v.deadline ? "op te lossen tegen " + fmt(v.deadline) : ""].filter(Boolean).join(" · "))}</div>
    ${v.omschrijving ? `<div style="white-space:pre-line;font-size:14px;margin-top:6px">${esc(v.omschrijving)}</div>` : ""}
    ${fs.length ? `<div class="ns-tl-fotos">${fs.map(f => `<img src="${esc(f.url)}" data-lb="${esc(f.url)}" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:8px;cursor:zoom-in">`).join("")}</div>` : ""}
    ${v.status === "open" ? `<form class="ap-form" data-wp="${esc(v.id)}"><label class="breed">Wat deed je? (optioneel)<input name="opmerking"></label><label class="breed">Foto (optioneel)<input type="file" name="foto" accept="image/*" capture="environment" multiple></label><div class="breed"><button class="btn sm primary" type="submit">Opgelost melden</button></div><div class="msg breed"></div></form>` : ""}</div>`;
}
function nsKaart(n) {
  const evs = D().nsTijdlijn.filter(x => x.punt_id === n.id); const kan = n.status === "aanvaard" || n.status === "ingepland";
  return `<div class="ap-taak"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(n.titel)} <span class="muted" style="font-weight:400">${NSW.nr(n)}</span></b>${NSW.pill(n.status)}</div>
    <div class="ap-meta">${esc([n.ruimte, "gemeld op " + NSW.fmtKort(n.ontvangen_op)].filter(Boolean).join(" · "))}${n.gepland_op ? ` · <b>herstelling op ${esc(NSW.fmt(n.gepland_op))}</b>` : ""}</div>
    ${NSW.stappen(n, evs)}${n.omschrijving ? `<div style="white-space:pre-line;font-size:14px;margin-top:6px">${esc(n.omschrijving)}</div>` : ""}
    ${kan ? `<div class="ap-form" style="grid-template-columns:1fr 1fr"><form data-ns="ingepland" data-id="${esc(n.id)}" style="display:contents"><label>Datum herstelling<input type="date" name="datum" value="${esc(n.gepland_op || "")}" required></label><div><button class="btn sm" type="submit">Inplannen</button></div></form></div>
      <form class="ap-form" data-ns="opgelost" data-id="${esc(n.id)}"><label class="breed">Wat deed je?<input name="tekst"></label><label class="breed">Foto<input type="file" name="foto" accept="image/*" capture="environment" multiple></label><div class="breed"><button class="btn sm primary" type="submit">Opgelost melden</button></div><div class="msg breed"></div></form>` : ""}
    <details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600;font-size:14px">Opvolging (${evs.length})</summary>${NSW.tijdlijn(evs)}</details></div>`;
}

/* ---------- foto's ---------- */
async function verklein(file, max = 1800, q = 0.85) {
  let img = null, tmp = null;
  if (window.createImageBitmap) img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!img) img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Foto niet leesbaar")); tmp = URL.createObjectURL(file); i.src = tmp; });
  const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); if (tmp) URL.revokeObjectURL(tmp);
  return new Promise(r => c.toBlob(b => r({ blob: b, w: c.width, h: c.height }), "image/jpeg", q));
}
async function uploadWerf(pid, file) {   // werfpunten en naservice: openbare werf-opslag, map <project>/arbeider/
  const f = await verklein(file, 1600, 0.82); const path = `${pid}/arbeider/${Date.now()}-${typeof rndId === "function" ? rndId() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await sb.storage.from("werf").upload(path, f.blob, { contentType: "image/jpeg" }); if (error) throw new Error("Foto uploaden mislukte: " + error.message);
  return { path, url: sb.storage.from("werf").getPublicUrl(path).data.publicUrl, w: f.w, h: f.h };
}
async function uploadTicket(file) {   // privé opslag: <eigen id>/<bestand>.jpg
  const f = await verklein(file, 2000, 0.85); const path = `${S.session.user.id}/${Date.now()}-${typeof rndId === "function" ? rndId() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await sb.storage.from("kastickets").upload(path, f.blob, { contentType: "image/jpeg" }); if (error) throw new Error("Foto uploaden mislukte: " + error.message);
  return { path };
}
function nsMail(id) { if (cfg.driveScriptUrl) fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "naservicemail", id, token: S.session?.access_token || "" }), redirect: "follow" }).catch(() => { }); }

/* ---------- gebeurtenissen ---------- */
async function herlaad() { try { await loadAll(); } catch (e) { } render(); }
document.addEventListener("click", async (e) => {
  const lbEl = e.target.closest && e.target.closest("[data-lb]"); if (lbEl) { const lb = $("#lb"); lb.innerHTML = `<img src="${esc(lbEl.dataset.lb)}" alt="">`; lb.classList.add("show"); return; }
  if (e.target.closest && e.target.closest("#lb")) { $("#lb").classList.remove("show"); return; }
  const el = e.target.closest && e.target.closest("[data-tab],[data-act]"); if (!el) return; const d = el.dataset;
  if (d.tab) { if (el.tagName === "A") e.preventDefault(); S.tab = d.tab; S.project = null; S.urenVoor = null; S.urenWijzig = null; S.ticketNieuw = false; render(); window.scrollTo({ top: 0 }); return; }
  if (d.act === "dag") { const x = d.d > vandaag() ? vandaag() : d.d; S.dag = x; S.tab = "dag"; S.project = null; S.urenVoor = null; S.urenWijzig = null; S.ticketNieuw = false; render(); return; }
  if (d.act === "dag-heropen") { if (!confirm("Deze dag heropenen om iets aan te passen? Sluit hem daarna opnieuw af.")) return; const { error } = await sb.rpc("werkdag_heropenen", { p_datum: d.d }); if (error) return toast(error.message, 6000); toast("Heropend"); return herlaad(); }
  if (d.act === "logout") { sb.auth.signOut().then(() => location.reload()); return; }
  if (d.act === "vernieuw") { await herlaad(); toast("Bijgewerkt"); return; }
  if (d.act === "proj") { S.project = d.id; S.urenVoor = null; render(); window.scrollTo({ top: 0 }); return; }
  if (d.act === "terug") { S.project = null; render(); return; }
  if (d.act === "uren-voor") { S.urenVoor = S.urenVoor === d.id ? null : d.id; S.urenWijzig = null; render(); const f = document.querySelector("form[data-uren] input[name=uren]"); if (f) f.focus(); return; }
  if (d.act === "uren-sluit") { S.urenVoor = null; S.urenWijzig = null; render(); return; }
  if (d.act === "uren-wijzig") { S.urenWijzig = d.id; S.urenVoor = null; render(); return; }
  if (d.act === "uren-weg") { if (!confirm("Deze uren intrekken?")) return; const { error } = await sb.rpc("werk_uren_intrekken", { p_id: d.id }); if (error) return toast(error.message, 6000); toast("Ingetrokken"); return herlaad(); }
  if (d.act === "ticket-nieuw") { S.ticketNieuw = !S.ticketNieuw; render(); return; }
  if (d.act === "ticket-weg") { if (!confirm("Dit ticket intrekken?")) return; const { error } = await sb.rpc("kasticket_intrekken", { p_id: d.id }); if (error) return toast(error.message, 6000); toast("Ingetrokken"); return herlaad(); }
});
document.addEventListener("change", (e) => { if (e.target && e.target.id === "dagKies" && e.target.value) { S.dag = e.target.value > vandaag() ? vandaag() : e.target.value; S.urenVoor = null; S.ticketNieuw = false; render(); } });
document.addEventListener("submit", async (e) => {
  const f = e.target; if (!S.ready) return; const m = f.querySelector(".msg"); const fout = (t) => { if (m) { m.className = "msg err breed"; m.textContent = t; } else toast(t, 6000); f.querySelectorAll("button").forEach(b => b.disabled = false); };
  if (f.dataset.uren !== undefined) {
    e.preventDefault(); const uren = leesGetal(f.uren.value);
    if (uren == null || isNaN(uren) || uren <= 0 || uren > 24) return fout("Vul het aantal uren in (bv. 7,5).");
    if (f.van && f.tot && f.van.value && f.tot.value && f.tot.value <= f.van.value) return fout("Het einduur ligt vóór het beginuur.");
    f.querySelectorAll("button").forEach(b => b.disabled = true);
    const { error } = await sb.rpc("werk_uren_indienen", { p_taak: f.dataset.uren || null, p_datum: f.datum.value, p_uren: uren, p_opmerking: f.opmerking.value.trim(), p_van: f.van ? f.van.value || null : null, p_tot: f.tot ? f.tot.value || null : null,
      p_project: f.project ? f.project.value || null : null, p_klaar: !!(f.klaar && f.klaar.checked), p_id: f.dataset.id || null, ...(S.v83 ? { p_soort: f.dataset.soort || "werk" } : {}) });
    if (error) return fout(error.message);
    S.urenVoor = null; S.urenWijzig = null; toast("Ingediend — BROS keurt je uren goed.", 4500); return herlaad();
  }
  if (f.id === "dagForm") {
    e.preventDefault(); const km = leesGetal(f.km.value);
    if (km !== null && (isNaN(km) || km < 0 || km > 2000)) return fout("Kilometers: een getal tussen 0 en 2000.");
    f.querySelectorAll("button").forEach(b => b.disabled = true);
    const { error } = await sb.rpc("werkdag_afsluiten", { p_datum: f.dataset.dag, p_km: km, p_traject: f.traject.value.trim(), p_opmerking: f.opmerking.value.trim(), p_geen_uitgaven: !!(f.geen && f.geen.checked) });
    if (error) return fout(error.message);
    toast("Dag afgesloten — bedankt!", 4000); return herlaad();
  }
  if (f.id === "ticketForm") {
    e.preventDefault(); const bedrag = leesGetal(f.bedrag.value); const files = [...(f.foto.files || [])].slice(0, 4);
    if (!files.length) return fout("Neem een foto van het ticket.");
    if (bedrag == null || isNaN(bedrag) || bedrag <= 0) return fout("Vul het bedrag in (bv. 23,45).");
    const betaald = (f.querySelector("input[name=betaald]:checked") || {}).value; if (!betaald) return fout("Duid aan hoe je betaalde.");
    f.querySelectorAll("button").forEach(b => b.disabled = true); if (m) { m.className = "msg breed"; m.textContent = "Foto uploaden…"; }
    try {
      const fotos = []; for (const x of files) fotos.push(await uploadTicket(x));
      const { error } = await sb.rpc("kasticket_indienen", { p_datum: f.datum.value, p_bedrag: bedrag, p_betaald: betaald, p_fotos: fotos, p_winkel: f.winkel.value.trim(), p_omschrijving: f.omschrijving.value.trim(), p_project: f.project.value || null });
      if (error) throw new Error(error.message);
    } catch (x) { return fout(x.message || String(x)); }
    S.ticketNieuw = false; toast("Verstuurd — BROS keurt het ticket goed.", 4500); return herlaad();
  }
  if (f.dataset.wp) {
    e.preventDefault(); const v = D().werfpunten.find(x => x.id === f.dataset.wp); if (!v) return;
    if (!confirm("Je meldt dit werfpunt als opgelost. BROS controleert het.")) return;
    f.querySelectorAll("button").forEach(b => b.disabled = true);
    try { const fotos = []; for (const x of [...(f.foto.files || [])].slice(0, 6)) fotos.push(await uploadWerf(v.project_id, x));
      const { error } = await sb.rpc("arbeider_werfpunt_opgelost", { p_id: v.id, p_opmerking: f.opmerking.value.trim(), p_fotos: fotos }); if (error) throw new Error(error.message);
    } catch (x) { return fout(x.message || String(x)); }
    toast("Gemeld als opgelost — bedankt!"); return herlaad();
  }
  if (f.dataset.ns) {
    e.preventDefault(); const n = D().nsPunten.find(x => x.id === f.dataset.id); if (!n) return; const act = f.dataset.ns;
    if (act === "opgelost" && !confirm("Je meldt dit punt als opgelost. BROS kijkt het na — de klant ziet je melding.")) return;
    f.querySelectorAll("button").forEach(b => b.disabled = true);
    try { const fotos = []; if (f.foto) for (const x of [...(f.foto.files || [])].slice(0, 6)) fotos.push(await uploadWerf(n.project_id, x));
      const { error } = await sb.rpc("naservice_actie", { p_punt: n.id, p_actie: act, p_tekst: f.tekst ? f.tekst.value.trim() : "", p_datum: f.datum ? f.datum.value : null, p_fotos: fotos }); if (error) throw new Error(error.message);
    } catch (x) { return fout(x.message || String(x)); }
    nsMail(n.id); toast(act === "opgelost" ? "Gemeld als opgelost — BROS kijkt het na." : "Ingepland — BROS ziet de datum."); return herlaad();
  }
});

/* ---------- login / wachtwoord ---------- */
function renderLogin() {
  $("#app").innerHTML = `<div class="login"><div class="card">
    <div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Werkportaal</span></div>
    <h1>Inloggen</h1><p>Je taken, uren en uitgaven bij BROS.</p>
    <form id="loginForm"><div class="field"><label for="email">E-mailadres</label><input id="email" type="email" required autocomplete="username"></div>
    <div class="field"><label for="password">Wachtwoord</label><input id="password" type="password" required autocomplete="current-password"></div>
    <button class="btn primary" type="submit" id="loginBtn" style="width:100%;justify-content:center">Inloggen</button></form>
    <div class="msg${loginNotice ? " err" : ""}" id="loginMsg">${esc(loginNotice)}</div>
    <p style="margin:14px 0 0;font-size:13px"><button class="btn ghost sm" type="button" id="loginForgot">Wachtwoord vergeten of nog geen wachtwoord?</button></p></div></div>`;
  $("#loginForgot").onclick = async () => {
    loginNotice = ""; const email = $("#email").value.trim(); const m = $("#loginMsg"); m.className = "msg"; m.textContent = "";
    if (!email) { m.className = "msg err"; m.textContent = "Vul eerst je e-mailadres in."; $("#email").focus(); return; }
    $("#loginForgot").disabled = true; let error = null;
    if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "reset", email }), redirect: "follow" }); const j = await r.json(); if (!j.ok) error = { message: j.error || "onbekende fout" }; } catch (x) { error = x; } }
    else ({ error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; $("#loginForgot").disabled = false; }
    else m.textContent = "Als dit adres bij ons bekend is, krijg je zo een mail (kijk ook bij ongewenste mail). Klik op de link en kies een wachtwoord.";
  };
  $("#loginForm").onsubmit = async (e) => {
    e.preventDefault(); loginNotice = ""; const btn = $("#loginBtn"); btn.disabled = true; const m = $("#loginMsg"); m.className = "msg"; m.textContent = "";
    const { error } = await sb.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#password").value });
    if (error) { m.className = "msg err"; m.textContent = /invalid/i.test(error.message) ? "E-mailadres of wachtwoord klopt niet." : "Dat lukte niet: " + error.message; btn.disabled = false; }
  };
}
function renderSetPassword() {
  $("#app").innerHTML = `<div class="login"><div class="card"><div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Werkportaal</span></div>
    <h1>Kies een wachtwoord</h1><p>Kies een wachtwoord waarmee je voortaan inlogt.</p>
    <form id="pwForm"><div class="field"><label for="pw1">Nieuw wachtwoord</label><input id="pw1" type="password" required minlength="8" autocomplete="new-password" placeholder="minstens 8 tekens"></div>
      <div class="field"><label for="pw2">Nog eens, ter controle</label><input id="pw2" type="password" required minlength="8" autocomplete="new-password"></div>
      <button class="btn primary" type="submit" id="pwBtn" style="width:100%;justify-content:center">Opslaan en binnengaan</button></form><div class="msg" id="pwMsg"></div></div></div>`;
  $("#pwForm").onsubmit = async (e) => {
    e.preventDefault(); const m = $("#pwMsg"); const a = $("#pw1").value, b = $("#pw2").value;
    if (a.length < 8) { m.className = "msg err"; m.textContent = "Kies minstens 8 tekens."; return; }
    if (a !== b) { m.className = "msg err"; m.textContent = "De twee wachtwoorden zijn niet gelijk."; return; }
    $("#pwBtn").disabled = true; const { error } = await sb.auth.updateUser({ password: a });
    if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; $("#pwBtn").disabled = false; return; }
    history.replaceState(null, "", location.pathname); S.setPassword = false; start();
  };
}
async function start() { S.ready = false; render(); try { await loadAll(); S.ready = true; S.loadError = null; } catch (e) { S.loadError = e.message || String(e); } render(); }
async function boot() {
  render();
  const { data: { session } } = await sb.auth.getSession(); S.session = session;
  if (session && (URL_AUTH.type === "invite" || URL_AUTH.type === "recovery" || URL_AUTH.type === "magiclink")) S.setPassword = true;
  render();
  sb.auth.onAuthStateChange((evt, sess) => { const had = !!S.session; S.session = sess;
    if (evt === "PASSWORD_RECOVERY" && sess) { S.setPassword = true; render(); return; }
    if (sess && !had && !S.setPassword) start(); if (!sess) { S.ready = false; S.setPassword = false; render(); } });
  if (session && !S.setPassword) start();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.ready && !document.querySelector("main form input:focus")) herlaad(); });
}
boot();
