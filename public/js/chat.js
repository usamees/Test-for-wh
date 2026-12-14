/* Päringuassistent (vestlusbot) päringulehel. Assistent aitab valida teenuse ja koostab kavandi;
   klient lisab kontaktandmed ja failid ning saadab päringu tavalise vormi teega (/api/paringud).
   Assistendi tekst lisatakse ainult textContent'ina (mitte HTML-ina). */
(function () {
  "use strict";
  const box = document.getElementById("chat");
  const formBox = document.getElementById("form");
  if (!box || !window.ES) return;
  const E = window.ES;
  const EN = box.dataset.lang === "en", L = EN ? "en" : "et";
  const T = (et, k, ...a) => E.tr(L, et, k, ...a);
  const t = (et, en) => EN ? en : et;
  const MAX_MB = Number(box.dataset.maxmb) || 20, MAX_FILES = 5, MAX_CHARS = 1000;
  const ACCEPT = ".pdf,.jpg,.jpeg,.png,.heic,.webp,.dwg,.dxf,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt,.zip";
  const $ = (s, r = box) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let S = { id: null, t0: Date.now(), draft: null, key: null, busy: false };
  let FILES = [];

  box.hidden = false;
  if (formBox) formBox.closest(".fbox").hidden = true;
  box.innerHTML = `<div class="chead"><div><b>${t("Päringuassistent", "Request assistant")}</b><small>${t("Kirjeldage oma vajadust ja assistent aitab leida õige teenuse.", "Describe what you need and the assistant will help you find the right service.")}</small></div>
    <button type="button" class="btn ghost sm" data-act="form">${t("Täida hoopis vorm", "Use the form instead")}</button></div>
    <div class="clog" id="clog" role="log" aria-live="polite"></div>
    <div id="cdraft"></div>
    <form class="cform" id="cform"><label for="cmsg" class="u-vh">${t("Teie sõnum", "Your message")}</label>
      <textarea id="cmsg" rows="2" maxlength="${MAX_CHARS}" placeholder="${t("Nt vajame eramule päikesejaama ja akut, maja on Tartumaal", "e.g. We need a solar plant and a battery for a house in Tartu county")}"></textarea>
      <button type="submit" class="btn red" id="csend">${t("Saada", "Send")}</button></form>
    <p class="chint">${t("Assistent on tehisaru (Claude) ja võib eksida: kontrollige kokkuvõtet enne saatmist. Ärge kirjutage vestlusesse isikuandmeid, kontaktandmed lisate lõpus vormile.",
      "The assistant is AI (Claude) and can make mistakes: check the summary before sending. Don't write personal data in the chat; you add your contact details in the form at the end.")}</p>`;
  const log = $("#clog");

  function bubble(who, text) {
    const d = document.createElement("div");
    d.className = "cmsg " + who;
    d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  }
  bubble("bot", t("Tere! Millist tööd või teenust vajate? Kirjeldage oma sõnadega, kus objekt asub ja mis on mure.",
    "Hello! What work or service do you need? Describe it in your own words, where the site is and what the issue is."));

  async function api(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    return { res, out };
  }

  async function send(text) {
    if (S.busy) return;
    S.busy = true; $("#csend").disabled = true;
    bubble("me", text);
    const wait = bubble("bot wait", "…");
    try {
      if (!S.id) {
        const r = await api("/api/vestlus", { lang: L });
        if (!r.res.ok || !r.out.id) throw new Error(r.out.error || t("Assistent ei ole praegu kättesaadav", "The assistant is not available right now"));
        S.id = r.out.id;
      }
      let r = await api("/api/vestlus/" + encodeURIComponent(S.id), { text });
      if (r.res.status === 404) { S.id = null; throw new Error(t("Vestlus aegus. Kirjutage sõnum uuesti.", "The chat expired. Please send your message again.")); }
      if (!r.res.ok) throw new Error(r.out.error || t("Assistent ei vastanud", "The assistant did not respond"));
      wait.remove();
      if (r.out.reply) bubble("bot", r.out.reply);
      if (r.out.draft) showDraft(r.out.draft);
    } catch (e) {
      wait.remove();
      bubble("bot err", `${e.message}. ${t("Võite kasutada ka tavalist vormi.", "You can also use the regular form.")}`);
    } finally { S.busy = false; $("#csend").disabled = false; }
  }

  function showDraft(d) {
    const keep = S.draft ? collectContact() : {};
    S.draft = d; S.key = null;
    const ct = d.clientType, c = keep;
    const orgL = ct === "org" ? T("Organisatsioon", "org") : T("Ettevõte", "company");
    const row = (q, a) => `<div class="r"><span class="q">${esc(q)}</span><span class="a">${esc(a) || "—"}</span></div>`;
    $("#cdraft").innerHTML = `<div class="cdraft"><h2 class="qlabel" id="clg" tabindex="-1">${T("Kontrollige päring üle", "review")}</h2>
    <div class="sum">${row(T("Valitud teenus", "selected"), d.serviceName)}${d.rows.map(x => row(x.q, x.a)).join("")}</div>
    <p class="routebox">${T("Päring suunatakse", "routed")}: <b>${esc(d.route.to)}</b>${d.route.cc.length ? ` (${T("koopia", "copy")}: ${d.route.cc.map(esc).join(", ")})` : ""}</p>
    <p class="chint">${t("Kui midagi on valesti, kirjutage assistendile ja ta parandab kokkuvõtte.", "If something is wrong, tell the assistant and it will update the summary.")}</p>
    <h3 class="qlabel">${T("Kuidas saame teiega ühendust võtta?", "contactQ")}</h3>
    <div class="row2"><div class="fld"><label for="c_name">${T("Nimi", "name")} *</label><input type="text" id="c_name" autocomplete="name" maxlength="200" value="${esc(c.name)}"><p class="err" id="e_c_name"></p></div>
    ${ct === "private" ? "" : `<div class="fld"><label for="c_company">${orgL}${ct ? " *" : ` <span class="hint">${T("(valikuline)", "optional")}</span>`}</label><input type="text" id="c_company" autocomplete="organization" maxlength="200" value="${esc(c.company)}"><p class="err" id="e_c_company"></p></div>`}
    <div class="fld"><label for="c_email">${T("E-post", "email")} *</label><input type="email" id="c_email" autocomplete="email" inputmode="email" maxlength="254" value="${esc(c.email)}"><p class="err" id="e_c_email"></p></div>
    <div class="fld"><label for="c_phone">${T("Telefon", "phone")} *</label><input type="tel" id="c_phone" autocomplete="tel" inputmode="tel" maxlength="40" value="${esc(c.phone)}"><p class="err" id="e_c_phone"></p></div></div>
    <div class="fld"><label for="c_pref">${T("Eelistatud kontaktiviis", "pref")}</label><select id="c_pref"><option value="email">${T("E-post", "emailPref")}</option><option value="tel" ${c.pref === "tel" ? "selected" : ""}>${T("Telefon", "telPref")}</option></select></div>
    <div class="fld"><label for="cfiles">${T("Lisa failid", "filesL")} <span class="hint">${T("(joonised, PDF; kuni", "filesH")} ${MAX_MB} MB)</span></label><input type="file" id="cfiles" multiple accept="${ACCEPT}"><p class="files" id="cfilelist"></p><p class="err" id="e_files"></p></div>
    <div aria-hidden="true" class="u-posabsolute-leftn9999"><label for="c_website">Veebileht</label><input type="text" id="c_website" tabindex="-1" autocomplete="off"></div>
    <label class="cons"><input type="checkbox" id="c_consent" ${c.consent ? "checked" : ""}><span>${T("Nõustun, et E-Service AS töötleb minu andmeid päringule vastamiseks.", "consent")} <a href="/privaatsus" target="_blank" rel="noopener">${T("Privaatsustingimused", "privacy")}</a></span></label><p class="err" id="e_c_consent"></p>
    <div class="fnav"><span></span><button type="button" class="btn red" data-act="submit" id="sendbtn">${T("Saada päring", "send")}</button></div><div id="sendmsg"></div></div>`;
    fileList();
    $("#clg").focus({ preventScroll: false });
  }

  function collectContact() {
    const v = id => { const el = $("#" + id); return el ? el.value.trim() : ""; };
    return { name: E.nameCase(v("c_name")), company: v("c_company"), email: v("c_email"), phone: v("c_phone"),
      pref: v("c_pref") === "tel" ? "tel" : "email", consent: !!($("#c_consent") || {}).checked };
  }
  function fileList() { const p = $("#cfilelist"); if (p) p.textContent = FILES.length ? T("Lisatud", "added") + ": " + FILES.map(f => f.name).join(", ") : ""; }
  function showErrors(errs) {
    box.querySelectorAll("#cdraft .err").forEach(e => { e.textContent = ""; });
    let first = null;
    for (const [k, m] of Object.entries(errs)) {
      const e = $("#e_" + k); if (e) e.textContent = m;
      const inp = $("#" + k); if (inp && !first) first = inp;
    }
    if (first) first.focus();
    return !Object.keys(errs).length;
  }

  async function submit() {
    const c = collectContact(), msg = $("#sendmsg"), btn = $("#sendbtn");
    const errs = E.contactErrors(c, S.draft.answers, L);
    if (FILES.length > MAX_FILES) errs.files = t(`Lisage kuni ${MAX_FILES} faili.`, `Add up to ${MAX_FILES} files.`);
    const big = FILES.filter(f => f.size > MAX_MB * 1048576);
    if (big.length) errs.files = big.map(f => t(`„${f.name}“ on liiga suur (lubatud kuni ${MAX_MB} MB).`, `“${f.name}” is too large (max ${MAX_MB} MB).`)).join(" ");
    if (!showErrors(errs)) return;
    if (!S.key) S.key = "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    btn.disabled = true; btn.textContent = T("Saadan…", "sending"); msg.textContent = "";
    const fd = new FormData();
    fd.append("data", JSON.stringify({ svc: S.draft.svc, answers: S.draft.answers, contact: c, from: "päringuassistent", key: S.key,
      website: ($("#c_website") || {}).value || "", ms: Date.now() - S.t0, lang: L }));
    FILES.forEach(f => fd.append("files", f, f.name));
    try {
      const res = await fetch("/api/paringud", { method: "POST", body: fd, headers: { Accept: "application/json" } });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.id) return done(out.id);
      if (res.status === 422 && out.errors) {
        showErrors(out.errors);
        const other = Object.keys(out.errors).filter(k => !k.startsWith("c_") && k !== "files");
        if (!other.length) { btn.disabled = false; btn.textContent = T("Saada päring", "send"); return; }
      }
      throw new Error(out.error || t("Server ei võtnud päringut vastu", "The server did not accept the request"));
    } catch (e) {
      btn.disabled = false; btn.textContent = T("Proovi uuesti", "retry");
      msg.innerHTML = `<div class="alert" role="alert"><b>${T("Päringut ei õnnestunud saata.", "failT")}</b><span>${esc(e.message)}. ${T("Teie vastused on alles. Proovige uuesti või helistage +372 670 1066.", "failP")}</span></div>`;
    }
  }

  function done(id) {
    FILES = [];
    box.innerHTML = `<div class="done"><h2 class="qlabel u-m0" id="clg" tabindex="-1">${T("Päring on vastu võetud", "doneT")}</h2>
      <p>${T("Päringu tunnus", "doneId")}</p><code>${esc(id)}</code><p class="u-maxw46ch">${T("Päring jõudis meie süsteemi ja edastatakse teenuse eest vastutavale inimesele. Saatsime kinnituse ka teie e-postile. Kiire abi korral helistage 24/7 numbrile", "doneP")} <a href="${E.ORG.hotHref}">${esc(E.ORG.hot)}</a>.</p>
      <a class="btn red" href="${EN ? "/en" : "/"}">${T("Avalehele", "home")}</a></div>`;
    $("#clg").focus();
  }

  $("#cform").addEventListener("submit", e => {
    e.preventDefault();
    const ta = $("#cmsg"), v = ta.value.trim();
    if (!v || S.busy) return;
    ta.value = ""; send(v.slice(0, MAX_CHARS));
  });
  $("#cmsg").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#cform").requestSubmit(); } });
  box.addEventListener("change", e => { if (e.target.id === "cfiles") { FILES = [...FILES, ...e.target.files].slice(0, MAX_FILES + 1); e.target.value = ""; fileList(); } });
  box.addEventListener("click", e => {
    const a = e.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "submit") submit();
    else if (a.dataset.act === "form") { box.hidden = true; if (formBox) formBox.closest(".fbox").hidden = false; }
  });
})();
