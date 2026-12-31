/* =====================================================================
   BROS Planbord — "Wacht op jou" (v1.51)
   Eén lijst bovenaan het Overzicht met alles wat op een actie van jou wacht, uit alle modules samen:
   - Te laat: je taken met een verstreken einddatum — afvinken of in één klik verzetten (volgende werkdag, +1 week,
     volgende maandag), ook allemaal tegelijk; ongedaan maken kan. Beheer kan wisselen naar de taken van het hele team.
     Taken met een afspraak (agenda + mail aan de klant) worden nooit verzet vanuit deze lijst.
   - Vandaag en morgen: je taken en afspraken die nu vallen.
   - Van klanten en aannemers: werfpunten te beoordelen, meerwerk aangevraagd, keuzes gemaakt (te bevestigen) of over de
     deadline, prijzen ontvangen, vragen via de assistent, offertes waarover de klant besliste (beheer: alle projecten;
     medewerkers: de projecten waarvan ze lead zijn).
   - Facturen (beheer): herinneringen ter goedkeuring en aannemersfacturen te behandelen.
   "Later" verbergt een melding 3 dagen; "Gezien" verbergt een melding tot ze verandert (alleen in deze browser).
   2.0: heet nu "Te behandelen" (Vandaag). Erbij: naservice- en opleverpunten, reacties op het ontwerp, aannemer die
   een datum niet kan; beheer ook arbeiders te keuren en de controlelijst van de uitvoering. Nieuwe groep "Wacht op
   klant of aannemer" (te laat of lang open, uit de projectcockpit — hubs.js). tbTeller() = het getal in de hoofdbalk.
   Geladen vóór app.js; app.js roept vWachtOpJou en acctMenu aan (via typeof).
   ===================================================================== */
const WJ = { open: {}, undo: null, bezig: false, toonVerborgen: false };
const wjTeam = () => { if (!isBeheer()) return false; if (WJ.teamSessie != null) return WJ.teamSessie; try { return localStorage.getItem("bros.wj.team") === "1"; } catch (e) { return false; } };
const wjSleutel = () => "bros.wj.weg." + (S.me ? S.me.id : "");
/* 1.70 (script 064): Gezien/Later in de databank (mijn_markeringen) — hetzelfde op elk toestel; oude markeringen uit deze browser gaan één keer mee */
const wjDbOk = () => typeof schemaV === "function" && schemaV() >= 64 && !!S.mijn_markeringen && !!S.me;
function wjLokaal() { try { return JSON.parse(localStorage.getItem(wjSleutel()) || "{}") || {}; } catch (e) { return {}; } }
function wjMigreer() {
  if (!wjDbOk()) return; const vlag = "bros.wj.db." + S.me.id; try { if (localStorage.getItem(vlag)) return; localStorage.setItem(vlag, "1"); } catch (e) { return; }
  const l = wjLokaal(); const rijen = Object.keys(l).filter(k => !(l[k].tot && l[k].tot <= todayIso)).slice(-200).map(k => ({ user_id: S.me.id, soort: "wj", sleutel: String(k).slice(0, 200), stempel: String(l[k].s || ""), tot: l[k].tot || null }));
  if (rijen.length) sb.from("mijn_markeringen").upsert(rijen).then(({ error }) => { if (error) { try { localStorage.removeItem(vlag); } catch (e) { } } else rijen.forEach(r => S.mijn_markeringen[rowKey("mijn_markeringen", r)] = r); });
}
function wjWeg() {
  if (!wjDbOk()) return wjLokaal();
  wjMigreer(); const w = wjLokaal();
  Object.values(S.mijn_markeringen).forEach(m => { if (m.user_id === S.me.id && m.soort === "wj") w[m.sleutel] = { s: m.stempel || "", tot: m.tot || "" }; });
  return w;
}
function wjZetWeg(k, stempel, dagen) {
  if (wjDbOk()) {
    const rij = { user_id: S.me.id, soort: "wj", sleutel: String(k).slice(0, 200), stempel: String(stempel || ""), tot: dagen ? addDays(todayIso, dagen) : null, updated_at: new Date().toISOString() };
    S.mijn_markeringen[rowKey("mijn_markeringen", rij)] = rij;
    sb.from("mijn_markeringen").upsert(rij).then(({ error }) => { if (error) toast("Niet bewaard: " + error.message, 5000); });
    return;
  }
  try {
    const w = wjWeg(); w[k] = { s: String(stempel || ""), tot: dagen ? addDays(todayIso, dagen) : "" };
    const ks = Object.keys(w); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(x => delete w[x]);
    localStorage.setItem(wjSleutel(), JSON.stringify(w));
  } catch (e) { }
}
const wjVerborgen = (it, w) => { const x = w[it.k]; return !!x && x.s === String(it.stempel || "") && (!x.tot || x.tot > todayIso); };
const wjDag = (s) => { s = String(s || ""); return s.length > 10 && typeof lokDag === "function" ? lokDag(s) : s.slice(0, 10); };   // tijdstempel → lokale datum (01:30 vandaag is niet "gisteren")
const wjDagen = (s) => s ? Math.round((pd(todayIso).getTime() - pd(wjDag(s)).getTime()) / DAY) : 0;
const wjGeleden = (s) => { const n = wjDagen(s); return n <= 0 ? "vandaag" : n === 1 ? "gisteren" : n + " d geleden"; };
const wjWerkdag = (s) => { let d = s; while ([0, 6].includes(pd(d).getUTCDay())) d = addDays(d, 1); return d; };   // zaterdag/zondag → maandag
const wjMorgen = () => wjWerkdag(addDays(todayIso, 1));
const wjVolgendeMaandag = () => addDays(mondayOf(todayIso), 7);
const wjTaakDag = (t) => t.afspraak ? (t.start || t.eind) : t.eind;
const wjBinnenkort = (t) => { const d = wjTaakDag(t); return !!d && d >= todayIso && d <= wjMorgen(); };   // vandaag t.e.m. de volgende werkdag
const WJ_WD = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const wjDagLabel = (d) => d === todayIso ? "vandaag" : d === addDays(todayIso, 1) ? "morgen" : WJ_WD[pd(d).getUTCDay()] + " " + fmt(d);
const wjMijnProject = (pid) => { const p = S.projecten[pid]; return !!p && (isBeheer() || p.lead === S.me.id); };
const wjProj = (pid) => { const p = S.projecten[pid]; return p ? (p.nummer ? p.nummer + " · " : "") + projName(p) : ""; };
const wjContact = (id) => { const c = (S.contacten || {})[id]; return c ? (c.bedrijf || c.naam || "") : ""; };

