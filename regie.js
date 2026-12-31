/* =====================================================================
   BROS Planbord — urenstaat per taak van een arbeider (regie) (v2.1, script 089)
   - Taakformulier: "Posten in de meetstaat" — de taak koppelen aan één of meer posten (taak_posten).
   - Zodra een taak van een arbeider klaar is én al zijn uren goedgekeurd zijn, staat de urenstaat klaar (beheer):
     in Vandaag › Te behandelen, in de projectcockpit en bovenaan Project › Financieel › Facturatie.
   - De urenstaat: per dag de werkuren en de rijtijd (rijtijd zonder taak wordt over de taken van die dag op dat project
     verdeeld naar rato van de uren), de kastickets van die werf in de periode (aan kostprijs, excl. btw — aan te vinken),
     × de uurprijs (instellingen 'regie', standaard 70 € excl. btw), naast de klantprijs van de gekoppelde posten.
   - Beslissen: "Vorderen als meerwerk in regie" maakt meerwerkposten (uren, rijtijd, materiaal) in het lot dat je kiest
     en opent het gewone voorstel ter goedkeuring voor de klant (na akkoord: op de volgende vordering, zoals elk meerwerk);
     of "Afgehandeld zonder vorderen" (bv. vergeleken met de meetstaat). Elke beslissing bewaart een bevroren kopie
     (urenstaten). "Opnieuw openen" kan. Afdrukken of pdf maken kan altijd.
   Geladen vóór app.js; app.js roept rgVelden, rgNaBewaar en rgPaneel aan (via typeof).
   ===================================================================== */
const RG = { pad: {} };
const rgKlaar = () => typeof schemaV === "function" && schemaV() >= 89 && !!S.taak_posten && !!S.werk_uren;
const rgInst = () => (S.instellingen && S.instellingen.regie && S.instellingen.regie.value) || {};
const rgUurprijs = () => Number(rgInst().uurprijs) || 70;
const rgBtwTickets = () => Number(rgInst().btw_tickets ?? 21);
const rgArb = (uid) => ((S.profiles || {})[uid] || {}).role === "arbeider";
const rgPosten = (tid) => Object.values(S.taak_posten || {}).filter(x => x.taak_id === tid).map(x => S.meetstaat_posten[x.ms_post_id]).filter(Boolean);
const rgStaat = (tid) => Object.values(S.urenstaten || {}).find(x => x.taak_id === tid) || null;

/* ---------- taakformulier: posten koppelen ---------- */
function rgVelden(t, pid) {
  if (!rgKlaar()) return "";
  const p = pid || t.project_id; const rows = p && typeof msRows === "function" ? msRows(p).filter(r => msTelt(r) && !r.herkomst_post_id) : [];
  if (!rows.length) return "";
  const aan = new Set(t.id ? rgPosten(t.id).map(r => r.id) : []);
  return `<div class="field span2"><label>Posten in de meetstaat <small class="muted" style="font-weight:400">— om de gewerkte uren te vergelijken met de prijs (urenstaat)</small></label>
    <input type="search" class="rg-zoek" placeholder="Zoek een post (code of omschrijving)…" style="margin-bottom:6px">
    <div class="fase-list rg-lijst" style="max-height:180px;overflow:auto">${rows.map(r => `<label class="chk" data-rg-txt="${esc((r.code + " " + r.omschrijving).toLowerCase())}"><input type="checkbox" name="rg_post" value="${r.id}" ${aan.has(r.id) ? "checked" : ""}> <span>${esc(r.code)} ${esc(r.omschrijving)}<small class="muted"> · ${esc(lotName(r.lot))}</small></span></label>`).join("")}</div></div>`;
}
document.addEventListener("input", (e) => { const z = e.target.closest && e.target.closest(".rg-zoek"); if (!z) return; const q = z.value.trim().toLowerCase(); const l = z.parentElement.querySelector(".rg-lijst"); if (!l) return; l.querySelectorAll("[data-rg-txt]").forEach(x => { x.style.display = !q || x.dataset.rgTxt.includes(q) || x.querySelector("input").checked ? "" : "none"; }); });
/** na het bewaren van een taak: koppelingen bijwerken (de aangevinkte posten uit het formulier) */
async function rgNaBewaar(tid) {
  if (!rgKlaar() || !tid) return;
  const vakjes = [...document.querySelectorAll('#mform input[name="rg_post"]')]; if (!vakjes.length) return;
  const wil = new Set(vakjes.filter(i => i.checked).map(i => i.value));
  const nu = Object.values(S.taak_posten).filter(x => x.taak_id === tid);
  const weg = nu.filter(x => !wil.has(x.ms_post_id)), bij = [...wil].filter(id => !nu.some(x => x.ms_post_id === id));
  if (weg.length) { const { error } = await sb.from("taak_posten").delete().in("id", weg.map(x => x.id)); if (error) return toast("Posten niet bewaard: " + error.message, 6000); weg.forEach(x => delete S.taak_posten[x.id]); }
  if (bij.length) { const { data, error } = await sb.from("taak_posten").insert(bij.map(id => ({ taak_id: tid, ms_post_id: id }))).select(); if (error) return toast("Posten niet bewaard: " + error.message, 6000); (data || []).forEach(x => S.taak_posten[x.id] = x); }
}

