const express = require("express");
const fs = require("node:fs");
const multer = require("multer");
const ES = require("../site/data");
const cms = require("../site/cms");
const inquiries = require("../site/inquiries");
const careers = require("../site/careers");
const library = require("../site/library");
const files = require("../site/files");
const antivirus = require("../site/antivirus");
const V = require("../site/admin-views");
const entra = require("../site/entra");

const router = express.Router();
const COOKIE = "es_sess";
router.use(express.urlencoded({ extended: false, limit: "300kb" }));
router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

const cookieOpts = () => ({ httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" || process.env.FORCE_HTTPS === "true", path: "/haldus" });
const send = (res, html, status = 200) => res.status(status).type("html").send(html);
// Ainult need marsruudid võtavad faile vastu; nende CSRF kontrollib requireCsrf pärast faili lugemist
const UPLOAD_ROUTES = /^\/(referentsid(\/[\w-]+)?|dokumendid|pildipank|kuulutused)$/;
const isMultipart = req => /^multipart\/form-data/i.test(req.get("content-type") || "");

/* ---------- sisselogimine ---------- */
/* Valede katsete piirang 15 minuti kohta: IP kohta (10) ja kasutajatunnuse kohta (30).
   Kasutajapõhine piirang töötab ka siis, kui ründaja vahetab IP-d (nt botivõrk või vale TRUST_PROXY);
   see on IP-piirangust kõrgem, et ühe IP-ga ei saaks teise kasutaja sisselogimist kergesti lukustada. */
const LOGIN_WINDOW = 15 * 60 * 1000, IP_MAX = 10, USER_MAX = 30;
const loginHits = new Map(), userHits = new Map();
function recent(map, key) {
  const now = Date.now(), arr = (map.get(key) || []).filter(t => now - t < LOGIN_WINDOW);
  if (arr.length) map.set(key, arr); else map.delete(key);
  return arr;
}
function loginLimited(ip, login) { return recent(loginHits, ip).length >= IP_MAX || recent(userHits, login).length >= USER_MAX; }
function loginFailed(ip, login) {
  for (const [map, key] of [[loginHits, ip], [userHits, login]]) {
    map.set(key, [...recent(map, key), Date.now()]);
    if (map.size > 10000) for (const k of map.keys()) recent(map, k);
  }
}
const safeNext = n => (typeof n === "string" && /^\/haldus(\/[\w\-/.?=&%]*)?$/.test(n) ? n : "/haldus");

const loginOpts = () => ({ entra: entra.enabled(), local: entra.localLogin() });
const loginPage = (res, o, status) => send(res, V.pageLogin({ ...loginOpts(), ...o }), status);

router.get("/login", (req, res) => loginPage(res, { next: req.query.next }));
router.post("/login", (req, res) => {
  if (entra.localLogin() === "off") return loginPage(res, { error: "Parooliga sisselogimine on välja lülitatud." }, 403);
  const login = String(req.body.login || "").trim().toLowerCase().slice(0, 200);
  const u = cms.findLogin(login), key = u ? u.id : login; // tunnus ja e-post loetakse sama kasutajana
  if (loginLimited(req.ip, key)) return loginPage(res, { error: "Liiga palju katseid. Proovige 15 minuti pärast uuesti." }, 429);
  // Entra korral on parool ainult varukontol (admin); teiste puhul sama vastus, et kontode olemasolu ei paljastuks
  if (!u || !entra.passwordAllowed(u) || !cms.checkPassword(String(req.body.password || ""), u.pass_hash)) {
    loginFailed(req.ip, key);
    return loginPage(res, { error: "Vale kasutajatunnus või parool.", next: req.body.next }, 401);
  }
  res.cookie(COOKIE, cms.createSession(u.id), cookieOpts());
  res.redirect(303, safeNext(req.body.next));
});

/* ---------- Microsoft Entra ID ---------- */
const ENTRA_COOKIE = "es_entra";
const entraCookieOpts = () => ({ ...cookieOpts(), path: "/haldus/entra", maxAge: entra.FLOW_MS });
router.get("/entra/start", (req, res) => {
  if (!entra.enabled()) return res.redirect(303, "/haldus/login");
  try {
    const { url, cookie } = entra.start(safeNext(req.query.next));
    res.cookie(ENTRA_COOKIE, cookie, entraCookieOpts());
    res.redirect(302, url);
  } catch (e) {
    console.error("Entra:", e.message);
    loginPage(res, { error: "Microsofti sisselogimist ei saanud alustada. Proovige hiljem uuesti." }, 503);
  }
});
router.get("/entra/callback", async (req, res) => {
  if (!entra.enabled()) return res.redirect(303, "/haldus/login");
  const cookie = req.cookies && req.cookies[ENTRA_COOKIE];
  res.clearCookie(ENTRA_COOKIE, entraCookieOpts());
  let r;
  try {
    r = await entra.finish({ state: String(req.query.state || ""), cookie, code: req.query.code, error: req.query.error });
  } catch (e) {
    console.warn("Entra sisselogimine ebaõnnestus:", e.message);
    return loginPage(res, { error: "Microsofti kontoga sisselogimine ebaõnnestus. Proovige uuesti." }, 401);
  }
  const u = cms.findEntraUser(r.claims.oid, entra.emailsOf(r.claims));
  if (!u) {
    console.warn("Entra: halduse kasutajat ei leitud:", entra.emailsOf(r.claims).join(", ") || r.claims.oid);
    return loginPage(res, { error: "Selle Microsofti kontoga ei ole halduse ligipääsu. Pöörduge administraatori poole." }, 403);
  }
  res.cookie(COOKIE, cms.createSession(u.id), cookieOpts());
  res.redirect(303, safeNext(r.next));
});

/* ---------- kaitse: sessioon ja CSRF ---------- */
router.use((req, res, next) => {
  const s = cms.getSession(req.cookies && req.cookies[COOKIE]);
  if (!s) {
    if (req.method === "GET") return res.redirect(303, "/haldus/login?next=" + encodeURIComponent(req.originalUrl));
    return res.status(401).send("Sessioon on aegunud. Logige uuesti sisse.");
  }
  req.s = s;
  // Failivormide (multipart) CSRF kontrollitakse pärast faili lugemist (requireCsrf)
  if (req.method === "POST") {
    if (isMultipart(req) ? !UPLOAD_ROUTES.test(req.path) : req.body._csrf !== s.csrf) return res.status(403).send("Vorm on aegunud. Laadige leht uuesti.");
  }
  next();
});
const requireCsrf = (req, res, next) => (req.body && req.body._csrf === req.s.csrf ? next() : res.status(403).send("Vorm on aegunud. Laadige leht uuesti."));
const role = (...roles) => (req, res, next) => (roles.includes(req.s.user.role) ? next() : res.status(403).send("Sul ei ole selle vaate õigust."));
const adminOnly = role("admin");

/** Failide üleslaadimine halduses: lubatud laiendid, piirang seadetest. */
function upload(field, allowed, maxCount) {
  return (req, res, next) => {
    const mb = Math.min(20, Math.max(1, Number(cms.settings().maxFileMB) || 20));
    files.cleanupTemp(req, res, () => {});
    multer({ storage: files.storage(), limits: { files: maxCount, fileSize: mb * 1048576, fieldSize: 100 * 1024 },
      fileFilter: (rq, f, cb) => allowed.includes(files.ext(f.originalname)) ? cb(null, true) : cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", f.fieldname))
    }).array(field, maxCount)(req, res, async err => {
      if (err) { req.uploadError = err.code === "LIMIT_FILE_SIZE" ? `Fail on liiga suur (kuni ${mb} MB).` : err.code === "LIMIT_FILE_COUNT" ? "Liiga palju faile." : err.code === "LIMIT_UNEXPECTED_FILE" ? "Seda failitüüpi ei saa lisada." : "Faili ei õnnestunud lugeda."; req.files = []; return next(); }
      // sisu peab vastama laiendile (nt HTML-fail ei tohi olla .jpg nime all) ja läbima viirusekontrolli
      const bad = files.badContent(req.files);
      const av = bad ? null : await antivirus.check(req.files);
      if (bad || av) { req.uploadError = bad ? `Faili „${files.safeName(bad.originalname)}“ sisu ei vasta failitüübile.` : av.error + "."; req.files = []; }
      next();
    });
  };
}

router.post("/logout", (req, res) => {
  cms.destroySession(req.s.token);
  res.clearCookie(COOKIE, cookieOpts());
  res.redirect(303, "/haldus/login");
});

/* ---------- ülevaade ---------- */
router.get("/", (req, res) => {
  const hr = ["admin", "hr"].includes(req.s.user.role);
  send(res, V.pageOverview(req.s, { newCount: visibleInquiries(req.s.user, { status: "Uus" }).length, newApps: hr ? careers.list().filter(a => a.status === "Uus").length : null }));
});

/* ---------- päringud ---------- */
function canSee(user, rec) {
  if (user.role === "admin") return true;
  const mine = String(user.email || "").toLowerCase();
  if (!mine) return false;
  return [rec.recipient.to, ...rec.recipient.cc].some(k => ES.RECIPIENTS[k] && ES.RECIPIENTS[k].email.toLowerCase() === mine);
}
function visibleInquiries(user, opts) { return inquiries.list(opts).filter(r => canSee(user, r)); }
function loadInquiry(req, res, next) {
  const r = inquiries.get(req.params.id);
  if (!r || !canSee(req.s.user, r)) return res.status(404).send("Päringut ei leitud.");
  req.rec = r; next();
}
router.get("/paringud", (req, res) => {
  const status = inquiries.STATUSES.includes(req.query.status) ? req.query.status : "";
  const q = String(req.query.q || "").slice(0, 100);
  send(res, V.pageInquiries(req.s, { list: visibleInquiries(req.s.user, { status, q }), status, q }));
});
router.get("/paringud/:id", loadInquiry, (req, res) => send(res, V.pageInquiry(req.s, req.rec)));
router.get("/paringud/:id/failid/:fid", loadInquiry, (req, res) => {
  const f = req.rec.fileRows.find(x => String(x.id) === req.params.fid);
  const p = f && inquiries.filePath(req.rec.id, f);
  if (!p || !fs.existsSync(p)) return res.status(404).send("Faili ei leitud.");
  res.download(p, f.orig_name);
});
router.post("/paringud/:id/teavita", loadInquiry, async (req, res) => { await inquiries.notify(req.rec.id); res.redirect(303, `/haldus/paringud/${req.rec.id}`); });
router.post("/paringud/:id/staatus", loadInquiry, (req, res) => {
  if (inquiries.STATUSES.includes(req.body.status)) inquiries.setStatus(req.rec.id, req.body.status);
  res.redirect(303, `/haldus/paringud/${req.rec.id}`);
});
router.post("/paringud/:id/kustuta", adminOnly, loadInquiry, (req, res) => { inquiries.remove(req.rec.id); res.redirect(303, "/haldus/paringud"); });

/* ---------- kandideerimised ja töökuulutused (personal) ---------- */
const hrOnly = role("admin", "hr");
function loadApp(req, res, next) { const a = careers.get(req.params.id); if (!a) return res.status(404).send("Kandideerimist ei leitud."); req.app_ = a; next(); }
router.get("/kandideerimised", hrOnly, (req, res) => send(res, V.pageApplications(req.s)));
router.get("/kandideerimised/:id", hrOnly, loadApp, (req, res) => send(res, V.pageApplication(req.s, req.app_)));
router.get("/kandideerimised/:id/failid/:fid", hrOnly, loadApp, (req, res) => {
  const f = req.app_.files.find(x => String(x.id) === req.params.fid), p = f && careers.filePath(req.app_.id, f);
  if (!p || !fs.existsSync(p)) return res.status(404).send("Faili ei leitud.");
  res.download(p, f.orig_name);
});
router.post("/kandideerimised/:id/staatus", hrOnly, loadApp, (req, res) => { careers.setStatus(req.app_.id, req.body.status); res.redirect(303, `/haldus/kandideerimised/${req.app_.id}`); });
router.post("/kandideerimised/:id/teavita", hrOnly, loadApp, async (req, res) => { await careers.notify(req.app_.id); res.redirect(303, `/haldus/kandideerimised/${req.app_.id}`); });
router.post("/kandideerimised/:id/kustuta", hrOnly, loadApp, (req, res) => { careers.remove(req.app_.id); res.redirect(303, "/haldus/kandideerimised"); });

router.get("/kuulutused", hrOnly, (req, res) => send(res, V.pageJobs(req.s, { edit: req.query.muuda ? careers.getJob(req.query.muuda) : null })));
router.post("/kuulutused", hrOnly, upload("image", files.IMAGE_EXT, 1), requireCsrf, (req, res) => {
  const r = req.uploadError ? { error: req.uploadError } : careers.saveJob(req.body, req.s.user.id, (req.files || [])[0]);
  if (r.error) return send(res, V.pageJobs(req.s, { edit: { ...req.body }, error: r.error }), 422);
  res.redirect(303, "/haldus/kuulutused");
});
router.get("/failid/kuulutus/:id", hrOnly, (req, res) => {
  const p = careers.jobImagePath(careers.getJob(req.params.id));
  if (!p || !files.IMAGE_EXT.includes(files.ext(p)) || !fs.existsSync(p)) return res.status(404).send("Faili ei leitud.");
  res.type(files.mimeOf(p)).set("Content-Disposition", "inline").sendFile(p);
});
router.post("/kuulutused/:id/eemalda", hrOnly, (req, res) => { careers.deleteJob(req.params.id); res.redirect(303, "/haldus/kuulutused"); });

/* ---------- referentsid ---------- */
router.get("/referentsid", (req, res) => {
  const open = req.query.ava === "new" ? (library.canNewRef(req.s.user) ? "new" : null) : req.query.ava && library.getRef(req.query.ava) ? req.query.ava : null;
  send(res, V.pageRefsAdmin(req.s, { open }));
});
async function refPost(req, res) {
  if (req.uploadError) return send(res, V.pageRefsAdmin(req.s, { open: req.params.id || "new", error: req.uploadError }), 422);
  const out = await library.refAct(String(req.body.action || "save"), req.params.id || null, req.s.user, req.body, req.files, cms.notify);
  if (out.error) return send(res, V.pageRefsAdmin(req.s, { open: out.id || req.params.id || "new", error: out.error }), 422);
  res.redirect(303, `/haldus/referentsid?ava=${out.id}`);
}
router.post("/kliendid", role("admin", "lang"), (req, res) => { library.saveClients(req.body.clients); res.redirect(303, "/haldus/referentsid"); });
router.post("/referentsid", upload("photos", files.IMAGE_EXT, 3), requireCsrf, refPost);
router.post("/referentsid/:id", upload("photos", files.IMAGE_EXT, 3), requireCsrf, refPost);

/* ---------- dokumendid ---------- */
router.get("/dokumendid", (req, res) => send(res, V.pageDocs(req.s)));
router.post("/dokumendid", role("admin", "lang"), upload("file", files.DOC_EXT, 1), requireCsrf, (req, res) => {
  const err = req.uploadError || library.addDoc(req.body, (req.files || [])[0], req.s.user.id);
  if (err) return send(res, V.pageDocs(req.s, { error: err }), 422);
  res.redirect(303, "/haldus/dokumendid");
});
router.post("/dokumendid/:id/eemalda", role("admin", "lang"), (req, res) => { library.removeDoc(req.params.id); res.redirect(303, "/haldus/dokumendid"); });

/* ---------- pildipank ---------- */
const mediaRoles = role("admin", "lang", "pm");
router.get("/pildipank", (req, res) => send(res, V.pageMedia(req.s, { notice: req.query.ok ? "Salvestatud." : "" })));
router.post("/pildipank", mediaRoles, upload("images", files.IMAGE_EXT, 10), requireCsrf, (req, res) => {
  if (req.uploadError) return send(res, V.pageMedia(req.s, { error: req.uploadError }), 422);
  (req.files || []).forEach(f => library.addMedia(f, req.s.user.id));
  res.redirect(303, "/haldus/pildipank?ok=1");
});
router.post("/pildipank/kohad", mediaRoles, (req, res) => { library.SLOTS.forEach(([k]) => library.setSlot(k, req.body["slot_" + k])); res.redirect(303, "/haldus/pildipank?ok=1"); });
router.post("/pildipank/:id", mediaRoles, (req, res) => {
  if (req.body.action === "delete") library.removeMedia(req.params.id);
  else library.updateMedia(req.params.id, { alt: req.body.alt, subject: req.body.subject, author: req.body.author, rights: req.body.rights === "1", consent: req.body.consent === "1" });
  res.redirect(303, "/haldus/pildipank?ok=1");
});
// eelvaated halduses (ka avaldamata failid)
router.get("/failid/pilt/:id", (req, res) => {
  const m = library.getMedia(req.params.id), p = m && files.fullPath("media", m.stored_name);
  if (!p || !files.IMAGE_EXT.includes(files.ext(p)) || !fs.existsSync(p)) return res.status(404).send("Faili ei leitud.");
  res.type(files.mimeOf(p)).set("Content-Disposition", "inline").sendFile(p);
});
router.get("/failid/dokument/:id", (req, res) => {
  const d = library.getDoc(req.params.id), p = d && files.fullPath("docs", d.stored_name);
  if (!p || !fs.existsSync(p)) return res.status(404).send("Faili ei leitud.");
  res.download(p, d.orig_name);
});

/* ---------- teenuslehed ---------- */
router.get("/teenused/:slug", (req, res, next) => {
  if (!cms.svc(req.params.slug)) return next();
  send(res, V.pageService(req.s, req.params.slug, { notice: req.query.ok ? "Salvestatud." : "" }));
});
router.post("/teenused/:slug", async (req, res, next) => {
  const slug = req.params.slug;
  if (!cms.svc(slug)) return next();
  const err = await cms.act(String(req.body.action || ""), slug, req.s.user, req.body);
  if (err) return send(res, V.pageService(req.s, slug, { error: err }), 422);
  res.redirect(303, `/haldus/teenused/${slug}?ok=1`);
});
router.post("/teenused/:slug/en", async (req, res, next) => {
  const slug = req.params.slug;
  if (!cms.svc(slug)) return next();
  const err = await cms.enAct(String(req.body.action || ""), slug, req.s.user, req.body);
  if (err) return send(res, V.pageService(req.s, slug, { enMsg: err }), 422);
  res.redirect(303, `/haldus/teenused/${slug}?ok=1`);
});

/* ---------- muu ---------- */
router.get("/teavitused", (req, res) => send(res, V.pageNotifications(req.s)));
router.get("/logi", (req, res) => send(res, V.pageLog(req.s)));
router.get("/otsustustabel", (req, res) => send(res, V.pageDecisionTable(req.s)));
router.get("/statistika", (req, res) => send(res, V.pageStats(req.s)));

router.get("/seaded", adminOnly, (req, res) => send(res, V.pageSettings(req.s, { notice: req.query.ok ? "Salvestatud." : "" })));
router.post("/seaded", adminOnly, async (req, res) => {
  const n = (k, max = 3650) => Math.max(0, Math.min(max, parseInt(req.body[k], 10) || 0));
  const email = String(req.body.adminEmail || "").trim();
  cms.saveSettings({ remindDays: n("remindDays"), escalateDays: n("escalateDays"), langSlaDays: n("langSlaDays"), retentionMonths: n("retentionMonths", 600),
    appRetentionMonths: n("appRetentionMonths", 600), maxFileMB: Math.min(20, Math.max(1, n("maxFileMB", 20) || 20)),
    autoTranslate: req.body.autoTranslate === "1", autoPublishEn: req.body.autoPublishEn === "1",
    adminEmail: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : "" });
  await cms.runReminders();
  res.redirect(303, "/haldus/seaded?ok=1");
});
router.get("/omanikud", adminOnly, (req, res) => send(res, V.pageOwners(req.s, { notice: req.query.ok ? "Salvestatud." : "" })));
router.post("/omanikud", adminOnly, async (req, res) => {
  for (const r of cms.allSvc()) if (`own_${r.slug}` in req.body) cms.setOwnership(r.slug, req.body[`own_${r.slug}`], Number(req.body[`int_${r.slug}`]), req.s.user.id);
  await cms.runReminders();
  res.redirect(303, "/haldus/omanikud?ok=1");
});
router.post("/kasutajad", adminOnly, (req, res) => {
  try {
    const { id, name, role: r, email, password } = req.body;
    const uid = String(id || "").trim().toLowerCase();
    if (uid === "admin" && r !== "admin") throw new Error("Peakasutaja roll peab jääma administraatoriks.");
    if (password && String(password).length < 10) throw new Error("Parool peab olema vähemalt 10 märki.");
    if (r !== "owner" && cms.allSvc().some(x => x.owner === uid)) throw new Error("Kasutaja on teenuse omanik. Määra enne teenustele uus omanik või jäta roll „Teenuse omanik“.");
    cms.saveUser({ id: uid, name: ES.nameCase(name), role: r, email });
    if (password) {
      cms.setPassword(uid, String(password)); // tühistab kasutaja sessioonid
      if (uid === req.s.user.id) res.cookie(COOKIE, cms.createSession(uid), cookieOpts());
    }
    res.redirect(303, "/haldus/omanikud?ok=1");
  } catch (e) {
    send(res, V.pageOwners(req.s, { error: e.message }), 422);
  }
});
router.post("/kasutajad/:id/eemalda", adminOnly, (req, res) => {
  const err = cms.deleteUser(req.params.id, req.s.user.id);
  if (err) return send(res, V.pageOwners(req.s, { error: err }), 422);
  res.redirect(303, "/haldus/omanikud?ok=1");
});

// Entra korral on parool ainult varukontol
router.use("/parool", (req, res, next) => (entra.passwordAllowed(req.s.user) ? next() : res.status(403).send("Parool ei ole kasutusel: logige sisse Microsofti kontoga.")));
router.get("/parool", (req, res) => send(res, V.pagePassword(req.s)));
router.post("/parool", (req, res) => {
  const u = cms.findLogin(req.s.user.id);
  if (!cms.checkPassword(String(req.body.old || ""), u.pass_hash)) return send(res, V.pagePassword(req.s, { error: "Praegune parool on vale." }), 422);
  if (String(req.body.new || "").length < 10) return send(res, V.pagePassword(req.s, { error: "Uus parool peab olema vähemalt 10 märki." }), 422);
  cms.setPassword(u.id, String(req.body.new)); // tühistab kõik sessioonid, ka teistes seadmetes
  const token = cms.createSession(u.id);
  res.cookie(COOKIE, token, cookieOpts());
  if (u.id === "admin") cms.removeInitialPasswordFile();
  send(res, V.pagePassword(cms.getSession(token), { notice: "Parool on muudetud. Teistes seadmetes logiti välja." }));
});

module.exports = router;
