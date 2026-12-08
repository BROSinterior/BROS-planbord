/* =====================================================================
   BROS Planbord — verantwoordelijken wijzigen in bulk (v1.88). Geladen vóór app.js.
   - Per fase (knop in de fasekop van Werk › Taken): kies de nieuwe verantwoordelijke; een lijst met de taken van die fase,
     de open taken van BROS staan aangevinkt (afgewerkte en taken van klant/aannemer niet) — aan- of uitvinken kan nog.
   - Vervangen over het hele project (knop bovenaan de takenlijst): van wie naar wie, over alle fasen, met dezelfde lijst.
   Een afspraak ter plaatse wordt via afsNaWijziging mee bijgewerkt in de agenda (en de deelnemers krijgen de wijziging).
   Geen databasewijziging nodig.
   ===================================================================== */
const VW_NIEMAND = "-";
const vwNaam = (id) => id === VW_NIEMAND || !id ? "niemand" : (S.profiles[id] || {}).name || "?";
const vwWie = (t) => t.contact_id ? "c:" + t.contact_id : (t.assignee || VW_NIEMAND);
/** keuzelijst 'naar': team, daarna arbeiders, en niemand */
function vwNaarOpts(sel) {
  const team = users().filter(u => u.role !== "arbeider").map(u => [u.id, u.name]), arb = users().filter(u => u.role === "arbeider").map(u => [u.id, u.name]);
  return `<option value="">— kies —</option><optgroup label="Team">${opts(team, sel)}</optgroup>${arb.length ? `<optgroup label="Arbeiders (werkportaal)">${opts(arb, sel)}</optgroup>` : ""}<option value="${VW_NIEMAND}" ${sel === VW_NIEMAND ? "selected" : ""}>— niemand —</option>`;
}
/** samenvatting voor de fasekop: wie heeft er open taken (enkel BROS) */
function vwSamenvatting(ts) {
  const tel = {}; ts.filter(t => t.status !== "done" && !t.contact_id).forEach(t => { const k = t.assignee || VW_NIEMAND; tel[k] = (tel[k] || 0) + 1; });
  return Object.entries(tel).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(vwNaam(k))} ${n}`).join(" · ");
}
function vwKnopFase(pid, nr) { return `<button type="button" class="btn ghost sm vw-knop" data-vw="fase" data-pid="${pid}" data-fnr="${nr}" title="De verantwoordelijke van de taken in deze fase in één keer wijzigen">👤 Verantwoordelijke</button>`; }
function vwKnopVervangen(pid) { return `<button type="button" class="btn sm" data-vw="vervang" data-pid="${pid}" title="Alle taken van iemand in dit project aan iemand anders geven">Verantwoordelijke vervangen</button>`; }

/** het formulier: fnr = fasenummer (0 = zonder fase) of null = vervangen over het hele project */
function vwForm(pid, fnr) {
  const p = S.projecten[pid]; if (!p) return;
  const alle = Object.values(S.taken).filter(t => t.project_id === pid).sort((a, b) => (a.fase_nr || 0) - (b.fase_nr || 0) || (a.volgorde || 0) - (b.volgorde || 0) || String(a.titel).localeCompare(String(b.titel)));
  const perFase = fnr != null;
  const binnen = perFase ? alle.filter(t => (t.fase_nr || 0) === fnr) : alle;
  if (!binnen.length) { toast("Geen taken" + (perFase ? " in deze fase." : " in dit project.")); return; }
  // 'van' (vervangen): wie heeft taken in dit project (BROS), met het aantal open taken
  const vanTel = {}; alle.filter(t => !t.contact_id).forEach(t => { const k = t.assignee || VW_NIEMAND; vanTel[k] = vanTel[k] || { open: 0, alle: 0 }; vanTel[k].alle++; if (t.status !== "done") vanTel[k].open++; });
  const vanLijst = Object.entries(vanTel).sort((a, b) => b[1].open - a[1].open || vwNaam(a[0]).localeCompare(vwNaam(b[0])));
  const titel = perFase ? `Verantwoordelijke — ${fnr ? faseName(fnr) : "zonder fase"}` : "Verantwoordelijke vervangen";
  openModal(titel + " — " + projName(p), `<div class="form-grid">
      ${perFase ? "" : `<div class="field"><label for="vw_van">Van</label><select id="vw_van" name="van"><option value="">— kies —</option>${vanLijst.map(([k, n]) => `<option value="${esc(k)}">${esc(vwNaam(k))} (${n.open} open${n.alle > n.open ? ", " + (n.alle - n.open) + " klaar" : ""})</option>`).join("")}</select></div>`}
      <div class="field ${perFase ? "span2" : ""}"><label for="vw_naar">${perFase ? "Nieuwe verantwoordelijke" : "Naar"}</label><select id="vw_naar" name="naar" required>${vwNaarOpts("")}</select></div>
      <div class="field span2"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><label style="margin:0">Taken</label><span class="muted" style="font-size:12px"><span id="vw_tel">0</span> aangevinkt · <a href="#" data-vwalles="1">alle open</a> · <a href="#" data-vwalles="0">geen</a></span></div>
        <div id="vw_lijst" class="vw-lijst" style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px 10px;margin-top:6px"></div>
        <small class="muted" id="vw_info" style="display:block;margin-top:6px"></small></div>
    </div>`, {
    saveLabel: "Toewijzen", wide: true,
    onSave: async () => {
      const f = $("#mform"); const naar = f.querySelector("#vw_naar").value;
      if (!naar) { toast("Kies de nieuwe verantwoordelijke."); return false; }
      const ids = [...f.querySelectorAll('input[name="vw_t"]:checked')].map(i => i.value);
      if (!ids.length) { toast("Vink minstens één taak aan."); return false; }
      const r = await vwToewijzen(ids, naar === VW_NIEMAND ? null : naar);
      if (r.fout) { toast("Niet alles gelukt: " + r.fout, 7000); return r.ok ? undefined : false; }
      toast(`${r.ok} ${r.ok === 1 ? "taak" : "taken"} toegewezen aan ${vwNaam(naar)}${r.afspraken ? ` · ${r.afspraken} ${r.afspraken === 1 ? "afspraak" : "afspraken"} bijgewerkt in de agenda` : ""}`, 5000);
    },
  });
  const f = $("#mform"); const lijst = f.querySelector("#vw_lijst");
  const tekenLijst = () => {
    const van = perFase ? null : f.querySelector("#vw_van").value;
    const ts = perFase ? binnen : van ? binnen.filter(t => !t.contact_id && (t.assignee || VW_NIEMAND) === van) : [];
    if (!perFase && !van) { lijst.innerHTML = `<div class="muted" style="padding:8px 0">Kies eerst van wie de taken komen.</div>`; telBij(); return; }
    let fase = -1;
    lijst.innerHTML = ts.map(t => {
      const extern = !!t.contact_id, klaar = t.status === "done"; const kop = !perFase && (t.fase_nr || 0) !== fase ? ((fase = t.fase_nr || 0), `<div class="eyebrow" style="margin:8px 0 2px">${esc(fase ? faseName(fase) : "Zonder fase")}</div>`) : "";
      const wie = extern ? (S.contacten[t.contact_id] || {}).naam || "contact" : vwNaam(t.assignee || VW_NIEMAND);
      return kop + `<label class="chk vw-rij" style="display:flex;gap:10px;align-items:flex-start;padding:5px 0;border-bottom:1px solid var(--line)"><input type="checkbox" name="vw_t" value="${t.id}" data-open="${klaar || extern ? 0 : 1}" ${klaar || extern ? "" : "checked"}>
        <span style="flex:1;min-width:0"><span style="${klaar ? "text-decoration:line-through;opacity:.6" : ""}">${esc(t.titel)}</span>${t.afspraak ? ` <span class="pill" style="font-size:10px;background:var(--accent-soft);color:var(--accent)">afspraak${t.start ? " " + esc(fmt(t.start)) : ""}</span>` : ""}
        <small class="muted" style="display:block">${esc(wie)}${extern ? " · klant/aannemer" : ""}${klaar ? " · klaar" : ""}</small></span></label>`;
    }).join("") || `<div class="muted" style="padding:8px 0">Geen taken.</div>`;
    telBij();
  };
  const telBij = () => {
    const aan = [...f.querySelectorAll('input[name="vw_t"]:checked')]; f.querySelector("#vw_tel").textContent = aan.length;
    const afs = aan.filter(i => (S.taken[i.value] || {}).afspraak).length, ext = aan.filter(i => (S.taken[i.value] || {}).contact_id).length;
    f.querySelector("#vw_info").innerHTML = [afs ? `${afs} ${afs === 1 ? "afspraak wordt" : "afspraken worden"} mee bijgewerkt in de agenda; de deelnemers krijgen de wijziging.` : "", ext ? `${ext} ${ext === 1 ? "taak was" : "taken waren"} van de klant of een aannemer: die ${ext === 1 ? "gaat" : "gaan"} naar BROS.` : ""].filter(Boolean).join(" ");
  };
  lijst.addEventListener("change", telBij);
  f.querySelectorAll("[data-vwalles]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); const aan = a.dataset.vwalles === "1"; f.querySelectorAll('input[name="vw_t"]').forEach(i => i.checked = aan && i.dataset.open === "1"); telBij(); }));
  if (!perFase) f.querySelector("#vw_van").addEventListener("change", tekenLijst);
  tekenLijst();
  setTimeout(() => (perFase ? f.querySelector("#vw_naar") : f.querySelector("#vw_van")).focus(), 40);
}
/** toewijzen: gewone taken in één keer; afspraken één voor één (agenda en mails via afsNaWijziging) */
async function vwToewijzen(ids, naar) {
  const prev = {}; ids.forEach(id => prev[id] = S.taken[id] ? { ...S.taken[id] } : null);
  const teDoen = ids.filter(id => prev[id] && (prev[id].assignee !== naar || prev[id].contact_id));
  const gewoon = teDoen.filter(id => !prev[id].afspraak && !prev[id].agenda_event_id), afs = teDoen.filter(id => prev[id].afspraak || prev[id].agenda_event_id);
  let ok = ids.length - teDoen.length, fout = "", nAfs = 0;
  if (gewoon.length) {
    const { data, error } = await sb.from("taken").update({ assignee: naar, contact_id: null }).in("id", gewoon).select();
    if (error) fout = error.message; else (data || []).forEach(t => { S.taken[t.id] = t; ok++; });
  }
  for (const id of afs) {
    const patch = { assignee: naar, contact_id: null };
    if (Array.isArray(prev[id].afspraak_team)) patch.afspraak_team = prev[id].afspraak_team.filter(x => x !== naar);   // de nieuwe verantwoordelijke staat niet ook nog bij 'gaat mee'
    const { data, error } = await sb.from("taken").update(patch).eq("id", id).select().single();
    if (error) { fout = fout || error.message; continue; }
    S.taken[id] = data; ok++; nAfs++;
    if (typeof afsNaWijziging === "function") afsNaWijziging(prev[id], data);
  }
  if (typeof IDX !== "undefined") IDX = null;
  render();
  return { ok, fout, afspraken: nAfs };
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-vw]"); if (!el) return; e.preventDefault(); e.stopPropagation();
  vwForm(el.dataset.pid, el.dataset.vw === "fase" ? Number(el.dataset.fnr) || 0 : null);
});
