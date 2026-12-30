/* =====================================================================
   BROS Klantenportaal — alleen-lezen zicht van de bouwheer op zijn project
   Leest uitsluitend de klant_*-views (databasescript 011): geen kostprijzen, marges of interne notities.
   ===================================================================== */
if (window.top !== window.self) { try { window.top.location.replace(window.location.href); } catch (e) { document.documentElement.innerHTML = ""; } }   // niet in een vreemd frame (clickjacking)
const PORTAAL_VERSION = "1.71.0";
const todayLocal = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
const safeUrl = (u) => /^https?:\/\//i.test(String(u || "")) ? u : "#";
const cfg = window.PLANBORD_CONFIG || {};
const VB = window.BROS_VOORBEELD || { start: () => undefined, installeer: () => { }, rol: null };   // testmodus (script 038)
const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, VB.start("klant")); VB.installeer(sb, cfg);
const $ = (s, r = document) => r.querySelector(s);
const nt = (s) => `<span data-nt>${esc(s)}</span>`;   // inhoud uit de databank: niet vertalen (klant/i18n-en.js)
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const eur = (n, dec = 2) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR", minimumFractionDigits: dec, maximumFractionDigits: dec });
const nl = (n, dec = 2) => Number(n || 0).toLocaleString("nl-BE", { minimumFractionDigits: 0, maximumFractionDigits: dec });
const pct = (x) => nl(Math.round(x * 1000) / 10, 1) + " %";
const fmt = (s) => { if (!s) return "—"; const [y, m, d] = s.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const tijd = (t) => t ? String(t).slice(0, 5) : "";
const MAAND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const fmtLang = (s) => { if (!s) return "—"; const d = new Date(s.slice(0, 10) + "T00:00:00"); return `${d.getDate()} ${MAAND[d.getMonth()]} ${d.getFullYear()}`; };
const PROJ_STATUS = { offerte: "In offerte", lopend: "In uitvoering", on_hold: "Even gepauzeerd", voorlopig: "Voorlopig opgeleverd", afgerond: "Opgeleverd", verloren: "Niet doorgegaan" };   // 1.87: voorlopig opgeleverd
const MS_STATUS = { offerte: "Offerte", akkoord: "Akkoord", meerwerk: "Meerwerk", minwerk: "Minwerk" };
const VORD_SOORT = { voorschot: "Voorschot", vordering: "Vordering", slotfactuur: "Slotfactuur", meerwerk: "Meerwerkfactuur" };
const VORD_STATUS = { verzonden: "Te betalen", betaald: "Betaald" };
const URL_AUTH = (() => {
  const h = location.hash.startsWith("#") ? location.hash.slice(1) : "";
  const q = location.search.startsWith("?") ? location.search.slice(1) : "";
  const p = new URLSearchParams(h.includes("=") ? h : q);
  const err = p.get("error_description") || p.get("error_code") || p.get("error") || "";
  if (err) history.replaceState(null, "", location.pathname);
  return { type: p.get("type") || "", error: err };
})();

const S = { session: null, me: null, ready: false, loadError: null, setPassword: false, passwordForced: false, tab: "welkom", project: null, data: null, msRuimte: (() => { try { return localStorage.getItem("bros.klant.msRuimte") !== "0"; } catch (e) { return true; } })() };
let loginNotice = URL_AUTH.error ? (/expired|invalid|otp/i.test(URL_AUTH.error) ? "Deze link is vervallen of al gebruikt. Log in met je wachtwoord, of vraag hieronder een nieuwe link aan." : "Er ging iets mis met de link: " + URL_AUTH.error) : "";

function toast(msg, ms = 3500) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }

/* ---------- gegevens ---------- */
async function loadAll(stil) {
  // per 1000 rijen ophalen, altijd in een vaste volgorde (anders vallen er bij grote meetstaten posten weg en klopt het totaal niet)
  const ORDE = { fasen: ["nr"], loten: ["nr"], klant_planning: ["project_id", "fase_nr"], klant_oplevering: ["project_id"] };
  const q = async (v, sel = "*") => { const PAGE = 1000; let all = [];
    for (let from = 0; ; from += PAGE) {
      let r = sb.from(v).select(sel); (ORDE[v] || ["id"]).forEach(c => { r = r.order(c, { ascending: true }); }); r = await r.range(from, from + PAGE - 1);
      if (r.error) throw new Error(v + ": " + r.error.message);
      all = all.concat(r.data || []); if (!r.data || r.data.length < PAGE) return all;
    } };
  const opt = (v) => q(v).catch(() => []);   // views van recente databasescripts: ontbreken ze nog, dan gewoon leeg
  const [me, projecten, meetstaat, vorderingen, regels, planning, uren, documenten, team, ik, fasen, loten, inst, goedkeuringen, notities, notitieTaken, mijnTaken, planTaken, werfverslagen, assistent, chat, keuzes, keuzeOpties, mwAanvragen, werfpunten, werfFotos, werfUpdates, woningdossier, tekenaars, afspraken, aanFacturen, vergaderverslagen, ontwerpRondes, ontwerpDocs, ontwerpFeedback, taakPunten, nsOpl, nsPunten, nsTijdlijn, opl, oplDocs, oplPunten, vordBet, tevr, commissies, cmBetalingen] = await Promise.all([
    sb.from("profiles").select("id,name,email,role").eq("id", S.session.user.id).maybeSingle().then(r => r.data),
    q("klant_project"), q("klant_meetstaat"), Promise.all([q("klant_vorderingen"), sb.from("klant_vordering_betaalinfo").select("*").then(r => r.error ? [] : r.data || [])]).then(([vs, bi]) => vs.map(v => Object.assign({}, v, bi.find(x => x.id === v.id) || {}))), q("klant_vordering_regels"), q("klant_planning"), q("klant_uren"),
    q("klant_documenten"), q("klant_team"), q("klant_ik"), q("fasen"), sb.from("loten_v").select("*").then(r => r.error || !(r.data || []).length ? q("loten") : r.data),
    sb.from("instellingen").select("value").eq("key", "portaal").maybeSingle().then(r => r.data?.value || {}),
    sb.from("klant_goedkeuringen").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("klant_notities").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("klant_notitie_taken").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("klant_taken").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("klant_planning_taken").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("klant_werfverslagen").select("*").then(r => r.error ? [] : (r.data || [])),
    sb.from("instellingen").select("value").eq("key", "assistent").maybeSingle().then(r => r.data?.value || null),
    sb.from("klant_assistent_berichten").select("*").order("created_at").then(r => r.error ? [] : (r.data || [])),
    opt("klant_keuzes"), opt("klant_keuze_opties"), opt("klant_meerwerk_aanvragen"), opt("klant_vaststellingen"), opt("klant_werf_fotos"), opt("klant_werf_updates"), opt("klant_woningdossier"), opt("klant_tekenaars"), opt("klant_afspraken"), opt("klant_aannemer_facturen"), opt("klant_vergaderverslagen"), opt("klant_ontwerp_rondes"), opt("klant_ontwerp_documenten"), opt("klant_ontwerp_feedback"), opt("klant_taak_punten"), opt("klant_oplevering"), opt("klant_naservice_punten"), opt("klant_naservice_tijdlijn"), opt("klant_opleveringen"), opt("klant_oplevering_documenten"), opt("klant_opleverpunten"), opt("klant_vordering_betalingen"), opt("klant_mijn_tevredenheid"), opt("mijn_commissies"), opt("mijn_commissie_betalingen"),   // 1.87: tevredenheid (script 076) · 1.86: deelbetalingen (script 075) · 1.85: oplevering (script 074)
      // 1.77: naservice (script 069) · 1.63: ontwerptraject en to-do-checklists (script 059)   // 1.54: gecontroleerde vergaderverslagen die BROS expliciet deelde (script 051) · 1.49: facturen van aannemers die BROS voor de klant zichtbaar zette (script 047)
  ]);
  S.me = me; S.voorbeeldFout = false;
  if (VB.rol) { const vb = await VB.laad(sb); if (vb && me && me.role === "beheer") { S.me = { ...me, role: "klant", name: vb.naam }; VB.balk(); } else S.voorbeeldFout = true; }
  S.data = { commissies: commissies || [], cmBetalingen: cmBetalingen || [], tevr, vordBet, opl, oplDocs, oplPunten, nsOpl, nsPunten, nsTijdlijn, ontwerpRondes, ontwerpDocs, ontwerpFeedback, taakPunten, vergaderverslagen, aanFacturen, afspraken, tekenaars, keuzes, keuzeOpties, mwAanvragen, werfpunten, werfFotos, werfUpdates, woningdossier, assistent, chat, werfverslagen, planTaken, projecten: projecten.sort((a, b) => (b.nummer || "").localeCompare(a.nummer || "")), meetstaat, vorderingen, regels, planning, uren, documenten, team, ik, fasen: fasen.filter(f => f.actief !== false).sort((a, b) => a.nr - b.nr), loten: Object.fromEntries(loten.map(l => [l.nr, l])), inst, goedkeuringen: goedkeuringen.sort((a, b) => (b.voorgelegd_op || "").localeCompare(a.voorgelegd_op || "")), notities: notities.sort((a, b) => (b.datum || "").localeCompare(a.datum || "")), notitieTaken, mijnTaken: mijnTaken.sort((a, b) => (a.status === "done") - (b.status === "done") || (a.eind || "9").localeCompare(b.eind || "9")) };
  if (!S.project || !projecten.some(p => p.id === S.project)) S.project = projecten[0]?.id || null;
  if (VB.rol) { let t = null; try { t = sessionStorage.getItem("bros.vb.taal"); } catch (e) { } zetTaal(t || (ik[0] && ik[0].taal === "en" ? "en" : "nl"), false); }
  else if (!taalGekozen()) zetTaal(ik[0] && ik[0].taal === "en" ? "en" : "nl", false);   // eigen keuze op dit toestel › taal van het contact › Nederlands
  S.eersteBezoek = ik.length > 0 && ik.every(x => !x.portaal_login);
  if (!stil) sb.rpc("portaal_bezoek").then(() => { });
}
const D = () => S.data;
const P = () => D().projecten.find(p => p.id === S.project);
const voornaam = () => { const ik = D().ik[0]; const n = (ik?.naam || S.me?.name || "").trim(); return n.split(/\s+/)[0] || n; };
const lotNaam = (nr) => D().loten[nr] ? `${nr}. ${D().loten[nr].naam}` : String(nr);
const faseNaam = (nr) => D().fasen.find(f => f.nr === nr)?.naam || "";
const stapNr = (nr) => { const i = D().fasen.findIndex(f => f.nr === nr); return i >= 0 ? i + 1 : null; };   // 1.64: stap = plaats in de lijst (1, 2, 3 …), niet het interne fasenummer
const isMw = (r) => r.status === "meerwerk" || r.status === "minwerk";
const telt = (r) => r.status !== "vervallen";
/* minwerk is altijd een vermindering, ook als de hoeveelheid al negatief ingevuld is (zelfde regel als het Planbord) */
const signed = (r) => r.status === "minwerk" ? -Math.abs(Number(r.totaal) || 0) : Number(r.totaal) || 0;
const msRows = () => D().meetstaat.filter(r => r.project_id === S.project && telt(r)).sort((a, b) => a.lot - b.lot || (a.volgorde ?? 0) - (b.volgorde ?? 0) || (a.code || "").localeCompare(b.code || ""));

/* ---------- vorderingen: zelfde rekenregels als het Planbord (post-% overschrijft lot-%) ---------- */
function vordCalc(v) {
  const lot = {}, post = {}; D().regels.filter(r => r.vordering_id === v.id).forEach(r => { if (r.post_id) post[r.post_id] = Number(r.pct); else lot[r.lot] = Number(r.pct); });
  let excl = 0, btw = 0; const perLot = {};
  msRows().filter(r => isMw(r) === (v.soort === "meerwerk")).forEach(r => { const p = post[r.id] ?? lot[r.lot]; if (p == null) return; const a = p * signed(r); excl += a; btw += a * (Number(r.btw) || 0); perLot[r.lot] = (perLot[r.lot] || 0) + a; });
  const locked = v.status !== "opgemaakt"; const bedrag = locked && v.bedrag_excl != null ? Number(v.bedrag_excl) : excl;
  // verstuurde factuur: de bevroren btw (sinds script 033), anders de btw van de posten op het factuurbedrag
  const btw2 = locked && v.btw_bedrag != null ? Number(v.btw_bedrag) : Math.abs(excl) > 0.005 ? bedrag * (btw / excl) : btw;
  return { excl: bedrag, btw: btw2, incl: bedrag + btw2, perLot, loten: Object.keys(perLot).filter(l => Math.abs(perLot[l]) > 0.005).map(Number) };
}

/* 1.66: per verstuurde factuur het aandeel per post (post-% overschrijft lot-%). Is een factuur bevroren op een ander bedrag dan de
   berekening (meetstaat later gewijzigd), dan schalen de percentages evenredig, zodat alles exact op het factuurbedrag uitkomt.
   Eén bron voor de vorderingsstaat, de kolom "Gefactureerd" in de meetstaat, het bankdossier en de Excel. */
const verstuurd = (p) => D().vorderingen.filter(v => v.project_id === p.id && v.status !== "opgemaakt").sort((a, b) => a.nr - b.nr || (a.datum || "").localeCompare(b.datum || ""));
const factLabel = (v) => v.nr === 0 ? "Voorschot" : "#" + v.nr;
const factNaam = (v) => v.factuurnummer ? "factuur " + v.factuurnummer : (v.nr === 0 ? "voorschotfactuur" : "factuur #" + v.nr);
function vordKaart(vs, rows) {
  const rg = {};
  vs.forEach(v => { const lot = {}, post = {}; D().regels.filter(r => r.vordering_id === v.id).forEach(r => { if (r.post_id) post[r.post_id] = Number(r.pct); else lot[r.lot] = Number(r.pct); });
    const berekend = rows.filter(r => (v.soort === "meerwerk") === isMw(r)).reduce((s, r) => { const x = post[r.id] ?? lot[r.lot]; return s + (x == null ? 0 : x * signed(r)); }, 0);
    const vast = v.status !== "opgemaakt" && v.bedrag_excl != null; const f = vast && Math.abs(berekend) > 0.005 ? Number(v.bedrag_excl) / berekend : 1;
    rg[v.id] = { lot, post, f, perPost: Object.keys(post).length > 0 }; });
  const pctVan = (v, r) => { if ((v.soort === "meerwerk") !== isMw(r)) return null; const x = rg[v.id].post[r.id] ?? rg[v.id].lot[r.lot]; return x == null ? null : x * rg[v.id].f; };
  const bedrag = (v, r) => { const x = pctVan(v, r); return x == null ? 0 : x * signed(r); };
  // in centen, zo verdeeld (grootste rest) dat de posten van een factuur exact optellen tot het factuurbedrag — wat niet aan een post
  // toe te wijzen is (bv. een factuur zonder percentages), komt in 'rest'
  const cMemo = {};
  const centen = (v) => { if (cMemo[v.id]) return cMemo[v.id];
    const exact = rows.filter(r => (v.soort === "meerwerk") === isMw(r)).map(r => ({ id: r.id, x: bedrag(v, r) * 100 }));
    const doel = Math.round(vordCalc(v).excl * 100); const som = exact.reduce((t, e) => t + e.x, 0); const per = {}; let rest = 0;
    if (Math.abs(som) < 0.5) rest = doel;
    else { const f = doel / som; const fl = exact.map(e => { const y = e.x * f; const b = Math.floor(y + 1e-9); return { id: e.id, b, frac: y - b }; });
      let over = doel - fl.reduce((t, e) => t + e.b, 0); fl.forEach(e => { per[e.id] = e.b; });
      fl.slice().sort((a, b) => b.frac - a.frac).forEach(e => { if (over > 0) { per[e.id]++; over--; } }); rest = over; }
    return cMemo[v.id] = { per, rest };
  };
  const bedragC = (v, r) => (centen(v).per[r.id] || 0) / 100;
  const restC = (v) => centen(v).rest / 100;
  const cumul = (r, totEnMet) => vs.filter(v => !totEnMet || vs.indexOf(v) <= vs.indexOf(totEnMet)).reduce((t, v) => t + bedragC(v, r), 0);
  return { pctVan, bedrag, bedragC, restC, cumul, rg };
}
const pct2 = (x) => nl(Math.round(x * 10000) / 100, 2) + " %";   // 2 decimalen, zodat % × bedrag klopt met het getoonde bedrag