/* ---------- de cijfers van een taak ---------- */
function rgData(t) {
  const wu = Object.values(S.werk_uren || {}).filter(w => w.status !== "teruggestuurd");
  const werk = wu.filter(w => w.taak_id === t.id && w.soort !== "rijtijd" && rgArb(w.user_id));
  const dagen = {};
  werk.forEach(w => { const k = w.datum + "|" + w.user_id; const d = dagen[k] = dagen[k] || { datum: w.datum, user_id: w.user_id, uren: 0, rijtijd: 0, opm: [], ids: [] }; d.uren += Number(w.uren) || 0; if (w.opmerking) d.opm.push(w.opmerking); d.ids.push(w.id); });
  Object.values(dagen).forEach(d => {   // rijtijd van die dag op dit project, naar rato van de uren op deze taak
    const rij = wu.filter(w => w.user_id === d.user_id && w.datum === d.datum && w.soort === "rijtijd" && (w.taak_id === t.id || (!w.taak_id && w.project_id === t.project_id)));
    const opProj = wu.filter(w => w.user_id === d.user_id && w.datum === d.datum && w.soort !== "rijtijd" && w.project_id === t.project_id).reduce((s, w) => s + (Number(w.uren) || 0), 0);
    d.rijtijd = rij.reduce((s, w) => s + (Number(w.uren) || 0) * (w.taak_id === t.id ? 1 : opProj ? d.uren / opProj : 0), 0); d.rijIds = rij.map(w => w.id);
  });
  const lijst = Object.values(dagen).sort((a, b) => a.datum.localeCompare(b.datum) || a.user_id.localeCompare(b.user_id));
  const wie = [...new Set(lijst.map(d => d.user_id))]; const van = lijst.length ? lijst[0].datum : null, tot = lijst.length ? lijst[lijst.length - 1].datum : null;
  const tickets = van ? Object.values(S.kastickets || {}).filter(k => k.status !== "afgekeurd" && k.project_id === t.project_id && wie.includes(k.user_id) && k.datum >= van && k.datum <= tot).sort((a, b) => a.datum.localeCompare(b.datum)) : [];
  const open = werk.some(w => w.status === "ingediend") || lijst.some(d => wu.some(w => (d.rijIds || []).includes(w.id) && w.status === "ingediend"));
  const uren = lijst.reduce((s, d) => s + d.uren, 0), rijtijd = Math.round(lijst.reduce((s, d) => s + d.rijtijd, 0) * 100) / 100;
  const posten = rgPosten(t.id); const kids = (r) => typeof msKinderen === "function" ? msKinderen(r).filter(msTelt) : [];
  const msBedrag = posten.length ? posten.reduce((s, r) => s + rowSigned(r) + kids(r).reduce((s2, k) => s2 + rowSigned(k), 0), 0) : null;
  return { lijst, wie, van, tot, tickets, open, uren, rijtijd, posten, msBedrag };
}
const rgExcl = (k) => Math.round((Number(k.bedrag) || 0) / (1 + rgBtwTickets() / 100) * 100) / 100;
/** taken van arbeiders die klaar zijn, met alle uren goedgekeurd en nog geen beslissing (enkel beheer) */
function rgTeBekijken(pid) {
  if (!rgKlaar() || !isBeheer() || !S.urenstaten) return [];
  const metUren = new Set(Object.values(S.werk_uren).filter(w => w.taak_id && w.soort !== "rijtijd" && rgArb(w.user_id) && w.status !== "teruggestuurd").map(w => w.taak_id));
  return [...metUren].map(id => S.taken[id]).filter(t => t && t.status === "done" && (!pid || t.project_id === pid) && S.projecten[t.project_id] && !rgStaat(t.id)).filter(t => !rgData(t).open);
}

