// Avalike lehtede HTML (serveris renderdatud, et lehed oleksid otsingumootoritele ja
// AI-dele loetavad ning töötaksid ka ilma JavaScriptita). Kujundus ja tekstid prototüübist.
const fs = require("node:fs");
const path = require("node:path");
const ES = require("./data");

const ICONS = fs.readFileSync(path.join(__dirname, "views", "icons.svg.html"), "utf8");
const { ORG, SVC, GROUPS, GROUPS_EN } = ES;
const lazy = name => require("./" + name); // väldib tsüklilisi sõltuvusi (cms → render → cms)

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (id, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
const tel = p => "tel:" + String(p).replace(/\s/g, "");
const baseUrl = () => (process.env.PUBLIC_URL || "").replace(/\/$/, "");
/* Avalik aadress absoluutsete linkide jaoks (sitemap, robots.txt, llms.txt, HTTPS-ümbersuunamine).
   Eelistatakse PUBLIC_URL-i. Ilma selleta kasutatakse Host-päist ainult siis, kui see on puhas hostinimi
   (ja ALLOWED_HOSTS seatud korral selles nimekirjas), muidu localhost: nii ei saa võõra Host-päisega
   lisada sitemapi ega ümbersuunamisse ründaja domeeni või XML-i. */
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;
function hostAllowed(host) {
  if (!host || host.length > 253 || !HOST_RE.test(host)) return false;
  const list = String(process.env.ALLOWED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  return !list.length || list.includes(host.toLowerCase()) || list.includes(host.toLowerCase().replace(/:\d+$/, ""));
}
function publicOrigin(req, proto) {
  if (baseUrl()) return baseUrl();
  const host = req.get("host");
  return `${proto || req.protocol}://${hostAllowed(host) ? host : "localhost"}`;
}
const ldJson = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const fmtDate = s => s ? new Date(String(s).slice(0, 10) + "T12:00:00Z").toLocaleDateString("et-EE") : "";
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
const year = () => new Date().getFullYear();
const TOP_SVC = ["elektritood", "kait-ja-hooldus", "paikesejaamad", "mootelabor"];

/* ---------- raamistik ---------- */
function layout({ lang = "et", title, desc, body, nav = "", bodyClass = "", canonical = "", alt = null, cta, scripts = [], noindex = false, head = "" }) {
  const en = lang === "en", cur = k => nav === k ? ' aria-current="page"' : "";
  const ctaHref = cta || (en ? "/en/quote" : "/paring");
  const full = title ? `${title} · E-Service AS` : "E-Service AS";
  const etPath = en ? (alt || "/") : canonical || "/", enPath = en ? canonical || "/en" : (alt || "/en");
  const hreflang = canonical && alt && baseUrl() ? `<link rel="alternate" hreflang="${en ? "en" : "et"}" href="${baseUrl()}${canonical}"><link rel="alternate" hreflang="${en ? "et" : "en"}" href="${baseUrl()}${alt}">` : "";
  const ld = { "@context": "https://schema.org", "@type": "Organization", name: ORG.name, url: baseUrl() || undefined, email: ORG.email, telephone: ORG.phone, vatID: ORG.vat, taxID: ORG.reg,
    logo: baseUrl() ? baseUrl() + "/img/logo.png" : undefined, foundingDate: "1992",
    address: { "@type": "PostalAddress", streetAddress: "Salve tn 2a", addressLocality: "Tallinn", postalCode: "11612", addressCountry: "EE" },
    contactPoint: [{ "@type": "ContactPoint", telephone: ORG.hot, contactType: "emergency", hoursAvailable: "Mo-Su 00:00-23:59" }] };
  const live = ES.SERVICES.map(s => s.slug);
  const top = TOP_SVC.filter(s => live.includes(s));
  const cms = lazy("cms");
  const menu = en
    ? `<a href="/en/services"${cur("services")}>Services</a><a href="/en/about"${cur("about")}>About us</a><a href="/en/contact"${cur("contact")}>Contact</a>`
    : `<a href="/teenused"${cur("teenused")}>Teenused</a><a class="sub" href="/teenused#ehitus">${GROUPS.ehitus}</a><a class="sub" href="/teenused#too">${GROUPS.too}</a><a href="/tehtud-tood"${cur("tehtud-tood")}>Tehtud tööd</a><a href="/ettevottest"${cur("ettevottest")}>Ettevõttest</a><a class="sub" href="/padevused">Pädevused ja sertifikaadid</a><a class="sub" href="/ohutus">Ohutus ja kvaliteet</a><a href="/karjaar"${cur("karjaar")}>Karjäär</a><a href="/kontakt"${cur("kontakt")}>Kontakt</a>`;
  const footer = en
    ? `<div><img src="/img/logo.png" alt="E-Service" width="700" height="179" loading="lazy"><p class="u-mt12">E-Service AS · Salve tn 2a, Tallinn, Estonia</p><p class="hotf u-mt10">${ORG.hot}</p><span>24/7 fault line</span></div>
      <div><b>Services</b>${top.filter(s => cms.enName(s)).map(s => `<a href="/en/services/${s}">${esc(cms.enName(s))}</a>`).join("")}<a href="/en/services">All services</a></div>
      <div><b>Company</b><a href="/en/about">About us</a><a href="/en/contact">Contact</a><a href="/" lang="et">Eesti keeles</a></div>
      <div><b>Contact</b><a href="${tel(ORG.phone)}">${ORG.phone}</a><a href="mailto:${ORG.email}">${ORG.email}</a><span>Registry code ${ORG.reg}</span></div>
      <div class="legal"><span>© ${year()} E-Service AS</span><span><a href="/privaatsus" lang="et" class="u-dinline">Privacy and cookies (in Estonian)</a></span></div>`
    : `<div><img src="/img/logo.png" alt="E-Service" width="700" height="179" loading="lazy"><p class="u-mt12">E-Service AS · Salve tn 2a, Tallinn</p><p class="hotf u-mt10">${ORG.hot}</p><span>Rikketelefon 24/7</span></div>
      <div><b>Teenused</b>${top.map(s => `<a href="/teenused/${s}">${esc(SVC[s].name)}</a>`).join("")}<a href="/teenused">Kõik teenused</a></div>
      <div><b>Ettevõte</b><a href="/tehtud-tood">Tehtud tööd</a><a href="/ettevottest">Ettevõttest</a><a href="/padevused">Pädevused ja sertifikaadid</a><a href="/ohutus">Ohutus ja kvaliteet</a><a href="/karjaar">Karjäär</a><a href="/kontakt">Kontakt</a></div>
      <div><b>Kontakt</b><a href="${tel(ORG.phone)}">${ORG.phone}</a><a href="mailto:${ORG.email}">${ORG.email}</a><span>Reg. kood ${ORG.reg}</span></div>
      <div class="legal"><span>© ${year()} E-Service AS</span><span><a href="/privaatsus" class="u-dinline">Privaatsus ja küpsised</a> · <a href="/ettevottest#toetused" class="u-dinline">Toetused</a></span></div>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc || "")}">
${noindex || process.env.NOINDEX === "true" ? '<meta name="robots" content="noindex,nofollow">' : ""}
${canonical && baseUrl() ? `<link rel="canonical" href="${baseUrl()}${canonical}">` : ""}
${hreflang}
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc || "")}">
<meta property="og:type" content="website">
<meta property="og:locale" content="${en ? "en_GB" : "et_EE"}">
${baseUrl() ? `<meta property="og:image" content="${baseUrl()}/img/hero.jpg">` : ""}
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/img/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="/img/favicon-192.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap">
<link rel="stylesheet" href="/css/site.css">
${ldJson(ld)}
${head}
</head>
<body class="${bodyClass}">
${ICONS}
<a class="sr" href="#sisu">${en ? "Skip to content" : "Liigu sisu juurde"}</a>
<div class="top"><div class="wrap">
  <a class="hot" href="${ORG.hotHref}">${en ? "24/7 fault line" : "Rikketelefon 24/7"} <b>${ORG.hot}</b></a>
  <span class="lang" aria-label="${en ? "Language" : "Keel"}"><a href="${esc(etPath)}" class="${en ? "" : "on"}" ${en ? "" : 'aria-current="true"'} lang="et" hreflang="et">ET</a><a href="${esc(enPath)}" class="${en ? "on" : ""}" ${en ? 'aria-current="true"' : ""} lang="en" hreflang="en">EN</a></span>
</div></div>
<header class="main"><div class="wrap">
  <a class="logo" href="${en ? "/en" : "/"}" aria-label="${en ? "E-Service AS home" : "E-Service AS avaleht"}"><img src="/img/logo.png" alt="E-Service AS" width="700" height="179"></a>
  <nav class="menu" id="menu" aria-label="${en ? "Main menu" : "Peamenüü"}">
    <button class="iconbtn close" type="button" aria-label="${en ? "Close menu" : "Sulge menüü"}" data-act="menu-close">${ic("i-x")}</button>
    ${menu}
    <a class="m247" href="${ORG.hotHref}"><small>${en ? "24/7 fault line" : "Rikketelefon 24/7"}</small><b>${ORG.hot}</b></a>
    <a class="m-only btn red u-mt12-bd0" href="${ctaHref}">${en ? "Request a quote" : "Küsi pakkumust"}</a>
  </nav>
  ${en ? "" : `<button class="iconbtn" type="button" aria-label="Otsi" data-act="search">${ic("i-search")}</button>`}
  <a class="btn red cta-h${en ? " u-mlauto" : ""}" href="${ctaHref}">${en ? "Request a quote" : "Küsi pakkumust"}</a>
  <button class="iconbtn burger" type="button" aria-label="${en ? "Open menu" : "Ava menüü"}" aria-controls="menu" aria-expanded="false" data-act="menu">${ic("i-menu")}</button>
</div></header>
<main id="sisu" tabindex="-1">
${body}
</main>
<footer><div class="wrap">
  ${footer}
</div></footer>
<div class="mbar"><a class="btn ghost" href="${ORG.hotHref}">${en ? "Call 24/7" : "Helista 24/7"}</a><a class="btn red" href="${ctaHref}">${en ? "Request a quote" : "Küsi pakkumust"}</a></div>
<script src="/js/site.js" defer></script>
${scripts.map(s => `<script src="${s}" defer></script>`).join("\n")}
</body>
</html>`;
}

/* ---------- ühised plokid ---------- */
function ctaBand(lang = "et") {
  const en = lang === "en";
  return `<section class="cta-b"><div class="wrap">${ic("i-mail")}<div><h2>${en ? "Let’s talk about your project" : "Räägime Sinu projektist"}</h2><p>${en ? "Request a quote at the top of the page or call us." : "Küsi pakkumust lehe ülaosast või helista meile."}</p></div>
  <div class="acts"><a class="tel" href="${ORG.hotHref}">${ic("i-phone")}${ORG.hot}</a></div></div></section>`;
}
function heroBand(en) {
  const st = en ? [["i-cal", "30+", "years of electrical works"], ["i-gear", "350+", "sites in operation"], ["i-users", "160+", "specialists"], ["i-zap", "24/7", "fault readiness"]]
    : [["i-cal", "30+", "aastat elektritöid"], ["i-gear", "350+", "käiduobjekti"], ["i-users", "160+", "spetsialisti"], ["i-zap", "24/7", "rikkevalmidus"]];
  return `<div class="band" aria-label="${en ? "Company in numbers" : "Ettevõte numbrites"}"><div class="stats">${st.map(([i, b, s]) => `<div>${ic(i)}<p><b>${b}</b><span>${s}</span></p></div>`).join("")}</div></div>`;
}
const flowHtml = steps => `<ol class="flow">${steps.map(([i, b]) => `<li class="st"><span class="nd">${ic(i)}</span><b>${b}</b></li>`).join("")}</ol>`;
/* „Meid usaldavad“ / „Trusted by“: kliendiloend (haldus → Referentsid) ja kliendi kaart = avaldatud referentsid kliendi kaupa (brauseris /js/site.js).
   Inglise lehel on kategooria, teenuse sildid ja numbri selgitus inglise keeles (referentsi väljad titleEn/figTextEn). */
function clientsHtml(en = false) {
  const lib = lazy("library"), cms = en ? lazy("cms") : null, pub = lib.publishedRefs();
  const tag = t => en ? cms.enName(t) || lib.SVC_EN[t] || t : SVC[t] ? SVC[t].name : t;
  // inglise lehel: ingliskeelne tekst, kui see on olemas; muidu eestikeelne (brauser märgib selle lang="et")
  const text = top => en ? top.figTextEn || top.titleEn || "" : top.figText || top.title;
  const clients = lib.clients().map(name => { const rs = pub.filter(r => r.client === name), top = rs[0];
    return { name, count: rs.length, top: top ? { fig: top.fig || "", figText: text(top) || top.figText || top.title, et: !text(top), cat: en ? lib.refCatEn(top) : lib.refCat(top), tags: (top.tags || [top.service]).map(tag), photo: top.photos[0] ? `/failid/pilt/${top.photos[0]}` : "" } : null }; });
  return `<div class="logos" id="clients">${clients.map((c, i) => `<a class="cl" href="/tehtud-tood?klient=${encodeURIComponent(c.name)}" data-cl="${i}" aria-expanded="false"${en ? ' hreflang="et"' : ""}>${esc(c.name)}</a>`).join("")}</div>
    <script type="application/json" id="es-clients">${JSON.stringify(clients).replace(/</g, "\\u003c")}</script>`;
}

/* ---------- avaleht ---------- */
function pageHome() {
  const lib = lazy("library");
  const hero = lib.slot("hero", "/img/hero.jpg", "E-Service'i elektrik mastil päikesepargi kõrval, ees ettevõtte kaubik");
  const career = lib.slot("career", "/img/p2.jpg", "E-Service töötajad");
  const g = k => ES.SERVICES.filter(s => s.group === k).map(s => `<li><a href="/teenused/${s.slug}">${ic(s.icon)}${esc(s.name)}</a></li>`).join("");
  const body = `
  <section class="hero"><div class="wrap in">
    <div class="txt"><span class="eyebrow u-clime">Elektritööd alates 1992</span>
      <h1>Kindel ühendus igas lahenduses.</h1>
      <p>Ehitame, projekteerime ja hoiame töös elektripaigaldisi pistikupesast elektrivõrguni.</p>
      <span class="eyebrow u-clime">Üle Eesti, ööpäev läbi</span></div>
    <div class="img"><img src="${esc(hero.url)}" alt="${esc(hero.alt)}"></div>
  </div>${heroBand(false)}</section>
  <nav class="paths" aria-label="Kiirvalikud"><div class="wrap pg">
    <a href="/teenused/elektritood">${ic("i-tower")}<small>Ehitus</small><b>Uus objekt</b><span>Elektritööd, projekt, liitumine</span></a>
    <a href="/teenused/kait-ja-hooldus">${ic("i-tools")}<small>Haldus</small><b>Käit ja hooldus</b><span>Järelevaataja, käidukava, 24/7</span></a>
    <a href="/teenused/paikesejaamad">${ic("i-sun")}<small>Energia</small><b>Päike, aku, laadija</b><span>Lahendus koos paigaldusega</span></a>
    <a href="/karjaar">${ic("i-worker")}<small>Karjäär</small><b>Tule tööle</b><span>Töö ja praktika</span></a>
  </div></nav>
  <section class="sec svcsec"><div class="wrap">
    <div class="hd"><h2>Teenused</h2></div>
    <div class="svc dirB">
      <div class="col c1" id="ehitus"><h3>${GROUPS.ehitus}</h3><p>Projektist kuni mõõtmiste ja üleandmiseni.</p><ul>${g("ehitus")}</ul></div>
      <div class="col c2" id="too"><h3>${GROUPS.too}</h3><p>Järelevalve, korralised hooldused ja rikete kõrvaldamine 24/7.</p><ul>${g("too")}</ul></div>
    </div></div></section>
  <section class="sec flowsec"><div class="wrap">
    <div class="hd"><h2>Tööprotsess</h2></div>
    ${flowHtml([["i-chat", "Kaardistame vajaduse"], ["i-layers", "Planeerime lahenduse"], ["i-file", "Teeme pakkumuse"], ["i-worker", "Teostame"], ["i-shield", "Hoiame töös"]])}
  </div></section>
  <section class="sec"><div class="wrap">
    <div class="hd"><h2>Meid usaldavad</h2></div>
    ${clientsHtml()}
  </div></section>
  <section class="career"><div class="txt"><span class="eyebrow u-cink">Karjäär</span><h2>Tee tööd, mille tulemus jääb aastakümneteks.</h2>
    <p>Ootame elektrikuid, insenere ja praktikante.<br>Toetame erialatudengeid stipendiumitega.</p>
    <div class="perks"><span>${ic("i-pin")}Objektid üle Eesti</span><span>${ic("i-grad")}Stipendiumid ja praktika</span><span>${ic("i-users")}160+ kolleegi</span></div>
    <a class="btn red u-jsstart" href="/karjaar">Töö ja praktika</a></div>
    <div class="img"><img src="${esc(career.url)}" alt="${esc(career.alt)}"></div></section>
  ${ctaBand()}`;
  return layout({ title: "Elektritööd alates 1992", desc: "Ehitame, projekteerime ja hoiame töös elektripaigaldisi pistikupesast elektrivõrguni. Üle Eesti, ööpäev läbi.", body, canonical: "/", alt: "/en" });
}

/* ---------- teenused ---------- */
function pageServices() {
  const card = s => `<a class="svcard" href="/teenused/${s.slug}">${ic(s.icon)}<h3>${esc(s.name)}</h3><p>${esc(s.lead)}</p><span class="go">Loe lähemalt →</span></a>`;
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Teenused</span></nav>
    <div class="row"><div><h1>Teenused</h1><p class="lede">Ehitame ja paigaldame uusi lahendusi ning hoiame olemasolevaid paigaldisi töös.</p></div></div></div></div>
  <section class="sec"><div class="wrap">
    ${Object.entries(GROUPS).map(([k, t]) => `<h2 class="gh" id="${k}">${t}</h2><div class="grid3 u-mb36">${ES.SERVICES.filter(s => s.group === k).map(card).join("")}</div>`).join("")}
    <a class="svcard u-bdsdashed-maxw520" href="/paring/abi">${ic("i-chat")}<h3>Ei tea, milline teenus sobib?</h3><p>Kirjeldage vajadust oma sõnadega ja suuname päringu õigele inimesele.</p><span class="go">Vajan abi teenuse valikul →</span></a>
  </div></section>`;
  return layout({ title: "Teenused", desc: "E-Service AS teenused: projekteerimine, elektritööd, päikesejaamad, akusüsteemid, autolaadijad, käit ja hooldus, rikketööd 24/7, järelevaataja, mõõtelabor, raamlepingud, tuuleparkide hooldus.", body, nav: "teenused", canonical: "/teenused", alt: "/en/services" });
}
const WHO_IC = [[/era|kodu|korter|private|home|house|apartment/i, "i-bldg"], [/tööstus|tootmis|kaubandus|industrial|retail/i, "i-factory"], [/võrgu|kõrgepinge|grid|high-voltage/i, "i-tower"], [/avalik|sektor|public/i, "i-public"], [/ehita|arenda|builder|develop/i, "i-worker"], [/päike|solar/i, "i-sun"], [/laadi|charg/i, "i-ev"], [/tuul|wind/i, "i-wind"], [/kinnisvara|hoone|haldur|omanik|property|building|owner/i, "i-bldg"], [/ettevõt|kontor|tellija|compan|office/i, "i-users"]];
const whoIcon = x => (WHO_IC.find(([r]) => r.test(x)) || [0, "i-users"])[1];
const STEP_IC = ["i-chat", "i-layers", "i-file", "i-worker", "i-shield"];
const initials = n => String(n || "E S").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();

/** Teenuse lehe sisu (kuus küsimust). `s` sisaldab avaldatud (või mustandi) sisu; `related` = [[slug, miks]]. */
function serviceBody(s, related, lang = "et", refs = []) {
  const en = lang === "en";
  const H = en ? { home: "Home", svcs: "Services", q1: "What problem do we solve?", q2: "Who is it for?", q3: "What exactly do we do", q3b: " and what not", q4: "What is the work process", q4b: " and how long does it take", q5: "Which projects prove it?", rel: "Often ordered together", q6: "Who is responsible and how to get in touch?", not: "Not included in the service", dur: "Schedule:", fault: "Fault or emergency?", ops: "24/7 operations line", q: "Questions about this service" }
    : { home: "Avaleht", svcs: "Teenused", q1: "Mis probleemi lahendame?", q2: "Kellele see on?", q3: "Mida täpselt teeme", q3b: " ja mida mitte", q4: "Milline on tööprotsess", q4b: " ja kui kaua see kestab", q5: "Millised tööd seda tõestavad?", rel: "Sageli tellitakse koos", q6: "Kes vastutab ja kuidas ühendust võtta?", not: "Ei kuulu teenuse hulka", dur: "Ajakava:", fault: "Rike või avarii?", ops: "Operatiivtelefon 24/7", q: "Küsimused teenuse kohta" };
  const cms = lazy("cms");
  const relOk = ES.relSort(related || []).filter(([r]) => ES.SERVICES.includes(SVC[r]) && (!en || cms.enName(r)));
  const notInc = s.notIncluded || [], c = s.contact || {};
  return `<div class="svp-hero"><div class="wrap"><nav class="crumb" aria-label="${en ? "Breadcrumb" : "Asukoht"}"><a href="${en ? "/en" : "/"}">${H.home}</a> › <a href="${en ? "/en/services" : "/teenused"}">${H.svcs}</a> › ${en ? GROUPS_EN[s.group] : GROUPS[s.group]} › <span aria-current="page">${esc(s.name)}</span></nav>
    <div class="ph row u-p0-bgnone"><div><h1 class="u-fscl30_4_2vw_46-mb12">${esc(s.name)}</h1><p class="lede">${esc(s.lead)}</p></div></div></div></div>
  <div class="wrap"><div class="benefits">${(s.facts || []).map(([i, b, d]) => `<div>${ic(i)}<p><b>${esc(b)}</b>${esc(d)}</p></div>`).join("")}</div></div>
  <section class="sec u-pt44"><div class="wrap sv-grid">
    <div>
      <div class="block"><h2>${H.q1}</h2><p>${esc(s.problem)}</p>${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}</div>
      <div class="block"><h2>${H.q2}</h2><div class="who-list">${(s.forWho || []).map(x => `<span>${ic(whoIcon(x))}${esc(x)}</span>`).join("")}</div></div>
      <div class="block"><h2>${H.q3}${notInc.length ? H.q3b : ""}?</h2><ul class="checks two">${(s.includes || []).map(x => `<li>${ic("i-check")}<span>${esc(x)}</span></li>`).join("")}</ul>
        ${notInc.length ? `<p class="subh">${H.not}</p><ul class="checks two no">${notInc.map(x => `<li>${ic("i-x")}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""}</div>
      <div class="block"><h2>${H.q4}${s.duration ? H.q4b : ""}?</h2><ol class="flow sm c4">${(s.order || []).map(([b, d], i) => `<li class="st"><span class="nd">${ic(STEP_IC[i] || "i-check")}</span><b>${esc(b)}</b><span>${esc(d)}</span></li>`).join("")}</ol>
        ${s.duration ? `<p class="dur">${ic("i-cal")}<span><b>${H.dur}</b> ${esc(s.duration)}</span></p>` : ""}</div>
      ${refs.length ? `<div class="block"><h2>${H.q5}</h2><div class="rel">${refs.map(r => `<a href="/tehtud-tood/${esc(r.id)}">${ic(s.icon)}<b>${esc(r.title)}</b><span>${esc([r.client, r.scope, r.time].filter(Boolean).join(" · "))}</span></a>`).join("")}</div></div>` : ""}
      ${relOk.length ? `<div class="block"><h2>${H.rel}</h2><div class="rel">${relOk.map(([r, why]) => `<a href="${en ? "/en/services/" : "/teenused/"}${r}">${ic(SVC[r].icon)}<b>${esc(en ? cms.enName(r) : SVC[r].name)}</b><span>${esc(why)}</span></a>`).join("")}</div></div>` : ""}
      <div class="block"><h2>${H.q6}</h2>
      <div class="owner"><span class="av" aria-hidden="true">${esc(initials(c.name))}</span><div class="who"><b>${esc(c.name)}</b>${esc(c.role)}${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}${c.phone ? `<a href="${esc(tel(c.phone))}">${esc(c.phone)}</a>` : ""}</div></div></div>
    </div>
    <aside class="side" aria-label="${en ? "Contact" : "Kontakt"}">
      ${s.slug === "rikketood" ? `<div class="card hot"><small>${H.fault}</small><a href="${ORG.hotHref}">${ORG.hot}</a><small>${H.ops}</small></div>`
        : `<div class="pcard"><span class="eb">${H.q}</span><div><b class="nm">${esc(c.name)}</b><span class="rl">${esc(c.role)}</span></div>${c.email ? `<a class="sbo" href="mailto:${esc(c.email)}">${ic("i-mail")}<span>${esc(c.email)}</span></a>` : ""}${c.phone ? `<a class="sbo" href="${esc(tel(c.phone))}">${ic("i-phone")}<span>${esc(c.phone)}</span></a>` : ""}</div>`}
    </aside>
  </div></section>${ctaBand(lang)}`;
}
function serviceLd(s, lang) {
  const ld = { "@context": "https://schema.org", "@type": "Service", name: s.name, description: s.lead, serviceType: s.name, areaServed: { "@type": "Country", name: "Estonia" },
    provider: { "@type": "Organization", name: ORG.name, telephone: ORG.phone }, audience: (s.forWho || []).map(a => ({ "@type": "Audience", audienceType: a })), inLanguage: lang };
  const faq = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [
    [lang === "en" ? "What problem does it solve?" : "Mis probleemi lahendame?", s.problem],
    [lang === "en" ? "What exactly do you do?" : "Mida täpselt teeme?", (s.includes || []).join("; ")],
    [lang === "en" ? "Who is it for?" : "Kellele see on?", (s.forWho || []).join("; ")]
  ].filter(([, a]) => a).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  return ldJson(ld) + ldJson(faq);
}
function pageService(s) {
  const refs = lazy("library").publishedRefs().filter(r => r.service === s.slug || (r.tags || []).includes(s.slug));
  const enAlt = lazy("cms").enName(s.slug) ? `/en/services/${s.slug}` : "/en/services";
  return layout({ title: s.name, desc: s.lead, body: serviceBody(s, ES.RELATED[s.slug] || [], "et", refs), nav: "teenused", canonical: `/teenused/${s.slug}`, alt: enAlt, cta: `/paring/${s.slug}`, head: serviceLd(s, "et") });
}

/* ---------- ettevõte, pädevused, ohutus, kontakt ---------- */
function pageCompany() {
  const hist = [["1992", "Ettevõte asutati; esimesed hooldus- ja remonditööd."], ["1993", "Kahetariifsete mõõtesüsteemide ehitus ja elektrienergia müük Harjumaal."], ["1995", "Soetati keskpinge mõõte- ja kaabliveaotsimise labor; esimesed suuremad keskpingetööd."], ["1996", "Algas elektripaigaldiste hoolduse ja käidukorralduse teenus ning koostöö Elektrileviga."], ["2000+", "Suuremad objektid: kaubanduskeskused, hooldekodu, restoranid, sidemastid, keskpinge liitumispunktid."], ["2003", "Mõõtelabor sai akrediteeritud staatuse."], ["2022", "Esimene Eesti labor, mis on akrediteeritud päikeseelektrisüsteemide mõõtmiseks."]];
  const body = `<div class="ph dark"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Ettevõttest</span></nav>
    <span class="eyebrow">Missioon</span><h1 class="mis">Meie missioon on olla kvaliteetset ja paindlikku teenust pakkuv usaldusväärne partner elektrivaldkonnas!</h1><p class="goal">Eesmärk on digitaliseerida põhiprotsessid aastaks 2027.</p>
    <div class="facts"><div><b>30+</b>aastat</div><div><b>350+</b>käiduobjekti</div><div><b>160+</b>töötajat</div><div><b>15 mln €+</b>aastakäive</div></div>
  </div></div>
  <section class="sec soft"><div class="wrap two">
    <div><h2 class="u-fs28-mb16">Ajalugu</h2><ul class="timeline">${hist.map(([y, t]) => `<li><b>${y}</b><span>${t}</span></li>`).join("")}</ul></div>
    <div class="u-dgrid-gap28-acstart">
      <div><h3 class="u-mb8">Juhtimine</h3><p>Kaupo Peetmaa on ettevõtte asutaja, ainuomanik ja juhatuse liige. Krister Peetmaa on juhatuse liige ja tegevjuht, ettevõttes alates 1994. aastast.</p></div>
      <div><h3 class="u-mb8">Liikmelisus</h3><ul class="checks">${["Eesti Elektritööde Ettevõtjate Liit (EETEL); Krister Peetmaa on nõukogu esimees", "Eesti Kaubandus-Tööstuskoda", "Eesti Maksumaksjate Liit"].map(x => `<li>${ic("i-check")}<span>${x}</span></li>`).join("")}</ul></div>
      <div><h3 class="u-mb8">Toetame</h3><p>Spordiklubisid ja -projekte, erialatudengite stipendiume TalTechis ja TTK-s ning elektrivaldkonna üritust POSITRON.</p></div>
    </div></div></section>
  <section class="sec"><div class="wrap"><div class="grid3"><a class="svcard" href="/padevused">${ic("i-award")}<h3>Pädevused ja sertifikaadid</h3><p>Akrediteeringud, liikmelisus ja dokumendid hangeteks.</p><span class="go">Vaata →</span></a><a class="svcard" href="/ohutus">${ic("i-shield")}<h3>Ohutus ja kvaliteet</h3><p>Põhimõtted ja dokumendid.</p><span class="go">Vaata →</span></a><a class="svcard" href="/tehtud-tood">${ic("i-bldg")}<h3>Tehtud tööd</h3><p>Objektid, mille kliendid on lubanud avaldada.</p><span class="go">Vaata →</span></a></div></div></section>
  <section class="sec" id="toetused"><div class="wrap"><h2 class="u-fs24-mb12">Toetused ja projektid</h2>
    <ul class="checks"><li>${ic("i-check")}<span>Digitaliseerimise teekaart: toetus 8750 €, Euroopa Regionaalarengu Fondi kaasrahastusel.</span></li>
    <li>${ic("i-check")}<span>Ettevõtte digipöörde projekt: kogumaksumus 241 085,97 €, rahastus ELi taasterahastust (NextGenerationEU). Eesmärk on kasvatada töötaja kohta loodavat lisandväärtust üle 10%.</span></li></ul>
  </div></section>${ctaBand()}`;
  return layout({ title: "Ettevõttest", desc: "E-Service AS on 1992. aastal asutatud Eesti kapitalil elektritööde ettevõte. Peakontor Tallinnas Nõmmel, üksus Tartus.", body, nav: "ettevottest", canonical: "/ettevottest", alt: "/en/about" });
}
function docList(cat) {
  const d = lazy("library").liveDocs(cat);
  return d.length ? `<ul class="docs">${d.map(x => `<li>${ic("i-file")}<a href="/failid/dokument/${esc(x.id)}" target="_blank" rel="noopener" data-doc>${esc(x.title)}</a><small>${esc((x.orig_name.split(".").pop() || "").toUpperCase())} · ${kb(x.size)}${x.valid_until ? " · kehtib kuni " + fmtDate(x.valid_until) : ""}</small></li>`).join("")}</ul>` : `<p class="note">Dokumendid lisanduvad peagi.</p>`;
}
function pageCompetence() {
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <a href="/ettevottest">Ettevõttest</a> › <span aria-current="page">Pädevused ja sertifikaadid</span></nav><h1>Pädevused ja sertifikaadid</h1><p class="lede">Dokumendid hangeteks ja koostööpartneritele.</p></div></div>
  <section class="sec"><div class="wrap two"><div><h2 class="u-fs24-mb12">Akrediteering</h2><ul class="checks"><li>${ic("i-award")}<span>Mõõtelabor on akrediteeritud alates 2003. aastast (Eesti Akrediteerimiskeskus, L121).</span></li><li>${ic("i-sun")}<span>2022. aastal esimene Eesti labor, mis on akrediteeritud päikeseelektrisüsteemide mõõtmiseks.</span></li></ul>
    <h2 class="u-fs24-m24_0_12">Liikmelisus</h2><ul class="checks">${["Eesti Elektritööde Ettevõtjate Liit (EETEL)", "Eesti Kaubandus-Tööstuskoda", "Eesti Maksumaksjate Liit"].map(x => `<li>${ic("i-check")}<span>${x}</span></li>`).join("")}</ul></div>
    <div><h2 class="u-fs24-mb12">Dokumendid</h2>${docList("padevused")}</div></div></section>`;
  return layout({ title: "Pädevused ja sertifikaadid", desc: "E-Service AS akrediteeringud, pädevused, sertifikaadid ja liikmelisus.", body, nav: "ettevottest", canonical: "/padevused", alt: "/en/about" });
}
function pageSafety() {
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <a href="/ettevottest">Ettevõttest</a> › <span aria-current="page">Ohutus ja kvaliteet</span></nav><h1>Ohutus ja kvaliteet</h1></div></div>
  <section class="sec"><div class="wrap two"><div><p class="lede">Töötame ohutult ja kokkulepitud kvaliteediga. Põhimõtted ja kehtivad dokumendid on kõrval.</p></div><div><h2 class="u-fs24-mb12">Dokumendid</h2>${docList("ohutus")}</div></div></section>`;
  return layout({ title: "Ohutus ja kvaliteet", desc: "E-Service AS ohutuse ja kvaliteedi põhimõtted ning dokumendid.", body, nav: "ettevottest", canonical: "/ohutus", alt: "/en/about" });
}
const PEOPLE = [["Krister Peetmaa", "Juhatuse liige, tegevjuht", "krister@eservice.ee", "+372 512 3006"], ["Madis Hunt", "Äriarendusjuht", "madis.hunt@eservice.ee", "+372 512 3033"], ["Vaido Sooäär", "Ehitusosakonna juht", "vaido@eservice.ee", "+372 512 3043"], ["Evgeny Emeliyanov", "Käiduosakonna juht", "evgeny@eservice.ee", "+372 512 3014"], ["Indrek Lillemäe", "Projekteerimisosakonna juht", "indrek.lillemae@eservice.ee", "+372 512 3057"], ["Priit Paltmann", "Võrguhoolduse osakonna juht", "priit.paltmann@eservice.ee", "+372 512 3002"], ["Andre Lindvest", "Targa võrgu osakonna juht", "andre.lindvest@eservice.ee", "+372 512 3005"], ["Ahti Sillat", "Mõõtelabori juht", "ahti@eservice.ee", "+372 512 3004"], ["Kristina Straukaite", "Personalijuht", "cv@eservice.ee", "+372 512 3017"]];
function pageContact() {
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Kontakt</span></nav>
    <div class="row"><div><h1>Kontakt</h1><p class="lede">Hinnapäringu saatmiseks kasutage lehe ülaosas nuppu „Küsi pakkumust“. Päring jõuab kohe õige inimeseni.</p></div></div></div></div>
  <section class="sec"><div class="wrap u-dgrid-gap36">
    <div class="card hot u-maxw520"><small>Rike või avarii</small><a href="${ORG.hotHref}">${ORG.hot}</a><small>Operatiivtelefon 24/7</small></div>
    <div class="offices">${ORG.offices.map(x => `<div class="card"><h3>${x.city}</h3>${x.note ? `<small class="u-cmuted">${x.note}</small>` : ""}<p>${x.addr}</p><a class="l" href="${tel(x.phone)}">${ic("i-phone")}${x.phone}</a><a class="l" href="mailto:${x.email}">${ic("i-mail")}${x.email}</a></div>`).join("")}</div>
    <div><h2 class="u-fs26-mb14">Kontaktisikud</h2><div class="tblw"><table class="resp"><thead><tr><th>Nimi</th><th>Ametikoht</th><th>E-post</th><th>Telefon</th></tr></thead><tbody>
      ${PEOPLE.map(p => `<tr><td><b>${p[0]}</b></td><td>${p[1]}</td><td><a href="mailto:${p[2]}">${p[2]}</a></td><td><a href="${tel(p[3])}">${p[3]}</a></td></tr>`).join("")}</tbody></table></div></div>
    <div><h2 class="u-fs22-mb10">Rekvisiidid</h2><p>${ORG.name} · Registrikood ${ORG.reg} · KMKR ${ORG.vat} · Salve tn 2a, Tallinn 11612</p></div>
  </div></section>`;
  return layout({ title: "Kontakt", desc: `E-Service AS kontaktid: Tallinn, Tartu, Pärnu. Rikketelefon 24/7 ${ORG.hot}, ${ORG.email}.`, body, nav: "kontakt", canonical: "/kontakt", alt: "/en/contact" });
}

/* ---------- karjäär ---------- */
function pageCareer() {
  const careers = lazy("careers"), jobs = careers.activeJobs(), maxMB = lazy("cms").settings().maxFileMB;
  const roles = { jobs: jobs.map(j => j.title), roles: careers.APP_ROLES };
  const jobsLd = jobs.map(j => ({ "@context": "https://schema.org", "@type": "JobPosting", title: j.title, description: j.descr || j.title, datePosted: j.created, validThrough: j.deadline,
    employmentType: j.type === "Täistööaeg" ? "FULL_TIME" : j.type === "Osaline tööaeg" ? "PART_TIME" : j.type === "Praktika" ? "INTERN" : "TEMPORARY",
    hiringOrganization: { "@type": "Organization", name: ORG.name }, jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: j.location || "Tallinn", addressCountry: "EE" } } }));
  const body = `<div class="ph lime"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Karjäär</span></nav><h1>Töö ja praktika</h1><p class="lede">Ootame elektrikuid, insenere ja praktikante.</p></div></div>
    <section class="sec u-pb0"><div class="wrap"><h2 class="u-fscl24_3vw_32-mb16">Avatud kohad</h2>
      ${jobs.length ? `<div class="jobs">${jobs.map(j => `<article class="job${j.image ? " has-img" : ""}">${j.image ? `<img class="jimg${careers.jobOrient(j) === "v" ? " v" : ""}" src="/failid/kuulutus/${esc(j.id)}" alt="" width="${careers.jobImg(j).w}" height="${careers.jobImg(j).h}" loading="lazy">` : ""}<div class="jt"><h3>${esc(j.title)}</h3><p>${esc([j.location, j.type].filter(Boolean).join(" · "))}</p>${j.descr ? `<p class="jd">${esc(j.descr)}</p>` : ""}</div>
        <div class="jr"><small>Kandideeri kuni <b>${fmtDate(j.deadline)}</b></small><a class="btn red sm" href="#apply" data-applyjob="${esc(j.title)}">Kandideeri</a></div></article>`).join("")}</div><p class="note u-maxw640-mt16">Ei näe sobivat ametikohta? Täida siiski kandideerimisvorm ning hoiame Sind tulevaste võimaluste jaoks meeles.</p>`
      : `<p class="note u-maxw640">Praegu on kõik ametikohad täidetud, kuid oleme alati huvitatud kohtuma heade spetsialistidega. Täida kandideerimisvorm ning hoiame Sind tulevaste võimaluste jaoks meeles.</p>`}
    </div></section>
    <section class="sec"><div class="wrap sv-grid">
      <div><div class="fbox" id="apply" aria-live="polite" data-maxmb="${maxMB}"><noscript><p>Kandideerimisvorm vajab JavaScripti. Saada CV aadressile <a href="mailto:cv@eservice.ee">cv@eservice.ee</a>.</p></noscript></div></div>
      <aside class="side"><div class="pcard"><span class="eb">Küsimused kandideerimise kohta</span><div><b class="nm">Kristina Straukaite</b><span class="rl">Personalijuht</span></div><a class="sbo" href="mailto:cv@eservice.ee">${ic("i-mail")}<span>cv@eservice.ee</span></a><a class="sbo" href="tel:+3725123017">${ic("i-phone")}<span>+372 512 3017</span></a></div></aside>
    </div></section>
    <script type="application/json" id="es-roles">${JSON.stringify(roles).replace(/</g, "\\u003c")}</script>`;
  return layout({ title: "Karjäär", desc: "Töö ja praktika E-Service AS-is. Vaata avatud kohti ja kandideeri: lisa CV ja soovi korral video.", body, nav: "karjaar", bodyClass: "inform", canonical: "/karjaar", alt: "/en/about",
    scripts: ["/js/apply.js"], head: jobsLd.map(ldJson).join("") });
}