/* ---------- 1.91 (script 079): de commissie van een aanbrenger ---------- */
function renderCommissie() {
  $("#app").innerHTML = `<header class="top"><div class="top-in"><div class="brand"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div>
      <div class="who"><span>${esc(S.me?.name || "")}</span>${D().projecten.length ? `<button class="btn sm" data-act="commissie">‹ Mijn project</button>` : ""}<button class="btn ghost sm" data-act="logout">Uitloggen</button></div></div></header>
    <main>${CMP.html(D().commissies, D().cmBetalingen)}</main>`;
}
/* ---------- weergave ---------- */
function render(houdScroll) { renderNl(houdScroll); if (TAAL === "en") { vertaal(document.body); if (typeof taalObs !== "undefined") taalObs.takeRecords(); } document.documentElement.lang = TAAL; }   // takeRecords: niet nog eens vertalen wat render al deed
function renderNl(houdScroll) {
  if (!S.session) return renderLogin();
  if (S.setPassword) return renderSetPassword();
  if (!S.ready) { $("#app").innerHTML = S.loadError ? `<div class="login"><div class="card"><h1>Even geen verbinding</h1><p>${esc(S.loadError)}</p><button class="btn primary" onclick="location.reload()">Opnieuw proberen</button></div></div>` : `<div class="loading">Je portaal wordt geladen…</div>`; return; }
  if (S.voorbeeldFout) { $("#app").innerHTML = VB.foutHtml("Klantenportaal"); return; }
  if (S.me && S.me.role !== "klant") { $("#app").innerHTML = `<div class="login"><div class="card"><div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div><h1>Dit is het klantenportaal</h1><p>Je bent ingelogd als ${S.me.role === "aannemer" ? "aannemer" : "teamlid"} (${esc(S.me.email || "")}).</p><p><a class="btn primary" href="${S.me.role === "aannemer" ? "../aannemer/" : "../"}">${S.me.role === "aannemer" ? "Naar het aannemersportaal" : "Naar het Planbord"}</a> <button class="btn ghost" data-act="logout">Uitloggen</button></p></div></div>`; return; }
  if (typeof CMP === "object" && (D().commissies || []).length && (S.cmPagina || !D().projecten.length)) return renderCommissie();   // 1.91: aanbrenger
  if (!D().projecten.length) { $("#app").innerHTML = `<div class="login"><div class="card"><div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div><h1>Nog geen project gekoppeld</h1><p>Je login werkt, maar er is nog geen project aan je gekoppeld. Laat het ons even weten via ${esc(D().inst.contact_email || "info@bros.be")}.</p><p><button class="btn ghost" data-act="logout">Uitloggen</button></p></div></div>`; return; }
  const p = P();
  const openGk = D().goedkeuringen.filter(g => g.project_id === p.id && gkOpenVoorMij(g)).length;
  const kzOpen = kzVanProject(p).filter(k => k.status === "open").length;
  const tabs = [["welkom", "Welkom"]].concat(typeof oplKlantTab === "function" ? oplKlantTab(p) : []).concat(typeof nsKlantTab === "function" ? nsKlantTab(p) : []).concat([["akkoord", "Akkoord" + (openGk ? ` <span class="badge">${openGk}</span>` : "")]].concat(typeof koRondes === "function" && koRondes(p).length ? [["ontwerp", "Ontwerp" + (koWacht(p) ? ` <span class="badge">${koWacht(p)}</span>` : "")]] : []).concat(typeof koKompas === "function" && koKompas(p) ? [["budget", "Budget"]] : []).concat(kzVanProject(p).length ? [["keuzes", "Keuzes" + (kzOpen ? ` <span class="badge">${kzOpen}</span>` : "")]] : []).concat([["meetstaat", "Meetstaat"], ["facturatie", "Facturatie"], ["planning", "Planning"], ...(werfTab(p) ? [["werf", "Werf" + (wpVanProject(p).filter(v => v.door_klant && v.status === "open").length ? ` <span class="badge" style="background:var(--muted)">${wpVanProject(p).filter(v => v.door_klant && v.status === "open").length}</span>` : "")]] : []), ["verslagen", "Verslagen" + (D().mijnTaken.filter(t => t.project_id === p.id && t.status !== "done").length ? ` <span class="badge">${D().mijnTaken.filter(t => t.project_id === p.id && t.status !== "done").length}</span>` : "")], ["documenten", "Documenten"], ...(wdVanProject(p).length && p.dossier_klant ? [["woning", "Woningdossier"]] : []), ["team", "Wie is wie"]]).concat(assistentAan(p) ? [["vragen", "Vragen"]] : []));
  $("#app").innerHTML = `<header class="top"><div class="top-in"><div class="brand"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div>
      <div class="who">${D().projecten.length > 1 ? `<select id="projSel" class="btn sm">${D().projecten.map(x => `<option value="${x.id}" ${x.id === p.id ? "selected" : ""}>${esc(x.nummer ? x.nummer + " · " : "")}${esc(x.naam || x.klant)}</option>`).join("")}</select>` : ""}<span>${esc(S.me?.name || "")}</span>${typeof CMP === "object" ? CMP.knop(D().commissies, false) : ""}<button class="btn ghost sm" data-act="taal" title="${TAAL === "en" ? "Nederlands" : "English"}" lang="${TAAL === "en" ? "nl" : "en"}">${TAAL === "en" ? "NL" : "EN"}</button><button class="btn ghost sm" data-act="logout">Uitloggen</button></div></div>
    <nav class="tabs">${tabs.map(([k, l]) => `<button class="${S.tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("")}</nav></header>
    <main>${(({ welkom: vWelkom, akkoord: vAkkoord, meetstaat: vMeetstaat, facturatie: vFacturatie, planning: vPlanning, keuzes: vKeuzes, werf: vWerf, woning: vWoning, verslagen: vVerslagen, documenten: vDocumenten, team: vTeam, vragen: vVragen, ontwerp: typeof vOntwerp === "function" ? vOntwerp : vWelkom, budget: typeof vBudget === "function" ? vBudget : vWelkom, naservice: typeof vNaserviceKlant === "function" ? vNaserviceKlant : vWelkom, oplevering: typeof vOpleveringKlant === "function" ? vOpleveringKlant : vWelkom })[S.tab] || vWelkom)(p)}</main>`;
  if (!houdScroll) window.scrollTo({ top: 0 });
  if (S.betaal) tekenQr(S.betaal);
  if (!VB.rol) liveStart();   // testmodus: geen live bijwerken (dat zou op elk project reageren)
}

/* afspraken (script 041): titel en omschrijving in de agenda in de taal van het portaal */
const afsOpties = (a) => TAAL === "en" ? { titel: "BROS: " + (a.onderwerp || "appointment"), omschrijving: `Appointment with ${a.met || "BROS"}${a.met ? " (BROS)" : ""}\nQuestions? info@bros.be` } : undefined;
function vWelkom(p) {
  const inst = D().inst; const fasen = D().fasen; const nu = p.fase_nr;
  const plan = Object.fromEntries(D().planning.filter(x => x.project_id === p.id).map(x => [x.fase_nr, x]));
  const lead = D().team.find(t => t.id === p.lead);
  const status = p.status === "afgerond" ? "Je project is opgeleverd." : p.status === "voorlopig" && !(nu && stapNr(nu)) ? "Je project is voorlopig opgeleverd." : nu && stapNr(nu) ? `Je project zit in stap ${stapNr(nu)}: <b>${esc(faseNaam(nu))}</b>.` : `Status: ${PROJ_STATUS[p.status] || p.status}.`;
  const open = D().goedkeuringen.filter(g => g.project_id === p.id && gkOpenVoorMij(g));
  return `<div class="hero"><div class="eyebrow">${esc(p.nummer || "")} · ${nt(p.naam || "")}</div><h1>Welkom, ${esc(voornaam())}</h1>
      <p class="lead">${nt((TAAL === "en" && inst.welkom_en) || inst.welkom || "")}</p></div>
    ${typeof oplWelkom === "function" ? oplWelkom(p) : ""}${typeof nsWelkom === "function" ? nsWelkom(p) : ""}${tvWelkom(p)}
    ${typeof koWacht === "function" && koWacht(p) ? `<div class="notice" style="border-color:var(--blue);background:var(--blue-soft)"><div><b>${koWacht(p) === 1 ? "Er wacht een ontwerp op je feedback" : `Er wachten ${koWacht(p)} ontwerpen op je feedback`}</b><div class="muted" style="font-size:13px">Bekijk het verslag en de presentatie en zet je opmerkingen rechtstreeks op het ontwerp.</div></div><button class="btn primary" data-tab="ontwerp">Bekijken →</button></div>` : ""}
    ${(() => { const mt = D().mijnTaken.filter(t => t.project_id === p.id && t.status !== "done"); return mt.length ? `<div class="notice" style="border-color:var(--blue);background:var(--blue-soft)"><div><b>${mt.length === 1 ? "Er staat een actiepunt voor jou open" : `Er staan ${mt.length} actiepunten voor jou open`}</b><div class="muted" style="font-size:13px">${mt.slice(0, 3).map(t => nt(t.titel) + (t.eind ? " · vóór " + fmt(t.eind) : "")).join(" · ")}${mt.length > 3 ? " · …" : ""}</div></div><button class="btn primary" data-tab="verslagen">Bekijken →</button></div>` : ""; })()}
    ${(() => { const tb = teBetalen(p).filter(v => vordOpen(v) > 0.005); if (!tb.length) return ""; const vv = tb.filter(vervallen); const tot = tb.reduce((s, v) => s + vordOpen(v), 0);
      return `<div class="notice" style="${vv.length ? "border-color:var(--crit);background:var(--crit-soft)" : "border-color:var(--line-2);background:var(--surface)"}"><div><b>${tb.length === 1 ? "Er staat een factuur open" : `Er staan ${tb.length} facturen open`} · ${eur(tot)}</b><div class="muted" style="font-size:13px">${tb.map(v => esc(v.factuurnummer ? "factuur " + v.factuurnummer : VORD_SOORT[v.soort]) + (v.vervaldag ? (vervallen(v) ? " · vervallen sinds " : " · vóór ") + fmt(v.vervaldag) : "")).join(" · ")}</div></div><button class="btn primary" data-act="betaal" data-id="${tb[0].id}" data-ga="facturatie">Betalen</button></div>`; })()}
    ${(() => { const kz = kzVanProject(p).filter(k => k.status === "open"); if (!kz.length) return ""; const eerst = kz.filter(k => k.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
      return `<div class="notice" style="border-color:var(--blue);background:var(--blue-soft)"><div><b>${kz.length === 1 ? "Er wacht een keuze op jou" : `Er wachten ${kz.length} keuzes op jou`}</b><div class="muted" style="font-size:13px">${kz.slice(0, 4).map(k => nt(k.onderwerp)).join(" · ")}${eerst ? ` · eerste deadline ${fmt(eerst.deadline)}` : ""}</div></div><button class="btn primary" data-tab="keuzes">Kiezen</button></div>`; })()}
    ${open.length ? `<div class="notice"><div><b>${open.length === 1 ? "Er wacht een voorstel op je akkoord" : `Er wachten ${open.length} voorstellen op je akkoord`}</b><div class="muted" style="font-size:13px">${open.map(g => nt(g.titel) + (g.soort === "overeenkomst" || g.soort === "productie" ? "" : " · " + eur(g.totaal_incl, 0) + " incl. btw") + (g.geldig_tot ? " · vóór " + fmt(g.geldig_tot) : "")).join(" · ")}</div></div><button class="btn primary" data-tab="akkoord">Bekijken en goedkeuren →</button></div>` : ""}
    ${window.BROS_AGENDA ? BROS_AGENDA.paneel(D().afspraken || [], { esc, datum: fmtLang, opties: afsOpties, project: (a) => D().projecten.length > 1 ? (D().projecten.find(x => x.id === a.project_id) || {}).naam || "" : "" }) : ""}
    <div class="two"><div class="stack">
      <div class="panel"><div class="panel-head"><h2>Waar staat je project?</h2><span class="pill grijs">${PROJ_STATUS[p.status] || esc(p.status)}</span></div><div class="panel-body">
        <p>${status}</p>
        <p class="muted" style="font-size:13px">${esc([p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", "))}${p.start ? ` · gestart ${fmtLang(p.start)}` : ""}${p.eind ? ` · verwachte oplevering ${fmtLang(p.eind)}` : ""}</p></div></div>
      <div class="panel"><div class="panel-head"><h2>Zo werkt het bij BROS</h2></div><div class="panel-body">
        <p class="muted" style="font-size:14px">${nt((TAAL === "en" && inst.werkwijze_en) || inst.werkwijze || "")}</p>
        <ol class="steps">${fasen.map((f, i) => { const st = p.status === "afgerond" || (nu != null && f.nr < nu) ? "done" : f.nr === nu ? "now" : "todo"; const pl = plan[f.nr];
          return `<li class="${st}"><span class="n">${st === "done" ? "✓" : i + 1}</span><span class="nm">${esc(f.naam)}</span><span class="when">${st === "now" ? "nu bezig" : pl && pl.start && st !== "done" ? "vanaf " + fmt(pl.start) : pl && pl.eind && st === "done" ? "klaar" : ""}</span></li>`; }).join("")}</ol></div></div>
    </div><div class="stack">
      ${lead ? `<div class="panel"><div class="panel-head"><h2>Je aanspreekpunt</h2></div><div class="panel-body"><div class="person">${avatar(lead, 56)}<div><b>${esc(lead.name)}</b><div class="muted" style="font-size:13px">${nt(lead.functie || "BROS")}</div>${lead.bio ? `<p style="font-size:13px;color:var(--ink-2);margin-top:6px;white-space:pre-line">${nt(lead.bio.slice(0, 220))}${lead.bio.length > 220 ? "…" : ""}</p>` : ""}</div></div></div></div>` : ""}
      <div class="panel"><div class="panel-head"><h2>Vragen?</h2></div><div class="panel-body"><p style="white-space:pre-line">${nt((TAAL === "en" && inst.contact_en) || inst.contact || "")}</p></div></div>
      <div class="panel"><div class="panel-head"><h2>Snel naar</h2></div><div class="panel-body" style="display:flex;flex-wrap:wrap;gap:8px">${[["meetstaat", "Meetstaat"], ["facturatie", "Facturatie"], ["planning", "Planning"], ["documenten", "Documenten"]].map(([k, l]) => `<button class="btn" data-tab="${k}">${l} →</button>`).join("")}</div></div>
      ${D().ik.length && D().ik.some(x => x.weekmail !== undefined) ? `<div class="panel"><div class="panel-head"><h2>Op de hoogte blijven</h2></div><div class="panel-body"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="weekmail" ${D().ik.some(x => x.weekmail !== false) ? "checked" : ""} style="margin-top:3px"><span>Elke maandag een korte samenvatting per mail<div class="muted" style="font-size:13px">Nieuwe verslagen, documenten en facturen, en wat op je wacht. Enkel als er iets nieuws is.</div></span></label><p class="muted" style="font-size:12px;margin:10px 0 0">Tip: zet dit portaal op het beginscherm van je gsm (deelknop › "Zet op beginscherm") — dan open je het als een app.</p></div></div>` : ""}
    </div></div>`;
}
const GK_STATUS = { open: "Wacht op je akkoord", akkoord: "Goedgekeurd", geweigerd: "Niet akkoord", ingetrokken: "Ingetrokken door BROS", geannuleerd: "Geannuleerd door BROS" };
function gkTabel(g) {
  const ps = g.posten || []; let lot = null;
  return `<div class="tw"><table class="t"><thead><tr><th style="width:60px">Nr</th><th>Omschrijving</th><th class="r">Hoev.</th><th class="r">Prijs</th><th class="r">Totaal</th></tr></thead><tbody>
    ${ps.map(x => { let h = ""; if (x.lot !== lot) { lot = x.lot; h = `<tr class="groep"><td colspan="5">${nt(lotNaam(x.lot))}</td></tr>`; }
      return h + `<tr><td class="num muted" style="font-size:12px">${esc(x.code)}</td><td>${nt(x.omschrijving).replace(/\n/g, "<br>")}${x.locatie ? `<div class="muted" style="font-size:12px">${nt(x.locatie)}</div>` : ""}${x.status === "minwerk" ? ` <span class="pill minwerk">Minwerk</span>` : ""}</td><td class="r num">${nl(x.hoeveelheid, 2)} ${esc(x.eenheid)}</td><td class="r num">${eur(x.prijs)}</td><td class="r num">${eur(x.totaal)}</td></tr>`; }).join("")}
    <tr class="tot"><td colspan="4">Totaal excl. btw</td><td class="r num">${eur(g.totaal_excl)}</td></tr><tr><td colspan="4">Btw</td><td class="r num">${eur(g.btw)}</td></tr><tr class="tot"><td colspan="4">Totaal incl. btw</td><td class="r num">${eur(g.totaal_incl)}</td></tr></tbody></table></div>`;
}
function vAkkoord(p) { return vOvereenkomsten(p) + vProductieKlant(p) + vAkkoordBasis(p) + vMeerwerk(p); }
/* ---------- 1.84 (script 073): productietekeningen — per tekening "Akkoord voor productie" (naam + vinkje na het openen van de pdf) ---------- */
function vProductieKlant(p) {
  const ts = D().goedkeuringen.filter(g => g.project_id === p.id && g.soort === "productie" && g.status === "open" && !gkVerlopen(g)); if (!ts.length) return "";
  const naam = (D().ik[0]?.naam || S.me?.name || "");
  return `<h1 style="margin-bottom:6px">Productietekeningen</h1><p class="muted" style="margin-bottom:16px">De schrijnwerker maakt je kasten exact volgens deze tekeningen. Open elke tekening en kijk de maten, de indeling en de materialen goed na. Klopt alles, geef dan je akkoord voor productie. Je akkoord wordt vastgelegd met je naam, het tijdstip en een vingerafdruk van precies deze versie. Heb je een vraag of wil je iets aanpassen? Neem dan contact op met BROS.</p>
    ${ts.map(g => { const st = (S.ov && S.ov[g.id]) || {};
      return `<div class="panel approve" style="margin-bottom:16px"><div class="panel-head"><div><h2>${nt(g.titel)}</h2><div class="muted" style="font-size:13px">Productietekening · voorgelegd op ${fmtLang(g.voorgelegd_op)}${g.voorgelegd_door_naam ? " door " + esc(g.voorgelegd_door_naam) : ""}${g.geldig_tot ? " · graag vóór " + fmtLang(g.geldig_tot) : ""}</div></div><span class="pill verzonden">${GK_STATUS.open}</span></div>
        ${g.toelichting ? `<div class="panel-body" style="border-bottom:1px solid var(--line);white-space:pre-line">${nt(g.toelichting)}</div>` : ""}
        <div class="panel-body"><button class="btn" data-act="ov-pdf" data-id="${g.id}">📄 Tekening openen: ${nt(g.bestand_naam || "pdf")}</button></div>
        <div class="panel-body" style="border-top:1px solid var(--line)"><form class="pt-form" data-ov="${g.id}">
          <div class="field"><label for="pt_naam_${g.id}">Je naam</label><input id="pt_naam_${g.id}" name="naam" required value="${esc(st.naam != null ? st.naam : naam)}" style="max-width:360px"></div>
          <label class="check"><input type="checkbox" name="ok" ${st.gelezen ? "" : "disabled"} ${st.ok ? "checked" : ""}> <span>Ik heb deze tekening nagekeken en geef akkoord om ze zo te laten produceren.${st.gelezen ? "" : ` <span class="muted">(open eerst de tekening)</span>`}</span></label>
          <div class="gk-actions"><button class="btn primary" type="submit">Akkoord voor productie</button></div>
          <div class="msg" id="pt_msg_${g.id}"></div></form></div></div>`; }).join("")}`;
}
async function ptBeslis(id, form) {
  const m = form.querySelector(".msg"); const naam = form.querySelector('[name="naam"]').value.trim();
  if (naam.length < 2) { m.className = "msg err"; m.textContent = "Vul je naam in."; return; }
  if (!form.querySelector('[name="ok"]').checked) { m.className = "msg err"; m.textContent = (S.ov && S.ov[id] && S.ov[id].gelezen) ? "Vink aan dat je de tekening nagekeken hebt en akkoord gaat." : "Open eerst de tekening."; return; }
  m.className = "msg"; m.textContent = "Even geduld…"; form.querySelectorAll("button").forEach(b => b.disabled = true); S.gkBezig = true;
  try {
    const { error } = await sb.rpc("goedkeuring_beslis", { p_id: id, p_akkoord: true, p_naam: naam, p_opmerking: "" });
    if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; form.querySelectorAll("button").forEach(b => b.disabled = false); return; }
    if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "productiemail", ids: [id], soort: "beslist", token: S.session?.access_token || "" }), redirect: "follow" }); await r.json(); } catch (e) { } }
    if (S.ov) delete S.ov[id];
    try { await loadAll(true); } catch (e) { console.warn(e); }
    render();
    toast("Bedankt — je akkoord voor productie is vastgelegd. Je krijgt een bevestiging per mail.", 7000);
    vuurwerk(null, "Bedankt!");
  } finally { S.gkBezig = false; }
}
/* ---------- overeenkomsten (script 039): pdf lezen, akkoord met naam + code per mail; iedere bouwheer keurt zelf goed ---------- */
const ovTekenaars = (gid) => (D().tekenaars || []).filter(t => t.goedkeuring_id === gid);
const ovIk = (g) => ovTekenaars(g.id).find(t => t.ik);
const gkVerlopen = (g) => g.status === "open" && g.geldig_tot && g.geldig_tot < todayLocal();
const gkOpenVoorMij = (g) => g.status === "open" && !gkVerlopen(g) && (g.soort !== "overeenkomst" || (ovIk(g) && ovIk(g).status === "open"));
function vOvereenkomsten(p) {
  const os = D().goedkeuringen.filter(g => g.project_id === p.id && g.soort === "overeenkomst" && g.status === "open" && !gkVerlopen(g)); if (!os.length) return "";
  const naam = (D().ik[0]?.naam || S.me?.name || "");
  return `<h1 style="margin-bottom:6px">Overeenkomsten</h1><p class="muted" style="margin-bottom:16px">Lees de overeenkomst (pdf). Ga je akkoord, dan bevestig je met je naam en een code die je per mail krijgt. Iedere bouwheer keurt zelf goed.</p>
    ${os.map(g => { const ik = ovIk(g); const ts = ovTekenaars(g.id); const st = S.ov && S.ov[g.id] || {};
      const stand = ts.map(t => `<li>${nt(t.naam)}: ${t.status === "akkoord" ? `<b style="color:var(--ok)">akkoord</b> <span class="muted">(${fmt(t.beslist_op)})</span>` : t.status === "geweigerd" ? "niet akkoord" : `<span class="muted">nog niet</span>`}${t.ik ? " <span class=\"muted\">(jij)</span>" : ""}</li>`).join("");
      return `<div class="panel approve" style="margin-bottom:16px"><div class="panel-head"><div><h2>${nt(g.titel)}</h2><div class="muted" style="font-size:13px">Overeenkomst · voorgelegd op ${fmtLang(g.voorgelegd_op)}${g.voorgelegd_door_naam ? " door " + esc(g.voorgelegd_door_naam) : ""}${g.geldig_tot ? " · graag vóór " + fmtLang(g.geldig_tot) : ""}</div></div></div>
        ${g.toelichting ? `<div class="panel-body" style="border-bottom:1px solid var(--line);white-space:pre-line">${nt(g.toelichting)}</div>` : ""}
        <div class="panel-body" style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;justify-content:space-between"><button class="btn" data-act="ov-pdf" data-id="${g.id}">📄 Pdf openen: ${nt(g.bestand_naam || "Overeenkomst")}</button>${ts.length > 1 ? `<ul style="margin:0;padding-left:18px;font-size:14px">${stand}</ul>` : ""}</div>
        ${ik && ik.status === "open" ? `<div class="panel-body" style="border-top:1px solid var(--line)"><form class="ov-form" data-ov="${g.id}">
          <div class="field"><label for="ov_naam_${g.id}">Je volledige naam</label><input id="ov_naam_${g.id}" name="naam" required value="${esc(st.naam != null ? st.naam : naam)}" style="max-width:360px"></div>
          <label class="check"><input type="checkbox" name="ok" ${st.gelezen ? "" : "disabled"} ${st.ok ? "checked" : ""}> <span>Ik heb de overeenkomst gelezen en ga ermee akkoord.${st.gelezen ? "" : ` <span class="muted">(open eerst de pdf)</span>`}</span></label>
          ${st.code ? `<div class="field"><label for="ov_code_${g.id}">Code uit de mail${st.naar ? ` (naar ${esc(st.naar)})` : ""}</label><input id="ov_code_${g.id}" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456" style="max-width:160px;letter-spacing:3px"></div>` : ""}
          <div class="gk-actions">${st.code ? `<button class="btn primary" type="submit" data-beslissing="akkoord">Akkoord geven</button><button class="btn ghost" type="button" data-act="ov-code" data-id="${g.id}">Nieuwe code</button>` : `<button class="btn primary" type="button" data-act="ov-code" data-id="${g.id}">Code per mail ontvangen</button>`}<button class="btn" type="button" data-act="ov-nee" data-id="${g.id}">Ik heb een vraag / niet akkoord</button></div>
          <div class="gk-nee" id="ov_nee_${g.id}" ${st.nee ? "" : "hidden"}><div class="field"><label for="ov_opm_${g.id}">Wat wil je aanpassen of vragen?</label><textarea id="ov_opm_${g.id}" name="opmerking" rows="3"></textarea></div><button class="btn" type="submit" data-beslissing="nee">Versturen</button></div>
          <div class="msg" id="ov_msg_${g.id}">${st.msg ? esc(st.msg) : ""}</div></form></div>`
        : ik && ik.status === "akkoord" ? `<div class="panel-body" style="border-top:1px solid var(--line)"><b style="color:var(--ok)">Je gaf je akkoord op ${fmtLang(ik.beslist_op)}.</b> De overeenkomst is goedgekeurd zodra ook ${ts.filter(t => t.status === "open").map(t => nt(t.naam)).join(" en ")} akkoord ga${ts.filter(t => t.status === "open").length === 1 ? "at" : "an"}.</div>`
        : `<div class="panel-body muted" style="border-top:1px solid var(--line)">Deze overeenkomst wordt goedgekeurd door ${ts.map(t => nt(t.naam)).join(", ")}.</div>`}</div>`; }).join("")}`;
}
async function ovPdf(id) {
  const g = D().goedkeuringen.find(x => x.id === id); if (!g || !g.bestand_path) return;
  const w = window.open("", "_blank");
  const { data, error } = await sb.storage.from("overeenkomsten").createSignedUrl(g.bestand_path, 900);
  if (error || !data) { if (w) w.close(); toast("De pdf kon niet geopend worden: " + (error?.message || "onbekend"), 6000); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  S.ov = S.ov || {}; S.ov[id] = { ...(S.ov[id] || {}), gelezen: true }; ovBewaarInvoer(id); render(true);
}
function ovBewaarInvoer(id) { const f = document.querySelector(`form.ov-form[data-ov="${id}"],form.pt-form[data-ov="${id}"]`); if (!f) return; const st = S.ov[id] = S.ov[id] || {}; st.naam = f.querySelector('[name="naam"]').value; st.ok = !!f.querySelector('[name="ok"]')?.checked; }
async function ovCode(id) {
  S.ov = S.ov || {}; ovBewaarInvoer(id); const st = S.ov[id] = S.ov[id] || {};
  if (!st.gelezen) { st.msg = "Open eerst de pdf."; render(true); return; }
  if (!cfg.driveScriptUrl) { st.msg = "De code kan niet verstuurd worden (mailfunctie niet ingesteld). Neem contact op met BROS."; render(true); return; }
  st.msg = "Code wordt verstuurd…"; render(true);
  try {
    const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "ovmail", id, soort: "code", token: S.session?.access_token || "" }), redirect: "follow" }); const j = await r.json();
    if (!j.ok) throw new Error(j.error || "onbekend");
    st.code = true; st.naar = j.naar || ""; st.msg = "We stuurden je een code per mail. Ze is 15 minuten geldig.";
  } catch (e) { st.msg = "Dat lukte niet: " + (e.message || e); }
  render(true);
}
async function ovBeslis(id, akkoord, form) {
  const m = form.querySelector(".msg"); const naam = form.querySelector('[name="naam"]').value.trim();
  const code = (form.querySelector('[name="code"]')?.value || "").trim(); const opm = (form.querySelector('[name="opmerking"]')?.value || "").trim();
  if (akkoord) {
    if (naam.length < 3) { m.className = "msg err"; m.textContent = "Vul je volledige naam in."; return; }
    if (!form.querySelector('[name="ok"]').checked) { m.className = "msg err"; m.textContent = "Vink aan dat je de overeenkomst gelezen hebt en akkoord gaat."; return; }
    if (code.replace(/\D/g, "").length !== 6) { m.className = "msg err"; m.textContent = "Vul de code van 6 cijfers uit de mail in."; return; }
  } else if (opm.length < 3) { m.className = "msg err"; m.textContent = "Schrijf kort wat je wil aanpassen of vragen."; return; }
  m.className = "msg"; m.textContent = "Even geduld…"; form.querySelectorAll("button").forEach(b => b.disabled = true); S.gkBezig = true;
  try {
    const { data, error } = await sb.rpc("overeenkomst_beslis", { p_id: id, p_akkoord: akkoord, p_naam: naam, p_code: code, p_opmerking: opm });
    if (error || !data || data.ok === false) { m.className = "msg err"; m.textContent = (error ? "Dat lukte niet: " + error.message : data && data.fout) || "Dat lukte niet."; form.querySelectorAll("button").forEach(b => b.disabled = false); return; }
    if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "ovmail", id, soort: "beslist", token: S.session?.access_token || "" }), redirect: "follow" }); await r.json(); } catch (e) { } }
    if (S.ov) delete S.ov[id];
    try { await loadAll(true); } catch (e) { console.warn(e); }
    render();
    toast(akkoord ? (data.status === "akkoord" ? "Bedankt — de overeenkomst is goedgekeurd. De getekende versie komt bij Documenten." : "Bedankt — je akkoord is vastgelegd. We wachten nog op de andere bouwheer.") : "Verstuurd — BROS neemt contact met je op.", 7000);
    if (akkoord) vuurwerk(null, "Bedankt!");
  } finally { S.gkBezig = false; }
}
function vAkkoordBasis(p) {
  const today = todayLocal();
  const alle = D().goedkeuringen.filter(g => g.project_id === p.id); const verlopen = (g) => g.status === "open" && g.geldig_tot && g.geldig_tot < today;
  const gs = alle.filter(g => g.soort !== "overeenkomst" && g.soort !== "productie");   // 1.84: productietekeningen hebben hun eigen blok
  const open = gs.filter(g => g.status === "open" && !verlopen(g)), rest = alle.filter(g => g.status !== "open" || verlopen(g));
  const naam = (D().ik[0]?.naam || S.me?.name || "");
  return `<h1 style="margin-bottom:6px">Akkoord</h1><p class="muted" style="margin-bottom:16px">Voorstellen die BROS je voorlegt: de offerte en eventuele meerwerken. Je akkoord wordt vastgelegd met je naam en het tijdstip.</p>
    ${open.length ? open.map(g => `<div class="panel approve" style="margin-bottom:16px"><div class="panel-head"><div><h2>${nt(g.titel)}</h2><div class="muted" style="font-size:13px">${g.soort === "meerwerk" ? "Meerwerkvoorstel" : "Offerte"} · voorgelegd op ${fmtLang(g.voorgelegd_op)}${g.voorgelegd_door_naam ? " door " + esc(g.voorgelegd_door_naam) : ""}</div></div><div style="text-align:right"><span class="pill verzonden">${GK_STATUS.open}</span>${g.geldig_tot ? `<div class="deadline ${g.geldig_tot <= new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) ? "soon" : ""}">Reageren vóór ${fmtLang(g.geldig_tot)}</div>` : ""}</div></div>
      ${g.toelichting ? `<div class="panel-body" style="border-bottom:1px solid var(--line);white-space:pre-line">${nt(g.toelichting)}</div>` : ""}
      ${gkTabel(g)}${resImpactHtml(p, g)}
      <div class="panel-body" style="border-top:1px solid var(--line)"><form class="gk-form" data-gk="${g.id}">
        <div class="field"><label for="gk_naam_${g.id}">Je naam</label><input id="gk_naam_${g.id}" name="naam" required value="${esc(naam)}" style="max-width:360px"></div>
        <label class="check"><input type="checkbox" name="ok" required> <span>Ik heb dit voorstel nagekeken en ga akkoord met de vermelde posten, hoeveelheden en prijzen (${eur(g.totaal_incl)} incl. btw).</span></label>
        <div class="gk-actions"><button class="btn primary" type="submit" data-beslissing="akkoord">Akkoord geven</button><button class="btn" type="button" data-act="gk-nee" data-id="${g.id}">Ik heb een vraag / niet akkoord</button></div>
        <div class="gk-nee" id="gk_nee_${g.id}" hidden><div class="field"><label for="gk_opm_${g.id}">Wat wil je aanpassen of vragen?</label><textarea id="gk_opm_${g.id}" name="opmerking" rows="3" placeholder="bv. Kunnen we de plinten in eik doen in plaats van MDF?"></textarea></div><button class="btn" type="submit" data-beslissing="geweigerd">Verstuur naar BROS</button></div>
        <div class="msg" id="gk_msg_${g.id}"></div></form></div></div>`).join("") : `<div class="panel" style="margin-bottom:16px"><div class="empty"><b>Niets dat op je akkoord wacht</b>Zodra BROS je een offerte of meerwerk voorlegt, verschijnt het hier en krijg je een mail.</div></div>`}
    ${rest.length ? `<div class="panel"><div class="panel-head"><h2>Eerdere beslissingen</h2></div><div class="tw"><table class="t"><thead><tr><th>Voorstel</th><th>Voorgelegd</th><th class="r">Incl. btw</th><th>Status</th><th>Beslist</th><th></th></tr></thead><tbody>
      ${rest.map(g => `<tr><td><b>${nt(g.titel)}</b><div class="muted" style="font-size:12px">${g.soort === "overeenkomst" ? "Overeenkomst · " + nt(g.bestand_naam || "pdf") : g.soort === "productie" ? "Productietekening · " + nt(g.bestand_naam || "pdf") : (g.soort === "meerwerk" ? "Meerwerk" : "Offerte") + " · " + (g.posten || []).length + " posten"}</div></td><td class="num">${fmt(g.voorgelegd_op)}</td><td class="r num">${g.soort === "overeenkomst" || g.soort === "productie" ? "—" : eur(g.totaal_incl)}</td><td><span class="pill ${g.status === "akkoord" ? "akkoord" : g.status === "geweigerd" || verlopen(g) ? "minwerk" : "grijs"}">${verlopen(g) ? "Termijn verstreken" : GK_STATUS[g.status]}</span>${verlopen(g) ? `<div class="muted" style="font-size:11px">vraag BROS om het opnieuw voor te leggen</div>` : ""}</td><td style="font-size:12px">${g.beslist_op ? `${fmt(g.beslist_op)} · ${esc(g.beslist_naam)}` : "—"}${g.opmerking ? `<div class="muted">“${nt(g.opmerking)}”</div>` : ""}${g.status === "geannuleerd" ? `<div style="margin-top:4px"><b>Geannuleerd${g.geannuleerd_op ? " op " + fmt(g.geannuleerd_op) : ""}</b>${g.annuleer_reden ? `<div class="muted" style="white-space:pre-line">${nt(g.annuleer_reden)}</div>` : ""}</div>` : ""}</td><td class="r">${g.soort === "productie" ? `<button class="btn sm" data-act="ov-pdf" data-id="${g.id}">Tekening</button>` : g.soort === "overeenkomst" ? (() => { const d = g.getekend_document && D().documenten.find(x => x.id === g.getekend_document); return d ? `<a class="btn sm" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener" data-doc-open="${esc(d.id)}">Getekende pdf</a>` : `<button class="btn sm" data-act="ov-pdf" data-id="${g.id}">Pdf</button>`; })() : `<button class="btn sm" data-act="gk-toon" data-id="${g.id}">Details</button>`}</td></tr>${S.gkOpen === g.id ? `<tr><td colspan="6" style="padding:0">${gkTabel(g)}</td></tr>` : ""}`).join("")}</tbody></table></div></div>` : ""}`;
}
async function gkBeslis(id, akkoord, naam, opmerking, form) {
  const m = form.querySelector(".msg"); m.className = "msg"; m.textContent = "Even geduld…"; form.querySelectorAll("button").forEach(b => b.disabled = true);
  S.gkBezig = true; try { return await gkBeslisIn(id, akkoord, naam, opmerking, form, m); } finally { S.gkBezig = false; }
}
async function gkBeslisIn(id, akkoord, naam, opmerking, form, m) {
  const { data, error } = await sb.rpc("goedkeuring_beslis", { p_id: id, p_akkoord: akkoord, p_naam: naam, p_opmerking: opmerking || "" });
  if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; form.querySelectorAll("button").forEach(b => b.disabled = false); return; }
  if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "gkmail", id, soort: "beslist", token: S.session?.access_token || "" }), redirect: "follow" }); await r.json(); } catch (e) { } }
  try { await loadAll(true); } catch (e) { console.warn(e); }
  render();
  toast(akkoord ? "Bedankt — je akkoord is vastgelegd. Je krijgt een bevestiging per mail." : "Verstuurd — BROS neemt contact met je op.", 6000);
  if (akkoord) vuurwerk(null, "Bedankt!");
}
function avatar(t, size = 40) { return t.foto_url ? `<img class="avatar" style="width:${size}px;height:${size}px" src="${esc(safeUrl(t.foto_url))}" alt="">` : `<span class="avatar" style="width:${size}px;height:${size}px;background:${esc(t.color || "#2A4DD0")};font-size:${Math.round(size / 3)}px">${esc(t.initials || "")}</span>`; }

/* ---------- 1.89 (script 077): budgetreserve — een buffer naast de contractprijs, nooit gefactureerd; enkel goedgekeurde meerwerken worden ermee verrekend ---------- */
const rnd2 = (n) => Math.round(n * 100) / 100;
function resKlant(p) {
  if (!p || ((p.reserve_pct == null || p.reserve_pct === "") && (p.reserve_bedrag == null || p.reserve_bedrag === ""))) return null;
  const rows = D().meetstaat.filter(r => r.project_id === p.id && telt(r)); if (!rows.length) return null;
  const som = (l) => rnd2(l.reduce((s, r) => s + signed(r), 0));
  const contract = som(rows.filter(r => !isMw(r) && Number(r.lot) !== 21));
  const vast = p.reserve_bedrag != null && p.reserve_bedrag !== "" ? Number(p.reserve_bedrag) : null, pctv = vast == null ? Number(p.reserve_pct) : null;
  const bedrag = rnd2(vast != null ? vast : contract * pctv / 100);
  const open = D().goedkeuringen.filter(g => g.project_id === p.id && g.soort === "meerwerk" && g.status === "open" && !gkVerlopen(g));
  const inV = new Set(open.flatMap(g => (g.posten || []).map(x => x && x.id)).filter(Boolean));
  const mw = rows.filter(isMw); const gebruikt = som(mw.filter(r => r.akkoord_op)), voorstel = som(mw.filter(r => !r.akkoord_op && inV.has(r.id)));
  const akkoord = D().goedkeuringen.filter(g => g.project_id === p.id && g.soort === "meerwerk" && g.status === "akkoord").sort((a, b) => (a.beslist_op || "").localeCompare(b.beslist_op || ""));
  return { vast, pct: pctv, bedrag, contract, gebruikt, voorstel, rest: rnd2(bedrag - gebruikt), frac: bedrag > 0 ? gebruikt / bedrag : gebruikt > 0 ? 9 : 0, akkoord };
}
function resKlantHtml(p) {
  const x = resKlant(p); if (!x) return "";
  const b = Math.max(x.bedrag, 0.01), g = Math.max(0, Math.min(1, x.gebruikt / b)), v = Math.max(0, Math.min(1 - g, x.voorstel / b));
  const over = x.rest < -0.005, kl = over ? "var(--crit)" : x.frac >= 0.8 ? "var(--warn)" : "var(--ok)";
  return `<div class="panel res-panel" style="margin-bottom:16px"><div class="panel-head"><div><h2>Budgetreserve</h2><div class="muted" style="font-size:13px;margin-top:2px">Een buffer naast je contractprijs voor onvoorziene werken. We factureren ze nooit: enkel meerwerken die jij goedkeurt, worden ermee verrekend. Wat overblijft, betaal je niet.</div></div></div>
    <div class="panel-body"><div class="res-balk" role="img" aria-label="${Math.round(x.frac * 100)} % gebruikt"><span style="width:${g * 100}%;background:${kl}"></span><span class="res-voorstel" style="width:${v * 100}%"></span></div>
      <div class="res-cijfers">
        <div><span class="muted">Reserve</span><b>${eur(x.bedrag)}</b><small class="muted">${x.vast != null ? "vast bedrag" : `${nl(x.pct, x.pct % 1 ? 1 : 0)} % van je contract`}</small></div>
        <div><span class="muted">Gebruikt</span><b>${eur(x.gebruikt)}</b><small class="muted">${x.akkoord.length ? x.akkoord.length + (x.akkoord.length === 1 ? " goedgekeurd meerwerk" : " goedgekeurde meerwerken") : "nog geen meerwerk goedgekeurd"}</small></div>
        ${x.voorstel ? `<div><span class="muted">In voorstel</span><b>${eur(x.voorstel)}</b><small class="muted">wacht op je akkoord</small></div>` : ""}
        <div><span class="muted">${over ? "Boven de reserve" : "Nog over"}</span><b style="color:${kl}">${eur(Math.abs(x.rest))}</b><small class="muted">${over ? "komt bovenop je budget" : `${Math.round(Math.max(0, 1 - x.frac) * 100)} % van de reserve`}</small></div></div>
      <div class="muted" style="font-size:12px;margin-top:12px">Totaal budget: ${eur(x.contract)} contract + ${eur(x.bedrag)} reserve = ${eur(x.contract + x.bedrag)} excl. btw</div>
      ${x.akkoord.length ? `<ul class="res-lijst">${x.akkoord.map(a => `<li><span>${nt(a.titel)}<span class="muted"> · ${fmt(a.beslist_op)}</span></span><span class="num">${eur(a.totaal_excl)}</span></li>`).join("")}</ul>` : ""}</div></div>`;
}
/* wat een voorstel met de reserve doet: bij een meerwerk de impact, bij de offerte de uitleg */
function resImpactHtml(p, g) {
  const x = resKlant(p); if (!x) return "";
  if (g.soort !== "meerwerk") return `<div class="panel-body res-impact" style="border-top:1px solid var(--line)"><span>🛡️</span><span>Naast deze offerte voorzien we een budgetreserve van ${eur(x.bedrag)} voor onvoorziene werken. Die factureren we niet: enkel meerwerken die jij goedkeurt, worden ermee verrekend.</span></div>`;
  const bv = Number(g.totaal_excl) || 0, na = rnd2(x.rest - bv); let t, ok = true;
  if (bv <= 0) t = `Dit voorstel geeft ${eur(-bv)} terug aan je budgetreserve. Daarna is er nog ${eur(na)} over.`;
  else if (x.rest <= 0.005) { t = `Je budgetreserve is al volledig gebruikt: dit meerwerk (${eur(bv)}) komt bovenop je budget.`; ok = false; }
  else if (na >= -0.005) t = `Dit meerwerk (${eur(bv)}) valt binnen je budgetreserve. Daarna is er nog ${eur(na)} over.`;
  else { t = `Dit meerwerk (${eur(bv)}) valt voor ${eur(x.rest)} binnen je budgetreserve; ${eur(-na)} komt bovenop je budget.`; ok = false; }
  return `<div class="panel-body res-impact ${ok ? "res-ok" : "res-warn"}" style="border-top:1px solid var(--line)"><span>🛡️</span><span>${t}</span></div>`;
}
function vMeetstaat(p) {
  const rows = msRows(); const vs = verstuurd(p); const K = vs.length ? vordKaart(vs, rows) : null;   // 1.66: per post wat er al gefactureerd is
  const fCel = (r) => { if (!K || !Number(r.totaal)) return `<td></td>`; const c = K.cumul(r); const b = signed(r); const in_ = vs.filter(v => K.pctVan(v, r));
    return `<td class="r num gefact">${in_.length ? `<b>${pct2(b ? c / b : 0)}</b><div class="fact-chips">${in_.map(v => `<button class="fact-chip ${v.status}" data-tab="facturatie" title="${esc(factNaam(v))} · ${fmt(v.datum)} · ${pct2(K.pctVan(v, r))} = ${eur(K.bedragC(v, r))}">${factLabel(v)}</button>`).join("")}</div>` : `<span class="muted">—</span>`}</td>`; };
  if (!rows.length) return `<h1 style="margin-bottom:16px">Meetstaat</h1><div class="panel"><div class="empty"><b>Nog geen meetstaat</b>Zodra we de meetstaat van je project opmaken, verschijnt ze hier.</div></div>`;
  const contract = rows.filter(r => !isMw(r)).reduce((s, r) => s + Number(r.totaal), 0), mw = rows.filter(isMw).reduce((s, r) => s + signed(r), 0);
  const btwTot = rows.reduce((s, r) => s + signed(r) * (Number(r.btw) || 0), 0);
  const offerteOpen = rows.some(r => r.status === "offerte");
  const lots = [...new Set(rows.map(r => r.lot))];
  const perRuimte = S.msRuimte !== false; const rk = (r) => (r.locatie || "").trim();
  const lotBlok = (lot) => { let rs = rows.filter(r => r.lot === lot); const som = rs.reduce((s, r) => s + signed(r), 0); let groep = null;
    if (perRuimte) rs = rs.slice().sort((a, b) => (rk(a) === "" ? 1 : 0) - (rk(b) === "" ? 1 : 0) || rk(a).localeCompare(rk(b), "nl", { sensitivity: "base" }) || (a.volgorde ?? 0) - (b.volgorde ?? 0) || (a.code || "").localeCompare(b.code || ""));
    const kopVan = (r) => perRuimte ? (rk(r) || "Zonder ruimte") : r.groep;
    return `<div class="panel"><div class="panel-head"><h3>${nt(lotNaam(lot))}</h3><span class="num" style="font-weight:700">${eur(som)}</span></div><div class="tw"><table class="t"><thead><tr><th style="width:60px">Nr</th><th>Omschrijving</th><th class="r">Hoev.</th><th class="r">Prijs</th><th class="r">Totaal</th>${K ? `<th class="r" title="Wat van deze post al gefactureerd is (cumulatief) en in welke facturen">Gefactureerd</th>` : ""}<th>Status</th></tr></thead><tbody>
      ${rs.map(r => { const isGroep = !Number(r.hoeveelheid) && !Number(r.prijs) && !r.code && (r.groep || r.omschrijving); let g = ""; const kop = kopVan(r); if (kop && kop !== groep) { groep = kop; const sub = perRuimte ? rs.filter(x => kopVan(x) === kop).reduce((s, x) => s + signed(x), 0) : null; g = `<tr class="groep"><td colspan="${K ? 6 : 5}">${esc(kop)}</td><td class="r num" style="text-transform:none;letter-spacing:0">${perRuimte ? eur(sub) : ""}</td></tr>`; }
        if (isGroep && !r.groep && !perRuimte) return `<tr class="groep"><td colspan="${K ? 7 : 6}">${nt(r.omschrijving)}</td></tr>`;
        return g + `<tr><td class="num muted" style="font-size:12px">${esc(r.code)}</td><td>${nt(r.omschrijving).replace(/\n/g, "<br>")}${r.locatie && !perRuimte ? `<div class="muted" style="font-size:12px">${nt(r.locatie)}</div>` : ""}</td><td class="r num">${Number(r.hoeveelheid) ? nl(r.hoeveelheid, 2) + " " + esc(r.eenheid) : ""}</td><td class="r num">${Number(r.prijs) ? eur(r.prijs) : ""}</td><td class="r num">${Number(r.totaal) ? eur(signed(r)) : ""}</td>${K ? fCel(r) : ""}<td><span class="pill ${r.status}">${(TAAL === "en" && r.status === "akkoord" ? "Approved" : MS_STATUS[r.status]) || esc(r.status)}</span>${r.akkoord_op ? `<div class="muted" style="font-size:11px">✓ ${fmt(r.akkoord_op)}</div>` : ""}</td></tr>`; }).join("")}
    </tbody></table></div></div>`; };
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><h1 style="margin-bottom:6px">Meetstaat</h1><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn sm" data-act="ms-pdf" title="De meetstaat zoals je ze hier ziet, als pdf">⤓ Pdf</button><div class="seg-btn"><button class="btn sm ${perRuimte ? "primary" : ""}" data-act="ms-ruimte" data-on="1">Per ruimte</button><button class="btn sm ${perRuimte ? "" : "primary"}" data-act="ms-ruimte" data-on="0">Per nummer</button></div></div></div><p class="muted" style="margin-bottom:16px">Alle posten van je project met de afgesproken prijzen (excl. btw)${perRuimte ? ", per lot gegroepeerd per ruimte" : ""}. ${offerteOpen ? "Posten met status <b>Offerte</b> wachten nog op je akkoord; " : ""}<b>Meerwerk</b> en <b>minwerk</b> zijn wijzigingen na het contract.</p>
    <div class="kpis"><div class="kpi"><div class="k">Contract excl. btw</div><div class="v num">${eur(contract, 0)}</div></div><div class="kpi"><div class="k">Meer-/minwerk</div><div class="v num">${mw ? eur(mw, 0) : "—"}</div></div><div class="kpi"><div class="k">Btw</div><div class="v num">${eur(btwTot, 0)}</div><div class="muted" style="font-size:12px">${p.btw_tarief ? p.btw_tarief + " % op je project" : ""}</div></div><div class="kpi"><div class="k">Totaal incl. btw</div><div class="v num">${eur(contract + mw + btwTot, 0)}</div></div>${K ? (() => { const g = vs.reduce((t, v) => t + vordCalc(v).excl, 0); return `<div class="kpi"><div class="k">Gefactureerd</div><div class="v num">${eur(g, 0)}</div><div class="muted" style="font-size:12px">${contract + mw ? pct(g / (contract + mw)) : "—"} excl. btw · <a href="#" data-tab="facturatie">facturen</a></div></div>`; })() : ""}</div>
    ${resKlantHtml(p)}<div class="stack">${lots.map(lotBlok).join("")}</div>`;
}

/* ---------- betalen (script 034): rekeningnummer, mededeling, vervaldag, QR-code voor de bankapp, factuur-pdf ---------- */
const teBetalen = (p) => D().vorderingen.filter(v => v.project_id === p.id && v.status === "verzonden").sort((a, b) => (a.vervaldag || "9999").localeCompare(b.vervaldag || "9999") || a.nr - b.nr);
const vervallen = (v) => !!(v.vervaldag && v.vervaldag < todayLocal());
/* 1.86 (script 075): deelbetalingen — de betalingen van een factuur en wat er nog openstaat (incl. btw) */
const vordBet = (v) => (D().vordBet || []).filter(b => b.vordering_id === v.id).sort((a, b) => (a.datum || "").localeCompare(b.datum || ""));
function vordOpen(v) {
  if (v.status === "betaald") return 0; const incl = Math.round(vordCalc(v).incl * 100) / 100;
  const o = v.open_bedrag != null && v.open_bedrag !== "" ? Number(v.open_bedrag) : null;
  return o != null && o >= 0 && o < incl ? Math.round(o * 100) / 100 : incl;
}
const deelsBetaald = (v) => v.status === "verzonden" && vordBet(v).length > 0 && vordOpen(v) > 0.009;
const factuurDoc = (v) => v.factuur_document ? D().documenten.find(d => d.id === v.factuur_document) : null;
const ibanFmt = (x) => String(x || "").replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
/* 1.96 (script 084): een factuur van een andere vennootschap (bv. BIGr) toont diens rekening — nooit die van BROS */
const betaalInfo = (v) => v && v.vennootschap && v.vennootschap !== "bros" ? { iban: v.vn_iban || "", begunstigde: v.vn_begunstigde || v.vn_naam || "", bic: v.vn_bic || "" } : (D().inst || {});
const kanQr = (v) => { const i = betaalInfo(v); return !!(i.iban && i.begunstigde); };
/* EPC-QR (versie 002, Febelfin): de Belgische gestructureerde mededeling op de plaats van de gestructureerde referentie */
function epcPayload(v, bedrag) {
  const i = betaalInfo(v);
  return ["BCD", "002", "1", "SCT", String(i.bic || "").replace(/\s+/g, ""), String(i.begunstigde || "").slice(0, 70), String(i.iban || "").replace(/\s+/g, "").toUpperCase(), "EUR" + bedrag.toFixed(2), "",
    v.mededeling || "", v.mededeling ? "" : ("Factuur " + (v.factuurnummer || v.nr)).slice(0, 140)]
    .join("\n").replace(/\n+$/, "");   // niets na het laatste ingevulde veld (EPC069-12)
}
const laadQr = () => laadScript("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", "qrcode");
async function tekenQr(id) {
  const box = document.getElementById("qr_" + id); const v = D().vorderingen.find(x => x.id === id); if (!box || !v || !kanQr(v)) return;
  const bedrag = vordOpen(v); if (!(bedrag > 0)) { box.innerHTML = ""; return; }   // 1.86: enkel wat nog openstaat
  try {
    const qrcode = await laadQr(); qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const qr = qrcode(0, "M"); qr.addData(epcPayload(v, bedrag), "Byte"); qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 3, scalable: true });
  } catch (e) { box.innerHTML = `<div class="muted" style="font-size:12px">De QR-code kon niet geladen worden. Gebruik de gegevens hiernaast.</div>`; }
}
function vBetalen(v) {
  const c = vordCalc(v); const i = betaalInfo(v); const bedrag = vordOpen(v); const doc = factuurDoc(v); const deels = deelsBetaald(v);   // 1.86: na een deelbetaling enkel de rest
  const lijn = (k, waarde, kopie) => `<div class="b-row"><span class="muted">${k}</span><span class="num"><b>${waarde}</b>${kopie ? ` <button class="btn ghost sm" data-act="kopieer" data-v="${esc(kopie)}" title="Kopiëren">Kopieer</button>` : ""}</span></div>`;
  return `<div class="panel betaal" id="betaal_${v.id}" style="margin-bottom:16px"><div class="panel-head"><h2>Factuur ${esc(v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr))} betalen</h2><button class="btn ghost sm" data-act="betaal" data-id="${v.id}">Sluiten</button></div>
    <div class="panel-body betaal-in">${kanQr(v) && bedrag > 0 ? `<div class="qr-box"><div id="qr_${v.id}" class="qr">QR-code laden…</div><div class="muted" style="font-size:12px;text-align:center;margin-top:6px">Scan met de app van je bank</div></div>` : ""}
      <div class="b-lijst">
        ${deels ? lijn("Factuurbedrag", eur(Math.round(c.incl * 100) / 100)) + lijn("Al betaald", eur(Math.round((c.incl - bedrag) * 100) / 100)) : ""}
        ${lijn(deels ? "Nog te betalen" : "Bedrag", eur(bedrag), bedrag.toFixed(2).replace(".", ","))}
        ${i.iban ? lijn("Rekening", esc(ibanFmt(i.iban)), ibanFmt(i.iban)) : ""}
        ${i.begunstigde ? lijn("Begunstigde", esc(i.begunstigde)) : ""}
        ${i.bic ? lijn("BIC", esc(i.bic)) : ""}
        ${v.mededeling ? lijn("Mededeling", esc(v.mededeling), v.mededeling) : lijn("Vermeld", "Factuur " + esc(v.factuurnummer || v.nr), "Factuur " + (v.factuurnummer || v.nr))}
        ${v.vervaldag ? `<div class="b-row"><span class="muted">Te betalen vóór</span><span class="num" style="${vervallen(v) ? "color:var(--crit)" : ""}"><b>${fmtLang(v.vervaldag)}</b>${vervallen(v) ? " · vervallen" : ""}</span></div>` : ""}
        ${doc ? `<p style="margin:12px 0 0"><a class="btn sm" href="${esc(safeUrl(doc.url))}" target="_blank" rel="noopener">Factuur openen (pdf)</a></p>` : ""}
        ${!i.iban ? `<p class="muted" style="font-size:13px;margin-top:10px">Je vindt de betaalgegevens op de factuur${doc ? "" : " die we je mailden"}.</p>` : `<p class="muted" style="font-size:12px;margin-top:10px">${v.mededeling ? "Gebruik zeker de gestructureerde mededeling: zo wordt je betaling automatisch aan deze factuur gekoppeld." : "Vermeld het factuurnummer bij je betaling."} Al betaald? Dan verschijnt de factuur hier als betaald zodra we je betaling ontvangen hebben.</p>`}
      </div></div></div>`;
}

function vFacturatie(p) {
  const rows = msRows(); const contract = rows.filter(r => !isMw(r)).reduce((s, r) => s + Number(r.totaal), 0), mw = rows.filter(isMw).reduce((s, r) => s + signed(r), 0);
  const vs = D().vorderingen.filter(v => v.project_id === p.id && v.status !== "opgemaakt").sort((a, b) => a.nr - b.nr);
  const calcs = vs.map(v => ({ v, c: vordCalc(v) }));
  const gefact = calcs.reduce((s, x) => s + x.c.excl, 0), open = calcs.filter(x => x.v.status !== "betaald").reduce((s, x) => s + vordOpen(x.v), 0), betaald = calcs.reduce((s, x) => s + x.c.incl, 0) - open;   // 1.86: deelbetalingen tellen mee
  return `<h1 style="margin-bottom:6px">Facturatie</h1><p class="muted" style="margin-bottom:16px">Je facturen en wat er nog volgt. We factureren een voorschot bij ondertekening en daarna per afgewerkt onderdeel; meerwerk factureren we apart.</p>
    <div class="kpis"><div class="kpi"><div class="k">Contract + meerwerk</div><div class="v num">${eur(contract + mw, 0)}</div><div class="muted" style="font-size:12px">excl. btw</div></div><div class="kpi"><div class="k">Gefactureerd</div><div class="v num">${eur(gefact, 0)}</div><div class="muted" style="font-size:12px">${contract + mw ? pct(gefact / (contract + mw)) : "—"} excl. btw</div></div><div class="kpi"><div class="k">Nog te factureren</div><div class="v num">${eur(contract + mw - gefact, 0)}</div><div class="muted" style="font-size:12px">excl. btw</div></div><div class="kpi"><div class="k">Open te betalen</div><div class="v num" style="${open > 0.5 ? "color:var(--warn)" : ""}">${open > 0.5 ? eur(open, 0) : "—"}</div><div class="muted" style="font-size:12px">betaald ${eur(betaald, 0)} incl. btw</div></div></div>
    ${resKlantHtml(p)}${vs.length ? `<div class="panel bank-paneel" style="margin-bottom:16px"><div class="panel-body"><div class="bank-in"><div><h3 style="margin:0 0 4px">Verbouwlening? Bezorg je bank alles in één keer</h3><p class="muted" style="font-size:13px;margin:0">Met de knop Voor de bank bij een factuur maak je één pdf met de vorderingsstaat (wat de factuur dekt per onderdeel, wat al gefactureerd is en wat nog rest, met de verklaring van BROS) en de factuur zelf. Of download alles in één dossier, of als Excel.</p></div>
      <div class="bank-knoppen"><button class="btn primary sm" data-act="bank-dossier">⤓ Volledig bankdossier (pdf)</button><button class="btn sm" data-act="bank-excel">⤓ Excel</button></div></div></div></div>` : ""}
    <div class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Facturen</h2></div>${vs.length ? `<div class="tw"><table class="t"><thead><tr><th>Nr</th><th>Datum</th><th>Omschrijving</th><th>Onderdelen</th><th class="r">Excl. btw</th><th class="r">Btw</th><th class="r">Incl. btw</th><th>Status</th></tr></thead><tbody>
      ${calcs.map(({ v, c }) => `<tr><td class="num">${v.nr === 0 ? "V" : v.nr}</td><td class="num">${fmt(v.datum)}</td><td><b>${(v.omschrijving ? nt(v.omschrijving) : esc(VORD_SOORT[v.soort]))}</b>${v.factuurnummer ? `<div class="muted" style="font-size:12px">factuur ${esc(v.factuurnummer)}${factuurDoc(v) ? ` · <a href="${esc(safeUrl(factuurDoc(v).url))}" target="_blank" rel="noopener">pdf</a>` : ""}</div>` : ""}</td><td class="muted" style="font-size:12px;max-width:260px">${v.soort === "voorschot" ? "alle onderdelen" : nt(c.loten.map(lotNaam).join(", "))}</td><td class="r num">${eur(c.excl)}</td><td class="r num">${eur(c.btw)}</td><td class="r num"><b>${eur(c.incl)}</b></td><td><span class="pill ${deelsBetaald(v) ? "deels" : v.status}">${deelsBetaald(v) ? "Deels betaald" : VORD_STATUS[v.status] || esc(v.status)}</span>${v.status === "betaald" && v.betaald_op ? `<div class="muted" style="font-size:12px">op ${fmt(v.betaald_op)}</div>` : ""}${vordBet(v).length && (deelsBetaald(v) || vordBet(v).length > 1) ? vordBet(v).map(b => `<div class="muted num" style="font-size:12px">betaald ${eur(b.bedrag)} op ${fmt(b.datum)}</div>`).join("") + (deelsBetaald(v) ? `<div class="num" style="font-size:12px"><b>nog open ${eur(vordOpen(v))}</b></div>` : "") : ""}${v.status === "verzonden" ? `${v.vervaldag ? `<div class="muted" style="font-size:12px;${vervallen(v) ? "color:var(--crit)" : ""}">${vervallen(v) ? "vervallen sinds" : "vóór"} ${fmt(v.vervaldag)}</div>` : ""}${vordOpen(v) > 0.005 ? `<div><button class="btn sm ${S.betaal === v.id ? "" : "primary"}" style="margin-top:4px" data-act="betaal" data-id="${v.id}">Betalen</button></div>` : ""}` : ""}<div><button class="btn sm ghost bank-knop" style="margin-top:4px" data-act="bank-pdf" data-id="${v.id}" title="Vorderingsstaat + factuur in één pdf, om aan je bank te bezorgen (verbouwlening)">⤓ Voor de bank</button></div></td></tr>`).join("")}
      <tr class="tot"><td colspan="4">Totaal gefactureerd</td><td class="r num">${eur(gefact)}</td><td class="r num">${eur(calcs.reduce((s, x) => s + x.c.btw, 0))}</td><td class="r num">${eur(calcs.reduce((s, x) => s + x.c.incl, 0))}</td><td></td></tr></tbody></table></div>` : `<div class="empty"><b>Nog geen facturen</b>Zodra we een factuur versturen, vind je ze hier terug.</div>`}</div>
    ${S.betaal && vs.some(v => v.id === S.betaal && v.status === "verzonden") ? vBetalen(vs.find(v => v.id === S.betaal)) : ""}
    ${vs.length ? vordMatrix(p, vs) : ""}${vAanFacturen(p)}`;
}
/* 1.49 (script 047): facturen van aannemers die BROS met de klant deelt (bv. wanneer de klant die rechtstreeks betaalt of ter info) */
const AANF_STATUS = { ontvangen: "Ontvangen door BROS", goedgekeurd: "Goedgekeurd door BROS", betaald: "Betaald", betwist: "In behandeling" };
function vAanFacturen(p) {
  const fs = (D().aanFacturen || []).filter(f => f.project_id === p.id).sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  if (!fs.length) return "";
  const incl = (f) => Number(f.bedrag_excl || 0) + Number(f.btw_bedrag || 0);
  return `<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>Facturen van aannemers</h2></div><div class="panel-body" style="padding-bottom:0"><p class="muted" style="font-size:13px;margin:0">Facturen van aannemers en leveranciers van je project die BROS met je deelt.</p></div><div class="tw"><table class="t"><thead><tr><th>Datum</th><th>Aannemer</th><th>Factuur</th><th class="r">Excl. btw</th><th class="r">Btw</th><th class="r">Incl. btw</th><th>Status</th><th></th></tr></thead><tbody>
    ${fs.map(f => `<tr><td class="num">${fmt(f.datum)}</td><td>${nt(f.aannemer || "")}</td><td><b>${esc(f.nummer || "")}</b>${f.omschrijving ? `<div class="muted" style="font-size:12px">${nt(f.omschrijving)}</div>` : ""}${(f.loten || []).length ? `<div class="muted" style="font-size:12px">${nt(f.loten.map(lotNaam).join(", "))}</div>` : ""}</td><td class="r num">${eur(f.bedrag_excl)}</td><td class="r num">${f.btw_bedrag == null ? "—" : eur(f.btw_bedrag)}</td><td class="r num"><b>${eur(incl(f))}</b></td><td><span class="pill ${f.status === "betaald" ? "betaald" : "verzonden"}">${AANF_STATUS[f.status] || esc(f.status)}</span>${f.status === "betaald" && f.betaald_op ? `<div class="muted" style="font-size:12px">${fmt(f.betaald_op)}</div>` : ""}</td><td class="r"><button class="btn sm" data-act="aanf-pdf" data-path="${esc(f.pdf_path)}">Pdf</button></td></tr>`).join("")}
    </tbody></table></div></div>`;
}
async function aanfPdf(path) {
  const w = window.open("", "_blank");
  const { data, error } = await sb.storage.from("aannemerfacturen").createSignedUrl(path, 600);
  if (error || !data) { if (w) w.close(); toast(tr("Niet te openen: ") + (error?.message || ""), 5000); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
/* vorderingsstaat per onderdeel: welk deel van elk lot (en elke post) in welke factuur zat, wat cumulatief gefactureerd is en wat nog rest */
function vordMatrix(p, vs) {
  const rows = msRows(); if (!rows.length) return "";
  const pct1 = pct2;
  const K = vordKaart(vs, rows); const pctVan = K.pctVan;
  S.vlOpen = S.vlOpen || {};
  const blok = (soort) => { const rs = rows.filter(r => isMw(r) === (soort === "meerwerk") && Number(r.totaal)); if (!rs.length) return ""; const lots = [...new Set(rs.map(r => r.lot))];
    return lots.map(l => { const lr = rs.filter(r => r.lot === l); const base = lr.reduce((s, r) => s + signed(r), 0); const key = soort + l; const open = !!S.vlOpen[key];
      const cel = (v, items) => { let amt = 0, any = false; items.forEach(r => { const x = pctVan(v, r); if (x != null) { any = true; amt += K.bedragC(v, r); } }); const b = items.reduce((s, r) => s + signed(r), 0); return `<td class="c num">${any && b ? `${pct1(amt / b)}<div class="muted" style="font-size:11px">${eur(amt)}</div>` : `<span class="muted">·</span>`}</td>`; };
      const inv = lr.reduce((s, r) => s + vs.reduce((t, v) => t + K.bedragC(v, r), 0), 0);
      return `<tr style="cursor:pointer" data-act="vl-toggle" data-key="${key}"><td><span class="muted" style="display:inline-block;width:14px">${open ? "▾" : "▸"}</span><b>${nt(lotNaam(l))}</b>${soort === "meerwerk" ? ` <span class="pill meerwerk">meerwerk</span>` : ""}<div class="muted" style="font-size:12px;margin-left:14px">${lr.length} post${lr.length === 1 ? "" : "en"}</div></td><td class="r num">${eur(base)}</td>${vs.map(v => cel(v, lr)).join("")}<td class="c num"><b>${pct1(base ? inv / base : 0)}</b></td><td class="r num ${Math.abs(base - inv) < 0.5 ? "muted" : ""}">${eur(base - inv)}</td></tr>` +
        (open ? lr.map(r => { const amt = signed(r); const invP = vs.reduce((t, v) => t + K.bedragC(v, r), 0); return `<tr class="sub"><td style="padding-left:28px"><span class="muted num" style="font-size:11px">${esc(r.code)}</span> ${nt(r.omschrijving)}${r.locatie ? ` <span class="muted">· ${nt(r.locatie)}</span>` : ""}</td><td class="r num">${eur(amt)}</td>${vs.map(v => cel(v, [r])).join("")}<td class="c num">${pct1(amt ? invP / amt : 0)}</td><td class="r num ${Math.abs(amt - invP) < 0.5 ? "muted" : ""}">${eur(amt - invP)}</td></tr>`; }).join("") : ""); }).join(""); };
  const tot = (soort) => rows.filter(r => isMw(r) === (soort === "meerwerk")).reduce((s, r) => s + signed(r), 0);
  const totRow = (label, soort) => { const base = tot(soort); const perV = vs.map(v => rows.filter(r => isMw(r) === (soort === "meerwerk")).reduce((s, r) => s + K.bedragC(v, r), 0) + ((v.soort === "meerwerk") === (soort === "meerwerk") ? K.restC(v) : 0)); const inv = perV.reduce((a, b) => a + b, 0); return `<tr class="tot"><td>${label}</td><td class="r num">${eur(base)}</td>${perV.map(x => `<td class="c num">${x ? eur(x) : ""}</td>`).join("")}<td class="c num">${pct1(base ? inv / base : 0)}</td><td class="r num">${eur(base - inv)}</td></tr>`; };
  const heeftMw = rows.some(r => isMw(r) && Number(r.totaal));
  return `<div class="panel"><div class="panel-head"><div><h2>Wat is per onderdeel gefactureerd?</h2><div class="muted" style="font-size:13px">Per lot het aandeel dat in elke factuur zat; klik op een lot voor de posten. Bedragen excl. btw.</div></div></div>
    <div class="tw"><table class="t"><thead><tr><th>Lot / post</th><th class="r">Basis</th>${vs.map(v => `<th class="c" style="min-width:110px"><span class="pill ${v.status}">${v.nr === 0 ? "Voorschot" : "#" + v.nr}</span><div style="font-weight:600;margin-top:4px">${(v.omschrijving ? nt(v.omschrijving) : esc(VORD_SOORT[v.soort]))}</div><div class="muted" style="font-weight:400">${fmt(v.datum)}${v.factuurnummer ? " · " + esc(v.factuurnummer) : ""}</div></th>`).join("")}<th class="c">Cumul.</th><th class="r">Rest</th></tr></thead><tbody>
      ${blok("vordering")}${totRow("Contract", "vordering")}${heeftMw ? blok("meerwerk") + totRow("Meer-/minwerk", "meerwerk") : ""}
    </tbody></table></div></div>`;
}

function vPlanning(p) {
  const fasen = D().fasen; const plan = Object.fromEntries(D().planning.filter(x => x.project_id === p.id).map(x => [x.fase_nr, x])); const nu = p.fase_nr;
  const dates = Object.values(plan).flatMap(x => [x.start, x.eind]).concat((D().planTaken || []).filter(t => t.project_id === p.id).flatMap(t => [t.start, t.eind])).filter(Boolean).sort(); const t0 = dates[0] ? new Date(dates[0]) : null, t1 = dates[dates.length - 1] ? new Date(dates[dates.length - 1]) : null; const span = t0 && t1 ? Math.max(1, t1 - t0) : 1;
  const uren = D().uren.filter(u => u.project_id === p.id).sort((a, b) => (b.datum || "").localeCompare(a.datum || "") || (b.tijd_van || "").localeCompare(a.tijd_van || "")); const totU = uren.reduce((s, u) => s + Number(u.uren), 0);
  return `<h1 style="margin-bottom:6px">Planning</h1><p class="muted" style="margin-bottom:16px">De stappen van je project met hun timing. Data zijn een planning en kunnen nog schuiven.</p>
    <div class="panel" style="margin-bottom:16px"><div class="tw"><table class="t"><thead><tr><th>Stap</th><th>Van</th><th>Tot</th><th style="min-width:180px">Verloop</th><th>Status</th></tr></thead><tbody>
      ${fasen.map((f, i) => { const pl = plan[f.nr]; const st = p.status === "afgerond" || (nu != null && f.nr < nu) ? "done" : f.nr === nu ? "now" : "todo";
        const bar = pl && pl.start && pl.eind && t0 ? `<div class="bar"><i class="${st === "done" ? "done" : ""}" style="left:${Math.round((new Date(pl.start) - t0) / span * 100)}%;width:${Math.max(2, Math.round((new Date(pl.eind) - new Date(pl.start)) / span * 100))}%"></i></div>` : "";
        const taken = (D().planTaken || []).filter(t => t.project_id === p.id && (t.fase_nr || 0) === f.nr).sort((a, b) => (a.volgorde ?? 0) - (b.volgorde ?? 0) || (a.start || "9").localeCompare(b.start || "9"));
        const tbar = (t) => t.start && t.eind && t0 ? `<div class="bar"><i class="${t.status === "done" ? "done" : ""}" style="left:${Math.round((new Date(t.start) - t0) / span * 100)}%;width:${Math.max(2, Math.round((new Date(t.eind) - new Date(t.start)) / span * 100))}%;opacity:.55"></i></div>` : "";
        return `<tr style="${st === "todo" ? "color:var(--muted)" : ""}"><td><b style="${st === "now" ? "" : "font-weight:600"}">${i + 1}. ${esc(f.naam)}</b>${pl && pl.opmerking ? `<div class="muted" style="font-size:12px">${nt(pl.opmerking)}</div>` : ""}${pl && pl.taken ? `<div class="muted" style="font-size:12px">${pl.klaar} van ${pl.taken} taken klaar</div>` : ""}</td><td class="num">${pl ? fmt(pl.start) : "—"}</td><td class="num">${pl ? fmt(pl.eind) : "—"}</td><td>${bar}</td><td>${st === "done" ? `<span class="pill akkoord">Klaar</span>` : st === "now" ? `<span class="pill meerwerk">Nu bezig</span>` : `<span class="pill grijs">Nog te doen</span>`}</td></tr>` +
          taken.map(t => `<tr class="sub" style="${t.status === "done" ? "color:var(--muted)" : ""}"><td style="padding-left:28px">↳ ${nt(t.titel)}</td><td class="num">${fmt(t.start)}</td><td class="num">${fmt(t.eind)}</td><td>${tbar(t)}</td><td>${t.status === "done" ? `<span class="pill akkoord">Klaar</span>` : t.status === "busy" ? `<span class="pill meerwerk">Bezig</span>` : `<span class="pill grijs">Gepland</span>`}</td></tr>`).join(""); }).join("")}
    </tbody></table></div></div>
    <div class="panel"><div class="panel-head"><h2>Gepresteerde uren</h2><span class="num" style="font-weight:700">${nl(totU)} u</span></div>${uren.length ? `<div class="tw"><table class="t"><thead><tr><th>Datum</th><th>Tijd</th><th>Wat</th><th>Wie</th><th class="r">Uren</th></tr></thead><tbody>
      ${uren.map(u => `<tr><td class="num">${fmt(u.datum)}</td><td class="num">${u.tijd_van ? tijd(u.tijd_van) + (u.tijd_tot ? " – " + tijd(u.tijd_tot) : "") : ""}</td><td>${nt(u.taak)}${u.fase_nr ? `<div class="muted" style="font-size:12px">${esc(faseNaam(u.fase_nr))}</div>` : ""}</td><td>${esc(u.medewerker || "")}</td><td class="r num">${nl(u.uren)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty"><b>Nog geen uren gedeeld</b>Hier zie je de uren die we voor je project presteren, zodra we ze met je delen.</div>`}</div>`;
}

const NOTE_SOORT = { vergadering: "Vergadering", werfverslag: "Werfverslag", bespreking: "Bespreking", feedback: "Feedback", notitie: "Notitie" };
function vVerslagen(p) {
  const ns = D().notities.filter(n => n.project_id === p.id);
  const mt = D().mijnTaken.filter(t => t.project_id === p.id);
  const wvs = (D().werfverslagen || []).filter(w => w.project_id === p.id).sort((a, b) => (b.nr || 0) - (a.nr || 0));
  const vvs = (D().vergaderverslagen || []).filter(v => v.project_id === p.id && v.verslag).sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  return `<h1 style="margin-bottom:6px">Verslagen</h1><p class="muted" style="margin-bottom:16px">Verslagen van vergaderingen en werfbezoeken die BROS met je deelt, met de afgesproken actiepunten.</p>
    ${vvs.map(v => { const r = v.verslag || {}; const lijst = (titel, l, f) => l && l.length ? `<h3 style="margin:14px 0 6px">${titel}</h3><ul style="margin:0;padding-left:18px">${l.map(f).join("")}</ul>` : "";
      return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h2 style="font-size:17px">${nt(v.onderwerp)}</h2><div class="muted" style="font-size:13px">Vergaderverslag · ${fmtLang(v.datum)}${r.gedeeld_door ? " · " + esc(r.gedeeld_door) : ""}</div></div></div>
        <div class="panel-body" style="font-size:14px">${r.samenvatting ? `<p style="margin-top:0;white-space:pre-line">${nt(r.samenvatting)}</p>` : ""}
          ${lijst("Besproken", r.onderwerpen, o => `<li><b>${nt(o.titel || "")}</b>${o.tekst ? " — " + nt(o.tekst) : ""}</li>`)}
          ${lijst("Beslissingen", r.beslissingen, b => `<li>${nt(b.tekst)}${b.voorwaarden ? ` <span class="muted">— ${nt(b.voorwaarden)}</span>` : ""}${b.aard && b.aard !== "besloten" ? ` <span class="pill grijs">${b.aard === "voorgesteld" ? "voorstel" : "besproken"}</span>` : ""}</li>`)}
          ${lijst("Actiepunten", r.actiepunten, a => `<li>${nt(a.tekst)}${a.wie ? ` <span class="muted">· ${esc(a.wie)}</span>` : ""}${a.deadline ? ` <span class="muted">· tegen ${fmtLang(a.deadline)}</span>` : ""}</li>`)}
          ${lijst("Open vragen", r.vragen, q2 => `<li>${nt(q2.tekst)}</li>`)}</div></div>`; }).join("")}
    ${wvs.length ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Werfverslagen</h2><span class="muted" style="font-size:13px">pdf met de vaststellingen en de plannen</span></div><table class="t"><tbody>${wvs.map(w => `<tr><td class="num" style="width:60px">${w.nr}</td><td><b>${(w.titel ? nt(w.titel) : esc("Werfverslag " + w.nr))}</b><div class="muted" style="font-size:13px">${fmtLang(w.datum)} · ${w.punten} punt${w.punten === 1 ? "" : "en"}</div></td><td class="r"><a class="btn sm" href="${esc(safeUrl(w.pdf_url))}" target="_blank" rel="noopener">Pdf openen</a></td></tr>`).join("")}</tbody></table></div>` : ""}
    ${mt.length ? `<div class="panel" style="margin-bottom:16px;border-color:var(--blue)"><div class="panel-head"><h2>Jouw actiepunten</h2><span class="muted" style="font-size:13px">${mt.filter(t => t.status !== "done").length} open · vink af wat gedaan is</span></div><table class="t"><tbody>${mt.map(t => `<tr style="${t.status === "done" ? "opacity:.55" : ""}"><td style="width:34px">${typeof koPunten === "function" && koPunten(t.id).length ? `<span title="Vink de punten hieronder af">☑</span>` : `<input type="checkbox" data-mijntaak="${t.id}" ${t.status === "done" ? "checked" : ""} style="width:18px;height:18px">`}</td><td>${nt(t.titel)}${t.notitie_titel ? `<div class="muted" style="font-size:12px">uit: ${nt(t.notitie_titel)}</div>` : ""}${typeof koTdLijst === "function" ? koTdLijst(t.id) : ""}</td><td class="num muted" style="font-size:13px;${t.status !== "done" && t.eind && t.eind < todayLocal() ? "color:var(--crit)" : ""}">${t.eind ? fmt(t.eind) : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${ns.length ? `<div class="stack">${ns.map(n => { const ts = D().notitieTaken.filter(t => t.notitie_id === n.id).sort((a, b) => (a.eind || "9").localeCompare(b.eind || "9")); const open = S.noteOpen === n.id || ns.length <= 3;
      return `<div class="panel"><div class="panel-head" style="cursor:pointer" data-act="note-toggle" data-id="${n.id}"><div><h2 style="font-size:17px">${(n.titel ? nt(n.titel) : esc(NOTE_SOORT[n.soort]))}</h2><div class="muted" style="font-size:13px">${NOTE_SOORT[n.soort] || esc(n.soort)} · ${fmtLang(n.datum)}${n.auteur_naam ? " · " + esc(n.auteur_naam) : ""}${n.deelnemers ? " · aanwezig: " + nt(n.deelnemers) : ""}</div></div><span class="muted">${open ? "▾" : "▸"}</span></div>
        ${open ? `<div class="panel-body" style="white-space:pre-line;font-size:14px">${nt(n.inhoud)}</div>${ts.length ? `<div class="panel-body" style="border-top:1px solid var(--line)"><h3 style="margin-bottom:8px">Actiepunten</h3><table class="t"><tbody>${ts.map(t => `<tr><td style="width:28px">${typeof koPunten === "function" && koPunten(t.id).length ? (t.status === "done" ? "✅" : "☑") : t.voor_mij ? `<input type="checkbox" data-mijntaak="${t.id}" ${t.status === "done" ? "checked" : ""} style="width:18px;height:18px">` : t.status === "done" ? "✅" : "◻︎"}</td><td>${nt(t.titel)}${t.voor_mij ? ` <span class="pill verzonden">voor jou</span>` : ""}${typeof koTdLijst === "function" ? koTdLijst(t.id) : ""}</td><td class="muted" style="font-size:13px">${esc(t.wie || "")}</td><td class="num muted" style="font-size:13px">${t.eind ? fmt(t.eind) : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}` : ""}</div>`; }).join("")}</div>` : wvs.length || vvs.length ? "" : `<div class="panel"><div class="empty"><b>Nog geen verslagen gedeeld</b>Zodra we een verslag met je delen, staat het hier.</div></div>`}`;
}
/* ---------- Pdf: meetstaat en dossier (documenten, foto's, werfverslagen) ---------- */
const pdfBaar = (d) => /pdf|image\/|google-apps\.(document|presentation|spreadsheet|drawing)/i.test(d.mime || "") || /\.(pdf|jpe?g|png|heic|webp)$/i.test(d.naam || "");
function laadScript(src, glob) {
  if (window[glob]) return Promise.resolve(window[glob]);
  return new Promise((res, rej) => { const el = document.createElement("script"); el.src = src; el.onload = () => res(window[glob]); el.onerror = () => rej(new Error("De pdf-module kon niet geladen worden. Probeer opnieuw.")); document.head.appendChild(el); });
}
const laadJsPdf = () => laadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", "jspdf").then(x => x.jsPDF);
const laadPdfLib = () => laadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js", "PDFLib");
async function logoPng() {
  try { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = "../logo-mark.svg"; }); const c = document.createElement("canvas"); c.width = 600; c.height = 181; c.getContext("2d").drawImage(img, 0, 0, 600, 181); return c.toDataURL("image/png"); } catch (e) { return null; }
}
const pdfTekst = (t) => String(t ?? "").replace(/→/g, "->").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[•·]/g, "-").replace(/[\u00a0\u202f]/g, " ").replace(/[^\x09\x0a\x0d\x20-\x7e\u00a0-\u00ff€]/g, "");
const projTitel = (p) => `${p.klant || ""}${p.naam && p.naam !== p.klant ? " - " + p.naam : ""}`;
function bewaarPdf(bytesOfBlob, naam) {
  const blob = bytesOfBlob instanceof Blob ? bytesOfBlob : new Blob([bytesOfBlob], { type: "application/pdf" });
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = naam.replace(/[\\/:*?"<>|]+/g, "-"); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
}
/* de meetstaat zoals de klant ze ziet (verkoopprijzen), per ruimte of per nummer */
async function msPdfDoc(p) {
  const jsPDF = await laadJsPdf(); const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, H = 297, M = 14, CW = W - 2 * M; let y = M; const logo = await logoPng();
  const ink = [29, 29, 31], muted = [134, 134, 139], line = [220, 220, 224], soft = [240, 240, 242];
  const rows = msRows(); const perRuimte = S.msRuimte !== false; const rk = (r) => (r.locatie || "").trim();
  const cols = [["Nr", 13, "l"], ["Omschrijving", 88, "l"], ["Hoev.", 22, "r"], ["Prijs", 22, "r"], ["Totaal", 24, "r"], ["Status", 13, "l"]];
  const xs = []; let x = M; cols.forEach(c => { xs.push(x); x += c[1]; });
  const datum = fmt(todayLocal());
  const header = () => { if (logo) doc.addImage(logo, "PNG", M, 10, 26, 7.8); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(pdfTekst(`${projTitel(p)} - Meetstaat - ${datum}`), W - M, 15, { align: "right" }); doc.setDrawColor(...line); doc.line(M, 20, W - M, 20); y = 26; };
  const colHead = () => { doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...muted); cols.forEach((c, i) => doc.text(c[0].toUpperCase(), c[2] === "r" ? xs[i] + c[1] - 1 : xs[i] + 1, y + 3, { align: c[2] === "r" ? "right" : "left" })); doc.setDrawColor(...line); doc.line(M, y + 4.5, W - M, y + 4.5); y += 6; };
  const need = (h, kop) => { if (y + h > H - 18) { doc.addPage(); header(); if (kop) colHead(); } };
  header();
  doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(...ink); doc.text("Meetstaat", M, y + 5); y += 9;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(pdfTekst(`${projTitel(p)}${p.adres ? " - " + p.adres : ""}${p.gemeente ? ", " + p.gemeente : ""}${p.nummer ? " - project " + p.nummer : ""}`), CW), M, y + 4); y += 10;
  const lots = [...new Set(rows.map(r => r.lot))];
  lots.forEach(lot => {
    let lr = rows.filter(r => r.lot === lot);
    if (perRuimte) lr = lr.slice().sort((a, b) => (rk(a) === "" ? 1 : 0) - (rk(b) === "" ? 1 : 0) || rk(a).localeCompare(rk(b), "nl", { sensitivity: "base" }) || (a.volgorde ?? 0) - (b.volgorde ?? 0));
    const sub = lr.reduce((t, r) => t + signed(r), 0);
    need(22); y += 3; doc.setFillColor(...soft); doc.roundedRect(M, y, CW, 8, 2, 2, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...ink); doc.text(pdfTekst(lotNaam(lot)), M + 3, y + 5.5); doc.text(pdfTekst(eur(sub)), W - M - 3, y + 5.5, { align: "right" }); y += 10; colHead();
    let kop = null;
    lr.forEach(r => {
      const k = perRuimte ? (rk(r) || "Zonder ruimte") : (r.groep || "");
      if (k && k !== kop) { kop = k; need(9, true); doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(pdfTekst(k).toUpperCase(), M + 1, y + 3.2); if (perRuimte) doc.text(pdfTekst(eur(lr.filter(z => (rk(z) || "Zonder ruimte") === k).reduce((t, z) => t + signed(z), 0))), W - M - 1, y + 3.2, { align: "right" }); y += 5; }
      const oms = doc.splitTextToSize(pdfTekst(r.omschrijving) + (r.locatie && !perRuimte ? "  (" + pdfTekst(r.locatie) + ")" : ""), cols[1][1] - 2); const h = Math.max(1, oms.length) * 3.9 + 2.2;
      need(h, true); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...ink);
      const waarden = [r.code || "", null, Number(r.hoeveelheid) ? nl(r.hoeveelheid, 2) + " " + (r.eenheid || "") : "", Number(r.prijs) ? eur(r.prijs) : "", Number(r.totaal) ? eur(signed(r)) : "", MS_STATUS[r.status] || ""];
      cols.forEach((c, i) => { if (i === 1) doc.text(oms, xs[i] + 1, y + 3.2); else doc.text(pdfTekst(waarden[i]), c[2] === "r" ? xs[i] + c[1] - 1 : xs[i] + 1, y + 3.2, { align: c[2] === "r" ? "right" : "left" }); });
      doc.setDrawColor(...line); doc.line(M, y + h, W - M, y + h); y += h;
    });
  });
  const contract = rows.filter(r => !isMw(r)).reduce((t, r) => t + Number(r.totaal), 0), mw = rows.filter(isMw).reduce((t, r) => t + signed(r), 0), btw = rows.reduce((t, r) => t + signed(r) * (Number(r.btw) || 0), 0);
  need(36); y += 6;
  [["Contract excl. btw", contract], ["Meer-/minwerk excl. btw", mw], ["Totaal excl. btw", contract + mw], [`Btw${p.btw_tarief ? " (" + p.btw_tarief + " %)" : ""}`, btw], ["Totaal incl. btw", contract + mw + btw]].forEach(([k, v]) => { const vet = /^Totaal/.test(k); doc.setFont("helvetica", vet ? "bold" : "normal"); doc.setFontSize(vet ? 10.5 : 9.5); doc.setTextColor(...ink); doc.text(pdfTekst(k), W - M - 72, y + 4); doc.text(pdfTekst(eur(v)), W - M - 1, y + 4, { align: "right" }); y += 6.2; });
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(...muted); doc.text("BROS - prijzen excl. btw, tenzij anders vermeld", M, H - 8); doc.text(`${i} / ${n}`, W - M, H - 8, { align: "right" }); }
  return doc.output("arraybuffer");
}
async function msPdf(p, knop) {
  const oud = knop ? knop.textContent : ""; if (knop) { knop.disabled = true; knop.textContent = "Pdf maken…"; }
  try { bewaarPdf(await msPdfDoc(p), `Meetstaat ${projTitel(p)} ${todayLocal()}.pdf`); toast("Pdf gedownload"); }
  catch (e) { toast("Pdf maken mislukt: " + (e.message || e), 6000); }
  finally { if (knop) { knop.disabled = false; knop.textContent = oud; } }
}
/* één gedeeld document ophalen via het Drive-script (controleert login en toegang) */
async function haalDocument(d) {
  if (!cfg.driveScriptUrl) throw new Error("Documenten ophalen is nog niet ingesteld bij BROS.");
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 120000);
  try {
    const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "bestand", id: d.id, token: S.session?.access_token || "" }), redirect: "follow", signal: ac.signal });
    const j = await r.json(); if (!j.ok) { const e = new Error(j.error || "Document niet beschikbaar"); e.overslaan = !!j.overslaan; throw e; }
    const bin = atob(j.b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { mime: j.mime, bytes: u8 };
  } finally { clearTimeout(tm); }
}
/* 1.71: een document openen via het Drive-script (enkel na login, de pdf komt rechtstreeks in je browser) in plaats van via een
   openbare Drive-link — zo werkt een doorgestuurde link niet. Andere bestandstypes (bv. een tekening in dwg) openen nog via de link. */
