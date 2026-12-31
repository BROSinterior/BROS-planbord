/* =====================================================================
   BROS Planbord — tweestapsverificatie (MFA) voor het team (v2.2, script 090)
   - Een teamlid stelt het in onder zijn naam › Tweestapsverificatie: een authenticator-app (Wachtwoorden van Apple,
     Google Authenticator, 1Password …) scant de QR-code en geeft elke 30 seconden een code van 6 cijfers.
   - Wie het ingesteld heeft, geeft na het wachtwoord altijd ook de code in (mfaPoort, vóór het laden van de gegevens).
   - Beheer zet het verplicht voor het hele team (Instellingen › Tweestapsverificatie). Vanaf dan:
       · wie het nog niet heeft, moet het meteen instellen;
       · de databank geeft het team enkel nog gegevens met een login die de code ingaf (is_intern/is_beheer + aal2);
       · het Drive-script weigert teamacties zonder code.
     Aanzetten kan enkel wie zelf al met code ingelogd is (geen buitensluiten).
   - Klanten, aannemers en arbeiders loggen in zoals voorheen.
   Geladen vóór app.js; app.js roept mfaPoort aan in start(); wacht.js toont het in het accountmenu.
   ===================================================================== */
const MFA = { bezig: false };
const mfaTeam = (rol) => rol === "beheer" || rol === "medewerker";
async function mfaStand() {
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  const { data: f } = await sb.auth.mfa.listFactors();
  const totp = ((f && (f.all || f.totp)) || []).filter(x => x.factor_type === "totp");
  return { nu: aal && aal.currentLevel, volgende: aal && aal.nextLevel, actief: totp.filter(x => x.status === "verified"), half: totp.filter(x => x.status !== "verified") };
}
/** vóór het laden: code vragen of (als het verplicht is) laten instellen. true = verder laden. */
async function mfaPoort() {
  try {
    if (!sb.auth.mfa) return true;
    const st = await mfaStand();
    if (st.actief.length && st.nu !== "aal2") { mfaScherm("code", st); return false; }
    if (!st.actief.length) {
      const uid = S.session && S.session.user && S.session.user.id; if (!uid) return true;
      const [{ data: prof }, { data: verplicht }] = await Promise.all([sb.from("profiles").select("role").eq("id", uid).maybeSingle(), sb.rpc("mfa_verplicht")]);
      if (verplicht === true && prof && mfaTeam(prof.role)) { mfaScherm("instellen", st, true); return false; }
    }
    return true;
  } catch (e) { console.warn("MFA:", e); return true; }
}
function mfaKaart(binnen) { return `<div class="login"><div class="card"><div class="brand" style="margin-bottom:14px"><span class="mark">BROS</span><span class="name">Planbord</span></div>${binnen}</div></div>`; }
function mfaScherm(soort, st, verplicht) {
  const app = $("#app"); if (typeof loader === "object" && loader.done) try { loader.done("app.load"); } catch (e) { }
  if (soort === "code") {
    app.innerHTML = mfaKaart(`<h1>Code van je authenticator</h1><p>Open je authenticator-app (bv. Wachtwoorden van Apple) en geef de code van 6 cijfers voor het BROS Planbord in.</p>
      <form id="mfaForm"><div class="field"><label for="mfa_code">Code</label><input id="mfa_code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus placeholder="123456"></div>
      <button class="btn primary" type="submit" id="mfaBtn">Bevestigen</button></form><div class="msg" id="mfaMsg"></div>
      <p style="margin:16px 0 0;font-size:13px" class="muted">Telefoon kwijt? Vraag de beheerder om je tweestapsverificatie opnieuw in te stellen.</p>
      <p style="margin:8px 0 0"><button class="btn ghost sm" type="button" data-act="logout">Uitloggen</button></p>`);
    $("#mfaForm").onsubmit = async (e) => { e.preventDefault(); await mfaVerifieer(st.actief[0].id, $("#mfa_code").value.trim()); };
    return;
  }
  app.innerHTML = mfaKaart(`<h1>Tweestapsverificatie instellen</h1><p>${verplicht ? "BROS vraagt voor het team een tweede stap bij het inloggen: zo is een gestolen wachtwoord alleen niet genoeg." : "Een tweede stap bij het inloggen: zo is een gestolen wachtwoord alleen niet genoeg."}</p><div id="mfaStap" class="muted">Even geduld…</div>
    <p style="margin:12px 0 0"><button class="btn ghost sm" type="button" data-act="logout">Uitloggen</button></p>`);
  mfaInschrijven(document.getElementById("mfaStap"));
}
async function mfaInschrijven(doos, naAfloop) {
  try {
    const st = await mfaStand();
    for (const f of st.half) { try { await sb.auth.mfa.unenroll({ factorId: f.id }); } catch (e) { } }   // een eerdere, niet afgewerkte poging
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Planbord " + new Date().toISOString().slice(0, 16) });
    if (error) throw error;
    doos.classList.remove("muted");
    doos.innerHTML = `<ol style="padding-left:18px;margin:8px 0;line-height:1.6"><li>Open je authenticator-app (Wachtwoorden van Apple: open het wachtwoord van het Planbord › <b>Stel code in</b>).</li><li>Scan deze QR-code, of typ de sleutel over.</li><li>Geef de code van 6 cijfers in.</li></ol>
      <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:8px 0"><img src="${esc(safeSrcData(data.totp.qr_code))}" alt="QR-code" width="180" height="180" style="background:#fff;border-radius:8px;padding:6px"><div><div class="muted" style="font-size:12px">Sleutel</div><code style="font-size:13px;word-break:break-all">${esc(data.totp.secret)}</code></div></div>
      <div id="mfaInForm"><div class="field"><label for="mfa_code1">Code</label><input id="mfa_code1" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></div><button class="btn primary" type="button" id="mfaInBtn">Bevestigen en aanzetten</button></div><div class="msg" id="mfaMsg"></div>`;
    const go = async (e) => { if (e) e.preventDefault(); await mfaVerifieer(data.id, document.getElementById("mfa_code1").value.trim(), naAfloop); };   // geen geneste form (in een venster zit al een form)
    document.getElementById("mfaInBtn").onclick = go;
    document.getElementById("mfa_code1").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go(); } });
  } catch (e) { doos.innerHTML = `<div class="err">Instellen lukte niet: ${esc(e.message || String(e))}</div>`; }
}
const safeSrcData = (u) => /^data:image\/svg\+xml[;,]/.test(String(u || "")) ? String(u) : "";
async function mfaVerifieer(factorId, code, naAfloop) {
  const m = document.getElementById("mfaMsg"); if (!/^\d{6}$/.test(code)) { if (m) { m.className = "msg err"; m.textContent = "Geef de 6 cijfers in."; } return; }
  if (MFA.bezig) return; MFA.bezig = true;
  try {
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) { if (m) { m.className = "msg err"; m.textContent = /invalid|verification/i.test(error.message) ? "Die code klopt niet (of is verlopen). Probeer de volgende." : "Dat lukte niet: " + error.message; } return; }
    const { data: { session } } = await sb.auth.getSession(); S.session = session;
    if (naAfloop) return naAfloop();
    toast("Tweestapsverificatie in orde"); start();
  } finally { MFA.bezig = false; }
}
/* ---------- onder je naam: instellen of uitzetten ---------- */
async function mfaAccount() {
  let st; try { st = await mfaStand(); } catch (e) { return toast("Tweestapsverificatie is niet beschikbaar: " + (e.message || e)); }
  const verplicht = !!(S.instellingen.mfa && S.instellingen.mfa.value && S.instellingen.mfa.value.verplicht);
  openModal("Tweestapsverificatie", st.actief.length
    ? `<p><b style="color:var(--ok)">Staat aan.</b> Na je wachtwoord geef je telkens een code van je authenticator-app in.</p>${verplicht ? `<p class="muted">Ze is verplicht voor het team en kan niet uit.</p>` : `<p><button type="button" class="btn danger" data-mfa-uit="${st.actief[0].id}">Uitzetten</button></p>`}`
    : `<p>Een tweede stap bij het inloggen: zo is een gestolen wachtwoord alleen niet genoeg.</p><div id="mfaStap"></div>`, { saveLabel: "Sluiten", onSave: () => { } });
  if (!st.actief.length) mfaInschrijven(document.getElementById("mfaStap"), () => { closeModal(); toast("Tweestapsverificatie staat aan"); render(); });
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-mfa-uit]"); if (!b) return; e.preventDefault();
  if (!confirm("Tweestapsverificatie uitzetten? Daarna volstaat je wachtwoord weer om in te loggen.")) return;
  const { error } = await sb.auth.mfa.unenroll({ factorId: b.dataset.mfaUit }); if (error) return toast("Lukte niet: " + error.message, 6000);
  closeModal(); toast("Tweestapsverificatie staat uit");
});
/* ---------- Instellingen (beheer): verplicht voor het team ---------- */
function vMfaPaneel() {
  if (!isBeheer() || typeof schemaV !== "function" || schemaV() < 90) return "";
  const aan = !!(S.instellingen.mfa && S.instellingen.mfa.value && S.instellingen.mfa.value.verplicht); mfaLijstLaden();
  return `<div class="panel" style="margin-bottom:16px" data-mfa-paneel="1"><div class="panel-head"><div><h3>Tweestapsverificatie voor het team</h3><div class="muted" style="font-size:12px;margin-top:2px">Verplicht = wie van het team inlogt, geeft na het wachtwoord ook een code van een authenticator-app in; de databank en het Drive-script geven zonder code niets. Stel het eerst zelf in (onder je naam), log opnieuw in met je code, en zet het dan aan. Klanten, aannemers en arbeiders veranderen niet.</div></div>
    <label class="chk"><input type="checkbox" class="sw" data-mfa-verplicht="1" ${aan ? "checked" : ""}> ${aan ? "verplicht" : "niet verplicht"}</label></div>
    ${MFA.lijst ? `<div class="panel-body">${MFA.lijst.map(x => `<span class="az ${x.ingesteld === true ? "az-klaar" : x.ingesteld === false ? "az-klant" : "az-aan"}" title="${esc(x.email || "")}">${esc(x.naam || x.email || "?")}: ${x.ingesteld === true ? "ingesteld" : x.ingesteld === false ? "nog niet" : "onbekend"}</span>`).join(" ")}</div>` : ""}</div>`;
}
function mfaLijstLaden() { if (MFA.lijstBezig || MFA.lijst) return; MFA.lijstBezig = true; sb.rpc("mfa_overzicht").then(({ data }) => { MFA.lijst = data || []; MFA.lijstBezig = false; if (S.view === "instellingen") render(); }, () => { MFA.lijstBezig = false; }); }
document.addEventListener("change", async (e) => {
  const c = e.target.closest && e.target.closest("[data-mfa-verplicht]"); if (!c) return;
  if (c.checked && !confirm("Tweestapsverificatie verplicht maken voor het hele team? Wie ze nog niet heeft, moet ze bij de volgende keer inloggen instellen.")) { c.checked = false; return; }
  const { data, error } = await sb.from("instellingen").upsert({ key: "mfa", value: { verplicht: c.checked } }).select().single();
  if (error) { c.checked = !c.checked; return toast(/tweestapsverificatie/i.test(error.message) ? error.message : "Niet bewaard: " + error.message, 8000); }
  S.instellingen.mfa = data; render(); toast(c.checked ? "Tweestapsverificatie is verplicht voor het team" : "Tweestapsverificatie is niet meer verplicht");
});
/* ---------- Instellingen (beheer): beveiligingslogboek (script 090) ---------- */
function vBeveiligingPaneel() {
  if (!isBeheer() || typeof schemaV !== "function" || schemaV() < 90) return "";
  if (!MFA.log && !MFA.logBezig) { MFA.logBezig = true; sb.from("beveiliging_log").select("ts,door,soort,wat,detail").order("ts", { ascending: false }).limit(25).then(({ data }) => { MFA.log = data || []; MFA.logBezig = false; if (S.view === "instellingen") render(); }, () => { MFA.logBezig = false; }); }
  const SOORT = { nieuw_teamaccount: "nieuw teamaccount", profiel_gewijzigd: "account gewijzigd", instelling: "instelling" };
  const wat = (l) => { const d = l.detail || {}; if (l.soort === "profiel_gewijzigd") { const w = []; if (d.rol && d.rol[0] !== d.rol[1]) w.push("rol " + d.rol[0] + " → " + d.rol[1]); if (d.actief && d.actief[0] !== d.actief[1]) w.push(d.actief[1] ? "actief" : "inactief"); if (d.email && d.email[0] !== d.email[1]) w.push("e-mail gewijzigd"); return w.join(", "); }
    if (l.soort === "instelling" && l.wat === "mfa") return d.nieuw && d.nieuw.verplicht ? "tweestapsverificatie verplicht" : "tweestapsverificatie niet verplicht"; if (l.soort === "nieuw_teamaccount") return "rol " + (d.rol || "?"); return ""; };
  return `<div class="panel" style="margin-bottom:16px" data-bev-paneel="1"><div class="panel-head"><div><h3>Beveiligingslogboek</h3><div class="muted" style="font-size:12px;margin-top:2px">Nieuwe teamaccounts, gewijzigde rollen of e-mailadressen, tweestapsverificatie en de Drive-koppeling — met wie het deed. Het Drive-script mailt elk uur als er iets nieuws of verdachts is (ook massaal verwijderen en vreemde aanmeldingen).</div></div></div>
    ${MFA.log ? (MFA.log.length ? `<div class="tw"><table class="t"><tbody>${MFA.log.map(l => `<tr><td class="num">${esc(fmt(String(l.ts).slice(0, 10)))} ${esc(String(l.ts).slice(11, 16))}</td><td>${esc(SOORT[l.soort] || l.soort)}</td><td>${esc(l.wat)}</td><td class="muted">${esc(wat(l))}</td><td class="muted">${esc(l.door ? ((S.profiles[l.door] || {}).name || "") : "systeem")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Nog niets gelogd.</div>`) : `<div class="panel-body muted">laden…</div>`}</div>`;
}
