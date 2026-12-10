const express = require("express");
const path = require("node:path");
const fs = require("node:fs");
const ES = require("../site/data");
const R = require("../site/render");
const cms = require("../site/cms");
const library = require("../site/library");
const files = require("../site/files");
const careers = require("../site/careers");

const router = express.Router();
const send = (res, html, status = 200) => res.status(status).type("html").send(html);

/* ---------- eesti keel ---------- */
router.get("/", (req, res) => send(res, R.pageHome()));
// Apache (DirectoryIndex) võib esilehe päringule lisada vaikefaili nime; need suunatakse esilehele
router.get(["/index.html", "/index.htm", "/index.php", "/index.shtml", "/index.cgi", "/default.htm"], (req, res) => res.redirect(301, "/"));
router.get("/teenused", (req, res) => send(res, R.pageServices()));
router.get("/teenused/:slug", (req, res, next) => {
  const s = ES.SVC[req.params.slug];
  if (!s || !ES.SERVICES.includes(s)) return next();
  send(res, R.pageService(s));
});
router.get("/ettevottest", (req, res) => send(res, R.pageCompany()));
router.get("/padevused", (req, res) => send(res, R.pageCompetence()));
router.get("/ohutus", (req, res) => send(res, R.pageSafety()));
router.get("/kontakt", (req, res) => send(res, R.pageContact()));
router.get("/karjaar", (req, res) => send(res, R.pageCareer()));
router.get("/tehtud-tood", (req, res) => send(res, R.pageRefs(req.query)));
router.get("/tehtud-tood/:id", (req, res, next) => { const html = R.pageRef(req.params.id); return html ? send(res, html) : next(); });
router.get("/privaatsus", (req, res) => send(res, R.pagePrivacy()));
const formSlugOk = (slug, en) => slug === "abi" || (ES.SVC[slug] && ES.SERVICES.includes(ES.SVC[slug]) && (!en || cms.enName(slug)));
router.get("/paring", (req, res) => send(res, R.pageForm(null)));
router.get("/paring/:slug", (req, res) => formSlugOk(req.params.slug) ? send(res, R.pageForm(req.params.slug)) : res.redirect(302, "/paring"));

/* ---------- inglise keel ---------- */
router.get("/en", (req, res) => send(res, R.pageHomeEn()));
router.get("/en/services", (req, res) => send(res, R.pageServicesEn()));
router.get("/en/services/:slug", (req, res) => { const html = R.pageServiceEn(req.params.slug); return html ? send(res, html) : res.redirect(302, "/en/services"); });
router.get("/en/about", (req, res) => send(res, R.pageAboutEn()));
router.get("/en/contact", (req, res) => send(res, R.pageContactEn()));
router.get("/en/quote", (req, res) => send(res, R.pageForm(null, "en")));
router.get("/en/quote/:slug", (req, res) => formSlugOk(req.params.slug, true) ? send(res, R.pageForm(req.params.slug, "en")) : res.redirect(302, "/en/quote"));
router.get("/en/*", (req, res) => send(res, R.page404("en"), 404));

/* ---------- failid (pildid ja dokumendid; ainult avaldatavad) ---------- */
router.get("/failid/pilt/:id", (req, res, next) => {
  const m = library.getMedia(req.params.id);
  if (!library.mediaPublic(m)) return next();
  // Sisutüüp ainult laiendi järgi (lubatud on vaid pildid), mitte üleslaadija brauseri antud MIME järgi
  const p = files.fullPath("media", m.stored_name); if (!files.IMAGE_EXT.includes(files.ext(p)) || !fs.existsSync(p)) return next();
  res.set({ "Cache-Control": "public, max-age=3600", "Content-Disposition": "inline" }).type(files.mimeOf(p)).sendFile(p);
});
router.get("/failid/kuulutus/:id", (req, res, next) => {
  const j = careers.getJob(req.params.id), p = careers.jobLive(j) && careers.jobImagePath(j);
  if (!p || !files.IMAGE_EXT.includes(files.ext(p)) || !fs.existsSync(p)) return next();
  res.set({ "Cache-Control": "public, max-age=3600", "Content-Disposition": "inline" }).type(files.mimeOf(p)).sendFile(p);
});
router.get("/failid/dokument/:id", (req, res, next) => {
  const d = library.getDoc(req.params.id);
  if (!library.docLive(d)) return next();
  const p = files.fullPath("docs", d.stored_name); if (!fs.existsSync(p)) return next();
  library.goal("dok_allalaadimine");
  res.download(p, d.orig_name, { headers: { "Cache-Control": "no-cache" } });
});

