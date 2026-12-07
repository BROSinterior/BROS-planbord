/* =====================================================================
   BROS Planbord — voorlopige oplevering (1.85, script 074)
   Tabblad Werf › Oplevering per project, met één of meer opleveringen (volledig project of een deel).
   - Rondgang op de iPad: "Punt toevoegen" (ruimte blijft onthouden, foto, tekst, volgende). Elk punt wordt meteen op het
     toestel bewaard (IndexedDB) en verstuurd zodra er verbinding is: een foto is pas "opgeslagen" als ze op de server staat.
   - Besluit (zonder opmerkingen / met opmerkingen / uitgesteld), optionele betalingsafspraak, samenvatting en handtekeningen
     van klant en BROS op het scherm (of goedkeuring op afstand in het klantenportaal, of een genoteerde weigering).
   - Bij het ondertekenen: een vaste pdf in BROS-huisstijl met SHA-256 in de private opslag 'opleveringen' en de Drive-map
     Oplevering; de klant krijgt dezelfde pdf per mail en in het portaal. Het PV wijzigt nooit meer.
   - Opvolging: Open → In uitvoering → Klaar gemeld (met foto) → Afgewerkt, of teruggezet met opmerking (logboek).
     Nagekomen punten in een gedateerde aanvulling; als alles afgewerkt is een bevestiging met de vrijgave van de inhouding.
   De opleverpunten zijn werfpunten (vaststellingen): zelfde taken, plannen, foto's en aannemersportaal.
   Gebruikt werf.js (fotoVerklein, imgData, planData, logoData, loadJsPdf, plansOf, vsWieOpts, vsWie) en kp-beheer.js (ovSha, ovB64).
   ===================================================================== */
const opKlaar = () => schemaV() >= 74 && !!S.opleveringen && !!S.oplevering_documenten;
const OP_ST = { open: ["Open", "vs-open"], bezig: ["In uitvoering", "busy"], klaar: ["Klaar gemeld", "st-offerte"], af: ["Afgewerkt", "done"], vervallen: ["Vervallen", "kl"] };
const opStKey = (v) => v.status === "open" ? (v.gestart_op ? "bezig" : "open") : v.status === "opgelost" ? "klaar" : v.status === "gecontroleerd" ? "af" : "vervallen";
const opLaat = (v) => ["open", "bezig"].includes(opStKey(v)) && v.deadline && v.deadline < todayIso;
const opPill = (v) => { const k = opStKey(v); const [l, c] = OP_ST[k]; return `<span class="pill ${opLaat(v) ? "late" : c}">${esc(opLaat(v) ? l + " · te laat" : l)}</span>${k === "open" && v.teruggezet ? ` <span class="pill late" title="Teruggezet door BROS — zie de opmerking">teruggezet${v.teruggezet > 1 ? " ×" + v.teruggezet : ""}</span>` : ""}`; };
const OP_BESLUIT = { zonder: "Voorlopig opgeleverd zonder opmerkingen", met: "Voorlopig opgeleverd met opmerkingen", uitgesteld: "Oplevering uitgesteld" };
const OP_STATUS = { concept: ["Concept", "kl"], ter_ondertekening: ["Wacht op de klant (portaal)", "st-offerte"], getekend: ["Ondertekend", "done"], bevestigd: ["Bevestigd", "done"] };
const OP_DOC = { pv: "Proces-verbaal van voorlopige oplevering", uitstel: "Proces-verbaal van uitstel", aanvulling: "Aanvulling", bevestiging: "Bevestiging van de afwerking" };
const opOf = (pid) => Object.values(S.opleveringen || {}).filter(o => o.project_id === pid).sort((a, b) => (b.nr || 0) - (a.nr || 0));
const opPunten = (oid) => Object.values(S.vaststellingen || {}).filter(v => v.oplevering_id === oid).sort((a, b) => (a.aanvulling || 0) - (b.aanvulling || 0) || (a.opl_nr || 0) - (b.opl_nr || 0));
const opPvPunten = (oid) => opPunten(oid).filter(v => !v.aanvulling && v.status !== "vervallen");
const opDocs = (oid) => Object.values(S.oplevering_documenten || {}).filter(d => d.oplevering_id === oid).sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
const opDoc = (oid, soort, nr = 0) => opDocs(oid).find(d => d.soort === soort && (d.nr || 0) === nr) || null;
const opPvDoc = (o) => opDocs(o.id).find(d => d.soort === "pv" || d.soort === "uitstel") || null;
const opNaam = (o) => "O" + o.nr;
const opWie = (v) => typeof vsWie === "function" ? vsWie(v) : "";
const opAanZet = (v) => { const k = opStKey(v); if (k === "klaar") return "BROS (controleren)"; if (k === "af" || k === "vervallen") return ""; return opWie(v) || "BROS (uitvoerder kiezen)"; };
const opIsOpen = (v) => v.status === "open" || v.status === "opgelost";
const opGeweigerd = (o) => !!(o.klant_teken && o.klant_teken.wijze === "geweigerd");
const opVolgendeAanv = (o) => Math.max(0, ...opDocs(o.id).filter(d => d.soort === "aanvulling").map(d => d.nr || 0)) + 1;
const opNagekomen = (o) => opPunten(o.id).filter(v => v.aanvulling > 0 && !opDoc(o.id, "aanvulling", v.aanvulling));
/** teller voor het tabblad: open en klaar gemelde punten van ondertekende opleveringen + concepten */
const opTeller = (pid) => opKlaar() ? opOf(pid).reduce((s, o) => s + (o.status === "concept" ? 1 : opPunten(o.id).filter(opIsOpen).length), 0) : 0;
const opWanneer = (x) => x && !isNaN(new Date(x)) ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" }) : "—";
const opEur = (n) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* vaste teksten: standaard (zoals script 074), aanpasbaar door beheer; bij het ondertekenen bevroren in de oplevering */
const OP_TEKST0 = {
  zonder: "De partijen stellen vast dat de werken voltooid zijn. De opdrachtgever aanvaardt ze voorlopig, zonder opmerkingen. Deze voorlopige oplevering geldt niet als aanvaarding van verborgen gebreken. De definitieve oplevering volgt na afloop van de termijn van {termijn} maanden.",
  met: "De partijen stellen vast dat de werken voltooid zijn. De opdrachtgever aanvaardt ze voorlopig, onder voorbehoud van de opmerkingen in dit proces-verbaal. BROS laat elk punt herstellen binnen de vermelde termijn. Deze voorlopige oplevering geldt niet als aanvaarding van verborgen gebreken. De definitieve oplevering volgt na afloop van de termijn van {termijn} maanden.",
  uitstel: "De partijen stellen vast dat de werken op deze datum niet voorlopig opgeleverd kunnen worden, om de reden hieronder. De oplevering wordt uitgesteld tot de nieuwe datum. Dit proces-verbaal geldt niet als oplevering of aanvaarding van de werken.",
  deel: "Deze oplevering betreft enkel het deel van de werken dat hieronder omschreven is. De andere werken worden later opgeleverd.",
  breyne: "Op deze opdracht is de Woningbouwwet (Wet Breyne) van toepassing. De definitieve oplevering vindt ten vroegste één jaar na deze voorlopige oplevering plaats.",
  mandaat: "Wie tekent voor de opdrachtgever, verklaart te handelen in naam en voor rekening van alle opdrachtgevers.",
  betaling: "Het saldo is betaalbaar volgens de afspraak hieronder. Het ingehouden bedrag wordt betaald zodra de gekoppelde punten afgewerkt zijn en BROS dat schriftelijk bevestigd heeft.",
  weigering: "De opdrachtgever weigerde dit proces-verbaal te ondertekenen, om de reden hierboven. BROS bezorgt het proces-verbaal aan de opdrachtgever.",
  inhouding_max_pct: 10, concept: true,
};
const OP_TEKST_LABEL = { zonder: "Besluit: zonder opmerkingen", met: "Besluit: met opmerkingen", uitstel: "Besluit: uitgesteld", deel: "Deeloplevering", breyne: "Wet Breyne", mandaat: "Mandaat (één klant tekent voor allen)", betaling: "Betalingsafspraak", weigering: "Klant weigert te tekenen" };
const opTeksten = () => ({ ...OP_TEKST0, ...(((S.instellingen || {}).oplevering || {}).value || {}) });
const opTermijn = (p, t) => String(t || "").replace(/\{termijn\}/g, String((p && p.oplevering_termijn_maanden) || 12));
/** de klant(en) van het project: bouwheer en contactpersonen */
const opKlanten = (pid) => contactsOf(pid).filter(x => ["bouwheer", "contactpersoon"].includes(x.rol)).map(x => x.c);
const opAanwezigTekst = (o) => (o.aanwezigen || []).map(a => a.naam + (a.hoedanigheid ? " — " + a.hoedanigheid : "")).join("\n");
const opAanwezigLees = (t) => String(t || "").split("\n").map(l => l.trim()).filter(Boolean).slice(0, 30).map(l => { const [n, ...r] = l.split(/\s+[—–-]\s+/); return { naam: n.trim().slice(0, 120), hoedanigheid: r.join(" - ").trim().slice(0, 120) }; });
/** voorstel voor het saldo uit de facturatie: contract + meerwerk (incl. btw) min wat al gefactureerd is */
function opSaldoVoorstel(pid) {
  try {
    if (typeof msRows !== "function" || typeof vordOf !== "function" || typeof vordCalc !== "function") return null;
    const rows = msRows(pid).filter(typeof msTelt === "function" ? msTelt : () => true); if (!rows.length) return null;
    const tot = rows.reduce((s, r) => { const a = typeof rowSigned === "function" ? rowSigned(r) : Number(r.totaal) || 0; return s + a * (1 + (Number(r.btw) || 0)); }, 0);
    const vs = vordOf(pid).filter(v => v.status !== "opgemaakt"); const gef = vs.reduce((s, v) => s + vordCalc(v).incl, 0);
    const open = vs.filter(v => v.status === "verzonden").reduce((s, v) => s + vordCalc(v).incl, 0);
    return { totaal: tot, gefactureerd: gef, nogTeFactureren: Math.round((tot - gef) * 100) / 100, openstaand: Math.round(open * 100) / 100 };
  } catch (e) { return null; }
}

/* ---------- offline wachtrij (IndexedDB): elk punt van de rondgang staat meteen veilig op het toestel ---------- */
const OPQ = { db: null, items: {}, bezig: false, fout: "", timer: null, urls: {} };
function opqOpen() {
  if (OPQ.db) return Promise.resolve(OPQ.db);
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error("Dit toestel bewaart geen gegevens offline."));
    const r = indexedDB.open("pb-oplevering", 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("wacht")) r.result.createObjectStore("wacht", { keyPath: "id" }); };
    r.onsuccess = () => { OPQ.db = r.result; res(OPQ.db); }; r.onerror = () => rej(r.error || new Error("IndexedDB niet beschikbaar"));
  });
}
async function opqTx(mode, fn) { const db = await opqOpen(); return new Promise((res, rej) => { const tx = db.transaction("wacht", mode); const st = tx.objectStore("wacht"); let out; const r = fn(st); if (r) r.onsuccess = () => { out = r.result; }; tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("afgebroken")); }); }
async function opqLaad() { try { const l = await opqTx("readonly", st => st.getAll()); OPQ.items = Object.fromEntries((l || []).map(x => [x.id, x])); } catch (e) { OPQ.items = {}; } }
// lukt IndexedDB niet (bv. privévenster), dan blijft het punt in het geheugen en wordt het meteen verstuurd (OPQ.geheugen → melding)
async function opqZet(it) { OPQ.items[it.id] = it; try { await opqTx("readwrite", st => st.put(it)); } catch (e) { OPQ.geheugen = true; } }
async function opqWeg(id) { delete OPQ.items[id]; Object.keys(OPQ.urls).filter(k => k.startsWith(id + ":")).forEach(k => { URL.revokeObjectURL(OPQ.urls[k]); delete OPQ.urls[k]; }); try { await opqTx("readwrite", st => st.delete(id)); } catch (e) { } }
const opqVan = (oid) => Object.values(OPQ.items).filter(x => x.oid === oid);
const opqUrl = (it, f) => { const k = it.id + ":" + f.k; if (!OPQ.urls[k] && f.blob) OPQ.urls[k] = URL.createObjectURL(f.blob); return OPQ.urls[k] || ""; };
const opOnline = () => navigator.onLine !== false;
/** één punt naar de server: eerst de rij (zonder foto's), dan elke foto apart; een foto telt pas als ze in de rij staat */
async function opqStuur(it) {
  if (!it.ingevoegd) {
    const { data, error } = await sb.from("vaststellingen").insert({ ...it.row, id: it.id, fotos: [] }).select().single();
    if (error && error.code !== "23505") throw error;   // 23505 = bestond al (vorige poging kwam toch aan)
    if (data) S.vaststellingen[data.id] = data;
    it.ingevoegd = true; await opqZet(it);
  }
  for (const f of it.fotos) {
    if (f.status === "opgeslagen") continue;
    try {
      if (!f.path) {
        const { blob, w, h } = await fotoVerklein(f.blob);
        const path = `${it.pid}/${it.id}/${f.k}.jpg`;
        const up = await sb.storage.from("werf").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (up.error && !/exist|duplicate/i.test(up.error.message || "")) throw up.error;
        Object.assign(f, { path, url: sb.storage.from("werf").getPublicUrl(path).data.publicUrl, w, h }); await opqZet(it);
      }
      const { data: rij, error: e1 } = await sb.from("vaststellingen").select("fotos").eq("id", it.id).single(); if (e1) throw e1;
      const fotos = rij.fotos || [];
      if (!fotos.some(x => x.path === f.path)) { const { data: nv, error: e2 } = await sb.from("vaststellingen").update({ fotos: [...fotos, { path: f.path, url: f.url, w: f.w, h: f.h, op: new Date().toISOString() }] }).eq("id", it.id).select().single(); if (e2) throw e2; S.vaststellingen[nv.id] = nv; }
      f.status = "opgeslagen"; f.fout = ""; delete f.blob; await opqZet(it);
    } catch (e) { f.status = "mislukt"; f.fout = e.message || String(e); await opqZet(it); throw e; }
  }
  await opqWeg(it.id);
}
async function opqSync() {
  if (OPQ.bezig || !Object.keys(OPQ.items).length) return;
  if (!opOnline()) { opRender(); return; }
  OPQ.bezig = true; OPQ.fout = ""; opRender();
  try { for (const it of Object.values(OPQ.items).sort((a, b) => a.t - b.t)) { try { await opqStuur(it); } catch (e) { OPQ.fout = e.message || String(e); it.fout = OPQ.fout; } } }
  finally { OPQ.bezig = false; opRender(); }
  if (Object.keys(OPQ.items).length) { clearTimeout(OPQ.timer); OPQ.timer = setTimeout(opqSync, OPQ.fout ? 30000 : 5000); }
}
const opRender = () => (typeof renderSoon === "function" ? renderSoon() : setTimeout(() => render(), 50));
window.addEventListener("online", () => opqSync());
window.addEventListener("offline", () => opRender());
opqLaad().then(() => { if (Object.keys(OPQ.items).length) setTimeout(opqSync, 3000); });
/** de balk met de toestand van de rondgang: nooit "opgeslagen" zolang er iets op het toestel wacht */
function opSyncBalk(o) {
  const w = opqVan(o.id); const fotosWacht = w.reduce((s, it) => s + it.fotos.filter(f => f.status !== "opgeslagen").length, 0); const mislukt = w.some(it => it.fotos.some(f => f.status === "mislukt") || it.fout);
  if (!w.length) return `<div class="op-sync ok" id="op_sync">✓ Alles opgeslagen op de server</div>`;
  const wat = `${w.length} punt${w.length === 1 ? "" : "en"}${fotosWacht ? ` en ${fotosWacht} foto${fotosWacht === 1 ? "" : "'s"}` : ""}`;
  if (!opOnline()) return `<div class="op-sync off" id="op_sync">Offline — ${wat} ${OPQ.geheugen ? "wachten (dit toestel bewaart niets offline: sluit deze pagina niet)" : "staan veilig op dit toestel"} en worden verstuurd zodra er verbinding is.</div>`;
  if (mislukt && !OPQ.bezig) return `<div class="op-sync fout" id="op_sync">⚠ Nog niet opgeslagen: ${wat}. ${esc(OPQ.fout || "")} <button class="btn sm" data-act="op-sync">Opnieuw proberen</button></div>`;
  return `<div class="op-sync bezig" id="op_sync">Bezig met opslaan… ${wat}</div>`;
}

