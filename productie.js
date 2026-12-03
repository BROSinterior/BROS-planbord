/* =====================================================================
   BROS Planbord — productietekeningen ter goedkeuring aan de klant (1.84, script 073)
   - Tabblad Ontwerp › Productie: de pdf's uit de projectmap Plannen/PRODUCTIETEKENINGEN (ook submappen zoals "Def";
     niet de map "Goedgekeurd"). Vink tekeningen aan en leg ze voor: per tekening één goedkeuring (goedkeuringen,
     soort 'productie') met een vaste kopie van de pdf in de private opslag 'overeenkomsten' en zijn vingerafdruk (SHA-256).
   - De klant keurt in het portaal (Akkoord) elke tekening goed met zijn naam en "Akkoord voor productie" (geen opmerkingen).
   - Na het akkoord maakt het Planbord de goedgekeurde tekening (pdf + akkoordpagina) in Plannen/PRODUCTIETEKENINGEN/Goedgekeurd,
     deelt ze met de gekozen aannemer(s) in het aannemersportaal en het Drive-script mailt ze (zoals goedgekeurd meerwerk).
   Gebruikt: gkAan* en mwDelen/mwMail (facturatie.js), pbClaim/ovSha/ovB64/ovTxt/ovOpen (kp-beheer.js).
   ===================================================================== */
const ptKlaar = () => schemaV() >= 73 && !!S.goedkeuring_aannemers;
const PT_MAP = /productietekening/i, PT_GOED = /(^|\/)goedgekeurd(\/|$)/i;
const ptIsPdf = (d) => /pdf/i.test(d.mime || "") || /\.pdf$/i.test(d.naam || "");
const ptDocs = (pid) => Object.values(S.documenten || {}).filter(d => d.project_id === pid && PT_MAP.test(d.pad || "") && !PT_GOED.test(d.pad || "") && ptIsPdf(d))
  .sort((a, b) => (a.pad || "").localeCompare(b.pad || "") || (a.naam || "").localeCompare(b.naam || "", "nl", { numeric: true }));