async function docOpenen(id, url) {
  const w = window.open("", "_blank");
  if (w) { try { w.document.title = "Document laden…"; w.document.body.innerHTML = '<p style="font:15px system-ui;margin:40px;color:#555">Document laden…</p>'; } catch (e) { } }
  try {
    const x = await haalDocument({ id }); const u = URL.createObjectURL(new Blob([x.bytes], { type: x.mime }));
    if (w) w.location = u; else location.href = u; setTimeout(() => URL.revokeObjectURL(u), 120000);
  } catch (e) {
    if (e.overslaan && url && url !== "#") { if (w) w.location = url; else window.open(url, "_blank", "noopener"); return; }
    if (w) w.close(); toast("Document niet beschikbaar: " + e.message, 6000);
  }
}
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[data-doc-open]"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); docOpenen(a.dataset.docOpen, a.getAttribute("href"));
});
async function dossierPdf(p, knop) {
  const K = S.dossier; if (!K) return;
  const docs = D().documenten.filter(d => d.project_id === p.id && K.sel.has(d.id)).sort((a, b) => (a.pad || "").localeCompare(b.pad || "") || a.naam.localeCompare(b.naam));
  const wvs = (D().werfverslagen || []).filter(w => w.project_id === p.id && K.wv.has(w.id)).sort((a, b) => (a.nr || 0) - (b.nr || 0));
  const stappen = (K.ms ? 1 : 0) + docs.length + wvs.length; if (!stappen) return;
  const zet = (t) => { if (knop) knop.textContent = t; }; if (knop) knop.disabled = true;
  try {
    const PDFLib = await laadPdfLib(); const uit = await PDFLib.PDFDocument.create(); const font = await uit.embedFont(PDFLib.StandardFonts.Helvetica);
    const inhoud = []; const fouten = []; let stap = 0;
    // voorblad
    const jsPDF = await laadJsPdf(); const vb = new jsPDF({ unit: "mm", format: "a4" }); const logo = await logoPng();
    const lijst = [...(K.ms ? ["Meetstaat"] : []), ...docs.map(d => (d.pad ? d.pad.replace(/\//g, " > ") + " > " : "") + d.naam), ...wvs.map(w => w.titel || "Werfverslag " + w.nr)];
    if (logo) vb.addImage(logo, "PNG", 14, 18, 40, 12);
    vb.setFont("helvetica", "bold"); vb.setFontSize(24); vb.setTextColor(29, 29, 31); vb.text("Dossier", 14, 52);
    vb.setFont("helvetica", "normal"); vb.setFontSize(12); vb.setTextColor(90, 90, 96); vb.text(vb.splitTextToSize(pdfTekst(`${projTitel(p)}${p.gemeente ? " - " + p.gemeente : ""}`), 182), 14, 61); vb.text(pdfTekst("Samengesteld op " + fmtLang(todayLocal())), 14, 68);
    vb.setFontSize(10); vb.setTextColor(29, 29, 31); let yy = 84; vb.setFont("helvetica", "bold"); vb.text("Inhoud", 14, yy); yy += 7; vb.setFont("helvetica", "normal");
    lijst.forEach((t, i) => { const ls = vb.splitTextToSize(pdfTekst(`${i + 1}.  ${t}`), 180); if (yy + ls.length * 5 > 280) { vb.addPage(); yy = 20; } vb.text(ls, 14, yy); yy += ls.length * 5 + 1; });
    const vbDoc = await PDFLib.PDFDocument.load(vb.output("arraybuffer")); (await uit.copyPages(vbDoc, vbDoc.getPageIndices())).forEach(pg => uit.addPage(pg));
    const voegPdfToe = async (bytes) => { const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }); (await uit.copyPages(src, src.getPageIndices())).forEach(pg => uit.addPage(pg)); };
    const voegBeeldToe = async (bytes, mime, titel) => {
      const img = mime === "image/png" ? await uit.embedPng(bytes) : await uit.embedJpg(bytes);
      const liggend = img.width > img.height; const [PW, PH] = liggend ? [841.89, 595.28] : [595.28, 841.89]; const m = 28, onder = 22;
      const sc = Math.min((PW - 2 * m) / img.width, (PH - 2 * m - onder) / img.height, 1.5); const w = img.width * sc, h = img.height * sc;
      const pg = uit.addPage([PW, PH]); pg.drawImage(img, { x: (PW - w) / 2, y: onder + m + (PH - 2 * m - onder - h) / 2, width: w, height: h });
      pg.drawText(pdfTekst(titel).slice(0, 120), { x: m, y: 16, size: 8, font, color: PDFLib.rgb(0.45, 0.45, 0.48) });
    };
    if (K.ms) { zet(`Meetstaat… (${++stap}/${stappen})`); await voegPdfToe(await msPdfDoc(p)); }
    for (const d of docs) {
      zet(`${d.naam.slice(0, 28)}… (${++stap}/${stappen})`);
      try { const f = await haalDocument(d); if (f.mime === "application/pdf") await voegPdfToe(f.bytes); else await voegBeeldToe(f.bytes, f.mime, d.naam); }
      catch (e) { fouten.push(d.naam + (e.overslaan ? " (bestandstype)" : "")); }
    }
    for (const w of wvs) {
      zet(`Werfverslag ${w.nr}… (${++stap}/${stappen})`);
      try { const r = await fetch(safeUrl(w.pdf_url)); if (!r.ok) throw new Error(); await voegPdfToe(new Uint8Array(await r.arrayBuffer())); }
      catch (e) { fouten.push(w.titel || "Werfverslag " + w.nr); }
    }
    zet("Pdf bewaren…");
    bewaarPdf(await uit.save(), `Dossier ${projTitel(p)} ${todayLocal()}.pdf`);
    toast(fouten.length ? `Pdf gedownload — niet opgenomen: ${fouten.join(", ")}` : "Pdf gedownload", fouten.length ? 9000 : 3500);
    S.dossier = null; render();
  } catch (e) { toast("Pdf maken mislukt: " + (e.message || e), 7000); if (knop) { knop.disabled = false; render(); } }
}
/* ---------- 1.87 (script 076): tevredenheidsvraag — als alle opleverpunten afgewerkt zijn ----------
   Drie vragen (algemeen, communicatie, afwerking) en een opmerking. Een tevreden klant (4 of 5) met een reviewlink in de
   instellingen krijgt daarna een knop om een Google-review te schrijven. "Later" verbergt de vraag 14 dagen op dit toestel. */
const tvLaterKey = (p) => "bros.klant.tv.later." + p.id;
function tvOpen(p) {
  if (VB.rol) return false;   // voorbeeldweergave van BROS: niets invullen
  const o = (D().nsOpl || []).find(x => x.project_id === p.id);
  if (!o || !(o.restpunten_af_op || o.definitief_opgeleverd_op)) return false;
  if ((D().tevr || []).some(t => t.project_id === p.id)) return false;
  try { const l = Number(localStorage.getItem(tvLaterKey(p)) || 0); if (l && Date.now() - l < 14 * 864e5) return false; } catch (e) { }
  return true;
}
function tvSterren(naam, label) {
  return `<div class="tv-vraag"><div class="tv-label">${label}</div><div class="tv-sterren" role="radiogroup" aria-label="${esc(label)}">${[5, 4, 3, 2, 1].map(n => `<label title="${n}/5"><input type="radio" name="${naam}" value="${n}"><span>★</span></label>`).join("")}</div></div>`;
}
function tvWelkom(p) {
  const bedankt = S.tvBedankt && S.tvBedankt.pid === p.id ? S.tvBedankt : null;
  if (bedankt) { const url = (D().inst || {}).review_url;
    return `<div class="panel tv-panel" style="margin-bottom:16px"><div class="panel-body"><h2 style="margin:0 0 6px">Dank je wel!</h2><p style="margin:0">Je antwoorden helpen ons om nog beter te worden.</p>${bedankt.totaal >= 4 && url ? `<p style="margin:14px 0 0">Wil je je ervaring ook met anderen delen? Een korte review betekent veel voor ons.</p><p style="margin:12px 0 0"><a class="btn primary" href="${esc(safeUrl(url))}" target="_blank" rel="noopener" data-tv="review" data-pid="${p.id}">Schrijf een review</a></p>` : ""}</div></div>`; }
  if (!tvOpen(p)) return "";
  return `<div class="panel tv-panel" style="margin-bottom:16px"><div class="panel-body"><h2 style="margin:0 0 4px">Hoe tevreden ben je?</h2><p class="muted" style="margin:0 0 12px">Alle punten van de oplevering zijn afgewerkt. Drie korte vragen — het duurt een halve minuut.</p>
    <form id="tv_form" data-pid="${p.id}">${tvSterren("totaal", "Algemeen")}${tvSterren("communicatie", "Communicatie met BROS")}${tvSterren("afwerking", "Afwerking van de werken")}
      <div class="tv-vraag" style="display:block"><label class="tv-label" for="tv_opm">Wil je nog iets kwijt? (optioneel)</label><textarea id="tv_opm" name="opmerking" rows="2" maxlength="2000" style="width:100%;margin-top:6px"></textarea></div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" type="submit">Versturen</button><button class="btn ghost" type="button" data-tv="later" data-pid="${p.id}">Later</button></div></form></div></div>`;
}
document.addEventListener("submit", async (e) => {
  const f = e.target; if (!f || f.id !== "tv_form") return; e.preventDefault();
  const v = (n) => { const x = f.querySelector(`input[name="${n}"]:checked`); return x ? Number(x.value) : 0; };
  if (!v("totaal")) { toast(tr("Kies minstens een score bij Algemeen."), 5000); return; }
  const knop = f.querySelector('button[type="submit"]'); knop.disabled = true;
  const pid = f.dataset.pid; const { error } = await sb.rpc("klant_tevredenheid_geef", { p_project: pid, p_totaal: v("totaal"), p_communicatie: v("communicatie"), p_afwerking: v("afwerking"), p_opmerking: (f.querySelector("#tv_opm").value || "").trim() });
  if (error) { knop.disabled = false; toast(tr("Niet verstuurd: ") + error.message, 6000); return; }
  (D().tevr = D().tevr || []).push({ project_id: pid, totaal: v("totaal") }); S.tvBedankt = { pid, totaal: v("totaal") }; render();
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-tv]"); if (!el) return;
  if (el.dataset.tv === "later") { try { localStorage.setItem(tvLaterKey({ id: el.dataset.pid }), String(Date.now())); } catch (x) { } render(); return; }
  sb.rpc("klant_tevredenheid_review", { p_project: el.dataset.pid }).then(() => { });
});
/* ---------- 1.66 (script 062): bankdossier voor een verbouwlening ----------
   Per factuur één pdf "voor de bank": de vorderingsstaat (wat deze factuur dekt per onderdeel, wat vroeger gefactureerd is, het
   cumulatief en wat nog rest, met de verklaring van de projectverantwoordelijke) gevolgd door de factuur-pdf zelf.
   Daarnaast het volledige dossier (overzicht + alle facturen) en een Excel met meetstaat, facturen en per post wat gefactureerd is. */
const bedrijfInfo = () => { const i = D().inst || {}; return { naam: i.bedrijf_naam || i.begunstigde || "BROS", adres: i.bedrijf_adres || "", btw: i.bedrijf_btw || "" }; };
const leadNaam = (p) => (D().team.find(t => t.id === p.lead) || {}).name || "";
const factStatus = (v) => v.status === "betaald" ? "Betaald" + (v.betaald_op ? " op " + fmt(v.betaald_op) : "") : deelsBetaald(v) ? "Deels betaald, nog " + eur(vordOpen(v)) + " te betalen" + (v.vervaldag ? " vóór " + fmt(v.vervaldag) : "") : "Te betalen" + (v.vervaldag ? " vóór " + fmt(v.vervaldag) : "");
function bankBasis(p) {
  const rows = msRows(); const vs = verstuurd(p); const K = vordKaart(vs, rows);
  const contract = rows.filter(r => !isMw(r)).reduce((t, r) => t + signed(r), 0), mw = rows.filter(isMw).reduce((t, r) => t + signed(r), 0);
  const btwTot = rows.reduce((t, r) => t + signed(r) * (Number(r.btw) || 0), 0);
  const calcs = vs.map(v => ({ v, c: vordCalc(v) }));
  const gef = calcs.reduce((t, x) => t + x.c.excl, 0), gefIncl = calcs.reduce((t, x) => t + x.c.incl, 0), betaald = calcs.reduce((t, x) => t + x.c.incl - vordOpen(x.v), 0);   // 1.86: ook deelbetalingen
  return { rows, vs, K, contract, mw, totaal: contract + mw, btwTot, calcs, gef, gefIncl, betaald, open: gefIncl - betaald };
}
/* gemeenschappelijke opmaak (jsPDF, A4, mm) */
async function bankDoc(titelRechts) {
  const jsPDF = await laadJsPdf(); const doc = new jsPDF({ unit: "mm", format: "a4", compress: true }); const logo = await logoPng();
  const T = { doc, W: 210, H: 297, M: 14, y: 26, ink: [29, 29, 31], muted: [120, 120, 126], line: [220, 220, 224], soft: [242, 242, 244] };
  T.CW = T.W - 2 * T.M;
  T.kop = () => { if (logo) doc.addImage(logo, "PNG", T.M, 10, 26, 7.8); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...T.muted); doc.text(pdfTekst(titelRechts), T.W - T.M, 15, { align: "right" }); doc.setDrawColor(...T.line); doc.line(T.M, 20, T.W - T.M, 20); T.y = 26; };
  T.nodig = (h, kop) => { if (T.y + h > T.H - 18) { doc.addPage(); T.kop(); if (kop) kop(); } };
  T.tekst = (t, x, opt = {}) => { doc.setFont("helvetica", opt.vet ? "bold" : "normal"); doc.setFontSize(opt.size || 9); doc.setTextColor(...(opt.kleur || T.ink)); doc.text(pdfTekst(t), x, opt.y ?? T.y, opt.align ? { align: opt.align } : undefined); };
  T.blok = (kolommen) => {   // twee of meer kolommen met label/waarde-lijnen
    const bw = T.CW / kolommen.length; let hMax = 0;
    kolommen.forEach((k, i) => { let yy = T.y; const x = T.M + i * bw; T.tekst(k.titel.toUpperCase(), x, { y: yy, size: 7.5, vet: true, kleur: T.muted }); yy += 4.5;
      k.lijnen.filter(l => l && l[1]).forEach(([lab, val]) => { const ls = doc.splitTextToSize(pdfTekst(val), bw - 30); T.tekst(lab, x, { y: yy, size: 8.5, kleur: T.muted }); doc.setFont("helvetica", "normal"); doc.setTextColor(...T.ink); doc.text(ls, x + 28, yy); yy += Math.max(1, ls.length) * 4.2; });
      hMax = Math.max(hMax, yy - T.y); });
    T.y += hMax + 3;
  };
  T.voet = (links) => { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...T.muted); doc.text(pdfTekst(links), T.M, T.H - 8); doc.text(`${i} / ${n}`, T.W - T.M, T.H - 8, { align: "right" }); } };
  T.kop(); return T;
}
const partijen = (p) => { const b = bedrijfInfo(); const lead = leadNaam(p);
  return [{ titel: "Opdrachtgever", lijnen: [["Naam", p.klant || ""], ["Werfadres", [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ")], ["Project", [p.nummer, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ")]] },
          { titel: "Aannemer / ontwerper", lijnen: [["Naam", b.naam], ["Adres", b.adres], ["Btw-nummer", b.btw], ["Verantwoordelijke", lead]] }]; };
