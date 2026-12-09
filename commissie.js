/* =====================================================================
   BROS Planbord — commissies op de meetstaat (v1.90, script 078; v1.91 portaal + mail, script 079). Geladen vóór app.js. Enkel voor beheer.
   Een project via een externe partij: een commissie (% van de klantprijs of een vast bedrag) op alle posten of een selectie.
   - De commissie zit onzichtbaar in de klantprijs (klant-EP = onze EP / (1 − commissie)); de databank verdeelt en herrekent
     (commissie_herreken) bij elke wijziging. Posten met klantakkoord of in een open voorstel liggen vast.
   - De marge van BROS blijft erbuiten: msTotals, de geraamde marges en de prijzen voor aannemers rekenen met basis_ep.
   - Opvolging: totaal, gefactureerd, verschuldigd (naar wat de klant betaalde), uitbetaald en nog te betalen.
   ===================================================================== */
const cmOk = () => typeof schemaV === "function" && schemaV() >= 78 && isBeheer();
const cmVan = (pid) => Object.values(S.commissies || {}).filter(c => c.project_id === pid).sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
const cmNaam = (c) => (c.contact_id && S.contacten[c.contact_id] ? S.contacten[c.contact_id].naam : "") || c.partner || "Partner";
const cmAandelen = (postId) => Object.values(S.commissie_posten || {}).filter(x => x.post_id === postId);
const cmBetalingen = (cid) => Object.values(S.commissie_betalingen || {}).filter(b => b.commissie_id === cid).sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
/** het deel van commissie cid in een post (€, met teken) */
function cmPostBedrag(r, cid) {
  const tot = msCommissie(r); if (!tot) return 0;
  const as = cmAandelen(r.id); const som = as.reduce((s, x) => s + Number(x.aandeel), 0); const a = as.find(x => x.commissie_id === cid);
  return a && som > 0 ? tot * Number(a.aandeel) / som : 0;
}
/** ligt de commissie van een post vast? (klantakkoord of in een open/goedgekeurd voorstel — zelfde regel als de databank) */
function cmVast(r) {
  if (r.akkoord_op) return true;
  return Object.values(S.goedkeuringen || {}).some(g => g.project_id === r.project_id && (g.status === "open" || g.status === "akkoord") && (g.posten || []).some(x => x && x.id === r.id));
}
/** stand van een commissie */
function cmStand(c) {
  const rows = msRows(c.project_id).filter(msTelt); let totaal = 0, n = 0;
  rows.forEach(r => { const b = cmPostBedrag(r, c.id); if (Math.abs(b) > 0.0001) { totaal += b; n++; } });
  let gefact = 0, verschuldigd = 0;
  (typeof vordOf === "function" ? vordOf(c.project_id) : []).filter(vordLocked).forEach(v => {
    let calc; try { calc = vordCalc(v); } catch (e) { return; }
    let deel = 0; Object.entries(calc.perPost || {}).forEach(([id, x]) => { const r = S.meetstaat_posten[id]; if (r) deel += Number(x.pct) * cmPostBedrag(r, c.id); });
    // verzonden facturen zijn herschaald naar het factuurbedrag (vordCalc): de commissie schaalt mee
    const b = vordBetaling(v, calc); const frac = b.incl > 0.005 ? Math.min(1, b.betaald / b.incl) : v.status === "betaald" ? 1 : 0;
    gefact += deel; verschuldigd += deel * frac;
  });
  const uitbetaald = cmBetalingen(c.id).reduce((s, b) => s + Number(b.bedrag || 0), 0);
  return { totaal: r2(totaal), n, gefact: r2(gefact), verschuldigd: r2(verschuldigd), uitbetaald: r2(uitbetaald), teBetalen: r2(Math.max(0, verschuldigd - uitbetaald)) };
}
function cmBereik(c) {
  const lots = c.loten == null ? null : c.loten.map(Number);
  const inN = (c.posten_in || []).length, uitN = (c.posten_uit || []).length;
  const deel = lots == null ? "alle posten" : [lots.length ? (lots.length === 1 ? "lot " : "loten ") + lots.sort((a, b) => a - b).join(", ") : "", inN ? inN + " losse post" + (inN === 1 ? "" : "en") : ""].filter(Boolean).join(" + ") || "geen posten";
  return deel + (uitN ? ` (zonder ${uitN} post${uitN === 1 ? "" : "en"})` : "");
}
const cmTag = (r) => `<span class="cm-tag" title="Inclusief ${nl(Number(r.commissie) * 100, 2)} % commissie (${eur2(msCommissie(r))}) — niet in de marge">C</span>`;

