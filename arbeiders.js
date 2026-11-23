/* =====================================================================
   BROS Planbord — arbeiders.js (v1.80, script 071)
   Scherm "Arbeiders" (Meer ▾, enkel beheer) voor de arbeiders van BROS die met het werkportaal (arbeider/) werken:
   - "+ Arbeider": een login voor het werkportaal (uitnodiging per mail via het Drive-script, actie "arbeiderlogin").
   - Projecten aan een arbeider koppelen (project_arbeiders); taken en werfpunten wijs je toe zoals aan een medewerker.
   - Uren ter goedkeuring: goedkeuren (eventueel na aanpassing), terugsturen met een reden. Goedgekeurde uren komen in Uren.
   - Kastickets: goedkeuren → de foto gaat meteen per mail naar de boekhouding (Yuki-inbox); privé betaalde tickets
     blijven bij "Terug te betalen" staan tot je ze afvinkt.
   Geen meetstaten, prijzen of facturatie in het werkportaal. Geladen vóór app.js.
   ===================================================================== */
const arbKlaar = () => schemaV() >= 71 && !!S.werk_uren && !!S.kastickets && !!S.project_arbeiders;
const arbLijst = () => Object.values(S.profiles || {}).filter(u => u.role === "arbeider").sort((a, b) => (a.active === false) - (b.active === false) || (a.name || "").localeCompare(b.name || ""));
const arbUrenOpen = () => Object.values(S.werk_uren || {}).filter(u => u.status === "ingediend").sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
const arbTicketsOpen = () => Object.values(S.kastickets || {}).filter(k => k.status === "ingediend").sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
const arbTerug = () => Object.values(S.kastickets || {}).filter(k => k.status === "goedgekeurd" && k.betaald === "prive" && !k.terugbetaald_op);
const arbTeller = () => isBeheer() && arbKlaar() ? arbUrenOpen().length + arbTicketsOpen().length : 0;
const arbNaam = (id) => (S.profiles[id] || {}).name || "—";
const arbEur = (n) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR" });
const arbProjs = (uid) => Object.values(S.project_arbeiders || {}).filter(x => x.user_id === uid).map(x => S.projecten[x.project_id]).filter(Boolean);
const ARB = { urls: {}, nieuw: false, open: {} };