/* de vorderingsstaat bij één factuur, als losse pdf (ArrayBuffer) */
async function vorderingsstaatPdf(p, v, B) {
  const idx = B.vs.indexOf(v); const c = vordCalc(v); const scope = B.rows.filter(r => isMw(r) === (v.soort === "meerwerk") && Number(r.totaal));
  const T = await bankDoc(`${projTitel(p)} - Vorderingsstaat ${factNaam(v)}`); const { doc } = T;
  T.tekst("Vorderingsstaat", T.M, { y: T.y + 5, size: 20, vet: true }); T.y += 11;
  T.tekst(`bij ${factNaam(v)} van ${fmtLang(v.datum)} - vorderingsstaat ${idx + 1} van ${B.vs.length} - toestand van de meetstaat op ${fmt(todayLocal())}`, T.M, { size: 10.5, kleur: T.muted }); T.y += 8;
  T.blok(partijen(p));
  T.blok([{ titel: "Factuur", lijnen: [["Nummer", v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr)], ["Datum", fmt(v.datum)], ["Soort", VORD_SOORT[v.soort] || v.soort], ["Omschrijving", v.omschrijving || ""]] },
          { titel: "Bedrag", lijnen: [["Excl. btw", eur(c.excl)], ["Btw", eur(c.btw)], ["Incl. btw", eur(c.incl)], ["Status", factStatus(v)], ["Mededeling", v.mededeling || ""]] }]);
  // tabel per onderdeel (lot): basis, vorige facturen, deze factuur, cumulatief, rest
  const cols = [["Onderdeel", 54, "l"], ["Basis", 24, "r"], ["Vorige facturen", 26, "r"], ["Deze factuur", 26, "r"], ["Cumulatief", 28, "r"], ["Rest", 24, "r"]];
  const xs = []; let x = T.M; cols.forEach(k => { xs.push(x); x += k[1]; });
  const kop = () => { doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...T.muted); cols.forEach((k, i) => doc.text(k[0].toUpperCase(), k[2] === "r" ? xs[i] + k[1] - 1 : xs[i] + 1, T.y + 3, { align: k[2] === "r" ? "right" : "left" })); doc.setDrawColor(...T.line); doc.line(T.M, T.y + 4.5, T.W - T.M, T.y + 4.5); T.y += 6.5; };
  const vorige = B.vs.slice(0, idx);
  const som = (items, f) => items.reduce((t, r) => t + f(r), 0);
  const zelfde = (w) => (w.soort === "meerwerk") === (v.soort === "meerwerk");
  const cellen = (items, extra) => { const basis = som(items, r => signed(r)); const vor = som(items, r => vorige.reduce((t, w) => t + B.K.bedragC(w, r), 0)) + (extra ? extra.vor : 0); const deze = som(items, r => B.K.bedragC(v, r)) + (extra ? extra.deze : 0); const cum = vor + deze;
    const pc = (a) => basis ? pct2(a / basis) : ""; return { basis, waarden: [[eur(basis), ""], [eur(vor), pc(vor)], [eur(deze), pc(deze)], [eur(cum), pc(cum)], [eur(basis - cum), ""]], deze }; };
  const lijn = (label, items, opt = {}) => { const cc = cellen(items, opt.extra); if (opt.alleenAls && Math.abs(cc.deze) < 0.005) return;
    const ls = doc.splitTextToSize(pdfTekst(label), cols[0][1] - (opt.inspring ? 6 : 2)); const h = Math.max(ls.length * 3.8, 7.6) + 1.6; T.nodig(h, kop);
    if (opt.tot) { doc.setFillColor(...T.soft); doc.rect(T.M, T.y - 0.5, T.CW, h, "F"); }
    doc.setFont("helvetica", opt.vet || opt.tot ? "bold" : "normal"); doc.setFontSize(opt.inspring ? 7.8 : 8.5); doc.setTextColor(...T.ink); doc.text(ls, xs[0] + (opt.inspring ? 5 : 1), T.y + 3);
    cc.waarden.forEach(([e, pc], i) => { const k = cols[i + 1]; doc.setFont("helvetica", (opt.vet || opt.tot || i === 2) ? "bold" : "normal"); doc.setFontSize(opt.inspring ? 7.8 : 8.5); doc.setTextColor(...T.ink); doc.text(pdfTekst(e), xs[i + 1] + k[1] - 1, T.y + 3, { align: "right" }); if (pc) { doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...T.muted); doc.text(pdfTekst(pc), xs[i + 1] + k[1] - 1, T.y + 6.6, { align: "right" }); } });
    doc.setDrawColor(...T.line); doc.line(T.M, T.y + h - 0.5, T.W - T.M, T.y + h - 0.5); T.y += h; };
  T.nodig(20); T.tekst(v.soort === "meerwerk" ? "Meer- en minwerk per onderdeel" : "Aanneming per onderdeel", T.M, { size: 11, vet: true, y: T.y + 4 }); T.y += 8; kop();
  const lots = [...new Set(scope.map(r => r.lot))];
  lots.forEach(l => { const lr = scope.filter(r => r.lot === l); lijn(lotNaam(l), lr, { vet: true });
    lr.forEach(r => lijn(`${r.code ? r.code + "  " : ""}${r.omschrijving}${r.locatie ? " (" + r.locatie + ")" : ""}`, [r], { inspring: true })); });   // 1.81.1: altijd alle posten onder hun lot (basis, vorige, deze factuur, cumulatief, rest)
  const rest = { vor: vorige.filter(zelfde).reduce((t, w) => t + B.K.restC(w), 0), deze: B.K.restC(v) };
  if (Math.abs(rest.vor) > 0.005 || Math.abs(rest.deze) > 0.005) lijn("Niet over de onderdelen verdeeld", [], { extra: rest });
  lijn(v.soort === "meerwerk" ? "Totaal meer-/minwerk" : "Totaal aanneming (contract)", scope, { tot: true, extra: rest });
  // samenvatting over het hele project
  const gefTot = B.vs.slice(0, idx + 1).reduce((t, w) => t + vordCalc(w).excl, 0);
  T.nodig(34); T.y += 5;
  [["Totaal aanneming incl. meer-/minwerk (excl. btw)", eur(B.totaal)], ["Gefactureerd tot en met deze factuur (excl. btw)", `${eur(gefTot)}  (${B.totaal ? pct2(gefTot / B.totaal) : "-"})`], ["Nog te factureren (excl. btw)", eur(B.totaal - gefTot)]]
    .forEach(([k, w], i) => { T.tekst(k, T.M + 60, { size: 9.5, vet: i === 1 }); T.tekst(w, T.W - T.M, { size: 9.5, vet: i === 1, align: "right" }); T.y += 5.5; });
  // verklaring
  const b = bedrijfInfo(); const lead = leadNaam(p);
  const verkl = v.soort === "voorschot"
    ? `${b.naam} verklaart dat deze factuur een voorschot is bij de start van de werken, zoals voorzien in de overeenkomst. Ze heeft geen betrekking op reeds uitgevoerde werken.`
    : `${b.naam} verklaart dat de werken waarop deze vorderingsstaat betrekking heeft, uitgevoerd zijn zoals hierboven gefactureerd. Tot en met deze factuur is ${B.totaal ? pct2(gefTot / B.totaal) : "-"} van de aanneming (incl. meer- en minwerk) gefactureerd.`;
  const ondert = `Opgemaakt op ${fmtLang(todayLocal())}${lead ? ` door ${lead}, projectverantwoordelijke,` : ""} namens ${b.naam}.`;
  const vl = doc.splitTextToSize(pdfTekst(verkl), T.CW - 8); const hV = vl.length * 4.3 + 15; T.nodig(hV + 4); T.y += 3;
  doc.setDrawColor(...T.line); doc.setFillColor(...T.soft); doc.roundedRect(T.M, T.y, T.CW, hV, 2, 2, "FD");
  T.tekst("VERKLARING", T.M + 4, { y: T.y + 5, size: 7.5, vet: true, kleur: T.muted }); doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...T.ink); doc.text(vl, T.M + 4, T.y + 10);
  T.tekst(ondert, T.M + 4, { y: T.y + 10 + vl.length * 4.3 + 1, size: 8.5, kleur: T.muted }); T.y += hV + 4;
  T.nodig(10); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...T.muted);
  doc.text(doc.splitTextToSize(pdfTekst("Bedragen in euro, excl. btw tenzij anders vermeld. Basis = de waarde van het onderdeel volgens de meetstaat. Een factuur met een vast bedrag wordt evenredig over de onderdelen verdeeld. " + (factuurDoc(v) ? "De factuur zelf volgt na deze vorderingsstaat." : "De factuur-pdf zit niet in het portaal: vraag ze aan BROS.")), T.CW), T.M, T.y + 3);
  T.voet(`${b.naam} - vorderingsstaat bij ${factNaam(v)} - opgemaakt via het klantenportaal op ${fmt(todayLocal())}`);
  return doc.output("arraybuffer");
}
/* het overzicht vooraan in het volledige dossier */
async function bankOverzichtPdf(p, B) {
  const T = await bankDoc(`${projTitel(p)} - Bankdossier`); const { doc } = T;
  T.tekst("Bankdossier", T.M, { y: T.y + 5, size: 22, vet: true }); T.y += 11;
  T.tekst(`Facturen en vorderingsstaten van de verbouwing - toestand op ${fmtLang(todayLocal())}`, T.M, { size: 10.5, kleur: T.muted }); T.y += 8;
  T.blok(partijen(p));
  const kern = [["Aanneming volgens contract", B.contract], ["Meer- en minwerk", B.mw], ["Totaal aanneming", B.totaal], ["Btw", B.btwTot], ["Totaal incl. btw", B.totaal + B.btwTot]];
  T.tekst("Kerncijfers", T.M, { size: 11, vet: true, y: T.y + 4 }); T.y += 8;
  kern.forEach(([k, w], i) => { T.tekst(k, T.M, { size: 9.5, vet: i === 2 || i === 4 }); T.tekst(eur(w), T.M + 95, { size: 9.5, vet: i === 2 || i === 4, align: "right" }); T.y += 5.2; });
  T.y += 2;
  [["Gefactureerd (excl. btw)", `${eur(B.gef)}  (${B.totaal ? pct2(B.gef / B.totaal) : "-"})`], ["Gefactureerd (incl. btw)", eur(B.gefIncl)], ["Betaald", eur(B.betaald)], ["Nog te betalen", eur(B.open)], ["Nog te factureren (excl. btw)", eur(B.totaal - B.gef)]]
    .forEach(([k, w]) => { T.tekst(k, T.M, { size: 9.5 }); T.tekst(w, T.M + 95, { size: 9.5, align: "right" }); T.y += 5.2; });
  T.y += 4; T.nodig(24); T.tekst("Facturen", T.M, { size: 11, vet: true, y: T.y + 4 }); T.y += 8;
  const cols = [["Factuur", 30, "l"], ["Datum", 20, "l"], ["Omschrijving", 46, "l"], ["Excl. btw", 24, "r"], ["Incl. btw", 24, "r"], ["Status", 38, "l"]];
  const xs = []; let x = T.M; cols.forEach(k => { xs.push(x); x += k[1]; });
  const kop = () => { doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...T.muted); cols.forEach((k, i) => doc.text(k[0].toUpperCase(), k[2] === "r" ? xs[i] + k[1] - 1 : xs[i] + 1, T.y + 3, { align: k[2] === "r" ? "right" : "left" })); doc.setDrawColor(...T.line); doc.line(T.M, T.y + 4.5, T.W - T.M, T.y + 4.5); T.y += 6.5; };
  kop();
  B.calcs.forEach(({ v, c }) => { const oms = doc.splitTextToSize(pdfTekst(v.omschrijving || VORD_SOORT[v.soort] || ""), cols[2][1] - 2); const h = Math.max(1, oms.length) * 3.9 + 2.4; T.nodig(h, kop);
    const w = [v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr), fmt(v.datum), null, eur(c.excl), eur(c.incl), factStatus(v)];
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...T.ink);
    cols.forEach((k, i) => { if (i === 2) doc.text(oms, xs[i] + 1, T.y + 3.2); else doc.text(pdfTekst(w[i]), k[2] === "r" ? xs[i] + k[1] - 1 : xs[i] + 1, T.y + 3.2, { align: k[2] === "r" ? "right" : "left" }); });
    doc.setDrawColor(...T.line); doc.line(T.M, T.y + h, T.W - T.M, T.y + h); T.y += h; });
  T.nodig(12); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...T.ink); doc.text("Totaal", xs[0] + 1, T.y + 4); doc.text(pdfTekst(eur(B.gef)), xs[3] + cols[3][1] - 1, T.y + 4, { align: "right" }); doc.text(pdfTekst(eur(B.gefIncl)), xs[4] + cols[4][1] - 1, T.y + 4, { align: "right" }); T.y += 10;
  T.nodig(20); T.tekst("Inhoud van dit dossier", T.M, { size: 11, vet: true, y: T.y + 4 }); T.y += 8;
  B.vs.forEach((v, i) => { T.nodig(6); T.tekst(`${i + 1}.  Vorderingsstaat en ${factNaam(v)} (${fmt(v.datum)})${factuurDoc(v) ? "" : " - factuur-pdf niet in het portaal"}`, T.M, { size: 9 }); T.y += 5; });
  const b = bedrijfInfo(); T.voet(`${b.naam} - bankdossier - opgemaakt via het klantenportaal op ${fmt(todayLocal())}`);
  return doc.output("arraybuffer");
}
/* pdf samenstellen: stukken (ArrayBuffer of { factuur: v }) achter elkaar; een ontbrekende factuur-pdf wordt gemeld, niet fataal */
async function bankSamenstellen(stukken, naam, knop) {
  const oud = knop ? knop.textContent : ""; const zet = (t) => { if (knop) knop.textContent = t; }; if (knop) knop.disabled = true;
  const fouten = [];
  try {
    const PDFLib = await laadPdfLib(); const uit = await PDFLib.PDFDocument.create();
    const voeg = async (bytes) => { const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }); (await uit.copyPages(src, src.getPageIndices())).forEach(pg => uit.addPage(pg)); };
    let i = 0;
    for (const st of stukken) {
      i++; if (st && st.factuur) { const v = st.factuur; const d = factuurDoc(v); zet(`Factuur ${v.factuurnummer || v.nr}… (${i}/${stukken.length})`);
        if (!d) { fouten.push(factNaam(v) + " (geen pdf in het portaal)"); continue; }
        try { const f = await haalDocument(d); if (f.mime !== "application/pdf") throw new Error("geen pdf"); await voeg(f.bytes); } catch (e) { fouten.push(factNaam(v)); }
      } else { zet(`Pdf maken… (${i}/${stukken.length})`); await voeg(await st); }
    }
    zet("Pdf bewaren…"); bewaarPdf(await uit.save(), naam);
    toast(fouten.length ? `Pdf gedownload — niet opgenomen: ${fouten.join(", ")}` : "Pdf gedownload", fouten.length ? 9000 : 3500);
  } catch (e) { toast("Pdf maken mislukt: " + (e.message || e), 7000); }
  finally { if (knop) { knop.disabled = false; knop.textContent = oud; } }
}
function bankFactuurPdf(p, vid, knop) {
  const B = bankBasis(p); const v = B.vs.find(x => x.id === vid); if (!v) return;
  return bankSamenstellen([vorderingsstaatPdf(p, v, B), { factuur: v }], `Voor de bank - ${factNaam(v)} - ${projTitel(p)}.pdf`, knop);
}
function bankDossierPdf(p, knop) {
  const B = bankBasis(p); if (!B.vs.length) return;
  const stukken = [bankOverzichtPdf(p, B)]; B.vs.forEach(v => { stukken.push(vorderingsstaatPdf(p, v, B)); stukken.push({ factuur: v }); });
  return bankSamenstellen(stukken, `Bankdossier ${projTitel(p)} ${todayLocal()}.pdf`, knop);
}
const laadXlsx = () => laadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js", "XLSX");
async function bankExcel(p, knop) {
  const oud = knop ? knop.textContent : ""; if (knop) { knop.disabled = true; knop.textContent = "Excel maken…"; }
  try {
    const XLSX = await laadXlsx(); const B = bankBasis(p); const b = bedrijfInfo(); const r2x = (n) => Math.round(Number(n || 0) * 100) / 100;
    const wb = XLSX.utils.book_new();
    const ov = [["Bankdossier", projTitel(p)], ["Toestand op", fmt(todayLocal())], [], ["Opdrachtgever", p.klant || ""], ["Werfadres", [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ")], ["Project", [p.nummer, p.naam].filter(Boolean).join(" · ")],
      ["Aannemer / ontwerper", b.naam], ["Adres", b.adres], ["Btw-nummer", b.btw], ["Projectverantwoordelijke", leadNaam(p)], [],
      ["Aanneming volgens contract (excl. btw)", r2x(B.contract)], ["Meer- en minwerk (excl. btw)", r2x(B.mw)], ["Totaal aanneming (excl. btw)", r2x(B.totaal)], ["Btw", r2x(B.btwTot)], ["Totaal incl. btw", r2x(B.totaal + B.btwTot)], [],
      ["Gefactureerd (excl. btw)", r2x(B.gef)], ["Gefactureerd (incl. btw)", r2x(B.gefIncl)], ["Betaald", r2x(B.betaald)], ["Nog te betalen", r2x(B.open)], ["Nog te factureren (excl. btw)", r2x(B.totaal - B.gef)]];
    const ws1 = XLSX.utils.aoa_to_sheet(ov); ws1["!cols"] = [{ wch: 38 }, { wch: 48 }]; XLSX.utils.book_append_sheet(wb, ws1, "Overzicht");
    const fk = [["Factuur", "Datum", "Soort", "Omschrijving", "Excl. btw", "Btw", "Incl. btw", "Status", "Betaald op", "Vervaldag", "Mededeling", "Pdf in portaal"]].concat(B.calcs.map(({ v, c }) => [v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr), v.datum || "", VORD_SOORT[v.soort] || v.soort, v.omschrijving || "", r2x(c.excl), r2x(c.btw), r2x(c.incl), v.status === "betaald" ? "Betaald" : "Te betalen", v.betaald_op || "", v.vervaldag || "", v.mededeling || "", factuurDoc(v) ? "ja" : "nee"]));
    const ws2 = XLSX.utils.aoa_to_sheet(fk); ws2["!cols"] = [{ wch: 14 }, { wch: 11 }, { wch: 16 }, { wch: 36 }, { wch: 12 }, { wch: 11 }, { wch: 12 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 22 }, { wch: 8 }]; XLSX.utils.book_append_sheet(wb, ws2, "Facturen");
    const fl = B.vs.map(v => v.factuurnummer || (v.nr === 0 ? "voorschot" : "#" + v.nr));
    const ms = [["Lot", "Nr", "Omschrijving", "Locatie", "Hoeveelheid", "Eenheid", "Prijs", "Totaal excl. btw", "Status"].concat(fl.map(f => "Factuur " + f), ["Gefactureerd", "Gefactureerd %", "Rest"])]
      .concat(B.rows.filter(r => Number(r.totaal)).map(r => { const per = B.vs.map(v => r2x(B.K.bedragC(v, r))); const cum = per.reduce((t, a) => t + a, 0); const tot = signed(r);
        return [lotNaam(r.lot), r.code || "", r.omschrijving || "", r.locatie || "", Number(r.hoeveelheid) || 0, r.eenheid || "", Number(r.prijs) || 0, r2x(tot), MS_STATUS[r.status] || r.status].concat(per, [r2x(cum), tot ? Math.round(cum / tot * 10000) / 100 : 0, r2x(tot - cum)]); }));
    if (B.vs.some(v => Math.abs(B.K.restC(v)) > 0.005)) { const per = B.vs.map(v => r2x(B.K.restC(v))); ms.push(["", "", "Niet over de onderdelen verdeeld", "", "", "", "", 0, ""].concat(per, [r2x(per.reduce((t, a) => t + a, 0)), "", ""])); }
    const ws3 = XLSX.utils.aoa_to_sheet(ms); ws3["!cols"] = [{ wch: 26 }, { wch: 8 }, { wch: 48 }, { wch: 16 }, { wch: 10 }, { wch: 7 }, { wch: 10 }, { wch: 13 }, { wch: 10 }].concat(fl.map(() => ({ wch: 13 })), [{ wch: 13 }, { wch: 9 }, { wch: 12 }]);
    XLSX.utils.book_append_sheet(wb, ws3, "Meetstaat en facturatie");
    const lots = [...new Set(B.rows.map(r => r.lot))];
    const pl = [["Onderdeel", "Contract / meerwerk", "Basis"].concat(fl, ["Cumulatief", "Rest"])];
    ["contract", "meerwerk"].forEach(soort => lots.forEach(l => { const lr = B.rows.filter(r => r.lot === l && isMw(r) === (soort === "meerwerk") && Number(r.totaal)); if (!lr.length) return;
      const basis = lr.reduce((t, r) => t + signed(r), 0); const per = B.vs.map(v => r2x(lr.reduce((t, r) => t + B.K.bedragC(v, r), 0))); const cum = per.reduce((t, a) => t + a, 0);
      pl.push([lotNaam(l), soort === "meerwerk" ? "meer-/minwerk" : "contract", r2x(basis)].concat(per, [r2x(cum), r2x(basis - cum)])); }));
    if (B.vs.some(v => Math.abs(B.K.restC(v)) > 0.005)) { const per = B.vs.map(v => r2x(B.K.restC(v))); pl.push(["Niet over de onderdelen verdeeld", "", 0].concat(per, [r2x(per.reduce((t, a) => t + a, 0)), ""])); }
    const ws4 = XLSX.utils.aoa_to_sheet(pl); ws4["!cols"] = [{ wch: 30 }, { wch: 14 }, { wch: 12 }].concat(fl.map(() => ({ wch: 13 })), [{ wch: 13 }, { wch: 12 }]); XLSX.utils.book_append_sheet(wb, ws4, "Per onderdeel");
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `Bankdossier ${projTitel(p)} ${todayLocal()}.xlsx`.replace(/[\\/:*?"<>|]+/g, "-"); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
    toast("Excel gedownload");
  } catch (e) { toast("Excel maken mislukt: " + (e.message || e), 6000); }
  finally { if (knop) { knop.disabled = false; knop.textContent = oud; } }
}
/* ---------- AI-assistent: vragen over het eigen dossier ---------- */
const assistentAan = (p) => !!(D().assistent && D().assistent.actief !== false && p && p.assistent !== false);
function vVragen(p) {
  const msgs = (D().chat || []).filter(m => m.project_id === p.id); const cfg = D().assistent || {};
  return `<h1 style="margin-bottom:6px">Vragen</h1><p class="muted" style="margin-bottom:16px">${esc(cfg.begroeting || "Vraag gerust iets over je project. Een medewerker van BROS kijkt mee.")}</p>
    <div class="panel"><div class="chat" id="chat">${msgs.length ? msgs.map(m => `<div class="msg ${m.rol}"><div class="bubble">${nt(m.tekst)}</div><div class="when">${m.rol === "assistent" ? "Assistent · " : m.rol === "bros" ? `<span>BROS</span>${m.afzender ? " · " + nt(m.afzender) : ""} · ` : ""}${fmtLang(m.created_at.slice(0, 10))} ${m.created_at.slice(11, 16)}</div></div>`).join("") : `<div class="muted" style="padding:20px;text-align:center">Nog geen vragen gesteld. Bijvoorbeeld: <i>wanneer start de uitvoering?</i>, <i>hoeveel is er al gefactureerd?</i>, <i>welke documenten staan er klaar?</i></div>`}${S.chatBezig ? `<div class="msg assistent"><div class="bubble muted">…</div></div>` : ""}</div>
      <form class="chat-form" id="chatForm"><input name="vraag" placeholder="Stel je vraag over dit project…" autocomplete="off" maxlength="1500" ${S.chatBezig ? "disabled" : ""} required><button class="btn primary" type="submit" ${S.chatBezig ? "disabled" : ""}>Vragen</button></form>
      <p class="muted" style="font-size:12px;padding:0 18px 14px;margin:0">Antwoorden worden automatisch opgesteld op basis van je dossier en kunnen een vergissing bevatten; bij twijfel geldt wat BROS je bevestigt. Vragen die actie vragen, komen bij het team terecht.</p></div>`;
}
async function vraagStellen(p, vraag) {
  S.chatBezig = true; D().chat.push({ id: "tmp" + Date.now(), project_id: p.id, rol: "klant", tekst: vraag, created_at: new Date().toISOString() }); render();
  try {
    const r = await fetch(cfg.supabaseUrl + "/functions/v1/" + ((D().assistent && D().assistent.functie) || "assistent"), { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.supabaseAnonKey, Authorization: "Bearer " + (S.session?.access_token || "") }, body: JSON.stringify({ project_id: p.id, vraag, taal: TAAL }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || ("fout " + r.status));
    D().chat.push({ id: "tmp" + Date.now(), project_id: p.id, rol: "assistent", tekst: j.antwoord || "", created_at: new Date().toISOString() });
    if (j.voorstel) toast("Je vraag is doorgegeven aan het team van BROS.", 4000);
  } catch (e) {
    const fn = (D().assistent && D().assistent.functie) || "assistent";
    const msg = /failed to fetch|load failed|networkerror/i.test(String(e.message || e)) ? "de assistent is niet bereikbaar — functie '" + fn + "' niet gevonden of geen internet" : (e.message || e);
    D().chat.push({ id: "tmp" + Date.now(), project_id: p.id, rol: "assistent", tekst: tr("Sorry, dat lukte niet (" + msg + "). Probeer het straks opnieuw of mail BROS."), created_at: new Date().toISOString() });
  }
  S.chatBezig = false; render(); const c = $("#chat"); if (c) c.scrollTop = c.scrollHeight; const inp = $("#chatForm input"); if (inp) inp.focus();
}
function vDocumenten(p) {
  const docs = D().documenten.filter(d => d.project_id === p.id).sort((a, b) => (a.pad || "").localeCompare(b.pad || "") || (b.gewijzigd || "").localeCompare(a.gewijzigd || ""));
  const ext = (n) => (n.match(/\.([a-z0-9]{2,5})$/i) || [, "doc"])[1].toUpperCase();
  const size = (b) => !b ? "" : b > 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.round(b / 1e3) + " kB";
  const groups = [...new Set(docs.map(d => d.pad || ""))];
  const K = S.dossier; const wvs = (D().werfverslagen || []).filter(w => w.project_id === p.id && w.pdf_url);
  const kies = (d) => K ? (pdfBaar(d) ? `<input type="checkbox" class="dos-chk" data-dos="${d.id}" ${K.sel.has(d.id) ? "checked" : ""} aria-label="Opnemen in de pdf">` : `<span class="dos-chk muted" title="Dit bestandstype kan niet in een pdf">—</span>`) : "";
  const docRij = (d) => K ? `<label class="doc">${kies(d)}<span class="ic">${esc(ext(d.naam))}</span><span><div class="nm">${nt(d.naam)}</div><small>${d.gewijzigd ? fmt(d.gewijzigd) : ""}${d.grootte ? " · " + size(d.grootte) : ""}${pdfBaar(d) ? "" : " · kan niet in een pdf"}</small></span></label>` : `<a class="doc" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener" data-doc-open="${esc(d.id)}"><span class="ic">${esc(ext(d.naam))}</span><span><div class="nm">${nt(d.naam)}</div><small>${d.gewijzigd ? fmt(d.gewijzigd) : ""}${d.grootte ? " · " + size(d.grootte) : ""}</small></span></a>`;
  const nKeuze = K ? K.sel.size + (K.ms ? 1 : 0) + K.wv.size : 0;
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><h1 style="margin-bottom:6px">Documenten</h1>${(docs.length || msRows().length) ? (K ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="dos-alles">${docs.filter(pdfBaar).every(d => K.sel.has(d.id)) ? "Niets" : "Alles"} selecteren</button><button class="btn sm" data-act="dos-stop">Annuleren</button><button class="btn sm primary" data-act="dos-maak" ${nKeuze ? "" : "disabled"}>Pdf downloaden (${nKeuze})</button></div>` : `<button class="btn sm" data-act="dos-start" title="Kies documenten, foto's, de meetstaat en werfverslagen en bundel ze in één pdf">⤓ Pdf maken</button>`) : ""}</div><p class="muted" style="margin-bottom:16px">${K ? "Vink aan wat in je pdf moet. Plannen en documenten komen er volledig in, foto's en renders elk op een eigen pagina." : "Plannen, presentaties en documenten die we met je delen — altijd de laatste versie."}</p>
    ${K ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h3>Ook opnemen</h3></div><div class="panel-body" style="padding-top:4px;padding-bottom:4px">${msRows().length ? `<label class="doc"><input type="checkbox" class="dos-chk" data-dosms="1" ${K.ms ? "checked" : ""}><span class="ic">€</span><span><div class="nm">Meetstaat</div><small>met de afgesproken prijzen, ${S.msRuimte !== false ? "per ruimte" : "per nummer"}</small></span></label>` : ""}${wvs.map(w => `<label class="doc"><input type="checkbox" class="dos-chk" data-doswv="${w.id}" ${K.wv.has(w.id) ? "checked" : ""}><span class="ic">PDF</span><span><div class="nm">${(w.titel ? nt(w.titel) : esc("Werfverslag " + w.nr))}</div><small>werfverslag · ${fmt(w.datum)}</small></span></label>`).join("")}</div></div>` : ""}
    ${docs.length ? `<div class="stack">${groups.map(g => `<div class="panel"><div class="panel-head"><h3>${esc(g.replace(/\//g, " › ") || "Algemeen")}</h3></div><div class="panel-body" style="padding-top:4px;padding-bottom:4px">${docs.filter(d => (d.pad || "") === g).map(docRij).join("")}</div></div>`).join("")}</div>` : `<div class="panel"><div class="empty"><b>Nog geen documenten gedeeld</b>Zodra we plannen of documenten voor je klaarzetten, verschijnen ze hier.</div></div>`}`;
}

function vTeam() {
  const team = D().team.slice().sort((a, b) => a.name.localeCompare(b.name));
  return `<h1 style="margin-bottom:6px">Wie is wie</h1><p class="muted" style="margin-bottom:16px">Het team dat aan je project werkt.</p>
    ${team.length ? `<div class="team">${team.map(t => `<div class="card">${t.foto_url ? `<img class="foto" src="${esc(safeUrl(t.foto_url))}" alt="${esc(t.name)}">` : `<div class="nofoto" style="background:${esc(t.color || "#2A4DD0")}">${esc(t.initials)}</div>`}<div class="body"><h3>${esc(t.name)}</h3><div class="fn">${nt(t.functie || "BROS")}</div><div class="bio">${nt(t.bio || "")}</div></div></div>`).join("")}</div>` : `<div class="panel"><div class="empty">Binnenkort stellen we het team hier aan je voor.</div></div>`}`;
}

/* ---------- login / wachtwoord ---------- */
function renderLogin() {
  $("#app").innerHTML = `<div class="login"><div class="card">
    <div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div>
    <h1>Inloggen</h1><p>Volg je project: meetstaat, facturen, planning en documenten.</p>
    <form id="loginForm"><div class="field"><label for="email">E-mailadres</label><input id="email" type="email" required autocomplete="username" placeholder="naam@voorbeeld.be"></div>
    <div class="field"><label for="password">Wachtwoord</label><input id="password" type="password" required autocomplete="current-password"></div>
    <button class="btn primary" type="submit" id="loginBtn" style="width:100%;justify-content:center">Inloggen</button></form>
    <div class="msg${loginNotice ? " err" : ""}" id="loginMsg">${esc(loginNotice)}</div>
    <p style="margin:14px 0 0;font-size:13px"><button class="btn ghost sm" type="button" id="loginForgot">Wachtwoord vergeten of nog geen wachtwoord?</button></p></div></div>`;
  $("#loginForgot").onclick = async () => {
    loginNotice = ""; const email = $("#email").value.trim(); const m = $("#loginMsg"); m.className = "msg"; m.textContent = "";
    if (!email) { m.className = "msg err"; m.textContent = "Vul eerst je e-mailadres in."; $("#email").focus(); return; }
    $("#loginForgot").disabled = true;
    let error = null;
    if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "reset", email }), redirect: "follow" }); const j = await r.json(); if (!j.ok) error = { message: j.error || "onbekende fout" }; } catch (e) { error = e; } }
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
  const email = S.session?.user?.email || "";
  $("#app").innerHTML = `<div class="login"><div class="card">
    <div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Klantenportaal</span></div>
    <h1>Kies een wachtwoord</h1><p>Welkom${email ? ", " + esc(email) : ""}. Kies een wachtwoord waarmee je voortaan inlogt.</p>
    <form id="pwForm"><div class="field"><label for="pw1">Nieuw wachtwoord</label><input id="pw1" type="password" required minlength="8" autocomplete="new-password" placeholder="minstens 8 tekens"></div>
      <div class="field"><label for="pw2">Nog eens, ter controle</label><input id="pw2" type="password" required minlength="8" autocomplete="new-password"></div>
      <button class="btn primary" type="submit" id="pwBtn" style="width:100%;justify-content:center">Opslaan en binnengaan</button></form>
    <div class="msg" id="pwMsg"></div></div></div>`;
  $("#pw1").focus();
  $("#pwForm").onsubmit = async (e) => {
    e.preventDefault(); const m = $("#pwMsg"); m.className = "msg"; m.textContent = ""; const a = $("#pw1").value, b = $("#pw2").value;
    if (a.length < 8) { m.className = "msg err"; m.textContent = "Kies minstens 8 tekens."; return; }
    if (a !== b) { m.className = "msg err"; m.textContent = "De twee wachtwoorden zijn niet gelijk."; return; }
    $("#pwBtn").disabled = true;
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; $("#pwBtn").disabled = false; return; }
    history.replaceState(null, "", location.pathname); S.setPassword = false; S.passwordForced = false; start();
  };
}

/* ---------- vuurwerk bij het eerste bezoek ---------- */
function vuurwerk(naam, kop) {
  const fx = $("#fx"); if (!fx || !fx.querySelector("canvas")) return; const cv = fx.querySelector("canvas"), ctx = cv.getContext("2d"); $("#fxTxt").innerHTML = kop ? `${esc(kop)}<small>Je akkoord is vastgelegd. We gaan ermee aan de slag.</small>` : `Welkom${naam ? ", " + esc(naam) : ""}!<small>Fijn dat je er bent. Dit is jouw plek om je project te volgen.</small>`;
  fx.classList.add("show"); cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; ctx.scale(devicePixelRatio, devicePixelRatio);
  const parts = []; const kleuren = ["#2A4DD0", "#E2A84C", "#2E7D4F", "#D0413A", "#8A4BC7", "#0F7C8C"];
  const knal = (x, y) => { const k = kleuren[Math.floor(Math.random() * kleuren.length)]; for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 60 + Math.random() * 40, k }); } };
  let t = 0; const timer = setInterval(() => { knal(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.15 + Math.random() * 0.5)); if (++t > 7) clearInterval(timer); }, 450);
  const loop = () => { ctx.clearRect(0, 0, innerWidth, innerHeight); for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; p.vy *= 0.985; p.life--; ctx.globalAlpha = Math.max(0, p.life / 80); ctx.fillStyle = p.k; ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill(); }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1); if (fx.classList.contains("show")) requestAnimationFrame(loop); };
  loop(); setTimeout(() => { fx.classList.remove("show"); ctx.clearRect(0, 0, innerWidth, innerHeight); }, 5400);
  fx.onclick = () => { fx.classList.remove("show"); clearInterval(timer); };
}

