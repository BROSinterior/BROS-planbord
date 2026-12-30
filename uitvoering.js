/* =====================================================================
   BROS Planbord — uitvoering.js (v1.98, script 086)
   Scherm "Uitvoering" (Meer ▾): de uitvoeringsplanning nakijken, algemeen en per persoon.
   - Per werf: per project en per dag wie er is — arbeiders (inzet per dag, of nog enkel een periode) en aannemers
     (met hun bevestiging: ✓ bevestigd, ? nog niet bevestigd, ✕ kan niet).
   - Per persoon: per arbeider en per aannemer en per dag op welke werf; overbezette dagen (> 8 u) en inzet op een dag
     van afwezigheid in het rood.
   - Controlelijst: arbeidertaken die nog per dag ingepland moeten worden, onbevestigde of geweigerde datums van
     aannemers, taken zonder iemand, overbezette dagen, inzet tijdens afwezigheid.
   - Inzet per dag: klik op een arbeider bij een taak → uren per dag (de planeenheid voor arbeiders, tabel inzet).
   - Afwezigheden: verlof, ziek, opleiding per persoon; feestdagen, bouwverlof en weerverlet voor iedereen.
   1.99 (script 087):
   - Per persoon is een weekbord: sleep een dag naar een andere dag of een andere arbeider, of sleep een taak uit
     "Nog in te plannen" op een dag (de taak gaat naar die arbeider, met de resterende uren, max. 8 u). De periode van de
     taak schuift mee als een dag erbuiten valt. Enkel op een computer (op een gsm: tik en kies).
   - Projecten: per project en per taak gepland ↔ ingepland ↔ gewerkt (uren van de arbeiders, ook rijtijd).
   - Controlelijst: ook dagen van de voorbije week die gepland waren maar waarvoor niets ingegeven werd.
   Op een smal scherm (gsm): een lijst per dag. Geladen vóór app.js; app.js roept vUitvoering aan.
   ===================================================================== */
