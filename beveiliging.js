/* =====================================================================
   BROS Planbord — beveiliging in de browser (v2.2). Als eerste geladen in het Planbord en in elk portaal.
   - Tegen clickjacking: een pagina van het Planbord toont zich nooit in een frame van een andere site.
   - rndId(): echte willekeur (crypto) voor bestandsnamen in de opslag, onraadbaar.
   - Geen inline JavaScript meer (de Content-Security-Policy in de HTML verbiedt het): data-herlaad="1" herlaadt de
     pagina, data-stop="1" houdt een klik binnen dat element (vroeger onclick="event.stopPropagation()").
   - Wat de Content-Security-Policy tegenhoudt, staat in window.__csp en in de console (en de tests kijken mee).
   ===================================================================== */
(function () {
  try {
    if (window.top !== window.self) {
      let zelfde = false; try { zelfde = window.top.location.origin === window.location.origin; } catch (e) { zelfde = false; }
      if (!zelfde) { document.documentElement.style.display = "none"; try { window.top.location = window.location.href; } catch (e) { } }
    }
  } catch (e) { }
  window.rndId = function () {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ""); } catch (e) { }
    const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
  };
  window.addEventListener("click", function (e) {
    const t = e.target; if (!t || !t.closest) return;
    const st = t.closest("[data-stop]"); if (st) st.addEventListener("click", function (x) { x.stopPropagation(); }, { once: true });
    if (t.closest("[data-herlaad]")) { e.preventDefault(); location.reload(); }
  }, true);
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", function (e) {
    const m = (e.violatedDirective || e.effectiveDirective || "?") + " " + (e.blockedURI || ""); window.__csp.push(m);
    try { console.warn("Beveiliging (CSP) blokkeerde: " + m); } catch (x) { }
  });
})();
