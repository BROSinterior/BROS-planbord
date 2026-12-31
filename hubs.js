/* =====================================================================
   BROS Planbord — vijf vaste plekken (v2.0)
   - Hoofdbalk (en gsm-balk): Vandaag · Projecten · Planning · Financieel · Mensen. Elke plek heeft een rij tabbladen
     met de bestaande schermen; het menu "Meer" verdwijnt. Een plek onthoudt het laatst gebruikte tabblad.
       Vandaag     = Te behandelen (Overzicht) · Mijn werk · Uren · Notities
       Projecten   = Projecten · Vragen en klachten · Naservice
       Planning    = Fasen (Gantt) · Week (Uitvoering) · Lijst (Taken)
       Financieel  = Facturen · Cijfers (Rapporten)
       Mensen      = Contacten · Team · Arbeiders
     Instellingen, testmodus, wachtwoord en de functiekaart staan onder je naam.
   - Eén woordenlijst voor "wie is aan zet": BROS aan zet · wacht op klant · wacht op aannemer (azPill).
   - Projectcockpit (tabblad "Stand van zaken", eerste blad van een project): fase, volgende stap, open punten per
     partij, geld in het kort (beheer), de komende 2 weken. De groepen van tabbladen volgen de stand van het project
     (ontwerp → uitvoering → nazorg). In de projectenlijst een kolom "Aan zet".
   - Gebruiksmeting (script 088): per teamlid per dag welk scherm geopend werd; beheer ziet het in Instellingen › Gebruik.
   - Functiekaart (onder je naam › Functiekaart, en "Wat staat waar?" naast de tabbladen): elke functie, waar ze staat,
     voor wie, en de automatische mails.
   Geladen na navigatie.js en vóór app.js; app.js roept hubNav, hubSub, gbNaRender, cpTabs, vCockpit, cpAanZetCel,
   vFunctiekaart en vGebruikPaneel aan (via typeof). De bestaande schermen zelf blijven ongewijzigd.
   ===================================================================== */
const HUBS = [
  { k: "vandaag", l: "Vandaag", ic: "⌂", tabs: [["overzicht", "Te behandelen"], ["mijnwerk", "Mijn werk"], ["uren", "Uren"], ["notities", "Notities"]] },
  { k: "projecten", l: "Projecten", ic: "▦", tabs: [["projecten", "Projecten"], ["voorstellen", "Vragen en klachten"], ["naservice", "Naservice"]] },
  { k: "planning", l: "Planning", ic: "▤", tabs: [["planning", "Fasen"], ["uitvoering", "Week"], ["taken", "Lijst"]] },
  { k: "financieel", l: "Financieel", ic: "€", tabs: [["aankoop", "Facturen"], ["rapporten", "Cijfers"]] },
  { k: "mensen", l: "Mensen", ic: "☺", tabs: [["contacten", "Contacten"], ["team", "Team"], ["arbeiders", "Arbeiders"]] },
];
const HUB = { laatste: {} };
try { HUB.laatste = JSON.parse(localStorage.getItem("bros.hub") || "{}") || {}; } catch (e) { HUB.laatste = {}; }
function hubTabOk(k) {
  if (k === "mijnwerk") return typeof vMijnWerk === "function";
  if (k === "aankoop") return isBeheer() && typeof vAankoop === "function";
  if (typeof MEER_TABS !== "undefined" && MEER_TABS.includes(k) && typeof navMeerItems === "function") return navMeerItems().l.some(x => x[0] === k);
  return true;
}
function hubTeller(k) {
  try {
    if (k === "overzicht") return typeof tbTeller === "function" ? tbTeller() : 0;
    if (k === "mijnwerk") return typeof mwTeller === "function" ? mwTeller() : 0;
    if (k === "voorstellen") return typeof voorstellenOpen === "function" ? voorstellenOpen().length : 0;
    if (k === "naservice") return typeof nsKlaar === "function" && nsKlaar() && typeof nsTeller === "function" ? nsTeller() : 0;
    if (k === "aankoop") return typeof factTeDoen === "function" ? factTeDoen() : 0;
    if (k === "arbeiders") return typeof arbTeller === "function" ? arbTeller() : 0;
  } catch (e) { }
  return 0;
}
const hubVan = (view) => { const h = HUBS.find(x => x.tabs.some(t => t[0] === view)); return h ? h.k : ""; };
const hubTabs = (h) => h.tabs.filter(t => hubTabOk(t[0]));
const hubDoel = (h) => { const tabs = hubTabs(h); return tabs.some(t => t[0] === HUB.laatste[h.k]) ? HUB.laatste[h.k] : (tabs[0] || [])[0]; };
const hubN = (h) => h.k === "vandaag" ? hubTeller("overzicht") : hubTabs(h).reduce((s, t) => s + hubTeller(t[0]), 0);
const hubCnt = (n) => n ? ` <span class="cnt" style="background:var(--crit);color:#fff">${n}</span>` : "";
/** knoppen in de hoofdbalk */
function hubNav() {
  const act = hubVan(S.view);
  return HUBS.filter(h => hubTabs(h).length).map(h => `<button data-nav="${hubDoel(h)}" data-hub="${h.k}" ${act === h.k ? 'aria-current="page"' : ""}>${h.l}${hubCnt(hubN(h))}</button>`).join("");
}
/** vaste balk onderaan op een gsm (vervangt de oude balk met Meer) */
function hubGsm() {
  const act = hubVan(S.view);
  return `<nav class="gsm-balk" aria-label="Hoofdnavigatie (gsm)">${HUBS.filter(h => hubTabs(h).length).map(h => { const n = hubN(h);
    return `<button type="button" data-nav="${hubDoel(h)}" data-hub="${h.k}" ${act === h.k ? 'aria-current="page"' : ""}><span class="gb-ic" aria-hidden="true">${h.ic}</span><span>${h.l}</span>${n ? `<span class="cnt" style="background:var(--crit);color:#fff">${n}</span>` : ""}</button>`; }).join("")}</nav>`;
}
/** rij tabbladen van de plek waar je bent (niet binnen een project: dat heeft zijn eigen groepen) */
function hubSub() {
  if (S.view === "projecten" && S.project) return "";
  const h = HUBS.find(x => x.k === hubVan(S.view)); if (!h) return "";
  if (HUB.laatste[h.k] !== S.view) { HUB.laatste[h.k] = S.view; try { localStorage.setItem("bros.hub", JSON.stringify(HUB.laatste)); } catch (e) { } }
  const tabs = hubTabs(h);
  return `<div class="hub-sub" role="tablist" aria-label="${esc(h.l)}">${tabs.length > 1 ? tabs.map(([k, l]) => { const n = k === "overzicht" ? 0 : hubTeller(k);
      return `<button type="button" role="tab" data-nav="${k}" aria-selected="${S.view === k}">${esc(l)}${hubCnt(n)}</button>`; }).join("") : `<span class="hub-sub-l">${esc(h.l)}</span>`}
    <button type="button" class="hub-kaart" data-nav="functiekaart" title="Functiekaart: welke functie staat waar, voor wie">Wat staat waar?</button></div>`;
}