// Jagatud vormiloogika brauserile
router.get("/js/data.js", (req, res) => {
  res.type("application/javascript").sendFile(path.join(__dirname, "..", "site", "data.js"), { maxAge: "1h" });
});
router.get("/api/otsing.json", (req, res) => res.json(R.searchIndex()));

/* ---------- otsingumootorid ja AI-d ---------- */
const base = req => R.publicOrigin(req);
const xml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
router.get("/robots.txt", (req, res) => {
  // Testkeskkond: roomamine lubatud, et Google näeks iga lehe „noindex“ märget ja eemaldaks need otsingust.
  // (Disallow: / takistaks märke nägemist ja juba indekseeritud aadressid jääksid otsingusse.)
  if (process.env.NOINDEX === "true") return res.type("text/plain").send("User-agent: *\nDisallow:\n");
  res.type("text/plain").send(`User-agent: *\nDisallow: /haldus\nDisallow: /api/\nAllow: /\n\nSitemap: ${base(req)}/sitemap.xml\n`);
});
router.get("/sitemap.xml", (req, res) => {
  const et = ["/", "/teenused", ...ES.SERVICES.map(s => `/teenused/${s.slug}`), "/tehtud-tood", ...library.publishedRefs().map(r => `/tehtud-tood/${r.id}`),
    "/ettevottest", "/padevused", "/ohutus", "/karjaar", "/kontakt", "/paring", "/privaatsus"];
  const en = ["/en", "/en/services", ...cms.enLive().map(s => `/en/services/${s.slug}`), "/en/about", "/en/contact", "/en/quote"];
  res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...et, ...en].map(u => `  <url><loc>${xml(base(req) + u)}</loc></url>`).join("\n")}\n</urlset>\n`);
});
// Lühikokkuvõte keelemudelitele (llms.txt): kes me oleme, teenused ja kontaktid
router.get("/llms.txt", (req, res) => {
  const b = base(req), O = ES.ORG;
  const lines = [`# ${O.name}`, "", "> Eesti elektritööde ettevõte alates 1992: projekteerimine, elektritööd, päikesejaamad, akud, autolaadijad, käit ja hooldus 24/7, rikketööd, akrediteeritud mõõtelabor (L121) ja raamlepingud. Tegutseme üle Eesti.", "",
    `Rikketelefon 24/7: ${O.hot}. Üldkontakt: ${O.phone}, ${O.email}. Registrikood ${O.reg}. Aadress: Salve tn 2a, Tallinn.`, "", "## Teenused",
    ...ES.SERVICES.map(s => `- [${s.name}](${b}/teenused/${s.slug}): ${s.lead}`), "", "## Ettevõte",
    `- [Ettevõttest](${b}/ettevottest): ajalugu, juhtimine, liikmelisus`, `- [Pädevused ja sertifikaadid](${b}/padevused)`, `- [Tehtud tööd](${b}/tehtud-tood)`, `- [Kontakt](${b}/kontakt)`, `- [Küsi pakkumust](${b}/paring)`,
    "", "## English", ...cms.enLive().map(s => `- [${cms.enName(s.slug)}](${b}/en/services/${s.slug})`), `- [About us](${b}/en/about)`, `- [Contact](${b}/en/contact)`, ""];
  res.type("text/plain; charset=utf-8").send(lines.join("\n"));
});

module.exports = router;