/* ---------- weergave ---------- */
function vOplevering(p) {
  if (!opKlaar()) return `<div class="panel"><div class="empty"><b>Oplevering</b>Voer eerst databasescript 074 uit (Supabase › SQL Editor).</div></div>`;
  const os = opOf(p.id);
  const o = (S.opSel && S.opleveringen[S.opSel] && S.opleveringen[S.opSel].project_id === p.id) ? S.opleveringen[S.opSel] : os[0] || null;
  const getekend = os.filter(x => x.status !== "concept");
  const punten = getekend.flatMap(x => opPunten(x.id)).filter(v => !v.aanvulling || opDoc(v.oplevering_id, "aanvulling", v.aanvulling));
  const open = punten.filter(opIsOpen), klaar = punten.filter(v => v.status === "opgelost"), laat = punten.filter(opLaat);
  const zet = {}; open.forEach(v => { const w = opAanZet(v); zet[w] = (zet[w] || 0) + 1; });
  const kpi = getekend.length ? `<div class="rend">
      <div class="panel"><div class="k">Open punten</div><div class="v">${open.length}</div></div>
      <div class="panel"><div class="k">Klaar gemeld · te controleren</div><div class="v">${klaar.length}</div></div>
      <div class="panel"><div class="k">Streefdatum verstreken</div><div class="v ${laat.length ? "neg" : ""}">${laat.length}</div></div>
      <div class="panel"><div class="k">Afgewerkt</div><div class="v pos">${punten.filter(v => v.status === "gecontroleerd").length}</div></div></div>
    ${Object.keys(zet).length ? `<div class="panel" style="margin-bottom:16px;padding:10px 16px"><span class="muted" style="font-size:12px">Wie is aan zet:</span> ${Object.entries(zet).sort((a, b) => b[1] - a[1]).map(([w, n]) => `<span class="pill ${/^BROS/.test(w) ? "st-offerte" : "kl"}" style="margin:2px">${esc(w)} · ${n}</span>`).join(" ")}</div>` : ""}` : "";
  const kaart = (x) => { const st = OP_STATUS[x.status] || [x.status, "kl"]; const ps = opPunten(x.id); const n = ps.filter(opIsOpen).length;
    return `<tr class="click ${o && x.id === o.id ? "sel" : ""}" data-act="op-kies" data-id="${x.id}"><td class="num"><b>${opNaam(x)}</b></td><td class="num">${fmtLong(x.datum)}</td><td>${x.omvang === "deel" ? "Deeloplevering" + (x.omvang_tekst ? `<small class="muted" style="display:block">${esc(noteExcerpt(x.omvang_tekst, 60))}</small>` : "") : "Volledig project"}</td>
      <td>${x.besluit ? esc(OP_BESLUIT[x.besluit]) : `<span class="muted">nog geen besluit</span>`}${opGeweigerd(x) ? ` <span class="pill late">klant tekende niet</span>` : ""}</td><td><span class="pill ${st[1]}">${esc(st[0])}</span></td><td class="r num">${ps.length ? `${n ? `<span class="pill busy">${n} open</span> ` : ""}${ps.length} punt${ps.length === 1 ? "" : "en"}` : "—"}</td></tr>`; };
  return opTrajectHtml(p) + `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Oplevering</h3><div class="muted" style="font-size:12px;margin-top:2px">Rondgang met de klant, besluit, handtekeningen en een vast proces-verbaal (pdf met vingerafdruk). Daarna volg je elk punt op tot de bevestiging. ${p.voorlopig_opgeleverd_op ? `Voorlopig opgeleverd op <b>${fmtLong(p.voorlopig_opgeleverd_op)}</b>.` : ""}</div></div>
      <div class="actions">${isBeheer() ? `<button class="btn sm ghost" data-act="op-teksten" title="De vaste teksten in het proces-verbaal">Teksten</button>` : ""}<button class="btn sm primary" data-act="op-nieuw" data-pid="${p.id}">+ Nieuwe oplevering</button></div></div>
    ${os.length ? `<div class="tw"><table class="t"><thead><tr><th></th><th>Datum</th><th>Omvang</th><th>Besluit</th><th>Status</th><th class="r">Punten</th></tr></thead><tbody>${os.map(kaart).join("")}</tbody></table></div>`
      : `<div class="empty"><b>Nog geen oplevering</b>Start een oplevering op de dag van de rondgang met de klant. Werkt ook op de iPad zonder bereik: de punten worden verstuurd zodra er verbinding is.</div>`}</div>
    ${kpi}${o ? (o.status === "concept" ? opConceptHtml(p, opO(o.id)) : opOpvolgingHtml(p, o)) : ""}`;
}
/* ---------- 1.87 (script 076): het traject — afspraak inplannen, voorlopig, restpunten, waarborgtermijn, definitief ---------- */
const opFaseNr = (naam) => (fasenList().find(f => String(f.naam || "").trim().toLowerCase() === naam) || {}).nr || null;
function opAfspraakTaak(pid) {
  const st = new Set((S.standaardtaken || []).filter(x => x.afspraak).map(x => x.id));
  const ts = Object.values(S.taken).filter(t => t.project_id === pid && (st.has(t.standaard_taak) || /oplevering ter plaatse/i.test(t.titel || "")));
  return ts.sort((a, b) => (b.afspraak ? 1 : 0) - (a.afspraak ? 1 : 0) || String(b.start || "").localeCompare(String(a.start || "")))[0] || null;
}
function opAfspraakInplannen(pid) {
  const p = S.projecten[pid]; if (!p) return;
  const t = opAfspraakTaak(pid); const klanten = contactsOf(pid).filter(x => x.c && x.c.actief !== false && (x.rol === "bouwheer" || x.rol === "contactpersoon")).map(x => x.c.id);
  const basis = { project_id: pid, fase_nr: opFaseNr("oplevering") || p.fase_nr, titel: "Oplevering ter plaatse", assignee: p.lead, status: "todo" };
  taskForm(Object.assign({}, basis, t || {}, { afspraak: (t && t.afspraak) || "werf", afspraak_contacten: t && t.afspraak_contacten && t.afspraak_contacten.length ? t.afspraak_contacten : klanten, afspraak_onderwerp: (t && t.afspraak_onderwerp) || "Oplevering ter plaatse" }), pid);
}
function opTrajectHtml(p) {
  if (p.status === "verloren") return "";
  const stap = (nr, titel, sub, st) => `<div class="op-tr-stap ${st}"><span class="op-tr-nr">${st === "klaar" ? "✓" : nr}</span><div><b>${esc(titel)}</b>${sub ? `<small class="muted" style="display:block">${sub}</small>` : ""}</div></div>`;
  if (!p.voorlopig_opgeleverd_op) {
    const t = opAfspraakTaak(p.id); const gepland = t && t.afspraak && t.start;
    const wie = gepland ? (t.afspraak_contacten || []).map(id => S.contacten[id] && S.contacten[id].naam).filter(Boolean) : [];
    if (!gepland && !(p.status === "lopend" || p.status === "on_hold")) return "";
    return `<div class="panel op-traject" style="margin-bottom:16px;padding:12px 16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:240px">${gepland
        ? `<b>Oplevering ter plaatse: ${esc(fmtLong(t.start))}${t.afspraak_van ? " om " + esc(String(t.afspraak_van).slice(0, 5)) : ""}</b><small class="muted" style="display:block">${wie.length ? "Met " + esc(wie.join(", ")) + " · " : ""}in de agenda en in de portalen van de deelnemers${t.start === todayIso ? " · <b>vandaag</b>: start de rondgang met <i>+ Nieuwe oplevering</i>" : ""}</small>`
        : `<b>Oplevering ter plaatse</b><small class="muted" style="display:block">Plan de rondgang met de klant als afspraak (op de werf): de klant en de aannemers die je aanvinkt, krijgen ze in hun agenda en hun portaal.</small>`}</div>
      <button class="btn sm ${gepland ? "" : "primary"}" type="button" data-opafs="${p.id}">${gepland ? "Afspraak wijzigen" : "Oplevering inplannen"}</button></div>`;
  }
  const e = typeof NSW === "object" ? NSW.plusMaanden(p.voorlopig_opgeleverd_op, Number(p.oplevering_termijn_maanden) || 12) : "";
  const dagen = e ? Math.round((new Date(e + "T12:00:00Z") - new Date(todayIso + "T12:00:00Z")) / 864e5) : null;
  const open = opOf(p.id).filter(x => (x.status === "getekend" || x.status === "bevestigd") && x.besluit === "met").flatMap(x => opPunten(x.id)).filter(opIsOpen).length;
  const def = !!p.definitief_opgeleverd_op;
  return `<div class="panel op-traject" style="margin-bottom:16px;padding:12px 16px"><div class="op-tr">
      ${stap(1, "Voorlopig opgeleverd", esc(fmtLong(p.voorlopig_opgeleverd_op)), "klaar")}
      ${stap(2, "Restpunten", p.restpunten_af_op ? "alles afgewerkt op " + esc(fmtLong(p.restpunten_af_op)) : open + " open", p.restpunten_af_op || def ? "klaar" : "nu")}
      ${stap(3, "Waarborgtermijn", def ? "afgelopen" : e ? "tot " + esc(fmtLong(e)) + (dagen != null && dagen >= 0 ? " · nog " + dagen + " dagen" : " · verstreken") : "", def ? "klaar" : p.restpunten_af_op ? "nu" : "")}
      ${stap(4, "Definitief opgeleverd", def ? esc(fmtLong(p.definitief_opgeleverd_op)) : p.definitief_wacht_op ? `<span style="color:var(--warn)">termijn verstreken met open punten — beslis in Naservice</span>` : "stilzwijgend na de termijn", def ? "klaar" : "")}
    </div>${p.fin_check_op && !def ? `<small class="muted" style="display:block;margin-top:8px">Financiële afsluiting gemeld op ${esc(fmtLong(String(p.fin_check_op).slice(0, 10)))}${p.fin_check && Number(p.fin_check.open) > 0.01 ? ` · <b style="color:var(--warn)">nog ${eur2(p.fin_check.open)} open</b>` : " · alles betaald"} — zie Facturatie.</small>` : ""}</div>`;
}
document.addEventListener("click", (e) => { const el = e.target.closest("[data-opafs]"); if (!el) return; e.preventDefault(); opAfspraakInplannen(el.dataset.opafs); });
const opVeldAttr = (o, k) => `data-opv="${k}" data-oid="${o.id}"`;
function opPuntRij(v, o, metActies) {
  const fotos = v.fotos || []; const bewijs = v.opgelost_fotos || []; const pl = v.plan_id && S.werfplannen[v.plan_id];
  const q = OPQ.items[v.id]; const wacht = q ? q.fotos.filter(f => f.status !== "opgeslagen" && !fotos.some(x => x.path && x.path === f.path)) : [];   // foto's die nog niet op de server staan: nooit als opgeslagen tonen
  return `<tr ${o.status === "concept" ? `class="click" data-act="op-punt" data-id="${v.id}"` : ""}><td class="num" style="width:44px"><b>${v.aanvulling ? `A${v.aanvulling}.` : ""}${v.opl_nr || "?"}</b></td>
    <td style="width:${fotos.length || wacht.length ? 96 : 10}px">${fotos.slice(0, 2).map(f => `<img class="vs-thumb" style="width:44px;height:44px;object-fit:cover;border-radius:6px;margin-right:2px" src="${esc(safeSrc(f.url))}" alt="" data-foto="${esc(safeUrl(f.url))}">`).join("")}${fotos.length > 2 ? `<small class="muted">+${fotos.length - 2}</small>` : ""}${wacht.map(f => `<span style="position:relative;display:inline-block;margin-right:2px">${f.blob ? `<img style="width:44px;height:44px;object-fit:cover;border-radius:6px;opacity:.6" src="${esc(opqUrl(q, f))}" alt="">` : ""}<span class="op-fst ${f.status}" title="${esc(f.status === "mislukt" ? "Niet opgeslagen: " + (f.fout || "") : "Wacht op verbinding")}">${f.status === "mislukt" ? "!" : "…"}</span></span>`).join("")}</td>
    <td><b>${esc(v.titel || noteExcerpt(v.omschrijving, 80) || "(zonder omschrijving)")}</b>${v.titel && v.omschrijving ? `<small class="muted" style="display:block">${esc(noteExcerpt(v.omschrijving, 160))}</small>` : ""}${pl && v.plan_x != null ? `<small class="muted" style="display:block">📍 ${esc(pl.naam)}</small>` : ""}${bewijs.length && o.status !== "concept" ? `<div style="margin-top:4px">${bewijs.slice(-3).map(f => `<img class="vs-thumb" style="width:34px;height:34px;object-fit:cover;border-radius:5px;margin-right:2px;outline:2px solid var(--ok)" src="${esc(safeSrc(f.url))}" alt="" title="Foto van de afwerking" data-foto="${esc(safeUrl(f.url))}">`).join("")}</div>` : ""}</td>
    <td>${esc(opWie(v) || "—")}</td><td class="num ${opLaat(v) ? "late-txt" : ""}">${v.deadline ? fmt(v.deadline) : "—"}</td>
    ${o.status === "concept" ? "" : `<td>${opPill(v)}</td><td style="font-size:12px">${esc(opAanZet(v))}</td>`}
    ${metActies ? `<td class="r" style="white-space:nowrap">${opPuntActies(v, o)}</td>` : ""}</tr>`;
}
function opPuntActies(v, o) {
  if (o.status === "concept") return "";
  const vast = !v.aanvulling || !!opDoc(o.id, "aanvulling", v.aanvulling); const k = opStKey(v); const b = [];
  if (vast && (k === "open" || k === "bezig" || k === "klaar")) b.push(`<button class="btn sm ${k === "klaar" ? "primary" : "ghost"}" data-act="op-af" data-id="${v.id}" title="Het punt is in orde: afsluiten">Afsluiten</button>`);
  if (vast && k === "klaar") b.push(`<button class="btn sm ghost danger" data-act="op-terug" data-id="${v.id}" title="Nog niet in orde: terug naar de uitvoerder met een opmerking">Terugzetten</button>`);
  if (vast && k === "open") b.push(`<button class="btn sm ghost" data-act="op-start" data-id="${v.id}" title="De uitvoerder is ermee bezig">Gestart</button>`);
  b.push(`<button class="btn sm ghost" data-act="op-punt" data-id="${v.id}">${vast ? "Opvolging" : "Bewerken"}</button>`);
  return b.join("");
}
function opWachtRij(it) {
  return `<tr><td class="num" style="width:44px"><b>…</b></td><td style="width:96px">${it.fotos.slice(0, 2).map(f => `<span style="position:relative;display:inline-block;margin-right:2px">${f.blob ? `<img style="width:44px;height:44px;object-fit:cover;border-radius:6px" src="${esc(opqUrl(it, f))}" alt="">` : ""}<span class="op-fst ${f.status}" title="${esc(f.fout || "")}">${f.status === "mislukt" ? "!" : f.status === "opgeslagen" ? "✓" : "…"}</span></span>`).join("")}</td>
    <td><b>${esc(it.row.titel || noteExcerpt(it.row.omschrijving, 80))}</b><small style="display:block;color:var(--warn)">${it.ingevoegd ? "foto's worden nog opgeslagen" : "nog niet op de server"}${it.fout ? " · " + esc(it.fout) : ""}</small></td>
    <td>${esc(opWie(it.row) || "—")}</td><td class="num">${it.row.deadline ? fmt(it.row.deadline) : "—"}</td><td class="r"><button class="btn sm ghost danger" data-act="op-wacht-weg" data-id="${it.id}" title="Dit punt niet bewaren">✕</button></td></tr>`;
}
function opPuntenTabel(o, punten, wacht, metActies) {
  const groepen = {}; punten.forEach(v => { const k = (v.ruimte || "").trim() || "Zonder ruimte"; (groepen[k] = groepen[k] || []).push(v); });
  const kol = o.status === "concept" ? 5 : 7 + (metActies ? 1 : 0);
  const kop = `<thead><tr><th>#</th><th></th><th>Punt</th><th>Uitvoerder</th><th>Streefdatum</th>${o.status === "concept" ? "" : "<th>Status</th><th>Aan zet</th>"}${metActies ? "<th></th>" : ""}</tr></thead>`;
  return `<div class="tw"><table class="t">${kop}<tbody>${Object.keys(groepen).sort((a, b) => (a === "Zonder ruimte") - (b === "Zonder ruimte") || a.localeCompare(b, "nl")).map(k => `<tr><td colspan="${kol}" style="background:var(--surface-2);font-weight:600;font-size:12px">${esc(k)} <span class="muted num" style="font-weight:400">${groepen[k].length}</span></td></tr>` + groepen[k].map(v => opPuntRij(v, o, metActies)).join("")).join("")}
    ${wacht.map(opWachtRij).join("")}</tbody></table></div>`;
}
function opConceptHtml(p, o) {
  const ps = opPunten(o.id), wacht = opqVan(o.id).filter(it => !S.vaststellingen[it.id]); const T = opTeksten();
  const vorige = o.vorige_id && S.opleveringen[o.vorige_id]; const b = o.betaling; const pvPunten = ps.filter(v => v.status !== "vervallen");
  const vs = b ? opSaldoVoorstel(p.id) : null; const maxPct = Number(T.inhouding_max_pct) || 10;
  const teHoog = b && Number(b.saldo) > 0 && Number(b.inhouding) > Number(b.saldo) * maxPct / 100;
  const kies = (k, t, uitleg) => `<label class="op-keuze ${o.besluit === k ? "on" : ""}"><input type="radio" name="op_besluit" value="${k}" ${o.besluit === k ? "checked" : ""} ${opVeldAttr(o, "besluit")}><span><b>${t}</b><small class="muted" style="display:block">${uitleg}</small></span></label>`;
  return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>${opNaam(o)} · concept <span class="muted" style="font-weight:400;font-size:13px">${fmtLong(o.datum)}</span></h3>${vorige ? `<div class="muted" style="font-size:12px;margin-top:2px">Vervolg op de uitgestelde oplevering ${opNaam(vorige)} van ${fmtLong(vorige.datum)} (reden: ${esc(noteExcerpt(vorige.uitstel_reden, 120))}).</div>` : ""}</div>
      <div class="actions"><button class="btn sm ghost" data-act="op-agenda" data-id="${o.id}" title="Afspraak voor de oplevering in de agenda (deelnemers krijgen geen mail tenzij je dat aanvinkt)">Agenda</button><button class="btn sm ghost danger" data-act="op-weg" data-id="${o.id}">Concept verwijderen</button></div></div>
    ${opSyncBalk(o)}
    <div class="form-grid" style="padding:12px 16px">
      <div class="field"><label>Datum van de rondgang</label><input type="date" class="inline" value="${esc(o.datum || "")}" ${opVeldAttr(o, "datum")}></div>
      <div class="field"><label>Uur</label><input type="time" class="inline" value="${esc(o.uur || "")}" ${opVeldAttr(o, "uur")}></div>
      <div class="field"><label>Omvang</label><select ${opVeldAttr(o, "omvang")}>${opts([["volledig", "Volledig project"], ["deel", "Deeloplevering (een deel van de werken)"]], o.omvang)}</select></div>
      <div class="field" ${o.omvang === "deel" ? "" : "hidden"}><label>Welk deel?</label><input class="inline" value="${esc(o.omvang_tekst || "")}" placeholder="bv. keuken en leefruimte gelijkvloers" ${opVeldAttr(o, "omvang_tekst")}></div>
      <div class="field span2"><label>Aanwezig <span class="muted" style="font-weight:400">— één per lijn: naam — hoedanigheid</span></label><textarea class="inline" rows="3" placeholder="Daan Delta — opdrachtgever&#10;Noa — projectleider BROS" ${opVeldAttr(o, "aanwezigen")}>${esc(opAanwezigTekst(o))}</textarea></div>
      <div class="field span2"><label>Algemene opmerkingen (komen in het PV)</label><textarea class="inline" rows="2" ${opVeldAttr(o, "algemeen")}>${esc(o.algemeen || "")}</textarea></div>
    </div></div>
    <div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Rondgang <span class="muted num" style="font-weight:400">${ps.length + wacht.length} punt${ps.length + wacht.length === 1 ? "" : "en"}</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Per punt: ruimte, foto en wat er moet gebeuren. Uitvoerder en streefdatum kan je meteen of later invullen. Klik op een punt om het aan te passen.</div></div>
      <div class="actions"><button class="btn primary" data-act="op-punt-nieuw" data-id="${o.id}">+ Punt toevoegen</button></div></div>
      ${ps.length || wacht.length ? opPuntenTabel(o, ps, wacht, false) : `<div class="empty">Nog geen punten. Geen opmerkingen? Kies hieronder "zonder opmerkingen".</div>`}</div>
    <div class="panel" style="margin-bottom:16px"><div class="panel-head"><h3>Besluit</h3></div><div style="padding:12px 16px;display:grid;gap:8px">
      ${kies("zonder", OP_BESLUIT.zonder, "Alles is in orde. Het project (of het deel) is voorlopig opgeleverd.")}
      ${kies("met", OP_BESLUIT.met, "Voorlopig opgeleverd; de punten hierboven worden nog hersteld (voorbehoud).")}
      ${kies("uitgesteld", OP_BESLUIT.uitgesteld, "Nog niet op te leveren. Er komt een PV van uitstel met de reden en een nieuwe datum; het project is niet opgeleverd.")}
      ${o.besluit === "uitgesteld" ? `<div class="form-grid"><div class="field span2"><label>Reden van het uitstel</label><textarea class="inline" rows="2" ${opVeldAttr(o, "uitstel_reden")}>${esc(o.uitstel_reden || "")}</textarea></div><div class="field"><label>Nieuwe datum</label><input type="date" class="inline" value="${esc(o.nieuwe_datum || "")}" ${opVeldAttr(o, "nieuwe_datum")}></div></div>` : ""}
      <label class="chk" style="font-size:13px"><input type="checkbox" ${o.breyne ? "checked" : ""} ${opVeldAttr(o, "breyne")}> Woningbouwwet (Wet Breyne) van toepassing</label>
    </div></div>
    ${o.besluit && o.besluit !== "uitgesteld" ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Betalingsafspraak <span class="muted" style="font-weight:400;font-size:12px">optioneel</span></h3><div class="muted" style="font-size:12px;margin-top:2px">Komt enkel in het PV als je ze aanzet. De aannemers zien dit nooit.</div></div><label class="chk"><input type="checkbox" ${b ? "checked" : ""} ${opVeldAttr(o, "betaling_aan")}> In het PV</label></div>
      ${b ? `<div class="form-grid" style="padding:12px 16px">
        <div class="field"><label>Saldo incl. btw (€)</label><input class="inline" type="number" step="0.01" min="0" value="${esc(b.saldo ?? "")}" ${opVeldAttr(o, "b_saldo")}>${vs ? `<small class="muted">Uit de facturatie: nog te factureren ${opEur(vs.nogTeFactureren)}${vs.openstaand ? ` · openstaande facturen ${opEur(vs.openstaand)}` : ""} <button type="button" class="btn ghost sm" data-act="op-saldo" data-id="${o.id}" data-v="${vs.nogTeFactureren}">Overnemen</button></small>` : `<small class="muted">Geen gegevens in de facturatie: vul het bedrag zelf in.</small>`}</div>
        <div class="field"><label>Inhouding (€)</label><input class="inline" type="number" step="0.01" min="0" value="${esc(b.inhouding ?? 0)}" ${opVeldAttr(o, "b_inhouding")}><small style="color:var(--warn)" id="op_tehoog">${teHoog ? `Meer dan ${maxPct} % van het saldo: hou de inhouding in verhouding tot de punten.` : ""}</small></div>
        <div class="field"><label>Vervaldag van het directe deel</label><input class="inline" type="date" value="${esc(b.vervaldag || "")}" ${opVeldAttr(o, "b_vervaldag")}><small class="muted" id="op_direct">Direct te betalen: ${opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0))}</small></div>
        <div class="field"><label>Afspraak voor de rest</label><input class="inline" value="${esc(b.rest || "")}" placeholder="bv. binnen 14 dagen na de bevestiging dat alles afgewerkt is" ${opVeldAttr(o, "b_rest")}></div>
        <div class="field span2"><label>De inhouding slaat op</label>${pvPunten.length ? `<div class="fase-list">${pvPunten.map(v => `<label class="chk"><input type="checkbox" ${(b.punten || []).includes(v.id) ? "checked" : ""} data-opbp="${v.id}" data-oid="${o.id}"> <span>#${v.opl_nr} ${esc(v.titel || noteExcerpt(v.omschrijving, 60))}<small class="muted" style="display:block">${esc(v.ruimte || "")}</small></span></label>`).join("")}</div>` : `<div class="muted" style="font-size:12px">Nog geen punten.</div>`}</div>
      </div>` : ""}</div>` : ""}
    <div class="panel" id="op_afronden">${opAfrondenHtml(o)}</div>`;
}
/** wat nog ontbreekt voor het ondertekenen (zelfde regels als de databank) */
function opControle(o) {
  const f = []; const ps = opPunten(o.id).filter(v => v.status !== "vervallen"); const wacht = opqVan(o.id);
  if (wacht.length) f.push(`${wacht.length} punt${wacht.length === 1 ? " staat" : "en staan"} nog niet (volledig) op de server.`);
  if (!o.besluit) f.push("Kies het besluit.");
  if (o.omvang === "deel" && (o.omvang_tekst || "").trim().length < 3) f.push("Omschrijf welk deel opgeleverd wordt.");
  if (o.besluit === "met" && !ps.length) f.push("Met opmerkingen, maar er staan nog geen punten op de lijst.");
  if (o.besluit === "zonder" && ps.length) f.push(`Er staan ${ps.length} punt${ps.length === 1 ? "" : "en"} op de lijst: kies "met opmerkingen".`);
  if (o.besluit === "uitgesteld" && (o.uitstel_reden || "").trim().length < 3) f.push("Vul de reden van het uitstel in.");
  if (o.besluit === "uitgesteld" && !o.nieuwe_datum) f.push("Vul de nieuwe datum in.");
  const b = o.betaling;
  if (b && o.besluit !== "uitgesteld") {
    if (!(Number(b.saldo) > 0)) f.push("Vul het saldo van de betalingsafspraak in.");
    if (Number(b.inhouding) < 0 || Number(b.inhouding) > Number(b.saldo)) f.push("De inhouding moet tussen 0 en het saldo liggen.");
    if (Number(b.inhouding) > 0 && !(b.punten || []).length) f.push("Duid aan op welke punten de inhouding slaat.");
    if ((b.punten || []).some(id => !ps.some(v => v.id === id))) f.push("De inhouding verwijst naar een punt dat niet meer op de lijst staat.");
  }
  if (S.opPend && S.opPend[o.id]) f.push("Wijzigingen aan de gegevens wachten nog op verbinding.");
  if (!opOnline()) f.push("Geen verbinding: ondertekenen kan pas online (tijdstip van de server en vaste pdf).");
  return f;
}
function opOpvolgingHtml(p, o) {
  const ps = opPunten(o.id); const st = OP_STATUS[o.status] || [o.status, "kl"]; const docs = opDocs(o.id); const pv = opPvDoc(o);
  const inPv = ps.filter(v => !v.aanvulling), nagekomen = opNagekomen(o), aanv = ps.filter(v => v.aanvulling > 0 && opDoc(o.id, "aanvulling", v.aanvulling));
  const alleAf = ps.length > 0 && ps.every(v => v.status === "gecontroleerd" || v.status === "vervallen") && !nagekomen.length;
  const vervolg = Object.values(S.opleveringen).find(x => x.vorige_id === o.id);
  const k = o.klant_teken || {}; const b = o.betaling;
  const docRij = (d) => `<tr><td><b>${esc(d.soort === "aanvulling" ? "Aanvulling " + d.nr : OP_DOC[d.soort])}</b><small class="muted" style="display:block" title="SHA-256 van de pdf">SHA-256 <span class="num">${esc(d.sha256.slice(0, 16))}…</span></small></td><td class="num">${opWanneer(d.created_at)}</td>
      <td style="font-size:12px">${d.gemaild_op ? `gemaild naar ${esc((d.gemaild_naar || []).join(", ") || "—")}<span class="muted" style="display:block">${opWanneer(d.gemaild_op)}</span>` : `<span style="color:var(--warn)">nog niet gemaild</span>`}</td>
      <td style="font-size:12px">${d.ontvangen_op ? `<span style="color:var(--ok)">✓ ontvangen</span> door ${esc(d.ontvangen_naam)}<span class="muted" style="display:block">${opWanneer(d.ontvangen_op)}</span>` : `<span class="muted">ontvangst nog niet bevestigd</span>`}</td>
      <td class="r" style="white-space:nowrap"><button class="btn sm" data-act="op-doc" data-id="${d.id}">Openen</button>${d.drive_url ? `<a class="btn sm ghost" href="${esc(safeUrl(d.drive_url))}" target="_blank" rel="noopener">Drive</a>` : ""}<button class="btn sm ghost" data-act="op-mail" data-id="${d.id}" title="De pdf (opnieuw) naar de klant mailen">Mailen</button></td></tr>`;
  return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>${opNaam(o)} · ${esc(OP_BESLUIT[o.besluit] || "")} <span class="pill ${st[1]}" style="vertical-align:middle">${esc(st[0])}</span></h3>
        <div class="muted" style="font-size:12px;margin-top:2px">Rondgang ${fmtLong(o.datum)}${o.uur ? " om " + esc(o.uur) : ""} · ${o.omvang === "deel" ? "deeloplevering: " + esc(o.omvang_tekst) : "volledig project"}${o.getekend_op ? ` · ondertekend ${opWanneer(o.getekend_op)}` : ""}${o.bevestigd_op ? ` · bevestigd ${opWanneer(o.bevestigd_op)}` : ""}</div></div>
      <div class="actions"><button class="btn sm ghost" data-act="op-log" data-id="${o.id}">Logboek</button>${o.besluit !== "uitgesteld" && inPv.length ? `<button class="btn sm ghost" data-act="op-aanmail" data-id="${o.id}" title="Elke aannemer krijgt een mail met enkel zijn eigen open punten (geen bedragen)">Punten mailen naar aannemers</button>` : ""}${o.besluit === "uitgesteld" && !vervolg ? `<button class="btn sm primary" data-act="op-nieuw" data-pid="${p.id}" data-vorige="${o.id}">Nieuwe oplevering (vervolg)</button>` : ""}</div></div>
    ${o.status === "ter_ondertekening" ? `<div class="notice" style="margin:12px 16px;border-color:var(--warn)">BROS heeft getekend; het PV wacht op de goedkeuring van de klant in het portaal. De klant krijgt het per mail en keurt goed met zijn naam. Zolang dat niet gebeurd is, is het project <b>niet</b> voorlopig opgeleverd.</div>` : ""}
    ${opGeweigerd(o) ? `<div class="notice" style="margin:12px 16px;border-color:var(--crit)"><b>De klant weigerde te tekenen.</b> Reden: ${esc(k.reden || "—")}. Het PV werd door BROS getekend en aan de klant bezorgd; de datum van de voorlopige oplevering van het project werd niet ingevuld. Stuur het PV best ook aangetekend en bespreek de verdere stappen.</div>` : ""}
    ${o.besluit === "uitgesteld" ? `<div class="notice" style="margin:12px 16px">Uitgesteld. Reden: ${esc(o.uitstel_reden)}. Nieuwe datum: <b>${fmtLong(o.nieuwe_datum)}</b>.${vervolg ? ` Vervolg: ${opNaam(vervolg)} (${esc((OP_STATUS[vervolg.status] || [vervolg.status])[0])}).` : ""}</div>` : ""}
    ${!pv ? `<div class="notice" style="margin:12px 16px;border-color:var(--crit)">Het PV-document is nog niet bewaard (bv. verbinding verloren na het ondertekenen). <button class="btn sm primary" data-act="op-pv-maken" data-id="${o.id}">PV-document maken</button></div>` : ""}
    ${o.status === "bevestigd" && !opDoc(o.id, "bevestiging") ? `<div class="notice" style="margin:12px 16px;border-color:var(--warn)">De bevestiging is vastgelegd, maar het document is nog niet gemaakt. <button class="btn sm primary" data-act="op-bev-maken" data-id="${o.id}">Bevestiging maken</button></div>` : ""}
    <div class="tw"><table class="t"><thead><tr><th>Document</th><th>Bewaard</th><th>Mail</th><th>Klant</th><th></th></tr></thead><tbody>${docs.map(docRij).join("") || `<tr><td colspan="5" class="muted">Nog geen documenten.</td></tr>`}</tbody></table></div>
    ${b ? `<div style="padding:10px 16px;font-size:13px;border-top:1px solid var(--line)"><b>Betalingsafspraak</b> · saldo ${opEur(b.saldo)} · inhouding ${opEur(b.inhouding)}${(b.punten || []).length ? " op punt " + b.punten.map(id => "#" + ((S.vaststellingen[id] || {}).opl_nr || "?")).join(", ") : ""} · direct te betalen ${opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0))}${b.vervaldag ? " tegen " + fmtLong(b.vervaldag) : ""}${b.rest ? ` · rest: ${esc(b.rest)}` : ""}</div>` : ""}</div>
    ${inPv.length ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Opvolging van de punten</h3><div class="muted" style="font-size:12px;margin-top:2px">De uitvoerder meldt een punt klaar met een foto (portaal of werfmodus); jij sluit het af of zet het terug met een opmerking. Elke stap staat in het logboek.</div></div></div>${opPuntenTabel(o, inPv.concat(aanv), [], true)}</div>` : ""}
    ${o.besluit !== "uitgesteld" && o.status === "getekend" && !opGeweigerd(o) ? `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Nagekomen punten</h3><div class="muted" style="font-size:12px;margin-top:2px">Wat na het ondertekenen nog opduikt, komt niet in het PV maar in een gedateerde aanvulling (aanvulling ${opVolgendeAanv(o)}). Het originele PV wijzigt niet.</div></div>
        <div class="actions"><button class="btn sm" data-act="op-punt-nieuw" data-id="${o.id}" data-aanv="1">+ Nagekomen punt</button>${nagekomen.length ? `<button class="btn sm primary" data-act="op-aanvulling" data-id="${o.id}">Aanvulling ${opVolgendeAanv(o)} opmaken en mailen</button>` : ""}</div></div>
      ${nagekomen.length || opqVan(o.id).length ? opPuntenTabel(o, nagekomen, opqVan(o.id).filter(it => !S.vaststellingen[it.id]), true) : ""}</div>` : ""}
    ${o.besluit === "met" && o.status === "getekend" && !opGeweigerd(o) ? `<div class="panel"><div class="panel-head"><div><h3>Bevestiging</h3><div class="muted" style="font-size:12px;margin-top:2px">${alleAf ? "Alle punten zijn afgewerkt. De bevestiging verwijst naar het PV, somt de punten op met hun afwerkdatum" + (b && Number(b.inhouding) > 0 ? ", geeft de inhouding vrij en zet een taak klaar om ze te factureren" : "") + "." : `Kan pas als alle punten afgewerkt of vervallen zijn${nagekomen.length ? " en de nagekomen punten in een aanvulling staan" : ""}: nog ${ps.filter(opIsOpen).length} open.`}</div></div>
        <div class="actions"><button class="btn sm primary" data-act="op-bevestig" data-id="${o.id}" ${alleAf ? "" : "disabled"}>Bevestiging maken en mailen</button></div></div></div>` : ""}`;
}

/* ---------- concept: gegevens, besluit en betaling meteen bewaren (bij elke wijziging) ---------- */
/* De lokale stand is altijd de nieuwste (elke patch wordt berekend uit S); de server krijgt de patches één na één, in volgorde.
   Een antwoord van de server overschrijft de lokale stand niet: anders zou een trager antwoord een nieuwere invoer wissen. */
const OP_KETTING = {}, OP_LOKAAL = {};
/** de oplevering zoals ze lokaal net ingevuld werd: een bijwerking via realtime met een tussenstand mag een nieuwere invoer niet wissen */
const opO = (oid) => { const o = S.opleveringen[oid]; const l = OP_LOKAAL[oid]; return !o || !l || o.status !== "concept" || Date.now() - l.t > 15000 ? o : { ...o, ...l.v }; };
function opBewaar(oid, patch, stil) {
  const o = opO(oid); if (!o || o.status !== "concept") return Promise.resolve();
  OP_LOKAAL[oid] = { t: Date.now(), v: { ...((OP_LOKAAL[oid] || {}).v || {}), ...patch } };
  S.opleveringen[oid] = { ...o, ...patch };
  if (stil) opDeelUpdate(oid); else render();   // tekstvelden: niet hertekenen (de invoer staat er al), enkel wat ervan afhangt
  if (!opOnline()) { S.opPend = S.opPend || {}; S.opPend[oid] = { ...(S.opPend[oid] || {}), ...patch }; toast("Offline: deze wijziging wordt bewaard zodra er verbinding is.", 5000); return Promise.resolve(); }
  return opStuurPatch(oid, patch);
}
function opStuurPatch(oid, patch) {
  OP_KETTING[oid] = (OP_KETTING[oid] || Promise.resolve()).then(async () => {
    const { error } = await sb.from("opleveringen").update(patch).eq("id", oid);
    if (error) {
      toast("Niet bewaard: " + error.message, 7000);
      const { data } = await sb.from("opleveringen").select("*").eq("id", oid).maybeSingle(); if (data) { S.opleveringen[oid] = data; render(); }
    }
  }).catch(() => { });
  return OP_KETTING[oid];
}
window.addEventListener("online", () => {
  const pend = S.opPend || {}; S.opPend = {};
  Object.entries(pend).forEach(([oid, patch]) => opStuurPatch(oid, patch));
});
function opVeld(el) {
  const o = opO(el.dataset.oid); if (!o || o.status !== "concept") return;
  const k = el.dataset.opv; const v = el.type === "checkbox" ? el.checked : el.value; const patch = {};
  const bedrag = (x) => x === "" || x == null ? null : Math.round(Number(String(x).replace(",", ".")) * 100) / 100;
  if (k === "aanwezigen") patch.aanwezigen = opAanwezigLees(v);
  else if (k === "besluit") { patch.besluit = v; if (v === "uitgesteld") patch.betaling = null; }
  else if (k === "betaling_aan") patch.betaling = v ? (o.betaling || { saldo: null, inhouding: 0, punten: [], vervaldag: addDays(todayIso, 14), rest: "", bron: "manueel" }) : null;
  else if (k.startsWith("b_")) { const f = k.slice(2); const b = { ...(o.betaling || { punten: [] }) }; b[f] = ["saldo", "inhouding"].includes(f) ? bedrag(v) : String(v || "").trim().slice(0, 500); if (f === "saldo") b.bron = "manueel"; patch.betaling = b; }
  else if (k === "datum") { if (!v) return; patch.datum = v; }
  else if (k === "nieuwe_datum") patch.nieuwe_datum = v || null;
  else if (k === "breyne") patch.breyne = !!v;
  else if (["uur", "omvang", "omvang_tekst", "algemeen", "uitstel_reden"].includes(k)) patch[k] = String(v || "").slice(0, 4000);
  else return;
  opBewaar(o.id, patch, ["datum", "uur", "omvang_tekst", "algemeen", "aanwezigen", "uitstel_reden", "nieuwe_datum", "b_saldo", "b_inhouding", "b_vervaldag", "b_rest"].includes(k));
}
/** na een tekstveld: enkel de afgeleide stukjes bijwerken (direct te betalen, waarschuwing, wat nog ontbreekt) */
function opDeelUpdate(oid) {
  const o = opO(oid); if (!o) return; const b = o.betaling;
  const dir = document.getElementById("op_direct"); if (dir && b) dir.textContent = "Direct te betalen: " + opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0));
  const w = document.getElementById("op_tehoog"); if (w && b) { const max = Number(opTeksten().inhouding_max_pct) || 10; const hoog = Number(b.saldo) > 0 && Number(b.inhouding) > Number(b.saldo) * max / 100; w.textContent = hoog ? `Meer dan ${max} % van het saldo: hou de inhouding in verhouding tot de punten.` : ""; }
  const af = document.getElementById("op_afronden"); if (af) af.innerHTML = opAfrondenHtml(o);
}
function opAfrondenHtml(o) {
  const f = opControle(o);
  return `<div class="panel-head"><div><h3>Afronden</h3><div class="muted" style="font-size:12px;margin-top:2px">${f.map(x => `<div style="color:var(--warn)">• ${esc(x)}</div>`).join("") || "Klaar om te ondertekenen. De klant leest de samenvatting na en tekent op het scherm (of keurt goed in het portaal)."}</div></div>
      <div class="actions"><button class="btn primary" data-act="op-teken" data-id="${o.id}" ${f.length ? "disabled" : ""}>Samenvatting en ondertekenen</button></div></div>`;
}
function opBetPunt(el) {
  const o = opO(el.dataset.oid); if (!o || o.status !== "concept" || !o.betaling) return;
  const s = new Set(o.betaling.punten || []); if (el.checked) s.add(el.dataset.opbp); else s.delete(el.dataset.opbp);
  opBewaar(o.id, { betaling: { ...o.betaling, punten: [...s] } });
}
document.addEventListener("change", (e) => {
  const el = e.target; if (!el || !el.dataset || el.closest("#modal")) return;
  if (el.dataset.opv) opVeld(el); else if (el.dataset.opbp) opBetPunt(el);
});

