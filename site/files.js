// Üleslaaditud failide hoidla: DATA_DIR/uploads/<kaust>/<juhuslik nimi>.
// Failid on väljaspool avalikku kausta; neid serveeritakse ainult kontrollitud marsruutide kaudu.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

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
/** Salvestab multeri mälufaili kausta; tagastab { orig, stored, size, mime }. */
function save(dir, file) {
  const stored = crypto.randomBytes(10).toString("hex") + ext(file.originalname);
  const d = path.join(root(), dir); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, stored), file.buffer);
  return { orig: safeName(file.originalname), stored, size: file.size, mime: file.mimetype || null };
}
const fullPath = (dir, stored) => path.join(root(), dir, path.basename(stored));
function remove(dir, stored) { try { fs.unlinkSync(fullPath(dir, stored)); } catch (e) { /* juba kadunud */ } }

module.exports = { save, fullPath, remove, safeName, ext, root, IMAGE_EXT, DOC_EXT, CV_EXT, VIDEO_EXT };
