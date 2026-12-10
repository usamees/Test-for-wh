// Üleslaaditud failide hoidla: DATA_DIR/uploads/<kaust>/<juhuslik nimi>.
// Failid on väljaspool avalikku kausta; neid serveeritakse ainult kontrollitud marsruutide kaudu.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const multer = require("multer");

const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"];
const DOC_EXT = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".odt", ".ods", ".txt", ".jpg", ".jpeg", ".png"];
const CV_EXT = [".pdf", ".doc", ".docx", ".odt", ".rtf", ".txt", ".jpg", ".jpeg", ".png", ".heic", ".webp", ".zip"];
const VIDEO_EXT = [".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv", ".3gp"];

function root() { return path.join(process.env.DATA_DIR || path.join(__dirname, "..", "data"), "uploads"); }
const ext = name => path.extname(String(name || "")).toLowerCase();
function safeName(n) {
  const base = path.basename(String(n || "fail")).replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  return base || "fail";
}
/* Üleslaadimised kirjutatakse kohe kettale ajutisse kausta (mitte mällu), et suured või paljud
   samaaegsed päringud ei täidaks serveri mälu. Ajutine kaust on uploads-kaustaga samal kettal,
   nii et salvestamine on lihtne ümbernimetamine. */
const TMP_MAX_AGE_MS = 6 * 60 * 60 * 1000;
function tmpDir() { const d = path.join(root(), ".tmp"); fs.mkdirSync(d, { recursive: true }); return d; }
function storage() {
  return multer.diskStorage({
    destination: (req, file, cb) => { try { cb(null, tmpDir()); } catch (e) { cb(e); } },
    filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString("hex") + ".part")
  });
}
/** Tõstab multeri faili (ajutine kettafail või mälupuhver) sihtkohta. */
function place(file, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (file.buffer) return fs.writeFileSync(target, file.buffer);
  try { fs.renameSync(file.path, target); } catch (e) { fs.copyFileSync(file.path, target); fs.rmSync(file.path, { force: true }); }
  file.path = target; file.placed = true;
}
/** Vahevara: pärast vastust kustutatakse päringu ajutised failid, mida ei salvestatud (nt valideerimisviga). */
function cleanupTemp(req, res, next) {
  const done = () => {
    const all = Array.isArray(req.files) ? req.files : Object.values(req.files || {}).flat();
    all.forEach(f => { if (f && f.path && !f.placed) fs.rm(f.path, { force: true }, () => {}); });
  };
  res.once("finish", done); res.once("close", done);
  next();
}
/** Kustutab vanad ajutised failid (nt katkestatud päringutest). Tagastab kustutatute arvu. */
function purgeTemp(maxAgeMs = TMP_MAX_AGE_MS) {
  let n = 0; const d = path.join(root(), ".tmp"), now = Date.now();
  let names = []; try { names = fs.readdirSync(d); } catch (e) { return 0; }
  for (const name of names) {
    const p = path.join(d, name);
    try { if (now - fs.statSync(p).mtimeMs > maxAgeMs) { fs.rmSync(p, { force: true }); n++; } } catch (e) { /* juba kadunud */ }
  }
  return n;
}
/** Salvestab multeri faili kausta; tagastab { orig, stored, size, mime }. */
function save(dir, file) {
  const stored = crypto.randomBytes(10).toString("hex") + ext(file.originalname);
  place(file, path.join(root(), dir, stored));
  return { orig: safeName(file.originalname), stored, size: file.size, mime: file.mimetype || null };
}
const fullPath = (dir, stored) => path.join(root(), dir, path.basename(stored));
function remove(dir, stored) { try { fs.unlinkSync(fullPath(dir, stored)); } catch (e) { /* juba kadunud */ } }

module.exports = { save, place, storage, cleanupTemp, purgeTemp, tmpDir, fullPath, remove, safeName, ext, root, IMAGE_EXT, DOC_EXT, CV_EXT, VIDEO_EXT };
