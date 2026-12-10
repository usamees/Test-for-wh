/* Üldine: mobiilimenüü, otsing, klientide kaart, teekondade eesmärgid, vanad #-aadressid. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let lastFocus = null;

  // ülariba ja päis on koos külmutatud: päise nihe = ülariba kõrgus
  const toph = () => { const t = $(".top"); if (t) document.documentElement.style.setProperty("--toph", t.offsetHeight + "px"); };
  toph(); window.addEventListener("resize", toph); window.addEventListener("load", toph);

  /* ---------- menüü ---------- */
  function closeMenu() {
    const m = $("#menu"); if (!m) return;
    m.classList.remove("open");
    const b = $(".burger"); if (b) b.setAttribute("aria-expanded", "false");
    const s = $(".scrim"); if (s) s.remove();
  }
  function openMenu(btn) {
    $("#menu").classList.add("open"); btn.setAttribute("aria-expanded", "true");
    const s = document.createElement("div"); s.className = "scrim"; s.onclick = closeMenu; document.body.appendChild(s);
    const first = $("#menu a"); if (first) first.focus();
  }

  /* ---------- otsing ---------- */
  let index = null;
  async function openSearch() {
    lastFocus = document.activeElement;
    const el = document.createElement("div"); el.className = "srch"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Otsing");
    el.innerHTML = `<div class="box"><label class="sr" for="sq">Otsi</label><input type="search" id="sq" placeholder="Otsi teenust või lehte" autocomplete="off"><ul id="sres"></ul></div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); if (lastFocus) lastFocus.focus(); };
    el.addEventListener("click", e => { if (e.target === el) close(); });
    el.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    $("#sq").focus();
    if (!index) { try { index = await (await fetch("/api/otsing.json")).json(); } catch (e) { index = []; } }
    const draw = v => {
      const n = v.toLowerCase().trim();
      const hits = n ? index.filter(i => i.x.toLowerCase().includes(n)) : index;
      $("#sres").innerHTML = hits.map(i => `<li><a href="${esc(i.u)}">${esc(i.t)}<small>${esc(i.d)}</small></a></li>`).join("") || "<li class='u-p12'>Tulemusi ei leitud</li>";
    };
    draw($("#sq").value); $("#sq").oninput = e => draw(e.target.value);
  }

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-act]"); if (!t) return;
    const a = t.dataset.act;
    if (a === "menu") openMenu(t);
    else if (a === "menu-close") closeMenu();
    else if (a === "search") openSearch();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); clHide(true); } });

  /* ---------- teekondade eesmärgid: kõned ja e-kirjad (ilma isikuandmeteta) ---------- */
  const hot = ($(".top .hot") || {}).getAttribute ? $(".top .hot").getAttribute("href").replace(/\s/g, "") : "";
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("a[href]"); if (!a || location.pathname.startsWith("/haldus")) return;
    const h = a.getAttribute("href"); let k = null;
    if (h.startsWith("tel:")) k = h.replace(/\s/g, "") === hot ? "kõne_24/7" : "kõne_muu";
    else if (h.startsWith("mailto:")) k = "e-kiri";
    if (k && navigator.sendBeacon) { try { navigator.sendBeacon("/api/goal", new Blob([JSON.stringify({ k })], { type: "application/json" })); } catch (err) { /* pole kriitiline */ } }
  }, true);

  /* ---------- „Meid usaldavad“ / „Trusted by“: kliendi kaart ---------- */
  let CLIENTS = [];
  try { const d = $("#es-clients"); if (d) CLIENTS = JSON.parse(d.textContent); } catch (e) { CLIENTS = []; }
  let CL_OPEN = null, CL_T = null;
  function clShow(btn) {
    clearTimeout(CL_T); const c = CLIENTS[+btn.dataset.cl]; if (!c) return;
    let pop = $("#clpop"); if (!pop) { pop = document.createElement("div"); pop.id = "clpop"; pop.className = "clpop"; pop.setAttribute("role", "tooltip"); pop.hidden = true; document.body.appendChild(pop); }
    document.querySelectorAll(".cl[aria-expanded=true]").forEach(b => b.setAttribute("aria-expanded", "false"));
    btn.setAttribute("aria-expanded", "true"); CL_OPEN = btn;
    const top = c.top, url = "/tehtud-tood?klient=" + encodeURIComponent(c.name);
    const en = document.documentElement.lang === "en", et = en && top && top.et ? ' lang="et"' : "";
    pop.classList.toggle("has", !!top);
    pop.innerHTML = top
      ? `<div class="rimg">${top.photo ? `<img src="${esc(top.photo)}" alt="">` : ""}${top.cat ? `<span class="catlbl">${esc(top.cat)}</span>` : ""}</div><div class="bd">${top.fig ? `<span class="fig">${esc(top.fig)}</span>` : ""}<span class="ft"${et}>${esc(top.figText)}</span>
        <div class="rtags">${top.tags.map(t => `<span>${esc(t)}</span>`).join("")}</div><a href="${url}" hreflang="et">${en ? `See ${c.count} ${c.count === 1 ? "project" : "projects"} (in Estonian) →` : `Vaata ${c.count} tööd →`}</a></div>`
      : `<div class="lg"><span class="ph0">${en ? "Logo added with<br>the client's permission" : "Logo lisatakse<br>kliendi loal"}</span></div><div class="bd"><b>${esc(c.name)}</b><a href="/tehtud-tood" hreflang="et">${en ? "See our projects (in Estonian) →" : "Vaata tehtud töid →"}</a></div>`;
    pop.hidden = false;
    const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = r.left + r.width / 2 - pw / 2 + scrollX; left = Math.max(scrollX + 12, Math.min(left, scrollX + document.documentElement.clientWidth - pw - 12));
    const above = r.top - ph - 14 > 130;
    pop.classList.toggle("below", !above);
    pop.style.left = left + "px"; pop.style.top = (above ? r.top + scrollY - ph - 12 : r.bottom + scrollY + 12) + "px";
    pop.style.setProperty("--ax", (r.left + r.width / 2 + scrollX - left) + "px");
  }
  function clHide(now) {
    const go = () => { const p = $("#clpop"); if (p) p.hidden = true; document.querySelectorAll(".cl[aria-expanded=true]").forEach(b => b.setAttribute("aria-expanded", "false")); CL_OPEN = null; };
    clearTimeout(CL_T); if (now) go(); else CL_T = setTimeout(go, 160);
  }
  if (CLIENTS.length) {
    document.addEventListener("mouseover", e => { const b = e.target.closest && e.target.closest(".cl"); if (b) clShow(b); else if (e.target.closest && e.target.closest("#clpop")) clearTimeout(CL_T); });
    document.addEventListener("mouseout", e => { if (e.target.closest && (e.target.closest(".cl") || e.target.closest("#clpop"))) clHide(false); });
    document.addEventListener("focusin", e => { const b = e.target.closest && e.target.closest(".cl"); if (b) clShow(b); });
    // puutekraanil: esimene puudutus avab kaardi, teine viib lehele
    document.addEventListener("click", e => {
      const b = e.target.closest(".cl"); if (b && CL_OPEN !== b && matchMedia("(hover: none)").matches) { e.preventDefault(); clShow(b); return; }
      if (!e.target.closest("#clpop") && !b) clHide(true);
    });
    window.addEventListener("resize", () => clHide(true));
  }

  /* ---------- prototüübi vanad #-aadressid → päris aadressid ---------- */
  function legacyHash() {
    const h = location.pathname === "/" && location.hash.slice(1);
    if (!h) return;
    const map = { avaleht: "/", teenused: "/teenused", ettevottest: "/ettevottest", padevused: "/padevused", ohutus: "/ohutus", kontakt: "/kontakt", karjaar: "/karjaar", "tehtud-tood": "/tehtud-tood", paring: "/paring", haldus: "/haldus",
      en: "/en", "en-services": "/en/services", "en-about": "/en/about", "en-contact": "/en/contact", "en-quote": "/en/quote" };
    const pre = [["teenus-", "/teenused/"], ["paring-", "/paring/"], ["referents-", "/tehtud-tood/"], ["en-service-", "/en/services/"], ["en-quote-", "/en/quote/"]];
    let to = map[h] || null;
    if (!to) for (const [p, u] of pre) if (h.startsWith(p)) { to = u + h.slice(p.length); break; }
    if (to && to !== "/") location.replace(to);
  }
  legacyHash();
  window.addEventListener("hashchange", legacyHash);

  // Halduse töökuulutuse pilt: eelvaade ja lõikamine valitud asendi 3:2 kaadrisse enne saatmist
  const jimg = document.querySelector("input[data-jobimg]");
  if (jimg) {
    const box = document.querySelector("[data-jobimg-preview]"), info = document.querySelector("[data-jobimg-info]");
    const dims = s => s.split("x").map(Number);
    const orient = () => document.querySelector("input[name=orient]:checked");
    let orig = null; // kasutaja valitud originaal, et asendi muutmisel uuesti lõigata
    const run = async () => {
      if (!orig) return;
      const o = orient(), [TW, TH] = dims(o ? o.dataset.size : jimg.dataset.jobimg), [MW, MH] = dims(o ? o.dataset.min : jimg.dataset.jobimgMin);
      info.textContent = "";
      let bmp;
      try { bmp = await createImageBitmap(orig); } catch (e) { info.textContent = "Pilti ei õnnestunud lugeda; see saadetakse muutmata kujul."; return; }
      const r = TW / TH, cw = Math.min(bmp.width, Math.round(bmp.height * r)), ch = Math.round(cw / r);
      if (cw < MW || ch < MH) { info.textContent = `Pilt on liiga väike (${bmp.width} × ${bmp.height} px). Selles asendis on vaja vähemalt ${MW} × ${MH} px.`; return; }
      const ow = Math.min(TW, cw), oh = Math.round(ow / r), cv = document.createElement("canvas");
      cv.width = ow; cv.height = oh; if (TH > TW) cv.className = "v";
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ow, oh);
      ctx.drawImage(bmp, Math.round((bmp.width - cw) / 2), Math.round((bmp.height - ch) / 2), cw, ch, 0, 0, ow, oh);
      box.replaceChildren(cv);
      const blob = await new Promise(res => cv.toBlob(res, "image/jpeg", 0.88));
      const crop = cw !== bmp.width || ch !== bmp.height ? ", lõigatud keskelt 3:2" : "";
      try {
        const dt = new DataTransfer(); dt.items.add(new File([blob], "kuulutus-" + orig.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }));
        jimg.files = dt.files; // ei käivita uut change-sündmust
        info.textContent = `Valitud pilt ${bmp.width} × ${bmp.height} px salvestatakse ${ow} × ${oh} px suurusena${crop}. Eelvaade näitab, kuidas see karjäärilehel välja näeb.`;
      } catch (e) {
        info.textContent = `Valitud pilt ${bmp.width} × ${bmp.height} px saadetakse muutmata kujul${crop ? "; karjäärilehel näidatakse selle keskmist 3:2 osa" : ""}.`;
      }
    };
    jimg.addEventListener("change", () => { orig = (jimg.files && jimg.files[0]) || null; run(); });
    document.querySelectorAll("input[name=orient]").forEach(el => el.addEventListener("change", () => {
      if (orig) return run();
      const img = box.querySelector("img"); if (img) img.classList.toggle("v", el.value === "v"); // olemasoleva pildi kaadri eelvaade
    }));
  }

  // Halduse kinnitusnupud (data-confirm)
  document.addEventListener("submit", e => {
    const b = e.submitter; const msg = (b && b.dataset.confirm) || e.target.dataset.confirm;
    if (msg && !window.confirm(msg)) e.preventDefault();
  });
})();