/* ---------- de bronnen ---------- */
function wjTaken() {
  const team = wjTeam(); const open = Object.values(S.taken).filter(t => t.status !== "done" && (team || t.assignee === S.me.id));
  const laat = open.filter(isLate).sort((a, b) => (a.eind || "").localeCompare(b.eind || "") || (a.titel || "").localeCompare(b.titel || ""));
  const dag = wjTaakDag;
  const nu = Object.values(S.taken).filter(t => t.status !== "done" && (t.assignee === S.me.id || (t.afspraak && (t.afspraak_team || []).includes(S.me.id))) && wjBinnenkort(t) && !isLate(t))   // 1.74: ook afspraken waar je mee naartoe gaat
    .sort((a, b) => (dag(a) || "").localeCompare(dag(b) || "") || (a.afspraak_van || "").localeCompare(b.afspraak_van || ""));
  return { laat, nu, dag };
}
function wjExtern() {
  const uit = []; const mag = (r) => r && wjMijnProject(r.project_id);
  const v16 = true, v35 = true;
  if (v16) Object.values(S.vaststellingen || {}).filter(v => mag(v) && v.te_beoordelen && v.status === "open").forEach(v => uit.push({ k: "vs:" + v.id, stempel: v.updated_at || v.created_at, ic: "⚑", toon: "warn", titel: "Werfpunt te beoordelen: " + (v.titel || "zonder titel"), sub: wjProj(v.project_id) + (v.gemeld_door_aannemer ? " · gemeld door " + (wjContact(v.gemeld_door_aannemer) || "aannemer") : " · gemeld door de klant"), wanneer: v.created_at, pid: v.project_id, tab: "werf" }));
  if (v35) Object.values(S.meerwerk_aanvragen || {}).filter(a => mag(a) && a.status === "ingediend").forEach(a => uit.push({ k: "mw:" + a.id, stempel: a.updated_at || a.created_at, ic: "＋", toon: "warn", titel: "Meerwerk aangevraagd: " + (a.titel || "zonder titel"), sub: wjProj(a.project_id) + (a.ruimte ? " · " + a.ruimte : ""), wanneer: a.created_at, pid: a.project_id, tab: "meetstaat" }));
  if (v35) Object.values(S.keuzes || {}).filter(k => mag(k) && (k.status === "gekozen" || (k.status === "open" && k.deadline && k.deadline < todayIso))).forEach(k => uit.push(k.status === "gekozen"
    ? { k: "kz:" + k.id, stempel: k.gekozen_op || k.updated_at, ic: "✓", toon: "accent", titel: "Keuze gemaakt — bevestigen: " + (k.onderwerp || ""), sub: wjProj(k.project_id) + (k.gekozen_naam ? " · door " + k.gekozen_naam : ""), wanneer: k.gekozen_op, pid: k.project_id, tab: "keuzes" }
    : { aan: "klant", k: "kzl:" + k.id, stempel: k.deadline, ic: "⏱", toon: "warn", titel: "Klant moet nog kiezen: " + (k.onderwerp || ""), sub: wjProj(k.project_id) + " · deadline " + fmt(k.deadline), wanneer: k.deadline, pid: k.project_id, tab: "keuzes" }));
  Object.values(S.prijsaanvragen || {}).filter(a => mag(a) && a.status === "ingediend").forEach(a => uit.push({ k: "pa:" + a.id, stempel: a.ingediend_op || a.updated_at, ic: "€", toon: "accent", titel: "Prijs ontvangen van " + (wjContact(a.contact_id) || "aannemer") + (a.titel ? ": " + a.titel : ""), sub: wjProj(a.project_id), wanneer: a.ingediend_op || a.updated_at, pid: a.project_id, tab: "meetstaat" }));
  voorstellenOpen().filter(v => mag(v) || v.voorgestelde_user === S.me.id).forEach(v => uit.push({ k: "tv:" + v.id, stempel: v.created_at, ic: "?", toon: v.urgentie === "hoog" || v.onderwerp === "klacht" ? "crit" : "accent", titel: (v.onderwerp === "klacht" ? "Klacht: " : "Vraag van de klant: ") + (v.titel || ""), sub: wjProj(v.project_id) + (v.urgentie === "hoog" ? " · dringend" : ""), wanneer: v.created_at, pid: v.project_id, tab: "vragen" }));
  Object.values(S.goedkeuringen || {}).filter(g => mag(g) && (g.status === "akkoord" || g.status === "geweigerd") && g.beslist_op && wjDagen(g.beslist_op) <= 7).forEach(g => uit.push({ k: "gk:" + g.id, stempel: g.beslist_op, ic: g.status === "akkoord" ? "✓" : "✕", toon: g.status === "akkoord" ? "ok" : "crit", titel: g.soort === "overeenkomst" ? "Overeenkomst " + (g.status === "akkoord" ? "ondertekend" : "geweigerd") + (g.titel ? ": " + g.titel : "") : g.soort === "productie" ? "Productietekening goedgekeurd door de klant" + (g.titel ? ": " + g.titel : "") : (g.soort === "meerwerk" ? "Meerwerk " : "Offerte ") + (g.status === "akkoord" ? "goedgekeurd" : "geweigerd") + " door de klant" + (g.titel ? ": " + g.titel : ""), sub: wjProj(g.project_id) + (g.beslist_naam ? " · " + g.beslist_naam : ""), wanneer: g.beslist_op, pid: g.project_id, tab: g.soort === "overeenkomst" ? "dossier" : g.soort === "productie" ? "productie" : "meetstaat", info: true }));
  if (typeof vgWachtItems === "function") vgWachtItems().forEach(it => uit.push(it));
  // 2.0: wat verder nog op BROS wacht (zelfde bronnen als de projectcockpit)
  Object.values(S.projecten).filter(p => !p.intern && wjMijnProject(p.id) && p.status !== "verloren").forEach(p => {
    if (typeof nsKlaar === "function" && nsKlaar() && typeof nsTeller === "function") { const n = nsTeller(p.id); if (n) uit.push({ k: "ns:" + p.id, stempel: n, ic: "⚒", toon: "warn", titel: n === 1 ? "1 naservicepunt vraagt actie" : n + " naservicepunten vragen actie", sub: wjProj(p.id), pid: p.id, tab: "naservice" }); }
    if (typeof opKlaar === "function" && opKlaar() && typeof opTeller === "function") { const n = opTeller(p.id); if (n) uit.push({ k: "op:" + p.id, stempel: n, ic: "⚑", toon: "accent", titel: n === 1 ? "1 opleverpunt of PV open" : n + " opleverpunten open", sub: wjProj(p.id), pid: p.id, tab: "oplevering" }); }
    if (typeof oOpenFb === "function") { const f = oOpenFb(p.id); if (f.length) uit.push({ k: "of:" + p.id, stempel: f.length, ic: "✎", toon: "accent", titel: f.length === 1 ? "Reactie van de klant op het ontwerp" : f.length + " reacties van de klant op het ontwerp", sub: wjProj(p.id), pid: p.id, tab: "ontwerp" }); }
    if (typeof uvBevestiging === "function") Object.values(S.taken).filter(t => t.project_id === p.id && t.status !== "done" && t.contact_id && t.start && t.start >= todayIso && uvBevestiging(t) === "nee").forEach(t => uit.push({ k: "uvn:" + t.id, stempel: t.aannemer_bevestigd_op || t.start, ic: "✕", toon: "crit", titel: "Aannemer kan niet: " + (t.titel || ""), sub: wjProj(p.id) + " · " + wjContact(t.contact_id) + (t.aannemer_reden ? " — " + t.aannemer_reden : "") + " · " + fmt(t.start), wanneer: t.aannemer_bevestigd_op, pid: p.id, tab: "taken" }));
  });
  if (isBeheer() && typeof arbTeller === "function") { const n = arbTeller(); if (n) uit.push({ k: "arb", stempel: n, ic: "◷", toon: "accent", titel: n === 1 ? "1 dag of uitgave van een arbeider te keuren" : n + " uren en uitgaven van arbeiders te keuren", sub: "Mensen › Arbeiders", nav: "arbeiders" }); }
  if (isBeheer() && typeof uvControle === "function" && typeof uvKlaar === "function" && uvKlaar()) { const n = uvControle().filter(c => c.ernst === 0).length; if (n) uit.push({ k: "uvc", stempel: n, ic: "▤", toon: "warn", titel: n === 1 ? "1 probleem in de uitvoeringsplanning" : n + " problemen in de uitvoeringsplanning", sub: "Planning › Week — controlelijst", nav: "uitvoering" }); }   // 1.54: verslagen te controleren, mislukte verwerkingen, verwerkingscomputer offline
  return uit.sort((a, b) => ({ crit: 0, warn: 1, accent: 2, ok: 3 }[a.toon] - { crit: 0, warn: 1, accent: 2, ok: 3 }[b.toon]) || String(a.wanneer || "").localeCompare(String(b.wanneer || "")));
}
/* 2.0: wat bij een klant of aannemer ligt en te laat is (projectcockpit, hubs.js) — zodat je weet wie je moet aanspreken */
function wjAnderen() {
  if (typeof cpOpen !== "function") return [];
  const uit = [];
  Object.values(S.projecten).filter(p => !p.intern && wjMijnProject(p.id) && ["lopend", "offerte", "voorlopig", "on_hold"].includes(p.status)).forEach(p => {
    const o = cpOpen(p);
    ["klant", "aannemer"].forEach(k => o[k].filter(x => x.laat).forEach(x => uit.push({ aan: k, k: "az:" + p.id + ":" + (x.edit || x.tab) + ":" + x.txt, stempel: x.sub || "", ic: k === "klant" ? "⌂" : "⚒", toon: "warn",
      titel: x.txt, sub: wjProj(p.id) + " · " + AANZET[k][0] + (x.sub ? " · " + x.sub : ""), pid: p.id, tab: x.edit ? "cockpit" : x.tab })));
  });
  return uit;
}
/** het getal bij Vandaag in de hoofdbalk: te laat + wat op BROS wacht + facturen + uren (niet: vandaag/morgen, wacht op anderen) */
function tbTeller() {
  if (!S.me) return 0;
  try { const w = wjWeg(); return wjTaken().laat.length + wjExtern().filter(it => it.aan !== "klant" && !wjVerborgen(it, w)).length + wjFacturen().length + (typeof uwWachtItems === "function" ? uwWachtItems().length : 0); } catch (e) { return 0; }
}
function wjFacturen() {
  if (!isBeheer()) return [];
  const uit = []; const nK = typeof debTeDoen === "function" ? debTeDoen().length : 0, nA = typeof afbTeDoen === "function" ? afbTeDoen().length : 0;
  if (nK) uit.push({ k: "fk", stempel: nK, ic: "€", toon: "warn", titel: nK === 1 ? "1 betalingsherinnering wacht op je goedkeuring" : nK + " betalingsherinneringen wachten op je goedkeuring", sub: "Facturen › Klanten — er vertrekt niets zonder jouw akkoord", nav: "aankoop", ft: "klanten" });
  const zm = typeof zonderMap === "function" && typeof driveReady === "function" && driveReady() ? zonderMap().length : 0;   // 1.70
  if (zm) uit.push({ k: "zm", stempel: zm, ic: "📁", toon: "warn", titel: zm === 1 ? "1 lopend project zonder Drive-map" : zm + " lopende projecten zonder Drive-map", sub: "Instellingen — zonder map geen factuur-pdf voor de klant; één klik per project", nav: "instellingen" });
  if (nA) uit.push({ k: "fa", stempel: nA, ic: "€", toon: "accent", titel: nA === 1 ? "1 aannemersfactuur te behandelen" : nA + " aannemersfacturen te behandelen", sub: "Facturen › Aannemers — goedkeuren, vraag stellen of betaald zetten", nav: "aankoop", ft: "aannemers" });
  const nY = typeof yukiTeDoen === "function" ? yukiTeDoen() : 0;   // 1.67: Yuki-koppeling
  if (nY) uit.push({ k: "fy", stempel: nY, ic: "€", toon: "accent", titel: nY === 1 ? "1 factuur wacht op één klik" : nY + " facturen wachten op één klik", sub: "Facturen › Yuki-koppeling — koppelen of de pdf bij de klant zetten; alles staat klaar", nav: "aankoop", ft: "yuki" });
  if (typeof rgTeBekijken === "function") rgTeBekijken().forEach(t => uit.push({ k: "rg:" + t.id, stempel: t.id, ic: "◷", toon: "accent", titel: "Urenstaat klaar: " + (t.titel || ""), sub: wjProj(t.project_id) + " — vorderen in regie of vergelijken met de meetstaat", pid: t.project_id, tab: "facturatie" }));   // 2.1 (regie.js)
  return uit;
}