const ptOf = (pid) => Object.values(S.goedkeuringen || {}).filter(g => g.project_id === pid && g.soort === "productie").sort((a, b) => (b.voorgelegd_op || "").localeCompare(a.voorgelegd_op || ""));
const ptVanDoc = (pid, docId) => ptOf(pid).find(g => g.document_id === docId) || null;
const ptTitel = (naam) => String(naam || "").replace(/\.pdf$/i, "").trim();
const ptTeller = (pid) => ptKlaar() ? ptOf(pid).filter(g => g.status === "open").length : 0;
const PT_ST = { open: ["Wacht op de klant", "st-offerte"], akkoord: ["Goedgekeurd", "done"], ingetrokken: ["Ingetrokken", "kl"], geannuleerd: ["Geannuleerd", "late"], geweigerd: ["Niet akkoord", "late"] };
const ptVerlopen = (g) => g.status === "open" && g.geldig_tot && g.geldig_tot < todayIso;
const ptPill = (g) => { const [l, c] = ptVerlopen(g) ? ["Termijn verstreken", "late"] : PT_ST[g.status] || [g.status, "kl"]; return `<span class="pill ${c}">${esc(l)}</span>`; };
/** de basismap (bv. "Plannen/PRODUCTIETEKENINGEN") van een document: tot en met de map met "productietekening" in de naam */
const ptBasis = (pad) => { const d = String(pad || "").split("/"); const i = d.findIndex(x => PT_MAP.test(x)); return i >= 0 ? d.slice(0, i + 1).join("/") : "Plannen/PRODUCTIETEKENINGEN"; };
const ptSubmap = (pad) => { const d = String(pad || "").split("/"); const i = d.findIndex(x => PT_MAP.test(x)); return i >= 0 ? d.slice(i + 1).join(" › ") : ""; };
/** mag dit document (opnieuw) voorgelegd worden? niet als er een open voorstel is, of een akkoord op een versie die sindsdien niet wijzigde */
function ptKan(pid, d) {
  const g = ptVanDoc(pid, d.id); if (!g) return true;
  if (g.status === "open" && !ptVerlopen(g)) return false;
  if (g.status === "akkoord") return !!(d.gewijzigd && g.voorgelegd_op && d.gewijzigd > g.voorgelegd_op);   // een nieuwere versie op Drive
  return true;
}
function vProductie(p) {
  if (!ptKlaar()) return `<div class="panel"><div class="empty"><b>Productietekeningen</b>Voer eerst databasescript 073 uit (Supabase › SQL Editor).</div></div>`;
  const docs = ptDocs(p.id), gs = ptOf(p.id); const sel = S.ptSel = S.ptSel instanceof Set ? S.ptSel : new Set();
  [...sel].forEach(id => { const d = S.documenten[id]; if (!d || d.project_id !== p.id || !ptKan(p.id, d)) sel.delete(id); });
  const klanten = contactsOf(p.id).filter(x => ["bouwheer", "contactpersoon"].includes(x.rol) && x.c.user_id);
  const wanneer = (x) => x ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" }) : "";
  const docRij = (d) => { const g = ptVanDoc(p.id, d.id); const kan = ptKan(p.id, d); const nieuwer = g && g.status === "akkoord" && kan;
    return `<tr><td style="width:30px"><input type="checkbox" data-act="pt-sel" data-id="${d.id}" ${sel.has(d.id) ? "checked" : ""} ${kan ? "" : "disabled"} aria-label="Selecteren"></td>
      <td><a href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener"><b>${esc(d.naam)}</b></a>${ptSubmap(d.pad) ? `<small class="muted" style="display:block">${esc(ptSubmap(d.pad))}</small>` : ""}</td>
      <td class="num">${d.gewijzigd ? fmtLong(String(d.gewijzigd).slice(0, 10)) : "—"}</td>
      <td>${g ? ptPill(g) + (nieuwer ? `<small style="display:block;color:var(--warn)">nieuwere versie op Drive — opnieuw voor te leggen</small>` : g.status === "akkoord" ? `<small class="muted" style="display:block">${esc(g.beslist_naam)} · ${wanneer(g.beslist_op)}</small>` : "") : `<span class="muted">Nog niet voorgelegd</span>`}</td></tr>`; };
  const gRij = (g) => `<tr><td><a href="#" data-act="pt-open" data-id="${g.id}"><b>${esc(g.titel || ptTitel(g.bestand_naam))}</b></a><small class="muted" style="display:block">📄 ${esc(g.bestand_naam || "pdf")} · <span class="num" title="SHA-256-vingerafdruk van de voorgelegde versie">${esc((g.bestand_sha256 || "").slice(0, 10))}…</span></small>${typeof gkAanKort === "function" ? gkAanKort(g) : ""}</td>
      <td class="num">${fmtLong((g.voorgelegd_op || "").slice(0, 10))}${g.geldig_tot ? `<small class="muted ${ptVerlopen(g) ? "late" : ""}" style="display:block">vóór ${fmtLong(g.geldig_tot)}</small>` : ""}</td>
      <td>${ptPill(g)}${g.status === "akkoord" ? `<small class="muted" style="display:block">${esc(g.beslist_naam)} · ${wanneer(g.beslist_op)}</small>` : ""}${g.status === "geannuleerd" && g.annuleer_reden ? `<small class="muted" style="display:block">${esc(g.annuleer_reden.slice(0, 120))}</small>` : ""}</td>
      <td class="r" style="white-space:nowrap"><button class="btn ghost sm" data-act="pt-details" data-id="${g.id}">Details</button>${g.status === "open" ? `<button class="btn ghost sm danger" data-act="pt-weg" data-id="${g.id}">Intrekken</button>` : ""}${g.status === "akkoord" && isBeheer() ? `<button class="btn ghost sm danger" data-act="pt-annuleer" data-id="${g.id}" title="Het akkoord ongedaan maken, bv. omdat een nieuwe versie de tekening vervangt. De klant en de aannemers die ze al kregen, krijgen een mail.">Annuleren</button>` : ""}</td></tr>`;
  return `<div class="panel" style="margin-bottom:16px"><div class="panel-head"><div><h3>Productietekeningen</h3><div class="muted" style="font-size:12px;margin-top:2px">Pdf's uit de projectmap <b>Plannen/PRODUCTIETEKENINGEN</b>. Vink aan wat de klant moet goedkeuren: per tekening één akkoord ("Akkoord voor productie") in het klantenportaal. Daarna krijgt de aannemer de goedgekeurde tekening per mail en in zijn portaal.
      ${klanten.length ? `Voor: ${klanten.map(x => esc(x.c.naam)).join(", ")}.` : `<span style="color:var(--warn)">Nog niemand van dit project heeft portaaltoegang (Dossier › Contacten).</span>`}</div></div>
      <div class="actions">${p.drive_folder_id ? `<button class="btn sm ghost" data-act="drive-list" data-pid="${p.id}" title="De bestanden van de projectmap opnieuw ophalen">↻ Bestanden vernieuwen</button>` : ""}<button class="btn sm primary" data-act="pt-voorleggen" data-pid="${p.id}" id="pt_knop" ${sel.size ? "" : "disabled"}>Voorleggen aan de klant${sel.size ? ` (${sel.size})` : ""}</button></div></div>
    ${docs.length ? `<div class="tw"><table class="t"><thead><tr><th></th><th>Tekening</th><th>Gewijzigd</th><th>Status</th></tr></thead><tbody>${docs.map(docRij).join("")}</tbody></table></div>`
      : `<div class="empty"><b>Geen productietekeningen gevonden</b>${p.drive_folder_id ? "Zet de pdf's in de projectmap onder Plannen/PRODUCTIETEKENINGEN en klik op ‘Bestanden vernieuwen’." : "Koppel eerst de projectmap op Drive (Dossier)."}</div>`}</div>
    ${gs.length ? `<div class="panel"><div class="panel-head"><div><h3>Voorgelegd aan de klant</h3><div class="muted" style="font-size:12px;margin-top:2px">De klant keurt precies de voorgelegde versie goed (vaste kopie met vingerafdruk). Klik op een tekening om die versie te openen.</div></div></div>
      <div class="tw"><table class="t"><thead><tr><th>Tekening</th><th>Voorgelegd</th><th>Status</th><th></th></tr></thead><tbody>${gs.map(gRij).join("")}</tbody></table></div></div>` : ""}`;
}
/* ---------- voorleggen ---------- */
function ptForm(pid) {
  const p = S.projecten[pid]; if (!p) return;
  const docs = [...(S.ptSel || [])].map(id => S.documenten[id]).filter(d => d && d.project_id === pid && ptKan(pid, d));
  if (!docs.length) { toast("Vink eerst een of meer tekeningen aan."); return; }
  const klanten = contactsOf(pid).filter(x => ["bouwheer", "contactpersoon"].includes(x.rol) && x.c.user_id);
  openModal(docs.length === 1 ? "Productietekening voorleggen" : `${docs.length} productietekeningen voorleggen`, `<div class="form-grid">
    <div class="field span2"><label>Titel per tekening (ziet de klant)</label>${docs.map(d => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input name="t_${d.id}" value="${esc(ptTitel(d.naam))}" required style="flex:1"><small class="muted" style="white-space:nowrap">${esc(d.naam)}</small></div>`).join("")}</div>
    <div class="field"><label for="pt_tot">Graag goedkeuren vóór</label><input id="pt_tot" name="geldig_tot" type="date" value="${addDays(todayIso, 7)}"></div>
    <div class="field"><label>Klant</label><div style="font-size:13px;padding-top:6px">${klanten.length ? klanten.map(x => esc(x.c.naam)).join(", ") : `<span style="color:var(--crit)">Niemand met portaaltoegang</span>`}</div></div>
    <div class="field span2"><label for="pt_toel">Toelichting voor de klant (optioneel)</label><textarea id="pt_toel" name="toelichting" rows="2" placeholder="bv. Kijk vooral de maten van de dressing en de kleur van de fronten na."></textarea></div>
    ${gkAanBlok(pid, [], true, "Na het akkoord van de klant krijgen zij de goedgekeurde tekening (met de goedkeuring op de laatste pagina) per mail en in het aannemersportaal. Een aannemer die nog niet op het project staat, wordt eraan gekoppeld als aannemer.")}
    <div class="field span2"><p class="muted" style="font-size:12px;margin:0">Het Planbord bewaart van elke tekening een vaste kopie met zijn vingerafdruk (SHA-256): de klant keurt precies die versie goed. De klant krijgt één mail.</p></div>
  </div>`, { wide: true, saveLabel: "Voorleggen", onSave: async (d) => ptVoorleggen(pid, docs, d) });
  gkAanBlokInit(pid);
  // de aannemers met lot 12 (binnenschrijnwerk) staan al aangevinkt
  const schrijn = new Set(Object.values(S.project_contacten || {}).filter(x => x.project_id === pid && (x.loten || []).map(Number).includes(12)).map(x => x.contact_id));
  document.querySelectorAll('#gk_aan_list input[name="gk_aan"]').forEach(i => { if (schrijn.has(i.value)) i.checked = true; });
}
async function ptVoorleggen(pid, docs, d) {
  const f = $("#mform");
  const klanten = contactsOf(pid).filter(x => ["bouwheer", "contactpersoon"].includes(x.rol) && x.c.user_id);
  if (!klanten.length) { toast("Niemand van dit project heeft portaaltoegang: geef eerst de klant toegang (Dossier › Contacten).", 7000); return false; }
  const k = gkAanKeuze(); if (k.fout) { toast(k.fout, 6000); return false; }
  if (!k.ids.length && !k.nieuw) { toast("Vink de aannemer (schrijnwerker) aan die de tekening na het akkoord moet krijgen."); return false; }
  const titels = Object.fromEntries(docs.map(x => [x.id, (f.querySelector(`[name="t_${x.id}"]`)?.value || "").trim() || ptTitel(x.naam)]));
  loader.start("pt.nieuw", docs.length === 1 ? "Tekening ophalen…" : `Tekeningen ophalen (0/${docs.length})…`, 15000 * docs.length);
  const ok = [], fout = [], al = [];
  try {
    const aan = await gkAanKoppel(pid, k);
    for (let n = 0; n < docs.length; n++) {
      const doc = docs[n]; if (docs.length > 1) loader.step(`Tekeningen ophalen (${n + 1}/${docs.length})…`);
      const gid = crypto.randomUUID(); const path = `${pid}/${gid}.pdf`; let g = null, opgeladen = false;
      try {
        const j = await driveCall("bestand", { id: doc.id, token: S.session?.access_token || "" });
        if (!j.ok || !j.b64) throw new Error(j.error || "pdf niet gelezen");
        if (j.mime && j.mime !== "application/pdf") throw new Error("dit is geen pdf");
        const bin = atob(j.b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new Error("geen geldige pdf");
        const sha = await ovSha(bytes);
        if (ptOf(pid).some(x => x.document_id === doc.id && x.bestand_sha256 === sha && (x.status === "akkoord" || (x.status === "open" && !ptVerlopen(x))))) { al.push(doc.naam); continue; }
        const up = await sb.storage.from("overeenkomsten").upload(path, new Blob([bytes], { type: "application/pdf" }), { contentType: "application/pdf", upsert: false });
        if (up.error) throw up.error; opgeladen = true;
        g = await dbInsert("goedkeuringen", { id: gid, project_id: pid, soort: "productie", titel: titels[doc.id], toelichting: (d.toelichting || "").trim(), geldig_tot: d.geldig_tot || null, status: "open", posten: [],
          totaal_excl: 0, btw: 0, totaal_incl: 0, voorgelegd_door: S.me.id, document_id: doc.id, bestand_path: path, bestand_naam: doc.naam, bestand_sha256: sha, bestand_grootte: bytes.length, aannemers: aan });
        await gkAanRijen(g.id, aan);
        ok.push(g.id); S.ptSel.delete(doc.id);
      } catch (e) {   // alles of niets per tekening: geen open voorstel zonder vaste kopie, geen losse kopie in de opslag
        if (g && g.id) { await sb.from("goedkeuringen").delete().eq("id", g.id); delete S.goedkeuringen[g.id]; }
        if (opgeladen) await sb.storage.from("overeenkomsten").remove([path]).catch(() => { });
        fout.push(doc.naam + ": " + (e.message || e));
      }
    }
    loader.done("pt.nieuw"); render();
  } catch (e) { loader.fail(); toast("Niet voorgelegd: " + (e.message || e), 8000); return false; }
  const extra = (fout.length ? ` — niet gelukt: ${fout.join("; ")}` : "") + (al.length ? ` — al voorgelegd (zelfde versie): ${al.join(", ")}` : "");
  if (!ok.length) { toast("Niets voorgelegd" + extra, 9000); return !fout.length ? undefined : false; }
  if (driveReady()) driveCall("productiemail", { ids: ok, soort: "voorgelegd", token: S.session?.access_token || "" })
    .then(j => toast(`${ok.length === 1 ? "Tekening" : ok.length + " tekeningen"} voorgelegd — mail naar ${(j.naar || []).join(", ") || "niemand (geen portaaltoegang?)"}${extra}`, 8000))
    .catch(e => toast("Voorgelegd, maar mailen mislukte: " + e.message + extra, 9000));
  else toast(`Voorgelegd (niet gemaild: Drive-script niet ingesteld)${extra}`, 8000);
}
/* ---------- details, intrekken, annuleren ---------- */
function ptDetails(gid) {
  const g = S.goedkeuringen[gid]; if (!g) return; const maker = S.profiles[g.voorgelegd_door];
  const wanneer = (x) => x ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels" }) : "—";
  openModal("Productietekening — " + (g.titel || ptTitel(g.bestand_naam)), `<div class="form-grid">
    <div class="field span2"><p style="margin:0">Tekening: <a href="#" data-act="pt-open" data-id="${g.id}"><b>${esc(g.bestand_naam)}</b></a> (${Math.round((g.bestand_grootte || 0) / 1024)} kB) · ${ptPill(g)}<br>
      <span class="muted" style="font-size:12px">Voorgelegd door ${esc(maker ? maker.name : "BROS")} op ${wanneer(g.voorgelegd_op)}${g.geldig_tot ? " · graag vóór " + fmtLong(g.geldig_tot) : ""}<br>SHA-256: <span class="num">${esc(g.bestand_sha256)}</span></span></p></div>
    ${g.status === "akkoord" || g.status === "geannuleerd" ? `<div class="field span2"><label>Akkoord van de klant</label><div class="tw"><table class="t"><tbody>
      <tr><td class="muted">Naam (getypt)</td><td>${esc(g.beslist_naam)}</td></tr><tr><td class="muted">Login</td><td>${esc(g.beslist_email)}</td></tr><tr><td class="muted">Tijdstip</td><td class="num">${wanneer(g.beslist_op)}</td></tr>
      <tr><td class="muted">IP-adres</td><td class="num">${esc(g.beslist_ip || "—")}</td></tr><tr><td class="muted">Browser</td><td style="font-size:12px">${esc((g.beslist_agent || "—").slice(0, 160))}</td></tr></tbody></table></div>
      ${g.status === "geannuleerd" ? `<p style="margin:8px 0 0"><b>Geannuleerd</b> op ${wanneer(g.geannuleerd_op)}${g.annuleer_reden ? ": " + esc(g.annuleer_reden) : ""}</p>` : ""}</div>` : ""}
    ${typeof gkAanSectie === "function" ? gkAanSectie(g) : ""}
  </div>`, { wide: true, saveLabel: "Sluiten", onSave: async () => { } });
}
async function ptIntrekken(gid) {
  const g = S.goedkeuringen[gid]; if (!g || g.status !== "open" || !confirm(`"${g.titel}" intrekken? De klant kan deze tekening dan niet meer goedkeuren.`)) return;
  try { await dbUpdate("goedkeuringen", gid, { status: "ingetrokken" }); toast("Ingetrokken"); } catch (e) { }
}
function ptAnnuleerForm(gid) {
  const g = S.goedkeuringen[gid]; if (!g || g.status !== "akkoord" || !isBeheer()) return;
  const gemeld = gkAanOf(gid).filter(a => a.gemeld_op).map(a => S.contacten[a.contact_id]?.naam).filter(Boolean);
  openModal("Goedgekeurde tekening annuleren", `<div class="form-grid">
    <div class="field span2"><p style="margin:0">Je annuleert het akkoord voor productie van <b>${esc(g.titel)}</b>. Het akkoord van de klant blijft bewaard als historiek. De klant${gemeld.length ? ` en ${esc(gemeld.join(", "))} (die de tekening al kreeg${gemeld.length === 1 ? "" : "en"})` : ""} krijg${gemeld.length ? "en" : "t"} een mail dat deze versie niet meer geldt.</p></div>
    <div class="field span2"><label for="pt_reden">Waarom? (ziet de klant en de aannemer)</label><textarea id="pt_reden" name="reden" rows="3" required placeholder="bv. Vervangen door versie R2 met de aangepaste dressing."></textarea></div></div>`, {
    saveLabel: "Annuleren", onSave: async (d) => {
      const reden = (d.reden || "").trim(); if (reden.length < 3) { toast("Schrijf kort waarom."); return false; }
      const { data, error } = await sb.rpc("goedkeuring_annuleer", { p_id: gid, p_reden: reden });
      if (error) { toast("Niet geannuleerd: " + error.message, 7000); return false; }
      if (data && data.id) S.goedkeuringen[data.id] = data; render();
      if (driveReady()) driveCall("productiemail", { ids: [gid], soort: "geannuleerd", token: S.session?.access_token || "" }).then(j => toast("Geannuleerd — mail naar " + ((j.naar || []).join(", ") || "niemand"), 8000)).catch(e => toast("Geannuleerd, maar mailen mislukte: " + e.message, 8000));
      else toast("Geannuleerd (niet gemaild: Drive-script niet ingesteld).");
    } });
}
/* ---------- goedgekeurde tekening: de vaste kopie + akkoordpagina → Drive (…/Goedgekeurd), delen met en mailen naar de aannemer(s) ---------- */
const PT_BEZIG = new Set();
async function ptBevestiging(gid, stil) {
  const g = S.goedkeuringen[gid]; const p = g && S.projecten[g.project_id];
  if (!g || !p || g.soort !== "productie" || g.status !== "akkoord" || g.bevestiging_drive_id || PT_BEZIG.has(gid)) return;
  if (!(g.aannemers || []).length) { if (!stil) toast("Koppel eerst een aannemer aan deze tekening."); return; }
  if (!p.drive_folder_id || !driveReady()) { if (!stil) toast("Geen projectmap op Drive gekoppeld (of Drive-script niet ingesteld)."); return; }
  PT_BEZIG.add(gid);
  if (!(await pbClaim("goedkeuringen", gid, "bevestiging_op", "bevestiging_drive_id", 10))) { PT_BEZIG.delete(gid); if (!stil) toast("De goedgekeurde tekening wordt al gemaakt (door een ander Planbord)."); return; }
  if (!stil) loader.start("pt.bev", "Goedgekeurde tekening maken…", 20000);
  try {
    const dl = await sb.storage.from("overeenkomsten").download(g.bestand_path); if (dl.error) throw dl.error;
    const bytes = new Uint8Array(await dl.data.arrayBuffer());
    if (await ovSha(bytes) !== g.bestand_sha256) throw new Error("De bewaarde pdf komt niet overeen met de goedgekeurde versie (vingerafdruk).");
    if (typeof laadModule === "function") await laadModule("teken");
    const PDFLib = typeof tkLaadPdfLib === "function" ? await tkLaadPdfLib() : window.PDFLib; if (!PDFLib) throw new Error("pdf-lib niet geladen");
    const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), vet = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold), mono = await doc.embedFont(PDFLib.StandardFonts.Courier);
    const blz = doc.getPageCount(); let pg = doc.addPage([595.28, 841.89]); let y = 790; const m = 56; const grijs = PDFLib.rgb(0.42, 0.44, 0.43);
    const regel = (t, o = {}) => {   // lange tekst loopt door op de volgende regel (binnen de marges)
      const f = o.font || font, sz = o.size || 10, x = o.x || m, br = 595.28 - m - x; const lijnen = []; let ln = "";
      ovTxt(t).slice(0, o.max || 600).split(/\s+/).filter(Boolean).forEach(w => { const pr = ln ? ln + " " + w : w; if (f.widthOfTextAtSize(pr, sz) <= br || !ln) ln = pr; else { lijnen.push(ln); ln = w; } }); if (ln) lijnen.push(ln);
      lijnen.forEach((l, i) => { pg.drawText(l, { x, y, size: sz, font: f, color: o.color }); y -= i < lijnen.length - 1 ? sz + 3 : (o.na || 15); });
    };
    const wanneer = (x) => x && !isNaN(new Date(x)) ? new Date(x).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "medium" }) : "onbekend";
    const maker = S.profiles[g.voorgelegd_door];
    regel("BROS", { font: vet, size: 16, na: 26 }); regel("Akkoord voor productie", { font: vet, size: 18, na: 28 });
    regel("Tekening: " + (g.titel || ptTitel(g.bestand_naam)), { font: vet, size: 11, na: 17 });
    // bestemd voor de aannemer → het werfadres i.p.v. de klantnaam (zoals 1.83); zonder adres de klantnaam
    regel("Project: " + ((p.adres || "").trim() ? [p.nummer, [p.adres.trim(), p.gemeente].filter(Boolean).join(", ")] : [p.nummer, p.klant, p.naam && p.naam !== p.klant ? p.naam : ""]).filter(Boolean).join(" - "));
    regel("Bestand: " + g.bestand_naam + " (" + blz + " blz.)");
    regel("Voorgelegd door " + (maker ? maker.name : "BROS") + (g.voorgelegd_op ? " op " + wanneer(g.voorgelegd_op) : ""), { na: 22 });
    regel("Controlecode van de goedgekeurde tekening (SHA-256):", { color: grijs, size: 9, na: 13 });
    regel(g.bestand_sha256, { font: mono, size: 8.5, na: 28 });
    regel("Goedgekeurd door de klant", { font: vet, size: 12, na: 18 });
    regel("Naam zoals getypt: " + (g.beslist_naam || "-"), { x: m + 14 });
    regel("Login (e-mail): " + (g.beslist_email || "-"), { x: m + 14 });
    regel("Akkoord gegeven op: " + wanneer(g.beslist_op), { x: m + 14 });
    regel("IP-adres: " + (g.beslist_ip || "niet geregistreerd"), { x: m + 14 });
    regel("Browser: " + (g.beslist_agent || "niet geregistreerd"), { x: m + 14, size: 8, color: grijs, na: 13, max: 300 });
    regel("Goedgekeurd met de knop 'Akkoord voor productie' in het BROS-klantenportaal, na aanmelden met de persoonlijke login.", { x: m + 14, size: 8.5, color: grijs, na: 24 });
    const aan = (g.aannemers || []).map(id => S.contacten[id]).filter(Boolean);
    regel("Bestemd voor (productie)", { font: vet, size: 12, na: 18 });
    aan.slice(0, 12).forEach(c => regel("- " + c.naam + (c.bedrijf && c.bedrijf !== c.naam ? " (" + c.bedrijf + ")" : "") + (c.email ? " - " + c.email : ""), { x: m + 14 }));
    y = Math.min(y - 10, 110);
    regel("Deze pagina hoort bij de voorgaande tekening. De controlecode hierboven identificeert de goedgekeurde versie:", { size: 8.5, color: grijs, na: 12 });
    regel("elke wijziging aan de tekening geeft een andere code. Gemaakt door het BROS Planbord op " + wanneer(new Date().toISOString()) + ".", { size: 8.5, color: grijs, na: 12 });
    const uit = await doc.save(); const sha = await ovSha(uit); const datum = new Date().toLocaleDateString("nl-BE").replace(/\//g, "-");
    const naam = `${(g.titel || ptTitel(g.bestand_naam) || "Productietekening").replace(/[\\/:*?"<>|]/g, "-").slice(0, 110)} - goedgekeurd ${datum}.pdf`;
    const bron = g.document_id && S.documenten[g.document_id]; const subpath = ptBasis(bron ? bron.pad : "") + "/Goedgekeurd";
    if (!stil) loader.step("Bewaren in " + subpath + "…");
    const j = await driveCall("put", { folderId: p.drive_folder_id, subpath, name: naam, base64: ovB64(uit), mime: "application/pdf" });
    const fl = j.file; if (!fl || !fl.id) throw new Error("Drive gaf geen bestand terug.");
    // meteen als klaar markeren (Drive-id): ook als hierna iets mislukt, komt er geen tweede pdf
    await dbUpdate("goedkeuringen", gid, { bevestiging_drive_id: fl.id, bevestiging_op: new Date().toISOString(), bevestiging_sha: sha });
    const { data, error } = await sb.from("documenten").upsert([{ project_id: p.id, drive_id: fl.id, naam: fl.name, pad: fl.path || subpath, url: fl.url, mime: "application/pdf", grootte: fl.size || null, gewijzigd: fl.updated || null, gesynct_op: new Date().toISOString() }], { onConflict: "project_id,drive_id" }).select();
    if (error) throw error; const d = data[0]; S.documenten[d.id] = d;
    await dbUpdate("goedkeuringen", gid, { bevestiging_document: d.id });
    await mwDelen(S.goedkeuringen[gid], d.id);
    if (!stil) loader.done("pt.bev");
    await mwMail(gid, stil);
  } catch (e) {
    await sb.from("goedkeuringen").update({ bevestiging_op: null }).eq("id", gid).is("bevestiging_drive_id", null);
    if (!stil) { loader.fail(); toast("Goedgekeurde tekening niet gemaakt: " + (e.message || e), 8000); } else console.warn("Productietekening", gid, e);
  } finally { PT_BEZIG.delete(gid); }
}
function ptAct(d, el, e) {
  if (d.act === "pt-sel") {
    const s = S.ptSel = S.ptSel instanceof Set ? S.ptSel : new Set(); if (el.checked) s.add(d.id); else s.delete(d.id);
    const k = $("#pt_knop"); if (k) { k.disabled = !s.size; k.textContent = "Voorleggen aan de klant" + (s.size ? ` (${s.size})` : ""); }
    return true;
  }
  if (d.act === "pt-voorleggen") { ptForm(d.pid); return true; }
  if (d.act === "pt-open") { if (e) e.preventDefault(); ovOpen(d.id); return true; }
  if (d.act === "pt-details") { ptDetails(d.id); return true; }
  if (d.act === "pt-weg") { ptIntrekken(d.id); return true; }
  if (d.act === "pt-annuleer") { ptAnnuleerForm(d.id); return true; }
  return false;
}