/* ---------- tehtud tööd ---------- */
function pageRefs(q = {}) {
  const lib = lazy("library"), pub = lib.publishedRefs();
  const f = { s: SVC[q.teenus] ? q.teenus : "", c: typeof q.klient === "string" ? q.klient.slice(0, 80) : "" };
  const list = pub.filter(r => (!f.s || r.service === f.s || (r.tags || []).includes(f.s)) && (!f.c || r.client === f.c));
  const qs = (s, c) => { const p = new URLSearchParams(); if (s) p.set("teenus", s); if (c) p.set("klient", c); const x = p.toString(); return "/tehtud-tood" + (x ? "?" + x : ""); };
  const svcs = ES.SERVICES.filter(sv => pub.some(x => x.service === sv.slug || (x.tags || []).includes(sv.slug)));
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Tehtud tööd</span></nav><h1>Tehtud tööd</h1><p class="lede">Valik objekte, mille kliendid on lubanud avaldada.</p></div></div>
  <section class="sec"><div class="wrap">
    ${svcs.length ? `<nav class="svcflt" aria-label="Filtreeri teenuse järgi"><a href="${qs("", f.c)}"${!f.s ? ' aria-current="true"' : ""}>${ic("i-layers")}Kõik</a>${svcs.map(sv => `<a href="${qs(sv.slug, f.c)}"${f.s === sv.slug ? ' aria-current="true"' : ""}>${ic(sv.icon)}${esc(sv.name)}</a>`).join("")}</nav>` : ""}
    <div class="flts">${f.c ? `<span class="rfchip">Klient: <b>${esc(f.c)}</b><a href="${qs(f.s, "")}" aria-label="Eemalda kliendi filter">×</a></span>` : ""}</div>
    ${list.length ? `<div class="refgrid">${list.map(r => `<a class="refc" href="/tehtud-tood/${esc(r.id)}">${r.photos[0] ? `<span class="ri"><img src="/failid/pilt/${esc(r.photos[0])}" alt="" loading="lazy">${lib.refCat(r) ? `<span class="catlbl">${esc(lib.refCat(r))}</span>` : ""}</span>` : ""}<div><small>${esc(r.client || "")}</small><h3>${esc(r.title)}</h3><p>${esc([r.client, r.scope, r.time].filter(Boolean).join(" · "))}</p></div></a>`).join("")}</div>`
      : `<p class="note u-maxw640">${pub.length ? "Valitud filtritega objekte ei leitud." : "Referentsid avaldatakse kliendi loal. Küsige meilt teie valdkonna sarnaseid töid: helistage " + ORG.phone + "."}</p>`}
  </div></section>${ctaBand()}`;
  return layout({ title: "Tehtud tööd", desc: "E-Service AS referentsid: elektritööd, päikesejaamad, käit ja hooldus, mõõtmised.", body, nav: "tehtud-tood", canonical: "/tehtud-tood", alt: "/en/about" });
}
function pageRef(id) {
  const lib = lazy("library"), r = lib.getRef(id); if (!r || r.state !== "pub") return null;
  const media = r.photos.map(lib.getMedia).filter(Boolean);
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <a href="/tehtud-tood">Tehtud tööd</a> › <span aria-current="page">${esc(r.title)}</span></nav><h1>${esc(r.title)}</h1></div></div>
  <section class="sec"><div class="wrap sv-grid"><div>
    <dl class="rfacts">${[["Teenus", (SVC[r.service] || {}).name], ["Klient", r.client], ["Maht", r.scope], ["Aeg", r.time]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${media.length ? `<div class="rphotos big">${media.map(m => `<img src="/failid/pilt/${esc(m.id)}" alt="${esc(m.alt || r.title)}">`).join("")}</div>` : ""}
    ${[["Ülesanne", r.task], ["Lahendus", r.solution], ["Tulemus", r.result]].filter(x => x[1]).map(([h, v]) => `<div class="block"><h2>${h}</h2><p>${esc(v)}</p></div>`).join("")}
    ${r.quote ? `<blockquote class="rq">„${esc(r.quote)}“${r.quoteBy ? `<cite>${esc(r.quoteBy)}</cite>` : ""}</blockquote>` : ""}</div>
    <aside class="side"><div class="card"><h3>${esc((SVC[r.service] || {}).name || "")}</h3><a class="btn ghost" href="/teenused/${esc(r.service)}">Vaata teenust</a></div></aside></div></section>${ctaBand()}`;
  return layout({ title: r.title, desc: [r.client, r.scope, r.time].filter(Boolean).join(", "), body, nav: "tehtud-tood", canonical: `/tehtud-tood/${r.id}`, alt: "/en/about" });
}