/* 1.66.1: je eigen open taken die (nog) niet in "Wacht op jou" staan — zodat "Alles bij" niet leest alsof je geen deadlines hebt */
function wjKomend() {
  const mijn = Object.values(S.taken).filter(t => t.status !== "done" && t.assignee === S.me.id && !wjInLijst(t));
  const met = mijn.filter(t => wjTaakDag(t)).sort((a, b) => (wjTaakDag(a) || "").localeCompare(wjTaakDag(b) || "") || (a.titel || "").localeCompare(b.titel || ""));
  return { n: mijn.length, met, zonder: mijn.length - met.length };
}
function wjVolgendeHtml() {
  const k = wjKomend(); if (!k.n) return "";
  const t = k.met[0]; const p = t && S.projecten[t.project_id];
  const eerst = t ? `Je eerstvolgende deadline: <button type="button" class="wj-t" data-edit-task="${t.id}" style="display:inline">${esc(t.titel)}</button> — <b>${esc(wjDagLabel(wjTaakDag(t)))}</b>${p ? ` <span class="muted">(${esc(wjProj(p.id))})</span>` : ""}. ` : "";
  const rest = `${k.n === 1 ? "1 open taak" : k.n + " open taken"} op jouw naam${k.zonder ? ` (waarvan ${k.zonder} zonder deadline)` : ""} — zie <a href="#" data-wj-act="naar-mijn">Mijn volgende taken</a>.`;
  return `<div class="wj-volgende muted" style="font-size:12.5px;margin-top:6px">${eerst}${rest}</div>`;
}