const UV = { week: null, weken: 1, modus: "werf", toonControle: true };
const uvKlaar = () => typeof schemaV === "function" && schemaV() >= 86 && !!S.inzet && !!S.afwezigheden;
const uvIso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const uvPlus = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return uvIso(d); };
const uvMaandag = (iso) => { const d = new Date(iso + "T12:00:00"); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return uvIso(d); };
const uvDagNaam = (iso) => ["zo", "ma", "di", "wo", "do", "vr", "za"][new Date(iso + "T12:00:00").getDay()];
const uvWeekend = (iso) => { const g = new Date(iso + "T12:00:00").getDay(); return g === 0 || g === 6; };
const uvKleur = (pid) => typeof uwKleur === "function" ? uwKleur(pid) : "#8A8F8B";
const UV_AFW = { verlof: "Verlof", ziek: "Ziek", opleiding: "Opleiding", weerverlet: "Weerverlet", feestdag: "Feestdag", bouwverlof: "Bouwverlof", andere: "Afwezig" };
const uvArbeiders = () => Object.values(S.profiles || {}).filter(u => u.role === "arbeider" && u.active !== false).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
const uvIsAannemer = (cid) => { const c = (S.contacten || {})[cid]; return !!c && c.soort !== "klant"; };
const uvOp = (t, d) => !!t.start && t.start <= d && (t.eind && t.eind >= t.start ? t.eind : t.start) >= d;
const uvAfw = (uid, d) => Object.values(S.afwezigheden || {}).filter(a => (a.user_id === uid || !a.user_id) && a.van <= d && a.tot >= d);
const uvAlgemeen = (d) => Object.values(S.afwezigheden || {}).filter(a => !a.user_id && a.van <= d && a.tot >= d);
const uvInzetVan = (tid, uid) => Object.values(S.inzet || {}).filter(i => i.taak_id === tid && i.user_id === uid);
const uvBevestiging = (t) => { if (!t.contact_id) return ""; const zelfde = t.aannemer_bevestigd_start === t.start && t.aannemer_bevestigd_eind === t.eind; return zelfde && t.aannemer_bevestiging === "ok" ? "ok" : zelfde && t.aannemer_bevestiging === "nee" ? "nee" : "open"; };
const UV_BEV = { ok: ["✓", "bevestigd", "var(--ok)"], open: ["?", "nog niet bevestigd", "var(--warn)"], nee: ["✕", "kan niet", "var(--crit)"] };
function uvDagen() { const v = UV.week || uvMaandag(todayIso); const l = []; for (let i = 0; i < 7 * UV.weken; i++) l.push(uvPlus(v, i)); return l; }
/* wat er op een dag gebeurt: arbeiders (inzet of periode) en aannemers, per taak */
function uvItems(dagen) {
  const van = dagen[0], tot = dagen[dagen.length - 1]; const uit = [];
  Object.values(S.taken || {}).forEach(t => {
    if (!t.start || t.start > tot || (t.eind || t.start) < van) return;
    const p = S.projecten[t.project_id]; if (!p) return;
    const arb = t.assignee && (S.profiles[t.assignee] || {}).role === "arbeider";
    if (arb) {
      const inz = uvInzetVan(t.id, t.assignee);
      dagen.forEach(d => { const i = inz.find(x => x.datum === d);
        if (i) uit.push({ d, t, p, soort: "arbeider", wie: t.assignee, uren: Number(i.uren), inzet: true });
        else if (!inz.length && uvOp(t, d) && !uvWeekend(d)) uit.push({ d, t, p, soort: "arbeider", wie: t.assignee, uren: null, inzet: false }); });
    } else if (t.contact_id && uvIsAannemer(t.contact_id)) dagen.forEach(d => { if (uvOp(t, d) && !uvWeekend(d)) uit.push({ d, t, p, soort: "aannemer", wie: t.contact_id, bev: uvBevestiging(t) }); });
  });
  // inzet op dagen buiten de periode van de taak telt ook
  Object.values(S.inzet || {}).filter(i => i.datum >= van && i.datum <= tot && !uit.some(x => x.inzet && x.t.id === i.taak_id && x.wie === i.user_id && x.d === i.datum)).forEach(i => {
    const t = S.taken[i.taak_id]; const p = t && S.projecten[t.project_id]; if (t && p) uit.push({ d: i.datum, t, p, soort: "arbeider", wie: i.user_id, uren: Number(i.uren), inzet: true }); });
  return uit;
}
const uvNaam = (x) => x.soort === "arbeider" ? ((S.profiles[x.wie] || {}).name || "—").split(" ")[0] : (((S.contacten || {})[x.wie] || {}).naam || "Aannemer");
function uvChip(x, metProject) {
  const titel = `${projName(x.p)} · ${x.t.titel}${x.soort === "aannemer" ? " · " + UV_BEV[x.bev][1] + (x.bev === "nee" && x.t.aannemer_reden ? ": " + x.t.aannemer_reden : "") : x.inzet ? "" : " · nog niet per dag ingepland"}`;
  const label = metProject ? esc((x.p.klant || projName(x.p)).slice(0, 22)) : esc(uvNaam(x));
  const extra = x.soort === "arbeider" ? (x.inzet ? ` <b>${nl(x.uren)} u</b>` : ` <span class="muted">periode</span>`) : ` <b style="color:${UV_BEV[x.bev][2]}">${UV_BEV[x.bev][0]}</b>`;
  const act = x.soort === "arbeider" ? `data-uv-inzet="${x.t.id}"` : `data-edit-task="${x.t.id}"`;
  const sleep = UV.modus === "persoon" && x.soort === "arbeider" && window.innerWidth >= 760 ? ` draggable="true" data-sleep="${x.inzet ? "inzet:" + ((Object.values(S.inzet).find(i => i.taak_id === x.t.id && i.user_id === x.wie && i.datum === x.d) || {}).id || "") : "taak:" + x.t.id}"` : "";
  return `<button type="button"${sleep} class="uv-chip${x.soort === "arbeider" && !x.inzet ? " uv-periode" : ""}${x.soort === "aannemer" ? " uv-aan" : ""}" ${act} title="${esc(titel)}" style="--k:${uvKleur(x.p.id)}">${label}${extra}</button>`;
}
/* controlelijst: wat nog moet gebeuren voor de planning klopt (deze en volgende 2 weken) */
function uvControle() {
  const van = todayIso, tot = uvPlus(todayIso, 20); const l = [];
  Object.values(S.taken || {}).filter(t => t.status !== "done" && t.start && t.start <= tot && (t.eind || t.start) >= van && S.projecten[t.project_id]).forEach(t => {
    const p = S.projecten[t.project_id];
    if (t.assignee && (S.profiles[t.assignee] || {}).role === "arbeider" && !uvInzetVan(t.id, t.assignee).length)
      l.push({ ernst: 1, html: `<b>${esc((S.profiles[t.assignee] || {}).name || "")}</b> · ${esc(t.titel)} <span class="muted">(${esc(projName(p))}, ${fmt(t.start)}–${fmt(t.eind || t.start)})</span> — nog niet per dag ingepland`, act: `data-uv-inzet="${t.id}"` });
    if (t.contact_id && uvIsAannemer(t.contact_id)) { const b = uvBevestiging(t);
      if (b !== "ok") l.push({ ernst: b === "nee" ? 0 : 2, html: `<b>${esc(S.contacten[t.contact_id].naam)}</b> · ${esc(t.titel)} <span class="muted">(${esc(projName(p))}, ${fmt(t.start)}–${fmt(t.eind || t.start)})</span> — ${b === "nee" ? `<b style="color:var(--crit)">kan niet</b>${t.aannemer_reden ? ": " + esc(t.aannemer_reden) : ""}` : "datum nog niet bevestigd"}`, act: `data-edit-task="${t.id}"` }); }
    if (!t.assignee && !t.contact_id && Number(t.uren_gepland) > 0) l.push({ ernst: 1, html: `${esc(t.titel)} <span class="muted">(${esc(projName(p))}, ${fmt(t.start)})</span> — niemand toegewezen`, act: `data-edit-task="${t.id}"` });
  });
  const dagen = []; for (let i = 0; i <= 20; i++) dagen.push(uvPlus(van, i));
  uvArbeiders().forEach(u => dagen.forEach(d => { const inz = Object.values(S.inzet || {}).filter(i => i.user_id === u.id && i.datum === d); if (!inz.length) return;
    const som = inz.reduce((s, i) => s + Number(i.uren), 0); const afw = uvAfw(u.id, d);
    if (som > 8.01) l.push({ ernst: 0, html: `<b>${esc(u.name)}</b> · ${uvDagNaam(d)} ${fmt(d)}: ${nl(som)} u ingepland (meer dan 8 u)`, act: `data-uv-inzet="${inz[0].taak_id}"` });
    if (afw.length) l.push({ ernst: 0, html: `<b>${esc(u.name)}</b> · ${uvDagNaam(d)} ${fmt(d)}: ingepland tijdens ${esc(UV_AFW[afw[0].soort].toLowerCase())}${afw[0].notitie ? " (" + esc(afw[0].notitie) + ")" : ""}`, act: `data-uv-inzet="${inz[0].taak_id}"` }); }));
  // 1.99: gepland maar niets ingegeven (voorbije 7 werkdagen)
  for (let i = 1; i <= 7; i++) { const d = uvPlus(todayIso, -i); if (uvWeekend(d)) continue;
    uvArbeiders().forEach(u => { const inz = Object.values(S.inzet || {}).filter(x => x.user_id === u.id && x.datum === d); if (!inz.length) return;
      const ing = Object.values(S.werk_uren || {}).some(w => w.user_id === u.id && w.datum === d && w.status !== "teruggestuurd");
      const wd = (S.werk_dagen || {})[u.id + "|" + d];
      if (!ing && !(wd && wd.afgesloten_op)) l.push({ ernst: 0, html: `<b>${esc(u.name)}</b> · ${uvDagNaam(d)} ${fmt(d)}: ${nl(inz.reduce((s2, x) => s2 + Number(x.uren), 0))} u gepland, niets ingegeven`, act: `data-uv-inzet="${inz[0].taak_id}"` }); }); }
  return l.sort((a, b) => a.ernst - b.ernst);
}
/* 1.99: wat nog in te plannen is — taken van arbeiders zonder inzet, en taken met geplande uren zonder iemand (komende 6 weken) */
function uvTeplannen() {
  const tot = uvPlus(todayIso, 42);
  return Object.values(S.taken || {}).filter(t => { const p = S.projecten[t.project_id]; if (!p || t.status === "done" || p.status === "afgerond" || p.status === "verloren" || p.intern) return false;
    if (t.start && t.start > tot) return false; if (t.eind && t.eind < uvPlus(todayIso, -7)) return false;
    const arb = t.assignee && (S.profiles[t.assignee] || {}).role === "arbeider";
    return arb ? !uvInzetVan(t.id, t.assignee).length : (!t.assignee && !t.contact_id && Number(t.uren_gepland) > 0 && !!t.start); })
    .sort((a, b) => (a.start || "9").localeCompare(b.start || "9"));
}
/* 1.99: gepland ↔ ingepland ↔ gewerkt per project en per taak (arbeiders) */
function uvProjecten() {
  const per = {};
  Object.values(S.taken || {}).filter(t => t.assignee && (S.profiles[t.assignee] || {}).role === "arbeider" && S.projecten[t.project_id]).forEach(t => (per[t.project_id] = per[t.project_id] || []).push(t));
  const wu = Object.values(S.werk_uren || {}).filter(w => w.status !== "teruggestuurd");
  const pids = Object.keys(per).filter(pid => per[pid].some(t => t.status !== "done") || wu.some(w => w.project_id === pid && w.datum >= uvPlus(todayIso, -30))).sort((a, b) => projName(S.projecten[a]).localeCompare(projName(S.projecten[b])));
  const kl = (gew, gep) => gep > 0 && gew > gep * 1.1 + 0.01 ? "color:var(--crit);font-weight:700" : gep > 0 && gew > gep * 0.9 ? "color:var(--warn)" : "";
  if (!pids.length) return `<div class="panel"><div class="empty"><b>Nog geen taken van arbeiders</b>Wijs taken toe aan een arbeider en plan ze per dag in.</div></div>`;
  return `<div class="tw"><table class="t"><thead><tr><th>Project / taak</th><th class="r">Gepland</th><th class="r">Ingepland</th><th class="r">Gewerkt</th><th class="r">Verschil</th></tr></thead><tbody>${pids.map(pid => {
    const ts = per[pid].sort((a, b) => (a.start || "9").localeCompare(b.start || "9"));
    const rij = (t) => { const gep = Number(t.uren_gepland) || 0, inz = uvInzetVan(t.id, t.assignee).reduce((s2, i) => s2 + Number(i.uren), 0), gew = wu.filter(w => w.taak_id === t.id).reduce((s2, w) => s2 + Number(w.uren), 0);
      return { gep, inz, gew, html: `<tr><td style="padding-left:22px">${esc(t.titel)} <small class="muted">· ${esc(((S.profiles[t.assignee] || {}).name || "").split(" ")[0])}${t.status === "done" ? " · klaar" : ""}</small></td><td class="r num">${nl(gep)} u</td><td class="r num ${Math.abs(inz - gep) > 0.01 && t.status !== "done" ? "" : "muted"}">${nl(inz)} u</td><td class="r num" style="${kl(gew, gep)}">${nl(gew)} u</td><td class="r num" style="${kl(gew, gep)}">${gew - gep > 0 ? "+" : ""}${nl(gew - gep)} u</td></tr>` }; };
    const rs = ts.map(rij); const rijtijd = wu.filter(w => w.project_id === pid && w.soort === "rijtijd").reduce((s2, w) => s2 + Number(w.uren), 0);
    const andere = wu.filter(w => w.project_id === pid && !w.taak_id && w.soort !== "rijtijd").reduce((s2, w) => s2 + Number(w.uren), 0);
    const G = rs.reduce((s2, r) => s2 + r.gep, 0), I = rs.reduce((s2, r) => s2 + r.inz, 0), W = rs.reduce((s2, r) => s2 + r.gew, 0) + rijtijd + andere;
    return `<tr class="tot" data-uvproj="${pid}"><td style="border-left:4px solid ${uvKleur(pid)}"><b>${esc(projName(S.projecten[pid]))}</b></td><td class="r num"><b>${nl(G)} u</b></td><td class="r num">${nl(I)} u</td><td class="r num" style="${kl(W, G)}"><b>${nl(W)} u</b></td><td class="r num" style="${kl(W, G)}">${W - G > 0 ? "+" : ""}${nl(W - G)} u</td></tr>${rs.map(r => r.html).join("")}
      ${rijtijd ? `<tr><td style="padding-left:22px" class="muted">Rijtijd</td><td></td><td></td><td class="r num">${nl(rijtijd)} u</td><td></td></tr>` : ""}${andere ? `<tr><td style="padding-left:22px" class="muted">Andere uren (zonder taak)</td><td></td><td></td><td class="r num">${nl(andere)} u</td><td></td></tr>` : ""}`; }).join("")}</tbody></table></div>
    <p class="muted" style="font-size:12px;margin:6px 2px 0">Gewerkt = ingediende en goedgekeurde uren van de arbeiders (rijtijd en uren zonder taak tellen mee bij het project). Oranje: meer dan 90 % van het geplande; rood: meer dan 10 % erover.</p>`;
}
function vUitvoering() {
  if (!uvKlaar()) return `<div class="page-head"><div><h1>Uitvoering</h1></div></div><div class="panel"><div class="empty"><b>Nog niet actief</b>Voer databasescript 086 uit in Supabase en herlaad.</div></div>`;
  const dagen = uvDagen(); const items = uvItems(dagen); const gsm = window.innerWidth < 760;
  const toon = dagen.filter(d => !uvWeekend(d) || items.some(x => x.d === d));
  const kop = (d) => { const alg = uvAlgemeen(d); return `<th class="uv-dag${d === todayIso ? " uv-vandaag" : ""}${alg.length ? " uv-vrij" : ""}"><div>${uvDagNaam(d)} ${fmt(d)}</div>${alg.map(a => `<small title="${esc(a.notitie)}">${esc(a.soort === "feestdag" ? a.notitie || "Feestdag" : UV_AFW[a.soort])}</small>`).join("")}</th>`; };
  const ctrl = uvControle();
  const controle = `<details class="panel" style="margin-bottom:14px" ${UV.toonControle ? "open" : ""} data-uv-ctrl><summary class="panel-head" style="cursor:pointer"><h3>Controlelijst <span class="cnt"${ctrl.length ? ' style="background:var(--crit);color:#fff"' : ""}>${ctrl.length}</span></h3><span class="muted" style="font-size:12px">vandaag + 3 weken</span></summary>
    <div class="panel-body">${ctrl.length ? `<ul class="uv-ctrl">${ctrl.slice(0, 40).map(c => `<li class="e${c.ernst}"><a href="#" ${c.act}>${c.html}</a></li>`).join("")}</ul>` : `<div class="muted">Alles klopt: elke taak heeft iemand, arbeiders staan per dag ingepland en aannemers bevestigden hun datum.</div>`}</div></details>`;
  let rooster;
  if (gsm) {   // smal scherm: lijst per dag
    rooster = toon.map(d => { const op = items.filter(x => x.d === d); const alg = uvAlgemeen(d);
      return `<div class="panel" style="margin-bottom:10px"><div class="panel-head"><h3>${uvDagNaam(d)} ${fmtLong(d)}${alg.length ? ` <span class="pill">${esc(alg.map(a => a.soort === "feestdag" ? a.notitie || "Feestdag" : UV_AFW[a.soort]).join(", "))}</span>` : ""}</h3></div><div class="panel-body">${op.length ? [...new Set(op.map(x => x.p.id))].map(pid => `<div class="uv-lijst"><b style="border-left:4px solid ${uvKleur(pid)};padding-left:6px">${esc(projName(S.projecten[pid]))}</b><div>${op.filter(x => x.p.id === pid).map(x => uvChip(x, false)).join("")}</div></div>`).join("") : `<span class="muted">Niemand ingepland</span>`}</div></div>`; }).join("");
  } else if (UV.modus === "persoon") {
    const rijen = uvArbeiders().map(u => ({ soort: "arbeider", id: u.id, naam: u.name })).concat([...new Set(items.filter(x => x.soort === "aannemer").map(x => x.wie))].map(c => ({ soort: "aannemer", id: c, naam: (S.contacten[c] || {}).naam || "Aannemer" })).sort((a, b) => a.naam.localeCompare(b.naam)));
    rooster = `<div class="tw"><table class="t uv-tabel"><thead><tr><th class="uv-rij">Wie</th>${toon.map(kop).join("")}</tr></thead><tbody>${rijen.length ? rijen.map(r => `<tr><td class="uv-rij"><b>${esc(r.naam)}</b><small class="muted" style="display:block">${r.soort === "arbeider" ? "arbeider" : "aannemer"}</small></td>${toon.map(d => {
      const op = items.filter(x => x.d === d && x.soort === r.soort && x.wie === r.id); const afw = r.soort === "arbeider" ? uvAfw(r.id, d).filter(a => a.user_id) : [];
      const som = op.reduce((s, x) => s + (x.uren || 0), 0); const fout = r.soort === "arbeider" && (som > 8.01 || (afw.length && op.some(x => x.inzet)));
      return `<td class="uv-cel${fout ? " uv-fout" : ""}${afw.length ? " uv-afw" : ""}"${r.soort === "arbeider" ? ` data-drop="${r.id}|${d}"` : ""}>${afw.map(a => `<small class="uv-afwtag">${esc(UV_AFW[a.soort])}</small>`).join("")}${op.map(x => uvChip(x, true)).join("")}${r.soort === "arbeider" && op.some(x => x.inzet) ? `<small class="uv-som">${nl(som)} / 8 u</small>` : ""}</td>`; }).join("")}</tr>`).join("") : `<tr><td colspan="${toon.length + 1}" class="muted">Geen arbeiders of aannemers ingepland.</td></tr>`}</tbody></table></div>`;
    const bak = uvTeplannen();
    rooster = `<div class="panel" style="margin-bottom:12px"><div class="panel-head"><div><h3>Nog in te plannen <span class="cnt">${bak.length}</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Sleep een taak op een dag van een arbeider: ze gaat naar hem, met de resterende uren (max. 8 u). Sleep een ingeplande dag naar een andere dag of arbeider om te verzetten.</div></div></div>
      <div class="panel-body uv-bak">${bak.length ? bak.map(t => { const p = S.projecten[t.project_id]; const wie = t.assignee ? ((S.profiles[t.assignee] || {}).name || "").split(" ")[0] : "niemand";
        return `<button type="button" class="uv-chip uv-periode" draggable="true" data-sleep="taak:${t.id}" ${t.assignee ? `data-uv-inzet="${t.id}"` : `data-edit-task="${t.id}"`} style="--k:${uvKleur(p.id)}" title="${esc(projName(p) + " · " + t.titel)}">${esc((p.klant || "").slice(0, 18))} · ${esc(t.titel.slice(0, 28))} <span class="muted">${nl(t.uren_gepland || 0)} u · ${esc(wie)}${t.start ? " · " + fmt(t.start) : ""}</span></button>`; }).join("") : `<span class="muted">Alles is ingepland.</span>`}</div></div>` + rooster;
  } else if (UV.modus === "projecten") {
    rooster = uvProjecten();
  } else {
    const pids = [...new Set(items.map(x => x.p.id))].sort((a, b) => projName(S.projecten[a]).localeCompare(projName(S.projecten[b])));
    rooster = `<div class="tw"><table class="t uv-tabel"><thead><tr><th class="uv-rij">Werf</th>${toon.map(kop).join("")}</tr></thead><tbody>${pids.length ? pids.map(pid => { const p = S.projecten[pid];
      return `<tr><td class="uv-rij" style="border-left:4px solid ${uvKleur(pid)}"><b>${esc(projName(p))}</b><small class="muted" style="display:block">${esc(p.adres || "")}</small></td>${toon.map(d => `<td class="uv-cel">${items.filter(x => x.d === d && x.p.id === pid).sort((a, b) => a.soort.localeCompare(b.soort)).map(x => uvChip(x, false)).join("")}</td>`).join("")}</tr>`; }).join("")
      : `<tr><td colspan="${toon.length + 1}" class="muted">Deze ${UV.weken === 1 ? "week" : "periode"} staat er niemand van de uitvoering ingepland.</td></tr>`}</tbody></table></div>`;
  }
  const afwL = Object.values(S.afwezigheden).filter(a => a.tot >= todayIso && a.van <= uvPlus(todayIso, 90) && !(a.soort === "feestdag" && !a.user_id && a.van > uvPlus(todayIso, 45))).sort((a, b) => a.van.localeCompare(b.van));
  const afw = `<div class="panel" style="margin-top:14px"><div class="panel-head"><div><h3>Afwezigheden</h3><div class="muted" style="font-size:12px;margin-top:2px">Verlof, ziek, opleiding per persoon; feestdagen, bouwverlof en weerverlet voor iedereen. De komende 3 maanden.</div></div><div class="actions"><button class="btn sm" data-uv="afw-nieuw">+ Afwezigheid</button></div></div>
    ${afwL.length ? `<div class="tw"><table class="t"><tbody>${afwL.map(a => `<tr><td class="num">${fmt(a.van)}${a.tot !== a.van ? " – " + fmt(a.tot) : ""}</td><td><b>${a.user_id ? esc((S.profiles[a.user_id] || {}).name || "—") : "Iedereen"}</b></td><td>${esc(UV_AFW[a.soort])}${a.notitie ? ` <span class="muted">· ${esc(a.notitie)}</span>` : ""}</td><td class="r"><button class="btn ghost sm danger" data-uv="afw-weg" data-id="${a.id}" aria-label="Verwijderen">✕</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Geen afwezigheden gepland.</div>`}</div>`;
  const v = UV.week || uvMaandag(todayIso);
  return `<div class="page-head"><div><div class="eyebrow">${UV.weken === 1 ? "Week van " + fmtLong(v) : fmtLong(v) + " – " + fmtLong(uvPlus(v, 13))}</div><h1>Uitvoering</h1></div>
      <div class="actions" style="flex-wrap:wrap"><div class="seg-row">${gsm ? "" : [["werf", "Per werf"], ["persoon", "Per persoon"], ["projecten", "Projecten"]].map(([k, l]) => `<button class="btn sm ${UV.modus === k ? "primary" : ""}" data-uv="modus" data-m="${k}">${l}</button>`).join("")}</div>
        <button class="btn sm" data-uv="week" data-n="-1" aria-label="Vorige week">‹</button><button class="btn sm" data-uv="vandaag">Deze week</button><button class="btn sm" data-uv="week" data-n="1" aria-label="Volgende week">›</button>
        <button class="btn sm ${UV.weken === 2 ? "primary" : ""}" data-uv="weken">2 weken</button></div></div>
    <div class="muted" style="font-size:12px;margin:-6px 0 12px">Arbeider: <b>uren</b> = per dag ingepland, <span class="uv-periode" style="padding:0 6px;border-radius:6px">periode</span> = nog niet per dag (klik om in te plannen). Aannemer: <b style="color:var(--ok)">✓</b> bevestigd · <b style="color:var(--warn)">?</b> nog niet bevestigd · <b style="color:var(--crit)">✕</b> kan niet.</div>
    ${controle}${rooster}${afw}`;
}
/* inzet per dag voor een taak van een arbeider */
function uvInzetForm(tid) {
  const t = S.taken[tid]; if (!t) return; const uid = t.assignee; const u = S.profiles[uid]; UV.formTaak = tid;
  if (!u || u.role !== "arbeider") return toast("Deze taak staat (niet meer) bij een arbeider — wijs ze eerst toe.");
  const start = t.start || todayIso, eind = t.eind && t.eind >= start ? t.eind : start; const inz = uvInzetVan(t.id, uid);
  const dagen = []; for (let d = start; d <= eind && dagen.length < 62; d = uvPlus(d, 1)) if (!uvWeekend(d) || inz.some(i => i.datum === d)) dagen.push(d);
  inz.forEach(i => { if (!dagen.includes(i.datum)) dagen.push(i.datum); }); dagen.sort();
  const elders = (d) => Object.values(S.inzet).filter(i => i.user_id === uid && i.datum === d && i.taak_id !== t.id).reduce((s, i) => s + Number(i.uren), 0);
  openModal(`Inzet per dag — ${u.name}`, `<div class="form-grid"><div class="field span2"><div class="muted" style="font-size:13px"><b>${esc(t.titel)}</b> · ${esc(projName(S.projecten[t.project_id]))} · ${fmt(start)}–${fmt(eind)} · <b>${nl(t.uren_gepland || 0)} u</b> gepland</div></div>
    <div class="field span2"><table class="t" id="uv_inzet"><thead><tr><th>Dag</th><th class="r">Uren</th><th>Elders / afwezig</th></tr></thead><tbody>${dagen.map(d => { const i = inz.find(x => x.datum === d); const afw = uvAfw(uid, d); const e = elders(d);
      return `<tr><td class="num">${uvDagNaam(d)} ${fmt(d)}</td><td class="r"><input class="num" data-uv-dag="${d}" value="${i ? String(i.uren).replace(".", ",") : ""}" inputmode="decimal" style="width:70px;text-align:right" placeholder="—"></td><td class="muted" style="font-size:12px">${e ? nl(e) + " u op een andere taak" : ""}${afw.length ? `<span style="color:var(--crit)">${esc(afw.map(a => a.soort === "feestdag" ? a.notitie || "Feestdag" : UV_AFW[a.soort]).join(", "))}</span>` : ""}</td></tr>`; }).join("")}</tbody></table>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px"><button type="button" class="btn sm" data-uv="verdeel">Verdeel ${nl(t.uren_gepland || 0)} u over de vrije werkdagen</button><span class="muted" style="font-size:12px" id="uv_tot"></span></div>
      <small class="muted">Leeg = die dag niet op deze taak. De arbeider ziet de dagen in zijn werkportaal en in de agenda "BROS - uitvoeringen".</small></div></div>`, {
    wide: true, saveLabel: "Bewaren", onSave: async () => {
      const rijen = [...document.querySelectorAll("[data-uv-dag]")].map(inp => ({ d: inp.dataset.uvDag, v: String(inp.value || "").trim().replace(",", ".") }));
      if (rijen.some(r => r.v && (isNaN(Number(r.v)) || Number(r.v) <= 0 || Number(r.v) > 14))) { toast("Uren per dag: tussen 0 en 14."); return false; }
      const weg = inz.filter(i => !rijen.some(r => r.d === i.datum && r.v)); const zet = rijen.filter(r => r.v).map(r => ({ taak_id: t.id, user_id: uid, datum: r.d, uren: Math.round(Number(r.v) * 100) / 100 }));
      if (weg.length) { const { error } = await sb.from("inzet").delete().in("id", weg.map(i => i.id)); if (error) { toast(error.message, 7000); return false; } weg.forEach(i => delete S.inzet[i.id]); }
      if (zet.length) { const { data, error } = await sb.from("inzet").upsert(zet, { onConflict: "taak_id,user_id,datum" }).select(); if (error) { toast(error.message, 7000); return false; } (data || []).forEach(r => S.inzet[r.id] = r); }
      if (typeof arbNaTaak === "function") arbNaTaak({ ...t, notitie: "~" }, t);   // agenda bijwerken (de dagen staan in de beschrijving)
      render(); toast(zet.length ? `${zet.length} ${zet.length === 1 ? "dag" : "dagen"} ingepland (${nl(zet.reduce((s, r) => s + r.uren, 0))} u)` : "Inzet verwijderd");
    } });
  const tot = () => { const s = [...document.querySelectorAll("[data-uv-dag]")].reduce((a, i) => a + (Number(String(i.value || "").replace(",", ".")) || 0), 0); const el = $("#uv_tot"); if (el) el.textContent = `Samen ${nl(s)} u van ${nl(t.uren_gepland || 0)} u gepland`; };
  document.querySelectorAll("[data-uv-dag]").forEach(i => i.addEventListener("input", tot)); tot();
}
function uvAfwForm() {
  const mensen = uvArbeiders().concat(Object.values(S.profiles).filter(u => (u.role === "beheer" || u.role === "medewerker") && u.active !== false).sort((a, b) => (a.name || "").localeCompare(b.name || "")));
  openModal("Afwezigheid", `<div class="form-grid">
    <div class="field span2"><label for="af_wie">Wie</label><select id="af_wie" name="wie"><option value="">Iedereen (feestdag, bouwverlof, weerverlet)</option>${mensen.map(u => `<option value="${u.id}">${esc(u.name)}${u.role === "arbeider" ? " (arbeider)" : ""}</option>`).join("")}</select></div>
    <div class="field"><label for="af_van">Van</label><input id="af_van" name="van" type="date" value="${todayIso}" required></div><div class="field"><label for="af_tot">Tot en met</label><input id="af_tot" name="tot" type="date" value="${todayIso}" required></div>
    <div class="field"><label for="af_soort">Soort</label><select id="af_soort" name="soort">${Object.entries(UV_AFW).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
    <div class="field"><label for="af_not">Notitie</label><input id="af_not" name="notitie" placeholder="bv. regen, vorst, bouwverlof zomer"></div></div>`, { saveLabel: "Bewaren", onSave: async (d) => {
      if (!d.van || !d.tot || d.tot < d.van) { toast("Kies een geldige periode."); return false; }
      if (["feestdag", "bouwverlof", "weerverlet"].includes(d.soort) === false && !d.wie) { toast("Kies voor wie (of kies feestdag, bouwverlof of weerverlet voor iedereen)."); return false; }
      const { data, error } = await sb.from("afwezigheden").insert({ user_id: d.wie || null, van: d.van, tot: d.tot, soort: d.soort, notitie: (d.notitie || "").trim() }).select().single();
      if (error) { toast(error.message, 7000); return false; } S.afwezigheden[data.id] = data; render(); toast("Afwezigheid bewaard");
    } });
}
document.addEventListener("click", async (e) => {
  const iz = e.target.closest && e.target.closest("[data-uv-inzet]"); if (iz) { e.preventDefault(); uvInzetForm(iz.dataset.uvInzet); return; }
  const el = e.target.closest && e.target.closest("[data-uv]"); if (!el) return; const a = el.dataset.uv;
  if (a === "modus") { UV.modus = el.dataset.m; render(); return; }
  if (a === "week") { UV.week = uvPlus(UV.week || uvMaandag(todayIso), 7 * Number(el.dataset.n) * UV.weken); render(); return; }
  if (a === "vandaag") { UV.week = uvMaandag(todayIso); render(); return; }
  if (a === "weken") { UV.weken = UV.weken === 1 ? 2 : 1; render(); return; }
  if (a === "afw-nieuw") { uvAfwForm(); return; }
  if (a === "afw-weg") { const x = S.afwezigheden[el.dataset.id]; if (!x || !confirm(`Afwezigheid ${fmt(x.van)}${x.tot !== x.van ? " – " + fmt(x.tot) : ""} verwijderen?`)) return;
    const { error } = await sb.from("afwezigheden").delete().eq("id", x.id); if (error) return toast(error.message, 7000); delete S.afwezigheden[x.id]; render(); return; }
  if (a === "verdeel") {   // gelijk verdelen over de werkdagen zonder afwezigheid, per kwartier afgerond
    e.preventDefault(); const ins = [...document.querySelectorAll("[data-uv-dag]")]; const tid = S.taken[UV.formTaak];
    const totaal = Number((tid || {}).uren_gepland || 0); const uid = tid && tid.assignee;
    const vrij = ins.filter(i => !uvWeekend(i.dataset.uvDag) && !(uid && uvAfw(uid, i.dataset.uvDag).length)); if (!vrij.length || !(totaal > 0)) { toast("Geen vrije werkdagen of geen geplande uren."); return; }
    const per = Math.floor(Math.min(8, totaal / vrij.length) * 4) / 4; let rest = Math.round((totaal - per * vrij.length) * 4) / 4;
    ins.forEach(i => { i.value = ""; }); vrij.forEach(i => { let v = per; if (rest > 0 && v < 8) { const bij = Math.min(rest, 8 - v); v += bij; rest -= bij; } i.value = v ? String(v).replace(".", ",") : ""; i.dispatchEvent(new Event("input")); });
    return; }
});
/* 1.99: slepen in het weekbord (per persoon) */
document.addEventListener("dragstart", (e) => { const el = e.target.closest && e.target.closest("[data-sleep]"); if (!el) return; e.dataTransfer.setData("text/plain", el.dataset.sleep); e.dataTransfer.effectAllowed = "move"; });
document.addEventListener("dragover", (e) => { const c = e.target.closest && e.target.closest("[data-drop]"); if (!c) return; e.preventDefault(); document.querySelectorAll(".uv-over").forEach(x => x !== c && x.classList.remove("uv-over")); c.classList.add("uv-over"); });
document.addEventListener("dragleave", (e) => { const c = e.target.closest && e.target.closest("[data-drop]"); if (c && !c.contains(e.relatedTarget)) c.classList.remove("uv-over"); });
document.addEventListener("drop", async (e) => {
  const c = e.target.closest && e.target.closest("[data-drop]"); if (!c) return; e.preventDefault(); c.classList.remove("uv-over");
  const [uid, d] = c.dataset.drop.split("|"); const [soort, id] = String(e.dataTransfer.getData("text/plain") || "").split(":"); if (!id) return;
  try { await uvVerzet(soort, id, uid, d); } catch (x) { toast((x && x.message) || String(x), 7000); }
});
async function uvVerzet(soort, id, uid, d) {
  const naam = ((S.profiles[uid] || {}).name || "").split(" ")[0];
  let t, uren;
  if (soort === "inzet") {
    const i = S.inzet[id]; if (!i) return; t = S.taken[i.taak_id]; if (!t) return;
    if (i.user_id === uid && i.datum === d) return;
    if (i.user_id !== uid) {   // naar een andere arbeider: de hele taak (en al haar ingeplande dagen) gaat mee
      if (!confirm(`"${t.titel}" met al zijn ingeplande dagen naar ${naam}?`)) return;
      await dbUpdate("taken", t.id, { assignee: uid });
      const andere = uvInzetVan(t.id, i.user_id).filter(x => x.id !== i.id);
      for (const x of andere) { const { data, error } = await sb.from("inzet").update({ user_id: uid }).eq("id", x.id).select().single(); if (error) throw error; S.inzet[x.id] = data; }
    }
    const bestaand = Object.values(S.inzet).find(x => x.taak_id === t.id && x.user_id === uid && x.datum === d && x.id !== i.id);
    if (bestaand) {   // die dag stond de taak al: samenvoegen
      const { data, error } = await sb.from("inzet").update({ uren: Math.min(14, Number(bestaand.uren) + Number(i.uren)) }).eq("id", bestaand.id).select().single(); if (error) throw error; S.inzet[bestaand.id] = data;
      await sb.from("inzet").delete().eq("id", i.id); delete S.inzet[i.id];
    } else { const { data, error } = await sb.from("inzet").update({ user_id: uid, datum: d }).eq("id", i.id).select().single(); if (error) throw error; S.inzet[i.id] = data; }
    uren = Number(i.uren);
  } else {
    t = S.taken[id]; if (!t) return;
    if (t.assignee !== uid) { if (t.assignee && !confirm(`"${t.titel}" van ${((S.profiles[t.assignee] || {}).name || "iemand anders")} naar ${naam}?`)) return; await dbUpdate("taken", t.id, { assignee: uid }); }
    for (const x of Object.values(S.inzet).filter(x => x.taak_id === t.id && x.user_id !== uid)) { const { data, error } = await sb.from("inzet").update({ user_id: uid }).eq("id", x.id).select().single(); if (!error) S.inzet[x.id] = data; }
    const al = uvInzetVan(t.id, uid).reduce((s2, x) => s2 + Number(x.uren), 0); const rest = (Number(t.uren_gepland) || 8) - al;
    uren = Math.max(0.5, Math.min(8, rest > 0 ? rest : 8));
    const bestaand = uvInzetVan(t.id, uid).find(x => x.datum === d); if (bestaand) { toast("Die dag staat al ingepland — pas de uren aan in de taak."); return; }
    const { data, error } = await sb.from("inzet").insert({ taak_id: t.id, user_id: uid, datum: d, uren }).select().single(); if (error) throw error; S.inzet[data.id] = data;
  }
  // de periode van de taak schuift mee als de dag erbuiten valt
  const t2 = S.taken[t.id]; const patch = {}; if (!t2.start || d < t2.start) patch.start = d; if (!t2.eind || d > t2.eind) patch.eind = d;
  if (Object.keys(patch).length) await dbUpdate("taken", t.id, patch);
  if (typeof arbNaTaak === "function") arbNaTaak({ ...S.taken[t.id], notitie: "~" }, S.taken[t.id]);   // agenda (per dag) bijwerken — na alle inzet-wijzigingen
  render(); toast(`${t.titel}: ${uvDagNaam(d)} ${fmt(d)} · ${naam} · ${nl(uren)} u`);
}
document.addEventListener("toggle", (e) => { if (e.target && e.target.matches && e.target.matches("[data-uv-ctrl]")) UV.toonControle = e.target.open; }, true);
(function () { if (document.getElementById("uv-stijl")) return; const st = document.createElement("style"); st.id = "uv-stijl";
  st.textContent = `.uv-tabel{table-layout:fixed;min-width:760px}.uv-tabel th.uv-rij,.uv-tabel td.uv-rij{width:190px;vertical-align:top}.uv-dag{text-align:left;font-size:12px}.uv-dag small{display:block;color:var(--warn);font-weight:600}
.uv-vandaag{background:var(--accent-soft)}.uv-vrij{background:var(--surface-2)}.uv-cel{vertical-align:top;padding:4px !important}.uv-fout{background:var(--crit-soft)}.uv-afw{background:repeating-linear-gradient(45deg,transparent,transparent 6px,var(--surface-2) 6px,var(--surface-2) 12px)}
.uv-chip{display:block;width:100%;text-align:left;margin:2px 0;padding:3px 6px;border-radius:6px;border:1px solid var(--line);border-left:4px solid var(--k);background:var(--surface);font:inherit;font-size:12px;cursor:pointer;color:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uv-chip:hover{border-color:var(--k)}.uv-periode{border-style:dashed !important;border-left-style:solid !important;opacity:.85}.uv-aan{background:var(--surface-2)}.uv-som{display:block;font-size:11px;color:var(--muted);text-align:right}.uv-afwtag{display:block;font-size:11px;color:var(--crit);font-weight:600}
.uv-ctrl{margin:0;padding:0;list-style:none}.uv-ctrl li{padding:5px 0;border-top:1px solid var(--line);font-size:13px}.uv-ctrl li:first-child{border-top:0}.uv-ctrl li.e0{border-left:3px solid var(--crit);padding-left:8px}.uv-ctrl li.e1{border-left:3px solid var(--warn);padding-left:8px}.uv-ctrl li.e2{border-left:3px solid var(--line-2);padding-left:8px}.uv-ctrl a{color:inherit;text-decoration:none}
.uv-over{outline:2px dashed var(--accent);outline-offset:-3px;background:var(--accent-soft) !important}.uv-bak{display:flex;flex-wrap:wrap;gap:6px}.uv-bak .uv-chip{display:inline-block;width:auto;max-width:360px}.uv-chip[draggable=true]{cursor:grab}
.uv-lijst{padding:6px 0;border-top:1px solid var(--line)}.uv-lijst:first-child{border-top:0}.uv-lijst .uv-chip{display:inline-block;width:auto;margin-right:4px}`; document.head.appendChild(st); })();