/* ---------- privaatsus ---------- */
function pagePrivacy() {
  const st = lazy("cms").settings();
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Asukoht"><a href="/">Avaleht</a> › <span aria-current="page">Privaatsus</span></nav><h1>Privaatsus ja küpsised</h1><p class="lede">Kuidas ${ORG.name} kodulehe kaudu saadud andmeid kasutab.</p></div></div>
  <section class="sec"><div class="wrap u-maxw780-dgrid-gap22">
    <div><h2 class="u-fs22-mb8">Vastutav töötleja</h2><p>${ORG.name}, registrikood ${ORG.reg}, Salve tn 2a, Tallinn 11612, <a href="mailto:${ORG.email}">${ORG.email}</a>.</p></div>
    <div><h2 class="u-fs22-mb8">Päringuvormi andmed</h2><p>Päringuvormi kaudu kogume nime, e-posti, telefoni, vajadusel ettevõtte või organisatsiooni nime, teie vastused vormi küsimustele, lisainfo ja lisatud failid. Kasutame neid ainult päringule vastamiseks ja pakkumuse koostamiseks. Päring edastatakse e-postiga teenuse eest vastutavale töötajale. Päringuid säilitame kuni ${st.retentionMonths} kuud.</p></div>
    <div><h2 class="u-fs22-mb8">Kandideerimise andmed</h2><p>Kandideerimisvormi kaudu kogume nime, e-posti, telefoni, valdkonna, tutvustuse, CV ja muud lisatud failid ning soovi korral video või videolingi. Kasutame neid ainult värbamiseks. Kui te pole andnud nõusolekut andmete säilitamiseks tulevaste konkursside jaoks, kustutame need ${st.appRetentionMonths} kuu pärast; nõusoleku korral kuni ${st.retentionMonths} kuu pärast.</p></div>
    <div><h2 class="u-fs22-mb8">Teie õigused</h2><p>Teil on õigus küsida oma andmete koopiat, neid parandada või kustutada. Kirjutage <a href="mailto:${ORG.email}">${ORG.email}</a>.</p></div>
    <div><h2 class="u-fs22-mb8">Küpsised ja statistika</h2><p>Avalik koduleht ei kasuta jälgimisküpsiseid. Pooleli oleva päringuvormi vastused hoitakse ainult teie brauseris, et need ei kaoks lehte vahetades. Statistikasse loeme ainult teenuse, vormi sammu ja sündmuse liigi (nt kõne 24/7 numbrile), ilma isikuandmeteta. Halduskeskkonna sisselogimisel kasutatakse ühte vajalikku sessiooniküpsist.</p></div>
  </div></section>`;
  return layout({ title: "Privaatsus ja küpsised", desc: "E-Service AS kodulehe privaatsustingimused ja küpsised.", body, canonical: "/privaatsus" });
}

/* ---------- päringuvorm (ET ja EN) ---------- */
function pageForm(slug, lang = "et") {
  const en = lang === "en", cms = lazy("cms");
  const names = Object.fromEntries(ES.ALL_SERVICES.map(s => [s.slug, en ? cms.enName(s.slug) : s.name]));
  const live = (en ? cms.enLive() : ES.SERVICES).map(s => s.slug);
  const pub = { lang, related: ES.RELATED, names, live, maxMB: cms.settings().maxFileMB };
  // Päringuassistent üldpäringu lehel (teenuse lehelt tulles on teenus juba valitud ja vorm lühem)
  const chat = !slug && lazy("chatbot").available();
  const body = `<div class="ph u-py28_24"><div class="wrap"><nav class="crumb" aria-label="${en ? "Breadcrumb" : "Asukoht"}"><a href="${en ? "/en" : "/"}">${en ? "Home" : "Avaleht"}</a> › <span aria-current="page">${en ? "Request a quote" : "Päring"}</span></nav><h1 class="u-m0">${en ? "Request a quote" : "Küsi pakkumust"}</h1></div></div>
  <section class="sec u-pt28"><div class="wrap"><div class="fwrap">${chat ? `<div class="fbox chatbox" id="chat" hidden data-lang="${lang}" data-maxmb="${esc(pub.maxMB)}"></div>` : ""}<div class="fbox" id="form" aria-live="polite" data-start="${esc(slug || "")}">
    <noscript><p>${en ? "The request form needs JavaScript. Email us at" : "Päringuvorm vajab JavaScripti. Kirjutage meile"} <a href="mailto:${ORG.email}">${ORG.email}</a> ${en ? "or call" : "või helistage"} ${ORG.phone}.</p></noscript>
  </div>
  <p class="u-fs14-cmuted-mt14-tacenter">${en ? "Fault or emergency? Call 24/7:" : "Rike või avarii? Helistage 24/7:"} <a href="${ORG.hotHref}"><b>${ORG.hot}</b></a></p></div></div></section>
  <script type="application/json" id="es-content">${JSON.stringify(pub).replace(/</g, "\\u003c")}</script>`;
  const svcName = slug && (slug === "abi" ? (en ? ES.UI.en.help : ES.HELP.name) : names[slug]);
  const base = en ? "/en/quote" : "/paring";
  return layout({ lang, title: svcName ? `${en ? "Quote" : "Päring"}: ${svcName}` : (en ? "Request a quote" : "Küsi pakkumust"), desc: en ? "Send E-Service AS a request. The form only asks what the chosen service needs." : "Saatke E-Service AS-ile päring. Vorm küsib ainult valitud teenuse jaoks vajalikku infot.", body, bodyClass: "inform",
    canonical: slug ? `${base}/${slug}` : base, alt: en ? (slug ? `/paring/${slug}` : "/paring") : (slug && (slug === "abi" || cms.enName(slug)) ? `/en/quote/${slug}` : "/en/quote"), cta: slug ? `${base}/${slug}` : base,
    scripts: ["/js/data.js", "/js/form.js", ...(chat ? ["/js/chat.js"] : [])] });
}

/* ---------- inglise keel ---------- */
function pageHomeEn() {
  const lib = lazy("library"), cms = lazy("cms");
  const hero = lib.slot("hero", "/img/hero.jpg", "E-Service electrician on a pole next to a solar park, company van in front");
  const g = k => cms.enLive().filter(s => s.group === k).map(s => `<li><a href="/en/services/${s.slug}">${ic(s.icon)}${esc(cms.enName(s.slug))}</a></li>`).join("");
  const body = `<section class="hero"><div class="wrap in"><div class="txt"><span class="eyebrow u-clime">Electrical works since 1992</span><h1>Connections that last.</h1>
      <p>We build, design and keep electrical installations running, from the socket to the power grid. Across Estonia, around the clock.</p>
      <div class="ctas"><a class="btn white" href="/en/services">Our services</a></div></div>
    <div class="img"><img src="${esc(hero.url)}" alt="${esc(hero.alt)}"></div></div>${heroBand(true)}</section>
  <nav class="paths" aria-label="Quick links"><div class="wrap pg">
    <a href="/en/services/elektritood">${ic("i-tower")}<small>Construction</small><b>New site</b><span>Electrical works, design, grid connection</span></a>
    <a href="/en/services/kait-ja-hooldus">${ic("i-tools")}<small>Facilities</small><b>Operation and maintenance</b><span>Supervisor, operation plan, 24/7</span></a>
    <a href="/en/services/paikesejaamad">${ic("i-sun")}<small>Energy</small><b>Solar, battery, charger</b><span>Solution with installation</span></a>
    <a href="/en/about">${ic("i-award")}<small>Company</small><b>About us</b><span>Since 1992, accredited laboratory</span></a></div></nav>
  <section class="sec svcsec"><div class="wrap"><div class="hd"><h2>Services</h2></div>
    <div class="svc dirB"><div class="col c1"><h3>${GROUPS_EN.ehitus}</h3><p>From design to measurements and handover.</p><ul>${g("ehitus")}</ul></div>
    <div class="col c2"><h3>${GROUPS_EN.too}</h3><p>Supervision, scheduled maintenance and fault repair 24/7.</p><ul>${g("too")}</ul></div></div></div></section>
  <section class="sec flowsec"><div class="wrap"><div class="hd"><h2>Work process</h2></div>${flowHtml([["i-chat", "We map the need"], ["i-layers", "We plan the solution"], ["i-file", "We make an offer"], ["i-worker", "We deliver"], ["i-shield", "We keep it running"]])}</div></section>
  <section class="sec"><div class="wrap"><div class="hd"><h2>Trusted by</h2></div>${clientsHtml(true)}</div></section>${ctaBand("en")}`;
  return layout({ lang: "en", title: "Electrical works since 1992", desc: "We build, design and keep electrical installations running, from the socket to the power grid. Across Estonia, around the clock.", body, canonical: "/en", alt: "/" });
}
function pageServicesEn() {
  const cms = lazy("cms");
  const card = s => `<a class="svcard" href="/en/services/${s.slug}">${ic(s.icon)}<h3>${esc(cms.enName(s.slug))}</h3><p>${esc(cms.svc(s.slug).en.pub.lead)}</p><span class="go">Read more →</span></a>`;
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Breadcrumb"><a href="/en">Home</a> › <span aria-current="page">Services</span></nav><h1>Services</h1><p class="lede">We build and install new solutions and keep existing installations running.</p></div></div>
  <section class="sec"><div class="wrap">${Object.keys(GROUPS_EN).map(k => `<h2 class="gh">${GROUPS_EN[k]}</h2><div class="grid3 u-mb36">${cms.enLive().filter(s => s.group === k).map(card).join("")}</div>`).join("")}
  <a class="svcard u-bdsdashed-maxw520" href="/en/quote/abi">${ic("i-chat")}<h3>Not sure which service fits?</h3><p>Describe your need in your own words and we will route it to the right person.</p><span class="go">I need help choosing →</span></a></div></section>`;
  return layout({ lang: "en", title: "Services", desc: "E-Service AS services: electrical works, design, solar plants, batteries, EV chargers, operation and maintenance, measurement laboratory.", body, nav: "services", canonical: "/en/services", alt: "/teenused" });
}
function pageServiceEn(slug) {
  const o = lazy("cms").enObj(slug); if (!o) return null;
  return layout({ lang: "en", title: o.name, desc: o.lead, body: serviceBody(o, o.related, "en"), nav: "services", canonical: `/en/services/${slug}`, alt: `/teenused/${slug}`, cta: `/en/quote/${slug}`, head: serviceLd(o, "en") });
}
function pageAboutEn() {
  const hist = [["1992", "The company was founded; first maintenance and repair works."], ["1995", "Medium-voltage measurement and cable fault location laboratory acquired."], ["1996", "Operation management and maintenance service started, as did cooperation with Elektrilevi."], ["2003", "The measurement laboratory was accredited."], ["2022", "The first laboratory in Estonia accredited to measure solar power systems."]];
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Breadcrumb"><a href="/en">Home</a> › <span aria-current="page">About us</span></nav><h1>A reliable partner in the electrical field</h1><p class="lede">E-Service AS is an Estonian-owned electrical engineering company founded in 1992. Our head office and base are in Nõmme, Tallinn, with a larger unit in Tartu and employees across Estonia.</p></div></div>
  <section class="sec"><div class="wrap"><div class="facts"><div><b>30+</b>years</div><div><b>350+</b>sites in operation</div><div><b>160+</b>employees</div><div><b>€15m+</b>annual turnover</div></div></div></section>
  <section class="sec soft"><div class="wrap two"><div><h2 class="u-fs28-mb16">History</h2><ul class="timeline">${hist.map(([y, x]) => `<li><b>${y}</b><span>${x}</span></li>`).join("")}</ul></div>
    <div class="u-dgrid-gap28-acstart"><div><h2 class="u-fs28-mb12">Mission</h2><p>To be a reliable and flexible partner in the electrical field. Our goal is to digitalise our core processes by 2027.</p></div>
    <div><h3 class="u-mb8">Memberships</h3><ul class="checks">${["Estonian Association of Electrical Contractors (EETEL)", "Estonian Chamber of Commerce and Industry", "Estonian Taxpayers Association"].map(x => `<li>${ic("i-check")}<span>${x}</span></li>`).join("")}</ul></div></div></div></section>${ctaBand("en")}`;
  return layout({ lang: "en", title: "About us", desc: "E-Service AS is an Estonian-owned electrical engineering company founded in 1992, headquartered in Nõmme, Tallinn, with a unit in Tartu.", body, nav: "about", canonical: "/en/about", alt: "/ettevottest" });
}
function pageContactEn() {
  const body = `<div class="ph"><div class="wrap"><nav class="crumb" aria-label="Breadcrumb"><a href="/en">Home</a> › <span aria-current="page">Contact</span></nav><h1>Contact</h1><p class="lede">To request a quote, use the “Request a quote” button at the top of the page. Your request goes straight to the right person.</p></div></div>
  <section class="sec"><div class="wrap u-dgrid-gap36"><div class="card hot u-maxw520"><small>Fault or emergency</small><a href="${ORG.hotHref}">${ORG.hot}</a><small>24/7 operations line</small></div>
    <div class="offices">${ORG.offices.map(x => `<div class="card"><h3>${x.city}</h3><p>${x.addr}</p><a class="l" href="${tel(x.phone)}">${ic("i-phone")}${x.phone}</a><a class="l" href="mailto:${x.email}">${ic("i-mail")}${x.email}</a></div>`).join("")}</div>
    <div><h2 class="u-fs22-mb10">Company details</h2><p>E-Service AS · Registry code ${ORG.reg} · VAT ${ORG.vat} · Salve tn 2a, Tallinn 11612, Estonia</p></div></div></section>`;
  return layout({ lang: "en", title: "Contact", desc: `E-Service AS contacts: Tallinn, Tartu, Pärnu. 24/7 fault line ${ORG.hot}, ${ORG.email}.`, body, nav: "contact", canonical: "/en/contact", alt: "/kontakt" });
}

function page404(lang = "et") {
  const en = lang === "en";
  const body = `<div class="ph"><div class="wrap"><h1>${en ? "Page not found" : "Lehte ei leitud"}</h1><p class="lede">${en ? `The address may have changed. <a href="/en">Home</a> or <a href="/en/services">services</a>.` : `Aadress võib olla muutunud. <a href="/">Avalehele</a> või <a href="/teenused">teenuste juurde</a>.`}</p></div></div>`;
  return layout({ lang, title: en ? "Page not found" : "Lehte ei leitud", desc: "", body, noindex: true });
}
function page500() {
  const body = `<div class="ph"><div class="wrap"><h1>Midagi läks valesti</h1><p class="lede">Proovige hetke pärast uuesti või helistage ${ORG.phone}. Rikke korral 24/7: <a href="${ORG.hotHref}">${ORG.hot}</a>.</p></div></div>`;
  return layout({ title: "Viga", desc: "", body, noindex: true });
}

function searchIndex() {
  return [...ES.SERVICES.map(s => ({ t: s.name, d: s.lead, u: "/teenused/" + s.slug, x: [s.name, s.lead, s.problem, ...s.includes, ...s.forWho].join(" ") })),
    { t: "Ettevõttest", d: "Ajalugu, juhtimine, liikmelisus", u: "/ettevottest", x: "ettevõte ajalugu 1992 juhtimine EETEL toetused missioon" },
    { t: "Kontakt", d: "Kontorid, kontaktisikud, rekvisiidid", u: "/kontakt", x: "kontakt telefon e-post Tallinn Tartu Pärnu rekvisiidid" },
    { t: "Karjäär", d: "Töö ja praktika", u: "/karjaar", x: "töö praktika kandideeri cv töökuulutus" },
    { t: "Tehtud tööd", d: "Referentsid", u: "/tehtud-tood", x: "referentsid objektid tehtud tööd" },
    { t: "Pädevused ja sertifikaadid", d: "Akrediteeringud, dokumendid", u: "/padevused", x: "pädevus sertifikaat akrediteering hange dokumendid" },
    { t: "Ohutus ja kvaliteet", d: "Põhimõtted ja dokumendid", u: "/ohutus", x: "ohutus kvaliteet dokumendid" },
    { t: "Küsi pakkumust", d: "Päringuvorm", u: "/paring", x: "päring pakkumus pakkumine hinnapäring vorm" }];
}

module.exports = { publicOrigin, hostAllowed, layout, esc, ic, tel, kb, fmtDate, pageHome, pageServices, pageService, serviceBody, pageCompany, pageCompetence, pageSafety, pageContact, pageCareer, pageRefs, pageRef,
  pagePrivacy, pageForm, pageHomeEn, pageServicesEn, pageServiceEn, pageAboutEn, pageContactEn, page404, page500, searchIndex };