/* ---------- de urenstaat ---------- */
function rgForm(tid) {
  const t = S.taken[tid]; if (!t) return toast("Deze taak bestaat niet meer.");
  const p = S.projecten[t.project_id]; const x = rgData(t); const st = rgStaat(tid); const up = st ? Number(st.uurprijs) : rgUurprijs();
  const gekozen = st && st.detail && Array.isArray(st.detail.tickets) ? new Set(st.detail.tickets) : null;
  const naam = (uid) => ((S.profiles[uid] || {}).name || "—").split(" ")[0];
  const lots = [...new Set(msRows(p.id).filter(msTelt).map(r => r.lot))].sort((a, b) => a - b); const lot0 = x.posten.length ? x.posten[0].lot : lots[0];
  openModal(`Urenstaat — ${t.titel}`, `<div class="rg">
    <div class="muted" style="font-size:13px;margin-bottom:10px"><b>${esc(projName(p))}</b> · ${x.wie.map(naam).map(esc).join(", ") || "—"} · ${x.van ? fmt(x.van) + (x.tot !== x.van ? " → " + fmt(x.tot) : "") : "geen uren"} · uurprijs <b>${eur2(up)}</b> excl. btw${st ? ` · <span class="az ${st.status === "gevorderd" ? "az-klaar" : "az-aan"}">${st.status === "gevorderd" ? "gevorderd als meerwerk" : "afgehandeld zonder vorderen"} op ${fmt(String(st.beslist_op).slice(0, 10))}</span>` : ""}</div>
    ${x.open ? `<div class="notice" style="margin-bottom:10px;border-color:var(--warn)">Er zijn nog uren van deze taak te keuren (Mensen › Arbeiders). De urenstaat kan nog veranderen.</div>` : ""}
    <div class="tw"><table class="t"><thead><tr><th>Dag</th><th>Wie</th><th class="r">Werkuren</th><th class="r">Rijtijd</th><th>Opmerking</th></tr></thead><tbody>
      ${x.lijst.map(d => `<tr><td class="num">${fmt(d.datum)}</td><td>${esc(naam(d.user_id))}</td><td class="r num">${nl(d.uren)} u</td><td class="r num">${d.rijtijd ? nl(Math.round(d.rijtijd * 100) / 100) + " u" : "—"}</td><td class="muted" style="font-size:12px">${esc(d.opm.join(" · "))}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">Nog geen uren.</td></tr>`}
      <tr class="tot"><td colspan="2"><b>Totaal</b></td><td class="r num"><b>${nl(x.uren)} u</b></td><td class="r num"><b>${nl(x.rijtijd)} u</b></td><td></td></tr></tbody></table></div>
    ${x.tickets.length ? `<div class="field span2" style="margin-top:12px"><label>Uitgaven met ticket (werf, ${fmt(x.van)}–${fmt(x.tot)}) — aan kostprijs, ${rgBtwTickets()} % btw eraf</label><div class="fase-list">${x.tickets.map(k => `<label class="chk"><input type="checkbox" name="rg_ticket" value="${k.id}" ${!gekozen || gekozen.has(k.id) ? "checked" : ""} ${st ? "disabled" : ""}> <span>${fmt(k.datum)} · ${esc(k.winkel || "")} ${esc(k.omschrijving || "")}<small class="muted"> · ${eur2(k.bedrag)} incl. → <b>${eur2(rgExcl(k))}</b> excl.</small></span></label>`).join("")}</div></div>` : ""}
    <label class="chk" style="margin-top:10px"><input type="checkbox" name="rg_rij" value="1" ${!st || (st.detail && st.detail.rijtijd !== false) ? "checked" : ""} ${st ? "disabled" : ""}> <span>Rijtijd meerekenen aan de uurprijs</span></label>
    <div class="grid two" style="margin-top:14px;gap:12px">
      <div class="panel"><div class="panel-head"><h3>In regie</h3></div><div class="panel-body" id="rg_tot"></div></div>
      <div class="panel"><div class="panel-head"><h3>In de meetstaat</h3></div><div class="panel-body">${x.posten.length ? `<ul class="cp-l">${x.posten.map(r => `<li>${esc(r.code)} ${esc(r.omschrijving)}<small>${nl(r.hoeveelheid, 2)} ${esc(r.eenheid)} × ${eur2(msVerkoopEP(r))} = ${eur2(rowSigned(r))}</small></li>`).join("")}</ul><div style="margin-top:8px">Klantprijs: <b>${eur2(x.msBedrag)}</b> excl. btw</div>` : `<div class="muted">Geen posten gekoppeld. Koppel ze in de taak (Posten in de meetstaat) om te vergelijken.</div>`}</div></div>
    </div>
    ${!st ? `<div class="form-grid" style="margin-top:12px"><div class="field"><label for="rg_lot">Lot voor het meerwerk in regie</label><select id="rg_lot" name="rg_lot">${lots.map(l => `<option value="${l}" ${l === lot0 ? "selected" : ""}>${esc(lotName(l))}</option>`).join("") || `<option value="">geen meetstaat</option>`}</select></div>
      <div class="field"><label for="rg_not">Notitie (optioneel)</label><input id="rg_not" name="rg_not" placeholder="bv. vergeleken: binnen de meetstaatprijs"></div></div>` : st.notitie ? `<p class="muted" style="margin-top:10px">Notitie: ${esc(st.notitie)}</p>` : ""}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
      <button type="button" class="btn" data-rg-act="print" data-id="${t.id}">Afdrukken / pdf</button>
      ${!st ? `<button type="button" class="btn primary" data-rg-act="vorder" data-id="${t.id}" ${lots.length ? "" : "disabled title=\"Er is nog geen meetstaat voor dit project\""}>Vorderen als meerwerk in regie</button><button type="button" class="btn" data-rg-act="af" data-id="${t.id}">Afgehandeld zonder vorderen</button>`
        : `<button type="button" class="btn ghost" data-rg-act="heropen" data-id="${t.id}">Opnieuw openen</button>`}
    </div></div>`, { saveLabel: "Sluiten", wide: true, onSave: () => { } });
  rgReken(t, x, up);
  document.querySelectorAll('#mform input[name="rg_ticket"], #mform input[name="rg_rij"]').forEach(i => i.addEventListener("change", () => rgReken(t, x, up)));
}
function rgKeuze(x) {
  const tk = [...document.querySelectorAll('#mform input[name="rg_ticket"]')].filter(i => i.checked).map(i => i.value);
  const rij = !!(document.querySelector('#mform input[name="rg_rij"]') || {}).checked;
  const uit = x.tickets.filter(k => tk.includes(k.id)).reduce((s, k) => s + rgExcl(k), 0);
  return { tk, rij, uit: Math.round(uit * 100) / 100 };
}
function rgReken(t, x, up) {
  const k = rgKeuze(x); const el = document.getElementById("rg_tot"); if (!el) return;
  const bU = x.uren * up, bR = k.rij ? x.rijtijd * up : 0, tot = Math.round((bU + bR + k.uit) * 100) / 100;
  const vs = x.msBedrag == null ? "" : tot > x.msBedrag + 0.005 ? `<div style="margin-top:8px;color:var(--crit)"><b>${eur2(tot - x.msBedrag)} meer</b> dan de meetstaat (${Math.round(tot / (x.msBedrag || 1) * 100)} %)</div>` : `<div style="margin-top:8px;color:var(--ok)"><b>${eur2(x.msBedrag - tot)} minder</b> dan de meetstaat</div>`;
  el.innerHTML = `<div class="meta" style="grid-template-columns:1fr auto"><div>Werkuren ${nl(x.uren)} u × ${eur2(up)}</div><div class="num">${eur2(bU)}</div>
    ${k.rij && x.rijtijd ? `<div>Rijtijd ${nl(x.rijtijd)} u × ${eur2(up)}</div><div class="num">${eur2(bR)}</div>` : ""}${k.uit ? `<div>Uitgaven met ticket (excl. btw)</div><div class="num">${eur2(k.uit)}</div>` : ""}
    <div><b>Totaal excl. btw</b></div><div class="num"><b>${eur2(tot)}</b></div></div>${vs}`;
  RG.laatst = { tot, ...k };
}
function rgRij(t, x, up, k, st) {
  return { taak_id: t.id, project_id: t.project_id, status: st, uurprijs: up, uren: Math.round(x.uren * 100) / 100, rijtijd: k.rij ? x.rijtijd : 0, uitgaven_excl: k.uit,
    bedrag: Math.round((x.uren * up + (k.rij ? x.rijtijd * up : 0) + k.uit) * 100) / 100, meetstaat_bedrag: x.msBedrag == null ? null : Math.round(x.msBedrag * 100) / 100,
    detail: { dagen: x.lijst.map(d => ({ datum: d.datum, user_id: d.user_id, uren: d.uren, rijtijd: Math.round(d.rijtijd * 100) / 100 })), tickets: k.tk, rijtijd: k.rij }, notitie: ((document.getElementById("rg_not") || {}).value || "").trim() };
}
async function rgBewaarStaat(rij) {
  const { data, error } = await sb.from("urenstaten").upsert(rij, { onConflict: "taak_id" }).select().single();
  if (error) { toast("Niet bewaard: " + error.message, 7000); return null; }
  S.urenstaten[data.id] = data; return data;
}
async function rgVorder(tid) {
  const t = S.taken[tid]; const x = rgData(t); const up = rgUurprijs(); const k = rgKeuze(x); const p = S.projecten[t.project_id];
  const lot = Number((document.getElementById("rg_lot") || {}).value); if (!lot && lot !== 0) return toast("Kies een lot.");
  const btw = x.posten.length ? Number(x.posten[0].btw) : (Number(p.btw_tarief) ? Number(p.btw_tarief) / 100 : 0.06);
  const per = (x.van ? fmt(x.van) + (x.tot !== x.van ? "–" + fmt(x.tot) : "") : "");
  const wie = x.wie.map(u => ((S.profiles[u] || {}).name || "").split(" ")[0]).join(", ");
  const basis = { project_id: p.id, post_id: null, lot, groep: "Regie", locatie: "", prijstype: "EP", marge: 0, btw, status: "meerwerk", created_by: S.me.id };
  let nr = typeof msMaxNr === "function" ? msMaxNr(p.id, lot) : 0;
  const rows = [{ ...basis, code: `${lot}.${++nr}`, omschrijving: `Regie: ${t.titel} — werkuren ${wie} (${per})`, eenheid: "u", hoeveelheid: Math.round(x.uren * 100) / 100, eenheidsprijs: up }];
  if (k.rij && x.rijtijd > 0) rows.push({ ...basis, code: `${lot}.${++nr}`, omschrijving: `Regie: ${t.titel} — rijtijd (${per})`, eenheid: "u", hoeveelheid: x.rijtijd, eenheidsprijs: up });
  if (k.uit > 0) rows.push({ ...basis, code: `${lot}.${++nr}`, omschrijving: `Regie: ${t.titel} — materiaal (kastickets, aan kostprijs)`, eenheid: "sog", hoeveelheid: 1, eenheidsprijs: k.uit });
  rows.forEach((r, i) => { r.volgorde = 9000 + i; });
  let nieuw; try { nieuw = await msInsert(rows, true); } catch (e) { return; }
  const rij = rgRij(t, x, up, k, "gevorderd"); rij.ms_post_ids = nieuw.map(r => r.id);
  if (!(await rgBewaarStaat(rij))) return;
  closeModal(); toast("Meerwerk in regie klaargezet — controleer en leg voor aan de klant");
  if (typeof gkForm === "function") setTimeout(() => gkForm(p.id, "meerwerk", rij.ms_post_ids), 250);
}
function rgPrint(tid) {
  const t = S.taken[tid]; const p = S.projecten[t.project_id]; const x = rgData(t); const st = rgStaat(tid);
  const up = st ? Number(st.uurprijs) : rgUurprijs(); const k = st ? { tk: (st.detail && st.detail.tickets) || [], rij: !(st.detail && st.detail.rijtijd === false), uit: Number(st.uitgaven_excl) || 0 } : rgKeuze(x);
  const naam = (uid) => (S.profiles[uid] || {}).name || "—"; const tks = x.tickets.filter(q => k.tk.includes(q.id));
  const tot = Math.round((x.uren * up + (k.rij ? x.rijtijd * up : 0) + k.uit) * 100) / 100;
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Urenstaat · ${esc(t.titel)}</title>
  <style>body{font:13px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111;margin:40px;max-width:820px}h1{font-size:20px;margin:0 0 2px}h2{font-size:13px;font-weight:600;margin:24px 0 8px;text-transform:uppercase;letter-spacing:.06em;color:#666}.sub{color:#666;margin-bottom:24px}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;border-bottom:1px solid #e5e5e5;text-align:left;vertical-align:top}th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#666}td.r,th.r{text-align:right;font-variant-numeric:tabular-nums}tr.tot td{border-top:2px solid #111;font-weight:700}.foot{margin-top:32px;color:#888;font-size:11px}@media print{body{margin:16mm}}</style></head><body>
  <h1>Urenstaat — ${esc(t.titel)}</h1><div class="sub">${esc(projName(p))}${p.adres ? ` · ${esc(p.adres)}, ${esc(p.postcode || "")} ${esc(p.gemeente || "")}` : ""} · stand ${fmtLong(todayIso)}</div>
  <h2>Gepresteerd</h2><table><thead><tr><th>Datum</th><th>Uitgevoerd door</th><th class="r">Werkuren</th>${k.rij ? `<th class="r">Rijtijd</th>` : ""}</tr></thead><tbody>
  ${x.lijst.map(d => `<tr><td>${fmtLong(d.datum)}</td><td>${esc(naam(d.user_id))}</td><td class="r">${nl(d.uren)}</td>${k.rij ? `<td class="r">${d.rijtijd ? nl(Math.round(d.rijtijd * 100) / 100) : "—"}</td>` : ""}</tr>`).join("")}
  <tr class="tot"><td colspan="2">Totaal</td><td class="r">${nl(x.uren)} u</td>${k.rij ? `<td class="r">${nl(x.rijtijd)} u</td>` : ""}</tr></tbody></table>
  ${tks.length ? `<h2>Materiaal (kastickets, aan kostprijs excl. btw)</h2><table><tbody>${tks.map(q => `<tr><td>${fmtLong(q.datum)}</td><td>${esc(q.winkel || "")} ${esc(q.omschrijving || "")}</td><td class="r">${eur2(rgExcl(q))}</td></tr>`).join("")}</tbody></table>` : ""}
  <h2>Samen</h2><table><tbody><tr><td>Werkuren ${nl(x.uren)} u × ${eur2(up)}</td><td class="r">${eur2(x.uren * up)}</td></tr>${k.rij && x.rijtijd ? `<tr><td>Rijtijd ${nl(x.rijtijd)} u × ${eur2(up)}</td><td class="r">${eur2(x.rijtijd * up)}</td></tr>` : ""}${k.uit ? `<tr><td>Materiaal</td><td class="r">${eur2(k.uit)}</td></tr>` : ""}<tr class="tot"><td>Totaal excl. btw</td><td class="r">${eur2(tot)}</td></tr></tbody></table>
  <div class="foot">BROS · urenstaat gegenereerd uit het BROS Planbord.</div>
  </body></html>`;
  const w = window.open("", "_blank"); if (!w) return toast("Pop-up geblokkeerd — sta pop-ups toe voor het Planbord."); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { } }, 400);   // 2.2: geen inline script (CSP)
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-rg-act]"); if (!b) return; e.preventDefault(); e.stopPropagation();
  const t = S.taken[b.dataset.id]; if (!t) return;
  if (b.dataset.rgAct === "open") return rgForm(t.id);
  if (b.dataset.rgAct === "print") return rgPrint(t.id);
  if (b.dataset.rgAct === "vorder") { b.disabled = true; try { await rgVorder(t.id); } finally { b.disabled = false; } return; }
  if (b.dataset.rgAct === "af") { const x = rgData(t); const r = await rgBewaarStaat(rgRij(t, x, rgUurprijs(), rgKeuze(x), "afgehandeld")); if (r) { closeModal(); render(); toast("Urenstaat afgehandeld zonder vorderen"); } return; }
  if (b.dataset.rgAct === "heropen") { const st = rgStaat(t.id); if (!st) return;
    if (st.status === "gevorderd" && !confirm("Opnieuw openen? De meerwerkposten in regie blijven in de meetstaat staan — verwijder ze daar zelf als dat nodig is.")) return;
    const { error } = await sb.from("urenstaten").delete().eq("id", st.id); if (error) return toast(error.message, 6000); delete S.urenstaten[st.id]; closeModal(); render(); setTimeout(() => rgForm(t.id), 200); }
}, true);