/** Staat deze (eigen) taak al in "Wacht op jou"? (te laat, of vandaag/morgen) — app.js toont ze dan niet nog eens bij Mijn volgende taken. */
function wjInLijst(t) { return isLate(t) || wjBinnenkort(t); }
/* ---------- weergave ---------- */
function wjTaakRij(t, opties) {
  const p = S.projecten[t.project_id]; const laat = isLate(t); const n = laat ? wjDagen(t.eind) : 0;
  const wie = opties && opties.wie && t.assignee !== S.me.id ? (t.assignee ? userById(t.assignee).name : wjContact(t.contact_id) || "niemand") : "";
  const dag = wjTaakDag(t);
  const wanneer = laat ? `<span style="color:var(--crit)">${fmt(t.eind)} · ${n === 1 ? "1 dag" : n + " dagen"} te laat</span>` : t.afspraak ? `📅 ${wjDagLabel(dag)}${t.afspraak_van ? " " + esc(String(t.afspraak_van).slice(0, 5)) : ""}` : wjDagLabel(dag);
  const knoppen = laat && !t.afspraak ? `<button class="btn sm ghost" data-wj-act="verzet" data-id="${t.id}" data-naar="${wjMorgen()}" title="Naar ${fmtLong(wjMorgen())}">${pd(wjMorgen()).getUTCDay() === 1 && wjDagen(wjMorgen()) < -1 ? "Maandag" : "Morgen"}</button><button class="btn sm ghost" data-wj-act="verzet" data-id="${t.id}" data-naar="${wjWerkdag(addDays(todayIso, 7))}" title="Naar ${fmtLong(wjWerkdag(addDays(todayIso, 7)))}">+1 week</button>`
    : laat ? `<span class="muted" style="font-size:12px" title="Een afspraak verzet je in de taak zelf (agenda en mail aan de deelnemers)">afspraak</span>` : "";
  return `<div class="wj-it"><input type="checkbox" class="task-check" data-toggle="${t.id}" aria-label="Klaar: ${esc(t.titel)}">
    <div class="wj-tx"><button type="button" class="wj-t" data-edit-task="${t.id}">${esc(t.titel)}</button><small>${p ? esc(wjProj(p.id)) + " · " : ""}${wie ? `<b class="wj-wie">${esc(wie)}</b> · ` : ""}${wanneer}</small></div>
    <div class="wj-acts">${knoppen}</div></div>`;
}
function wjItemRij(it) {
  const doel = it.nav ? `data-wj-act="nav" data-view="${esc(it.nav)}" data-ft="${esc(it.ft || "")}"${it.week ? ` data-week="${esc(it.week)}"` : ""}` : `data-open="${esc(it.pid)}" data-optab="${esc(it.tab)}"${it.vg ? ` data-vg-open="${esc(it.vg)}"` : ""}`;
  return `<div class="wj-it wj-${it.toon}"><span class="wj-ic" aria-hidden="true">${esc(it.ic)}</span>
    <div class="wj-tx"><button type="button" class="wj-t" ${doel}>${esc(it.titel)}</button><small>${esc(it.sub)}${it.wanneer ? " · " + esc(wjGeleden(it.wanneer)) : ""}</small></div>
    <div class="wj-acts"><button class="btn sm ghost" ${doel}>Openen</button>${it.nav ? "" : `<button class="btn sm ghost" data-wj-act="weg" data-k="${esc(it.k)}" data-s="${esc(it.stempel || "")}" data-d="${it.info ? "" : "3"}" title="${it.info ? "Verbergen tot er iets verandert" : "3 dagen verbergen"}">${it.info ? "Gezien" : "Later"}</button>`}</div></div>`;
}
function wjGroep(id, titel, rijen, extraKop, voet, leeg) {
  if (!rijen.length && !extraKop && !voet) return "";
  const max = 4, alles = WJ.open[id] || rijen.length <= max + 1; const toon = alles ? rijen : rijen.slice(0, max);
  return `<section class="wj-g" id="wj-${id}"><div class="wj-gk"><h4>${titel} <span class="cnt">${rijen.length}</span></h4>${extraKop || ""}</div>
    ${rijen.length ? toon.join("") : `<div class="wj-leeg">${leeg || "Niets meer."}</div>`}
    ${!alles ? `<button class="wj-meer" data-wj-act="meer" data-g="${id}">Toon nog ${rijen.length - max}</button>` : rijen.length > max + 1 ? `<button class="wj-meer" data-wj-act="minder" data-g="${id}">Minder tonen</button>` : ""}${voet || ""}</section>`;
}
function vWachtOpJou() {
  if (!S.me) return "";
  const { laat, nu } = wjTaken(); const w = wjWeg();
  const allesExtern = wjExtern().filter(it => it.aan !== "klant"), extern = allesExtern.filter(it => WJ.toonVerborgen || !wjVerborgen(it, w)); const fact = wjFacturen();
  const anderen0 = wjAnderen(); const anderen = anderen0.concat(wjExtern().filter(it => it.aan === "klant" && !anderen0.some(a => a.pid === it.pid && a.tab === it.tab))).filter(it => !wjVerborgen(it, w));   // 2.0
  const uwItems = typeof uwWachtItems === "function" ? uwWachtItems() : [];   // 1.69: afspraken nog als uren te bevestigen
  const verborgen = allesExtern.length - extern.length; const team = wjTeam();
  const verzetbaar = laat.filter(wjBulkOk); const ma = wjVolgendeMaandag();
  const undo = WJ.undo ? `<div class="wj-undo">${WJ.undo.lijst.length === 1 ? `"${esc(WJ.undo.lijst[0].titel)}" verzet naar ${fmtLong(WJ.undo.naar)}` : `${WJ.undo.lijst.length} taken verzet naar ${fmtLong(WJ.undo.naar)}`}. <button class="btn sm ghost" data-wj-act="undo">Ongedaan maken</button><button class="btn sm ghost" data-wj-act="undo-weg" aria-label="Sluiten">✕</button></div>` : "";
  const teamKnop = isBeheer() ? `<div class="wj-seg" role="group" aria-label="Wiens taken"><button class="${team ? "" : "on"}" aria-pressed="${team ? "false" : "true"}" data-wj-act="team" data-v="0">Mijn</button><button class="${team ? "on" : ""}" aria-pressed="${team ? "true" : "false"}" data-wj-act="team" data-v="1">Team</button></div>` : "";
  const bulk = verzetbaar.length > 1 ? `<div class="wj-bulk"><button class="btn sm" data-wj-act="alles" data-naar="${ma}" ${WJ.bezig ? "disabled" : ""}>${WJ.bezig ? "Bezig…" : `Alle ${verzetbaar.length} naar maandag ${fmt(ma)}`}</button><span class="muted">${laat.length > verzetbaar.length ? (laat.length - verzetbaar.length) + " blijven staan (afspraak of taak van een aannemer/klant) · " : ""}je kan het daarna ongedaan maken</span></div>` : "";
  const totaal = laat.length + nu.length + extern.length + fact.length + uwItems.length;
  const groepen = wjGroep("laat", team ? "Te laat — hele team" : "Te laat", laat.map(t => wjTaakRij(t, { wie: team })), teamKnop, laat.length ? undo + bulk : undo, "Niets te laat — mooi zo.")
    + wjGroep("nu", wjMorgen() !== addDays(todayIso, 1) ? "Vandaag tot " + ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"][pd(wjMorgen()).getUTCDay()] : "Vandaag en morgen", nu.map(t => wjTaakRij(t)))
    + wjGroep("extern", "Van klanten en aannemers", extern.map(wjItemRij), "", verborgen && !WJ.toonVerborgen ? `<button class="wj-meer" data-wj-act="verborgen">${verborgen} verborgen — toon</button>` : WJ.toonVerborgen && verborgen ? `<button class="wj-meer" data-wj-act="verborgen">Verborgen weer verbergen</button>` : "")
    + wjGroep("fact", "Facturen", fact.map(wjItemRij))
    + (anderen.length ? `<div class="wj-anderen">` + wjGroep("anderen", "Wacht op klant of aannemer (te laat)", anderen.map(wjItemRij)) + `</div>` : "")
    + wjGroep("uren", "Uren", uwItems.map(wjItemRij));
  return `<div class="panel wj" id="wachtopjou"><div class="panel-head"><h3>${typeof hubNav === "function" ? "Te behandelen" : "Wacht op jou"}${totaal ? ` <span class="cnt" style="background:var(--crit);color:#fff">${totaal}</span>` : ""}</h3><span class="muted" style="font-size:12px">${totaal ? "alles wat een actie van jou vraagt, uit alle projecten" : ""}</span></div>
    ${totaal || anderen.length ? `<div class="wj-grid">${groepen}</div>${team || laat.length || nu.length ? "" : `<div class="panel-body" style="padding-top:0">${wjVolgendeHtml()}</div>`}` : `<div class="wj-klaar"><span aria-hidden="true">✓</span><div><b>Alles bij.</b> ${team ? "Geen te late taken in het hele team" : "Niets te laat en niets voor vandaag of morgen"}, geen open vragen van klanten of aannemers.${undo ? " " + undo : ""}${team ? "" : wjVolgendeHtml()}${isBeheer() ? ` <button class="wj-meer" data-wj-act="team" data-v="${team ? "0" : "1"}">${team ? "Terug naar mijn taken" : "Bekijk het hele team"}</button>` : ""}${verborgen ? ` <button class="wj-meer" data-wj-act="verborgen">${verborgen} verborgen — toon</button>` : ""}</div></div>`}</div>`;
}

/* ---------- acties ---------- */
const wjBulkOk = (t) => !t.afspraak && !!t.assignee && !t.contact_id;   // samen verzetten: enkel gewone taken van het team
/* nieuwe einddatum; de start schuift even ver mee (de taak houdt haar duur) — een taak die al bezig is start vandaag; nooit vóór vandaag of na het einde */
function wjPatch(t, naar) {
  const patch = { eind: naar };
  if (t.start) { let st = t.status === "busy" ? todayIso : t.eind ? addDays(t.start, Math.round((pd(naar).getTime() - pd(t.eind).getTime()) / DAY)) : naar; if (st < todayIso) st = todayIso; if (st > naar) st = naar; if (st !== t.start) patch.start = st; }
  return patch;
}
/* meerdere taken tegelijk bewaren: één keer hertekenen, zes oproepen tegelijk. Mislukt er een, dan enkel eind/start terugzetten
   (niet wat intussen via realtime binnenkwam); een taak die intussen verwijderd werd, komt niet terug. Geeft de mislukte ids terug. */
async function wjBewaarAlles(paren) {
  const vorig = {}; paren.forEach(([id, patch]) => { const t = S.taken[id]; if (!t) return; vorig[id] = { eind: t.eind, start: t.start }; S.taken[id] = { ...t, ...patch }; }); render();
  const mislukt = []; let reden = ""; const rij = paren.filter(([id]) => vorig[id]);
  const werker = async () => { while (rij.length) { const [id, patch] = rij.shift(); let r; try { r = await sb.from("taken").update(patch).eq("id", id).select().single(); } catch (e) { r = { error: e }; }
    if (r.error) { mislukt.push(id); reden = String(r.error.message || r.error); if (S.taken[id]) S.taken[id] = { ...S.taken[id], ...vorig[id] }; }   /* intussen verwijderd (realtime) → niet terugbrengen */
    else if (r.data && S.taken[id]) S.taken[id] = { ...S.taken[id], ...r.data }; } };
  try { await Promise.all([0, 1, 2, 3, 4, 5].map(werker)); } finally { render(); }
  return { fout: mislukt.length, mislukt, reden };
}
async function wjVerzet(ids, naar) {
  const lijst = ids.map(id => S.taken[id]).filter(t => t && t.status !== "done" && !t.afspraak);
  if (!lijst.length) return;
  WJ.undo = { naar, lijst: lijst.map(t => ({ id: t.id, titel: t.titel, eind: t.eind, start: t.start })) };
  if (lijst.length === 1) { try { await dbUpdate("taken", lijst[0].id, wjPatch(lijst[0], naar)); } catch (e) { WJ.undo = null; render(); } return; }   /* dbUpdate toont zelf de foutmelding */
  WJ.bezig = true; render(); let r = { fout: lijst.length, mislukt: lijst.map(t => t.id), reden: "" };
  try { r = await wjBewaarAlles(lijst.map(t => [t.id, wjPatch(t, naar)])); } finally { WJ.bezig = false; }
  if (r.fout === lijst.length) WJ.undo = null; else if (r.fout && WJ.undo) WJ.undo.lijst = WJ.undo.lijst.filter(x => !r.mislukt.includes(x.id));   /* mislukte taken horen niet in "ongedaan maken" */
  if (r.fout) toast(r.fout === lijst.length ? "Verzetten mislukt: " + r.reden : `${lijst.length - r.fout} verzet, ${r.fout} mislukt (${r.reden}).`, 6000);
  render();
}
async function wjOngedaan() {
  const u = WJ.undo; if (!u) return; WJ.undo = null;
  const terug = u.lijst.filter(x => { const t = S.taken[x.id]; return t && t.eind === u.naar; }); const overgeslagen = u.lijst.length - terug.length;
  const paren = terug.map(x => { const t = S.taken[x.id]; const patch = { eind: x.eind }; if ((x.start || null) !== (t.start || null)) patch.start = x.start || null; return [x.id, patch]; });
  WJ.bezig = paren.length > 1; render(); let r = { fout: 0 };
  try { if (paren.length) r = await wjBewaarAlles(paren); } finally { WJ.bezig = false; }
  toast(r.fout ? `${r.fout} taak/taken konden niet teruggezet worden${r.reden ? " (" + r.reden + ")" : ""}.` : overgeslagen ? `Teruggezet; ${overgeslagen} intussen gewijzigd en niet aangeraakt.` : "Teruggezet.", r.fout || overgeslagen ? 5000 : 2800); render();
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-wj-act]"); if (!el || WJ.bezig && ["verzet", "alles", "undo"].includes(el.dataset.wjAct)) return; const d = el.dataset;
  if (d.wjAct === "verzet") return wjVerzet([d.id], d.naar);
  if (d.wjAct === "alles") { const ids = wjTaken().laat.filter(wjBulkOk).map(t => t.id); if (ids.length && confirm(`${ids.length} te late ${wjTeam() ? "taken van het team" : "taken"} verzetten naar maandag ${fmtLong(d.naar)}?`)) wjVerzet(ids, d.naar); return; }
  if (d.wjAct === "undo") return wjOngedaan();
  if (d.wjAct === "undo-weg") { WJ.undo = null; return render(); }
  if (d.wjAct === "meer" || d.wjAct === "minder") { WJ.open[d.g] = d.wjAct === "meer"; return render(); }
  if (d.wjAct === "team") { WJ.teamSessie = null; try { localStorage.setItem("bros.wj.team", d.v); } catch (x) { } WJ.undo = null; return render(); }
  if (d.wjAct === "weg") { wjZetWeg(d.k, d.s, Number(d.d) || 0); return render(); }
  if (d.wjAct === "verborgen") { WJ.toonVerborgen = !WJ.toonVerborgen; return render(); }
  if (d.wjAct === "nav") { S.view = d.view; S.project = null; if (d.ft) S.factTab = d.ft; if (d.week) { S.weekStart = d.week; S.hoursUser = null; } render(); window.scrollTo({ top: 0 }); return; }
  if (d.wjAct === "naar-mijn") { e.preventDefault(); const g = document.getElementById("mijn-taken"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (d.wjAct === "naar-laat") { if (isBeheer() && !wjTeam()) { WJ.teamSessie = true; render(); } const g = document.getElementById("wj-laat") || document.getElementById("wachtopjou"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" }); }
});

/* ---------- accountmenu (onder je naam rechtsboven): Team, Instellingen, Testmodus, Wachtwoord, Uitloggen ---------- */
function acctMenu() {
  const actief = S.view === "team" || S.view === "instellingen";
  const item = (attr, ic, label, on) => `<button type="button" role="menuitem" ${attr} ${on ? 'aria-current="page"' : ""}><span class="acct-ic" aria-hidden="true">${ic}</span>${label}</button>`;
  const menu = S.acctOpen ? `<div class="acct-menu" role="menu" aria-label="Account">
      <div class="acct-kop"><b>${esc(S.me.name || "")}</b><small>${esc(S.me.email || "")}${S.me.role ? " · " + esc(S.me.role) : ""}</small></div>
      ${item('data-nav="team"', "👥", "Team", S.view === "team")}${typeof vFunctiekaart === "function" ? item('data-nav="functiekaart"', "🗺", "Functiekaart", S.view === "functiekaart") : ""}${isBeheer() ? item('data-nav="instellingen"', "⚙︎", "Instellingen", S.view === "instellingen") : ""}${typeof tmReady === "function" && tmReady() ? item('data-act="tm-open"', "🧪", "Testmodus") : ""}
      <hr>${item('data-act="change-password"', "🔑", "Wachtwoord wijzigen")}${typeof mfaAccount === "function" ? item('data-act="mfa-account"', "🛡", "Tweestapsverificatie") : ""}${item('data-act="logout"', "↩︎", "Uitloggen")}</div>` : "";
  return `<div class="acct"><button type="button" class="acct-knop${actief ? " on" : ""}" data-act="acct" aria-haspopup="menu" aria-expanded="${S.acctOpen ? "true" : "false"}" aria-label="Account: ${esc(S.me.name || "")} — team, instellingen, wachtwoord, uitloggen" title="Account, team en instellingen">${avatar(S.me.id)}<span class="acct-naam">${esc(S.me.name || "")}</span><span class="acct-pijl" aria-hidden="true">▾</span></button>${menu}</div>`;
}
function acctSluit() { if (!S.acctOpen) return; S.acctOpen = false; const m = document.querySelector(".acct-menu"); if (m) m.remove(); const k = document.querySelector(".acct-knop"); if (k) k.setAttribute("aria-expanded", "false"); }
document.addEventListener("keydown", (e) => {
  if (!S.acctOpen) return;
  if (((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) || (e.key === "/" && !e.metaKey && !e.ctrlKey && !(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || "")))) return acctSluit();   /* snel zoeken opent: menu dicht */
  if (e.key === "Escape") { acctSluit(); const k = document.querySelector(".acct-knop"); if (k) k.focus(); return; }
  const items = [...document.querySelectorAll(".acct-menu button")]; if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[i < 0 ? (e.key === "ArrowDown" ? 0 : items.length - 1) : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus(); }
  else if (e.key === "Tab" && i >= 0 && ((!e.shiftKey && i === items.length - 1) || (e.shiftKey && i === 0))) acctSluit();
}, true);
function acctFocus(i) { if (!S.acctOpen) return; const items = document.querySelectorAll(".acct-menu button"); const b = items[Math.min(Math.max(i || 0, 0), items.length - 1)]; if (b && !(document.activeElement && document.activeElement.closest && document.activeElement.closest(".acct-menu"))) b.focus(); }
/* vóór het hertekenen: welk menu-item had de focus? (zodat een realtime-update de focus niet wegneemt) */
function acctFocusIndex() { if (!S.acctOpen) return -1; const a = document.activeElement; return a && a.closest && a.closest(".acct-menu") ? [...document.querySelectorAll(".acct-menu button")].indexOf(a) : -1; }
document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target && e.target.classList && e.target.classList.contains("kpi-klik")) { e.preventDefault(); e.target.click(); } });   // klikbare tegels op het Overzicht
