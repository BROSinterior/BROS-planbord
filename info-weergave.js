/* =====================================================================
   BROS — projectinfo: gedeelde weergave (v1.80)
   Werfadres met een knop naar Google Maps (en route), klant en contactpersonen met een tik-om-te-bellen (tel:)
   en een tik-om-te-mailen (mailto:). Gebruikt door het Planbord (tabblad Info), het aannemersportaal en het werkportaal.
   INFO.kaart({ klant, adres, postcode, gemeente, contact, gsm1, gsm2, email1, email2, contacten: [...], lead_naam, lead_email, aannemers: [...] })
   ===================================================================== */
(function () {
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const telNr = (t) => { let x = String(t || "").replace(/[^\d+]/g, ""); if (x.startsWith("00")) x = "+" + x.slice(2); return x; };
  const adresTekst = (o) => [o.adres, [o.postcode, o.gemeente].filter(Boolean).join(" ")].filter(x => String(x || "").trim()).join(", ");
  const maps = (a) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
  const route = (a) => "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(a);
  const tel = (t, lbl) => telNr(t).length >= 6 ? `<a class="if-knop" href="tel:${e(telNr(t))}"><span aria-hidden="true">☎</span> ${e(lbl || t)}</a>` : "";
  const mail = (m) => /@/.test(String(m || "")) ? `<a class="if-knop" href="mailto:${e(String(m).trim())}"><span aria-hidden="true">✉</span> ${e(String(m).trim())}</a>` : "";
  const ROL = { bouwheer: "Bouwheer", contactpersoon: "Contactpersoon", aannemer: "Aannemer", leverancier: "Leverancier", architect: "Architect", studiebureau: "Studiebureau", andere: "Andere" };
  function persoon(c) {
    const knoppen = [tel(c.gsm), tel(c.tel), mail(c.email), mail(c.email2)].filter(Boolean).join("");
    return `<div class="if-persoon"><div><b>${e(c.naam || "")}</b>${c.bedrijf && c.bedrijf !== c.naam ? ` <span class="if-sub">· ${e(c.bedrijf)}</span>` : ""}${c.contactpersoon && c.contactpersoon !== c.naam ? ` <span class="if-sub">· ${e(c.contactpersoon)}</span>` : ""}
      ${c.rol ? `<span class="if-rol">${e(ROL[c.rol] || c.rol)}${c.extra ? " · " + e(c.extra) : ""}</span>` : ""}</div>
      ${knoppen ? `<div class="if-knoppen">${knoppen}</div>` : `<div class="if-sub">geen telefoon of e-mail gekend</div>`}</div>`;
  }
  function kaart(o) {
    stijl(); o = o || {};
    const adr = adresTekst(o);
    const proj = (o.contact || o.gsm1 || o.gsm2 || o.email1 || o.email2) ? [{ naam: o.contact || o.klant || "Klant", gsm: o.gsm1, tel: o.gsm2, email: o.email1, email2: o.email2, rol: "", extra: "" }] : [];
    const cs = (o.contacten || []).concat(proj.filter(p => !(o.contacten || []).some(c => (c.gsm && telNr(c.gsm) === telNr(p.gsm)) || (c.email && p.email && c.email.toLowerCase() === String(p.email).toLowerCase()))));
    return `<div class="if-grid">
      <div class="if-blok if-adres"><div class="if-kop">Werfadres</div>${adr ? `<div class="if-adrestekst">${e(adr)}</div>
        <div class="if-knoppen"><a class="if-knop if-hoofd" href="${maps(adr)}" target="_blank" rel="noopener"><span aria-hidden="true">⌖</span> Open in Google Maps</a><a class="if-knop" href="${route(adr)}" target="_blank" rel="noopener"><span aria-hidden="true">➜</span> Route</a></div>` : `<div class="if-sub">Nog geen adres ingevuld.</div>`}</div>
      <div class="if-blok"><div class="if-kop">Klant${o.klant ? " · " + e(o.klant) : ""}</div>${cs.length ? cs.map(persoon).join("") : `<div class="if-sub">Nog geen contactgegevens.</div>`}</div>
      ${(o.aannemers || []).length ? `<div class="if-blok"><div class="if-kop">Aannemers en leveranciers</div>${o.aannemers.map(persoon).join("")}</div>` : ""}
      ${o.lead_naam ? `<div class="if-blok"><div class="if-kop">Aanspreekpunt bij BROS</div>${persoon({ naam: o.lead_naam, email: o.lead_email, gsm: o.lead_gsm })}</div>` : ""}
    </div>`;
  }
  const CSS = `
.if-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}
.if-blok{border:1px solid var(--line);border-radius:16px;padding:16px 18px;background:var(--surface);box-shadow:var(--card)}
.if-kop{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin-bottom:10px}
.if-adrestekst{font-size:19px;font-weight:600;line-height:1.35;margin-bottom:12px}
.if-persoon{padding:10px 0;border-top:1px solid var(--line)}.if-persoon:first-of-type{border-top:0;padding-top:0}
.if-sub{color:var(--muted);font-size:13px}.if-rol{display:inline-block;margin-left:6px;font-size:11px;font-weight:600;padding:1px 7px;border-radius:99px;background:var(--surface-2);color:var(--muted)}
.if-knoppen{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.if-knop{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;border:1px solid var(--line-2,var(--line));text-decoration:none;color:var(--ink);font-size:14px;font-weight:500;background:var(--surface);min-height:40px}
.if-knop:hover{background:var(--surface-2)}.if-knop span{font-size:15px}
.if-hoofd{background:var(--ink);color:var(--surface);border-color:var(--ink)}.if-hoofd:hover{background:var(--ink);opacity:.9}
@media (max-width:560px){.if-knop{flex:1 1 auto;justify-content:center}}`;
  function stijl() { if (document.getElementById("if-stijl")) return; const s = document.createElement("style"); s.id = "if-stijl"; s.textContent = CSS; document.head.appendChild(s); }
  window.INFO = { kaart, adresTekst, maps, route, telNr, tel, mail };
})();