/* ---------- wie is aan zet ---------- */
const AANZET = { bros: ["BROS aan zet", "az-bros"], klant: ["wacht op klant", "az-klant"], aannemer: ["wacht op aannemer", "az-aan"], klaar: ["klaar", "az-klaar"] };
const azPill = (k, n) => `<span class="az ${AANZET[k][1]}">${n != null ? `<b>${n}</b> ` : ""}${AANZET[k][0]}</span>`;

/* ---------- projectcockpit ---------- */
const CP = { cache: {}, t: 0 };
const cpOk = (pid) => { const p = S.projecten[pid]; return !!p && !p.intern; };
const cpKlantContact = (cid) => { const c = (S.contacten || {})[cid]; return !!c && c.soort === "klant"; };
const cpContact = (cid) => { const c = (S.contacten || {})[cid]; return c ? (c.bedrijf || c.naam || "") : ""; };
/** stand van het project: ontwerp (offerte, on hold), uitvoering (lopend), nazorg (voorlopig opgeleverd, afgerond) */
const cpStand = (p) => p.status === "lopend" ? "uitvoering" : p.status === "voorlopig" || p.status === "afgerond" ? "nazorg" : "ontwerp";
const CP_VOLGORDE = { ontwerp: ["stand", "ontwerp", "werk", "geld", "dossier", "werf"], uitvoering: ["stand", "werk", "werf", "geld", "ontwerp", "dossier"], nazorg: ["stand", "werf", "geld", "dossier", "werk", "ontwerp"] };
/** groepen van de projectpagina in de volgorde van de stand (navigatie.js) */
function cpVolgorde(groepen) {
  const p = S.projecten[S.project]; if (!p || p.intern) return groepen;
  const v = CP_VOLGORDE[cpStand(p)]; return groepen.slice().sort((a, b) => (v.indexOf(a.k) + 1 || 99) - (v.indexOf(b.k) + 1 || 99));
}
/** tabbladen aanvullen (app.js): Stand van zaken vooraan; in ontwerp geen Oplevering en Naservice (nog leeg) */
function cpTabs(p, tabs) {
  if (p.intern) return tabs;
  if (cpStand(p) === "ontwerp") for (let i = tabs.length - 1; i >= 0; i--) if ((tabs[i][0] === "oplevering" || tabs[i][0] === "naservice") && S.ptab !== tabs[i][0]) tabs.splice(i, 1);
  const o = cpOpen(p); const nB = o.bros.length;
  tabs.unshift(["cockpit", "Stand van zaken" + (nB ? ` <span class="cnt"${o.bros.some(x => x.laat) ? ' style="background:var(--crit);color:#fff"' : ""}>${nB}</span>` : "")]);
  return tabs;
}
/** alles wat open staat in een project, per partij die aan zet is */
function cpOpen(p) {
  const nu = Date.now(); if (nu - CP.t > 1500) { CP.cache = {}; CP.t = nu; }
  if (CP.cache[p.id]) return CP.cache[p.id];
  const pid = p.id; const r = { bros: [], klant: [], aannemer: [] }; const van = (o) => Object.values(o || {}).filter(x => x.project_id === pid);
  const oud = (s, d) => s && (nu - new Date(s).getTime()) / 86400000 > d;
  tasksOf(pid).filter(t => t.status !== "done").forEach(t => {
    if (t.contact_id) (cpKlantContact(t.contact_id) ? r.klant : r.aannemer).push({ txt: t.titel, sub: (cpContact(t.contact_id) || "") + (t.eind ? " · tegen " + fmt(t.eind) : ""), laat: isLate(t), edit: t.id });
    else if (isLate(t)) r.bros.push({ txt: t.titel, sub: (t.assignee ? userById(t.assignee).name : "niemand") + " · te laat sinds " + fmt(t.eind), laat: true, edit: t.id });
  });
  van(S.vaststellingen).forEach(v => {
    if (v.status === "open" && v.te_beoordelen) r.bros.push({ txt: "Werfpunt te beoordelen: " + (v.titel || v.omschrijving || ""), tab: "werf" });
    else if (v.status === "opgelost") r.bros.push({ txt: "Werfpunt opgelost — controleren: " + (v.titel || v.omschrijving || ""), tab: "werf" });
    else if (v.status === "open" && v.contact_id) r.aannemer.push({ txt: "Werfpunt: " + (v.titel || v.omschrijving || ""), sub: cpContact(v.contact_id) + (v.deadline ? " · tegen " + fmt(v.deadline) : ""), laat: !!v.deadline && v.deadline < todayIso, tab: "werf" });
  });
  van(S.meerwerk_aanvragen).filter(a => a.status === "ingediend").forEach(a => r.bros.push({ txt: "Meerwerk aangevraagd: " + (a.titel || ""), tab: "meetstaat" }));
  van(S.keuzes).forEach(k => { if (k.status === "gekozen") r.bros.push({ txt: "Keuze bevestigen: " + (k.onderwerp || ""), tab: "keuzes" });
    else if (k.status === "open") r.klant.push({ txt: "Keuze: " + (k.onderwerp || ""), sub: k.deadline ? "tegen " + fmt(k.deadline) : "", laat: !!k.deadline && k.deadline < todayIso, tab: "keuzes" }); });
  van(S.prijsaanvragen).forEach(a => { if (a.status === "ingediend") r.bros.push({ txt: "Prijs ontvangen: " + (a.titel || cpContact(a.contact_id)), tab: "meetstaat" });
    else if (a.status === "open") r.aannemer.push({ txt: "Prijsaanvraag: " + (a.titel || ""), sub: cpContact(a.contact_id), laat: oud(a.created_at, 14), tab: "meetstaat" }); });
  van(S.goedkeuringen).filter(g => g.status === "open").forEach(g => r.klant.push({ txt: "Akkoord gevraagd: " + (g.titel || ""), sub: g.geldig_tot ? "tegen " + fmt(g.geldig_tot) : "", laat: !!g.geldig_tot && g.geldig_tot < todayIso, tab: "meetstaat" }));
  if (typeof voorstellenOpen === "function") voorstellenOpen().filter(v => v.project_id === pid).forEach(v => r.bros.push({ txt: (v.onderwerp === "klacht" ? "Klacht: " : "Vraag: ") + (v.titel || ""), laat: v.urgentie === "hoog", tab: "vragen" }));
  if (typeof oOpenFb === "function") { const n = oOpenFb(pid).length; if (n) r.bros.push({ txt: n === 1 ? "1 reactie van de klant op het ontwerp" : n + " reacties van de klant op het ontwerp", tab: "ontwerp" }); }
  if (typeof ptTeller === "function") { const n = ptTeller(pid); if (n) r.klant.push({ txt: n === 1 ? "1 productietekening ter goedkeuring" : n + " productietekeningen ter goedkeuring", tab: "productie" }); }
  if (typeof nsKlaar === "function" && nsKlaar() && typeof nsTeller === "function") { const n = nsTeller(pid); if (n) r.bros.push({ txt: n === 1 ? "1 naservicepunt vraagt actie" : n + " naservicepunten vragen actie", tab: "naservice" }); }
  if (typeof opKlaar === "function" && opKlaar() && typeof opTeller === "function") { const n = opTeller(pid); if (n) r.bros.push({ txt: n === 1 ? "1 opleverpunt of PV open" : n + " opleverpunten open", tab: "oplevering" }); }
  if (typeof uvBevestiging === "function") tasksOf(pid).filter(t => t.status !== "done" && t.contact_id && !cpKlantContact(t.contact_id) && t.start && t.start >= todayIso && t.start <= addDays(todayIso, 21) && uvBevestiging(t) !== "ok")
    .forEach(t => (uvBevestiging(t) === "nee" ? r.bros : r.aannemer).push({ txt: (uvBevestiging(t) === "nee" ? "Aannemer kan niet: " : "Datum bevestigen: ") + t.titel, sub: cpContact(t.contact_id) + " · " + fmt(t.start), laat: uvBevestiging(t) === "nee", edit: t.id }));
  if (isBeheer() && typeof rgTeBekijken === "function") rgTeBekijken(pid).forEach(t => r.bros.push({ txt: "Urenstaat klaar: " + t.titel, sub: "vorderen in regie of vergelijken", tab: "facturatie" }));   // 2.1 (regie.js)
  CP.cache[pid] = r; return r;
}
/** kolom "Aan zet" in de projectenlijst */
function cpAanZetCel(p) {
  if (p.intern) return "";
  const o = cpOpen(p); const st = (k) => o[k].length ? `<span class="az ${AANZET[k === "aannemer" ? "aannemer" : k][1]}${o[k].some(x => x.laat) ? " az-laat" : ""}" title="${esc(AANZET[k][0] + ": " + o[k].slice(0, 6).map(x => x.txt).join(" · "))}"><b>${o[k].length}</b> ${k === "bros" ? "BROS" : k}</span>` : "";
  return st("bros") + st("klant") + st("aannemer") || `<span class="muted" style="font-size:12px">—</span>`;
}
function cpItem(x, pid) {
  const doel = x.edit ? `data-edit-task="${x.edit}"` : `data-ptab="${esc(x.tab)}"`;
  return `<li${x.laat ? ' class="cp-laat"' : ""}><a href="#" ${doel}>${esc(x.txt)}</a>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</li>`;
}
function vCockpit(p) {
  const o = cpOpen(p); const stand = cpStand(p);
  const open = tasksOf(p.id).filter(t => t.status !== "done");
  const volgende = open.filter(t => !t.contact_id).sort((a, b) => (a.start || a.eind || "9").localeCompare(b.start || b.eind || "9"))[0];
  const afspraak = open.filter(t => t.afspraak && (t.start || t.eind) >= todayIso).sort((a, b) => (a.start || a.eind).localeCompare(b.start || b.eind))[0];
  const [st, en] = projSpan(p); const tot = addDays(todayIso, 13);
  const komend = open.filter(t => t.start && t.start <= tot && (t.eind || t.start) >= todayIso).sort((a, b) => a.start.localeCompare(b.start));
  const wie = (t) => t.assignee ? userById(t.assignee).name : t.contact_id ? cpContact(t.contact_id) : "niemand";
  const inz = (t) => Object.values(S.inzet || {}).filter(i => i.taak_id === t.id && i.datum >= todayIso && i.datum <= tot).sort((a, b) => a.datum.localeCompare(b.datum));
  const kol = (k, titel) => `<div class="panel cp-kol"><div class="panel-head"><h3>${azPill(k, o[k].length)}</h3></div><div class="panel-body">${o[k].length ? `<ul class="cp-l">${o[k].slice(0, 12).map(x => cpItem(x, p.id)).join("")}</ul>${o[k].length > 12 ? `<div class="muted" style="font-size:12px">en nog ${o[k].length - 12}</div>` : ""}` : `<div class="muted">${titel}</div>`}</div></div>`;
  let geld = "";
  if (isBeheer()) {
    const vs = Object.values(S.vorderingen || {}).filter(v => v.project_id === p.id); const som = (f) => vs.filter(f).reduce((s, v) => s + (Number(v.bedrag_excl) || 0), 0);
    const gef = som(v => v.status === "verzonden" || v.status === "betaald"), bet = som(v => v.status === "betaald"), ki = typeof projKost === "function" ? projKost(p.id, "intern") : 0, f = Number(p.forfait) || 0;
    geld = `<div class="panel"><div class="panel-head"><h3>Financieel in het kort</h3><button class="btn ghost sm" data-ptab="facturatie">Facturatie →</button></div><div class="panel-body"><div class="meta">
      <div><div class="k">Forfait / contract</div><div class="v num">${f ? eur(f) : "—"}</div></div>
      <div><div class="k">Gefactureerd (excl. btw)</div><div class="v num">${eur(gef)}${f ? ` <small class="muted">${Math.round(gef / f * 100)} %</small>` : ""}</div></div>
      <div><div class="k">Nog niet betaald</div><div class="v num">${eur(gef - bet)}</div></div>
      <div><div class="k">Interne kost uren</div><div class="v num">${eur(ki)}</div></div></div></div></div>`;
  }
  return `<div class="cp">
    <div class="grid two" style="margin-bottom:16px">
      <div class="panel"><div class="panel-head"><h3>Waar staat het project?</h3><span class="pill ${stand === "uitvoering" ? "busy" : stand === "nazorg" ? "done" : "todo"}">${stand === "uitvoering" ? "uitvoering" : stand === "nazorg" ? "nazorg" : "ontwerp en offerte"}</span></div><div class="panel-body"><div class="meta">
        <div><div class="k">Fase</div><div class="v">${esc(faseName(p.fase_nr) || "—")}</div></div>
        <div><div class="k">Klant ziet</div><div class="v">${esc(klantStap(p))}</div></div>
        <div><div class="k">Timing</div><div class="v num">${st || en ? fmt(st) + " → " + fmt(en) : "—"}</div></div>
        <div><div class="k">Lead</div><div class="v">${p.lead ? esc(userById(p.lead).name) : "—"}</div></div></div></div></div>
      <div class="panel"><div class="panel-head"><h3>Volgende stap</h3><button class="btn ghost sm" data-ptab="taken">Alle taken →</button></div><div class="panel-body">
        ${volgende ? `<div><a href="#" data-edit-task="${volgende.id}"><b>${esc(volgende.titel)}</b></a><div class="muted" style="font-size:12.5px">${esc(wie(volgende))}${volgende.start || volgende.eind ? " · " + fmt(volgende.start || volgende.eind) + (volgende.eind && volgende.eind !== volgende.start ? " → " + fmt(volgende.eind) : "") : ""}${isLate(volgende) ? ` · <b style="color:var(--crit)">te laat</b>` : ""}</div></div>` : `<div class="muted">Geen open taken voor BROS.</div>`}
        ${afspraak ? `<div style="margin-top:10px">📅 <a href="#" data-edit-task="${afspraak.id}">${esc(afspraak.titel)}</a> <span class="muted" style="font-size:12.5px">· ${fmt(afspraak.start || afspraak.eind)}${afspraak.afspraak_van ? " " + esc(String(afspraak.afspraak_van).slice(0, 5)) : ""}</span></div>` : ""}
        <div class="muted" style="font-size:12px;margin-top:10px">${open.length} open ${open.length === 1 ? "taak" : "taken"} · ${tasksOf(p.id).length - open.length} klaar</div></div></div>
    </div>
    <h3 class="cp-kop">Wie is aan zet?</h3>
    <div class="grid three cp-drie" style="margin-bottom:16px">${kol("bros", "Niets dat op BROS wacht.")}${kol("klant", "Niets dat op de klant wacht.")}${kol("aannemer", "Niets dat op een aannemer wacht.")}</div>
    ${geld}
    <div class="panel" style="margin-top:16px"><div class="panel-head"><h3>De komende 2 weken</h3><button class="btn ghost sm" data-ptab="planning">Planning →</button></div>
      ${komend.length ? `<div class="tw"><table class="t"><tbody>${komend.map(t => { const i = inz(t);
        return `<tr class="click" data-edit-task="${t.id}"><td class="num">${fmt(t.start)}${t.eind && t.eind !== t.start ? " → " + fmt(t.eind) : ""}</td><td>${esc(t.titel)}${i.length ? `<small class="muted" style="display:block">${i.map(x => fmt(x.datum).slice(0, 5) + " " + nl(x.uren) + " u").join(" · ")}</small>` : ""}</td><td>${esc(wie(t))}</td><td>${t.contact_id && !cpKlantContact(t.contact_id) && typeof uvBevestiging === "function" ? ({ ok: '<span class="az az-klaar">bevestigd</span>', nee: '<span class="az az-bros az-laat">kan niet</span>', open: '<span class="az az-aan">nog niet bevestigd</span>' })[uvBevestiging(t)] || "" : ""}</td></tr>`; }).join("")}</tbody></table></div>`
        : `<div class="empty">Niets gepland in de komende 2 weken.</div>`}</div>
  </div>`;
}