/* ---------- gebeurtenissen ---------- */
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-tab],[data-act]"); if (!el) return;
  if (el.dataset.tab) { S.tab = el.dataset.tab; S.dossier = null; render(); }
  if (el.dataset.act === "commissie") { S.cmPagina = !S.cmPagina; render(); window.scrollTo({ top: 0 }); return; }   // 1.91
  if (el.dataset.act === "logout") { try { localStorage.removeItem("bros.klant.taal"); } catch (x) { } sb.auth.signOut().then(() => location.reload()); }
  if (el.dataset.act === "afs-ics" && window.BROS_AGENDA) { const a = (D().afspraken || []).find(x => String(x.id) === el.dataset.id); if (a) BROS_AGENDA.download(a, afsOpties(a)); }   // afspraak → eigen agenda (script 041)
  if (el.dataset.act === "aanf-pdf") { aanfPdf(el.dataset.path); return; }   // 1.49
  if (el.dataset.act === "betaal") { const zelfde = S.betaal === el.dataset.id && !el.dataset.ga; S.betaal = zelfde ? null : el.dataset.id; if (el.dataset.ga) S.tab = el.dataset.ga; render(!el.dataset.ga); if (S.betaal) setTimeout(() => document.getElementById("betaal_" + S.betaal)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); return; }
  if (el.dataset.act === "kopieer") { const t = el.dataset.v || ""; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Gekopieerd: " + t)).catch(() => toast(t, 6000)); return; }
  if (el.dataset.act === "gk-nee") { const box = $("#gk_nee_" + el.dataset.id); box.hidden = !box.hidden; if (!box.hidden) box.querySelector("textarea").focus(); }
  if (el.dataset.act === "gk-toon") { S.gkOpen = S.gkOpen === el.dataset.id ? null : el.dataset.id; render(); }
  if (el.dataset.act === "note-toggle") { S.noteOpen = S.noteOpen === el.dataset.id ? null : el.dataset.id; render(); }
  if (el.dataset.act === "ms-pdf") { const p = D().projecten.find(x => x.id === S.project); if (p) msPdf(p, el); return; }
  if (el.dataset.act === "bank-pdf") { const p = D().projecten.find(x => x.id === S.project); if (p) bankFactuurPdf(p, el.dataset.id, el); return; }   // 1.66: bankdossier
  if (el.dataset.act === "bank-dossier") { const p = D().projecten.find(x => x.id === S.project); if (p) bankDossierPdf(p, el); return; }
  if (el.dataset.act === "bank-excel") { const p = D().projecten.find(x => x.id === S.project); if (p) bankExcel(p, el); return; }
  if (el.dataset.act === "dos-start") { const p = D().projecten.find(x => x.id === S.project); S.dossier = { sel: new Set(D().documenten.filter(d => d.project_id === p.id && pdfBaar(d)).map(d => d.id)), ms: msRows().length > 0, wv: new Set() }; render(); return; }
  if (el.dataset.act === "dos-stop") { S.dossier = null; render(); return; }
  if (el.dataset.act === "dos-alles") { const p = D().projecten.find(x => x.id === S.project); const alle = D().documenten.filter(d => d.project_id === p.id && pdfBaar(d)); const aan = !alle.every(d => S.dossier.sel.has(d.id)); S.dossier.sel = new Set(aan ? alle.map(d => d.id) : []); render(); return; }
  if (el.dataset.act === "dos-maak") { const p = D().projecten.find(x => x.id === S.project); if (p) dossierPdf(p, el); return; }
  if (el.dataset.act === "ms-ruimte") { S.msRuimte = el.dataset.on === "1"; try { localStorage.setItem("bros.klant.msRuimte", S.msRuimte ? "1" : "0"); } catch (x) { } render(); }
  if (el.dataset.act === "ov-pdf") { ovPdf(el.dataset.id); return; }
  if (el.dataset.act === "ov-code") { ovCode(el.dataset.id); return; }
  if (el.dataset.act === "ov-nee") { S.ov = S.ov || {}; ovBewaarInvoer(el.dataset.id); S.ov[el.dataset.id].nee = !S.ov[el.dataset.id].nee; render(true); return; }
  if (el.dataset.act === "vl-toggle") { S.vlOpen = S.vlOpen || {}; S.vlOpen[el.dataset.key] = !S.vlOpen[el.dataset.key]; const y = window.scrollY; render(); window.scrollTo({ top: y }); }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "chatForm") { e.preventDefault(); const v = e.target.vraag.value.trim(); if (!v || S.chatBezig) return; vraagStellen(P(), v); return; }
  const ptf = e.target.closest("form.pt-form"); if (ptf) { e.preventDefault(); if (!S.gkBezig) ptBeslis(ptf.dataset.ov, ptf); return; }   // 1.84: productietekening
  const ovf = e.target.closest("form.ov-form"); if (ovf) { e.preventDefault(); if (!S.gkBezig) ovBeslis(ovf.dataset.ov, (e.submitter?.dataset.beslissing || "akkoord") === "akkoord", ovf); return; }
  const form = e.target.closest("form.gk-form"); if (!form) return; e.preventDefault();
  const id = form.dataset.gk; const beslissing = e.submitter?.dataset.beslissing || "akkoord"; const naam = form.querySelector('[name="naam"]').value.trim();
  const m = form.querySelector(".msg");
  if (!naam) { m.className = "msg err"; m.textContent = "Vul je naam in."; return; }
  if (beslissing === "akkoord") { if (!form.querySelector('[name="ok"]').checked) { m.className = "msg err"; m.textContent = "Vink aan dat je akkoord gaat."; return; } gkBeslis(id, true, naam, "", form); }
  else { const opm = form.querySelector('[name="opmerking"]').value.trim(); if (!opm) { m.className = "msg err"; m.textContent = "Schrijf kort wat je wil aanpassen of vragen."; return; } gkBeslis(id, false, naam, opm, form); }
});
document.addEventListener("change", async (e) => {
  if (S.dossier && e.target.classList && e.target.classList.contains("dos-chk")) {
    const t = e.target, K = S.dossier;
    if (t.dataset.dos) K.sel[t.checked ? "add" : "delete"](t.dataset.dos);
    else if (t.dataset.doswv) K.wv[t.checked ? "add" : "delete"](t.dataset.doswv);
    else if (t.dataset.dosms) K.ms = t.checked;
    const n = K.sel.size + K.wv.size + (K.ms ? 1 : 0); const b = document.querySelector('[data-act="dos-maak"]'); if (b) { b.textContent = `Pdf downloaden (${n})`; b.disabled = !n; }
    return;
  }
  if (e.target.id === "projSel") { S.project = e.target.value; S.dossier = null; S.betaal = null; render(); }
  if (e.target.id === "weekmail") { const aan = e.target.checked; e.target.disabled = true; const { error } = await sb.rpc("klant_weekmail", { p_aan: aan });
    e.target.disabled = false; if (error) { e.target.checked = !aan; toast("Dat lukte niet: " + error.message); return; } D().ik.forEach(x => x.weekmail = aan); toast(aan ? "Je krijgt elke maandag een korte samenvatting." : "Je krijgt geen wekelijkse samenvatting meer."); }
  if (e.target.dataset.mijntaak) { const id = e.target.dataset.mijntaak, klaar = e.target.checked; e.target.disabled = true;
    const { error } = await sb.rpc("klant_taak_klaar", { p_id: id, p_klaar: klaar });
    if (error) { toast("Dat lukte niet: " + error.message); e.target.checked = !klaar; e.target.disabled = false; return; }
    D().mijnTaken.forEach(t => { if (t.id === id) t.status = klaar ? "done" : "todo"; }); D().notitieTaken.forEach(t => { if (t.id === id) t.status = klaar ? "done" : "todo"; }); render(); toast(klaar ? "Afgevinkt — bedankt!" : "Weer open gezet"); }
});

