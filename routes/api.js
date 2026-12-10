const express = require("express");
const multer = require("multer");
const crypto = require("node:crypto");
const inquiries = require("../site/inquiries");
const careers = require("../site/careers");
const library = require("../site/library");
const cms = require("../site/cms");
const files = require("../site/files");
const ES = require("../site/data");

const router = express.Router();

/* Lihtne mälupõhine piirang IP kohta (rämpspäringute vastu). */
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now(), ip = req.ip || "?";
    const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
    if (arr.length >= max()) return res.status(429).json({ error: "Liiga palju päringuid. Proovige mõne aja pärast uuesti" });
    arr.push(now); hits.set(ip, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k);
    next();
  };
}
const formLimit = () => Number(process.env.FORM_RATE_LIMIT || 10);
const maxBytes = () => Math.min(20, Math.max(1, Number(cms.settings().maxFileMB) || 20)) * 1024 * 1024;

/** Multeri vahevara: failivälja nimed ja lubatud laiendid; piirang loetakse seadetest igal päringul. */
function uploader(fields, allowed) {
  return (req, res, next) => {
    const up = multer({
      storage: multer.memoryStorage(),
      limits: { files: fields.reduce((n, f) => n + f.maxCount, 0), fileSize: maxBytes(), fields: 5, fieldSize: 200 * 1024 },
      fileFilter: (rq, file, cb) => (allowed[file.fieldname] || []).includes(files.ext(file.originalname)) ? cb(null, true) : cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname))
    }).fields(fields);
    up(req, res, err => {
      if (!err) return next();
      const mb = maxBytes() / 1048576;
      const msg = err.code === "LIMIT_FILE_SIZE" ? `Fail on liiga suur (kuni ${mb} MB)` : err.code === "LIMIT_FILE_COUNT" ? "Liiga palju faile"
        : err.code === "LIMIT_UNEXPECTED_FILE" ? "Seda failitüüpi ei saa lisada" : "Vigane päring";
      res.status(422).json({ error: msg, errors: { files: msg, ap_files: msg } });
    });
  };
}
const parseData = req => { try { return JSON.parse(req.body.data || "{}"); } catch (e) { return null; } };
const fakeId = p => p + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();

/* ---------- päringud ---------- */
router.post("/paringud", rateLimit({ windowMs: 15 * 60 * 1000, max: formLimit }),
  uploader([{ name: "files", maxCount: inquiries.MAX_FILES }], { files: inquiries.ALLOWED_EXT }), async (req, res) => {
    const input = parseData(req); if (!input) return res.status(400).json({ error: "Vigane päring" });
    // Meepott: robotid täidavad peidetud välja. Vastame nagu õnnestus, aga ei salvesta.
    if (input.website) return res.status(201).json({ id: fakeId("ES") });
    const up = (req.files && req.files.files) || [];
    const { payload, errors } = inquiries.prepare({ ...input, fileNames: up.map(f => f.originalname) });
    if (errors) return res.status(422).json({ error: "Kontrollige vastuseid", errors });
    const key = typeof input.key === "string" && /^[a-z0-9]{6,40}$/i.test(input.key) ? input.key : null;
    const { record, duplicate } = inquiries.create(payload, key, up);
    res.status(duplicate ? 200 : 201).json({ id: record.id });
    if (!duplicate) {
      const g = inquiries.goalKey(record.service.slug); library.goal(g); if (up.length) library.goal(g + "_failiga");
      // Teavitus pärast vastust: e-posti viivitus ei aeglusta vormi ega kaota päringut.
      const job = (async () => { await inquiries.notify(record.id); await inquiries.confirmToCustomer(record.id, Number(input.ms)); })();
      req.app.locals.pending = job;
      job.catch(e => console.error("Teavituse viga", record.id, e));
    }
  });

/* ---------- kandideerimised ---------- */
router.post("/kandideerimised", rateLimit({ windowMs: 15 * 60 * 1000, max: formLimit }),
  uploader([{ name: "files", maxCount: 5 }, { name: "video", maxCount: 2 }], { files: files.CV_EXT, video: files.VIDEO_EXT }), async (req, res) => {
    const input = parseData(req); if (!input) return res.status(400).json({ error: "Vigane päring" });
    if (input.website) return res.status(201).json({ id: fakeId("KA") });
    const cv = (req.files && req.files.files) || [], video = (req.files && req.files.video) || [];
    const v = { name: ES.nameCase(input.name), email: String(input.email || "").trim(), phone: String(input.phone || "").trim(), role: String(input.role || ""),
      msg: String(input.msg || "").trim(), videoLink: String(input.videoLink || "").trim(), consent: input.consent === true, keep: input.keep === true,
      source: String(input.source || "") };
    const errors = careers.validate(v, cv.length);
    if (Object.keys(errors).length) return res.status(422).json({ error: "Kontrolli välju", errors });
    const key = typeof input.key === "string" && /^[a-z0-9]{6,40}$/i.test(input.key) ? input.key : null;
    const { record, duplicate } = careers.create(v, cv, video, key);
    res.status(duplicate ? 200 : 201).json({ id: record.id });
    if (!duplicate) {
      library.goal("kandideerimine|" + (v.source === "kuulutus" ? "kuulutus" : (v.source || "otse").slice(0, 40)));
      const job = careers.notify(record.id); req.app.locals.pending = job; job.catch(e => console.error("Teavituse viga", record.id, e));
    }
  });

/* ---------- statistika (ainult teenus, samm või sündmuse liik) ---------- */
router.post("/funnel", express.json({ limit: "2kb" }), rateLimit({ windowMs: 60 * 1000, max: () => 120 }), (req, res) => {
  const { svc, step } = req.body || {};
  inquiries.funnelStep(String(svc || "-"), String(step || ""));
  res.status(204).end();
});
router.post("/goal", express.json({ limit: "1kb" }), rateLimit({ windowMs: 60 * 1000, max: () => 60 }), (req, res) => {
  const k = String((req.body || {}).k || "");
  if (library.GOAL_KEYS.includes(k)) library.goal(k);
  res.status(204).end();
});

module.exports = router;