/* ---------- gebruiksmeting (script 088) ---------- */
const GB = { laatst: "", data: null, bezig: false, fout: "" };
const gbSleutel = () => S.view === "projecten" && S.project ? "p:" + (S.ptab || "taken") : S.view;
function gbNaRender() {
  try {
    if (!S.me || !["beheer", "medewerker"].includes(S.me.role) || schemaV() < 88 || (typeof tmActief === "function" && tmActief())) return;
    const k = gbSleutel(); if (!k || k === GB.laatst) return; GB.laatst = k;
    sb.rpc("gebruik_tel", { p_scherm: k }).then(() => { }, () => { });
  } catch (e) { }
}
function gbLaden() {
  if (GB.bezig) return; GB.bezig = true;
  sb.from("gebruik").select("user_id,dag,scherm,aantal").gte("dag", addDays(todayIso, -30)).limit(20000).then(({ data, error }) => {
    GB.bezig = false; if (error) { GB.fout = error.message; GB.data = []; } else GB.data = data || []; if (S.view === "instellingen") render(); }, (e) => { GB.bezig = false; GB.fout = String(e); GB.data = []; });
}
const gbNaam = (k) => { const f = FK_ALLES().find(x => x.sch === k); if (f) return f.naam; const h = HUBS.flatMap(x => x.tabs).find(t => t[0] === k); return h ? h[1] : k.startsWith("p:") ? "Project › " + k.slice(2) : k; };
function vGebruikPaneel() {
  if (!isBeheer()) return "";
  if (schemaV() < 88) return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h3>Gebruik</h3><span class="pill st-offerte">script 088 nog niet uitgevoerd</span></div></div>`;
  if (!GB.data) { gbLaden(); return `<div class="panel" style="margin-bottom:16px" data-gebruik="1"><div class="panel-head"><h3>Gebruik (laatste 30 dagen)</h3><span class="muted">laden…</span></div></div>`; }
  const per = {}; GB.data.forEach(r => { const x = per[r.scherm] = per[r.scherm] || { n: 0, wie: new Set(), laatst: "" }; x.n += r.aantal; x.wie.add(r.user_id); if (r.dag > x.laatst) x.laatst = r.dag; });
  const rijen = Object.entries(per).sort((a, b) => b[1].n - a[1].n);
  const start = GB.data.reduce((m, r) => !m || r.dag < m ? r.dag : m, "");
  const nooit = FK_ALLES().filter(f => f.sch && !per[f.sch] && f.rol.includes("b"));
  return `<div class="panel" style="margin-bottom:16px" data-gebruik="1"><div class="panel-head"><div><h3>Gebruik (laatste 30 dagen)</h3><div class="muted" style="font-size:12px;margin-top:2px">Hoe vaak het team een scherm opende${start ? `, gemeten sinds ${fmtLong(start)}` : ""}. Na 2–3 weken zie je wat niemand gebruikt — dat kan dan naar de achtergrond of weg. Enkel beheer ziet dit.</div></div><button class="btn sm" data-act="gb-herlaad">Vernieuwen</button></div>
    ${GB.fout ? `<div class="panel-body err">${esc(GB.fout)}</div>` : ""}
    ${rijen.length ? `<div class="tw"><table class="t"><thead><tr><th>Scherm</th><th class="r">Keer geopend</th><th class="r">Personen</th><th>Laatst</th></tr></thead><tbody>${rijen.map(([k, x]) => `<tr><td>${esc(gbNaam(k))}</td><td class="r num">${x.n}</td><td class="r num">${x.wie.size}</td><td class="num">${fmt(x.laatst)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Nog niets gemeten.</div>`}
    ${rijen.length && nooit.length ? `<div class="panel-body"><b>Nog niet geopend in deze periode:</b> <span class="muted">${nooit.map(f => esc(f.naam)).join(" · ")}</span></div>` : ""}</div>`;
}
/* Instellingen: dagmail voor het team aan/uit (Drive-script dagmailTeam, instellingen 'dagmail') */
function vDagmailPaneel() {
  if (!isBeheer()) return "";
  const aan = !(S.instellingen && S.instellingen.dagmail && S.instellingen.dagmail.value && S.instellingen.dagmail.value.aan === false);
  return `<div class="panel" style="margin-bottom:16px" data-dagmail="1"><div class="panel-head"><div><h3>Dagmail voor het team</h3><div class="muted" style="font-size:12px;margin-top:2px">Elke werkdag rond 7 u één mail per teamlid met wat op hem of haar wacht (enkel als er iets is). Verstuurd door het Drive-script.</div></div>
    <label class="chk"><input type="checkbox" class="sw" data-dagmail-zet="1" ${aan ? "checked" : ""}> ${aan ? "aan" : "uit"}</label></div></div>`;
}
document.addEventListener("change", async (e) => {
  const c = e.target.closest && e.target.closest('[data-dagmail-zet="1"]'); if (!c) return;
  const { data, error } = await sb.from("instellingen").upsert({ key: "dagmail", value: { aan: c.checked } }).select().single();
  if (error) { toast("Niet bewaard: " + error.message, 6000); c.checked = !c.checked; return; }
  S.instellingen.dagmail = data; render(); toast(c.checked ? "Dagmail staat aan" : "Dagmail staat uit");
});
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest('[data-act="gb-herlaad"]'); if (!b) return; e.preventDefault(); e.stopPropagation(); GB.data = null; render(); }, true);