/* ---------- nieuwe oplevering, verwijderen, agenda ---------- */
async function opNieuw(pid, vorigeId) {
  const p = S.projecten[pid]; if (!p) return;
  if (!opOnline()) { toast("Een oplevering starten kan enkel met verbinding. Daarna werkt de rondgang ook offline.", 6000); return; }
  const concept = opOf(pid).find(o => o.status === "concept");
  if (concept) { S.opSel = concept.id; render(); toast(`Er is al een concept (${opNaam(concept)}): werk dat eerst af of verwijder het.`, 6000); return; }
  const vorige = vorigeId ? S.opleveringen[vorigeId] : null;
  const aanw = [...opKlanten(pid).map(c => ({ naam: c.contactpersoon || c.naam, hoedanigheid: "opdrachtgever" })), { naam: S.me.name, hoedanigheid: "BROS" }];
  try {
    const o = await dbInsert("opleveringen", { project_id: pid, datum: vorige && vorige.nieuwe_datum && vorige.nieuwe_datum >= todayIso ? vorige.nieuwe_datum : todayIso, uur: "", omvang: vorige ? vorige.omvang : "volledig",
      omvang_tekst: vorige ? vorige.omvang_tekst : "", aanwezigen: aanw, breyne: !!(opOf(pid)[0] || {}).breyne, vorige_id: vorige ? vorige.id : null });
    S.opSel = o.id; render(); toast(`Oplevering ${opNaam(o)} gestart`);
  } catch (e) { }
}
async function opWeg(oid) {
  const o = S.opleveringen[oid]; if (!o || o.status !== "concept") return;
  const n = opPunten(oid).length + opqVan(oid).length;
  if (!confirm(`Concept ${opNaam(o)} verwijderen${n ? ` met ${n} punt${n === 1 ? "" : "en"} (en hun taken)` : ""}? Dit kan niet ongedaan gemaakt worden.`)) return;
  for (const it of opqVan(oid)) await opqWeg(it.id);
  const paden = opPunten(oid).flatMap(v => (v.fotos || []).map(f => f.path)).filter(x => x && !x.includes(".."));
  try { await dbDelete("opleveringen", oid); opPunten(oid).forEach(v => delete S.vaststellingen[v.id]); if (paden.length) sb.storage.from("werf").remove(paden).catch(() => { }); S.opSel = null; render(); toast("Concept verwijderd"); } catch (e) { }
}
function opAgenda(oid) {
  const o = S.opleveringen[oid]; if (!o) return;
  closeModal(true);
  taskForm({ project_id: o.project_id, titel: `Voorlopige oplevering ${opNaam(o)}`, start: o.datum, eind: o.datum, status: "todo", assignee: S.me.id, afspraak: "werf", afspraak_van: o.uur || "10:00",
    afspraak_onderwerp: "Voorlopige oplevering", afspraak_contacten: opKlanten(o.project_id).map(c => c.id), afspraak_agenda: true, afspraak_mailen: false }, o.project_id);
}

