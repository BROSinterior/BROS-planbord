/* =====================================================================
   BROS — commissie in het portaal (v1.91, script 079). Gedeeld door het klanten- en het aannemersportaal.
   De aanbrenger ziet enkel zijn eigen cijfers per project (views mijn_commissies en mijn_commissie_betalingen):
   voorzien, gefactureerd aan de klant, verdiend (naargelang de klant betaalt), uitbetaald en nog te goed.
   Geen posten, prijzen of marges.
   ===================================================================== */
window.CMP = (function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const eur = (n) => Number(n || 0).toLocaleString("nl-BE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const datum = (d) => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "";
  const STATUS = { offerte: "In offerte", lopend: "In uitvoering", on_hold: "Even on hold", voorlopig: "Voorlopig opgeleverd", afgerond: "Opgeleverd", verloren: "Niet doorgegaan" };
  const n2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const tegoed = (c) => Math.max(0, n2(n2(c.verschuldigd) - n2(c.uitbetaald)));
  function kaart(c, bs) {
    const tot = Math.max(Number(c.totaal) || 0, 0.01), verd = Math.min(1, Math.max(0, (Number(c.verschuldigd) || 0) / tot)), uit = Math.min(verd, Math.max(0, (Number(c.uitbetaald) || 0) / tot));
    const titel = esc(c.klant || "Project") + (c.naam && c.naam !== c.klant ? " · " + esc(c.naam) : "");
    const wat = c.soort === "pct" ? `${Number(c.waarde).toLocaleString("nl-BE", { maximumFractionDigits: 2 })} % van de klantprijs` : `vast bedrag van ${eur(c.waarde)}`;
    const mijn = bs.filter((b) => b.commissie_id === c.id).sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
    const cel = (k, v, s, kl) => `<div class="cmp-cel"><span class="muted">${k}</span><b${kl ? ` style="color:${kl}"` : ""}>${eur(v)}</b>${s ? `<small class="muted">${s}</small>` : ""}</div>`;
    return `<div class="panel cmp-kaart" style="margin-bottom:16px"><div class="panel-head"><div><h2>${titel}</h2><div class="muted" style="font-size:13px">${[esc(c.nummer), esc(c.gemeente), esc(STATUS[c.status] || "")].filter(Boolean).join(" · ")}</div></div><span class="cmp-wat">Jouw commissie: ${wat}</span></div>
      <div class="panel-body">
        <div class="cmp-balk" role="img" aria-label="${Math.round(verd * 100)} % verdiend"><span style="width:${uit * 100}%;background:var(--ok)"></span><span style="width:${(verd - uit) * 100}%;background:var(--warn)"></span></div>
        <div class="cmp-cijfers">
          ${cel("Voorzien", c.totaal, "volgens de huidige meetstaat")}
          ${cel("Gefactureerd", c.gefact, "aan de klant")}
          ${cel("Verdiend", c.verschuldigd, "naargelang de klant betaalt")}
          ${cel("Uitbetaald", c.uitbetaald, mijn.length ? mijn.length + " betaling" + (mijn.length === 1 ? "" : "en") : "nog niets")}
          ${cel("Nog te goed", tegoed(c), "", tegoed(c) > 0.005 ? "var(--warn)" : "var(--ok)")}</div>
        ${mijn.length ? `<ul class="cmp-lijst">${mijn.map((b) => `<li><span>${datum(b.datum)}${b.omschrijving ? ` · ${esc(b.omschrijving)}` : ""}</span><span class="num">${eur(b.bedrag)}</span></li>`).join("")}</ul>` : ""}
      </div></div>`;
  }
  /** de volledige pagina */
  function html(cs, bs) {
    cs = (cs || []).slice().sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || ""))); bs = bs || [];
    const som = (f) => cs.reduce((t, c) => t + (Number(f(c)) || 0), 0);
    return `<h1 style="margin-bottom:6px">Je commissie</h1><p class="muted" style="margin-bottom:16px">Per project dat je bij BROS aanbracht: wat er voorzien is, wat de klant al gefactureerd kreeg en wat je daarvan verdiend hebt. Je commissie is verdiend naargelang de klant zijn facturen betaalt; het voorziene bedrag kan nog wijzigen door meer- of minwerk. Bedragen excl. btw.</p>
      ${cs.length > 1 ? `<div class="kpis"><div class="kpi"><div class="k">Voorzien</div><div class="v num">${eur(som((c) => c.totaal))}</div></div><div class="kpi"><div class="k">Verdiend</div><div class="v num">${eur(som((c) => c.verschuldigd))}</div></div><div class="kpi"><div class="k">Uitbetaald</div><div class="v num">${eur(som((c) => c.uitbetaald))}</div></div><div class="kpi"><div class="k">Nog te goed</div><div class="v num">${eur(som(tegoed))}</div></div></div>` : ""}
      ${cs.map((c) => kaart(c, bs)).join("") || `<div class="panel"><div class="empty"><b>Nog geen commissie</b>Zodra BROS een commissie voor jou vastlegt, verschijnt ze hier.</div></div>`}`;
  }
  /** knop in de kopbalk */
  const knop = (cs, aan) => (cs || []).length ? `<button class="btn sm ${aan ? "primary" : ""}" data-act="commissie" title="Je commissie per project">Commissie</button>` : "";
  const CSS = `.cmp-wat{font-size:13px;font-weight:600;white-space:nowrap}.cmp-balk{display:flex;height:10px;border-radius:5px;background:var(--surface-2,#eee);overflow:hidden;margin:2px 0 14px}.cmp-balk span{display:block;height:100%}
    .cmp-cijfers{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}.cmp-cel{display:flex;flex-direction:column;gap:2px}.cmp-cel>span{font-size:12px}.cmp-cel b{font-size:18px;font-variant-numeric:tabular-nums}.cmp-cel small{font-size:12px}
    .cmp-lijst{list-style:none;margin:14px 0 0;padding:0;font-size:13px;border-top:1px solid var(--line)}.cmp-lijst li{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--line)}
    @media (max-width:600px){.cmp-wat{white-space:normal}}`;
  try { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); } catch (e) { }
  return { html, knop, tegoed };
})();
