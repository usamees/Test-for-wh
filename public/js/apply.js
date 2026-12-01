/* Kandideerimisvorm: CV (kohustuslik), video või videolink (valikuline), nõusolekud. */
(function () {
  "use strict";
  const box = document.getElementById("apply");
  if (!box) return;
  const $ = (s, r = box) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = id => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  const nameCase = s => String(s || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("et").replace(/(^|[\s\-'’])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("et"));
  const MAX_MB = Number(box.dataset.maxmb) || 20, LIM = MAX_MB * 1048576;
  let ROLES = { jobs: [], roles: [] };
  try { ROLES = JSON.parse(document.getElementById("es-roles").textContent); } catch (e) { /* tühi */ }
  let A = { files: [], video: [], done: null, key: null, src: null, v: {} };

  const fileList = kind => A[kind].map((f, i) => `<li>${ic(kind === "video" ? "i-play" : "i-file")}<span>${esc(f.name)} <small>${kb(f.size)}</small></span><button type="button" data-rmf="${kind}:${i}" aria-label="Eemalda ${esc(f.name)}">Eemalda</button></li>`).join("");
  function html() {
    if (A.done) return `<div class="done"><span class="ok">${ic("i-check")}</span><h2 class="qlabel" id="ap_lg" tabindex="-1" style="margin:0">Kandideerimine on vastu võetud</h2><p>Tunnus</p><code>${esc(A.done)}</code><p style="max-width:46ch">Täname! Personaliosakond vaatab Sinu andmed üle ja võtab ühendust. Saatsime kinnituse ka Sinu e-postile.</p><button class="btn ghost" type="button" data-ap="new">Saada uus kandideerimine</button></div>`;
    const v = id => esc(A.v[id] || ""), sel = r => A.v.ap_role === r ? "selected" : "";
    return `<h2 class="qlabel" style="margin-bottom:6px">Kandideeri</h2><p style="color:var(--muted);margin-bottom:18px">Tärniga väljad on kohustuslikud.</p>
    <div class="row2"><div class="fld"><label for="ap_name">Nimi *</label><input type="text" id="ap_name" autocomplete="name" maxlength="200" value="${v("ap_name")}"><p class="err" id="e_ap_name"></p></div>
    <div class="fld"><label for="ap_email">E-post *</label><input type="email" id="ap_email" autocomplete="email" inputmode="email" maxlength="254" value="${v("ap_email")}"><p class="err" id="e_ap_email"></p></div></div>
    <div class="row2"><div class="fld"><label for="ap_phone">Telefon *</label><input type="tel" id="ap_phone" autocomplete="tel" inputmode="tel" maxlength="40" value="${v("ap_phone")}"><p class="err" id="e_ap_phone"></p></div>
    <div class="fld"><label for="ap_role">Valdkond või ametikoht *</label><select id="ap_role"><option value="">Vali</option>${ROLES.jobs.length ? `<optgroup label="Avatud kohad">${ROLES.jobs.map(j => `<option ${sel(j)}>${esc(j)}</option>`).join("")}</optgroup><optgroup label="Valdkonnad">` : ""}${ROLES.roles.map(r => `<option ${sel(r)}>${esc(r)}</option>`).join("")}${ROLES.jobs.length ? "</optgroup>" : ""}</select><p class="err" id="e_ap_role"></p></div></div>
    <div class="fld"><label for="ap_msg">Lühitutvustus <span class="hint">(valikuline)</span></label><textarea id="ap_msg" rows="4" maxlength="4000" placeholder="Kogemus, kutsetunnistus, millal saad alustada, eelistatud piirkond">${v("ap_msg")}</textarea></div>
    <div class="fld"><span class="flab">CV ja muud dokumendid *</span>
      <label class="drop" for="ap_files">${ic("i-file")}<span><b>Lisa CV</b> või lohista fail siia<small>PDF, Word, pilt jne. Võid lisada mitu faili, igaüks kuni ${MAX_MB} MB.</small></span></label>
      <input type="file" id="ap_files" multiple class="sr" accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.jpg,.jpeg,.png,.heic,.webp,.zip"><ul class="flist" id="fl_files">${fileList("files")}</ul><p class="err" id="e_ap_files"></p></div>
    <div class="fld"><span class="flab">Video tutvustus <span class="hint">(valikuline)</span></span>
      <label class="drop" for="ap_video">${ic("i-play")}<span><b>Lisa video</b> või lohista see siia<small>Kuni ${MAX_MB} MB. Suurema video puhul lisa link.</small></span></label>
      <input type="file" id="ap_video" class="sr" accept="video/*"><ul class="flist" id="fl_video">${fileList("video")}</ul>
      <label for="ap_vlink" style="margin-top:6px">Videolink <span class="hint">(YouTube, OneDrive, Google Drive vms)</span></label><input type="text" id="ap_vlink" inputmode="url" placeholder="https://" value="${v("ap_vlink")}"><p class="err" id="e_ap_vlink"></p></div>
    <div aria-hidden="true" style="position:absolute;left:-9999px"><label for="ap_website">Veebileht</label><input type="text" id="ap_website" tabindex="-1" autocomplete="off"></div>
    <label class="cons"><input type="checkbox" id="ap_consent" ${A.v.ap_consent ? "checked" : ""}><span>Nõustun, et E-Service AS töötleb minu andmeid värbamise eesmärgil. * <a href="/privaatsus" target="_blank" rel="noopener">Privaatsustingimused</a></span></label><p class="err" id="e_ap_consent"></p>
    <label class="cons" style="margin-top:8px"><input type="checkbox" id="ap_keep" ${A.v.ap_keep ? "checked" : ""}><span>Võib minu andmeid säilitada ka tulevaste konkursside jaoks.</span></label>
    <div class="fnav"><span></span><button type="button" class="btn red" data-ap="send" id="ap_send">Saada kandideerimine</button></div><div id="ap_msgbox"></div>`;
  }
  const draw = () => { box.innerHTML = html(); };
  function collect() {
    A.v = {}; ["ap_name", "ap_email", "ap_phone", "ap_role", "ap_msg", "ap_vlink"].forEach(id => { A.v[id] = $("#" + id).value.trim(); });
    A.v.ap_name = nameCase(A.v.ap_name); A.v.ap_consent = $("#ap_consent").checked; A.v.ap_keep = $("#ap_keep").checked; A.v.hp = $("#ap_website").value;
  }
  function showErrors(e) {
    box.querySelectorAll(".err").forEach(x => { x.textContent = ""; }); box.querySelectorAll("[aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
    let first = null;
    for (const [k, m] of Object.entries(e)) { const el = $("#e_" + k); if (!el) continue; el.innerHTML = ic("i-alert") + esc(m); const inp = k === "ap_files" ? $('label[for="ap_files"]') : $("#" + k); if (inp) { inp.setAttribute("aria-invalid", "true"); first = first || inp; } }
    if (first) { if (first.focus) first.focus(); first.scrollIntoView({ block: "center" }); }
    return !first;
  }
  function validate() {
    const v = A.v, e = {};
    if (!v.ap_name) e.ap_name = "Sisesta nimi.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.ap_email)) e.ap_email = "Sisesta korrektne e-posti aadress.";
    if (!/^[+\d][\d\s-]{5,}$/.test(v.ap_phone)) e.ap_phone = "Sisesta telefoninumber.";
    if (!v.ap_role) e.ap_role = "Vali valdkond.";
    if (!A.files.length) e.ap_files = "Lisa vähemalt üks fail (CV).";
    if (v.ap_vlink && !/^https?:\/\/\S+\.\S+/.test(v.ap_vlink)) e.ap_vlink = "Kontrolli linki: see peab algama https://";
    if (!v.ap_consent) e.ap_consent = "Kandideerimiseks on vaja nõusolekut.";
    return showErrors(e);
  }
  function add(kind, list) {
    const ok = [], bad = []; for (const f of list) (f.size > LIM ? bad : ok).push(f);
    const er = $(kind === "files" ? "#e_ap_files" : "#e_ap_vlink");
    for (const f of ok) if (!A[kind].some(x => x.name === f.name && x.size === f.size)) A[kind].push(f);
    if (kind === "video" && A.video.length > 1) A.video = A.video.slice(-1);
    $("#fl_" + kind).innerHTML = fileList(kind);
    er.innerHTML = bad.length ? ic("i-alert") + esc(bad.map(f => `„${f.name}“ on liiga suur (${kb(f.size)}, lubatud kuni ${MAX_MB} MB).`).join(" ") + (kind === "video" ? " Suure video puhul lisa allpool link." : "")) : "";
  }
  async function send() {
    collect(); if (!validate()) return;
    if (!A.key) A.key = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const b = $("#ap_send"); b.disabled = true; b.textContent = "Saadan…"; $("#ap_msgbox").innerHTML = "";
    const fd = new FormData();
    fd.append("data", JSON.stringify({ name: A.v.ap_name, email: A.v.ap_email, phone: A.v.ap_phone, role: A.v.ap_role, msg: A.v.ap_msg, videoLink: A.v.ap_vlink,
      consent: A.v.ap_consent, keep: A.v.ap_keep, source: A.src || (document.referrer && document.referrer.startsWith(location.origin) ? "leht: " + new URL(document.referrer).pathname : "otse"), key: A.key, website: A.v.hp }));
    A.files.forEach(f => fd.append("files", f, f.name)); A.video.forEach(f => fd.append("video", f, f.name));
    try {
      const res = await fetch("/api/kandideerimised", { method: "POST", body: fd, headers: { Accept: "application/json" } });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.id) { A.done = out.id; draw(); $("#ap_lg").focus(); return; }
      if (res.status === 422 && out.errors) { b.disabled = false; b.textContent = "Saada kandideerimine"; showErrors(out.errors); return; }
      throw new Error(out.error || "Server ei võtnud kandideerimist vastu");
    } catch (e) {
      b.disabled = false; b.textContent = "Proovi uuesti";
      $("#ap_msgbox").innerHTML = `<div class="alert" role="alert"><b>Kandideerimist ei õnnestunud saata.</b><span>${esc(e.message)}. Sinu andmed ja failid on alles. Proovi uuesti või kirjuta cv@eservice.ee.</span></div>`;
    }
  }

  document.addEventListener("click", e => {
    const j = e.target.closest("[data-applyjob]");
    if (j) { e.preventDefault(); const s = $("#ap_role"); if (s) { s.value = j.dataset.applyjob; A.src = "kuulutus"; } box.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => { const n = $("#ap_name"); if (n) n.focus({ preventScroll: true }); }, 400); return; }
    const t = e.target.closest("[data-ap],[data-rmf]"); if (!t || !box.contains(t)) return;
    if (t.dataset.rmf) { const [k, i] = t.dataset.rmf.split(":"); A[k].splice(+i, 1); $("#fl_" + k).innerHTML = fileList(k); return; }
    if (t.dataset.ap === "send") send();
    if (t.dataset.ap === "new") { A = { files: [], video: [], done: null, key: null, src: null, v: {} }; draw(); }
  });
  box.addEventListener("change", e => { if (e.target.id === "ap_files" || e.target.id === "ap_video") { add(e.target.id === "ap_files" ? "files" : "video", e.target.files); e.target.value = ""; } });
  box.addEventListener("focusout", e => { if (e.target.id === "ap_name" && e.target.value) e.target.value = nameCase(e.target.value); });
  ["dragover", "dragleave", "drop"].forEach(ev => box.addEventListener(ev, e => {
    const d = e.target.closest && e.target.closest(".drop"); if (!d) return; e.preventDefault();
    d.classList.toggle("over", ev === "dragover");
    if (ev === "drop" && e.dataTransfer.files.length) add(d.getAttribute("for") === "ap_video" ? "video" : "files", e.dataTransfer.files);
  }));
  draw();
})();
