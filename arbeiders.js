/* =====================================================================
   BROS Planbord — arbeiders.js (v1.80, script 071)
   Scherm "Arbeiders" (Meer ▾, enkel beheer) voor de arbeiders van BROS die met het werkportaal (arbeider/) werken:
   - "+ Arbeider": een login voor het werkportaal (uitnodiging per mail via het Drive-script, actie "arbeiderlogin").
   - Projecten aan een arbeider koppelen (project_arbeiders); taken en werfpunten wijs je toe zoals aan een medewerker.
   - Uren ter goedkeuring: goedkeuren (eventueel na aanpassing), terugsturen met een reden. Goedgekeurde uren komen in Uren.
   - Kastickets: goedkeuren → de foto gaat meteen per mail naar de boekhouding (Yuki-inbox); privé betaalde tickets
     blijven bij "Terug te betalen" staan tot je ze afvinkt.
   1.95 (script 083):
   - betaalwijzen (op rekening, overschrijving, bankkaart, kredietkaart, tankkaart, kas, privé) en per arbeider een
     vennootschap (BROS of BIGr): zijn goedgekeurde uitgaven gaan naar de Yuki-inbox van die vennootschap.
   - dagstaten: per dag werk, rijtijd, kilometers, uitgaven en of de arbeider zijn dag afsloot.
   - de taken van arbeiders staan in de Google-agenda "BROS - uitvoeringen" (Drive-script); na een wijziging aan zo'n
     taak meteen bijgewerkt (arbNaTaak, opgeroepen vanuit dbInsert/dbUpdate/dbDelete), anders elk uur.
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
const ARB = { urls: {}, nieuw: false, open: {}, agendaMsg: "" };
/* 1.95 (script 083) */
const ARB_BETAALD = { op_rekening: "Op rekening", overschrijving: "Overschrijving", bankkaart: "Bankkaart", kredietkaart: "Kredietkaart", tankkaart: "Tankkaart", kas: "Contant uit de kas", prive: "Privé betaald", bros_kaart: "Kaart BROS" };
const arbV83 = () => schemaV() >= 83 && !!S.werk_dagen && !!S.vennootschappen;
const arbVn = (code) => (S.vennootschappen || {})[code || "bros"] || { code: code || "bros", naam: (code || "bros") === "bros" ? "BROS" : String(code).toUpperCase(), yuki_inbox: "" };
const arbBetaald = (k) => k.betaald === "prive" ? `<b style="color:var(--warn)">privé betaald</b>` : esc((ARB_BETAALD[k.betaald] || k.betaald).toLowerCase()) + (k.betaald !== "bros_kaart" && k.betaald !== "op_rekening" ? " " + esc(arbVn(k.vennootschap).naam) : "");
const arbIsArb = (uid) => !!uid && ((S.profiles || {})[uid] || {}).role === "arbeider";
const ARB_SYNC = {}; const ARB_VELDEN = ["titel", "notitie", "start", "eind", "uren_gepland", "status", "assignee", "afspraak_van", "afspraak_tot", "afspraak_adres", "project_id"];
const ARB_MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** na bewaren/verwijderen van een taak (app.js): staat of stond ze bij een arbeider, dan meteen de agenda "BROS - uitvoeringen" bijwerken */
function arbNaTaak(vorig, nieuw) {
  try {
    if (schemaV() < 83 || typeof driveCfg !== "function" || !(driveCfg() || {}).url) return;
    const t = nieuw || vorig; if (!t || !t.id) return;
    if (!arbIsArb(vorig && vorig.assignee) && !arbIsArb(nieuw && nieuw.assignee)) return;
    if (vorig && nieuw && !ARB_VELDEN.some(k => String(vorig[k] ?? "") !== String(nieuw[k] ?? ""))) return;
    const ev = !nieuw ? String(vorig.uitvoering_event_id || "") : "";
    clearTimeout(ARB_SYNC[t.id]);
    ARB_SYNC[t.id] = setTimeout(() => { delete ARB_SYNC[t.id]; driveCall("uitvoeringsync", ev ? { id: t.id, event: ev } : { id: t.id }).catch(() => { }); }, nieuw ? 2000 : 4000);
  } catch (e) { }
}
/** dagstaat van één arbeider: de laatste 14 dagen (werkdagen + dagen met iets ingegeven) */
function arbDagstaat(u) {
  const dagen = []; for (let i = 0; i < 14; i++) { const d = new Date(todayIso + "T12:00:00"); d.setDate(d.getDate() - i); dagen.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")); }
  const wu = Object.values(S.werk_uren || {}).filter(w => w.user_id === u.id && w.status !== "teruggestuurd"), kt = Object.values(S.kastickets || {}).filter(k => k.user_id === u.id && k.status !== "afgekeurd");
  const rijen = dagen.map(d => { const wd = (S.werk_dagen || {})[u.id + "|" + d]; const uw = wu.filter(w => w.datum === d), k = kt.filter(x => x.datum === d);
    const dagNr = new Date(d + "T12:00:00").getDay();
    const inz = Object.values(S.inzet || {}).filter(i => i.user_id === u.id && i.datum === d), plan = inz.reduce((s, i) => s + Number(i.uren), 0);   // 1.99: per dag ingepland (script 086)
    const gepland = inz.length > 0 || Object.values(S.taken || {}).some(t => t.assignee === u.id && t.start && t.start <= d && (t.eind || t.start) >= d);
    if (!wd && !uw.length && !k.length && !(gepland && dagNr !== 0 && dagNr !== 6) && d !== todayIso) return "";   // niets ingegeven en niets gepland: geen rij
    const werk = uw.filter(w => w.soort !== "rijtijd").reduce((s, w) => s + Number(w.uren), 0), rij = uw.filter(w => w.soort === "rijtijd").reduce((s, w) => s + Number(w.uren), 0);
    const open = uw.some(w => w.status === "ingediend") || k.some(x => x.status === "ingediend");
    const afw = inz.length && d < todayIso ? werk - plan : 0, afwSt = !inz.length || d >= todayIso ? "" : Math.abs(afw) < 0.01 ? "color:var(--ok)" : Math.abs(afw) > 1 ? "color:var(--crit);font-weight:700" : "color:var(--warn)";
    const planTxt = inz.length ? `${nl(plan)} u<small class="muted" style="display:block">${esc([...new Set(inz.map(i => { const t = (S.taken || {})[i.taak_id]; const pr = t && S.projecten[t.project_id]; return pr ? (pr.klant || projName(pr)).slice(0, 16) : "—"; }))].join(", "))}</small>` : "—";
    return `<tr data-dagstaat="${esc(u.id + "|" + d)}"><td class="num">${esc(["zo", "ma", "di", "wo", "do", "vr", "za"][dagNr])} ${esc(fmt(d).slice(0, 5))}</td><td class="r num">${planTxt}</td><td class="r num" style="${afwSt}" title="${inz.length && d < todayIso ? "Gewerkt " + nl(werk) + " u tegenover " + nl(plan) + " u gepland" : ""}">${werk ? nl(werk) + " u" : "—"}${afw && Math.abs(afw) >= 0.01 ? `<small style="display:block">${afw > 0 ? "+" : ""}${nl(afw)} u</small>` : ""}</td><td class="r num">${rij ? nl(rij) + " u" : "—"}</td>
      <td class="r num">${wd && wd.km != null ? nl(wd.km) + " km" : "—"}${wd && wd.traject ? `<small class="muted" style="display:block">${esc(wd.traject)}</small>` : ""}</td><td class="r num">${k.length ? arbEur(k.reduce((s, x) => s + Number(x.bedrag), 0)) + ` <span class="muted">(${k.length})</span>` : wd && wd.geen_uitgaven ? `<span class="muted">geen</span>` : "—"}</td>
      <td>${wd && wd.afgesloten_op ? `<span class="pill done">✓ afgesloten ${esc(new Date(wd.afgesloten_op).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" }))}</span>` : d === todayIso ? `<span class="muted">nog bezig</span>` : `<span class="pill" style="background:var(--crit-soft);color:var(--crit)">niet afgesloten</span>`}${open ? ` <span class="pill">te keuren</span>` : ""}${wd && wd.opmerking ? `<small class="muted" style="display:block">${esc(wd.opmerking)}</small>` : ""}</td></tr>`; }).join("");
  return `<div style="padding:10px 18px 0"><b>${esc(u.name)}</b> <span class="muted" style="font-size:12px">· ${esc(arbVn(u.vennootschap).naam)}</span></div><div class="tw"><table class="t"><thead><tr><th>Dag</th><th class="r">Gepland</th><th class="r">Werk</th><th class="r">Rijtijd</th><th class="r">Km</th><th class="r">Uitgaven</th><th>Dag</th></tr></thead><tbody>${rijen}</tbody></table></div>`;}

function vArbeiders() {
  if (!isBeheer()) return `<div class="panel"><div class="empty"><b>Enkel voor beheerders</b></div></div>`;
  if (!arbKlaar()) return `<div class="page-head"><div><h1>Arbeiders</h1></div></div><div class="panel"><div class="empty"><b>Nog niet actief</b>Voer databasescript 071 uit in Supabase en herlaad.</div></div>`;
  const uren = arbUrenOpen(), tickets = arbTicketsOpen(), terug = arbTerug(), arbs = arbLijst();
  setTimeout(arbFotos, 0);
  // uren per arbeider gegroepeerd
  const perArb = {}; uren.forEach(u => { (perArb[u.user_id] = perArb[u.user_id] || []).push(u); });
  const urenRij = (u) => { const t = S.taken[u.taak_id]; const p = S.projecten[u.project_id];
    return `<tr data-wu="${u.id}"><td class="num">${esc(fmt(u.datum))}</td><td><div class="row-title">${u.soort === "rijtijd" ? `<span class="pill">rijtijd</span>` : t ? esc(t.titel) : `<span class="muted">andere uren</span>`}<small>${esc(projName(p))}</small></div></td>
      <td class="r num muted">${u.gepland != null ? nl(u.gepland) + " u" : "—"}</td>
      <td class="r"><input class="num" data-wu-uren="${u.id}" value="${esc(String(u.uren).replace(".", ","))}" style="width:64px;text-align:right" inputmode="decimal" aria-label="Uren"></td>
      <td class="num muted">${u.tijd_van ? esc(String(u.tijd_van).slice(0, 5)) + "–" + esc(String(u.tijd_tot || "").slice(0, 5)) : ""}</td>
      <td style="max-width:260px">${u.opmerking ? esc(u.opmerking) : ""}${u.taak_klaar ? ` <span class="pill done">taak klaar</span>` : ""}</td>
      <td class="r" style="white-space:nowrap"><button class="btn sm primary" data-arb="uren-ok" data-id="${u.id}">✓ Goedkeuren</button> <button class="btn sm ghost" data-arb="uren-terug" data-id="${u.id}">↩ Terugsturen</button></td></tr>`; };
  const ticketKaart = (k, beoordeel) => { const p = S.projecten[k.project_id]; const pad = (k.fotos || [])[0]?.path || "";
    return `<div class="arb-ticket"><img data-arb-foto="${esc(pad)}" alt="" ${ARB.urls[pad] ? `src="${esc(ARB.urls[pad])}"` : ""}>
      <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(k.winkel || "Kasticket")} · ${esc(fmt(k.datum))}</b><b class="num">${arbEur(k.bedrag)}</b></div>
        <div class="muted" style="font-size:13px">${esc(arbNaam(k.user_id))} · ${arbBetaald(k)} · ${p ? esc(projName(p)) : "algemeen"}${(k.fotos || []).length > 1 ? " · " + k.fotos.length + " foto's" : ""}</div>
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
    <div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Kastickets ter goedkeuring <span class="cnt"${tickets.length ? ' style="background:var(--crit);color:#fff"' : ""}>${tickets.length}</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Na goedkeuring gaat de foto per mail naar de boekhouding: de Yuki-inbox van de vennootschap van de arbeider (BROS of BIGr), met de betaalwijze. Enkel privé betaald komt bij Terug te betalen.</div></div></div>
      <div class="panel-body">${tickets.length ? tickets.map(k => ticketKaart(k, true)).join("") : `<div class="empty" style="padding:6px"><b>Geen tickets</b></div>`}</div></div>
    ${terug.length ? `<div class="panel" style="margin-top:16px"><div class="panel-head"><h3>Terug te betalen <span class="cnt">${arbEur(terug.reduce((s, k) => s + Number(k.bedrag), 0))}</span></h3></div><div class="panel-body">
      ${Object.keys(terugPer).map(uid => `<div style="margin-bottom:10px"><b>${esc(arbNaam(uid))}</b> · <b class="num">${arbEur(terugPer[uid].reduce((s, k) => s + Number(k.bedrag), 0))}</b> ${terugPer[uid].length > 1 ? `<button class="btn sm" data-arb="kt-terug-alle" data-uid="${uid}">Alles terugbetaald</button>` : ""}${terugPer[uid].map(k => ticketKaart(k, false)).join("")}</div>`).join("")}</div></div>` : ""}
    ${arbV83() && arbs.some(u => u.active !== false) ? `<div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Dagstaten — laatste 14 dagen</h3><div class="muted" style="font-size:12px;margin-top:2px">Wat elke arbeider per dag ingaf: werk, rijtijd, kilometers en uitgaven, en of hij zijn dag afsloot (zo niet, krijgt hij om 20 u een mail).</div></div></div>
      ${arbs.filter(u => u.active !== false).map(arbDagstaat).join("")}</div>` : ""}
    ${arbV83() ? arbVnPaneel(arbs) : ""}
    <div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Arbeiders en hun projecten</h3><div class="muted" style="font-size:12px;margin-top:2px">Een arbeider ziet de projecten die je hier koppelt, plus de projecten waarin hij een taak heeft. Taken en werfpunten wijs je toe zoals aan een medewerker.</div></div></div>
      ${arbs.length ? `<div class="tw"><table class="t"><thead><tr><th>Naam</th>${arbV83() ? "<th>Vennootschap · agenda</th>" : ""}<th>Projecten</th><th class="r">Open taken</th><th class="r">Uren deze maand</th><th></th></tr></thead><tbody>${arbs.map(u => {
        const ps = arbProjs(u.id); const nT = Object.values(S.taken).filter(t => t.assignee === u.id && t.status !== "done").length;
        const urenM = Object.values(S.werk_uren).filter(w => w.user_id === u.id && w.status === "goedgekeurd" && w.datum >= maandStart).reduce((s, w) => s + Number(w.uren), 0);
        const vrij = projects().filter(p => !p.intern && !ps.some(x => x.id === p.id));
        return `<tr style="${u.active === false ? "opacity:.5" : ""}"><td><b>${esc(u.name)}</b><small class="muted" style="display:block">${esc(u.email || "")}${u.active === false ? " · inactief" : ""}</small></td>
          ${arbV83() ? `<td><select data-arb-vn="${u.id}" aria-label="Vennootschap" style="font-size:13px">${Object.values(S.vennootschappen).filter(v => v.actief !== false || v.code === u.vennootschap).sort((a, b) => (a.volgorde || 0) - (b.volgorde || 0)).map(v => `<option value="${esc(v.code)}" ${v.code === (u.vennootschap || "bros") ? "selected" : ""}>${esc(v.naam)}</option>`).join("")}</select>
            <input data-arb-agenda="${u.id}" value="${esc(u.agenda_email || "")}" placeholder="${esc(u.email || "Google-adres")}" title="Google-adres waarmee hij de agenda 'BROS - uitvoeringen' ziet (leeg = zijn login)" aria-label="Google-adres voor de agenda" style="font-size:13px;width:190px;margin-top:4px;display:block"></td>` : ""}
          <td>${ps.map(p => `<span class="pill" style="margin:2px 4px 2px 0">${esc(projName(p))} <a href="#" data-arb="ontkoppel" data-uid="${u.id}" data-pid="${p.id}" title="Ontkoppelen" style="text-decoration:none;margin-left:4px">×</a></span>`).join("")}
            <select data-arb-koppel="${u.id}" style="max-width:220px;font-size:13px"><option value="">+ project koppelen…</option>${vrij.map(p => `<option value="${p.id}">${esc(projName(p))}</option>`).join("")}</select></td>
          <td class="r num">${nT}</td><td class="r num">${nl(urenM)} u</td>
          <td class="r"><button class="btn sm ghost" data-arb="link" data-id="${u.id}" title="Opnieuw een mail sturen om een wachtwoord te kiezen">Login opnieuw sturen</button></td></tr>`; }).join("")}</tbody></table></div>`
        : `<div class="empty"><b>Nog geen arbeiders</b>Klik op "+ Arbeider".</div>`}</div>
    ${recentU.length || recentK.length ? `<details class="panel" style="margin-top:16px"><summary class="panel-head" style="cursor:pointer"><h3>Recent beoordeeld</h3></summary><div class="panel-body">
      ${recentU.map(u => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid var(--line);font-size:13px"><span>${esc(fmt(u.datum))} · <b>${esc(arbNaam(u.user_id))}</b> · ${u.soort === "rijtijd" ? "rijtijd" : esc((S.taken[u.taak_id] || {}).titel || "andere uren")} — ${u.status === "goedgekeurd" ? "goedgekeurd" : "teruggestuurd"}${u.reden ? ": " + esc(u.reden) : ""}</span><b class="num">${nl(u.uren)} u</b></div>`).join("")}
      ${recentK.map(k => ticketKaart(k, false)).join("")}</div></details>` : ""}`;
}
function arbVnPaneel(arbs) {
  const vns = Object.values(S.vennootschappen).sort((a, b) => (a.volgorde || 0) - (b.volgorde || 0));
  const wacht = (code) => Object.values(S.kastickets).filter(k => k.status === "goedgekeurd" && !k.gemaild_op && (k.vennootschap || "bros") === code).length;
  return `<div class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Vennootschappen en agenda</h3><div class="muted" style="font-size:12px;margin-top:2px">De uitgaven van een arbeider gaan naar de Yuki-inbox van zijn vennootschap (kies ze per arbeider hieronder). Leeg bij BROS = de inbox uit het Drive-script. De betaalgegevens van BIGr verschijnen bij facturen van BIGr in het klantenportaal en in de betaalherinneringen (die van BROS staan bij Instellingen).</div></div></div><div class="panel-body">
    ${vns.map(v => { const n = arbs.filter(u => u.active !== false && (u.vennootschap || "bros") === v.code).length, w = wacht(v.code);
      return `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line)"><b style="min-width:70px">${esc(v.naam)}</b><span class="muted" style="font-size:12px;min-width:90px">${n} ${n === 1 ? "arbeider" : "arbeiders"}</span>
        <label style="display:flex;gap:6px;align-items:center;font-size:13px">Yuki-inbox <input data-arb-inbox="${esc(v.code)}" type="email" value="${esc(v.yuki_inbox || "")}" placeholder="${v.code === "bros" ? "inbox uit het Drive-script" : "adres van de Yuki-inbox"}" style="width:220px"></label>
        ${v.code !== "bros" && !v.yuki_inbox && (n || w) ? `<span class="pill" style="background:var(--crit-soft);color:var(--crit)">vul de inbox in${w ? ` — ${w} ${w === 1 ? "ticket wacht" : "tickets wachten"}` : ""}</span>` : ""}</div>
        ${v.code !== "bros" && "iban" in v ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 8px 80px;font-size:13px" title="Betaalgegevens op het klantenportaal en in betaalherinneringen bij facturen van ${esc(v.naam)}">${[["begunstigde", "Begunstigde", 200], ["iban", "IBAN", 190], ["bic", "BIC", 90], ["btw_nummer", "Btw-nummer", 140], ["adres", "Adres", 260]].map(([k, l, b]) => `<label style="display:flex;gap:4px;align-items:center">${l} <input data-vn-veld="${esc(v.code)}|${k}" value="${esc(v[k] || "")}" style="width:${b}px"></label>`).join("")}</div>` : ""}`; }).join("")}
    <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line)"><b>Google-agenda "BROS - uitvoeringen"</b>
      <p class="muted" style="font-size:13px;margin:4px 0 8px">De taken van de arbeiders staan er vanzelf in (elk uur, en meteen na een wijziging), met het werfadres. Elke arbeider krijgt leesrecht op het Google-adres naast zijn naam (leeg = zijn login). Op werkdagen staat er om 17:30 "Uren en uitgaven ingeven": de arbeider zet op zijn gsm één keer de meldingen aan voor deze agenda (Google Agenda › Instellingen › BROS - uitvoeringen › Meldingen bij afspraken).</p>
      <button class="btn sm" data-arb="agenda-sync">Agenda nu bijwerken</button>${ARB.agendaMsg ? ` <span class="muted" style="font-size:13px">${esc(ARB.agendaMsg)}</span>` : ""}</div></div></div>`;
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
    const k = S.kastickets[d.id]; if (!confirm(`Kasticket van ${arbNaam(k.user_id)} (${arbEur(k.bedrag)}, ${k.betaald === "prive" ? "privé betaald — terug te betalen" : (ARB_BETAALD[k.betaald] || k.betaald).toLowerCase()}) goedkeuren? De foto gaat meteen per mail naar de boekhouding van ${arbVn(k.vennootschap).naam}.`)) return;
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
  if (d.arb === "agenda-sync") {
    el.disabled = true; ARB.agendaMsg = "bezig…"; render();
    try { const r = await driveCall("uitvoeringsync", {});
      ARB.agendaMsg = r.overgeslagen ? "Nog niet actief: " + r.overgeslagen : `Bijgewerkt: ${r.gezet || 0} nieuw, ${r.gewijzigd || 0} gewijzigd, ${r.verwijderd || 0} weg${(r.gedeeld || []).length ? " · gedeeld met " + r.gedeeld.join(", ") : ""}${r.fout || r.deelfout ? " · let op: " + (r.fout || r.deelfout) : ""}`; }
    catch (x) { ARB.agendaMsg = "Niet gelukt: " + (x.message || x); }
    render(); return;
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
  const vn = e.target.closest && e.target.closest("[data-arb-vn],[data-arb-agenda]");
  if (vn) {
    const uid = vn.dataset.arbVn || vn.dataset.arbAgenda; const patch = vn.dataset.arbVn ? { vennootschap: vn.value } : { agenda_email: vn.value.trim().toLowerCase() };
    if (patch.agenda_email && !ARB_MAIL_RE.test(patch.agenda_email)) { toast("Geen geldig e-mailadres."); return; }
    vn.disabled = true; const { data, error } = await sb.from("profiles").update(patch).eq("id", uid).select().maybeSingle(); vn.disabled = false;
    if (error) return toast(error.message, 7000); if (data) S.profiles[uid] = { ...S.profiles[uid], ...data };
    toast(patch.vennootschap ? `${arbNaam(uid)} valt nu onder ${arbVn(patch.vennootschap).naam}: zijn nieuwe uitgaven gaan naar die boekhouding.` : "Bewaard — de agenda wordt binnen het uur gedeeld (of klik op Agenda nu bijwerken).", 6000); render(); return;
  }
  const vv = e.target.closest && e.target.closest("[data-vn-veld]");   // 1.96 (script 084): betaalgegevens van een vennootschap
  if (vv) {
    const [code, k] = vv.dataset.vnVeld.split("|"); let w = vv.value.trim(); if (k === "iban" || k === "bic") w = w.toUpperCase();
    if (k === "iban" && w && !/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(w.replace(/\s+/g, ""))) { toast("Geen geldig IBAN."); return; }
    vv.disabled = true; const { data, error } = await sb.from("vennootschappen").update({ [k]: w, updated_at: new Date().toISOString() }).eq("code", code).select().maybeSingle(); vv.disabled = false;
    if (error) return toast(error.message, 7000); if (data) S.vennootschappen[code] = data; toast("Bewaard"); return;
  }
  const ib = e.target.closest && e.target.closest("[data-arb-inbox]");
  if (ib) {
    const code = ib.dataset.arbInbox, v = ib.value.trim().toLowerCase();
    if (v && !ARB_MAIL_RE.test(v)) { toast("Geen geldig e-mailadres."); return; }
    ib.disabled = true; const { data, error } = await sb.from("vennootschappen").update({ yuki_inbox: v, updated_at: new Date().toISOString() }).eq("code", code).select().maybeSingle(); ib.disabled = false;
    if (error) return toast(error.message, 7000); if (data) S.vennootschappen[code] = data;
    const wacht = Object.values(S.kastickets).filter(k => k.status === "goedgekeurd" && !k.gemaild_op && (k.vennootschap || "bros") === code);
    let n = 0; if (v) for (const k of wacht) if (await arbMail(k.id)) n++;
    toast(`Yuki-inbox van ${arbVn(code).naam} bewaard${n ? ` — ${n} ${n === 1 ? "wachtend ticket" : "wachtende tickets"} meteen gemaild` : ""}.`, 6000); if (n) refetch("kastickets"); render(); return;
  }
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