/** 1.91 (script 079): ziet de partner dit in een portaal? */
function cmPortaal(c) {
  const k = c.contact_id && S.contacten[c.contact_id];
  if (!k) return `<div class="cm-portaal muted">Geen contact gekoppeld: de partner ziet de commissie niet in een portaal en krijgt geen mail.</div>`;
  if (k.user_id) return `<div class="cm-portaal" style="color:var(--ok)">✓ ${esc(k.naam)} ziet deze commissie in het portaal${k.email ? " en krijgt een mail bij elke uitbetaling" : ""} (enkel de eigen cijfers, geen posten of prijzen).</div>`;
  if (!k.email) return `<div class="cm-portaal muted">${esc(k.naam)} heeft geen e-mailadres: geen portaal en geen mails.</div>`;
  return `<div class="cm-portaal"><span class="muted">${esc(k.naam)} heeft nog geen portaaltoegang.</span> ${typeof driveReady === "function" && driveReady() ? `<button class="btn sm ghost" type="button" data-act="portaal-invite" data-cid="${k.id}" data-pid="${c.project_id}" data-rol="aannemer">Portaal-toegang geven</button>` : ""}</div>`;
}
/** paneel: in de meetstaat (instellen) en bij facturatie (opvolging) */
function cmPanelHtml(p, plaats) {
  if (!cmOk() || S.msKlant) return "";
  const cs = cmVan(p.id); const ms = plaats === "meetstaat";
  if (!cs.length) return ms && msRows(p.id).length ? `<div class="panel cm-panel" style="margin-bottom:16px;padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:240px"><b>Commissie</b><small class="muted" style="display:block">Komt dit project via een externe partij? Leg een commissie vast (% van de klantprijs of een vast bedrag) op alle posten of een selectie. Ze zit onzichtbaar in de klantprijs en telt niet mee in de marge.</small></div><button class="btn sm" type="button" data-cm="nieuw" data-pid="${p.id}">+ Commissie</button></div>` : "";
  const rij = (c) => { const s = cmStand(c);
    return `<div class="cm-rij"><div class="cm-kop"><div><b>${esc(cmNaam(c))}</b><small class="muted" style="display:block">${c.soort === "pct" ? nl(Number(c.waarde), Number(c.waarde) % 1 ? 2 : 0) + " % van de klantprijs" : "vast bedrag " + eur2(c.waarde)} · ${esc(cmBereik(c))} · ${s.n} post${s.n === 1 ? "" : "en"}</small></div>
        <div class="cm-knoppen"><button class="btn sm ghost" type="button" data-cm="bewerk" data-id="${c.id}">Bewerken</button><button class="btn sm" type="button" data-cm="betaal" data-id="${c.id}">Uitbetaling</button></div></div>
      ${cmPortaal(c)}
      <div class="res-cijfers cm-cijfers">
        <div><span class="muted">Commissie</span><b>${eur2(s.totaal)}</b><small class="muted">in de klantprijs</small></div>
        <div><span class="muted">Gefactureerd</span><b>${eur2(s.gefact)}</b><small class="muted">aan de klant</small></div>
        <div><span class="muted">Verschuldigd</span><b>${eur2(s.verschuldigd)}</b><small class="muted">volgens wat de klant betaalde</small></div>
        <div><span class="muted">Uitbetaald</span><b>${eur2(s.uitbetaald)}</b><small class="muted">${cmBetalingen(c.id).length} betaling${cmBetalingen(c.id).length === 1 ? "" : "en"}</small></div>
        <div><span class="muted">Nu te betalen</span><b style="color:${s.teBetalen > 0.005 ? "var(--warn)" : "var(--ok)"}">${eur2(s.teBetalen)}</b><small class="muted">${s.uitbetaald > s.verschuldigd + 0.005 ? "voorschot " + eur2(s.uitbetaald - s.verschuldigd) : "aan de partner"}</small></div></div>
      ${cmBetalingen(c.id).length && !ms ? `<ul class="cm-betalingen">${cmBetalingen(c.id).map(b => `<li><span>${esc(fmtLong(b.datum))}${b.omschrijving ? ` · ${esc(b.omschrijving)}` : ""}</span><span class="num">${eur2(b.bedrag)} <button class="btn ghost sm" type="button" data-cm="betaal-weg" data-id="${b.id}" title="Uitbetaling verwijderen">✕</button></span></li>`).join("")}</ul>` : ""}</div>`; };
  return `<div class="panel cm-panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Commissie</h3><div class="muted" style="font-size:12px;margin-top:2px">${ms ? "Zit onzichtbaar in de klantprijs van de gekozen posten (C in de kolom EP) en telt niet mee in de marge. Enkel zichtbaar voor beheer." : "Wat de partner krijgt: verschuldigd naarmate de klant betaalt."}</div></div>${ms ? `<button class="btn sm" type="button" data-cm="nieuw" data-pid="${p.id}">+ Commissie</button>` : ""}</div>
    <div class="panel-body">${cs.map(rij).join("")}</div></div>`;
}