/* ---------- klantenportaal fase 2 (script 035): keuzes, meerwerk aanvragen, werfpunten melden ---------- */
const kzVanProject = (p) => (D().keuzes || []).filter(k => k.project_id === p.id).sort((a, b) => (a.ruimte || "").localeCompare(b.ruimte || "", "nl") || (a.volgorde || 0) - (b.volgorde || 0));
const kzOptiesVan = (k) => (D().keuzeOpties || []).filter(o => o.keuze_id === k.id).sort((a, b) => (a.volgorde || 0) - (b.volgorde || 0));
const mwVanProject = (p) => (D().mwAanvragen || []).filter(a => a.project_id === p.id).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
const wpVanProject = (p) => (D().werfpunten || []).filter(v => v.project_id === p.id).sort((a, b) => (b.nr || 0) - (a.nr || 0));
const werfTab = (p) => p.status === "lopend" || p.status === "voorlopig" || p.status === "afgerond" || wpVanProject(p).length > 0 || (D().werfFotos || []).some(f => f.project_id === p.id);
const kzBtw = (p) => (p.btw_tarief == null || p.btw_tarief === "" ? 6 : Number(p.btw_tarief) || 0) / 100;   // 0 % (btw verlegd) blijft 0 %
const kzMeer = (o, p) => { const m = Number(o.meerprijs) || 0; if (!m) return `<span class="muted">inbegrepen</span>`; return `<b>${m > 0 ? "+ " : "− "}${eur(Math.abs(m))}</b> <span class="muted">excl. btw · ${eur(Math.abs(m) * (1 + kzBtw(p)))} incl.</span>`; };
const fotoUrl = (u) => { const base = String(cfg.supabaseUrl || "").replace(/\/+$/, ""); return base && String(u || "").startsWith(base + "/storage/v1/object/public/werf/") ? String(u) : ""; };   // enkel foto's uit de eigen opslag
const fotoStrip = (fotos, h = 56) => (fotos || []).filter(f => fotoUrl(f.url)).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${fotos.filter(f => fotoUrl(f.url)).map(f => `<a href="${esc(fotoUrl(f.url))}" target="_blank" rel="noopener"><img src="${esc(fotoUrl(f.url))}" alt="" loading="lazy" style="width:${h}px;height:${h}px;object-fit:cover;border-radius:8px;display:block"></a>`).join("")}</div>` : "";

function vKeuzes(p) {
  const ks = kzVanProject(p); const groepen = {}; ks.forEach(k => (groepen[k.ruimte || ""] = groepen[k.ruimte || ""] || []).push(k));
  const naam = D().ik[0]?.naam || S.me?.name || ""; const vandaag = todayLocal();
  const kaart = (k) => { const os = kzOptiesVan(k); const gekozen = os.find(o => o.id === k.gekozen_optie); const open = k.status === "open"; const laat = open && k.deadline && k.deadline < vandaag;
    return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h2 style="font-size:18px">${nt(k.onderwerp)}</h2><div class="muted" style="font-size:13px">${open ? (k.deadline ? `<span style="${laat ? "color:var(--crit)" : ""}">Graag kiezen vóór ${fmtLang(k.deadline)}</span>` : "Wacht op je keuze") : k.status === "gekozen" ? `Gekozen op ${fmtLang((k.gekozen_op || "").slice(0, 10))} — BROS bevestigt je keuze` : k.status === "bevestigd" ? `Gekozen op ${fmtLang((k.gekozen_op || "").slice(0, 10))} · bevestigd door BROS` : "Vervallen"}</div></div>
        <span class="pill ${open ? "open" : k.status === "vervallen" ? "grijs" : "akkoord"}">${open ? "Te kiezen" : k.status === "vervallen" ? "Vervallen" : "Gekozen"}</span></div>
      ${k.toelichting ? `<div class="panel-body" style="white-space:pre-line;font-size:14px">${nt(k.toelichting)}</div>` : ""}
      <form class="kz-form panel-body" data-kz="${k.id}" style="${k.toelichting ? "border-top:1px solid var(--line)" : ""}">
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">${os.map(o => { const isG = gekozen && gekozen.id === o.id;
          return `<label class="kz-optie ${isG ? "gekozen" : ""} ${!open && !isG ? "dim" : ""}" style="display:block;border:2px solid ${isG ? "var(--ok)" : "var(--line)"};border-radius:14px;overflow:hidden;cursor:${open ? "pointer" : "default"};background:var(--surface)">
            ${(o.fotos || [])[0] && fotoUrl(o.fotos[0].url) ? `<img src="${esc(fotoUrl(o.fotos[0].url))}" alt="" loading="lazy" style="width:100%;height:160px;object-fit:cover;display:block">` : ""}
            <div style="padding:10px 12px">${open ? `<input type="radio" name="optie" value="${o.id}" style="margin-right:6px">` : isG ? "✓ " : ""}<b>${nt(o.naam)}</b>
              <div style="font-size:13px;margin-top:2px">${kzMeer(o, p)}</div>
              ${o.omschrijving ? `<div class="muted" style="font-size:13px;margin-top:4px">${nt(o.omschrijving)}</div>` : ""}
              ${o.leverancier || o.referentie ? `<div class="muted" style="font-size:12px;margin-top:4px">${nt([o.leverancier, o.referentie].filter(Boolean).join(" · "))}</div>` : ""}
              ${o.link ? `<div style="font-size:12px;margin-top:4px"><a href="${esc(safeUrl(o.link))}" target="_blank" rel="noopener">Meer info ↗</a></div>` : ""}
              ${(o.fotos || []).length > 1 ? fotoStrip(o.fotos.slice(1), 44) : ""}</div></label>`; }).join("")}</div>
        ${open ? `<div class="kp-form" style="margin-top:14px;max-width:560px"><label class="field">Je naam<input name="naam" value="${esc(naam)}" autocomplete="name"></label>
          <label class="field">Opmerking (optioneel)<input name="opmerking" placeholder="bv. graag in mat zwart als dat kan"></label>
          <label class="check"><input type="checkbox" name="ok"> <span>Ik kies de aangeduide optie${os.some(o => Number(o.meerprijs)) ? " en ga akkoord met de vermelde meer- of minprijs (die wordt meerwerk in je meetstaat)" : ""}.</span></label>
          <div class="gk-actions"><button class="btn primary" type="submit">Keuze bevestigen</button></div><div class="msg"></div></div>`
        : gekozen && k.gekozen_opmerking ? `<p class="muted" style="font-size:13px;margin:10px 0 0">Je opmerking: “${nt(k.gekozen_opmerking)}”</p>` : ""}
      </form></div>`; };
  return `<h1 style="margin-bottom:6px">Keuzes</h1><p class="muted" style="margin-bottom:16px">Materialen en afwerkingen die je zelf kiest. Kies per onderwerp één optie en bevestig met je naam. Een meer- of minprijs komt automatisch in je meetstaat. Twijfel je? Stel je vraag aan je aanspreekpunt.</p>
    ${ks.length ? Object.keys(groepen).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b, "nl")).map(r => `${r ? `<h3 style="margin:18px 0 10px">${esc(r)}</h3>` : ""}${groepen[r].map(kaart).join("")}`).join("") : `<div class="panel"><div class="empty"><b>Geen keuzes</b>Zodra BROS je iets laat kiezen, verschijnt het hier.</div></div>`}`;
}