/* ---------- punt toevoegen of aanpassen ---------- */
const opTitelUit = (t) => { const s = String(t || "").replace(/\s+/g, " ").trim(); const z = (s.match(/^(.{6,80}?)[.!?](\s|$)/) || [])[1] || s; return z.length > 80 ? z.slice(0, 77).trim() + "…" : z; };
function opRuimtes(pid) { return [...new Set(Object.values(S.vaststellingen || {}).filter(v => v.project_id === pid).map(v => (v.ruimte || "").trim()).filter(Boolean).concat(Object.values(OPQ.items).filter(x => x.pid === pid).map(x => (x.row.ruimte || "").trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b, "nl")); }
function opPlanBox(pid, sel, pin, nr) {
  const pls = plansOf(pid); if (!pls.length) return `<div class="muted" style="font-size:12px">Nog geen grondplannen voor dit project — voeg ze toe in het tabblad Werf (paneel Plannen), één per verdieping.</div>`;
  return `<select id="op_plan" name="plan_id" style="max-width:360px"><option value="">— niet op een plan —</option>${opts(pls.map(x => [x.id, x.naam]), sel || "")}</select><div id="op_planbox" style="margin-top:8px"></div>`;
}
function opPlanWire(pid, getPin, setPin, nr) {
  const sel = $("#op_plan"); if (!sel) return; const box = $("#op_planbox");
  const teken = () => { const pl = S.werfplannen[sel.value]; if (!pl) { box.innerHTML = ""; return; } const pin = getPin();
    box.innerHTML = `<div class="muted" style="font-size:12px;margin-bottom:6px">Tik op het plan om de plaats aan te duiden${pin ? ` · <button type="button" class="btn ghost sm" data-pin-weg>Pin wissen</button>` : ""}</div><div class="plan-wrap" data-pinnable><img src="${esc(safeSrc(pl.url))}" alt="">${pin ? `<span class="pin mine" style="left:${pin.x * 100}%;top:${pin.y * 100}%">${esc(String(nr || "●"))}</span>` : ""}</div>`;
    box.querySelector("[data-pinnable]").onclick = (e) => { const r = box.querySelector("img").getBoundingClientRect(); setPin({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }); S.opPlan = sel.value; teken(); };
    const w = box.querySelector("[data-pin-weg]"); if (w) w.onclick = () => { setPin(null); teken(); }; };
  sel.addEventListener("change", () => { setPin(null); S.opPlan = sel.value; teken(); }); teken();
}
function opPuntForm(oid, vid, opt = {}) {
  const o = S.opleveringen[oid] || (vid && S.opleveringen[(S.vaststellingen[vid] || {}).oplevering_id]); if (!o) return;
  const v = vid ? S.vaststellingen[vid] : null; const p = S.projecten[o.project_id]; if (!p) return;
  const aanvulling = v ? (v.aanvulling || 0) : (opt.aanvulling ? opVolgendeAanv(o) : 0);
  if (v && (o.status !== "concept" && !(v.aanvulling && !opDoc(o.id, "aanvulling", v.aanvulling)))) return opOpvolgForm(v.id);
  if (!v && o.status !== "concept" && !aanvulling) return;
  const fotos = [...((v && v.fotos) || [])]; let nieuw = []; let pin = v && v.plan_id && v.plan_x != null ? { x: Number(v.plan_x), y: Number(v.plan_y) } : null;
  const ruimte = v ? v.ruimte || "" : S.opRuimte || ""; const planSel = v ? v.plan_id || "" : (S.opPlan && S.werfplannen[S.opPlan] && S.werfplannen[S.opPlan].project_id === p.id ? S.opPlan : "");
  openModal(v ? `Punt #${v.opl_nr} — ${opNaam(o)}` : aanvulling ? `Nagekomen punt — aanvulling ${aanvulling}` : `Punt toevoegen — ${opNaam(o)}`, `<div class="form-grid">
    <div class="field span2"><label for="op_ruimte">Ruimte</label><input id="op_ruimte" name="ruimte" list="op_ruimtes" value="${esc(ruimte)}" placeholder="bv. Keuken, badkamer 1e verdieping" autocomplete="off"><datalist id="op_ruimtes">${opRuimtes(p.id).map(r => `<option value="${esc(r)}">`).join("")}</datalist></div>
    <div class="field span2"><label>Foto</label><div class="actions"><label class="btn">📷 Foto nemen<input type="file" accept="image/*" capture="environment" hidden id="op_cam"></label><label class="btn">🖼️ Uit galerij<input type="file" accept="image/*" multiple hidden id="op_gal"></label></div><div class="vs-foto-edit" id="op_fotos" style="margin-top:8px"></div></div>
    <div class="field span2"><label for="op_oms">Wat moet er gebeuren?</label><textarea id="op_oms" name="omschrijving" rows="3" placeholder="bv. Kras in het werkblad naast de kookplaat — werkblad bijwerken of vervangen.">${esc(v ? v.omschrijving || "" : "")}</textarea></div>
    <div class="field span2"><label for="op_titel">Korte titel <span class="muted" style="font-weight:400">— leeg = de eerste zin</span></label><input id="op_titel" name="titel" value="${esc(v ? v.titel || "" : "")}" maxlength="160"></div>
    <div class="field"><label for="op_wie">Uitvoerder <span class="muted" style="font-weight:400">— kan later</span></label><select id="op_wie" name="wie">${vsWieOpts(p.id, v || {})}</select></div>
    <div class="field"><label for="op_dl">Streefdatum (hersteltermijn) <span class="muted" style="font-weight:400">— kan later</span></label><input id="op_dl" type="date" name="deadline" value="${esc(v ? v.deadline || "" : "")}"></div>
    <div class="field span2"><label>Plaats op het grondplan</label>${opPlanBox(p.id, planSel, pin, v && v.opl_nr)}</div>
    ${v ? "" : `<div class="field span2"><label class="chk"><input type="checkbox" name="volgende" ${S.opVolgendeUit ? "" : "checked"}> Na bewaren meteen een volgend punt (zelfde ruimte)</label></div>`}
    ${aanvulling ? `<div class="field span2"><p class="muted" style="font-size:12px;margin:0">Dit punt komt niet in het ondertekende PV maar in aanvulling ${aanvulling}. Zodra je die aanvulling opmaakt, ligt het vast en krijgt de klant ze per mail.</p></div>` : ""}
  </div>`, {
    wide: true, saveLabel: v ? "Bewaren" : "Bewaren",
    onDelete: v && (o.status === "concept" || (v.aanvulling && !opDoc(o.id, "aanvulling", v.aanvulling))) ? async () => { await dbDelete("vaststellingen", v.id); const paden = (v.fotos || []).map(f => f.path).filter(x => x && !x.includes("..")); if (paden.length) sb.storage.from("werf").remove(paden).catch(() => { }); toast("Punt verwijderd"); } : null,
    onSave: async (d) => {
      const oms = (d.omschrijving || "").trim(); const titel = (d.titel || "").trim() || opTitelUit(oms);
      if (!oms && !titel && !fotos.length && !nieuw.length) { toast("Neem een foto of schrijf wat er moet gebeuren."); return false; }
      const plan = $("#op_plan") ? { plan_id: d.plan_id || null, plan_x: d.plan_id && pin ? pin.x : null, plan_y: d.plan_id && pin ? pin.y : null } : {};
      const row = { titel: titel.slice(0, 160), omschrijving: oms.slice(0, 4000), ruimte: (d.ruimte || "").trim().slice(0, 120), ...wieSplit(d.wie), deadline: d.deadline || null, ...plan };
      S.opRuimte = row.ruimte; if (d.plan_id) S.opPlan = d.plan_id;
      if (!v) {
        S.opVolgendeUit = d.volgende !== "on";
        const id = crypto.randomUUID(); const t = Date.now();
        const it = { id, oid: o.id, pid: p.id, t, ingevoegd: false, fout: "", row: { ...row, project_id: p.id, oplevering_id: o.id, aanvulling, status: "open", prioriteit: "normaal", klant_zichtbaar: true, created_by: S.me.id },
          fotos: nieuw.map((f, i) => ({ k: t.toString(36) + "-" + i, blob: f, status: "wacht" })) };
        await opqZet(it); render(); opqSync();
        if (d.volgende === "on") setTimeout(() => opPuntForm(o.id, null, opt), 80); else toast("Punt bewaard op dit toestel" + (opOnline() ? " — wordt verstuurd" : " — wordt verstuurd zodra er verbinding is"));
        return;
      }
      if (!opOnline()) { toast("Een bestaand punt aanpassen kan enkel met verbinding.", 6000); return false; }
      const geupload = []; for (const f of nieuw) { try { geupload.push(await fotoUpload(p.id, v.id, f)); } catch (e) { toast("Foto niet opgeslagen: " + (e.message || e), 7000); return false; } }
      const weg = (v.fotos || []).filter(g => !fotos.some(h => h.path === g.path)).map(g => g.path);
      const patch = Object.fromEntries(Object.entries(row).filter(([k2, x]) => JSON.stringify(x ?? null) !== JSON.stringify(v[k2] ?? null)));
      if (geupload.length || weg.length) patch.fotos = [...fotos, ...geupload];
      if (Object.keys(patch).length) await dbUpdate("vaststellingen", v.id, patch);
      if (weg.length) sb.storage.from("werf").remove(weg.filter(x => x.startsWith(p.id + "/" + v.id + "/"))).catch(() => { });
      toast("Punt bewaard");
    },
  });
  const box = $("#op_fotos");
  const teken = () => { box.innerHTML = fotos.map((f, i) => `<span class="vs-foto-item"><img class="vs-thumb" src="${esc(safeSrc(f.url))}" alt=""><button type="button" class="vs-foto-x" data-rm="${i}" title="Verwijderen">✕</button></span>`).join("") + nieuw.map((f, i) => `<span class="vs-foto-item"><img class="vs-thumb" src="${URL.createObjectURL(f)}" alt=""><button type="button" class="vs-foto-x" data-rmn="${i}" title="Verwijderen">✕</button><span class="vs-new">nieuw</span></span>`).join("") || `<span class="muted" style="font-size:12px">Nog geen foto.</span>`;
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { fotos.splice(Number(b.dataset.rm), 1); teken(); }); box.querySelectorAll("[data-rmn]").forEach(b => b.onclick = () => { nieuw.splice(Number(b.dataset.rmn), 1); teken(); }); };
  teken();
  ["#op_cam", "#op_gal"].forEach(s => $(s).addEventListener("change", (e) => { nieuw = nieuw.concat([...e.target.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name))); e.target.value = ""; teken(); }));
  opPlanWire(p.id, () => pin, (x) => { pin = x; }, v && v.opl_nr);
  setTimeout(() => { const t = $(v || !ruimte ? "#op_ruimte" : "#op_oms"); if (t) t.focus(); }, 60);
}
/* opvolging van een punt uit een ondertekend document: enkel uitvoerder, streefdatum en het gesprek wijzigen nog */
function opOpvolgForm(vid) {
  const v = S.vaststellingen[vid]; if (!v) return; const o = S.opleveringen[v.oplevering_id]; const p = o && S.projecten[o.project_id]; if (!p) return;
  const k = opStKey(v);
  openModal(`Punt #${v.aanvulling ? "A" + v.aanvulling + "." : ""}${v.opl_nr} — ${opNaam(o)}`, `<div class="form-grid">
    <div class="field span2">${(v.fotos || []).length ? `<div class="vs-foto-edit">${v.fotos.map(f => vsThumb(f)).join("")}</div>` : ""}<p style="margin:8px 0 2px"><b>${esc(v.titel || "")}</b></p><p style="margin:0;white-space:pre-wrap">${esc(v.omschrijving || "")}</p>
      <p class="muted" style="font-size:12px;margin:6px 0 0">${esc(v.ruimte || "")}${v.plan_id && S.werfplannen[v.plan_id] ? " · 📍 " + esc(S.werfplannen[v.plan_id].naam) : ""} · ${opPill(v)} · ligt vast in ${v.aanvulling ? "aanvulling " + v.aanvulling : "het PV"} (omschrijving, ruimte en foto's)</p></div>
    <div class="field"><label for="op_wie">Uitvoerder</label><select id="op_wie" name="wie">${vsWieOpts(p.id, v)}</select></div>
    <div class="field"><label for="op_dl">Streefdatum</label><input id="op_dl" type="date" name="deadline" value="${esc(v.deadline || "")}"></div>
    ${(v.opgelost_fotos || []).length ? `<div class="field span2"><label>Foto's van de afwerking</label><div class="vs-foto-edit">${v.opgelost_fotos.map(f => vsThumb(f)).join("")}</div></div>` : ""}
    <div class="field span2"><label>Gesprek met de uitvoerder</label>${v.opmerking ? `<div style="white-space:pre-wrap;font-size:13px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface-2);max-height:180px;overflow:auto">${esc(v.opmerking)}</div>` : `<div class="muted" style="font-size:12px">Nog geen berichten.</div>`}
      <textarea name="reactie" rows="2" style="margin-top:6px" placeholder="Bericht aan de uitvoerder — komt in zijn portaal en per mail"></textarea></div>
    ${k === "af" ? `<div class="field span2"><p class="muted" style="font-size:12px;margin:0">Afgewerkt op ${opWanneer(v.afgesloten_op)}${v.afgesloten_door ? " door " + esc(userById(v.afgesloten_door).name) : ""}.</p></div>` : ""}
  </div>`, {
    wide: true,
    onSave: async (d) => {
      const patch = {}; const w = wieSplit(d.wie);
      if ((w.contact_id || null) !== (v.contact_id || null) || (w.assignee || null) !== (v.assignee || null)) Object.assign(patch, w);
      if ((d.deadline || null) !== (v.deadline || null)) patch.deadline = d.deadline || null;
      if (Object.keys(patch).length) await dbUpdate("vaststellingen", v.id, patch);
      if ((d.reactie || "").trim()) {
        const { data, error } = await sb.rpc("werfpunt_reactie", { p_id: v.id, p_tekst: d.reactie.trim() });
        if (error) { toast("Bericht niet bewaard: " + error.message, 7000); return false; }
        S.vaststellingen[v.id] = { ...S.vaststellingen[v.id], ...data }; render();
        if (driveReady()) driveCall("werfpuntreactie", { id: v.id }).then(j => toast(j && j.naar ? "Bericht gemaild naar " + j.naar : "Bericht bewaard", 6000)).catch(() => toast("Bericht bewaard (niet gemaild)", 6000));
      }
      if (patch.contact_id && S.contacten[patch.contact_id] && driveReady()) toast("Tip: mail de nieuwe uitvoerder zijn punten met 'Punten mailen naar aannemers'.", 6000);
    },
  });
}
/* afsluiten, terugzetten, gestart */
function opBeslisForm(vid, akkoord) {
  const v = S.vaststellingen[vid]; if (!v) return;
  openModal(akkoord ? `Punt #${v.opl_nr} afsluiten` : `Punt #${v.opl_nr} terugzetten`, `<div class="form-grid"><div class="field span2"><p style="margin:0"><b>${esc(v.titel || noteExcerpt(v.omschrijving, 80))}</b> · ${esc(v.ruimte || "")} · ${esc(opWie(v) || "geen uitvoerder")}</p>
      ${(v.opgelost_fotos || []).length ? `<div class="vs-foto-edit" style="margin-top:8px">${v.opgelost_fotos.slice(-4).map(f => vsThumb(f)).join("")}</div>` : ""}</div>
    <div class="field span2"><label for="op_opm">${akkoord ? "Opmerking (optioneel)" : "Wat is er nog niet in orde? (krijgt de uitvoerder)"}</label><textarea id="op_opm" name="opm" rows="3" ${akkoord ? "" : "required"}></textarea></div></div>`, {
    saveLabel: akkoord ? "Afsluiten (afgewerkt)" : "Terugzetten",
    onSave: async (d) => {
      const opm = (d.opm || "").trim(); if (!akkoord && opm.length < 3) { toast("Schrijf wat er nog moet gebeuren."); return false; }
      const { data, error } = await sb.rpc("opleverpunt_beslis", { p_id: vid, p_akkoord: akkoord, p_opmerking: opm });
      if (error) { toast("Niet gelukt: " + error.message, 7000); return false; }
      S.vaststellingen[vid] = { ...S.vaststellingen[vid], ...data }; render();
      if (!akkoord && driveReady()) driveCall("werfpuntreactie", { id: vid }).then(j => toast(j && j.naar ? "Teruggezet en gemaild naar " + j.naar : "Teruggezet" + (j && j.waarschuwing ? " · " + j.waarschuwing : ""), 6000)).catch(() => toast("Teruggezet (niet gemaild)", 6000));
      else toast(akkoord ? "Afgewerkt" : "Teruggezet");
    },
  });
}
async function opGestart(vid) {
  const { error } = await sb.rpc("opleverpunt_gestart", { p_id: vid });
  if (error) { toast("Niet gelukt: " + error.message, 6000); return; }
  const { data } = await sb.from("vaststellingen").select("*").eq("id", vid).single(); if (data) { S.vaststellingen[vid] = data; render(); } toast("In uitvoering");
}
/* logboek */
async function opLog(oid) {
  const o = S.opleveringen[oid]; if (!o) return;
  const { data, error } = await sb.from("oplevering_log").select("*").eq("oplevering_id", oid).order("op", { ascending: false }).limit(1000);
  if (error) { toast("Logboek niet geladen: " + error.message, 6000); return; }
  const rol = { bros: "BROS", klant: "klant", aannemer: "aannemer", arbeider: "arbeider", systeem: "systeem" };
  openModal(`Logboek ${opNaam(o)}`, `<p class="muted" style="font-size:12px;margin-top:0">Alles wat er met deze oplevering en haar punten gebeurde, met wie en wanneer. Het logboek kan niet gewijzigd worden.</p>
    <div class="tw" style="max-height:60vh;overflow:auto"><table class="t"><thead><tr><th>Wanneer</th><th>Wie</th><th>Wat</th></tr></thead><tbody>${(data || []).map(l => `<tr><td class="num" style="white-space:nowrap">${opWanneer(l.op)}</td><td>${esc(l.door_naam || "—")}<small class="muted" style="display:block">${esc(rol[l.door_rol] || l.door_rol)}</small></td><td><b>${esc(l.actie)}</b><small style="display:block">${esc(l.details)}</small></td></tr>`).join("") || `<tr><td colspan="3" class="muted">Nog niets.</td></tr>`}</tbody></table></div>`, { wide: true, saveLabel: "Sluiten", onSave: async () => { } });
}
/* vaste teksten (beheer) */
function opTekstenForm() {
  if (!isBeheer()) return; const T = opTeksten();
  openModal("Teksten van het proces-verbaal", `<div class="form-grid">
    <div class="field span2"><p class="muted" style="font-size:12px;margin:0">Deze teksten komen letterlijk in elk nieuw PV en worden bij het ondertekenen mee vastgelegd: een wijziging geldt enkel voor latere opleveringen. {termijn} = de termijn tot de definitieve oplevering van het project (tabblad Naservice). Laat ze nakijken door de advocaat van BROS.</p></div>
    ${Object.keys(OP_TEKST_LABEL).map(k => `<div class="field span2"><label for="opt_${k}">${esc(OP_TEKST_LABEL[k])}</label><textarea id="opt_${k}" name="${k}" rows="3">${esc(T[k] || "")}</textarea></div>`).join("")}
    <div class="field"><label for="opt_pct">Waarschuwing als de inhouding hoger is dan (% van het saldo)</label><input id="opt_pct" name="inhouding_max_pct" type="number" min="1" max="100" value="${esc(T.inhouding_max_pct)}"></div>
    <div class="field"><label class="chk" style="margin-top:22px"><input type="checkbox" name="concept" ${T.concept ? "checked" : ""}> Nog niet nagekeken door de advocaat</label></div>
  </div>`, {
    wide: true,
    onSave: async (d) => {
      const value = { ...Object.fromEntries(Object.keys(OP_TEKST_LABEL).map(k => [k, String(d[k] || "").trim() || OP_TEKST0[k]])), inhouding_max_pct: Math.max(1, Math.min(100, Number(d.inhouding_max_pct) || 10)), concept: d.concept === "on" };
      const { data, error } = await sb.from("instellingen").upsert({ key: "oplevering", value }).select().single();
      if (error) { toast("Niet bewaard: " + error.message, 6000); return false; }
      S.instellingen.oplevering = data; render(); toast("Teksten bewaard");
    },
  });
}
/* documenten openen en mailen */
async function opDocOpen(did) {
  const d = S.oplevering_documenten[did]; if (!d) return; const w = window.open("", "_blank");
  const { data, error } = await sb.storage.from("opleveringen").createSignedUrl(d.pad, 900);
  if (error || !data) { if (w) w.close(); toast("Pdf niet te openen: " + ((error && error.message) || "onbekend"), 6000); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
async function opMail(did, stil) {
  const d = S.oplevering_documenten[did]; if (!d) return null;
  if (!driveReady()) { if (!stil) toast("Niet gemaild: het Drive-script is niet ingesteld (Instellingen › Drive).", 7000); return null; }
  try {
    const j = await driveCall("opleveringmail", { soort: "document", id: did });
    const { data } = await sb.from("oplevering_documenten").select("*").eq("id", did).single(); if (data) { S.oplevering_documenten[did] = data; render(); }
    if (!stil || (j.naar || []).length) toast((j.naar || []).length ? `${d.soort === "aanvulling" ? "Aanvulling " + d.nr : OP_DOC[d.soort]} gemaild naar ${j.naar.join(", ")}` : "Niet gemaild: " + (j.waarschuwing || "geen e-mailadres bij de klant"), 8000);
    return j;
  } catch (e) { toast("Mailen mislukt: " + (e.message || e), 8000); return null; }
}
async function opAanMail(oid, stil) {
  if (!driveReady()) { if (!stil) toast("Niet gemaild: het Drive-script is niet ingesteld.", 6000); return; }
  try { const j = await driveCall("opleveringmail", { soort: "punten", id: oid }); toast((j.naar || []).length ? "Punten gemaild naar " + j.naar.join(", ") : "Geen aannemer met open punten en een e-mailadres.", 8000); }
  catch (e) { toast("Mailen mislukt: " + (e.message || e), 8000); }
}

/* ---------- ondertekenen: samenvatting, handtekeningen op het scherm ---------- */
function opPad(canvas) {
  const ctx = canvas.getContext("2d"); let tekent = false, n = 0, last = null;
  const ratio = Math.max(1, window.devicePixelRatio || 1); const r = canvas.getBoundingClientRect();
  canvas.width = Math.max(10, Math.round(r.width * ratio)); canvas.height = Math.max(10, Math.round(r.height * ratio)); ctx.scale(ratio, ratio);
  ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => { tekent = true; last = pos(e); try { canvas.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => { if (!tekent) return; const q = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(q.x, q.y); ctx.stroke(); last = q; n++; e.preventDefault(); });
  const stop = () => { tekent = false; }; canvas.addEventListener("pointerup", stop); canvas.addEventListener("pointercancel", stop); canvas.addEventListener("pointerleave", stop);
  return {
    leeg: () => n < 8,
    wis: () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); n = 0; },
    png: () => { const w = Math.min(600, canvas.width), h = Math.round(canvas.height * w / canvas.width); const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(canvas, 0, 0, w, h); return c.toDataURL("image/png"); },
  };
}
/** de teksten zoals ze in dit PV komen (bevroren bij het ondertekenen) */
function opTekstenVoor(o, p, wijze) {
  const T = opTeksten(); const t = { besluit: opTermijn(p, o.besluit === "uitgesteld" ? T.uitstel : o.besluit === "met" ? T.met : T.zonder), mandaat: T.mandaat };
  if (o.omvang === "deel") t.deel = T.deel; if (o.breyne && o.besluit !== "uitgesteld") t.breyne = T.breyne; if (o.betaling) t.betaling = T.betaling; if (wijze === "geweigerd") t.weigering = T.weigering;
  t.termijn = (p && p.oplevering_termijn_maanden) || 12; t.concept = !!T.concept; return t;
}
/** vingerafdruk van de inhoud (punten, besluit, betaling, teksten, wie tekent): de "documentcode" onderaan elke pagina */
async function opInhoudSha(o, punten, extra) {
  const inhoud = { o: o.id, project: o.project_id, nr: o.nr, datum: o.datum, uur: o.uur, omvang: o.omvang, omvang_tekst: o.omvang_tekst, besluit: o.besluit, uitstel: [o.uitstel_reden, o.nieuwe_datum], aanwezigen: o.aanwezigen, algemeen: o.algemeen, betaling: o.betaling, breyne: o.breyne,
    punten: punten.map(v => [v.id, v.opl_nr, v.aanvulling, v.titel, v.omschrijving, v.ruimte, opWie(v), v.deadline, (v.fotos || []).map(f => f.path), v.plan_id, v.plan_x, v.plan_y, v.status, v.afgesloten_op]), ...extra };
  return ovSha(new TextEncoder().encode(JSON.stringify(inhoud)));
}
function opTekenForm(oid) {
  const o = opO(oid); const p = o && S.projecten[o.project_id]; if (!o || !p || o.status !== "concept") return;
  const fout = opControle(o); if (fout.length) { toast(fout[0], 7000); return; }
  const ps = opPvPunten(oid); const T = opTekstenVoor(o, p, "scherm"); const b = o.betaling; const kl = opKlanten(p.id);
  const klantNaam = (o.aanwezigen || []).find(a => /opdrachtgever|klant|bouwheer|eigenaar/i.test(a.hoedanigheid || ""))?.naam || (kl[0] && (kl[0].contactpersoon || kl[0].naam)) || "";
  const metLogin = kl.some(c => c.user_id);
  openModal(`Samenvatting en ondertekenen — ${opNaam(o)}`, `<div class="op-sam">
      <div class="op-sam-kop"><b>${esc(p.adres ? [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ") : projName(p))}</b><span class="muted">${esc(p.nummer || "")} · ${fmtLong(o.datum)}${o.uur ? " · " + esc(o.uur) : ""} · ${o.omvang === "deel" ? "deeloplevering: " + esc(o.omvang_tekst) : "volledig project"}</span></div>
      <h3 style="margin:12px 0 4px">${esc(OP_BESLUIT[o.besluit])}</h3><p style="margin:0 0 6px;font-size:14px">${esc(T.besluit)}</p>${T.deel ? `<p style="margin:0 0 6px;font-size:13px">${esc(T.deel)}</p>` : ""}${T.breyne ? `<p style="margin:0 0 6px;font-size:13px">${esc(T.breyne)}</p>` : ""}
      ${o.besluit === "uitgesteld" ? `<p style="margin:0;font-size:14px">Reden: <b>${esc(o.uitstel_reden)}</b><br>Nieuwe datum: <b>${fmtLong(o.nieuwe_datum)}</b></p>` : ""}
      ${o.algemeen ? `<p style="margin:8px 0 0;font-size:13px;white-space:pre-wrap">${esc(o.algemeen)}</p>` : ""}
      ${ps.length ? `<h4 style="margin:14px 0 6px">${ps.length} punt${ps.length === 1 ? "" : "en"}</h4><div class="tw"><table class="t"><tbody>${ps.map(v => `<tr><td class="num" style="width:34px"><b>${v.opl_nr}</b></td><td>${esc(v.titel || noteExcerpt(v.omschrijving, 80))}<small class="muted" style="display:block">${esc(v.ruimte || "")}</small></td><td style="font-size:12px">${esc(opWie(v) || "uitvoerder volgt")}</td><td class="num" style="font-size:12px">${v.deadline ? "tegen " + fmt(v.deadline) : "termijn volgt"}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${b ? `<h4 style="margin:14px 0 6px">Betalingsafspraak</h4><p style="margin:0;font-size:14px">Saldo ${opEur(b.saldo)} incl. btw · inhouding ${opEur(b.inhouding)}${(b.punten || []).length ? " (punt " + b.punten.map(id => "#" + ((S.vaststellingen[id] || {}).opl_nr || "?")).join(", ") + ")" : ""} · direct te betalen ${opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0))}${b.vervaldag ? " tegen " + fmtLong(b.vervaldag) : ""}${b.rest ? `<br>Rest: ${esc(b.rest)}` : ""}</p><p class="muted" style="font-size:12px;margin:4px 0 0">${esc(T.betaling)}</p>` : ""}
    </div>
    <div class="form-grid" style="margin-top:14px">
      <div class="field span2"><label>Wie tekent voor de opdrachtgever?</label><div style="display:flex;gap:14px;flex-wrap:wrap">
        <label class="chk"><input type="radio" name="wijze" value="scherm" checked> De klant tekent hier op het scherm</label>
        <label class="chk"><input type="radio" name="wijze" value="portaal" ${metLogin ? "" : "disabled"}> Goedkeuring later in het klantenportaal${metLogin ? "" : " (niemand heeft een login)"}</label>
        <label class="chk"><input type="radio" name="wijze" value="geweigerd"> De klant weigert te tekenen</label></div></div>
      <div class="field" data-w="scherm geweigerd"><label for="op_kn">Naam opdrachtgever</label><input id="op_kn" name="k_naam" value="${esc(klantNaam)}"></div>
      <div class="field" data-w="scherm"><label for="op_kh">Hoedanigheid</label><input id="op_kh" name="k_hoed" value="opdrachtgever"></div>
      <div class="field span2" data-w="scherm"><label>Handtekening opdrachtgever <button type="button" class="btn ghost sm" data-wis="k">Wissen</button></label><canvas class="op-pad" id="op_pad_k"></canvas>
        <label class="chk" style="font-size:13px;margin-top:6px"><input type="checkbox" name="gelezen"> De opdrachtgever heeft deze samenvatting nagelezen</label><small class="muted">${esc(T.mandaat)}</small></div>
      <div class="field span2" data-w="geweigerd"><label for="op_rd">Waarom tekent de klant niet?</label><textarea id="op_rd" name="reden" rows="2"></textarea><small class="muted">${esc(opTeksten().weigering)}</small></div>
      <div class="field span2" data-w="portaal"><p class="muted" style="font-size:13px;margin:0">De klant krijgt het PV per mail en keurt het goed in het portaal met zijn naam (login, tijdstip en IP-adres worden vastgelegd). Tot dan is het project <b>niet</b> voorlopig opgeleverd.</p></div>
      <div class="field"><label for="op_bn">Naam (BROS)</label><input id="op_bn" name="b_naam" value="${esc(S.me.name || "")}"></div>
      <div class="field"><label for="op_bh">Hoedanigheid</label><input id="op_bh" name="b_hoed" value="${isBeheer() ? "zaakvoerder BROS" : "projectleider BROS"}"></div>
      <div class="field span2"><label>Handtekening BROS <button type="button" class="btn ghost sm" data-wis="b">Wissen</button></label><canvas class="op-pad" id="op_pad_b"></canvas></div>
      <div class="field span2"><p class="muted" style="font-size:12px;margin:0">Na het ondertekenen ligt het PV vast: het Planbord maakt een pdf met vingerafdruk (SHA-256), bewaart die in de map Oplevering en mailt ze meteen naar de klant. Datum en uur komen van de server.</p></div>
    </div>`, {
    wide: true, saveLabel: "Ondertekenen en PV maken",
    onSave: async (d) => {
      await (OP_KETTING[oid] || Promise.resolve());   // eerst alle wijzigingen op de server
      if (opControle(opO(oid)).length) { toast(opControle(opO(oid))[0], 7000); return false; }
      const wijze = d.wijze || "scherm"; const datum = todayIso;
      if (!(d.b_naam || "").trim() || !(d.b_hoed || "").trim() || padB.leeg()) { toast("BROS: vul naam en hoedanigheid in en teken."); return false; }
      let klant = null;
      if (wijze === "scherm") { if (!(d.k_naam || "").trim() || !(d.k_hoed || "").trim() || padK.leeg()) { toast("Opdrachtgever: vul naam en hoedanigheid in en laat tekenen."); return false; } if (d.gelezen !== "on") { toast("Vink aan dat de opdrachtgever de samenvatting nagelezen heeft."); return false; } klant = { naam: d.k_naam.trim(), hoedanigheid: d.k_hoed.trim(), datum, png: padK.png() }; }
      if (wijze === "geweigerd") { if ((d.reden || "").trim().length < 3) { toast("Noteer waarom de klant niet tekent."); return false; } klant = { naam: (d.k_naam || "").trim(), reden: d.reden.trim() }; }
      const bros = { naam: d.b_naam.trim(), hoedanigheid: d.b_hoed.trim(), datum, png: padB.png() };
      const teksten = opTekstenVoor(opO(oid), p, wijze);
      const sha = await opInhoudSha(opO(oid), opPvPunten(oid), { teksten, klant: klant && { naam: klant.naam, hoedanigheid: klant.hoedanigheid || "", reden: klant.reden || "" }, bros: { naam: bros.naam, hoedanigheid: bros.hoedanigheid }, wijze });
      const { data, error } = await sb.rpc("oplevering_ondertekenen", { p_id: oid, p_wijze: wijze, p_klant: klant, p_bros: bros, p_teksten: teksten, p_inhoud_sha: sha });
      if (error) { toast("Niet ondertekend: " + error.message, 9000); return false; }
      S.opleveringen[oid] = data; delete OP_LOKAAL[oid]; render();
      setTimeout(() => opPvMaken(oid), 50);
    },
  });
  const padK = opPad($("#op_pad_k")), padB = opPad($("#op_pad_b"));
  $("#mform").querySelectorAll("[data-wis]").forEach(x => x.onclick = () => (x.dataset.wis === "k" ? padK : padB).wis());
  const toon = () => { const w = ($("#mform").querySelector('[name="wijze"]:checked') || {}).value || "scherm"; $("#mform").querySelectorAll("[data-w]").forEach(el => { el.hidden = !el.dataset.w.split(" ").includes(w); }); };
  $("#mform").querySelectorAll('[name="wijze"]').forEach(x => x.addEventListener("change", toon)); toon();
}

/* ---------- de pdf (zelfde huisstijl als het werfverslag) ---------- */
async function opPdf(o, soort, opts = {}, progress = () => { }) {
  const p = S.projecten[o.project_id]; const jsPDF = await loadJsPdf(); const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, H = 297, M = 16, CW = W - 2 * M; let y = M; const logo = await logoData();
  const ink = [29, 29, 31], muted = [110, 110, 115], line = [220, 220, 224];
  const kleur = { open: [185, 58, 52], opgelost: [184, 114, 15], gecontroleerd: [46, 125, 79], vervallen: [134, 134, 139] };
  const clean = (s) => ovTxt(String(s == null ? "" : s).replace(/→/g, "->").replace(/•/g, "-"));
  const inst = ((S.instellingen || {}).portaal || {}).value || {};
  const adres = [p.adres, [p.postcode, p.gemeente].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const T = soort === "pv" || soort === "uitstel" ? (o.teksten || {}) : {};
  const titel = { pv: "Proces-verbaal van voorlopige oplevering", uitstel: "Proces-verbaal van uitstel van de voorlopige oplevering", aanvulling: `Aanvulling ${opts.nr} bij het proces-verbaal van voorlopige oplevering`, bevestiging: "Bevestiging van de afwerking van de opleverpunten" }[soort];
  const kort = { pv: "PV", uitstel: "PV van uitstel", aanvulling: "Aanvulling " + opts.nr, bevestiging: "Bevestiging" }[soort] + " " + opNaam(o);
  const code = String(opts.inhoudSha || o.inhoud_sha || "").slice(0, 12).toUpperCase();
  const header = () => { if (logo) doc.addImage(logo, "PNG", M, 10, 26, 7.8); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(clean(`${p.nummer ? p.nummer + " · " : ""}${p.adres || projName(p)} · ${kort}`), W - M, 15, { align: "right" }); doc.setDrawColor(...line); doc.line(M, 20, W - M, 20); y = 27; };
  const footer = () => { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...muted); doc.text(clean(`BROS · ${kort}`), M, H - 8); if (code) doc.text("Documentcode " + code, W / 2, H - 8, { align: "center" }); doc.text(`pagina ${i} van ${n}`, W - M, H - 8, { align: "right" }); } };
  const need = (h) => { if (y + h > H - 16) { doc.addPage(); header(); } };
  const text = (s, size, style = "normal", color = ink, width = CW, x = M, lh = 1.35) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); const lines = doc.splitTextToSize(clean(s), width); const h = lines.length * size * 0.3528 * lh; need(h); doc.text(lines, x, y + size * 0.3528 * 0.85); y += h; return h; };
  const kop = (s) => { need(30); y += 4; text(s, 12.5, "bold"); y += 1; };   // een titel nooit alleen onderaan een pagina
  const meta = (rows) => rows.filter(Boolean).forEach(([k, v]) => { doc.setFont("helvetica", "normal"); doc.setFontSize(10); const lines = doc.splitTextToSize(clean(v), CW - 40); need(Math.max(5, lines.length * 4.4)); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(clean(k).toUpperCase(), M, y + 3); doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...ink); doc.text(lines, M + 40, y + 3); y += Math.max(5.2, lines.length * 4.4 + 0.8); });
  const klantNamen = opKlanten(p.id).map(c => c.naam).filter(Boolean); const pvDoc = opPvDoc(o);
  header();
  doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(...ink); doc.splitTextToSize(clean(titel), CW).forEach(l => { doc.text(l, M, y + 6); y += 7.5; }); y += 2;
  text(`${opNaam(o)} · ${o.omvang === "deel" ? "deeloplevering" : "volledig project"} · rondgang van ${fmtLong(o.datum)}${o.uur ? " om " + o.uur : ""}`, 10.5, "normal", muted); y += 3;
  meta([["Opdrachtgever", klantNamen.length ? klantNamen.join(", ") : p.klant], ["Aannemer", [inst.bedrijf_naam || "BROS", inst.bedrijf_adres, inst.bedrijf_btw ? "btw " + inst.bedrijf_btw : ""].filter(Boolean).join(" · ")], ["Werf", adres || "—"], ["Project", [p.nummer, p.naam && p.naam !== p.klant ? p.naam : ""].filter(Boolean).join(" · ") || projName(p)],
    soort === "pv" || soort === "uitstel" ? ["Datum en uur", fmtLong(o.datum) + (o.uur ? " om " + o.uur : "")] : ["Datum", fmtLong(todayIso)],
    (soort === "pv" || soort === "uitstel") && (o.aanwezigen || []).length ? ["Aanwezig", o.aanwezigen.map(a => a.naam + (a.hoedanigheid ? " (" + a.hoedanigheid + ")" : "")).join(", ")] : null,
    ["Omvang", o.omvang === "deel" ? "Deeloplevering: " + (o.omvang_tekst || "") : "Volledig project"],
    soort !== "pv" && soort !== "uitstel" && pvDoc ? ["Bij", `Proces-verbaal ${opNaam(o)} van ${fmtLong(o.datum)} · documentcode ${String(o.inhoud_sha || "").slice(0, 12).toUpperCase()} · SHA-256 van de pdf ${pvDoc.sha256.slice(0, 16)}…`] : null]);
  const punt = async (v, toonStatus) => {
    const fotos = (v.fotos || []).slice(0, 3); const imgs = []; for (const f of fotos) { const r = await imgData(f.url, 700, 0.78); if (r) imgs.push(r); }
    const ph = imgs.length ? 36 : 0; const pw = imgs.length ? Math.min(52, (CW - 16 - (imgs.length - 1) * 3) / imgs.length) : 0;
    need(15 + ph);
    doc.setFillColor(...(toonStatus ? kleur[v.status] || kleur.open : [27, 30, 28])); doc.roundedRect(M, y + 0.5, 10, 6, 3, 3, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255); doc.text(String((v.aanvulling ? "A" + v.aanvulling + "." : "") + (v.opl_nr || "")), M + 5, y + 4.6, { align: "center" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...ink); doc.text(doc.splitTextToSize(clean(v.titel || noteExcerpt(v.omschrijving, 90) || "(zonder titel)"), CW - 16 - (toonStatus ? 28 : 0))[0], M + 13, y + 4.8);
    if (toonStatus) { doc.setFontSize(8); doc.setTextColor(...(kleur[v.status] || kleur.open)); doc.text(clean(OP_ST[opStKey(v)][0].toUpperCase()), W - M, y + 4.6, { align: "right" }); }
    y += 8;
    if (v.omschrijving && v.titel && v.omschrijving.trim() !== v.titel.trim()) text(v.omschrijving, 9.5, "normal", ink, CW - 13, M + 13);
    const m2 = [opWie(v) ? "Uitvoerder: " + opWie(v) : "Uitvoerder: wordt nog aangeduid", v.deadline ? "Hersteltermijn: uiterlijk " + fmtLong(v.deadline) : "Hersteltermijn: wordt nog afgesproken", v.plan_id && S.werfplannen[v.plan_id] && v.plan_x != null ? "Plan: " + S.werfplannen[v.plan_id].naam : "", toonStatus && v.afgesloten_op ? "Afgewerkt op " + fmtLong(lokDag(v.afgesloten_op)) : ""].filter(Boolean).join("   ·   ");
    text(m2, 8.5, "normal", muted, CW - 13, M + 13);
    if (imgs.length) { y += 1.5; need(ph + 2); imgs.forEach((im, i) => { const r = im.w / im.h; let w = pw, h = ph; if (w / h > r) w = h * r; else h = w / r; doc.addImage(im.data, "JPEG", M + 13 + i * (pw + 3), y, w, h); }); y += ph + 1.5; }
    y += 2; doc.setDrawColor(...line); doc.line(M, y, W - M, y); y += 3;
  };
  const puntenLijst = async (pts, toonStatus) => {
    const groepen = {}; pts.forEach(v => { const k = (v.ruimte || "").trim() || "Zonder ruimte"; (groepen[k] = groepen[k] || []).push(v); }); let i = 0;
    for (const k of Object.keys(groepen).sort((a, b) => (a === "Zonder ruimte") - (b === "Zonder ruimte") || a.localeCompare(b, "nl"))) {
      need(14); y += 2; doc.setFillColor(240, 240, 242); doc.roundedRect(M, y, CW, 7.5, 2, 2, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...ink); doc.text(clean(k), M + 3, y + 5.1); y += 10;
      for (const v of groepen[k].sort((a, b) => (a.aanvulling || 0) - (b.aanvulling || 0) || (a.opl_nr || 0) - (b.opl_nr || 0))) { progress(`Punt ${++i}/${pts.length}…`); await punt(v, toonStatus); }
    }
  };
  const plannen = async (pts) => {
    const pls = plansOf(p.id).filter(pl => pts.some(v => v.plan_id === pl.id && v.plan_x != null));
    for (const pl of pls) { progress(`Plan ${pl.naam}…`); const d = await planData(pl, pts.filter(v => v.plan_id === pl.id && v.plan_x != null).map(v => ({ ...v, nr: (v.aanvulling ? "A" : "") + v.opl_nr }))); if (!d) continue;
      doc.addPage(); header(); text("Plan · " + pl.naam, 13, "bold"); text("De nummers verwijzen naar de punten in dit document.", 9, "normal", muted); y += 3;
      const r = d.w / d.h; let w = CW, h = CW / r; const maxH = H - y - 14; if (h > maxH) { h = maxH; w = h * r; } doc.addImage(d.data, "JPEG", M + (CW - w) / 2, y, w, h); }
  };
  if (soort === "pv" || soort === "uitstel") {
    kop("Besluit: " + (OP_BESLUIT[o.besluit] || ""));
    text(T.besluit || "", 10, "normal"); y += 1;
    if (T.deel) { text(T.deel, 9.5, "normal"); y += 1; }
    if (T.breyne) { text(T.breyne, 9.5, "normal"); y += 1; }
    if (o.besluit === "uitgesteld") { y += 1; text("Reden van het uitstel: " + (o.uitstel_reden || ""), 10, "bold"); text("Nieuwe datum voor de oplevering: " + fmtLong(o.nieuwe_datum), 10, "bold"); }
    if (o.vorige_id && S.opleveringen[o.vorige_id]) { const v0 = S.opleveringen[o.vorige_id]; y += 1; text(`Vervolg op de uitgestelde oplevering ${opNaam(v0)} van ${fmtLong(v0.datum)}.`, 9.5, "italic", muted); }
    if (o.algemeen) { kop("Algemene opmerkingen"); text(o.algemeen, 10, "normal"); }
    const pts = opts.punten || [];
    if (pts.length) { kop(`Opmerkingen · ${pts.length} punt${pts.length === 1 ? "" : "en"}`); text("Elk punt wordt hersteld binnen de vermelde termijn. Wie het punt uitvoert, kan nog aangeduid of gewijzigd worden; de omschrijving hieronder ligt vast.", 8.5, "normal", muted); y += 2; await puntenLijst(pts, false); }
    else if (o.besluit !== "uitgesteld") { kop("Opmerkingen"); text("Geen.", 10, "normal"); }
    const b = o.betaling;
    if (b) {
      kop("Betalingsafspraak");
      const nrs = (b.punten || []).map(id => { const v = (opts.punten || []).find(x => x.id === id) || S.vaststellingen[id]; return v ? "#" + v.opl_nr : null; }).filter(Boolean);
      meta([["Saldo incl. btw", opEur(b.saldo)], ["Inhouding", opEur(b.inhouding) + (nrs.length ? " — gekoppeld aan punt " + nrs.join(", ") : "")], ["Direct te betalen", opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0)) + (b.vervaldag ? " uiterlijk op " + fmtLong(b.vervaldag) : "")], b.rest ? ["Voor de rest", b.rest] : null]);
      if (T.betaling) text(T.betaling, 9, "normal", muted);
    }
    // handtekeningen
    const k = o.klant_teken || {}, bt = o.bros_teken || {};
    need(78); kop("Handtekeningen"); const y0 = y, kol = (CW - 8) / 2;
    const blok = (x, wie, naam, hoed, datum, png, extra) => { y = y0; doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...muted); doc.text(clean(wie).toUpperCase(), x, y + 3); y += 6;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...ink); [["Naam", naam], ["Hoedanigheid", hoed], ["Datum", datum ? fmtLong(datum) : ""]].forEach(([a, c]) => { doc.setTextColor(...muted); doc.setFontSize(8.5); doc.text(a, x, y + 3); doc.setTextColor(...ink); doc.setFontSize(10); doc.text(doc.splitTextToSize(clean(c || "—"), kol - 26)[0], x + 26, y + 3); y += 5; });
      doc.setDrawColor(...line); doc.roundedRect(x, y + 1, kol, 26, 2, 2, "S");
      if (png) { try { doc.addImage(png, "PNG", x + 2, y + 2, Math.min(kol - 4, 70), 24); } catch (e) { } }
      else if (extra) { doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(clean(extra), kol - 6), x + 3, y + 6); }
      y += 29; return y; };
    const kWijze = k.wijze || (o.status === "ter_ondertekening" ? "portaal" : "");
    const y1 = blok(M, "Voor de opdrachtgever", kWijze === "portaal" ? "" : k.naam, kWijze === "scherm" ? k.hoedanigheid : kWijze === "geweigerd" ? "weigert te tekenen" : "", kWijze === "scherm" ? k.datum : "", kWijze === "scherm" ? k.png : null,
      kWijze === "portaal" ? "Goedkeuring op afstand: de opdrachtgever keurt dit document goed in het BROS-klantenportaal. Naam, login, tijdstip en IP-adres worden vastgelegd en per mail bevestigd." : kWijze === "geweigerd" ? "Niet getekend. Reden: " + (k.reden || "") : "");
    const y2 = blok(M + kol + 8, "Voor BROS", bt.naam, bt.hoedanigheid, bt.datum, bt.png, "");
    y = Math.max(y1, y2) + 2;
    if (kWijze === "geweigerd" && T.weigering) text(T.weigering, 9, "normal");
    if (T.mandaat && kWijze !== "geweigerd") text(T.mandaat, 8.5, "normal", muted);
    text(`${kWijze === "portaal" ? `Getekend door BROS op ${opWanneer(bt.op)}; de goedkeuring door de opdrachtgever wordt vastgelegd in het klantenportaal` : `Ondertekend op ${opWanneer(o.getekend_op || bt.op)}`} (tijdstip van de server van het BROS Planbord). Elke pagina draagt de documentcode hieronder; de vingerafdruk (SHA-256) van dit pdf-bestand staat in de mail aan de opdrachtgever en in het klantenportaal.`, 8, "normal", muted);
    await plannen(pts);
  } else if (soort === "aanvulling") {
    y += 2; text(`Na de voorlopige oplevering van ${fmtLong(o.datum)} (proces-verbaal ${opNaam(o)}) werden de volgende punten vastgesteld. Ze worden opgevolgd zoals de punten van het proces-verbaal. Deze aanvulling wijzigt het oorspronkelijke proces-verbaal niet.`, 10, "normal");
    kop(`Nagekomen punten · ${opts.punten.length}`); await puntenLijst(opts.punten, false);
    y += 2; text(`Opgemaakt door ${userById(S.me.id).name} (BROS) op ${opWanneer(new Date().toISOString())}.`, 9, "normal", muted);
    await plannen(opts.punten);
  } else {
    const aanv = opDocs(o.id).filter(d => d.soort === "aanvulling").map(d => d.nr).sort((a, b) => a - b);
    y += 2; text(`BROS bevestigt dat alle punten van het proces-verbaal van voorlopige oplevering ${opNaam(o)} van ${fmtLong(o.datum)}${aanv.length ? " en van aanvulling " + aanv.join(", ") : ""} afgewerkt zijn (of in overleg vervallen).`, 10.5, "normal");
    kop(`Punten · ${opts.punten.length}`); await puntenLijst(opts.punten, true);
    const b = o.betaling;
    if (b && Number(b.inhouding) > 0) {
      const nrs = (b.punten || []).map(id => S.vaststellingen[id] ? "#" + S.vaststellingen[id].opl_nr : null).filter(Boolean);
      kop("Inhouding");
      text(`De inhouding van ${opEur(b.inhouding)}${nrs.length ? ", gekoppeld aan punt " + nrs.join(", ") : ""}, wordt vrijgegeven en is betaalbaar volgens de oorspronkelijke afspraak${b.rest ? ": " + b.rest : "."}`, 10, "normal");
      text(`Oorspronkelijke afspraak in het proces-verbaal: saldo ${opEur(b.saldo)} incl. btw, waarvan ${opEur((Number(b.saldo) || 0) - (Number(b.inhouding) || 0))} direct te betalen${b.vervaldag ? " uiterlijk op " + fmtLong(b.vervaldag) : ""}.`, 9, "normal", muted);
    }
    if (o.omvang === "volledig") { y += 2; text(`De termijn tot de definitieve oplevering loopt verder zoals bepaald in het proces-verbaal (${(o.teksten || {}).termijn || p.oplevering_termijn_maanden || 12} maanden na de voorlopige oplevering).`, 9, "normal", muted); }
    y += 4; text(`Voor BROS: ${userById(S.me.id).name}, ${opWanneer(new Date().toISOString())}.`, 10, "bold");
  }
  footer();
  return doc.output("blob");
}
/* een document bewaren: opslag (privé) → databank (met SHA-256) → Drive-map Oplevering → mailen */
const OP_BEZIG = new Set();
async function opDocBewaar(o, soort, nr, blob, inhoudSha, punten) {
  const p = S.projecten[o.project_id]; const bytes = new Uint8Array(await blob.arrayBuffer()); const sha = await ovSha(bytes);
  const dag = todayIso; const naam = `${{ pv: "PV voorlopige oplevering", uitstel: "PV uitstel oplevering", aanvulling: "Aanvulling " + nr, bevestiging: "Bevestiging afwerking" }[soort]} ${opNaam(o)} ${dag}.pdf`;
  const pad = `${p.id}/${o.id}/${soort}${nr ? "-" + nr : ""}-${dag}-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}.pdf`;
  const up = await sb.storage.from("opleveringen").upload(pad, new Blob([bytes], { type: "application/pdf" }), { contentType: "application/pdf", upsert: false });
  if (up.error) throw up.error;
  const d = await dbInsert("oplevering_documenten", { oplevering_id: o.id, project_id: p.id, soort, nr: nr || 0, pad, sha256: sha, grootte: bytes.length, inhoud_sha: inhoudSha || "", punten: (punten || []).map(v => v.id) });
  if (p.drive_folder_id && driveReady()) {
    try { const j = await driveCall("put", { folderId: p.drive_folder_id, subpath: "Oplevering", name: naam, base64: ovB64(bytes), mime: "application/pdf" });
      if (j.file && j.file.id) await dbUpdate("oplevering_documenten", d.id, { drive_id: j.file.id, drive_url: j.file.url || null }); }
    catch (e) { toast("Pdf bewaard, maar niet in de Drive-map Oplevering gezet: " + (e.message || e), 8000); }
  }
  return S.oplevering_documenten[d.id] || d;
}
async function opPvMaken(oid) {
  const o = S.opleveringen[oid]; if (!o || o.status === "concept" || opPvDoc(o) || OP_BEZIG.has(oid)) return;
  OP_BEZIG.add(oid); loader.start("op.pv", "Proces-verbaal maken…", 25000);
  try {
    const pts = opPvPunten(oid); const soort = o.besluit === "uitgesteld" ? "uitstel" : "pv";
    const blob = await opPdf(o, soort, { punten: pts }, (m) => loader.step(m));
    loader.step("Pdf bewaren…"); const d = await opDocBewaar(o, soort, 0, blob, o.inhoud_sha, pts);
    loader.done("op.pv"); render(); toast("Proces-verbaal bewaard (SHA-256 " + d.sha256.slice(0, 12) + "…)", 6000);
    await opMail(d.id);
    if (o.besluit === "met" && o.status === "getekend") opAanMail(oid, true);
  } catch (e) { loader.fail(); toast("Het PV is ondertekend, maar de pdf is niet bewaard: " + (e.message || e) + ". Probeer opnieuw met 'PV-document maken'.", 12000); }
  finally { OP_BEZIG.delete(oid); render(); }
}
function opAanvulling(oid) {
  const o = S.opleveringen[oid]; if (!o) return; const nr = opVolgendeAanv(o); const pts = opPunten(oid).filter(v => v.aanvulling === nr);
  if (!pts.length) { toast("Geen nagekomen punten voor deze aanvulling."); return; }
  if (opqVan(oid).length) { toast("Wacht tot alle punten op de server staan."); return; }
  openModal(`Aanvulling ${nr} — ${opNaam(o)}`, `<p style="margin-top:0">${pts.length} nagekomen punt${pts.length === 1 ? "" : "en"}:</p><ul style="margin:0 0 10px;padding-left:18px">${pts.map(v => `<li>#${v.opl_nr} ${esc(v.titel || noteExcerpt(v.omschrijving, 80))} <span class="muted">· ${esc(v.ruimte || "")}</span></li>`).join("")}</ul>
    <p class="muted" style="font-size:13px">De aanvulling is een apart, gedateerd document bij het PV van ${fmtLong(o.datum)}. Het originele PV wijzigt niet. Na het opmaken liggen deze punten vast en krijgt de klant de aanvulling per mail.</p>`, {
    saveLabel: "Aanvulling opmaken en mailen",
    onSave: async () => {
      if (OP_BEZIG.has(oid)) return false; OP_BEZIG.add(oid); loader.start("op.aanv", "Aanvulling maken…", 15000);
      try {
        const sha = await opInhoudSha(o, pts, { aanvulling: nr });
        const blob = await opPdf(o, "aanvulling", { nr, punten: pts, inhoudSha: sha }, (m) => loader.step(m));
        const d = await opDocBewaar(o, "aanvulling", nr, blob, sha, pts); loader.done("op.aanv"); render();
        await opMail(d.id); opAanMail(oid, true);
      } catch (e) { loader.fail(); toast("Aanvulling niet bewaard: " + (e.message || e), 9000); return false; }
      finally { OP_BEZIG.delete(oid); }
    },
  });
}
function opBevestig(oid) {
  const o = S.opleveringen[oid]; if (!o) return; const b = o.betaling;
  openModal(`Bevestiging — ${opNaam(o)}`, `<p style="margin-top:0">Alle ${opPunten(oid).length} punten zijn afgewerkt of vervallen. De bevestiging verwijst naar het PV van ${fmtLong(o.datum)}, somt de punten op met hun afwerkdatum${b && Number(b.inhouding) > 0 ? ` en geeft de inhouding van <b>${opEur(b.inhouding)}</b> vrij volgens de oorspronkelijke afspraak (er komt een taak om ze te factureren — niets wordt automatisch gefactureerd)` : ""}.</p><p class="muted" style="font-size:13px">De klant krijgt de bevestiging per mail en in het portaal.</p>`, {
    saveLabel: "Bevestigen en mailen",
    onSave: async () => {
      const { data, error } = await sb.rpc("oplevering_bevestigen", { p_id: oid });
      if (error) { toast("Niet bevestigd: " + error.message, 8000); return false; }
      S.opleveringen[oid] = data; render(); setTimeout(() => opBevMaken(oid), 50);
    },
  });
}
async function opBevMaken(oid) {
  const o = S.opleveringen[oid]; if (!o || o.status !== "bevestigd" || opDoc(oid, "bevestiging") || OP_BEZIG.has(oid)) return;
  OP_BEZIG.add(oid); loader.start("op.bev", "Bevestiging maken…", 15000);
  try {
    const pts = opPunten(oid).filter(v => !v.aanvulling || opDoc(oid, "aanvulling", v.aanvulling));
    const sha = await opInhoudSha(o, pts, { bevestiging: o.bevestigd_op });
    const blob = await opPdf(o, "bevestiging", { punten: pts, inhoudSha: sha }, (m) => loader.step(m));
    const d = await opDocBewaar(o, "bevestiging", 0, blob, sha, pts); loader.done("op.bev"); render();
    await opMail(d.id);
  } catch (e) { loader.fail(); toast("Bevestigd, maar het document is niet bewaard: " + (e.message || e) + ". Probeer opnieuw met 'Bevestiging maken'.", 12000); }
  finally { OP_BEZIG.delete(oid); render(); }
}
/** melding in het tabblad Facturatie: vrij te geven inhouding (bevestigd) of een afspraak die nog loopt */
function opFactuurMelding(p) {
  if (!opKlaar()) return "";
  const l = opOf(p.id).filter(o => o.betaling && Number(o.betaling.inhouding) > 0 && (o.status === "getekend" || o.status === "bevestigd") && !opGeweigerd(o));
  if (!l.length) return "";
  return `<div class="notice" style="margin-bottom:16px">${l.map(o => o.status === "bevestigd" ? `<div><b>Inhouding ${opEur(o.betaling.inhouding)} vrij te geven</b> — oplevering ${opNaam(o)} is bevestigd op ${fmtLong(lokDag(o.bevestigd_op))}. Factureer ze volgens de afspraak${o.betaling.rest ? ": " + esc(o.betaling.rest) : ""}.</div>` : `<div>Oplevering ${opNaam(o)}: inhouding van ${opEur(o.betaling.inhouding)} tot alle gekoppelde punten afgewerkt zijn (direct te betalen: ${opEur((Number(o.betaling.saldo) || 0) - (Number(o.betaling.inhouding) || 0))}${o.betaling.vervaldag ? " tegen " + fmtLong(o.betaling.vervaldag) : ""}).</div>`).join("")}</div>`;
}
function opAct(d, el, e) {
  if (!/^op-/.test(d.act || "")) return false;
  if (e && el && el.tagName === "A") e.preventDefault();
  const a = d.act;
  if (a === "op-kies") { S.opSel = d.id; render(); return true; }
  if (a === "op-nieuw") { opNieuw(d.pid, d.vorige || null); return true; }
  if (a === "op-weg") { opWeg(d.id); return true; }
  if (a === "op-agenda") { opAgenda(d.id); return true; }
  if (a === "op-punt-nieuw") { opPuntForm(d.id, null, { aanvulling: d.aanv === "1" }); return true; }
  if (a === "op-punt") { const ft = e && e.target && e.target.closest && e.target.closest("[data-foto]"); if (ft) { fotoLightbox(ft.dataset.foto); return true; } opPuntForm(null, d.id); return true; }
  if (a === "op-wacht-weg") { if (confirm("Dit punt (en zijn foto's) niet bewaren?")) opqWeg(d.id).then(() => render()); return true; }
  if (a === "op-sync") { OPQ.fout = ""; Object.values(OPQ.items).forEach(it => it.fotos.forEach(f => { if (f.status === "mislukt") f.status = "wacht"; })); opqSync(); return true; }
  if (a === "op-saldo") { const o = opO(d.id); if (o && o.betaling) opBewaar(o.id, { betaling: { ...o.betaling, saldo: Math.round(Number(d.v) * 100) / 100, bron: "facturatie" } }); return true; }
  if (a === "op-teken") { opTekenForm(d.id); return true; }
  if (a === "op-af") { opBeslisForm(d.id, true); return true; }
  if (a === "op-terug") { opBeslisForm(d.id, false); return true; }
  if (a === "op-start") { opGestart(d.id); return true; }
  if (a === "op-log") { opLog(d.id); return true; }
  if (a === "op-teksten") { opTekstenForm(); return true; }
  if (a === "op-doc") { opDocOpen(d.id); return true; }
  if (a === "op-mail") { opMail(d.id); return true; }
  if (a === "op-aanmail") { opAanMail(d.id); return true; }
  if (a === "op-aanvulling") { opAanvulling(d.id); return true; }
  if (a === "op-bevestig") { opBevestig(d.id); return true; }
  if (a === "op-pv-maken") { opPvMaken(d.id); return true; }
  if (a === "op-bev-maken") { opBevMaken(d.id); return true; }
  return false;
}