/** formulier: partner, % of vast bedrag, en de posten */
function cmForm(pid, id) {
  const p = S.projecten[pid]; const c = id ? S.commissies[id] : null; if (!p) return;
  const rows = msRows(pid).filter(msTelt); const lots = [...new Set(rows.map(r => r.lot))].sort((a, b) => a - b);
  const alle = !c || c.loten == null; const lotSet = new Set((c && c.loten || []).map(Number)); const inSet = new Set(c ? c.posten_in || [] : []), uitSet = new Set(c ? c.posten_uit || [] : []);
  const lotAan = (nr) => alle || lotSet.has(nr);
  const postAan = (r) => !uitSet.has(r.id) && (lotAan(r.lot) || inSet.has(r.id) || (r.herkomst_post_id && inSet.has(r.herkomst_post_id)));
  const projC = new Set(contactsOf(pid).map(x => x.c.id));
  const cOpts = Object.values(S.contacten).sort((a, b) => (projC.has(b.id) - projC.has(a.id)) || String(a.naam).localeCompare(String(b.naam), "nl"));
  const vast = rows.filter(cmVast).length;
  const boom = lots.map(nr => { const rs = rows.filter(r => r.lot === nr); const som = rs.reduce((s, r) => s + msBasisSigned(r), 0);
    return `<details class="cm-lot" ${!alle && !lotAan(nr) && rs.some(postAan) ? "open" : ""}><summary><label class="chk" onclick="event.stopPropagation()"><input type="checkbox" data-cm-lot="${nr}" ${lotAan(nr) ? "checked" : ""}> <b>${esc(lotName(nr))}</b></label> <span class="muted num" style="font-size:12px">${rs.length} posten · ${eur2(som)}</span></summary>
      ${rs.map(r => `<label class="chk cm-post"><input type="checkbox" name="cm_p" value="${r.id}" data-lot="${nr}" ${postAan(r) ? "checked" : ""}> <span><span class="num muted">${esc(r.code || "")}</span> ${esc(r.omschrijving || "")}${isMw(r) ? ` <span class="pill ${r.status}" style="font-size:10px">${MS_STATUS[r.status]}</span>` : ""}${cmVast(r) ? ` <span title="Klantakkoord of open voorstel: de commissie van deze post ligt vast">🔒</span>` : ""}<small class="muted num" style="float:right">${eur2(msBasisSigned(r))}</small></span></label>`).join("")}</details>`; }).join("");
  openModal((c ? "Commissie — " : "Nieuwe commissie — ") + projName(p), `<div class="form-grid">
      <div class="field"><label for="cm_contact">Partner (contact)</label><select id="cm_contact" name="contact"><option value="">— geen contact —</option>${opts(cOpts.map(x => [x.id, x.naam + (projC.has(x.id) ? " · dit project" : "")]), c ? c.contact_id || "" : "")}</select></div>
      <div class="field"><label for="cm_partner">of naam van de partner</label><input id="cm_partner" name="partner" value="${esc(c ? c.partner || "" : "")}" placeholder="bv. Tau Tim Vastgoed"></div>
      <div class="field"><label for="cm_soort">Commissie</label><select id="cm_soort" name="soort">${opts([["pct", "% van de klantprijs"], ["bedrag", "vast bedrag (excl. btw)"]], c ? c.soort : "pct")}</select></div>
      <div class="field"><label for="cm_waarde" id="cm_waarde_l">${c && c.soort === "bedrag" ? "Bedrag (€ excl. btw)" : "Percentage"}</label><input id="cm_waarde" name="waarde" inputmode="decimal" autocomplete="off" value="${c ? getalVeld(c.waarde) : ""}" placeholder="${c && c.soort === "bedrag" ? "bv. 2.500" : "bv. 5"}"></div>
      <div class="field span2"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><label style="margin:0">Op welke posten?</label><label class="chk" style="font-size:13px"><input type="checkbox" id="cm_alle" ${alle ? "checked" : ""}> alle posten (ook nieuwe loten later)</label></div>
        <div class="cm-boom" style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px 10px;margin-top:6px">${boom || `<div class="muted">Nog geen posten in de meetstaat.</div>`}</div>
        <small class="muted" style="display:block;margin-top:6px">Een aangevinkt lot neemt ook nieuwe posten en meer-/minwerk in dat lot mee; vink losse posten uit om ze over te slaan. Meer-/minwerk op een gekozen post volgt die post. Posten uit een keuze van de klant krijgen nooit commissie.${vast ? ` <b>${vast} post${vast === 1 ? "" : "en"} 🔒</b> liggen vast (klantakkoord of open voorstel): hun commissie verandert niet meer. Trek een open voorstel in en leg het opnieuw voor om de commissie mee te nemen.` : ""}</small></div>
      <div class="field span2"><label for="cm_opm">Opmerking (intern)</label><input id="cm_opm" name="opmerking" value="${esc(c ? c.opmerking || "" : "")}" placeholder="bv. afspraak per mail van 12/12"></div>
    </div>`, {
    saveLabel: "Bewaren", wide: true,
    onDelete: c ? async () => { if (!confirm(`Commissie van ${cmNaam(c)} verwijderen? De klantprijzen van de vrije posten zakken weer naar onze prijs.`)) return false; try { await dbDelete("commissies", c.id); await cmNaBewaren(pid); toast("Commissie verwijderd"); } catch (e) { return false; } } : undefined,
    onSave: async () => {
      const f = $("#mform"); const soort = f.querySelector("#cm_soort").value; const w = leesGetal(f.querySelector("#cm_waarde").value);
      if (w == null || Number.isNaN(w) || w < 0 || (soort === "pct" && w > 40)) { toast(soort === "pct" ? "Geef een percentage tussen 0 en 40." : "Geef een bedrag van 0 of meer.", 5000); return false; }
      const contact = f.querySelector("#cm_contact").value || null; const partner = f.querySelector("#cm_partner").value.trim();
      if (!contact && !partner) { toast("Kies een contact of vul de naam van de partner in."); return false; }
      const sel = cmSelectie(f, rows, lots);
      if (!sel.n) { toast("Vink minstens één post aan."); return false; }
      const rij = { contact_id: contact, partner, soort, waarde: soort === "pct" ? Math.round(w * 1e4) / 1e4 : r2(w), loten: sel.loten, posten_in: sel.posten_in, posten_uit: sel.posten_uit, opmerking: f.querySelector("#cm_opm").value.trim() };
      try { if (c) await dbUpdate("commissies", c.id, rij); else await dbInsert("commissies", { project_id: pid, ...rij }); } catch (e) { return false; }
      await cmNaBewaren(pid);
      const s = cmVan(pid).map(cmStand).reduce((t, x) => t + x.totaal, 0);
      toast(`Commissie bewaard — ${eur2(s)} zit nu in de klantprijs`, 5000);
    },
  });
  const f = $("#mform");
  const soortWissel = () => { const b = f.querySelector("#cm_soort").value === "bedrag"; f.querySelector("#cm_waarde_l").textContent = b ? "Bedrag (€ excl. btw)" : "Percentage"; f.querySelector("#cm_waarde").placeholder = b ? "bv. 2.500" : "bv. 5"; };
  f.querySelector("#cm_soort").addEventListener("change", soortWissel);
  f.querySelector("#cm_alle").addEventListener("change", (e) => { if (e.target.checked) f.querySelectorAll("[data-cm-lot], input[name=cm_p]").forEach(i => { i.checked = true; }); });
  f.querySelectorAll("[data-cm-lot]").forEach(i => i.addEventListener("change", () => { f.querySelectorAll(`input[name=cm_p][data-lot="${i.dataset.cmLot}"]`).forEach(x => { x.checked = i.checked; }); if (!i.checked) f.querySelector("#cm_alle").checked = false; }));
  f.querySelectorAll("input[name=cm_p]").forEach(i => i.addEventListener("change", () => { if (!i.checked) f.querySelector("#cm_alle").checked = false; }));
}
/** de aanvinkingen omzetten naar loten / posten_in / posten_uit */
function cmSelectie(f, rows, lots) {
  const aan = new Set([...f.querySelectorAll("input[name=cm_p]:checked")].map(i => i.value));
  const lotAan = new Set([...f.querySelectorAll("[data-cm-lot]:checked")].map(i => Number(i.dataset.cmLot)));
  const alle = f.querySelector("#cm_alle").checked;
  const uit = rows.filter(r => lotAan.has(r.lot) && !aan.has(r.id)).map(r => r.id);
  const inn = rows.filter(r => !lotAan.has(r.lot) && aan.has(r.id)).map(r => r.id);
  return { loten: alle && lots.every(n => lotAan.has(n)) ? null : [...lotAan].sort((a, b) => a - b), posten_in: inn, posten_uit: uit, n: aan.size };
}
/** na een wijziging: de nieuwe aandelen en klantprijzen ophalen */
async function cmNaBewaren(pid) {
  try { await refetch("commissie_posten"); await msRefetch(msRows(pid).map(r => r.id)); } catch (e) { }
}
function cmBetaalForm(cid) {
  const c = S.commissies[cid]; if (!c) return; const s = cmStand(c);
  openModal("Uitbetaling commissie — " + cmNaam(c), `<div class="form-grid">
      <div class="field"><label for="cmb_datum">Datum</label><input id="cmb_datum" name="datum" type="date" value="${todayIso}" required></div>
      <div class="field"><label for="cmb_bedrag">Bedrag (€ excl. btw)</label><input id="cmb_bedrag" name="bedrag" inputmode="decimal" autocomplete="off" value="${s.teBetalen > 0.005 ? getalVeld(s.teBetalen) : ""}" required></div>
      <div class="field span2"><label for="cmb_oms">Omschrijving</label><input id="cmb_oms" name="omschrijving" placeholder="bv. factuur partner 2026-031"></div>
      ${(() => { const k = c.contact_id && S.contacten[c.contact_id]; return k && k.email ? `<div class="field span2 muted" style="font-size:13px">${esc(k.naam)} krijgt na het bewaren een korte mail met het bedrag en de stand.</div>` : ""; })()}
      <div class="field span2 muted" style="font-size:13px">Nu verschuldigd: <b>${eur2(s.verschuldigd)}</b> · al uitbetaald: <b>${eur2(s.uitbetaald)}</b> · totale commissie: ${eur2(s.totaal)}</div></div>`, {
    saveLabel: "Bewaren",
    onSave: async () => {
      const f = $("#mform"); const b = leesGetal(f.querySelector("#cmb_bedrag").value);
      if (b == null || Number.isNaN(b) || Math.abs(b) < 0.005) { toast("Geef het uitbetaalde bedrag."); return false; }
      let rij; try { rij = await dbInsert("commissie_betalingen", { commissie_id: cid, datum: f.querySelector("#cmb_datum").value || todayIso, bedrag: r2(b), omschrijving: f.querySelector("#cmb_oms").value.trim() }); } catch (e) { return false; }
      // 1.91: de partner krijgt een korte mail met de stand (als hij een e-mailadres heeft)
      const k = c.contact_id && S.contacten[c.contact_id];
      if (k && k.email && typeof driveReady === "function" && driveReady()) {
        try { const j = await driveCall("commissiemail", { id: rij.id }); toast(j && j.naar && j.naar.length ? `Uitbetaling bewaard — ${k.naam} kreeg een mail` : "Uitbetaling bewaard", 5000); }
        catch (e) { toast("Uitbetaling bewaard, maar de mail aan de partner lukte niet: " + e.message, 7000); }
      } else toast("Uitbetaling bewaard");
    },
  });
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-cm]"); if (!el || el.tagName === "INPUT") return; e.preventDefault();
  const a = el.dataset.cm;
  if (a === "nieuw") return cmForm(el.dataset.pid, null);
  if (a === "bewerk") { const c = S.commissies[el.dataset.id]; if (c) cmForm(c.project_id, c.id); return; }
  if (a === "betaal") return cmBetaalForm(el.dataset.id);
  if (a === "betaal-weg") { const b = S.commissie_betalingen[el.dataset.id]; if (b && confirm(`Uitbetaling van ${eur2(b.bedrag)} (${fmtLong(b.datum)}) verwijderen?`)) dbDelete("commissie_betalingen", b.id).catch(() => { }); }
});
