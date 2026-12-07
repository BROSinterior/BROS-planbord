/* =====================================================================
   BROS Klantenportaal — Oplevering (v1.85, script 074)
   - Per oplevering: het besluit, de documenten (PV, aanvullingen, bevestiging) met hun vingerafdruk (SHA-256) en de
     knop "Ik heb dit document ontvangen" (ontvangstbevestiging met tijdstip).
   - Een PV dat op afstand goedgekeurd moet worden: eerst de pdf openen, dan aanvinken, naam en hoedanigheid → akkoord.
   - De stand van elk punt (Open, In uitvoering, Klaar gemeld, Afgewerkt) en wie eraan werkt.
   Leest enkel de views klant_opleveringen, klant_oplevering_documenten en klant_opleverpunten. Geladen na portaal.js.
   ===================================================================== */
const OPK_BESLUIT = { zonder: "Voorlopig opgeleverd zonder opmerkingen", met: "Voorlopig opgeleverd met opmerkingen", uitgesteld: "Oplevering uitgesteld" };
const OPK_DOC = { pv: "Proces-verbaal van voorlopige oplevering", uitstel: "Proces-verbaal van uitstel", aanvulling: "Aanvulling", bevestiging: "Bevestiging van de afwerking" };
const opkVan = (p) => (D().opl || []).filter(o => o.project_id === p.id).sort((a, b) => (b.nr || 0) - (a.nr || 0));
const opkDocs = (oid) => (D().oplDocs || []).filter(d => d.oplevering_id === oid).sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
const opkPunten = (oid) => (D().oplPunten || []).filter(v => v.oplevering_id === oid).sort((a, b) => (a.aanvulling || 0) - (b.aanvulling || 0) || (a.opl_nr || 0) - (b.opl_nr || 0));
const opkSt = (v) => v.status === "open" ? (v.gestart_op ? ["In uitvoering", "grijs"] : ["Open", "minwerk"]) : v.status === "opgelost" ? ["Klaar gemeld — BROS controleert", "grijs"] : v.status === "gecontroleerd" ? ["Afgewerkt", "akkoord"] : ["Vervallen", "grijs"];
const opkEur = (n) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const opkTeDoen = (p) => opkVan(p).filter(o => o.status === "ter_ondertekening").length + opkVan(p).reduce((s, o) => s + opkDocs(o.id).filter(d => !d.ontvangen_op).length, 0);
function oplKlantTab(p) {
  if (!opkVan(p).length) return [];
  const n = opkTeDoen(p);
  return [["oplevering", "Oplevering" + (n ? ` <span class="badge">${n}</span>` : "")]];
}
function oplWelkom(p) {
  const w = opkVan(p).filter(o => o.status === "ter_ondertekening"); if (!w.length) return "";
  return `<div class="notice" style="border-color:var(--warn)"><div><b>Het proces-verbaal van de oplevering wacht op je goedkeuring</b><div class="muted" style="font-size:13px">Lees het na en keur het goed met je naam.</div></div><button class="btn primary sm" data-tab="oplevering">Bekijken</button></div>`;
}
function vOpleveringKlant(p) {
  const os = opkVan(p); if (!os.length) return vWelkom(p);
  const st = S.opk || (S.opk = {}); const naam = (D().ik[0]?.naam || S.me?.name || "");
  const kaart = (o) => {
    const docs = opkDocs(o.id), ps = opkPunten(o.id); const b = o.betaling; const k = o.klant_teken || {}; const pv = docs.find(d => d.soort === "pv" || d.soort === "uitstel");
    const open = ps.filter(v => v.status === "open" || v.status === "opgelost").length; const s = st[o.id] || {};
    const akkoordForm = o.status === "ter_ondertekening" && pv ? `<div class="panel-body" style="border-top:1px solid var(--line)"><form class="opk-form" data-opk="${o.id}">
        <p style="margin-top:0">BROS heeft dit proces-verbaal al getekend. Lees het na en keur het goed. Je goedkeuring wordt vastgelegd met je naam, je login, het tijdstip en je IP-adres; je krijgt een bevestiging per mail.</p>
        <p><button class="btn" type="button" data-act="opk-pdf" data-id="${pv.id}">📄 Proces-verbaal openen</button></p>
        <div class="field"><label for="opk_n_${o.id}">Je naam</label><input id="opk_n_${o.id}" name="naam" required value="${esc(s.naam != null ? s.naam : naam)}" style="max-width:360px"></div>
        <div class="field"><label for="opk_h_${o.id}">Je tekent als</label><input id="opk_h_${o.id}" name="hoed" required value="${esc(s.hoed != null ? s.hoed : "opdrachtgever")}" style="max-width:360px"></div>
        <label class="check"><input type="checkbox" name="ok" ${s.gelezen ? "" : "disabled"} ${s.ok ? "checked" : ""}> <span>Ik heb het proces-verbaal gelezen en keur het goed${pv ? "" : ""}.${s.gelezen ? "" : ` <span class="muted">(open eerst de pdf)</span>`}</span></label>
        <div class="gk-actions"><button class="btn primary" type="submit">Goedkeuren</button></div><div class="msg"></div></form></div>` : "";
    return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h2>Oplevering O${o.nr} · ${fmtLang(o.datum)}</h2><div class="muted" style="font-size:13px">${o.omvang === "deel" ? "Deeloplevering: " + nt(o.omvang_tekst || "") : "Volledig project"} · ${esc(OPK_BESLUIT[o.besluit] || "")}${o.status === "ter_ondertekening" ? " · <b>wacht op je goedkeuring</b>" : o.status === "bevestigd" ? " · alle punten afgewerkt" : ""}</div></div></div>
      ${o.besluit === "uitgesteld" ? `<div class="panel-body">Reden: ${nt(o.uitstel_reden || "")}<br>Nieuwe datum: <b>${fmtLang(o.nieuwe_datum)}</b></div>` : ""}
      ${k.wijze === "geweigerd" ? `<div class="panel-body" style="color:var(--muted)">Het proces-verbaal werd niet door de opdrachtgever getekend.</div>` : k.wijze ? `<div class="panel-body muted" style="font-size:13px">Getekend door ${nt(k.naam || "")}${k.hoedanigheid ? " (" + nt(k.hoedanigheid) + ")" : ""}${k.wijze === "portaal" ? " in het portaal" : ""} en ${nt(o.bros_naam || "BROS")} (BROS)${o.getekend_op ? " op " + fmtLang(o.getekend_op) : ""}.</div>` : ""}
      ${akkoordForm}
      ${docs.length ? `<div class="panel-body" style="border-top:1px solid var(--line)"><table class="t"><tbody>${docs.map(d => `<tr><td><b>${esc(d.soort === "aanvulling" ? "Aanvulling " + d.nr : OPK_DOC[d.soort])}</b><div class="muted" style="font-size:12px">${fmtLang(d.created_at)} · controlecode (SHA-256) <span class="num">${esc(d.sha256.slice(0, 16))}…</span></div></td>
          <td class="r" style="white-space:nowrap"><button class="btn sm" data-act="opk-pdf" data-id="${d.id}">Openen</button> ${d.ontvangen_op ? `<span class="muted" style="font-size:12px">✓ ontvangen ${fmt(d.ontvangen_op)}</span>` : o.status === "ter_ondertekening" && (d.soort === "pv" || d.soort === "uitstel") ? "" : `<button class="btn sm primary" data-act="opk-ontv" data-id="${d.id}">Ik heb dit ontvangen</button>`}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${b ? `<div class="panel-body" style="border-top:1px solid var(--line);font-size:14px"><b>Betalingsafspraak</b><br>Saldo ${opkEur(b.saldo)} incl. btw · direct te betalen ${opkEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0))}${b.vervaldag ? " tegen " + fmtLang(b.vervaldag) : ""}${Number(b.inhouding) > 0 ? ` · inhouding ${opkEur(b.inhouding)} tot de gekoppelde punten afgewerkt zijn` : ""}${b.rest ? `<br><span class="muted">${nt(b.rest)}</span>` : ""}</div>` : ""}
      ${ps.length ? `<div class="panel-body" style="border-top:1px solid var(--line)"><h3 style="margin:0 0 8px">Punten${open ? ` <span class="muted" style="font-weight:400">${open} nog niet afgewerkt</span>` : ""}</h3><table class="t"><tbody>${ps.map(v => { const [l, c] = opkSt(v); const f = (v.fotos || [])[0]; return `<tr><td class="num" style="width:38px"><b>${v.aanvulling ? "A" + v.aanvulling + "." : ""}${v.opl_nr}</b></td><td style="width:56px">${f ? `<img src="${esc(safeUrl(f.url))}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:6px" data-lb="${esc(safeUrl(f.url))}">` : ""}</td><td><b>${nt(v.titel || "")}</b><div class="muted" style="font-size:12px">${nt(v.ruimte || "")}${v.uitvoerder ? " · " + nt(v.uitvoerder) : ""}${v.deadline && (v.status === "open") ? " · tegen " + fmt(v.deadline) : ""}${v.afgesloten_op ? " · afgewerkt " + fmt(v.afgesloten_op) : ""}</div></td><td class="r"><span class="pill ${c}">${l}</span></td></tr>`; }).join("")}</tbody></table></div>` : ""}
    </div>`;
  };
  return `<h1 style="margin-bottom:6px">Oplevering</h1><p class="muted" style="margin-bottom:16px;max-width:680px">Het proces-verbaal van de oplevering en de opvolging van elk punt. De documenten liggen vast: de controlecode (SHA-256) is de vingerafdruk van het pdf-bestand dat je per mail kreeg. Bevestig hier dat je ze ontvangen hebt.</p>${os.map(kaart).join("")}`;
}
async function opkPdf(did) {
  const d = (D().oplDocs || []).find(x => x.id === did); if (!d) return;
  const w = window.open("", "_blank");
  const { data, error } = await sb.storage.from("opleveringen").createSignedUrl(d.pad, 900);
  if (error || !data) { if (w) w.close(); toast("De pdf kon niet geopend worden: " + (error?.message || "onbekend"), 6000); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  const o = (D().opl || []).find(x => x.id === d.oplevering_id);
  if (o && o.status === "ter_ondertekening") { const f = document.querySelector(`form.opk-form[data-opk="${o.id}"]`); S.opk = S.opk || {}; S.opk[o.id] = { ...(S.opk[o.id] || {}), gelezen: true, naam: f ? f.naam.value : undefined, hoed: f ? f.hoed.value : undefined }; render(true); }
}
async function opkOntvangen(did, el) {
  if (el) el.disabled = true;
  const { error } = await sb.rpc("oplevering_doc_ontvangen", { p_doc: did, p_naam: D().ik[0]?.naam || "" });
  if (error) { toast("Dat lukte niet: " + error.message, 6000); if (el) el.disabled = false; return; }
  try { await loadAll(true); } catch (e) { } render(true); toast("Bedankt — de ontvangst is vastgelegd.");
}
async function opkAkkoord(oid, form) {
  const m = form.querySelector(".msg"); const naam = form.naam.value.trim(), hoed = form.hoed.value.trim();
  if (naam.length < 2) { m.className = "msg err"; m.textContent = "Vul je naam in."; return; }
  if (hoed.length < 2) { m.className = "msg err"; m.textContent = "Vul in als wat je tekent (bv. eigenaar, opdrachtgever)."; return; }
  if (!form.ok.checked) { m.className = "msg err"; m.textContent = S.opk && S.opk[oid] && S.opk[oid].gelezen ? "Vink aan dat je het proces-verbaal gelezen hebt en goedkeurt." : "Open eerst het proces-verbaal."; return; }
  m.className = "msg"; m.textContent = "Even geduld…"; form.querySelectorAll("button").forEach(b => b.disabled = true); S.gkBezig = true;
  try {
    const { error } = await sb.rpc("oplevering_klant_akkoord", { p_id: oid, p_naam: naam, p_hoedanigheid: hoed });
    if (error) { m.className = "msg err"; m.textContent = "Dat lukte niet: " + error.message; form.querySelectorAll("button").forEach(b => b.disabled = false); return; }
    if (cfg.driveScriptUrl) { try { const r = await fetch(cfg.driveScriptUrl, { method: "POST", body: JSON.stringify({ action: "opleveringmail", soort: "akkoord", id: oid, token: S.session?.access_token || "" }), redirect: "follow" }); await r.json(); } catch (e) { } }
    if (S.opk) delete S.opk[oid];
    try { await loadAll(true); } catch (e) { }
    render(); toast("Bedankt — je goedkeuring is vastgelegd. Je krijgt een bevestiging per mail.", 7000);
  } finally { S.gkBezig = false; }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]"); if (!el || !S.ready) return;
  if (el.dataset.act === "opk-pdf") { e.preventDefault(); opkPdf(el.dataset.id); }
  if (el.dataset.act === "opk-ontv") { e.preventDefault(); opkOntvangen(el.dataset.id, el); }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest && e.target.closest("form.opk-form"); if (!f) return;
  e.preventDefault(); if (!S.gkBezig) opkAkkoord(f.dataset.opk, f);
});