/* ---------- functiekaart ---------- */
/* rol: b = beheer, m = medewerker, a = arbeider (werkportaal), k = klant, x = aannemer; sch = sleutel van de gebruiksmeting */
const FUNCTIEKAART = [
  { plek: "Vandaag", uitleg: "Je startpunt: wat nu van jou gevraagd wordt.", items: [
    { naam: "Te behandelen", sch: "overzicht", rol: "bm", wat: "Alles wat op jou wacht, uit alle projecten: te late taken (in één klik verzetten), vandaag en morgen, vragen en klachten, werfpunten te beoordelen, meerwerk, keuzes, ontvangen prijzen, reacties op het ontwerp, naservice- en opleverpunten, uren te bevestigen. Beheer ook facturen, arbeiders te keuren en de controlelijst van de uitvoering. Daaronder wat wacht op een klant of aannemer." },
    { naam: "Mijn werk", sch: "mijnwerk", rol: "bm", wat: "Al je eigen taken over alle projecten heen, per dag en per week." },
    { naam: "Uren", sch: "uren", rol: "bm", wat: "Je week: uren ingeven of blokken slepen, afspraken als uren bevestigen. Beheer kiest ook een collega." },
    { naam: "Notities", sch: "notities", rol: "bm", wat: "Alle verslagen en notities van alle projecten, met zoeken." } ] },
  { plek: "Projecten", uitleg: "Alles per project. Een project opent op Stand van zaken.", items: [
    { naam: "Projectenlijst", sch: "projecten", rol: "bm", wat: "Alle projecten met status, fase, wie aan zet is (BROS, klant, aannemer — rood = te laat), timing en uren." },
    { naam: "Project › Stand van zaken", sch: "p:cockpit", rol: "bm", wat: "Fase, volgende stap, wat openstaat per partij, de komende 2 weken en (beheer) gefactureerd en nog niet betaald." },
    { naam: "Project › Werk", sch: "p:taken", rol: "bm", wat: "Taken per fase (verantwoordelijken per fase wijzigen), Info (werfadres, bellen, mailen), Planning, Uren (beheer: marge)." },
    { naam: "Project › Ontwerp", sch: "p:ontwerp", rol: "bm", wat: "Ontwerptraject en budgetkompas, productietekeningen ter goedkeuring, Plannen (tekenmodule en Plan2CAD), Renders, Keuzes van de klant." },
    { naam: "Project › Financieel", sch: "p:meetstaat", rol: "bm", wat: "Meetstaat (posten, prijsvragen, klantweergave met toets K) en Facturatie (voorschot, vorderingen per lot, meer- en minwerk, BROS of BIGr). Bovenaan Facturatie (beheer): de urenstaten van de arbeiders — per afgewerkte taak de uren × 70 € naast de meetstaatprijs, te vorderen als meerwerk in regie. Kostprijzen en marges enkel voor beheer." },
    { naam: "Project › Werf", sch: "p:werf", rol: "bm", wat: "Werfbezoeken, werfpunten (ook doorgeven aan een aannemer), werfverslagen, Oplevering (PV en opleverpunten), Naservice, Vragen." },
    { naam: "Project › Dossier", sch: "p:dossier", rol: "bm", wat: "Vergaderingen (opname en verslag), Notities, contacten en portaaltoegang, overeenkomsten, woningdossier, Drive-map en gedeelde documenten." },
    { naam: "Vragen en klachten", sch: "voorstellen", rol: "bm", wat: "De wachtrij met vragen en klachten uit de portalen en de assistent: bevestigen als taak, aanpassen, weigeren of doorgeven aan een aannemer." },
    { naam: "Naservice", sch: "naservice", rol: "bm", wat: "Alle naservicepunten van alle projecten, met wie aan zet is." } ] },
  { plek: "Planning", uitleg: "Drie manieren om dezelfde planning te bekijken.", items: [
    { naam: "Fasen", sch: "planning", rol: "bm", wat: "De Gantt van alle projecten: fasen, taken en aannemers in de tijd." },
    { naam: "Week", sch: "uitvoering", rol: "bm", wat: "De uitvoering per dag: per werf, per persoon (weekbord: slepen), projecten gepland ↔ gewerkt, controlelijst, afwezigheden en feestdagen." },
    { naam: "Lijst", sch: "taken", rol: "bm", wat: "Alle taken met filters op project, persoon, fase en status." } ] },
  { plek: "Financieel", uitleg: "Geld en cijfers.", items: [
    { naam: "Facturen", sch: "aankoop", rol: "b", wat: "Klantfacturen en betalingsherinneringen (niets vertrekt zonder akkoord), aannemersfacturen, Yuki-koppeling (BROS en BIGr)." },
    { naam: "Cijfers", sch: "rapporten", rol: "bm", wat: "Kerncijfers, per project, uren per fase en per medewerker, bron van klanten. Beheer: marges en de financiële planning." } ] },
  { plek: "Mensen", uitleg: "Wie is wie.", items: [
    { naam: "Contacten", sch: "contacten", rol: "bm", wat: "Klanten, aannemers en leveranciers met hun projecten. Portaaltoegang geven doet beheer." },
    { naam: "Team", sch: "team", rol: "bm", wat: "Het team met functie, foto en korte bio (ook zichtbaar voor klanten)." },
    { naam: "Arbeiders", sch: "arbeiders", rol: "b", wat: "Dagstaten (gepland ↔ gedaan), uren en uitgaven keuren, vennootschap (BROS of BIGr) en agenda per arbeider." } ] },
  { plek: "Onder je naam", uitleg: "Rechtsboven.", items: [
    { naam: "Functiekaart", sch: "functiekaart", rol: "bm", wat: "Dit overzicht." },
    { naam: "Instellingen", sch: "instellingen", rol: "b", wat: "Fasen en standaardtaken, postenbibliotheek, Drive, Yuki, vennootschappen, back-up, gebruik van het Planbord." },
    { naam: "Testmodus en wachtwoord", rol: "bm", wat: "Testmodus (beheer) en je wachtwoord wijzigen." } ] },
  { plek: "Portalen", uitleg: "Wat anderen zien. Zij zien nooit kostprijzen of marges.", items: [
    { naam: "Werkportaal (arbeiders)", rol: "ab", wat: "Mijn dag: uren, rijtijd, kilometers, uitgaven met foto en betaalwijze, dag afsluiten; taken en werfadressen. Agenda \"BROS - uitvoeringen\" met elke ingeplande dag." },
    { naam: "Klantenportaal", rol: "kbm", wat: "Planning, meetstaat en akkoord, facturen en betalingen, keuzes, verslagen, documenten, vragen aan de assistent, oplevering en naservice." },
    { naam: "Aannemersportaal", rol: "xbm", wat: "Werfpunten (met foto opgelost melden), planning met datum bevestigen, prijsaanvragen, documenten, facturen, vragen aan BROS." },
    { naam: "Commissieportaal", rol: "b", wat: "Aanbrengers zien enkel hun eigen commissies en uitbetalingen." } ] },
  { plek: "Automatische mails", uitleg: "Wat het Planbord zelf verstuurt.", items: [
    { naam: "Dagmail", rol: "bm", wat: "Elke werkdag rond 7 u één mail per teamlid met wat op hem of haar wacht — enkel als er iets is." },
    { naam: "Facturen opvolgen en bewaking", rol: "b", wat: "Betalingen, herinneringen ter goedkeuring, back-up en werking van het Planbord." },
    { naam: "Arbeiders", rol: "a", wat: "Herinnering om 20 u als de dag niet afgesloten is; mail als je planning van vandaag tot overmorgen wijzigt." },
    { naam: "Klanten", rol: "k", wat: "Weekoverzicht op maandag, gedeelde documenten gebundeld, akkoord, verslagen, facturen." },
    { naam: "Aannemers", rol: "x", wat: "Datum bevestigen, werfpunten met deadline, prijsaanvragen, gedeelde documenten." } ] },
];
const FK_ALLES = () => FUNCTIEKAART.flatMap(s => s.items.map(i => ({ ...i, plek: s.plek })));
const FK = { rol: "" };
const FK_ROL = { "": "Alles", b: "Beheer", m: "Medewerker", a: "Arbeider", k: "Klant", x: "Aannemer" };
function vFunctiekaart() {
  const eigen = S.me && S.me.role === "beheer" ? "b" : "m"; const r = FK.rol === null ? "" : FK.rol || eigen;
  const per = GB.data && isBeheer() ? GB.data.reduce((o, x) => { o[x.scherm] = (o[x.scherm] || 0) + x.aantal; return o; }, {}) : null;
  return `<div class="page-head"><div><div class="eyebrow">Wat staat waar</div><h1>Functiekaart</h1><div class="sub">Vijf vaste plekken bovenaan: <b>Vandaag</b>, <b>Projecten</b>, <b>Planning</b>, <b>Financieel</b> en <b>Mensen</b>. Elke plek heeft een rij tabbladen. Overal dezelfde woorden voor wie aan zet is: ${azPill("bros")} ${azPill("klant")} ${azPill("aannemer")}</div></div></div>
    <div class="mw-chips" role="group" aria-label="Toon voor">${Object.entries(FK_ROL).map(([k, l]) => `<button type="button" data-fk-rol="${k}" aria-pressed="${r === k}">${l}</button>`).join("")}</div>
    <div class="fk">${FUNCTIEKAART.map(s => { const items = s.items.filter(i => !r || i.rol.includes(r)); if (!items.length) return "";
      return `<section class="panel fk-s"><div class="panel-head"><div><h3>${esc(s.plek)}</h3><div class="muted" style="font-size:12px;margin-top:2px">${esc(s.uitleg)}</div></div></div><div class="panel-body"><dl class="fk-l">${items.map(i => `<dt>${i.sch && !i.sch.startsWith("p:") && i.sch !== "functiekaart" && (i.sch !== "instellingen" || isBeheer()) && (!["aankoop", "arbeiders"].includes(i.sch) || isBeheer()) ? `<a href="#" data-nav="${i.sch}">${esc(i.naam)}</a>` : esc(i.naam)}${per && i.sch ? ` <small class="muted">${per[i.sch] || 0}× in 30 d</small>` : ""}</dt><dd>${esc(i.wat)}</dd>`).join("")}</dl></div></section>`; }).join("")}</div>`;
}
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-fk-rol]"); if (!b) return; e.preventDefault(); FK.rol = b.dataset.fkRol === "" ? null : b.dataset.fkRol; render(); });

