/* Päringuvorm: samm-sammult küsimustik (eesti ja inglise keel). Harud, kontroll ja suunamine
   tulevad jagatud failist /js/data.js (sama loogika kontrollib päringut ka serveris). */
(function () {
  "use strict";
  const box = document.getElementById("form");
  if (!box || !window.ES) return;
  const E = window.ES;
  const { ORG, SVC, GROUPS, GROUPS_EN, RECIPIENTS, HELP, FLOW_EN, UI, REL_EN, ROLE_EN, IMPLY } = E;

  // Avaldatud sisu serverist: keel, nimed, „sageli koos“, avalikud teenused, failipiirang
  let PUB = { lang: "et", names: {}, related: {}, live: null, maxMB: 20 };
  try { PUB = Object.assign(PUB, JSON.parse(document.getElementById("es-content").textContent)); } catch (e) { /* vaikesisu */ }
  const L = PUB.lang === "en" ? "en" : "et", EN = L === "en";
  const map = {}, live = {};
  E.ALL_SERVICES.forEach(s => { map[s.slug] = { name: L === "et" && PUB.names[s.slug] ? PUB.names[s.slug] : s.name, related: PUB.related[s.slug] || [] }; live[s.slug] = !PUB.live || PUB.live.includes(s.slug); });
  E.applyContent(map, live);
  const enName = slug => slug === "abi" ? UI.en.help : (PUB.names[slug] || SVC[slug].name);
  const sName = slug => EN ? enName(slug) : E.svcName(slug);
  const T = (et, k, ...a) => E.tr(L, et, k, ...a);
  const qT = q => EN && FLOW_EN[q.id] ? FLOW_EN[q.id][0] : q.text;
  const oT = (q, o) => !EN ? o.l : q.id === "extra" ? enName(o.v) : ((FLOW_EN[q.id] || [null, {}])[1][o.v] || o.l);
  const infoT = q => !EN ? q.text : q.tone === "hot" ? FLOW_EN.URGENT[0] : (FLOW_EN[q.id] || [q.text])[0];
  const rRole = k => EN ? ROLE_EN[k] : RECIPIENTS[k].role;
  const lblT = (q, v) => { if (q.type === "text") return v; if (Array.isArray(v)) return v.map(x => lblT(q, x)).join(", "); const o = (q.opts || []).find(x => x.v === v); return o ? oT(q, o) : v; };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (id, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privaatrežiim */ } }
  };
  const DRAFT = "es_draft_v3_" + L;
  let FILES = []; // File objektid (ainult mälus)
  const MAX_FILES = 5, MAX_BYTES = (Number(PUB.maxMB) || 20) * 1048576;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";

  function newForm() { return { svc: null, a: {}, c: { pref: "email" }, files: [], step: "svc", key: null, from: null, sentId: null, implied: {}, fromSum: false, t0: Date.now() }; }
  let F = store.get(DRAFT, null);
  if (!F || typeof F !== "object" || !F.a || !F.c) F = newForm();
  if (!F.t0) F.t0 = Date.now();
  const save = () => store.set(DRAFT, F);
  const stepsNow = () => E.stepList(F.svc, F.a);
  const qById = id => E.questionsFor(F.svc).find(q => q.id === id);
  const svcOk = s => s === "abi" || (SVC[s] && E.SERVICES.includes(SVC[s]));

  function funnel(step) {
    try {
      const body = JSON.stringify({ svc: F.svc || "-", step: String(step).replace(/[^a-z_·0-9]/g, "") });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/funnel", new Blob([body], { type: "application/json" }));
    } catch (e) { /* statistika ei ole kriitiline */ }
  }

  function startForm(slug) {
    if (slug && !svcOk(slug)) slug = null;
    if (F.step === "done") F = newForm();
    if (F.svc && !svcOk(F.svc)) F = newForm();
    if (slug) {
      if (F.svc !== slug) { F.svc = slug; E.prune(F.svc, F.a); F.from = slug === "abi" ? "teenuste lehelt: vajan abi" : "teenuse lehelt: " + E.svcName(slug); F.step = stepsNow()[1]; F.key = null; }
    } else if (!F.svc) { F.step = "svc"; F.from = "üldvorm"; }
    if (!stepsNow().includes(F.step) && F.step !== "done") F.step = stepsNow()[F.svc ? 1 : 0];
    if (!F.from) F.from = "üldvorm";
    save();
  }

  function optHtml(name, opts, cur) {
    return opts.map((x, i) => `<div class="opt ${x.cls || ""}"><input type="radio" name="${name}" id="${name}_${i}" value="${esc(x.v)}" ${cur === x.v ? "checked" : ""}><label for="${name}_${i}">${x.icon ? ic(x.icon) : ""}<b>${esc(x.l)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</label></div>`).join("");
  }

  function render(focus) {
    if (F.step === "done") return renderDone();
    const steps = stepsNow(); const idx = steps.indexOf(F.step); let html = "";
    const pct = Math.round(((idx < 0 ? 0 : idx) / (steps.length - 1)) * 100);
    html += `<div class="fhead">${F.svc ? `<span class="chip">${T("Teenus", "service")}: <b>${esc(sName(F.svc))}</b><button type="button" data-act="chg-svc">${T("Muuda", "change")}</button></span>` : `<span></span>`}<span style="font-size:14px;color:var(--muted)">${T("Samm", "step")} ${idx + 1}</span></div>
    <div class="bar" role="progressbar" aria-label="${T("Vormi edenemine", "step")}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>`;
    if (F.step === "svc") {
      const opts = [...E.SERVICES.map(s => ({ v: s.slug, l: sName(s.slug), icon: s.icon, sub: EN ? GROUPS_EN[s.group] : GROUPS[s.group] })), { v: "abi", l: T(HELP.name, "help"), icon: "i-chat", cls: "help", sub: T("Kirjelda vajadust oma sõnadega", "helpSub") }];
      html += `<fieldset><legend id="lg">${T("Millise teenuse kohta soovid päringut saata?", "svcQ")}</legend><div class="seg">${optHtml("svc", opts, F.svc)}${EN ? "" : `<a class="optl" href="/karjaar">${ic("i-hat")}<b>Tööle või praktikale</b><small>Avab kandideerimisvormi</small></a>`}</div><p class="err" id="e_svc" role="alert"></p></fieldset>`;
    } else if (F.step === "contact") {
      const c = F.c, opt = ` <span class="hint">${T("(valikuline)", "optional")}</span>`, ct = E.clientType(F.a);
      const orgL = ct === "org" ? T("Organisatsioon", "org") : T("Ettevõte", "company");
      html += `<h2 class="qlabel" id="lg" tabindex="-1">${T("Kuidas saame teiega ühendust võtta?", "contactQ")}</h2>
      <div class="row2"><div class="fld"><label for="c_name">${T("Nimi", "name")} *</label><input type="text" id="c_name" autocomplete="name" maxlength="200" value="${esc(c.name)}"><p class="err" id="e_c_name"></p></div>
      ${ct === "private" ? "" : `<div class="fld"><label for="c_company">${orgL}${ct ? " *" : opt}</label><input type="text" id="c_company" autocomplete="organization" maxlength="200" value="${esc(c.company)}"><p class="err" id="e_c_company"></p></div>`}
      <div class="fld"><label for="c_email">${T("E-post", "email")} *</label><input type="email" id="c_email" autocomplete="email" inputmode="email" maxlength="254" value="${esc(c.email)}"><p class="err" id="e_c_email"></p></div>
      <div class="fld"><label for="c_phone">${T("Telefon", "phone")} *</label><input type="tel" id="c_phone" autocomplete="tel" inputmode="tel" maxlength="40" value="${esc(c.phone)}"><p class="err" id="e_c_phone"></p></div></div>
      <fieldset class="fld"><legend style="font:500 15px var(--display);margin-bottom:6px">${T("Eelistatud kontaktiviis", "pref")}</legend><div class="opts two-col">${optHtml("c_pref", [{ v: "email", l: T("E-post", "emailPref") }, { v: "tel", l: T("Telefon", "telPref") }], c.pref)}</div></fieldset>
      <div aria-hidden="true" style="position:absolute;left:-9999px"><label for="c_website">Veebileht</label><input type="text" id="c_website" tabindex="-1" autocomplete="off"></div>
      <label class="cons"><input type="checkbox" id="c_consent" ${c.consent ? "checked" : ""}><span>${T("Nõustun, et E-Service AS töötleb minu andmeid päringule vastamiseks.", "consent")} <a href="/privaatsus" target="_blank" rel="noopener">${T("Privaatsustingimused", "privacy")}</a></span></label><p class="err" id="e_c_consent"></p>`;
    } else if (F.step === "summary") {
      html += summaryHtml();
    } else {
      const q = qById(F.step);
      if (q.type === "info") {
        html += `<div class="info ${q.tone}" id="lg" tabindex="-1">${q.tone === "hot" ? `<b style="font:600 20px var(--display)">${T("Vajate kohe abi?", "needNow")}</b>` : ""}<p>${esc(infoT(q))}</p>${q.tone === "hot" ? `<a class="btn red" href="${ORG.hotHref}">${ic("i-phone")}${T("Helista " + ORG.hot, "callNow")}</a><p style="font-size:14px;color:#C9CED6">${T("Võite päringu ka edasi täita, kui soovite lisaks kirjalikku pöördumist.", "contForm")}</p>` : ""}</div>`;
      } else if (q.type === "choice") {
        html += `<fieldset><legend id="lg">${esc(qT(q))}</legend><div class="opts ${q.opts.length > 4 ? "two-col" : ""}">${optHtml(q.id, q.opts.map(o => ({ ...o, l: oT(q, o) })), F.a[q.id])}</div><p class="err" id="e_${q.id}" role="alert"></p></fieldset>`;
      } else if (q.type === "multi") {
        const cur = F.a[q.id] || [];
        html += `<fieldset><legend id="lg">${esc(qT(q))}</legend><p style="color:var(--muted);margin:-8px 0 16px">${esc(EN ? `${UI.en.extraHint} “${sName(F.svc)}”.` : q.hint)}</p><div class="opts">${q.opts.map((x, i) => `<div class="opt chk"><input type="checkbox" name="${q.id}" id="${q.id}_${i}" value="${esc(x.v)}" ${cur.includes(x.v) ? "checked" : ""}><label for="${q.id}_${i}"><span class="t"><b>${esc(oT(q, x))}</b><small>${esc(EN ? REL_EN[x.sub] || x.sub : x.sub)}</small></span></label></div>`).join("")}</div></fieldset>`;
      } else if (q.type === "select") {
        html += `<div class="fld"><label class="qlabel" for="${q.id}" id="lg">${esc(qT(q))}</label><select id="${q.id}"><option value="">${T("Vali maakond", "pickCounty")}</option>${q.opts.map(x => `<option value="${esc(x.v)}" ${F.a[q.id] === x.v ? "selected" : ""}>${esc(oT(q, x))}</option>`).join("")}</select><p class="err" id="e_${q.id}" role="alert"></p></div>`;
      } else {
        const ph = EN ? (q.id === "help_desc" ? UI.en.phHelp : UI.en.phDesc) : q.ph;
        html += `<div class="fld"><label class="qlabel" for="${q.id}" id="lg">${esc(qT(q))}${q.req ? "" : ` <span class="hint" style="font-size:15px;font-weight:400">${T("(valikuline)", "optional")}</span>`}</label><textarea id="${q.id}" maxlength="4000" placeholder="${esc(ph)}">${esc(F.a[q.id])}</textarea><p class="err" id="e_${q.id}" role="alert"></p></div>
        ${q.files ? `<div class="fld"><label for="files">${T("Lisa failid", "filesL")} <span class="hint">${T("(joonised, PDF; kuni", "filesH")} ${PUB.maxMB} MB)</span></label><input type="file" id="files" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.dwg,.dxf,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt,.zip"><p class="files">${filesText()}</p><p class="err" id="e_files" role="alert"></p></div>` : ""}`;
      }
    }
    const isSum = F.step === "summary", cq = qById(F.step);
    const auto = F.step === "svc" || (cq && (cq.type === "choice" || cq.type === "select")); // üks valik viib kohe edasi
    html += (idx > 0 || !auto) ? `<div class="fnav">${idx > 0 ? `<button type="button" class="btn back" data-act="back">${T("← Tagasi", "back")}</button>` : "<span></span>"}
      ${isSum ? `<button type="button" class="btn red" data-act="submit" id="sendbtn">${T("Saada päring", "send")}</button>` : auto ? "" : `<button type="button" class="btn red" data-act="next">${T("Edasi →", "next")}</button>`}</div>` : "";
    html += `<div id="sendmsg"></div>`;
    box.innerHTML = html;
    if (focus) {
      const l = $("#lg", box);
      if (l) { if (!l.hasAttribute("tabindex")) l.setAttribute("tabindex", "-1"); l.focus({ preventScroll: true }); }
      const y = box.getBoundingClientRect().top + window.scrollY - 130;
      if (Math.abs(window.scrollY - y) > 40) window.scrollTo(0, Math.max(0, y));
    }
  }
  function filesText() {
    if (FILES.length) return T("Lisatud", "added") + ": " + FILES.map(f => esc(f.name)).join(", ");
    if (F.files.length) return EN ? "Please add your files again after reloading the page." : "Varem valitud failid (" + F.files.map(esc).join(", ") + ") tuleb pärast lehe uuesti laadimist uuesti lisada.";
    return "";
  }

  function summaryHtml() {
    const qs = E.visibleQs(F.svc, F.a).filter(q => q.type !== "info");
    const r = E.routeFor(F.svc, F.a); const c = F.c;
    const row = (q, a, step) => `<div class="r"><span class="q">${esc(q)}</span><span class="a">${esc(a) || "—"}</span><button type="button" data-goto="${step}" aria-label="${T("Muuda", "change")}: ${esc(q)}">${T("Muuda", "change")}</button></div>`;
    return `<h2 class="qlabel" id="lg" tabindex="-1">${T("Kontrollige päring üle", "review")}</h2>
    <div class="sum"><h3>${T("Teenus", "service")}</h3>${row(T("Valitud teenus", "selected"), sName(F.svc), "svc")}
    <h3>${T("Vastused", "answers")}</h3>${qs.map(q => row(qT(q), F.a[q.id] !== undefined && F.a[q.id] !== "" ? lblT(q, F.a[q.id]) : (q.type === "multi" ? T("Ei soovi", "none") : q.req === false ? "" : "—"), q.id)).join("")}
    ${FILES.length ? row(T("Failid", "filesL"), FILES.map(f => f.name).join(", "), "desc") : ""}
    <h3>${T("Kontakt", "contact")}</h3>${row(T("Nimi", "name"), c.name, "contact")}${c.company ? row(E.clientType(F.a) === "org" ? T("Organisatsioon", "org") : T("Ettevõte", "company"), c.company, "contact") : ""}${row(T("E-post", "email"), c.email, "contact")}${c.phone ? row(T("Telefon", "phone"), c.phone, "contact") : ""}${row(T("Eelistatud kontaktiviis", "pref"), c.pref === "tel" ? T("Telefon", "telPref") : T("E-post", "emailPref"), "contact")}</div>
    <p class="routebox">${T("Päring suunatakse", "routed")}: <b>${esc(rRole(r.to))}</b>${r.cc.length ? ` (${T("koopia", "copy")}: ` + r.cc.map(k => esc(rRole(k))).join(", ") + ")" : ""}</p>`;
  }

  function renderDone() {
    box.innerHTML = `<div class="done"><span class="ok">${ic("i-check")}</span><h2 class="qlabel" id="lg" tabindex="-1" style="margin:0">${T("Päring on vastu võetud", "doneT")}</h2>
    <p>${T("Päringu tunnus", "doneId")}</p><code>${esc(F.sentId)}</code><p style="max-width:46ch">${T("Päring jõudis meie süsteemi ja edastatakse teenuse eest vastutavale inimesele. Saatsime kinnituse ka teie e-postile. Kiire abi korral helistage 24/7 numbrile", "doneP")} <a href="${ORG.hotHref}">${esc(ORG.hot)}</a>.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center"><button class="btn ghost" type="button" data-act="new">${T("Uus päring", "newReq")}</button><a class="btn red" href="${EN ? "/en" : "/"}">${T("Avalehele", "home")}</a></div></div>`;
    $("#lg", box).focus();
  }

  function collect() {
    const s = F.step;
    if (s === "svc") { const v = $('input[name="svc"]:checked', box); if (v && v.value !== F.svc) { F.svc = v.value; E.prune(F.svc, F.a); F.key = null; } }
    else if (s === "contact") {
      ["name", "company", "email", "phone"].forEach(k => { const el = $("#c_" + k, box); F.c[k] = el ? el.value.trim() : ""; });
      F.c.name = E.nameCase(F.c.name);
      const p = $('input[name="c_pref"]:checked', box); F.c.pref = p ? p.value : "email"; F.c.consent = $("#c_consent", box).checked;
      F.hp = ($("#c_website", box) || {}).value || "";
    } else if (s !== "summary") {
      const q = qById(s); if (!q || q.type === "info") return;
      let v;
      if (q.type === "multi") { v = [...box.querySelectorAll(`input[name="${q.id}"]:checked`)].map(x => x.value); if (!v.length) v = undefined; }
      else if (q.type === "choice") { const x = $(`input[name="${q.id}"]:checked`, box); v = x ? x.value : undefined; }
      else v = $("#" + q.id, box).value.trim();
      if (v === undefined || v === "") delete F.a[q.id]; else F.a[q.id] = v;
      if (q.type === "choice" && IMPLY[q.id]) { // vastus eeltäidab lisateenuse (nt projekt puudub → projekteerimine)
        const xq = E.extraQ(F.svc), ok = sl => xq && xq.opts.some(o => o.v === sl), imp = F.implied || {}, want = IMPLY[q.id][v], ex = new Set(F.a.extra || []);
        if (imp[q.id] && imp[q.id] !== want) ex.delete(imp[q.id]);
        if (want && ok(want)) ex.add(want);
        F.implied = { ...imp, [q.id]: want && ok(want) ? want : undefined };
        if (ex.size) F.a.extra = [...ex]; else delete F.a.extra;
      }
      E.prune(F.svc, F.a);
    }
    save();
  }

  function showErrors(errs) {
    box.querySelectorAll(".err").forEach(e => { e.textContent = ""; });
    box.querySelectorAll("[aria-invalid]").forEach(e => e.removeAttribute("aria-invalid"));
    let first = null;
    for (const [k, m] of Object.entries(errs)) {
      const e = $("#e_" + k, box); if (e) e.innerHTML = ic("i-alert") + esc(m);
      const inp = $("#" + k, box) || $(`input[name="${k}"]`, box);
      if (inp) { inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", "e_" + k); first = first || inp; }
    }
    if (first) first.focus();
    return !Object.keys(errs).length;
  }
  function validate() {
    const s = F.step; let errs = {};
    if (s === "svc" && !F.svc) errs.svc = T("Valige teenus või „Vajan abi teenuse valikul“.", "errSvc");
    if (s === "contact") errs = E.contactErrors(F.c, F.a, L);
    const q = qById(s);
    if (q) { const m = E.answerError(q, F.a[q.id], L); if (m) errs[q.id] = m; }
    if (q && q.files) {
      if (FILES.length > MAX_FILES) errs.files = EN ? `Add up to ${MAX_FILES} files.` : `Lisage kuni ${MAX_FILES} faili.`;
      const big = FILES.filter(f => f.size > MAX_BYTES);
      if (big.length) errs.files = big.map(f => EN ? UI.en.fileTooBig(f.name, PUB.maxMB) : `„${f.name}“ on liiga suur (${kb(f.size)}, lubatud kuni ${PUB.maxMB} MB).`).join(" ");
    }
    return showErrors(errs);
  }
  function nextStep() {
    const st = stepsNow(), i = st.indexOf(F.step);
    if (!F.fromSum) return F.step === "svc" && st[i + 1] === "cl_type" && F.a.cl_type ? st[i + 2] : st[i + 1]; // tellija juba teada
    // kokkuvõttest muutma tulnud: liigu järgmise täitmata sammu või tagasi kokkuvõttesse
    const open = st.slice(i + 1).find(id => { const q = qById(id); if (id === "contact") return !!Object.keys(E.contactErrors(F.c, F.a, L)).length;
      return q && q.type !== "info" && q.type !== "multi" && q.req !== false && (F.a[id] === undefined || F.a[id] === ""); });
    return open || "summary";
  }
  function next() { collect(); if (!validate()) return; F.step = nextStep(); if (F.step === "summary") F.fromSum = false; funnel(F.step); save(); render(true); }
  function back() { collect(); const st = stepsNow(); const i = st.indexOf(F.step); if (i > 0) { F.step = st[i - 1]; save(); render(true); } }

  async function submit() {
    collect();
    const btn = $("#sendbtn", box), msg = $("#sendmsg", box);
    if (!F.key) { F.key = "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); save(); }
    btn.disabled = true; btn.textContent = T("Saadan…", "sending"); msg.innerHTML = "";
    const fd = new FormData();
    fd.append("data", JSON.stringify({ svc: F.svc, answers: F.a, contact: F.c, from: F.from, key: F.key, website: F.hp || "", ms: Date.now() - F.t0, lang: L }));
    FILES.forEach(f => fd.append("files", f, f.name));
    try {
      const res = await fetch("/api/paringud", { method: "POST", body: fd, headers: { Accept: "application/json" } });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.id) { F.sentId = out.id; F.step = "done"; FILES = []; save(); funnel("saadetud"); render(true); return; }
      if (res.status === 422 && out.errors) {
        const st = stepsNow(); const firstBad = st.find(s => out.errors[s] || (s === "contact" && Object.keys(out.errors).some(k => k.startsWith("c_"))) || (s === "desc" && out.errors.files));
        if (firstBad) { F.step = firstBad; F.fromSum = true; save(); render(true); showErrors(out.errors); return; }
      }
      throw new Error(out.error || (EN ? "The server did not accept the request" : "Server ei võtnud päringut vastu"));
    } catch (e) {
      btn.disabled = false; btn.textContent = T("Proovi uuesti", "retry");
      msg.innerHTML = `<div class="alert" role="alert"><b>${T("Päringut ei õnnestunud saata.", "failT")}</b><span>${esc(e.message)}. ${T("Teie vastused on alles. Proovige uuesti või helistage +372 670 1066.", "failP")}</span></div>`;
    }
  }

  box.addEventListener("click", e => {
    const t = e.target.closest("[data-act],[data-goto]"); if (!t) return;
    if (t.dataset.goto) { collect(); F.step = t.dataset.goto; F.fromSum = true; save(); render(true); return; }
    const a = t.dataset.act;
    if (a === "next") next(); else if (a === "back") back(); else if (a === "submit") submit();
    else if (a === "chg-svc") { collect(); F.step = "svc"; save(); render(true); }
    else if (a === "new") { F = newForm(); FILES = []; F.from = "üldvorm"; save(); history.replaceState(null, "", EN ? "/en/quote" : "/paring"); render(true); }
  });
  // Üks valik viib kohe edasi; nooleklahviga liikumine mitte (Enter kinnitab)
  let ARROW_AT = 0, ADV_T = null;
  box.addEventListener("keydown", e => { if (e.key && e.key.startsWith("Arrow") && e.target.type === "radio") ARROW_AT = Date.now(); }, true);
  box.addEventListener("click", e => {
    const r = e.target.closest && e.target.closest('.opt input[type="radio"]'); if (!r || r.name === "c_pref") return;
    if (Date.now() - ARROW_AT < 120) return;
    clearTimeout(ADV_T); ADV_T = setTimeout(() => { if (r.checked && document.contains(r)) next(); }, 200);
  });
  box.addEventListener("change", e => {
    if (e.target.id === "files") {
      FILES = [...e.target.files]; F.files = FILES.map(f => f.name); save();
      $(".files", box).innerHTML = filesText();
      const big = FILES.filter(f => f.size > MAX_BYTES);
      $("#e_files", box).textContent = big.length ? big.map(f => EN ? UI.en.fileTooBig(f.name, PUB.maxMB) : `„${f.name}“ on liiga suur (${kb(f.size)}, lubatud kuni ${PUB.maxMB} MB).`).join(" ") : "";
      return;
    }
    if (e.target.id === "loc" && e.target.value) { clearTimeout(ADV_T); ADV_T = setTimeout(next, 200); return; }
    if ((e.target.type === "radio" || (e.target.type === "checkbox" && e.target.name === "extra")) && e.target.name !== "c_pref") {
      collect(); const st = stepsNow(); const bar = $(".bar i", box); if (bar) bar.style.width = Math.round(st.indexOf(F.step) / (st.length - 1) * 100) + "%";
    }
  });
  box.addEventListener("focusout", e => { if (e.target.id === "c_name" && e.target.value) e.target.value = E.nameCase(e.target.value); });
  box.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && e.target.tagName !== "BUTTON" && e.target.tagName !== "A") {
      e.preventDefault(); if (F.step === "summary") submit(); else if (F.step !== "done") next();
    }
  });

  startForm(box.dataset.start || null);
  funnel((F.step || "svc") + "·avatud");
  render(false);
})();