function vArbeiders() {
  if (!isBeheer()) return `<div class="panel"><div class="empty"><b>Enkel voor beheerders</b></div></div>`;
  if (!arbKlaar()) return `<div class="page-head"><div><h1>Arbeiders</h1></div></div><div class="panel"><div class="empty"><b>Nog niet actief</b>Voer databasescript 071 uit in Supabase en herlaad.</div></div>`;
  const uren = arbUrenOpen(), tickets = arbTicketsOpen(), terug = arbTerug(), arbs = arbLijst();
  setTimeout(arbFotos, 0);
  // uren per arbeider gegroepeerd
  const perArb = {}; uren.forEach(u => { (perArb[u.user_id] = perArb[u.user_id] || []).push(u); });
  const urenRij = (u) => { const t = S.taken[u.taak_id]; const p = S.projecten[u.project_id];
    return `<tr data-wu="${u.id}"><td class="num">${esc(fmt(u.datum))}</td><td><div class="row-title">${t ? esc(t.titel) : `<span class="muted">andere uren</span>`}<small>${esc(projName(p))}</small></div></td>
      <td class="r num muted">${u.gepland != null ? nl(u.gepland) + " u" : "—"}</td>
      <td class="r"><input class="num" data-wu-uren="${u.id}" value="${esc(String(u.uren).replace(".", ","))}" style="width:64px;text-align:right" inputmode="decimal" aria-label="Uren"></td>
      <td class="num muted">${u.tijd_van ? esc(String(u.tijd_van).slice(0, 5)) + "–" + esc(String(u.tijd_tot || "").slice(0, 5)) : ""}</td>
      <td style="max-width:260px">${u.opmerking ? esc(u.opmerking) : ""}${u.taak_klaar ? ` <span class="pill done">taak klaar</span>` : ""}</td>
      <td class="r" style="white-space:nowrap"><button class="btn sm primary" data-arb="uren-ok" data-id="${u.id}">✓ Goedkeuren</button> <button class="btn sm ghost" data-arb="uren-terug" data-id="${u.id}">↩ Terugsturen</button></td></tr>`; };
  const ticketKaart = (k, beoordeel) => { const p = S.projecten[k.project_id]; const pad = (k.fotos || [])[0]?.path || "";
    return `<div class="arb-ticket"><img data-arb-foto="${esc(pad)}" alt="" ${ARB.urls[pad] ? `src="${esc(ARB.urls[pad])}"` : ""}>
      <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(k.winkel || "Kasticket")} · ${esc(fmt(k.datum))}</b><b class="num">${arbEur(k.bedrag)}</b></div>
        <div class="muted" style="font-size:13px">${esc(arbNaam(k.user_id))} · ${k.betaald === "prive" ? `<b style="color:var(--warn)">privé betaald</b>` : "kaart BROS"} · ${p ? esc(projName(p)) : "algemeen"}${(k.fotos || []).length > 1 ? " · " + k.fotos.length + " foto's" : ""}</div>
        ${k.omschrijving ? `<div style="font-size:13px;margin-top:2px">${esc(k.omschrijving)}</div>` : ""}
        ${beoordeel ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn sm primary" data-arb="kt-ok" data-id="${k.id}">✓ Goedkeuren en naar de boekhouding</button><button class="btn sm ghost" data-arb="kt-nee" data-id="${k.id}">✕ Afkeuren</button></div>`
          : `<div class="muted" style="font-size:12px;margin-top:4px">${k.status === "afgekeurd" ? "afgekeurd" + (k.reden ? ": " + esc(k.reden) : "") : k.gemaild_op ? "gemaild naar " + esc(k.gemaild_naar || "de boekhouding") + " op " + esc(fmt(k.gemaild_op)) : `<span style="color:var(--crit)">nog niet gemaild</span> <button class="btn sm ghost" data-arb="kt-mail" data-id="${k.id}">Nu mailen</button>`}
            ${k.status === "goedgekeurd" && k.betaald === "prive" ? (k.terugbetaald_op ? ` · terugbetaald ${esc(fmt(k.terugbetaald_op))}` : ` · <button class="btn sm" data-arb="kt-terug" data-id="${k.id}">Terugbetaald</button>`) : ""}</div>`}</div></div>`; };
  const terugPer = {}; terug.forEach(k => { (terugPer[k.user_id] = terugPer[k.user_id] || []).push(k); });
  const recentU = Object.values(S.werk_uren).filter(u => u.status !== "ingediend").sort((a, b) => String(b.beoordeeld_op || "").localeCompare(String(a.beoordeeld_op || ""))).slice(0, 15);
  const recentK = Object.values(S.kastickets).filter(k => k.status !== "ingediend").sort((a, b) => String(b.beoordeeld_op || "").localeCompare(String(a.beoordeeld_op || ""))).slice(0, 10);
  const maandStart = todayIso.slice(0, 8) + "01";
  return `<div class="page-head"><div><div class="eyebrow">${((n) => n + (n === 1 ? " arbeider" : " arbeiders"))(arbs.filter(u => u.active !== false).length)} met het werkportaal</div><h1>Arbeiders</h1></div>
      <div class="actions"><button class="btn primary" data-arb="nieuw">+ Arbeider</button></div></div>
    ${ARB.nieuw ? `<div class="panel" style="margin-bottom:16px;border-color:var(--accent)"><div class="panel-head"><h3>Nieuwe arbeider</h3></div><div class="panel-body">
      <div class="form-grid" style="grid-template-columns:1fr 1fr"><div class="field"><label for="arb_naam">Naam</label><input id="arb_naam" placeholder="Voornaam Achternaam"></div><div class="field"><label for="arb_email">E-mailadres</label><input id="arb_email" type="email" placeholder="naam@voorbeeld.be"></div></div>
      <p class="muted" style="font-size:13px;margin:8px 0">Hij krijgt een mail om een wachtwoord te kiezen en logt daarna in op het werkportaal. Daar ziet hij enkel de projecten en taken die je hem geeft: planning, werfadres, klantgegevens, plannen, zijn werfpunten en naservicepunten — geen meetstaten, prijzen of facturatie.</p>
      <div style="display:flex;gap:8px"><button class="btn primary" data-arb="nieuw-ok">Uitnodigen</button><button class="btn ghost" data-arb="nieuw">Annuleren</button></div></div></div>` : ""}
    <div class="panel"><div class="panel-head"><div><h3>Uren ter goedkeuring <span class="cnt"${uren.length ? ' style="background:var(--crit);color:#fff"' : ""}>${uren.length}</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Pas het aantal uren aan als dat nodig is en keur goed: de uren komen dan in Uren. Terugsturen kan met een reden (de arbeider ziet die).</div></div></div>
      ${uren.length ? Object.keys(perArb).map(uid => `<div style="padding:10px 18px 0;display:flex;justify-content:space-between;align-items:center;gap:10px"><b>${esc(arbNaam(uid))} <span class="muted num" style="font-weight:400">${nl(perArb[uid].reduce((s, u) => s + Number(u.uren), 0))} u</span></b>${perArb[uid].length > 1 ? `<button class="btn sm" data-arb="uren-alle" data-uid="${uid}">✓ Alle ${perArb[uid].length} goedkeuren</button>` : ""}</div>
        <div class="tw"><table class="t"><thead><tr><th>Datum</th><th>Taak</th><th class="r">Gepland</th><th class="r">Uren</th><th>Van–tot</th><th>Opmerking</th><th></th></tr></thead><tbody>${perArb[uid].map(urenRij).join("")}</tbody></table></div>`).join("")
        : `<div class="empty"><b>Niets te keuren</b>Ingediende uren van arbeiders verschijnen hier.</div>`}</div>
    <div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Kastickets ter goedkeuring <span class="cnt"${tickets.length ? ' style="background:var(--crit);color:#fff"' : ""}>${tickets.length}</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Na goedkeuring gaat de foto per mail naar de boekhouding (de Yuki-inbox) met de vermelding privé betaald of kaart BROS.</div></div></div>
      <div class="panel-body">${tickets.length ? tickets.map(k => ticketKaart(k, true)).join("") : `<div class="empty" style="padding:6px"><b>Geen tickets</b></div>`}</div></div>
    ${terug.length ? `<div class="panel" style="margin-top:16px"><div class="panel-head"><h3>Terug te betalen <span class="cnt">${arbEur(terug.reduce((s, k) => s + Number(k.bedrag), 0))}</span></h3></div><div class="panel-body">
      ${Object.keys(terugPer).map(uid => `<div style="margin-bottom:10px"><b>${esc(arbNaam(uid))}</b> · <b class="num">${arbEur(terugPer[uid].reduce((s, k) => s + Number(k.bedrag), 0))}</b> ${terugPer[uid].length > 1 ? `<button class="btn sm" data-arb="kt-terug-alle" data-uid="${uid}">Alles terugbetaald</button>` : ""}${terugPer[uid].map(k => ticketKaart(k, false)).join("")}</div>`).join("")}</div></div>` : ""}
    <div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Arbeiders en hun projecten</h3><div class="muted" style="font-size:12px;margin-top:2px">Een arbeider ziet de projecten die je hier koppelt, plus de projecten waarin hij een taak heeft. Taken en werfpunten wijs je toe zoals aan een medewerker.</div></div></div>
      ${arbs.length ? `<div class="tw"><table class="t"><thead><tr><th>Naam</th><th>Projecten</th><th class="r">Open taken</th><th class="r">Uren deze maand</th><th></th></tr></thead><tbody>${arbs.map(u => {
        const ps = arbProjs(u.id); const nT = Object.values(S.taken).filter(t => t.assignee === u.id && t.status !== "done").length;
        const urenM = Object.values(S.werk_uren).filter(w => w.user_id === u.id && w.status === "goedgekeurd" && w.datum >= maandStart).reduce((s, w) => s + Number(w.uren), 0);
        const vrij = projects().filter(p => !p.intern && !ps.some(x => x.id === p.id));
        return `<tr style="${u.active === false ? "opacity:.5" : ""}"><td><b>${esc(u.name)}</b><small class="muted" style="display:block">${esc(u.email || "")}${u.active === false ? " · inactief" : ""}</small></td>
          <td>${ps.map(p => `<span class="pill" style="margin:2px 4px 2px 0">${esc(projName(p))} <a href="#" data-arb="ontkoppel" data-uid="${u.id}" data-pid="${p.id}" title="Ontkoppelen" style="text-decoration:none;margin-left:4px">×</a></span>`).join("")}
            <select data-arb-koppel="${u.id}" style="max-width:220px;font-size:13px"><option value="">+ project koppelen…</option>${vrij.map(p => `<option value="${p.id}">${esc(projName(p))}</option>`).join("")}</select></td>
          <td class="r num">${nT}</td><td class="r num">${nl(urenM)} u</td>
          <td class="r"><button class="btn sm ghost" data-arb="link" data-id="${u.id}" title="Opnieuw een mail sturen om een wachtwoord te kiezen">Login opnieuw sturen</button></td></tr>`; }).join("")}</tbody></table></div>`
        : `<div class="empty"><b>Nog geen arbeiders</b>Klik op "+ Arbeider".</div>`}</div>
    ${recentU.length || recentK.length ? `<details class="panel" style="margin-top:16px"><summary class="panel-head" style="cursor:pointer"><h3>Recent beoordeeld</h3></summary><div class="panel-body">
      ${recentU.map(u => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid var(--line);font-size:13px"><span>${esc(fmt(u.datum))} · <b>${esc(arbNaam(u.user_id))}</b> · ${esc((S.taken[u.taak_id] || {}).titel || "andere uren")} — ${u.status === "goedgekeurd" ? "goedgekeurd" : "teruggestuurd"}${u.reden ? ": " + esc(u.reden) : ""}</span><b class="num">${nl(u.uren)} u</b></div>`).join("")}
      ${recentK.map(k => ticketKaart(k, false)).join("")}</div></details>` : ""}`;
}
async function arbFotos() {   // tijdelijke links naar de privé kastickets-opslag
  const imgs = [...document.querySelectorAll("img[data-arb-foto]")].filter(i => i.dataset.arbFoto && !ARB.urls[i.dataset.arbFoto]); if (!imgs.length) return;
  const paden = [...new Set(imgs.map(i => i.dataset.arbFoto))];
  const { data } = await sb.storage.from("kastickets").createSignedUrls(paden, 3600).catch(() => ({ data: null }));
  (data || []).forEach((x, i) => { if (x && x.signedUrl) ARB.urls[paden[i]] = x.signedUrl; });
  document.querySelectorAll("img[data-arb-foto]").forEach(i => { const u = ARB.urls[i.dataset.arbFoto]; if (u && i.src !== u) i.src = u; });
}
const arbLees = (v) => { const n = Number(String(v || "").trim().replace(",", ".")); return isNaN(n) ? NaN : n; };
async function arbBeoordeel(id, ok, reden, uren) {
  const { data, error } = await sb.rpc("werk_uren_beoordeel", { p_id: id, p_ok: ok, p_reden: reden || "", p_uren: uren == null ? null : uren });
  if (error) { toast(error.message, 7000); return false; }
  if (data && data.id) S.werk_uren[data.id] = data; return true;
}
async function arbMail(id) {
  try { const r = await driveCall("kasticketmail", { id }); return r && r.aantal ? true : null; }
  catch (e) { toast("Goedgekeurd, maar het mailen lukte niet: " + (e.message || e) + " — het Drive-script probeert het elk uur opnieuw.", 9000); return false; }
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest && e.target.closest("[data-arb]"); if (!el) return; e.preventDefault(); const d = el.dataset;
  if (d.arb === "nieuw") { ARB.nieuw = !ARB.nieuw; render(); const i = $("#arb_naam"); if (i) i.focus(); return; }
  if (d.arb === "nieuw-ok") {
    const naam = ($("#arb_naam").value || "").trim(), email = ($("#arb_email").value || "").trim();
    if (naam.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("Vul een naam en een geldig e-mailadres in."); return; }
    el.disabled = true;
    try { const r = await driveCall("arbeiderlogin", { naam, email }); if (!r.ok) throw new Error(r.error || "onbekende fout");
      ARB.nieuw = false; toast(r.bestaand ? "Bestaande login omgezet naar arbeider — hij kreeg een mail om een wachtwoord te kiezen." : "Uitgenodigd — " + naam + " krijgt een mail om een wachtwoord te kiezen.", 6000); refetch("profiles"); }
    catch (x) { toast(x.message || String(x), 8000); el.disabled = false; } return;
  }
  if (d.arb === "link") { const u = S.profiles[d.id]; if (!u || !u.email) return; if (!confirm("Een nieuwe mail sturen naar " + u.email + " om een wachtwoord te kiezen?")) return;
    el.disabled = true; try { const r = await driveCall("arbeiderlogin", { naam: u.name, email: u.email }); if (!r.ok) throw new Error(r.error); toast("Mail verstuurd naar " + u.email); } catch (x) { toast(x.message || String(x), 8000); } el.disabled = false; return; }
  if (d.arb === "ontkoppel") { const p = S.projecten[d.pid]; if (!confirm(`${arbNaam(d.uid)} loskoppelen van ${projName(p)}? (Taken die aan hem toegewezen zijn, blijft hij zien.)`)) return;
    const { error } = await sb.from("project_arbeiders").delete().eq("project_id", d.pid).eq("user_id", d.uid); if (error) return toast(error.message, 7000);
    delete S.project_arbeiders[d.pid + "|" + d.uid]; render(); return; }
  if (d.arb === "uren-ok") {
    const u = S.werk_uren[d.id]; const inp = document.querySelector(`[data-wu-uren="${d.id}"]`); const v = inp ? arbLees(inp.value) : Number(u.uren);
    if (isNaN(v) || v <= 0 || v > 24) { toast("Ongeldig aantal uren."); return; }
    el.disabled = true; const ok = await arbBeoordeel(d.id, true, "", Math.abs(v - Number(u.uren)) > 0.001 ? v : null); el.disabled = false;
    if (ok) { toast(Math.abs(v - Number(u.uren)) > 0.001 ? `Goedgekeurd met ${nl(v)} u (aangepast)` : "Goedgekeurd — de uren staan in Uren"); refetch("uren"); if (u.taak_klaar) refetch("taken"); render(); } return;
  }
  if (d.arb === "uren-terug") {
    const reden = prompt("Waarom stuur je deze uren terug? De arbeider ziet je uitleg en kan ze aanpassen."); if (reden == null) return;
    if (reden.trim().length < 3) { toast("Schrijf kort waarom."); return; }
    if (await arbBeoordeel(d.id, false, reden.trim())) { toast("Teruggestuurd"); render(); } return;
  }
  if (d.arb === "uren-alle") {
    const l = arbUrenOpen().filter(u => u.user_id === d.uid); if (!confirm(`Alle ${l.length} urenregels van ${arbNaam(d.uid)} goedkeuren (${nl(l.reduce((s, u) => s + Number(u.uren), 0))} u)?`)) return;
    el.disabled = true; let n = 0;
    for (const u of l) { const inp = document.querySelector(`[data-wu-uren="${u.id}"]`); const v = inp ? arbLees(inp.value) : Number(u.uren);
      if (isNaN(v) || v <= 0 || v > 24) continue; if (await arbBeoordeel(u.id, true, "", Math.abs(v - Number(u.uren)) > 0.001 ? v : null)) n++; }
    toast(n + " urenregels goedgekeurd"); refetch("uren"); refetch("taken"); render(); return;
  }
  if (d.arb === "kt-ok") {
    const k = S.kastickets[d.id]; if (!confirm(`Kasticket van ${arbNaam(k.user_id)} (${arbEur(k.bedrag)}, ${k.betaald === "prive" ? "privé betaald — terug te betalen" : "kaart BROS"}) goedkeuren? De foto gaat meteen per mail naar de boekhouding.`)) return;
    el.disabled = true; const { data, error } = await sb.rpc("kasticket_beoordeel", { p_id: d.id, p_ok: true, p_reden: "" });
    if (error) { el.disabled = false; return toast(error.message, 7000); } if (data && data.id) S.kastickets[data.id] = data;
    const m = await arbMail(d.id); if (m) toast("Goedgekeurd en gemaild naar de boekhouding" + (k.betaald === "prive" ? " — staat bij Terug te betalen" : ""), 5000); else if (m === null) toast("Goedgekeurd — de mail volgt binnen het uur.", 5000);
    refetch("kastickets"); render(); return;
  }
  if (d.arb === "kt-nee") {
    const reden = prompt("Waarom keur je dit ticket af? De arbeider ziet je uitleg."); if (reden == null) return; if (reden.trim().length < 3) { toast("Schrijf kort waarom."); return; }
    const { data, error } = await sb.rpc("kasticket_beoordeel", { p_id: d.id, p_ok: false, p_reden: reden.trim() }); if (error) return toast(error.message, 7000);
    if (data && data.id) S.kastickets[data.id] = data; toast("Afgekeurd"); render(); return;
  }
  if (d.arb === "kt-mail") { el.disabled = true; const m = await arbMail(d.id); if (m) toast("Gemaild naar de boekhouding"); else if (m === null) toast("Niets gemaild (al verstuurd of geen foto) — kijk bij Uitvoeringen in het Drive-script.", 7000); refetch("kastickets"); return; }
  if (d.arb === "kt-terug" || d.arb === "kt-terug-alle") {
    const l = d.arb === "kt-terug" ? [S.kastickets[d.id]] : arbTerug().filter(k => k.user_id === d.uid);
    if (!confirm(`${arbEur(l.reduce((s, k) => s + Number(k.bedrag), 0))} terugbetaald aan ${arbNaam(l[0].user_id)}?`)) return;
    for (const k of l) { const { data, error } = await sb.rpc("kasticket_terugbetaald", { p_id: k.id, p_terug: true }); if (error) { toast(error.message, 7000); break; } if (data && data.id) S.kastickets[data.id] = data; }
    toast("Afgevinkt als terugbetaald"); render(); return;
  }
});
document.addEventListener("change", async (e) => {
  const s = e.target.closest && e.target.closest("[data-arb-koppel]"); if (!s || !s.value) return;
  const uid = s.dataset.arbKoppel, pid = s.value; s.disabled = true;
  const { data, error } = await sb.from("project_arbeiders").insert({ project_id: pid, user_id: uid }).select().maybeSingle();
  if (error && !/duplicate/i.test(error.message)) { s.disabled = false; return toast(error.message, 7000); }
  S.project_arbeiders[pid + "|" + uid] = data || { project_id: pid, user_id: uid }; toast(`Gekoppeld: ${arbNaam(uid)} ziet ${projName(S.projecten[pid])} in zijn werkportaal`); render();
});
(function () { if (document.getElementById("arb-stijl")) return; const st = document.createElement("style"); st.id = "arb-stijl";
  st.textContent = `.arb-ticket{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}.arb-ticket:first-child{border-top:0}
.arb-ticket img{width:72px;height:72px;object-fit:cover;border-radius:10px;background:var(--surface-2);flex:none;cursor:zoom-in}`; document.head.appendChild(st); })();
document.addEventListener("click", (e) => { const i = e.target.closest && e.target.closest("img[data-arb-foto]"); if (i && i.src) window.open(i.src, "_blank", "noopener"); });
