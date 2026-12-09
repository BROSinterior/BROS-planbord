/* =====================================================================
   BROS Planbord — budgetreserve (v1.89, script 077). Geladen vóór app.js.
   De onvoorziene kost is geen kost in de meetstaat meer, maar een reserve naast de contractprijs:
   - nooit gefactureerd; goedgekeurde meerwerken verbruiken ze (minwerk geeft terug), wat over is betaalt de klant niet;
   - reserve = % van de contractprijs (excl. btw, zonder lot 21) of een vast bedrag (projecten.reserve_pct / reserve_bedrag);
   - de meter: gebruikt (meerwerk met akkoord van de klant), in voorstel (open meerwerkvoorstel), nog voor te leggen, over.
   Getoond in Meetstaat (instellen, beheer), Facturatie (meter + financiële afsluiting) en in het klantenportaal.
   ===================================================================== */
const resOk = () => typeof schemaV === "function" && schemaV() >= 77;
const RES_DREMPEL = 0.8;   // vanaf 80 % verbruik: waarschuwing (intern)
/** de stand van de reserve van een project (null = geen reserve ingesteld) */
function msReserve(pid) {
  const p = S.projecten[pid]; if (!p || !resOk()) return null;
  const pct = p.reserve_pct != null && p.reserve_pct !== "" ? Number(p.reserve_pct) : null, vast = p.reserve_bedrag != null && p.reserve_bedrag !== "" ? Number(p.reserve_bedrag) : null;
  if (pct == null && vast == null) return null;
  const rows = msRows(pid).filter(msTelt);
  const contract = r2(rows.filter(r => !isMw(r) && Number(r.lot) !== 21).reduce((s, r) => s + rowSigned(r), 0));
  const lot21 = r2(rows.filter(r => !isMw(r) && Number(r.lot) === 21).reduce((s, r) => s + rowSigned(r), 0));
  const bedrag = vast != null ? r2(vast) : r2(contract * pct / 100);
  const open = Object.values(S.goedkeuringen || {}).filter(g => g.project_id === pid && g.status === "open" && g.soort === "meerwerk");
  const inVoorstel = new Set(open.flatMap(g => (g.posten || []).map(x => x && x.id)).filter(Boolean));
  const mw = rows.filter(isMw);
  const som = (l) => r2(l.reduce((s, r) => s + rowSigned(r), 0));
  const gebruikt = som(mw.filter(r => r.akkoord_op)), voorstel = som(mw.filter(r => !r.akkoord_op && inVoorstel.has(r.id))), nogNiet = som(mw.filter(r => !r.akkoord_op && !inVoorstel.has(r.id)));
  const akkoord = Object.values(S.goedkeuringen || {}).filter(g => g.project_id === pid && g.status === "akkoord" && g.soort === "meerwerk").sort((a, b) => String(a.beslist_op || "").localeCompare(String(b.beslist_op || "")));
  return { pct, vast, bedrag, contract, lot21, gebruikt, voorstel, nogNiet, rest: r2(bedrag - gebruikt), frac: bedrag > 0 ? gebruikt / bedrag : gebruikt > 0 ? 9 : 0, akkoord, open };
}
/** de balk: gebruikt · in voorstel · over */
function resBalk(x) {
  const b = Math.max(x.bedrag, 0.01), g = Math.max(0, Math.min(1, x.gebruikt / b)), v = Math.max(0, Math.min(1 - g, x.voorstel / b));
  const kl = x.frac > 1 ? "var(--crit)" : x.frac >= RES_DREMPEL ? "var(--warn)" : "var(--ok)";
  return `<div class="res-balk" role="img" aria-label="Reserve: ${Math.round(x.frac * 100)} % gebruikt"><span style="width:${g * 100}%;background:${kl}"></span><span class="res-voorstel" style="width:${v * 100}%"></span></div>`;
}
function resCijfers(x, intern) {
  const over = x.rest < -0.005;
  return `<div class="res-cijfers">
      <div><span class="muted">Reserve</span><b>${eur2(x.bedrag)}</b><small class="muted">${x.vast != null ? "vast bedrag" : nl(x.pct, x.pct % 1 ? 1 : 0) + " % van " + eur2(x.contract)}</small></div>
      <div><span class="muted">Gebruikt</span><b>${eur2(x.gebruikt)}</b><small class="muted">${x.akkoord.length ? x.akkoord.length + (x.akkoord.length === 1 ? " goedgekeurd meerwerk" : " goedgekeurde meerwerken") : "nog geen meerwerk goedgekeurd"}</small></div>
      ${x.voorstel ? `<div><span class="muted">In voorstel</span><b>${eur2(x.voorstel)}</b><small class="muted">wacht op akkoord</small></div>` : ""}
      ${intern && x.nogNiet ? `<div><span class="muted">Nog voor te leggen</span><b>${eur2(x.nogNiet)}</b><small class="muted">meerwerkposten zonder voorstel</small></div>` : ""}
      <div><span class="muted">${over ? "Overschreden" : "Nog over"}</span><b style="color:${over ? "var(--crit)" : x.frac >= RES_DREMPEL ? "var(--warn)" : "var(--ok)"}">${eur2(Math.abs(x.rest))}</b><small class="muted">${over ? "boven de reserve" : Math.round(Math.max(0, 1 - x.frac) * 100) + " % van de reserve"}</small></div></div>`;
}
/** Meetstaat: instellen (beheer) + meter */
function msReserveHtml(p) {
  if (!resOk() || !msRows(p.id).length) return "";
  const x = msReserve(p.id); const beheer = isBeheer() && !S.msKlant;
  if (!x) return beheer ? `<div class="panel res-panel" style="margin-bottom:16px;padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:240px"><b>Budgetreserve</b><small class="muted" style="display:block">Een buffer naast de contractprijs voor onvoorziene werken: nooit gefactureerd, enkel verbruikt door meerwerken die de klant goedkeurt. Wat over is, betaalt de klant niet.</small></div><button class="btn sm primary" type="button" data-res="aan" data-pid="${p.id}">Reserve instellen (10 %)</button></div>` : "";
  const ctl = beheer ? `<div class="res-ctl"><select class="inline" style="width:auto" data-res="modus" data-pid="${p.id}"><option value="pct" ${x.vast == null ? "selected" : ""}>% van het contract</option><option value="bedrag" ${x.vast != null ? "selected" : ""}>vast bedrag</option><option value="geen">geen reserve</option></select>
      ${x.vast == null ? `<input class="inline num" data-res="pct" data-pid="${p.id}" value="${getalVeld(x.pct)}" inputmode="decimal" autocomplete="off" style="width:56px"> %` : `<input class="inline num" data-res="bedrag" data-pid="${p.id}" value="${getalVeld(x.vast)}" inputmode="decimal" autocomplete="off" style="width:110px"> excl. btw`}</div>` : "";
  return `<div class="panel res-panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Budgetreserve</h3><div class="muted" style="font-size:12px;margin-top:2px">Naast de contractprijs, nooit gefactureerd. Goedgekeurde meerwerken verbruiken ze; minwerk geeft terug. De klant ziet dezelfde meter in zijn portaal.</div></div>${ctl}</div>
    <div class="panel-body">${resBalk(x)}${resCijfers(x, true)}
      ${x.frac > 1 ? `<div class="res-let" style="color:var(--crit)">De reserve is overschreden: nieuwe meerwerken vallen volledig buiten de reserve. Bespreek het tijdig met de klant.</div>` : x.frac >= RES_DREMPEL ? `<div class="res-let" style="color:var(--warn)">Al ${Math.round(x.frac * 100)} % van de reserve is gebruikt. Een goed moment om de klant te verwittigen.</div>` : ""}
      ${beheer && Math.abs(x.lot21) > 0.5 ? `<div class="res-let">⚠ Lot 21 (onvoorziene kost, ${eur2(x.lot21)}) telt nog mee in de contractprijs en wordt dus gefactureerd. Met de budgetreserve is dat niet meer nodig: zet die posten op <b>Vervallen</b> (of op 0).</div>` : ""}</div></div>`;
}
/** een veld gewijzigd of aangezet */
async function resBewaar(pid, patch) {
  try { await dbUpdate("projecten", pid, patch); toast(patch.reserve_pct == null && patch.reserve_bedrag == null ? "Geen budgetreserve meer voor dit project" : "Budgetreserve bewaard"); } catch (e) { }
}
document.addEventListener("click", (e) => { const el = e.target.closest('[data-res="aan"]'); if (!el) return; e.preventDefault(); resBewaar(el.dataset.pid, { reserve_pct: 10, reserve_bedrag: null }); });
document.addEventListener("change", (e) => {
  const el = e.target; if (!el.dataset || !el.dataset.res || el.dataset.res === "aan") return; const pid = el.dataset.pid; const p = S.projecten[pid]; if (!p) return;
  if (el.dataset.res === "modus") {
    const x = msReserve(pid);
    if (el.value === "geen") { if (confirm("Geen budgetreserve meer voor dit project? De klant ziet de reserve dan niet meer in zijn portaal.")) resBewaar(pid, { reserve_pct: null, reserve_bedrag: null }); else render(); return; }
    if (el.value === "bedrag") return resBewaar(pid, { reserve_pct: null, reserve_bedrag: x ? x.bedrag : 0 });
    return resBewaar(pid, { reserve_pct: x && x.contract > 0 && x.vast != null ? Math.min(50, r2(x.vast / x.contract * 100)) : 10, reserve_bedrag: null });
  }
  const n = leesGetal(el.value);
  if (n == null || Number.isNaN(n) || n < 0 || (el.dataset.res === "pct" && n > 50)) { toast(el.dataset.res === "pct" ? "Geef een percentage tussen 0 en 50." : "Geef een bedrag van 0 of meer.", 5000); render(); return; }
  resBewaar(pid, el.dataset.res === "pct" ? { reserve_pct: r2(n), reserve_bedrag: null } : { reserve_bedrag: r2(n), reserve_pct: null });
});