function vMeerwerk(p) {
  const lijst = mwVanProject(p); const st = { ingediend: ["Ontvangen", "open"], in_behandeling: ["In behandeling", "open"], voorstel: ["Voorstel klaar", "akkoord"], geweigerd: ["Niet mogelijk", "grijs"], ingetrokken: ["Ingetrokken", "grijs"] };
  return `<div class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>Iets extra nodig?</h2><div class="muted" style="font-size:13px">Vraag hier een meerwerk aan: beschrijf wat je wil (eventueel met foto's). BROS maakt er een prijsvoorstel van dat je hierboven goedkeurt.</div></div>${S.mwNieuw ? "" : `<button class="btn primary sm" data-act="mw-nieuw">Meerwerk aanvragen</button>`}</div>
    ${S.mwNieuw ? `<form id="mwForm" class="panel-body kp-form" style="border-top:1px solid var(--line);max-width:620px">
      <label class="field">Wat wil je extra? (korte titel)<input name="titel" maxlength="160" required placeholder="bv. Extra stopcontact in de garage"></label>
      <label class="field">Omschrijving<textarea name="omschrijving" rows="3" maxlength="4000" placeholder="Zo concreet mogelijk: waar, hoeveel, welke uitvoering …"></textarea></label>
      <label class="field">Ruimte (optioneel)<input name="ruimte" maxlength="120"></label>
      <label class="field">Foto's (optioneel, max. 6)<input type="file" name="fotos" accept="image/*" multiple></label>
      <div class="gk-actions"><button class="btn primary" type="submit">Aanvraag versturen</button><button class="btn" type="button" data-act="mw-nieuw">Annuleren</button></div><div class="msg"></div></form>` : ""}
    ${lijst.length ? `<div class="tw"><table class="t"><tbody>${lijst.map(a => { const [lbl, cls] = st[a.status] || [a.status, "grijs"]; const g = a.goedkeuring_id && D().goedkeuringen.find(x => x.id === a.goedkeuring_id);
      return `<tr><td><b>${nt(a.titel)}</b>${a.ruimte ? ` <span class="muted">· ${nt(a.ruimte)}</span>` : ""}<div class="muted" style="font-size:12px">aangevraagd op ${fmt(a.created_at)}</div>${a.omschrijving ? `<div style="font-size:13px;white-space:pre-line;margin-top:4px">${nt(a.omschrijving)}</div>` : ""}${fotoStrip(a.fotos, 44)}
        ${a.antwoord ? `<div style="margin-top:8px;padding:8px 10px;background:var(--surface-2);border-radius:8px;font-size:13px;white-space:pre-line"><b>BROS:</b> ${nt(a.antwoord)}</div>` : ""}</td>
        <td style="white-space:nowrap"><span class="pill ${cls}">${esc(lbl)}</span>${g ? `<div style="margin-top:6px"><button class="btn sm" data-act="gk-toon" data-id="${g.id}">Voorstel bekijken</button></div>` : ""}${a.status === "ingediend" || a.status === "in_behandeling" ? `<div style="margin-top:6px"><button class="btn ghost sm" data-act="mw-intrek" data-id="${a.id}">Intrekken</button></div>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` : ""}</div>`;
}

const WP_STATUS = (v) => v.te_beoordelen && v.status === "open" ? ["Ontvangen — BROS bekijkt het", "open"] : ({ open: ["In behandeling", "open"], opgelost: ["Opgelost — wordt nagekeken", "akkoord"], gecontroleerd: ["Afgewerkt", "akkoord"], vervallen: ["Vervallen", "grijs"] })[v.status] || [v.status, "grijs"];
function vWerf(p) {
  const ps = wpVanProject(p); const ruimtes = [...new Set(ps.map(v => v.ruimte).filter(Boolean))].sort();
  const groep = (titel, lijst) => lijst.length ? `<h3 style="margin:18px 0 10px">${titel} <span class="muted" style="font-weight:400">${lijst.length}</span></h3><div class="stack">${lijst.map(v => { const [lbl, cls] = WP_STATUS(v);
    return `<div class="panel"><div class="panel-body"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>${(v.titel ? nt(v.titel) : "Werfpunt")}</b> <span class="muted num" style="font-size:12px">V-${String(v.nr || 0).padStart(3, "0")}</span>${v.door_klant ? ` <span class="pill grijs" style="font-size:11px">door jou gemeld</span>` : ""}<div class="muted" style="font-size:13px">${esc([v.ruimte, "gemeld " + fmt(v.created_at)].filter(Boolean).join(" · "))}${v.deadline && v.status === "open" && !v.te_beoordelen ? ` · op te lossen tegen ${fmt(v.deadline)}` : ""}</div></div><span class="pill ${cls}">${esc(lbl)}</span></div>
      ${v.omschrijving ? `<div style="font-size:14px;white-space:pre-line;margin-top:6px">${nt(v.omschrijving)}</div>` : ""}${fotoStrip(v.fotos)}
      ${v.bros_antwoord ? `<div style="margin-top:8px;padding:8px 10px;background:var(--blue-soft);border-left:3px solid var(--blue);border-radius:8px;font-size:13px;white-space:pre-line"><b>BROS:</b> ${nt(v.bros_antwoord)}</div>` : ""}
      ${(v.opgelost_fotos || []).length ? `<div class="muted" style="font-size:12px;margin-top:8px">Na de herstelling${v.opgelost_op ? " (" + fmt(v.opgelost_op) + ")" : ""}:</div>${fotoStrip(v.opgelost_fotos)}` : ""}</div></div>`; }).join("")}</div>` : "";
  return vVoortgang(p) + `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><div><h1 style="margin-bottom:6px;${(D().werfFotos || []).some(f => f.project_id === p.id) ? "font-size:24px" : ""}">${(D().werfFotos || []).some(f => f.project_id === p.id) ? "Werfpunten" : "Werf"}</h1><p class="muted" style="margin-bottom:16px">Zie je iets dat niet in orde is, of bij de oplevering iets dat nog moet gebeuren? Meld het hier met een foto: BROS bekijkt het en zorgt dat de juiste vakman het oplost. Je volgt hier de status.</p></div>${S.wpNieuw ? "" : `<button class="btn primary" data-act="wp-nieuw">Punt melden</button>`}</div>
    ${S.wpNieuw ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Nieuw punt</h2></div><form id="wpForm" class="panel-body kp-form" style="max-width:620px">
      <label class="field">Wat is er? (korte titel)<input name="titel" maxlength="160" required placeholder="bv. Kras in het parket bij de voordeur"></label>
      <label class="field">Omschrijving (optioneel)<textarea name="omschrijving" rows="3" maxlength="4000"></textarea></label>
      <label class="field">Ruimte<input name="ruimte" maxlength="120" list="wp_ruimtes" placeholder="bv. Living"><datalist id="wp_ruimtes">${ruimtes.map(r => `<option value="${esc(r)}">`).join("")}</datalist></label>
      <label class="field">Foto's (max. 6)<input type="file" name="fotos" accept="image/*" multiple capture="environment"></label>
      <div class="gk-actions"><button class="btn primary" type="submit">Punt versturen</button><button class="btn" type="button" data-act="wp-nieuw">Annuleren</button></div><div class="msg"></div></form></div>` : ""}
    ${ps.length ? groep("Ontvangen", ps.filter(v => v.te_beoordelen && v.status === "open")) + groep("In behandeling", ps.filter(v => !v.te_beoordelen && v.status === "open")) + groep("Opgelost", ps.filter(v => v.status === "opgelost")) + groep("Afgewerkt", ps.filter(v => v.status === "gecontroleerd")) + groep("Vervallen", ps.filter(v => v.status === "vervallen"))
      : `<div class="panel"><div class="empty"><b>Nog niets gemeld</b>Hier volg je de punten die je zelf meldt. De punten die BROS tijdens een werfbezoek noteert, vind je in de werfverslagen onder Verslagen.</div></div>`}`;
}

/* ---------- klantenportaal fase 3 (script 036): voortgang per week en woningdossier ---------- */
const maandag = (d) => { const s = String(d || ""); const x = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T12:00:00") : new Date(s); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
function vVoortgang(p) {
  const fotos = (D().werfFotos || []).filter(f => f.project_id === p.id && fotoUrl(f.url)).sort((a, b) => (b.genomen_op || "").localeCompare(a.genomen_op || ""));
  const teksten = (D().werfUpdates || []).filter(u => u.project_id === p.id);
  if (!fotos.length && !teksten.length) return "";
  const weken = [...new Set(fotos.map(f => maandag(f.genomen_op)).concat(teksten.map(u => u.week)))].sort().reverse();
  const toon = S.vgAlle ? weken : weken.slice(0, 4);
  return `<h1 style="margin-bottom:6px">Voortgang</h1><p class="muted" style="margin-bottom:16px">Zo vorderen de werken: foto's van de werf en een korte stand van zaken, per week.</p>
    ${toon.map(w => { const fs = fotos.filter(f => maandag(f.genomen_op) === w); const u = teksten.find(x => x.week === w);
      return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h2 style="font-size:17px">Week van ${fmtLang(w)}</h2><span class="muted" style="font-size:13px">${fs.length ? fs.length + " foto" + (fs.length === 1 ? "" : "'s") : ""}</span></div>
        ${u ? `<div class="panel-body" style="white-space:pre-line;font-size:15px">${nt(u.tekst)}</div>` : ""}
        ${fs.length ? `<div class="panel-body vg-grid" style="${u ? "border-top:1px solid var(--line)" : ""}">${fs.map(f => `<a href="${esc(fotoUrl(f.url))}" target="_blank" rel="noopener" data-nt title="${esc(f.bijschrift || "")}"><img src="${esc(fotoUrl(f.url))}" alt="${esc(f.bijschrift || (TAAL === "en" ? "Site photo" : "Werffoto"))}" loading="lazy"></a>`).join("")}</div>` : ""}</div>`; }).join("")}
    ${weken.length > toon.length || S.vgAlle ? `<p style="margin:-4px 0 22px"><button class="btn sm" data-act="vg-alle">${S.vgAlle ? "Enkel de laatste weken" : `Alle ${weken.length} weken tonen`}</button></p>` : ""}`;
}
const wdVanProject = (p) => (D().woningdossier || []).filter(r => r.project_id === p.id).sort((a, b) => (a.ruimte || "").localeCompare(b.ruimte || "", "nl") || (a.volgorde || 0) - (b.volgorde || 0));
function vWoning(p) {
  const rows = wdVanProject(p); const groepen = {}; rows.forEach(r => (groepen[r.ruimte || ""] = groepen[r.ruimte || ""] || []).push(r));
  const doc = (id) => id ? D().documenten.find(d => d.id === id) : null; const vandaag = todayLocal();
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><div><h1 style="margin-bottom:6px">Woningdossier</h1><p class="muted" style="margin-bottom:16px">Alles wat in je woning zit: materialen, kleuren, leveranciers, garanties en onderhoud. Bewaar het goed — handig bij een herstelling of als je later iets wil bijbestellen.</p></div><button class="btn sm" data-act="wd-print">Afdrukken</button></div>
    ${Object.keys(groepen).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b, "nl")).map(r => `<div class="panel wd-blok" style="margin-bottom:16px"><div class="panel-head"><h2 style="font-size:17px">${esc(r || "Algemeen")}</h2></div><div class="tw"><table class="t"><thead><tr><th>Onderdeel</th><th>Materiaal / product</th><th>Kleur / afwerking</th><th>Leverancier</th><th>Garantie</th><th>Onderhoud</th></tr></thead><tbody>
      ${groepen[r].map(x => { const d = doc(x.document_id); return `<tr><td><b>${nt(x.onderdeel || "—")}</b></td><td>${nt(x.materiaal || "")}${x.referentie ? `<div class="muted" style="font-size:12px">ref. ${nt(x.referentie)}</div>` : ""}${d ? `<div style="font-size:12px"><a href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener" data-doc-open="${esc(d.id)}">${nt(d.naam)}</a></div>` : ""}</td><td>${nt(x.kleur || "")}</td><td>${nt(x.leverancier || "")}</td><td class="num" style="${x.garantie_tot && x.garantie_tot < vandaag ? "color:var(--muted)" : ""}">${x.garantie_tot ? "tot " + fmt(x.garantie_tot) : ""}</td><td style="font-size:13px;white-space:pre-line">${nt(x.onderhoud || "")}</td></tr>`; }).join("")}</tbody></table></div></div>`).join("")}`;
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]"); if (!el || !S.ready) return;
  if (el.dataset.act === "vg-alle") { S.vgAlle = !S.vgAlle; render(true); }
  if (el.dataset.act === "wd-print") window.print();
});

/* foto's van de klant: verkleinen in de browser (max. 1600 px, jpeg) en uploaden in <project>/klant/ */
async function klantFoto(pid, file) {
  let img = null;
  if (window.createImageBitmap) img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!img) img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Deze foto kan niet gelezen worden.")); i.src = URL.createObjectURL(file); });
  const s = Math.min(1, 1600 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82));
  const path = `${pid}/klant/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from("werf").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("Foto uploaden mislukte: " + error.message);
  return { path, url: sb.storage.from("werf").getPublicUrl(path).data.publicUrl, w: c.width, h: c.height };
}
/* BROS verwittigen (mail naar de projectverantwoordelijke via het Drive-script); mislukt dit, dan ziet BROS het toch in het Planbord */
function klantMelding(soort, id) { if (!cfg.driveScriptUrl) return; fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "klantmelding", soort, id, token: S.session?.access_token || "" }), redirect: "follow" }).catch(() => { }); }
async function fotosUit(form, p, msg) {
  const files = [...(form.querySelector('input[type="file"]')?.files || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name)).slice(0, 6); const out = [];
  for (let i = 0; i < files.length; i++) { msg.textContent = `Foto ${i + 1}/${files.length} uploaden…`; out.push(await klantFoto(p.id, files[i])); }
  return out;
}
document.addEventListener("submit", async (e) => {
  const f = e.target; const p = S.ready ? P() : null; if (!p) return;
  if (f.classList && f.classList.contains("kz-form")) {
    e.preventDefault(); const m = f.querySelector(".msg"); const k = (D().keuzes || []).find(x => x.id === f.dataset.kz); if (!k || !m) return;
    const optie = f.querySelector('input[name="optie"]:checked')?.value; const naam = f.querySelector('[name="naam"]').value.trim();
    if (!optie) { m.className = "msg err"; m.textContent = "Duid eerst een optie aan."; return; }
    if (naam.length < 2) { m.className = "msg err"; m.textContent = "Vul je naam in."; return; }
    if (!f.querySelector('[name="ok"]').checked) { m.className = "msg err"; m.textContent = "Vink aan dat je deze optie kiest."; return; }
    f.querySelectorAll("button").forEach(b => b.disabled = true); m.className = "msg"; m.textContent = "Even geduld…"; S.gkBezig = true;
    try {
      const gezien = (D().keuzeOpties || []).find(o => o.id === optie);   // de prijs die de klant zag: wijzigde ze intussen, dan weigert de databank
      const { error } = await sb.rpc("klant_keuze_maken", { p_keuze: k.id, p_optie: optie, p_naam: naam, p_opmerking: f.querySelector('[name="opmerking"]').value.trim(), p_meerprijs: gezien ? Number(gezien.meerprijs) || 0 : null });
      if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; f.querySelectorAll("button").forEach(b => b.disabled = false); if (/prijs/.test(error.message)) { try { await loadAll(true); render(true); } catch (x) { } } return; }
      klantMelding("keuze", k.id); try { await loadAll(true); } catch (x) { } render(true); toast("Bedankt — je keuze is doorgegeven aan BROS.", 5000);
    } finally { S.gkBezig = false; }
    return;
  }
  if (f.id === "mwForm" || f.id === "wpForm") {
    e.preventDefault(); const m = f.querySelector(".msg"); const titel = f.titel.value.trim();
    if (titel.length < 3) { m.className = "msg err"; m.textContent = "Geef een korte titel (minstens 3 tekens)."; return; }
    f.querySelectorAll("button").forEach(b => b.disabled = true); m.className = "msg"; m.textContent = "Even geduld…"; S.gkBezig = true;
    try {
      const fotos = await fotosUit(f, p, m);
      const args = { p_project: p.id, p_titel: titel, p_omschrijving: f.omschrijving.value.trim(), p_ruimte: f.ruimte.value.trim(), p_fotos: fotos };
      const { data, error } = await sb.rpc(f.id === "mwForm" ? "klant_meerwerk_aanvragen" : "klant_werfpunt_melden", args);
      if (error) throw new Error(error.message);
      klantMelding(f.id === "mwForm" ? "meerwerk" : "werfpunt", f.id === "mwForm" ? data?.id : data);
      if (f.id === "mwForm") S.mwNieuw = false; else S.wpNieuw = false;
      try { await loadAll(true); } catch (x) { } render(true); toast(f.id === "mwForm" ? "Je aanvraag is verstuurd — BROS neemt ze op." : "Je punt is gemeld — BROS bekijkt het.", 5000);
    } catch (err) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + (err.message || err); f.querySelectorAll("button").forEach(b => b.disabled = false); }
    finally { S.gkBezig = false; }
  }
});
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]"); if (!el || !S.ready) return;
  if (el.dataset.act === "mw-nieuw") { S.mwNieuw = !S.mwNieuw; render(true); if (S.mwNieuw) setTimeout(() => $("#mwForm input[name=titel]")?.focus(), 30); }
  if (el.dataset.act === "wp-nieuw") { S.wpNieuw = !S.wpNieuw; render(true); if (S.wpNieuw) setTimeout(() => $("#wpForm input[name=titel]")?.focus(), 30); }
  if (el.dataset.act === "mw-intrek") { if (!confirm("Deze aanvraag intrekken?")) return; const { error } = await sb.rpc("klant_meerwerk_intrekken", { p_id: el.dataset.id }); if (error) return toast("Dat lukte niet: " + error.message, 5000); await loadAll(true); render(true); toast("Aanvraag ingetrokken"); }
  if (el.dataset.act === "gk-toon" && S.tab !== "akkoord") { S.tab = "akkoord"; S.gkOpen = el.dataset.id; render(); }
});

