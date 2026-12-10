// Halduskeskkonna vaated (serveris renderdatud HTML-vormid).
const ES = require("./data");
const cms = require("./cms");
const inquiries = require("./inquiries");
const mailer = require("./mailer");
const library = require("./library");
const careers = require("./careers");
const translate = require("./translate");
const entra = require("./entra");
const { layout, esc, ic, serviceBody, kb } = require("./render");

const { SVC, RECIPIENTS, FLOW, COMMON } = ES;
const { ROLE_L, STATE_L, FIELD_L, FIELDS, fmt } = cms;

const badge = (l, c) => `<span class="stt ${c}">${esc(l)}</span>`;
const stateBadge = r => badge(STATE_L[r.state], r.state === "avaldatud" ? "ok" : r.state === "tagasi" ? "bad" : "wait");
const dt = s => s ? new Date(s).toLocaleString("et-EE", { timeZone: "Europe/Tallinn", dateStyle: "short", timeStyle: "short" }) : "—";
const csrfField = s => `<input type="hidden" name="_csrf" value="${esc(s.csrf)}">`;

function adminLayout(s, { title, body, tab }) {
  const u = s && s.user;
  const hr = u && ["admin", "hr"].includes(u.role), adm = u && u.role === "admin";
  const tabs = u ? [["/haldus", "yle", "Ülevaade"], ["/haldus/paringud", "paringud", "Päringud"], ...(hr ? [["/haldus/kandideerimised", "kand", "Kandideerimised"], ["/haldus/kuulutused", "kuul", "Töökuulutused"]] : []),
    ["/haldus/referentsid", "ref", "Referentsid"], ["/haldus/dokumendid", "dok", "Dokumendid"], ["/haldus/pildipank", "pildid", "Pildipank"],
    ["/haldus/teavitused", "teavitused", "Teavitused"], ["/haldus/logi", "logi", "Muudatuste logi"], ["/haldus/otsustustabel", "otsus", "Otsustustabel"], ["/haldus/statistika", "stat", "Statistika"],
    ...(adm ? [["/haldus/omanikud", "omanikud", "Omanikud ja kasutajad"], ["/haldus/seaded", "seaded", "Seaded"]] : [])] : [];
  const bar = u ? `<div class="adbar"><div class="wrap"><b>Haldus</b><span>${esc(u.name)} · ${ROLE_L[u.role]}</span>
    ${entra.passwordAllowed(u) ? `<a href="/haldus/parool" class="u-cxfff">Muuda parooli</a>` : ""}
    <form method="post" action="/haldus/logout" class="u-m0">${csrfField(s)}<button class="btn sm ghost" type="submit">Logi välja</button></form>
    ${mailer.configured() ? "" : `<span class="stt bad">E-post seadistamata (SMTP_HOST)</span>`}</div></div>
    <div class="wrap u-pt18"><nav class="adtabs" aria-label="Halduse menüü">${tabs.map(([h, k, l]) => `<a href="${h}"${k === tab ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav></div>` : "";
  return publicLinksInNewTab(layout({ title: `${title} · Haldus`, desc: "", body: bar + body, bodyClass: "inform", noindex: true, scripts: [] }));
}
/** Halduses avanevad avaliku lehe lingid (menüü, logo, jalus, eelvaated) uues vahekaardis, et haldus jääks lahti. */
function publicLinksInNewTab(html) {
  return html.replace(/<a\b([^>]*?)\shref="(\/(?!haldus(?:\/|"|\?))[^"]*)"([^>]*)>/g, (m, pre, href, post) =>
    /\starget=/.test(pre + post) ? m : `<a${pre} href="${href}" target="_blank" rel="noopener"${post}>`);
}

function pageLogin({ error, next, entra: ms, local = "all" }) {
  const pw = `<form class="fbox u-maxw440" method="post" action="/haldus/login">
    <input type="hidden" name="next" value="${esc(next || "")}">
    <div class="fld"><label for="login">Kasutajatunnus või e-post</label><input type="text" id="login" name="login" autocomplete="username" required></div>
    <div class="fld"><label for="password">Parool</label><input type="password" id="password" name="password" autocomplete="current-password" required></div>
    <button class="btn ${ms ? "ghost" : "red"}" type="submit">Logi sisse</button></form>`;
  const msBox = `<div class="fbox u-maxw440"><p>Logige sisse oma E-Service Microsofti kontoga.</p>
    <a class="btn red" href="/haldus/entra/start${next ? "?next=" + esc(encodeURIComponent(next)) : ""}">Logi sisse Microsofti kontoga</a></div>`;
  const body = !ms ? pw : msBox + (local === "off" ? "" : `<details class="u-maxw440 u-mt12"><summary>${local === "admin" ? "Varukonto (peaadministraator)" : "Kasutajatunnuse ja parooliga"}</summary>${pw}</details>`);
  return adminLayout(null, { title: "Sisselogimine", body: `<div class="ph"><div class="wrap"><h1>Haldus</h1><p class="lede">Logige sisse, et näha päringuid ja muuta teenuslehti.</p></div></div>
  <section class="sec u-pt28"><div class="wrap">
    ${error ? `<div class="alert u-m0_0_16 u-maxw440" role="alert"><b>${esc(error)}</b></div>` : ""}
    ${body}</div></section>` });
}

/* ---------- ülevaade ---------- */
function flowLegend(cur) {
  const st = [["mustand", "1. Teenuse omanik", "muudab sisu ja saadab edasi"], ["keel", "2. Turundus kinnitab", "kontrollib keelt ja sisu, avaldab või saadab tagasi"], ["avaldatud", "3. Avaldatud", "ülevaatuse tähtaeg algab uuesti"]];
  const on = k => cur && (cur === k || (cur === "tagasi" && k === "mustand"));
  return `<ol class="wf">${st.map(([k, b, s]) => `<li class="${on(k) ? "on" : ""}"><b>${b}</b><span>${s}</span></li>`).join("")}</ol>`;
}
/* malli täielikkus: iga teenuse leht vastab kuuele küsimusele */
const SIX = [["problem", "Mis probleemi lahendame?"], ["forWho", "Kellele see on?"], ["includes", "Mida teeme"], ["notIncluded", "…ja mida mitte?"], ["order", "Milline on tööprotsess"], ["duration", "…ja kaua võtab?"], ["refs", "Millised tööd seda tõestavad?"], ["contact", "Kes vastutab?"]];
function missing(slug, d) {
  const refs = library.publishedRefs();
  return SIX.filter(([f]) => f === "refs" ? !refs.some(r => r.service === slug || (r.tags || []).includes(slug)) : f === "contact" ? !(d.contact && d.contact.name && d.contact.email) : !(Array.isArray(d[f]) ? d[f].length : String(d[f] || "").trim())).map(x => x[1]);
}
const tplBadge = (slug, d) => { const m = missing(slug, d); return m.length ? badge(`Mall: ${SIX.length - m.length}/${SIX.length}`, "wait") : badge("Mall täielik", "ok"); };
const enBadge = r => !r.live ? badge("Pole avalik", "bad") : r.en.state === "ok" ? badge("EN korras", "ok") : r.en.state === "missing" ? badge("EN puudub", "bad") : badge("EN ülevaatus", "wait");
function pageOverview(s, { newCount, newApps }) {
  const tasks = cms.myTasks(s.user), refTasks = library.refTasks(s.user);
  const rows = cms.allSvc().map(r => { const rs = cms.reviewStatus(r); return `<tr><td><b>${esc(r.published.name)}</b><br><small class="u-cmuted">v${r.version} · iga ${r.interval} kuu järel</small></td><td>${esc(cms.userName(r.owner))}</td><td>${stateBadge(r)}</td><td>${fmt(r.lastReviewed)}</td><td>${fmt(cms.nextReview(r))}</td><td>${badge(rs.l, rs.c)}</td><td>${tplBadge(r.slug, r.draft || r.published)}<br>${enBadge(r)}</td><td><a class="btn sm ghost" href="/haldus/teenused/${r.slug}">Ava</a></td></tr>`; }).join("");
  return adminLayout(s, { title: "Ülevaade", tab: "yle", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap24">
    <div class="ib"><h2 class="u-fs20">Uued päringud</h2><p>${newCount ? `<a href="/haldus/paringud?status=Uus"><b>${newCount}</b> uut päringut ootab vastamist</a>` : "Uusi päringuid pole."}</p></div>
    ${newApps !== null ? `<div class="ib"><h2 class="u-fs20">Uued kandideerimised</h2><p>${newApps ? `<a href="/haldus/kandideerimised"><b>${newApps}</b> uut kandideerimist</a>` : "Uusi kandideerimisi pole."}</p></div>` : ""}
    <div class="ib"><h2 class="u-fs20">Minu ülesanded (${tasks.length + refTasks.length})</h2>${tasks.length + refTasks.length ? `<ul class="tasks">${tasks.map(([slug, name, t, c]) => `<li><span class="stt ${c}">●</span><a href="/haldus/teenused/${slug}">${esc(name)}</a><span>${esc(t)}</span></li>`).join("")}${refTasks.map(r => `<li><span class="stt wait">●</span><a href="/haldus/referentsid?ava=${esc(r.id)}">${esc(r.title)}</a><span>${esc(r.label)}</span></li>`).join("")}</ul>` : "<p>Avatud ülesandeid pole.</p>"}</div>
    <div><h2 class="u-fs22-mb12">Teenuslehed</h2>${flowLegend()}<div class="tblw u-mt14"><table class="resp"><thead><tr><th>Teenus</th><th>Omanik</th><th>Olek</th><th>Viimane ülevaatus</th><th>Järgmine</th><th>Ülevaatus</th><th>Mall · keel</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>
  </div></section>` });
}