/* ---------- stijl ---------- */
(function () {
  if (document.getElementById("hub-stijl")) return;
  const s = document.createElement("style"); s.id = "hub-stijl";
  s.textContent = `.hub-sub{display:flex;gap:4px;align-items:center;border-bottom:1px solid var(--line);margin:-4px 0 18px;overflow-x:auto;scrollbar-width:none}
.hub-sub::-webkit-scrollbar{display:none}
.hub-sub button{background:none;border:0;border-bottom:2px solid transparent;padding:9px 12px;cursor:pointer;color:var(--muted);font:inherit;font-weight:500;white-space:nowrap;margin-bottom:-1px}
.hub-sub button:hover{color:var(--ink)}.hub-sub button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--ink);font-weight:600}
.hub-sub .hub-kaart{margin-left:auto;font-size:12.5px;color:var(--muted)}.hub-sub-l{padding:9px 2px;font-weight:600}
.az{display:inline-flex;align-items:baseline;gap:4px;padding:1px 8px;border-radius:999px;font-size:12px;white-space:nowrap;margin:1px 4px 1px 0;border:1px solid transparent}
.az-bros{background:var(--accent-soft);color:var(--accent);font-weight:600}.az-klant{background:var(--warn-soft);color:var(--ink)}.az-aan{background:var(--surface-2);color:var(--ink-2);border-color:var(--line-2)}.az-klaar{background:var(--ok-soft);color:var(--ink)}
.az.az-laat{background:var(--crit-soft);color:var(--crit);border-color:var(--crit)}
.cp-kop{margin:4px 2px 10px;font-size:15px}.grid.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
@media (max-width:900px){.grid.three{grid-template-columns:1fr}}
.cp-l{list-style:none;margin:0;padding:0;display:grid;gap:8px}.cp-l li{line-height:1.35}.cp-l small{display:block;color:var(--muted);font-size:12px}.cp-l li.cp-laat a{color:var(--crit);font-weight:600}
.fk{display:grid;gap:14px}.fk-l{margin:0;display:grid;grid-template-columns:minmax(160px,230px) 1fr;gap:8px 18px}.fk-l dt{font-weight:600}.fk-l dd{margin:0;color:var(--ink-2)}
@media (max-width:700px){.fk-l{grid-template-columns:1fr}.fk-l dd{margin-bottom:8px}}
.wj-anderen .wj-it{opacity:.92}`;
  document.head.appendChild(s);
})();