/* ---------- Project › Facturatie: urenstaten van de arbeiders ---------- */
function rgPaneel(p) {
  if (!rgKlaar() || !isBeheer() || !S.urenstaten) return "";
  const taken = [...new Set(Object.values(S.werk_uren).filter(w => w.project_id === p.id && w.taak_id && w.soort !== "rijtijd" && rgArb(w.user_id) && w.status !== "teruggestuurd").map(w => w.taak_id))].map(id => S.taken[id]).filter(Boolean);
  if (!taken.length) return "";
  const up = rgUurprijs();
  const rij = (t) => { const x = rgData(t); const st = rgStaat(t.id); const regie = st ? Number(st.bedrag) : x.uren * up + x.rijtijd * up;
    const stand = st ? (st.status === "gevorderd" ? '<span class="az az-klaar">gevorderd</span>' : '<span class="az az-aan">afgehandeld</span>') : t.status !== "done" ? '<span class="muted">bezig</span>' : x.open ? '<span class="az az-klant">uren te keuren</span>' : '<span class="az az-bros">te bekijken</span>';
    return `<tr class="click" data-rg-act="open" data-id="${t.id}"><td>${esc(t.titel)}</td><td class="r num">${nl(x.uren)} u${x.rijtijd ? ` <small class="muted">+ ${nl(x.rijtijd)} u rij</small>` : ""}</td><td class="r num">${eur2(regie)}</td><td class="r num">${x.msBedrag == null ? "—" : eur2(x.msBedrag)}</td><td>${stand}</td></tr>`; };
  return `<div class="panel" style="margin-bottom:16px" data-rg-paneel="1"><div class="panel-head"><div><h3>Urenstaten van de arbeiders</h3><div class="muted" style="font-size:12px;margin-top:2px">Per taak: gewerkte uren en rijtijd × ${eur2(up)} (+ tickets) naast de klantprijs van de gekoppelde posten. Vorderen als meerwerk in regie, of afhandelen zonder vorderen.</div></div></div>
    <div class="tw"><table class="t"><thead><tr><th>Taak</th><th class="r">Uren</th><th class="r">In regie</th><th class="r">Meetstaat</th><th>Stand</th></tr></thead><tbody>${taken.map(rij).join("")}</tbody></table></div></div>`;
}