/* ---------- päringud ---------- */
const nState = st => badge(st, st === "saadetud" ? "ok" : st === "ootel" ? "wait" : "bad");
function pageInquiries(s, { list, status, q }) {
  return adminLayout(s, { title: "Päringud", tab: "paringud", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap18">
    <form method="get" class="acts u-aiend">
      <div class="fld u-m0"><label for="f_status">Staatus</label><select id="f_status" name="status"><option value="">Kõik</option>${inquiries.STATUSES.map(x => `<option ${x === status ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div class="fld u-m0-minw260"><label for="f_q">Otsi</label><input type="text" id="f_q" name="q" value="${esc(q)}" placeholder="Tunnus, nimi, e-post, teenus"></div>
      <button class="btn ghost" type="submit">Filtreeri</button></form>
    ${s.user.role !== "admin" ? `<p class="note">Näed päringuid, mille saaja või koopia saaja oled sina (${esc(s.user.email || "e-post määramata")}).</p>` : ""}
    <div class="tblw"><table class="resp"><thead><tr><th>Tunnus</th><th>Aeg</th><th>Teenus</th><th>Klient</th><th>Saaja</th><th>Staatus</th><th>Teavitus</th></tr></thead><tbody>
    ${list.length ? list.map(r => `<tr><td><a href="/haldus/paringud/${esc(r.id)}"><b>${esc(r.id)}</b></a></td><td>${dt(r.createdAt)}</td><td>${esc(r.service.name)}</td><td>${esc(r.contact.name)}${r.contact.company ? "<br><small>" + esc(r.contact.company) + "</small>" : ""}</td><td>${esc(RECIPIENTS[r.recipient.to].role)}</td><td>${badge(r.status, r.status === "Uus" ? "wait" : r.status === "Suletud" ? "ok" : "ok")}</td><td>${nState(r.notify.state)}</td></tr>`).join("") : `<tr><td colspan="7">Päringuid ei leitud.</td></tr>`}
    </tbody></table></div></div></section>` });
}
function pageInquiry(s, r) {
  const c = r.contact;
  return adminLayout(s, { title: r.id, tab: "paringud", body: `<div class="ph u-py24"><div class="wrap"><nav class="crumb"><a href="/haldus/paringud">Päringud</a> › <span aria-current="page">${esc(r.id)}</span></nav>
    <h1 class="u-fscl26_3_4vw_36">${esc(r.id)} · ${esc(r.service.name)}</h1><p>${badge(r.status, r.status === "Uus" ? "wait" : "ok")} <small class="u-cmuted">Saabus ${dt(r.createdAt)} · alustatud: ${esc(r.startedFrom)}</small></p></div></div>
  <section class="sec u-pt20"><div class="wrap sv-grid">
    <div class="u-dgrid-gap18">
      <div class="ib"><h2 class="u-fs20">Vastused</h2><div class="sum">${r.answers.map(a => `<div class="r"><span class="q">${esc(a.question)}</span><span class="a u-wsprenwrap">${esc(a.label)}</span></div>`).join("")}</div></div>
      ${r.fileRows.length ? `<div class="ib"><h2 class="u-fs20">Failid</h2><ul class="checks">${r.fileRows.map(f => `<li>${ic("i-file")}<a href="/haldus/paringud/${esc(r.id)}/failid/${f.id}">${esc(f.orig_name)}</a> <small>(${Math.ceil(f.size / 1024)} kB)</small></li>`).join("")}</ul></div>` : ""}
      <details class="ib"><summary>E-kirja sisu ja teavituslogi</summary><pre class="u-wsprenwrap">${esc(ES.emailText(r))}</pre><pre class="u-wsprenwrap">${esc(r.notify.log.join("\n") || "Logi on tühi.")}</pre></details>
    </div>
    <aside class="side u-top16">
      <div class="card"><h3>Klient</h3><p class="who"><b>${esc(c.name)}</b>${c.company ? esc(c.company) : ""}</p>
        <a class="l" href="mailto:${esc(c.email)}?subject=${encodeURIComponent("Re: päring " + r.id)}">${ic("i-mail")}${esc(c.email)}</a>${c.phone ? `<a class="l" href="tel:${esc(c.phone.replace(/\s/g, ""))}">${ic("i-phone")}${esc(c.phone)}</a>` : ""}
        <small>Eelistab: ${c.pref === "tel" ? "telefoni" : "e-posti"}</small></div>
      <div class="card"><h3>Suunamine</h3><p>${esc(RECIPIENTS[r.recipient.to].role)}: ${esc(RECIPIENTS[r.recipient.to].person)}</p>${r.recipient.cc.length ? `<small>Koopia: ${r.recipient.cc.map(k => esc(RECIPIENTS[k].role)).join(", ")}</small>` : ""}
        <p>Teavitus: ${nState(r.notify.state)} (${r.notify.attempts}×)</p>
        <form method="post" action="/haldus/paringud/${esc(r.id)}/teavita">${csrfField(s)}<button class="btn sm ghost" type="submit">Saada teavitus uuesti</button></form></div>
      <div class="card"><h3>Staatus</h3><form method="post" action="/haldus/paringud/${esc(r.id)}/staatus" class="acts">${csrfField(s)}<select name="status" aria-label="Staatus">${inquiries.STATUSES.map(x => `<option ${x === r.status ? "selected" : ""}>${x}</option>`).join("")}</select><button class="btn sm red" type="submit">Salvesta</button></form></div>
      ${s.user.role === "admin" ? `<form method="post" action="/haldus/paringud/${esc(r.id)}/kustuta" data-confirm="Kustutada päring ${esc(r.id)} koos failidega jäädavalt?">${csrfField(s)}<button class="btn sm ghost" type="submit">Kustuta päring</button></form>` : ""}
    </aside></div></section>` });
}

/* ---------- teenuse toimeti ---------- */
function editorHtml(slug, d, ro, langOnly) {
  const dis = ro ? "disabled" : "";
  const ta = (f, v, rows, hint) => `<div class="fld"><label for="ed_${f}">${FIELD_L[f]}</label>${hint ? `<span class="hint">${hint}</span>` : ""}<textarea id="ed_${f}" name="ed_${f}" rows="${rows}" ${dis}>${esc(v)}</textarea></div>`;
  const others = ES.ALL_SERVICES.filter(s => s.slug !== slug);
  return `<div class="ed">
    <div class="fld"><label for="ed_name">${FIELD_L.name}</label><input type="text" id="ed_name" name="ed_name" value="${esc(d.name)}" ${dis}></div>
    ${ta("lead", d.lead, 2)}${ta("problem", d.problem, 3)}${ta("note", d.note, 2, "Valikuline")}
    <div class="row2">${ta("forWho", d.forWho.join("\n"), 5, "Üks rida = üks sihtrühm")}${ta("includes", d.includes.join("\n"), 5, "Üks rida = üks töö")}</div>
    ${ta("notIncluded", (d.notIncluded || []).join("\n"), 3, "Üks rida = üks asi, mida teenus ei hõlma")}
    ${ta("order", d.order.map(x => x.join(" | ")).join("\n"), 4, "Rida: samm | kirjeldus")}
    ${ta("duration", d.duration || "", 2, "Nt tavaline kestus pakkumusest valmimiseni")}
    ${ta("facts", d.facts.map(x => x.slice(1).join(" | ")).join("\n"), 3, "3 rida: pealkiri | kirjeldus (ikoonid jäävad)")}
    <fieldset class="fld"><legend class="u-font500_15_display-mb6">${FIELD_L.related}</legend><span class="hint">Linnuke = näidatakse lehel ja pakutakse vormis lisateenusena${langOnly ? " (turundus saab muuta ainult põhjenduse teksti)" : ""}</span>
      <div class="relx">${others.map(s => { const cur = d.related.find(x => x[0] === s.slug); return `<label><input type="checkbox" name="rel" value="${s.slug}" ${cur ? "checked" : ""} ${ro || langOnly ? "disabled" : ""}><span>${esc(s.name)}</span><input type="text" name="relwhy_${s.slug}" value="${esc(cur ? cur[1] : "")}" placeholder="Miks koos?" aria-label="Miks koos: ${esc(s.name)}" ${ro ? "disabled" : ""}></label>`; }).join("")}</div></fieldset>
    <fieldset class="fld"><legend class="u-font500_15_display-mb6">${FIELD_L.contact}</legend><div class="row2">
      ${[["name", "Nimi"], ["role", "Roll"], ["email", "E-post"], ["phone", "Telefon"]].map(([k, l]) => `<div class="fld"><label for="ed_c_${k}">${l}</label><input type="text" id="ed_c_${k}" name="ed_c_${k}" value="${esc(d.contact[k])}" ${ro || (langOnly && k !== "role") ? "disabled" : ""}></div>`).join("")}</div></fieldset>
  </div>`;
}
function diffHtml(a, b) {
  const show = (f, x) => f === "contact" ? Object.values(x).join(" · ") : Array.isArray(x) ? x.map(y => Array.isArray(y) ? (f === "related" ? (SVC[y[0]] ? SVC[y[0]].name : y[0]) + ": " + y[1] : y.filter(Boolean).slice(f === "facts" ? 1 : 0).join(" – ")) : y).join("\n") : x;
  const ch = FIELDS.filter(f => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
  if (!ch.length) return `<p class="note">Avaldatud versiooniga võrreldes muudatusi ei ole.</p>`;
  return `<div class="diff">${ch.map(f => `<div class="dr"><b>${FIELD_L[f]}</b><pre class="old">${esc(show(f, a[f]))}</pre><pre class="new">${esc(show(f, b[f]))}</pre></div>`).join("")}</div>`;
}
function pageService(s, slug, { error, notice, enMsg } = {}) {
  const u = s.user, r = cms.svc(slug), rs = cms.reviewStatus(r), d = r.draft || r.published;
  const editable = cms.can.edit(u, r) && r.state !== "avaldatud", langMode = cms.can.lang(u, r);
  const btn = (a, l, cls = "ghost", confirm) => `<button class="btn ${cls}" type="submit" name="action" value="${a}" ${confirm ? `data-confirm="${esc(confirm)}"` : ""}>${l}</button>`;
  const acts = [];
  if (cms.can.edit(u, r) && r.state === "avaldatud") acts.push(btn("startEdit", "Muuda sisu", "red"));
  if (cms.can.review(u, r)) acts.push(btn("review", "Kinnitan, et sisu on ajakohane"));
  if (editable) acts.push(btn("saveDraft", "Salvesta mustand"), btn("submit", "Saada turundusele kinnitamiseks", "red"), btn("discard", "Loobu muudatustest", "sm back", "Loobuda kõigist mustandi muudatustest?"));
  if (langMode) acts.push(btn("langSave", "Salvesta parandused"), btn("publish", "Kinnita ja avalda", "red", "Avaldada muudatus kodulehel?"));
  const why = !acts.length ? (r.state === "keel" ? "Muudatus ootab turunduse kinnitust. Seda saab nüüd muuta ainult turundus." : `Sul ei ole selle teenuse muutmise õigust. Omanik: ${cms.userName(r.owner)}.`) : "";
  const refs = library.publishedRefs().filter(x => x.service === slug || (x.tags || []).includes(slug));
  const preview = serviceBody({ ...SVC[slug], ...JSON.parse(JSON.stringify(d)), slug }, d.related, "et", refs);
  const miss = missing(slug, d);
  const hist = cms.history(slug);
  return adminLayout(s, { title: r.published.name, tab: "yle", body: `<div class="ph u-py24"><div class="wrap"><nav class="crumb"><a href="/haldus">Ülevaade</a> › <span aria-current="page">${esc(r.published.name)}</span></nav>
    <div class="row"><div><h1 class="u-fscl26_3_4vw_38">${esc(d.name)}</h1>
    <p>${stateBadge(r)} ${badge("Ülevaatus: " + rs.l, rs.c)} <small class="u-cmuted">Omanik: <b>${esc(cms.userName(r.owner))}</b> · viimati üle vaadatud ${fmt(r.lastReviewed)} · järgmine ${fmt(cms.nextReview(r))} · versioon ${r.version}</small></p></div>
    ${r.live ? `<a class="btn sm ghost" href="/teenused/${slug}" target="_blank" rel="noopener">Vaata avalikku lehte</a>` : badge("Pole avalik", "bad")}</div></div></div>
  <section class="sec u-pt20"><div class="wrap"><form method="post" action="/haldus/teenused/${slug}" class="u-dgrid-gap22">${csrfField(s)}
    ${flowLegend(r.state)}
    ${notice ? `<p class="note">${esc(notice)}</p>` : ""}
    ${miss.length ? `<div class="note"><b>Mall on täitmata (${SIX.length - miss.length}/${SIX.length}).</b> Puudu: ${miss.map(esc).join(", ")}.${miss.includes("Millised tööd seda tõestavad?") ? " Referentsid lisanduvad referentside haldusest." : ""} Täitmata osa avalikul lehel ei kuvata.</div>` : ""}
    ${r.state === "tagasi" ? `<div class="alert"><b>Turunduse kommentaar</b><span>${esc(r.comment)}</span></div>` : ""}
    <div class="acts">${acts.join("")}</div>${why ? `<p class="note">${esc(why)}</p>` : ""}${error ? `<p class="err" role="alert">${ic("i-alert")}${esc(error)}</p>` : ""}
    ${langMode ? `<div class="ib"><h2 class="u-fs20">Muudatused avaldatud versiooniga võrreldes</h2>${diffHtml(r.published, r.draft)}
      <div class="fld"><label for="langComment">Kommentaar omanikule (tagasi saatmisel kohustuslik)</label><textarea id="langComment" name="langComment" rows="2"></textarea></div>
      <div>${btn("reject", "Saada tagasi omanikule")}</div></div>` : ""}
    ${(r.state === "tagasi" || r.state === "mustand") && r.draft ? `<details class="ib"><summary>Muudatused avaldatud versiooniga võrreldes</summary>${diffHtml(r.published, r.draft)}</details>` : ""}
    <div class="ib"><h2 class="u-fs20">${editable ? "Muuda sisu" : langMode ? "Kontrolli ja paranda" : "Sisu"}${r.draft && !editable && !langMode ? " (mustand)" : ""}</h2>${editorHtml(slug, d, !(editable || langMode), langMode)}</div>
  </form>
    ${enSection(s, r, enMsg)}
    <details class="ib u-mt22"><summary>Eelvaade${r.draft ? " (salvestatud mustand)" : ""}</summary><div class="pvbox">${preview}</div></details>
    <div class="ib u-mt22"><h2 class="u-fs20">Ajalugu</h2><div class="tblw"><table><tbody>${hist.map(h => `<tr><td>${dt(h.at.length > 10 ? h.at : h.at + "T12:00:00Z")}</td><td>${esc(cms.userName(h.by_user))}</td><td>${esc(h.act)}</td></tr>`).join("")}</tbody></table></div></div>
  </div></section>` });
}

function enSection(s, r, msg) {
  if (!r.live) return "";
  const en = r.en, canEd = ["lang", "admin"].includes(s.user.role), st = cms.settings();
  const stB = en.state === "ok" ? badge("EN avaldatud", "ok") : en.state === "missing" ? badge("EN puudub", "bad") : badge("EN vajab ülevaatust", "wait");
  const rows = cms.TR_FIELDS.filter(f => f !== "related" || (r.published.related || []).length).map(f => {
    const stale = (en.stale || []).includes(f), sug = en.sugg && en.sugg[f] !== undefined, val = cms.toTxt(f, en.work ? en.work[f] : "");
    return `<div class="trr ${stale ? "stale" : ""}"><div><b>${esc(cms.TR_L(f))}</b>${stale ? ` ${badge("muutunud", "wait")}` : ""}${en.edited[f] ? ` ${badge("käsitsi parandatud", "ok")}` : ""}<pre>${esc(cms.toTxt(f, cms.etVal(r.published, f)))}</pre></div>
      <div><textarea name="tr_${f}" aria-label="EN: ${esc(cms.TR_L(f))}" rows="${Math.min(8, Math.max(2, val.split("\n").length + 1))}" ${canEd ? "" : "disabled"}>${esc(val)}</textarea>${sug ? `<p class="sugg"><b>Masintõlke ettepanek:</b> ${esc(cms.toTxt(f, en.sugg[f]))} <button type="submit" class="btn sm ghost" name="action" value="usesugg:${f}">Kasuta</button></p>` : ""}</div></div>`; }).join("");
  return `<form method="post" action="/haldus/teenused/${r.slug}/en" class="u-mt22">${csrfField(s)}<details class="ib" ${en.state !== "ok" || msg ? "open" : ""}><summary>Ingliskeelne versioon ${stB}</summary>
    <p class="u-fs14-cmuted">Eestikeelse lehe avaldamisel tõlgitakse muutunud väljad automaatselt${st.autoTranslate ? "" : " (praegu välja lülitatud)"} ja märgitakse ülevaatamiseks. Käsitsi parandatud välju masintõlge üle ei kirjuta. Automaatne avaldamine: <b>${st.autoPublishEn ? "sees" : "väljas"}</b>.${translate.available() ? "" : " <b>Automaattõlge pole seadistatud</b> (ANTHROPIC_API_KEY puudub) – tõlke saab sisestada käsitsi."}</p>
    ${msg ? `<p class="err" role="alert">${ic("i-alert")}${esc(msg)}</p>` : ""}
    <div class="trg">${rows}</div>
    ${canEd ? `<div class="acts u-mt12"><button class="btn ghost" type="submit" name="action" value="auto">Tõlgi automaatselt${en.pub ? " (muutunud väljad)" : ""}</button><button class="btn ghost" type="submit" name="action" value="save">Salvesta tõlge</button><button class="btn red" type="submit" name="action" value="pub">Avalda EN</button></div>` : `<p class="note">Tõlget saab muuta ja avaldada turundus.</p>`}
  </details></form>`;
}

/* ---------- teavitused, logi, otsustustabel, statistika ---------- */
function pageNotifications(s) {
  const n = cms.notifications();
  return adminLayout(s, { title: "Teavitused", tab: "teavitused", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap12">
    ${n.length ? n.map(x => `<div class="ib"><div class="u-dflex-jcspacenbetween-gap10-fxwwrap"><b class="u-ffdisplay">${esc(x.subject)}</b><small>${dt(x.at)} · ${esc(x.state)}</small></div><small>Saaja: ${esc(x.recipients.join(", "))}</small><p>${esc(x.body)}</p></div>`).join("") : "<p>Teavitusi pole.</p>"}
  </div></section>` });
}
function pageLog(s) {
  const all = cms.history();
  return adminLayout(s, { title: "Muudatuste logi", tab: "logi", body: `<section class="sec u-pt24"><div class="wrap"><div class="tblw"><table><thead><tr><th>Aeg</th><th>Teenus</th><th>Kes</th><th>Tegevus</th></tr></thead><tbody>
    ${all.map(h => `<tr><td>${dt(h.at.length > 10 ? h.at : h.at + "T12:00:00Z")}</td><td>${esc(SVC[h.slug] ? SVC[h.slug].name : h.slug)}</td><td>${esc(cms.userName(h.by_user))}</td><td>${esc(h.act)}</td></tr>`).join("")}</tbody></table></div></div></section>` });
}
function condText(c) {
  if (!c) return "alati";
  if (c.all) return c.all.map(condText).join(" JA ");
  if (c.any) return "(" + c.any.map(condText).join(" VÕI ") + ")";
  const lab = v => { const q = [...Object.values(FLOW).flatMap(f => f.q), ...COMMON].find(q => q.id === c.q); return q && q.opts ? (q.opts.find(x => x.v === v) || {}).l || v : v; };
  const vals = c.in || c.not;
  return `<code>${c.q}</code> ${c.in ? "=" : "≠"} ${vals.length > 3 && c.q === "loc" ? "Lõuna-Eesti maakond" : vals.map(lab).map(esc).join(" / ")}`;
}
function pageDecisionTable(s) {
  const rows = Object.entries(FLOW).map(([slug, f]) => {
    const name = ES.svcName(slug);
    const qs = f.q.map(q => `<tr><td>${esc(name)}</td><td><code>${q.id}</code></td><td>${q.type === "info" ? "<i>Teade:</i> " : ""}${esc(q.text)}</td><td>${q.opts ? q.opts.map(x => esc(x.l)).join(" · ") : q.type === "info" ? "—" : "vabatekst"}</td><td>${condText(q.when)}</td></tr>`).join("");
    const rt = f.route.map(r => `${condText(r.when)} → <b>${esc(RECIPIENTS[r.to].role)}</b> (${esc(RECIPIENTS[r.to].email)})`).join("<br>") + (f.cc.length ? "<br><i>Koopia:</i> " + f.cc.map(r => `${condText(r.when)} → ${esc(RECIPIENTS[r.to].role)}`).join("<br>") : "");
    const xq = ES.extraQ(slug);
    const xr = xq ? `<tr><td>${esc(name)}</td><td><code>extra</code></td><td>${esc(xq.text)} <i>(valikuline, mitu)</i></td><td>${xq.opts.map(x => esc(x.l)).join(" · ")}</td><td>alati · iga valik lisab selle teenuse vastutaja koopiasse</td></tr>` : "";
    return qs + xr + `<tr class="u-bgxFFFBEA"><td>${esc(name)}</td><td colspan="4"><b>Saaja:</b> ${rt}</td></tr>`;
  }).join("");
  return adminLayout(s, { title: "Otsustustabel", tab: "otsus", body: `<section class="sec tp u-pt24"><div class="wrap">
    <p class="u-fs14-cmuted-mb10">Kõigil teenustel peale „Vajan abi“ järgnevad ühised sammud: <code>loc</code> maakond, <code>time</code> algusaeg, <code>desc</code> lisainfo ja failid, siis kontakt ja kokkuvõte. Reeglite muutmiseks muuda faili <code>site/data.js</code>.</p>
    <div class="tblw"><table><thead><tr><th>Teenus</th><th>ID</th><th>Küsimus</th><th>Vastusevariandid</th><th>Näidatakse, kui</th></tr></thead><tbody>${rows}</tbody></table></div></div></section>` });
}
function pageStats(s) {
  const fun = inquiries.funnel(), g = library.goals();
  const sum = p => Object.entries(g).filter(([k]) => k.startsWith(p)).reduce((n, [, v]) => n + v, 0);
  const rows = [["Ehitaja ja arendaja", "Müügipäring failiga", g["müügipäring_failiga"] || 0], ["Hoone omanik ja haldur", "Käidupäring", g["käidupäring"] || 0], ["Hoone omanik ja haldur", "Kõne 24/7 numbrile", g["kõne_24/7"] || 0],
    ["Avalik sektor ja võrguettevõte", "Dokumentide allalaadimine", g["dok_allalaadimine"] || 0], ["Avalik sektor ja võrguettevõte", "E-kiri kontaktisikule", g["e-kiri"] || 0],
    ["Eraklient ja väikeettevõte", "Müügipäring (kokku)", g["müügipäring"] || 0], ["Kõik", "Üldpäring (vajan abi)", g["üldpäring"] || 0], ["Kõik", "Muu kõne", g["kõne_muu"] || 0], ["Kandidaat ja praktikant", "Kandideerimine (kokku)", sum("kandideerimine|")]];
  const ch = Object.entries(g).filter(([k]) => k.startsWith("kandideerimine|")).map(([k, n]) => `<tr><td></td><td>· allikas: ${esc(k.split("|")[1])}</td><td>${n}</td></tr>`).join("");
  return adminLayout(s, { title: "Statistika", tab: "stat", body: `<section class="sec tp u-pt24"><div class="wrap u-dgrid-gap28">
    <div><h2 class="u-fs22-mb6">Eesmärgid teekondade kaupa</h2><p class="u-fs14-cmuted-mb10">Iga sihtrühma teekonna viimane samm. Isikuandmeid ei salvestata.</p>
      <div class="tblw"><table><thead><tr><th>Teekond</th><th>Eesmärk</th><th>Kordi</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}${ch}</tbody></table></div></div>
    <div><h2 class="u-fs22-mb6">Vormi lehtri loendur</h2>
    <p class="u-fs14-cmuted-mb10">Teenus · keel · samm. Nime, kontakte, faile ega vabateksti ei salvestata.</p>
    <div class="tblw"><table><thead><tr><th>Teenus</th><th>Keel</th><th>Samm</th><th>Kordi</th></tr></thead><tbody>${fun.map(({ k, n }) => { const [sv, l, st] = k.split("|"); return `<tr><td>${esc(sv === "-" ? "—" : ES.svcName(sv))}</td><td>${esc(l)}</td><td>${esc(st)}</td><td>${n}</td></tr>`; }).join("") || `<tr><td colspan="4">Andmed puuduvad</td></tr>`}</tbody></table></div></div></div></section>` });
}

/* ---------- seaded, omanikud ja kasutajad ---------- */
const msgs = (notice, error) => `${notice ? `<p class="note">${esc(notice)}</p>` : ""}${error ? `<div class="alert" role="alert"><b>${esc(error)}</b></div>` : ""}`;
function pageSettings(s, { notice, error } = {}) {
  const st = cms.settings(), num = (id, name, label, hint = "") => `<div class="fld"><label for="${id}">${label}</label><input type="text" inputmode="numeric" id="${id}" name="${name}" value="${esc(st[name])}">${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
  return adminLayout(s, { title: "Seaded", tab: "seaded", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap24-maxw900">${msgs(notice, error)}
    <form class="ib" method="post" action="/haldus/seaded">${csrfField(s)}<h2 class="u-fs20">Ülevaatuse ja teavituste reeglid</h2>
      <div class="row2">${num("st_remind", "remindDays", "Meeldetuletus enne tähtaega (päeva)")}${num("st_esc", "escalateDays", "Eskalatsioon adminile pärast tähtaega (päeva)")}
      ${num("st_lang", "langSlaDays", "Turunduse kontrolli ootamise piir (päeva)")}
      <div class="fld"><label for="st_mail">Administraatori e-post (eskalatsioonid)</label><input type="email" id="st_mail" name="adminEmail" value="${esc(st.adminEmail)}"></div></div>
      <h3 class="u-mt10">Failid ja säilitamine</h3>
      <div class="row2">${num("st_mb", "maxFileMB", "Lisatava faili suurim maht (MB)", "Kehtib kõigile üleslaadimistele: päringu failid, CV, video, pildid, dokumendid. Ülempiir 20 MB.")}
      ${num("st_ret", "retentionMonths", "Päringute säilitamine (kuud, 0 = lõputult)", "Kehtib ka kandideerimistele, kui kandidaat lubas andmeid säilitada.")}
      ${num("st_app", "appRetentionMonths", "Kandideerimiste säilitamine ilma nõusolekuta (kuud)")}</div>
      <h3 class="u-mt10">Tõlkimine</h3>
      <label class="cons"><input type="checkbox" name="autoTranslate" value="1" ${st.autoTranslate ? "checked" : ""}><span>Tõlgi automaatselt, kui eestikeelne sisu avaldatakse või muutub${translate.available() ? "" : " (vajab serveris ANTHROPIC_API_KEY-d)"}</span></label>
      <label class="cons"><input type="checkbox" name="autoPublishEn" value="1" ${st.autoPublishEn ? "checked" : ""}><span>Avalda ingliskeelne tõlge automaatselt (muidu ootab turunduse ülevaatust). Masintõlge läheb siis avalikuks ilma inimese kontrollita; turundus saab teavituse üle vaatamiseks.</span></label>
      <details><summary>Terminibaas (${ES.TERMS.length} mõistet)</summary><table>${ES.TERMS.map(([x, y]) => `<tr><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join("")}</table></details>
      <p class="u-cmuted-fs14_5-m10_0">Teenuste omanikud ja kasutajad on vahelehel „Omanikud ja kasutajad“.</p>
      <button class="btn red u-jsstart" type="submit">Salvesta seaded</button></form>
  </div></section>` });
}
function pageOwners(s, { notice, error } = {}) {
  const users = cms.users(), owners = users.filter(u => u.role === "owner"), cnt = id => cms.allSvc().filter(r => r.owner === id).length;
  return adminLayout(s, { title: "Omanikud ja kasutajad", tab: "omanikud", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap24-maxw960">${msgs(notice, error)}
    <form class="ib" method="post" action="/haldus/omanikud">${csrfField(s)}<h2 class="u-fs20">Teenuste omanikud ja ülevaatuse intervall</h2>
      <p class="u-cmuted-fs14_5-mn4_0_6">Omanik muudab teenuse lehe sisu ja vastutab ülevaatuse eest. Omaniku vahetus läheb muudatuste logisse ja uus omanik saab teavituse.</p>
      <div class="tblw"><table><thead><tr><th>Teenus</th><th>Omanik</th><th>Intervall</th><th>Järgmine ülevaatus</th></tr></thead><tbody>${cms.allSvc().map(r => `<tr><td>${esc(r.published.name)}</td>
        <td><select name="own_${r.slug}" aria-label="Omanik: ${esc(r.published.name)}"><option value="">Määramata</option>${owners.map(u => `<option value="${u.id}" ${u.id === r.owner ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></td>
        <td><select name="int_${r.slug}" aria-label="Intervall: ${esc(r.published.name)}">${[3, 6, 12].map(m => `<option value="${m}" ${m === r.interval ? "selected" : ""}>${m} kuud</option>`).join("")}</select></td><td>${fmt(cms.nextReview(r))}</td></tr>`).join("")}</tbody></table></div>
      <button class="btn red u-jsstart" type="submit">Salvesta omanikud</button></form>
    <div class="ib"><h2 class="u-fs20">Kasutajad</h2>
      <p class="u-cmuted-fs14_5-mn4_0_6">${entra.enabled() ? `Kasutajad logivad sisse Microsofti kontoga, mille e-post on siin kirjas (esimesel sisselogimisel konto seotakse; e-posti muutmine tühistab sidumise).${entra.localLogin() === "all" ? " Parooliga saab samuti sisse logida." : entra.localLogin() === "admin" ? " Parool kehtib ainult varukontol <code>admin</code>." : " Parooliga sisselogimine on välja lülitatud."}` : "Sisse saab logida kasutaja, kellele on määratud parool."} Teenuse omanikuks saab valida rolliga „Teenuse omanik“ kasutaja.</p>
      <div class="tblw"><table><thead><tr><th>Tunnus</th><th>Nimi</th><th>Roll</th><th>E-post</th><th>Teenuseid</th><th>Parool</th>${entra.enabled() ? "<th>Microsoft</th>" : ""}<th></th></tr></thead><tbody>${users.map(u => `<tr><td><code>${esc(u.id)}</code></td><td>${esc(u.name)}</td><td>${cms.ROLE_L[u.role]}</td><td>${esc(u.email || "—")}</td><td>${u.role === "owner" ? cnt(u.id) : ""}</td><td>${u.has_pw ? badge("määratud", "ok") : badge("puudub", "bad")}</td>${entra.enabled() ? `<td>${u.has_entra ? badge("seotud", "ok") : u.email ? badge("esimesel sisselogimisel", "wait") : badge("e-post puudub", "bad")}</td>` : ""}
        <td>${u.id !== "admin" && u.id !== s.user.id && !cnt(u.id) ? `<form method="post" action="/haldus/kasutajad/${esc(u.id)}/eemalda" data-confirm="Eemaldada kasutaja ${esc(u.name)}?" class="u-m0">${csrfField(s)}<button class="btn sm ghost" type="submit">Eemalda</button></form>` : ""}</td></tr>`).join("")}</tbody></table></div>
      <form method="post" action="/haldus/kasutajad" class="u-dgrid-gap4">${csrfField(s)}<h3 class="u-mt12">Lisa või muuda kasutajat</h3>
        <div class="row2"><div class="fld"><label for="u_id">Kasutajatunnus</label><input type="text" id="u_id" name="id" required pattern="[a-z0-9._-]{2,40}"><span class="hint">Olemasoleva tunnusega kasutaja andmed muudetakse.</span></div>
        <div class="fld"><label for="u_name">Nimi</label><input type="text" id="u_name" name="name" required></div>
        <div class="fld"><label for="u_role">Roll</label><select id="u_role" name="role">${Object.entries(cms.ROLE_L).map(([k, l]) => `<option value="${k}" ${k === "owner" ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="fld"><label for="u_email">E-post</label><input type="email" id="u_email" name="email"></div>
        <div class="fld"><label for="u_pw">Uus parool <span class="hint">(valikuline, vähemalt 10 märki)</span></label><input type="password" id="u_pw" name="password" autocomplete="new-password"></div></div>
        <button class="btn ghost u-jsstart" type="submit">Salvesta kasutaja</button></form></div>
  </div></section>` });
}
function pagePassword(s, { notice, error } = {}) {
  return adminLayout(s, { title: "Muuda parooli", tab: "", body: `<section class="sec u-pt24"><div class="wrap"><form class="fbox u-maxw440" method="post" action="/haldus/parool">${csrfField(s)}
    <h1 class="u-fs26-mb14">Muuda parooli</h1>
    ${notice ? `<p class="note">${esc(notice)}</p>` : ""}${error ? `<div class="alert u-m0_0_12" role="alert"><b>${esc(error)}</b></div>` : ""}
    <div class="fld"><label for="pw_old">Praegune parool</label><input type="password" id="pw_old" name="old" autocomplete="current-password" required></div>
    <div class="fld"><label for="pw_new">Uus parool <span class="hint">(vähemalt 10 märki)</span></label><input type="password" id="pw_new" name="new" autocomplete="new-password" required minlength="10"></div>
    <button class="btn red" type="submit">Salvesta</button></form></div></section>` });
}

/* ---------- kandideerimised ja töökuulutused ---------- */
const appSt = st => badge(st, st === "Uus" ? "wait" : st === "Suletud" ? "ok" : "ok");
function pageApplications(s) {
  const list = careers.list();
  return adminLayout(s, { title: "Kandideerimised", tab: "kand", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap14">
    <p class="u-fs14-cmuted">Nõusolekuta kandideerimised kustuvad ${cms.settings().appRetentionMonths} kuu pärast automaatselt.</p>
    <div class="tblw"><table class="resp"><thead><tr><th>Tunnus</th><th>Aeg</th><th>Nimi</th><th>Valdkond</th><th>Failid</th><th>Staatus</th><th>Teavitus</th></tr></thead><tbody>
    ${list.length ? list.map(a => `<tr><td><a href="/haldus/kandideerimised/${esc(a.id)}"><b>${esc(a.id)}</b></a></td><td>${dt(a.created_at)}</td><td>${esc(a.name)}</td><td>${esc(a.role)}</td><td>${a.files.length}${a.files.some(f => f.kind === "video") || a.video_link ? " · video" : ""}</td><td>${appSt(a.status)}</td><td>${nState(a.notify_state)}</td></tr>`).join("") : `<tr><td colspan="7">Kandideerimisi pole.</td></tr>`}
    </tbody></table></div></div></section>` });
}
function pageApplication(s, a) {
  const fl = kind => a.files.filter(f => f.kind === kind).map(f => `<li>${ic(kind === "video" ? "i-play" : "i-file")}<a href="/haldus/kandideerimised/${esc(a.id)}/failid/${f.id}">${esc(f.orig_name)}</a> <small>(${kb(f.size)})</small></li>`).join("");
  return adminLayout(s, { title: a.id, tab: "kand", body: `<div class="ph u-py24"><div class="wrap"><nav class="crumb"><a href="/haldus/kandideerimised">Kandideerimised</a> › <span aria-current="page">${esc(a.id)}</span></nav>
    <h1 class="u-fscl26_3_4vw_36">${esc(a.name)} · ${esc(a.role)}</h1><p>${appSt(a.status)} <small class="u-cmuted">Saabus ${dt(a.created_at)}${a.source ? " · allikas: " + esc(a.source) : ""} · ${a.keep ? "nõus säilitamisega tulevasteks konkurssideks" : "säilitamisega pole nõus"}</small></p></div></div>
  <section class="sec u-pt20"><div class="wrap sv-grid">
    <div class="u-dgrid-gap18">
      ${a.msg ? `<div class="ib"><h2 class="u-fs20">Tutvustus</h2><p class="u-wsprenwrap">${esc(a.msg)}</p></div>` : ""}
      <div class="ib"><h2 class="u-fs20">CV ja dokumendid</h2><ul class="checks">${fl("files") || "<li>—</li>"}</ul></div>
      ${a.video_link || a.files.some(f => f.kind === "video") ? `<div class="ib"><h2 class="u-fs20">Video</h2><ul class="checks">${fl("video")}${a.video_link && /^https?:\/\//.test(a.video_link) ? `<li>${ic("i-play")}<a href="${esc(a.video_link)}" target="_blank" rel="noopener noreferrer">${esc(a.video_link)}</a></li>` : ""}</ul></div>` : ""}
      <details class="ib"><summary>Teavituslogi</summary><pre class="u-wsprenwrap">${esc(a.notify_log.join("\n") || "Logi on tühi.")}</pre></details>
    </div>
    <aside class="side u-top16">
      <div class="card"><h3>Kandidaat</h3><p class="who"><b>${esc(a.name)}</b></p><a class="l" href="mailto:${esc(a.email)}">${ic("i-mail")}${esc(a.email)}</a><a class="l" href="tel:${esc(a.phone.replace(/\s/g, ""))}">${ic("i-phone")}${esc(a.phone)}</a></div>
      <div class="card"><h3>Staatus</h3><form method="post" action="/haldus/kandideerimised/${esc(a.id)}/staatus" class="acts">${csrfField(s)}<select name="status" aria-label="Staatus">${careers.STATUSES.map(x => `<option ${x === a.status ? "selected" : ""}>${x}</option>`).join("")}</select><button class="btn sm red" type="submit">Salvesta</button></form>
        <form method="post" action="/haldus/kandideerimised/${esc(a.id)}/teavita">${csrfField(s)}<button class="btn sm ghost" type="submit">Saada teavitus uuesti</button></form></div>
      <form method="post" action="/haldus/kandideerimised/${esc(a.id)}/kustuta" data-confirm="Kustutada kandideerimine ${esc(a.id)} koos failidega jäädavalt?">${csrfField(s)}<button class="btn sm ghost" type="submit">Kustuta kandideerimine</button></form>
    </aside></div></section>` });
}
/** Kuulutuse pildi väli: asend (rõhtne/püstine 3:2), soovituslik suurus, kuidas pilti kuvatakse ja eelvaade. */
function jobImageField(ed) {
  const H = careers.JOB_IMG.h, cur = ed.id && ed.image, o = careers.jobOrient(ed), I = careers.JOB_IMG[o];
  const line = x => `<b>${x.label}</b>: soovituslik <b>${x.w} × ${x.h} px</b> (vähemalt ${x.minW} × ${x.minH} px); karjäärilehel <b>${x.showW} × ${x.showH} px</b>, mobiilis ${x.mobile}.`;
  return `<div class="fld"><label for="jb_img">Pilt <span class="hint">(valikuline)</span></label>
    <div class="toggles" role="radiogroup" aria-label="Pildi asend">${Object.entries(careers.JOB_IMG).map(([k, x]) => `<label><input type="radio" name="orient" value="${k}" data-size="${x.w}x${x.h}" data-min="${x.minW}x${x.minH}" ${k === o ? "checked" : ""}>${x.label} 3:2 (${x.w} × ${x.h} px)</label>`).join("")}</div>
    <p class="hint" id="jb_img_hint">${Object.values(careers.JOB_IMG).map(line).join("<br>")}<br>JPG, PNG või WebP, kuni ${esc(cms.settings().maxFileMB)} MB. Pilt on kuulutuse vasakul ääres. Teistsuguse kujuga pildist kasutatakse keskmist 3:2 osa; brauser lõikab ja vähendab pildi enne saatmist ise valitud asendi järgi.</p>
    <div class="jimgp" data-jobimg-preview>${cur ? `<img class="jimg${o === "v" ? " v" : ""}" src="/haldus/failid/kuulutus/${esc(ed.id)}" alt="Praegune pilt" width="${I.w}" height="${I.h}">` : ""}</div>
    <p class="hint" data-jobimg-info aria-live="polite"></p>
    <input type="file" id="jb_img" name="image" accept="image/jpeg,image/png,image/webp" aria-describedby="jb_img_hint" data-jobimg="${H.w}x${H.h}" data-jobimg-min="${H.minW}x${H.minH}">
    ${cur ? `<label class="cons"><input type="checkbox" name="delimage" value="1"><span>Eemalda praegune pilt</span></label>` : ""}</div>`;
}
function pageJobs(s, { edit, error } = {}) {
  const ed = edit || { id: "", title: "", location: "", type: careers.JOB_TYPES[0], deadline: (() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10); })(), descr: "" };
  const now = cms.today();
  return adminLayout(s, { title: "Töökuulutused", tab: "kuul", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap18">
    <form class="ib u-maxw760" method="post" action="/haldus/kuulutused" enctype="multipart/form-data">${csrfField(s)}<input type="hidden" name="id" value="${esc(ed.id)}"><h2 class="u-fs20">${ed.id ? "Muuda kuulutust" : "Uus kuulutus"}</h2>${error ? `<p class="err" role="alert">${ic("i-alert")}${esc(error)}</p>` : ""}
      <div class="row2"><div class="fld"><label for="jb_title">Ametikoht *</label><input type="text" id="jb_title" name="title" value="${esc(ed.title)}" required></div><div class="fld"><label for="jb_loc">Asukoht</label><input type="text" id="jb_loc" name="location" value="${esc(ed.location)}" placeholder="nt Tallinn"></div>
      <div class="fld"><label for="jb_type">Tüüp</label><select id="jb_type" name="type">${careers.JOB_TYPES.map(x => `<option ${x === ed.type ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="fld"><label for="jb_dl">Kandideerimise tähtaeg *</label><input type="date" id="jb_dl" name="deadline" value="${esc(ed.deadline)}" required></div></div>
      <div class="fld"><label for="jb_desc">Lühikirjeldus</label><textarea id="jb_desc" name="descr" rows="3">${esc(ed.descr)}</textarea></div>
      ${jobImageField(ed)}
      <div class="acts"><button class="btn red" type="submit">${ed.id ? "Salvesta" : "Avalda kuulutus"}</button>${ed.id ? `<a class="btn ghost" href="/haldus/kuulutused">Tühista</a>` : ""}</div>
      <p class="hint u-fs13_5-cmuted">Kuulutus kaob karjäärilehelt ise, kui tähtaeg möödub.</p></form>
    <div class="tblw"><table><thead><tr><th>Ametikoht</th><th>Asukoht · tüüp</th><th>Tähtaeg</th><th>Olek</th><th></th></tr></thead><tbody>${careers.jobs().map(j => `<tr><td><b>${esc(j.title)}</b>${j.image ? ` ${badge("pildiga", "ok")}` : ""}</td><td>${esc([j.location, j.type].filter(Boolean).join(" · "))}</td><td>${fmt(j.deadline)}</td><td>${j.deadline >= now ? badge("Avaldatud", "ok") : badge("Aegunud, peidetud", "bad")}</td>
      <td class="u-wsnowrap"><a class="btn sm ghost" href="/haldus/kuulutused?muuda=${esc(j.id)}">Muuda</a> <form method="post" action="/haldus/kuulutused/${esc(j.id)}/eemalda" class="u-dinline" data-confirm="Eemaldada kuulutus?">${csrfField(s)}<button class="btn sm ghost" type="submit">Eemalda</button></form></td></tr>`).join("") || `<tr><td colspan="5">Kuulutusi pole.</td></tr>`}</tbody></table></div>
  </div></section>` });
}

/* ---------- referentsid ---------- */
const refBadge = r => badge(library.REF_ST[r.state][0], library.REF_ST[r.state][1]);
function refForm(s, r) {
  const u = s.user, can = !r.id ? library.canNewRef(u) : library.canRef(u, r), dis = can ? "" : "disabled";
  const f = (id, l, v, ph = "") => `<div class="fld"><label for="rf_${id}">${l}</label><input type="text" id="rf_${id}" name="${id}" value="${esc(v)}" placeholder="${esc(ph)}" ${dis}></div>`;
  const ta = (id, l, v, rows = 3) => `<div class="fld"><label for="rf_${id}">${l}</label><textarea id="rf_${id}" name="${id}" rows="${rows}" ${dis}>${esc(v)}</textarea></div>`;
  const btn = (a, l, cls = "ghost") => `<button class="btn ${cls}" type="submit" name="action" value="${a}">${l}</button>`;
  const photos = (r.photos || []).map(library.getMedia).filter(Boolean);
  const salesStep = r.state === "sales" || u.role === "admin";
  return `<form class="ib" method="post" action="/haldus/referentsid${r.id ? "/" + esc(r.id) : ""}" enctype="multipart/form-data">${csrfField(s)}
    <h2 class="u-fs20">${r.id ? esc(r.title || r.client || "Referents") + " " + refBadge(r) : "Uus referents"}</h2>
    <ol class="wf">${[["pm", "1. Projektijuht", "täidab üleandmisel lühivormi"], ["sales", "2. Müük", "küsib kliendilt loa ja tsitaadi"], ["mkt", "3. Turundus", "toimetab ja avaldab 2 nädala jooksul"]].map(([k, b, t]) => `<li class="${(r.state || "pm") === k ? "on" : ""}"><b>${b}</b><span>${t}</span></li>`).join("")}</ol>
    <div class="row2"><div class="fld"><label for="rf_service">Teenus *</label><select id="rf_service" name="service" ${dis}>${ES.ALL_SERVICES.map(x => `<option value="${x.slug}" ${r.service === x.slug ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
    <div class="fld"><label for="rf_sector">Valdkond *</label><select id="rf_sector" name="sector" ${dis}>${library.SECTORS.map(x => `<option ${r.sector === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
    ${f("title", "Objekt / pealkiri *", r.title, "nt Alajaama rekonstrueerimine, Harjumaa")}<div class="fld"><label for="rf_client">Klient *</label><input type="text" id="rf_client" name="client" value="${esc(r.client)}" list="rf_clients" ${dis}><datalist id="rf_clients">${library.clients().map(n => `<option value="${esc(n)}">`).join("")}</datalist></div>${f("fig", "Põhinumber", r.fig, "nt 1,2 MW")}${f("figText", "Numbri selgitus", r.figText, "nt päikesejaamu 9 kaupluse katusel")}${f("scope", "Maht", r.scope, "nt 10 kV, 1,2 MW")}${f("time", "Aeg", r.time, "nt 2025, 4 kuud")}${f("titleEn", "Pealkiri inglise keeles", r.titleEn, "tühjaks jättes tõlgitakse avaldamisel")}${f("figTextEn", "Numbri selgitus inglise keeles", r.figTextEn, "tühjaks jättes tõlgitakse avaldamisel")}
    <div class="fld"><label for="rf_year">Aasta <span class="hint">(valikuline)</span></label><input type="text" inputmode="numeric" id="rf_year" name="year" value="${esc(r.year)}" ${dis}></div></div>
    <fieldset class="fld"><legend class="u-font500_15_display-mb6">Seotud teenused (filtrid)</legend><div class="toggles">${ES.ALL_SERVICES.map(x => `<label><input type="checkbox" name="tags" value="${x.slug}" ${(r.tags || []).includes(x.slug) ? "checked" : ""} ${dis}>${esc(x.name)}</label>`).join("")}</div></fieldset>
    ${ta("task", "Ülesanne", r.task)}${ta("solution", "Lahendus", r.solution)}${ta("result", "Tulemus", r.result, 2)}
    <div class="fld"><span class="flab">Fotod (kuni 3, igaüks kuni ${cms.settings().maxFileMB} MB)</span><div class="rphotos">${photos.map(m => `<figure><img src="/haldus/failid/pilt/${esc(m.id)}" alt="">${can ? `<button type="submit" name="action" value="delphoto:${esc(m.id)}" aria-label="Eemalda foto" data-confirm="Eemaldada foto?">×</button>` : ""}</figure>`).join("")}</div>
      ${can && photos.length < 3 ? `<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple>` : ""}</div>
    ${r.id && (r.state !== "pm" || r.permission) ? `<div class="ib u-bgsoft"><h3 class="u-fs16">Kliendi luba ja tsitaat (müük)</h3>
      ${can && salesStep ? `<input type="hidden" name="permission" value="0">` : ""}
      <label class="cons"><input type="checkbox" name="permission" value="1" ${r.permission ? "checked" : ""} ${can && salesStep ? "" : "disabled"}><span>Klient andis avaldamiseks loa</span></label>
      <div class="row2">${f("permDate", "Loa kuupäev", r.permDate || "", "pp.kk.aaaa")}${f("quoteBy", "Tsitaadi autor", r.quoteBy || "", "nt kliendi projektijuht")}</div>${ta("quote", "Kliendi tsitaat", r.quote || "", 2)}</div>` : ""}
    <div class="acts">${can ? btn("save", "Salvesta") : ""}${can && (r.state || "pm") === "pm" ? btn("toSales", "Saada müügile", "red") : ""}
      ${can && r.state === "sales" ? btn("toMkt", "Luba olemas, saada turundusele", "red") + btn("decline", "Klient ei luba") : ""}
      ${can && r.state === "mkt" ? btn("publish", "Avalda", "red") : ""}${r.state === "pub" && u.role === "admin" ? btn("unpub", "Võta avalikust vaatest maha") : ""}
      <a class="btn ghost" href="/haldus/referentsid">Sulge</a></div>
    ${r.deadline && r.state === "mkt" ? `<p class="note">Turunduse avaldamise tähtaeg: <b>${fmt(r.deadline)}</b></p>` : ""}
    ${!can && r.id ? `<p class="note">Selles etapis saab referentsi muuta ${r.state === "pm" ? "projektijuht" : r.state === "sales" ? "müük" : r.state === "mkt" ? "turundus" : "administraator"}.</p>` : ""}
    ${(r.history || []).length ? `<details><summary>Ajalugu</summary><table>${r.history.slice().reverse().map(h => `<tr><td>${fmt(h.at)}</td><td>${esc(cms.userName(h.by))}</td><td>${esc(h.act)}</td></tr>`).join("")}</table></details>` : ""}
  </form>`;
}
// avalehe „Meid usaldavad“ loend; kliendi kaardil on referents, kui avaldatud referentsi „Klient“ on täpselt sama nimi
function clientsForm(s, list) {
  const names = library.clients(), pub = list.filter(r => r.state === "pub");
  const count = n => pub.filter(r => r.client === n).length;
  const view = `<p class="u-fs14-cmuted">${names.map(n => `${esc(n)} (${count(n)})`).join(", ") || "Loend on tühi."}</p>`;
  if (!["admin", "lang"].includes(s.user.role)) return `<div class="ib"><h2 class="u-fs20">Avalehe kliendid („Meid usaldavad“)</h2>${view}</div>`;
  return `<form class="ib" method="post" action="/haldus/kliendid">${csrfField(s)}<h2 class="u-fs20">Avalehe kliendid („Meid usaldavad“)</h2>
    <p class="u-fs14-cmuted">Üks klient rea kohta, avalehel samas järjekorras. Kliendi kaardil näidatakse avaldatud referentsi, mille „Klient“ on täpselt sama nimi; muidu üldist kaarti. Sulgudes avaldatud referentside arv.</p>${view}
    <div class="fld"><label for="cl_list">Kliendid</label><textarea id="cl_list" name="clients" rows="8">${esc(names.join("\n"))}</textarea></div>
    <button class="btn sm" type="submit">Salvesta loend</button></form>`;
}
function pageRefsAdmin(s, { open, error } = {}) {
  const list = library.refs(), month = cms.today().slice(0, 7), pubM = list.filter(r => r.state === "pub" && (r.pubAt || "").startsWith(month)).length;
  const ed = open === "new" ? { state: "pm", service: ES.ALL_SERVICES[0].slug, sector: library.SECTORS[0], year: cms.today().slice(0, 4), photos: [], tags: [], history: [] } : open ? library.getRef(open) : null;
  return adminLayout(s, { title: "Referentsid", tab: "ref", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap18">
    <div class="ib u-dflex-gap16-aicenter-jcspacenbetween-fxwwrap"><span>Sel kuul avaldatud: <b class="u-fs20">${pubM}</b> / eesmärk 2</span>${library.canNewRef(s.user) ? `<a class="btn red sm" href="/haldus/referentsid?ava=new">Uus referents</a>` : ""}</div>
    ${error ? `<div class="alert" role="alert"><b>${esc(error)}</b></div>` : ""}
    ${ed ? refForm(s, ed) : ""}
    ${clientsForm(s, list)}
    <div class="tblw"><table><thead><tr><th>Objekt</th><th>Teenus · valdkond</th><th>Olek</th><th>Tähtaeg</th><th></th></tr></thead><tbody>${list.length ? list.map(r => `<tr><td><b>${esc(r.title || "(pealkiri puudub)")}</b><br><small>${esc(r.client)}</small></td><td>${esc((SVC[r.service] || {}).name || r.service)} · ${esc(r.sector)}</td><td>${refBadge(r)}</td><td>${r.state === "mkt" && r.deadline ? fmt(r.deadline) : "—"}</td><td><a class="btn sm ghost" href="/haldus/referentsid?ava=${esc(r.id)}">Ava</a></td></tr>`).join("") : `<tr><td colspan="5">Referentse pole. Projektijuht lisab referentsi projekti üleandmisel.</td></tr>`}</tbody></table></div>
  </div></section>` });
}

/* ---------- dokumendid ---------- */
const canDocs = u => ["admin", "lang"].includes(u.role);
function pageDocs(s, { error } = {}) {
  const now = cms.today();
  return adminLayout(s, { title: "Dokumendid", tab: "dok", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap18">
    ${canDocs(s.user) ? `<form class="ib u-maxw760" method="post" action="/haldus/dokumendid" enctype="multipart/form-data">${csrfField(s)}<h2 class="u-fs20">Lisa dokument</h2>${error ? `<p class="err" role="alert">${ic("i-alert")}${esc(error)}</p>` : ""}
      <div class="row2"><div class="fld"><label for="dc_title">Nimetus *</label><input type="text" id="dc_title" name="title" placeholder="nt Akrediteerimistunnistus L121" required></div><div class="fld"><label for="dc_cat">Leht</label><select id="dc_cat" name="cat">${library.DOC_CATS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
      <div class="fld"><label for="dc_valid">Kehtib kuni <span class="hint">(valikuline)</span></label><input type="date" id="dc_valid" name="validUntil"></div><div class="fld"><label for="dc_file">Fail * <span class="hint">(kuni ${cms.settings().maxFileMB} MB; PDF, Word, Excel, pilt)</span></label><input type="file" id="dc_file" name="file" required></div></div>
      <button class="btn red" type="submit">Lisa</button><p class="hint u-fs13_5-cmuted">Aegunud dokument kaob avalikult lehelt ise.</p></form>` : `<p class="note">Dokumente haldavad administraator ja turundus.</p>`}
    <div class="tblw"><table><thead><tr><th>Dokument</th><th>Leht</th><th>Kehtib kuni</th><th>Olek</th><th></th></tr></thead><tbody>${library.docs().map(d => `<tr><td><b><a href="/haldus/failid/dokument/${esc(d.id)}">${esc(d.title)}</a></b><br><small>${esc(d.orig_name)} · ${kb(d.size)}</small></td><td>${(library.DOC_CATS.find(c => c[0] === d.cat) || [null, d.cat])[1]}</td><td>${d.valid_until ? fmt(d.valid_until) : "—"}</td><td>${!d.valid_until || d.valid_until >= now ? badge("Avalik", "ok") : badge("Aegunud", "bad")}</td>
      <td>${canDocs(s.user) ? `<form method="post" action="/haldus/dokumendid/${esc(d.id)}/eemalda" class="u-m0" data-confirm="Eemaldada dokument?">${csrfField(s)}<button class="btn sm ghost" type="submit">Eemalda</button></form>` : ""}</td></tr>`).join("") || `<tr><td colspan="5">Dokumente pole.</td></tr>`}</tbody></table></div>
  </div></section>` });
}

/* ---------- pildipank ---------- */
const canMedia = u => ["admin", "lang", "pm"].includes(u.role);
function pageMedia(s, { error, notice } = {}) {
  const list = library.media(), ok = list.filter(library.mediaOk), sl = library.slots(), can = canMedia(s.user), dis = can ? "" : "disabled";
  return adminLayout(s, { title: "Pildipank", tab: "pildid", body: `<section class="sec u-pt24"><div class="wrap u-dgrid-gap18">${msgs(notice, error)}
    ${can ? `<form class="ib" method="post" action="/haldus/pildipank" enctype="multipart/form-data">${csrfField(s)}<h2 class="u-fs20">Lisa pilte</h2>
      <label class="drop" for="md_files">${ic("i-file")}<span><b>Vali pildid</b><small>JPG, PNG, WebP; kuni ${cms.settings().maxFileMB} MB pilt.</small></span></label><input type="file" id="md_files" name="images" accept="image/jpeg,image/png,image/webp" multiple required>
      <button class="btn red u-jsstart" type="submit">Lae üles</button></form>` : `<p class="note">Pilte saavad lisada administraator, turundus ja projektijuhid.</p>`}
    <form class="ib" method="post" action="/haldus/pildipank/kohad">${csrfField(s)}<h2 class="u-fs20">Pildikohad lehel</h2><p class="u-fs14-cmuted">Kohta saab panna ainult pildi, millel on kasutusõigus ja pildil olevate inimeste nõusolek kinnitatud ning alt-tekst olemas.</p>
      <div class="row2">${library.SLOTS.map(([k, l]) => `<div class="fld"><label for="sl_${k}">${l}</label><select id="sl_${k}" name="slot_${k}" ${dis}><option value="">Vaikimisi pilt</option>${ok.map(m => `<option value="${m.id}" ${sl[k] === m.id ? "selected" : ""}>${esc(m.alt.slice(0, 60))}</option>`).join("")}</select></div>`).join("")}</div>
      ${can ? `<button class="btn ghost u-jsstart" type="submit">Salvesta pildikohad</button>` : ""}</form>
    <div class="mgrid">${list.length ? list.map(m => `<form class="mcard" method="post" action="/haldus/pildipank/${esc(m.id)}">${csrfField(s)}<img src="/haldus/failid/pilt/${esc(m.id)}" alt=""><div class="mb">
      <label>Alt-tekst *<input type="text" name="alt" value="${esc(m.alt)}" placeholder="Mis pildil on" ${dis}></label>
      <label>Objekt või teenus<input type="text" name="subject" value="${esc(m.subject)}" ${dis}></label>
      <label>Fotograaf<input type="text" name="author" value="${esc(m.author)}" ${dis}></label>
      <label class="cons"><input type="checkbox" name="rights" value="1" ${m.rights ? "checked" : ""} ${dis}><span>Kasutusõigus kinnitatud</span></label>
      <label class="cons"><input type="checkbox" name="consent" value="1" ${m.consent ? "checked" : ""} ${dis}><span>Pildil olevate inimeste nõusolek olemas (või inimesi pole)</span></label>
      <small>${kb(m.size)}${m.ref_id ? " · referentsi foto" : ""} · ${library.mediaOk(m) ? "kasutatav" : "<b class='u-crednd'>ei saa avaldada</b>"}</small>
      ${can ? `<div class="acts"><button class="btn sm red" type="submit" name="action" value="save">Salvesta</button><button class="btn sm ghost" type="submit" name="action" value="delete" data-confirm="Eemaldada pilt?">Eemalda</button></div>` : ""}</div></form>`).join("") : "<p>Pildipank on tühi.</p>"}</div>
  </div></section>` });
}

module.exports = { pageLogin, pageOverview, pageInquiries, pageInquiry, pageService, pageNotifications, pageLog, pageDecisionTable, pageStats, pageSettings, pageOwners, pagePassword,
  pageApplications, pageApplication, pageJobs, pageRefsAdmin, pageDocs, pageMedia };