/* ---------- taal (script 036): Nederlands of Engels ----------
   De weergave wordt in het Nederlands opgebouwd en daarna — als de klant English koos — vertaald met het woordenboek
   in i18n-en.js (vaste teksten en patronen). Wat BROS zelf schrijft (verslagen, keuzes, posten) blijft zoals ingevoerd. */
let TAAL = (() => { try { return localStorage.getItem("bros.klant.taal") || ((navigator.language || "").toLowerCase().startsWith("nl") ? "nl" : (navigator.language || "").toLowerCase().startsWith("en") ? "en" : "nl"); } catch (e) { return "nl"; } })();
function taalGekozen() { try { return !!localStorage.getItem("bros.klant.taal"); } catch (e) { return false; } }
function zetTaal(t, bewaar) { TAAL = t === "en" ? "en" : "nl"; if (bewaar) { try { localStorage.setItem("bros.klant.taal", TAAL); } catch (e) { } } }
const I18N = () => window.I18N_EN || { exact: {}, rules: [] };
function tr(txt) {
  if (TAAL !== "en" || txt == null) return txt; const s = String(txt); const t = s.trim(); if (!t || !/[a-zà-ÿ]{2}|\d\s*u$/i.test(t)) return s;
  const d = I18N(); if (Object.prototype.hasOwnProperty.call(d.exact, t)) return s.replace(t, d.exact[t]);
  let out = s; for (const [re, rep] of d.rules) out = out.replace(re, rep); return out;
}
const VERTAAL_ATTR = ["placeholder", "title", "aria-label", "alt"];
function vertaal(root) {
  if (TAAL !== "en" || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => (n.nodeType === 1 && (/^(SCRIPT|STYLE)$/.test(n.tagName) || n.hasAttribute("data-nt"))) || (n.nodeType === 3 && n.parentNode && n.parentNode.tagName === "TEXTAREA") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let n = root.nodeType === 3 ? root : w.currentNode; const doe = (x) => {
    if (x.nodeType === 3) { if (x.parentNode && (x.parentNode.tagName === "TEXTAREA" || (x.parentNode.closest && x.parentNode.closest("[data-nt]")))) return; const v = tr(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; }
    else if (x.nodeType === 1 && !x.closest("[data-nt]")) VERTAAL_ATTR.forEach(a => { if (x.hasAttribute(a)) { const v = tr(x.getAttribute(a)); if (v !== x.getAttribute(a)) x.setAttribute(a, v); } });
  };
  if (root.nodeType === 3) return doe(root);
  doe(root); while ((n = w.nextNode())) doe(n);
}
// meldingen, dialogen en tekst die na het tekenen verschijnt (toasts, "Even geduld…") ook vertalen
var taalObs = new MutationObserver((ms) => { if (TAAL !== "en") return; ms.forEach(m => { if (m.type === "characterData") vertaal(m.target); else m.addedNodes.forEach(x => vertaal(x)); }); taalObs.takeRecords(); });
taalObs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
const _confirm = window.confirm.bind(window), _prompt = window.prompt.bind(window), _alert = window.alert.bind(window);
window.confirm = (m) => _confirm(tr(m)); window.prompt = (m, d) => _prompt(tr(m), d); window.alert = (m) => _alert(tr(m));
document.addEventListener("click", async (e) => {
  const el = e.target.closest('[data-act="taal"]'); if (!el) return;
  const nieuw = TAAL === "en" ? "nl" : "en"; zetTaal(nieuw, !VB.rol); if (VB.rol) { try { sessionStorage.setItem("bros.vb.taal", nieuw); } catch (e) { } }
  const bewaar = S.session && S.ready && D().ik.length ? Promise.resolve(sb.rpc("klant_taal", { p_taal: nieuw })).catch(() => { }) : Promise.resolve();   // ook de weekmail in die taal
  if (nieuw === "nl") { el.disabled = true; await Promise.race([bewaar, new Promise(r => setTimeout(r, 3000))]); location.reload(); return; }   // terug naar Nederlands: opnieuw opbouwen
  render(true);
});

/* ---------- live bijwerken (script 034): bij elke wijziging aan het project herlaadt het portaal stil ---------- */
let liveKanaal = null, liveT = null, liveLaatst = Date.now();
function liveStart() {
  if (liveKanaal || !S.ready || !S.session) return;
  liveKanaal = sb.channel("portaal-live").on("postgres_changes", { event: "*", schema: "public", table: "portaal_pings" }, (payload) => {
    if (payload.eventType === "DELETE") return; liveHerlaad(1200);   // de databank stuurt enkel meldingen van eigen projecten (ook een net gekoppeld project)
  }).subscribe();
}
/* niet herladen terwijl de klant iets invult, een dossier samenstelt of een vraag stelt: even later opnieuw proberen */
const liveBezig = () => {
  const a = document.activeElement; if (S.dossier || S.chatBezig || S.gkBezig) return true;
  if (a && a.closest && a.closest("#app") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== "weekmail") return true;
  // half ingevuld akkoordformulier, reden of chatvraag: niet wegvegen
  return [...document.querySelectorAll("#app form input, #app form textarea")].some(el => el.type === "checkbox" || el.type === "radio" ? el.checked !== el.defaultChecked : el.type !== "hidden" && String(el.value || "").trim() !== "" && el.defaultValue !== el.value);
};
function liveHerlaad(ms) {
  clearTimeout(liveT);
  liveT = setTimeout(async () => {
    if (!S.ready) return; if (liveBezig()) return liveHerlaad(5000);
    try { const y = window.scrollY; await loadAll(true); liveLaatst = Date.now(); if (liveBezig()) return liveHerlaad(5000); render(true); window.scrollTo({ top: y }); } catch (e) { }
  }, ms);
}
// vangnet: terug naar het tabblad na meer dan 2 minuten, of elke 10 minuten zolang het portaal open staat
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.ready && Date.now() - liveLaatst > 120000) liveHerlaad(200); });
setInterval(() => { if (document.visibilityState === "visible" && S.ready && Date.now() - liveLaatst > 600000) liveHerlaad(0); }, 60000);
// als app op het beginscherm (service worker): de app-schil blijft zo ook bij een zwak signaal snel beschikbaar
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });

async function start() {
  S.ready = false; render();
  try { await loadAll(); S.ready = true; S.loadError = null; render(); if (S.eersteBezoek && S.me?.role === "klant" && D().projecten.length) vuurwerk(voornaam()); }
  catch (e) { S.loadError = e.message || String(e); render(); }
}
async function boot() {
  render();
  const { data: { session } } = await sb.auth.getSession(); S.session = session;
  if (session && (URL_AUTH.type === "invite" || URL_AUTH.type === "recovery" || URL_AUTH.type === "magiclink")) { S.setPassword = true; S.passwordForced = true; }
  render();
  sb.auth.onAuthStateChange((evt, sess) => {
    const had = !!S.session; S.session = sess;
    if (evt === "PASSWORD_RECOVERY" && sess) { S.setPassword = true; S.passwordForced = true; render(); return; }
    if (sess && !had && !S.setPassword) start();
    if (!sess) { S.ready = false; S.setPassword = false; render(); }
  });
  if (session && !S.setPassword) start();
}
// 1.48: na slaap/terugkeer meteen een geldig (ververst) token, zodat mails naar BROS niet mislukken met een verlopen login
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.session) sb.auth.getSession().then(r => { if (r && r.data && r.data.session) S.session = r.data.session; }).catch(() => { }); });
boot();
