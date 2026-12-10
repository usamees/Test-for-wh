const express = require("express");
const path = require("node:path");
const cookieParser = require("cookie-parser");

const db = require("./site/db");
const cms = require("./site/cms");
const inquiries = require("./site/inquiries");
const careers = require("./site/careers");
const render = require("./site/render");
const files = require("./site/files");

const healthRoutes = require("./routes/health");
const pageRoutes = require("./routes/pages");
const apiRoutes = require("./routes/api");
const adminRoutes = require("./routes/admin");

db.open();
const generatedAdminPassword = cms.seed();
require("./site/library").seedClientRefs();

const app = express();
app.disable("x-powered-by");
/* Pöördproksi usaldus (mõjutab req.ip-d, millel põhinevad sisselogimise ja vormide IP-piirangud).
   TRUST_PROXY=true tähendab ühte proksit (nginx/Apache samas masinas), mitte „usalda kõiki“: muidu saaks
   igaüks X-Forwarded-For päisega oma IP-d vahetada ja piirangutest mööda minna. Mitu proksit järjest
   (nt Cloudflare + nginx): TRUST_PROXY=2. Võib anda ka proksi IP-d/võrgud: TRUST_PROXY=127.0.0.1,10.0.0.0/8. */
function trustProxySetting(v) {
  v = String(v || "").trim();
  if (!v || v === "false") return false;
  if (v === "true") return 1;
  if (/^\d+$/.test(v)) return Number(v);
  return v.split(",").map(x => x.trim()).filter(Boolean);
}
app.set("trust proxy", trustProxySetting(process.env.TRUST_PROXY));
// Kui päringutel on X-Forwarded-For, aga TRUST_PROXY puudub, on kõigi külastajate IP proksi oma:
// IP-piirang blokeeriks sisselogimise kõigile korraga. Hoiatame logis üks kord.
let proxyWarned = !!process.env.TRUST_PROXY;
app.use((req, res, next) => {
  if (!proxyWarned && req.headers["x-forwarded-for"]) {
    proxyWarned = true;
    console.warn("HOIATUS: päringutel on X-Forwarded-For päis, aga TRUST_PROXY pole seatud. IP-piirangud näevad kõiki külastajaid proksi aadressina. Sea TRUST_PROXY=true (üks proksi) või proksite arv.");
  }
  next();
});

// Turvapäised
const PROD = process.env.NODE_ENV === "production";
const FORCE_HTTPS = process.env.FORCE_HTTPS === "true";
// HSTS saadetakse alati (brauserid arvestavad seda ainult HTTPS-i kaudu); HSTS_MAX_AGE=0 lülitab välja.
const HSTS_MAX_AGE = Number.parseInt(process.env.HSTS_MAX_AGE ?? "31536000", 10);
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(PROD || FORCE_HTTPS ? ["upgrade-insecure-requests"] : [])
].join("; ");
const PERMISSIONS = "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()";

// FORCE_HTTPS=true: HTTP-päringud suunatakse HTTPS-ile (proksi taga vajab TRUST_PROXY-t, muidu on req.secure alati false)
if (FORCE_HTTPS) {
  app.use((req, res, next) => {
    if (req.secure || req.path === "/health" || req.path.startsWith("/health/")) return next();
    if (req.method !== "GET" && req.method !== "HEAD") return res.status(403).type("text").send("HTTPS on kohustuslik");
    // PUBLIC_URL või kontrollitud Host-päis: võõra Host-päisega ei suunata kasutajat ründaja domeenile
    if (!process.env.PUBLIC_URL && !render.hostAllowed(req.get("host"))) return res.status(400).type("text").send("Vigane Host-päis");
    const base = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : render.publicOrigin(req, "https");
    res.redirect(301, base.replace(/^http:/, "https:") + req.originalUrl);
  });
}

app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": PERMISSIONS,
    "Cross-Origin-Opener-Policy": "same-origin"
  });
  // Testkeskkond (nt test.eservice.ee): otsingumootorid ei indekseeri
  if (process.env.NOINDEX === "true") res.set("X-Robots-Tag", "noindex, nofollow");
  if (HSTS_MAX_AGE > 0) res.set("Strict-Transport-Security", `max-age=${HSTS_MAX_AGE}; includeSubDomains`);
  next();
});

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public"), { maxAge: PROD ? "7d" : 0 }));

app.use("/health", healthRoutes);
app.use("/api", apiRoutes);
app.use("/haldus", adminRoutes);
app.use("/", pageRoutes);

app.use((req, res) => res.status(404).type("html").send(render.page404(req.path.startsWith("/en") ? "en" : "et")));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith("/api/")) return res.status(500).json({ error: "Serveri viga" });
  res.status(500).type("html").send(render.page500());
});

/** Iga tunni järel: ülevaatuse meeldetuletused ja vanade päringute kustutamine. */
function startScheduler() {
  const tick = async () => {
    try {
      await cms.runReminders();
      const st = cms.settings();
      const n = inquiries.purgeOld(st.retentionMonths) + careers.purgeOld(st.appRetentionMonths, st.retentionMonths);
      if (n) console.log(`Kustutati ${n} säilitusaja ületanud päringut või kandideerimist`);
      files.purgeTemp();
    } catch (e) { console.error("Ajastatud töö viga", e); }
  };
  tick();
  setInterval(tick, 60 * 60 * 1000).unref();
}

const PORT = process.env.PORT || 3000;
// Jagatud hostingus ei tohi kuulata kõikidel aadressidel: sea HOST=127.0.0.1 (või hostingu antud aadress)
const HOST = process.env.HOST || undefined;

// Only start the server when this file is run directly (e.g. `npm run dev`),
// so the tests can import `app` without opening a real port.
if (require.main === module) {
  // Vigane Entra seadistus peatab käivitamise kohe, mitte esimesel sisselogimisel
  const entraCfg = require("./site/entra").config();
  console.log(entraCfg ? `Halduse sisselogimine: Microsoft Entra ID (tagasisuunamine ${entraCfg.redirect}).` : "Halduse sisselogimine: ainult parooliga (ENTRA_* puudub).");
  app.listen(PORT, HOST, () => {
    console.log(`E-Service koduleht: http://${HOST || "localhost"}:${PORT}`);
    if (generatedAdminPassword) {
      // Parooli ei trükita konsooli (logid võivad olla teistele nähtavad), vaid kirjutatakse faili õigustega 600
      const file = cms.writeInitialPasswordFile(generatedAdminPassword);
      console.log(`\nHaldus: http://localhost:${PORT}/haldus  kasutaja: admin`);
      console.log(`ADMIN_PASSWORD puudub, genereeritud esmane parool on failis ${file}. Muuda see halduses (Muuda parooli).\n`);
    }
    if (process.env.NODE_ENV === "production" && !process.env.PUBLIC_URL) console.warn("HOIATUS: PUBLIC_URL puudub. Sitemap, robots.txt ja e-kirjade lingid ei kasuta õiget aadressi.");
  });
  startScheduler();
}

module.exports = app;
module.exports.trustProxySetting = trustProxySetting;
