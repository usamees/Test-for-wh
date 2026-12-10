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
  let names; try { names = fs.readdirSync(d); } catch (e) { return 0; }
  for (const name of names) {
    const p = path.join(d, name);
    try { if (now - fs.statSync(p).mtimeMs > maxAgeMs) { fs.rmSync(p, { force: true }); n++; } } catch (e) { /* juba kadunud */ }
  }
  return n;
}
/* Sisutüüp määratakse laiendi järgi (laiend on lubatute nimekirjas ja sisu on kontrollitud),
   mitte kliendi saadetud Content-Type'i järgi. */
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".heic": "image/heic", ".pdf": "application/pdf",
  ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".odt": "application/vnd.oasis.opendocument.text",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet", ".rtf": "application/rtf", ".txt": "text/plain", ".zip": "application/zip",
  ".dwg": "image/vnd.dwg", ".dxf": "image/vnd.dxf", ".mp4": "video/mp4", ".mov": "video/quicktime", ".m4v": "video/x-m4v", ".webm": "video/webm",
  ".avi": "video/x-msvideo", ".mkv": "video/x-matroska", ".3gp": "video/3gpp" };
const mimeOf = name => MIME[ext(name)] || "application/octet-stream";

/* Faili sisu kontroll: kas algus (nn maagilised baidid) vastab laiendile. Nii ei saa nt .exe-faili
   või HTML-lehte saata .pdf või .jpg nime all. Ei asenda viirusekontrolli (vt antivirus.js). */
const startsWith = (b, sig, at = 0) => b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);
const ascii = s => [...s].map(c => c.charCodeAt(0));
const ZIP = [0x50, 0x4b, 0x03, 0x04], ZIP_EMPTY = [0x50, 0x4b, 0x05, 0x06], OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const isFtyp = b => startsWith(b, ascii("ftyp"), 4);
const isText = b => !b.includes(0) && !startsWith(b, ascii("MZ")) && !startsWith(b, [0x7f, 0x45, 0x4c, 0x46]);
const SNIFF = {
  ".pdf": b => b.subarray(0, 1024).includes(Buffer.from("%PDF-")),
  ".jpg": b => startsWith(b, [0xff, 0xd8, 0xff]), ".jpeg": b => startsWith(b, [0xff, 0xd8, 0xff]),
  ".png": b => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ".webp": b => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
  ".heic": isFtyp,
  ".zip": b => startsWith(b, ZIP) || startsWith(b, ZIP_EMPTY),
  ".docx": b => startsWith(b, ZIP), ".xlsx": b => startsWith(b, ZIP), ".odt": b => startsWith(b, ZIP), ".ods": b => startsWith(b, ZIP),
  ".doc": b => startsWith(b, OLE), ".xls": b => startsWith(b, OLE),
  ".rtf": b => startsWith(b, ascii("{\\rtf")),
  ".txt": isText, ".dxf": b => isText(b) || startsWith(b, ascii("AutoCAD Binary DXF")),
  ".dwg": b => startsWith(b, ascii("AC10")),
  ".mp4": isFtyp, ".mov": b => isFtyp(b) || ["moov", "mdat", "wide", "free", "skip"].some(t => startsWith(b, ascii(t), 4)), ".m4v": isFtyp, ".3gp": isFtyp,
  ".webm": b => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]), ".mkv": b => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]),
  ".avi": b => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("AVI "), 8)
};
function head(file, n = 8192) {
  if (file.buffer) return file.buffer.subarray(0, n);
  const fd = fs.openSync(file.path, "r");
  try { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, 0)); } finally { fs.closeSync(fd); }
}
/** Kas faili sisu vastab laiendile. Tundmatu laiendiga faili ei lubata. */
function contentOk(file) {
  const check = SNIFF[ext(file.originalname)];
  if (!check) return false;
  try { const b = head(file); return b.length > 0 && check(b); } catch (e) { return false; }
}
/** Tagastab esimese faili, mille sisu ei vasta laiendile (või null). */
const badContent = list => (list || []).find(f => !contentOk(f)) || null;

/* E-kirjale lisatakse manusena ainult need failitüübid. Makrosid või peidetud faile sisaldada võivad
   tüübid (.doc, .docx, .xls, .xlsx, .odt, .ods, .rtf, .zip) jäävad haldusesse ja kirjas on nende nimekiri.
   MAIL_ATTACH_EXT=".pdf,.jpg,..." muudab nimekirja; MAIL_ATTACH_EXT=all lisab kõik (vana käitumine). */
const MAIL_SAFE_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".dwg", ".dxf", ".txt"];
function mailAttachable(name) {
  const conf = String(process.env.MAIL_ATTACH_EXT || "").trim().toLowerCase();
  if (conf === "all") return true;
  const list = conf ? conf.split(",").map(x => x.trim()).filter(Boolean) : MAIL_SAFE_EXT;
  return list.includes(ext(name));
}

/** Pildi mõõdud pikslites (JPEG, PNG, WebP) faili päisest; tundmatu korral null. */
function imageSize(file) {
  let b; try { b = file.buffer || fs.readFileSync(file.path); } catch (e) { return null; }
  const e = ext(file.originalname || file.path);
  if (e === ".png" && b.length >= 24) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if ((e === ".jpg" || e === ".jpeg") && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      // SOF-markerid (v.a DHT C4, JPG C8, DAC CC) sisaldavad kõrgust ja laiust
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
    return null;
  }
  if (e === ".webp" && b.length >= 30) {
    const kind = b.toString("ascii", 12, 16);
    if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    if (kind === "VP8X") return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  }
  return null;
}

/** Salvestab multeri faili kausta; tagastab { orig, stored, size, mime }. */
function save(dir, file) {
  const stored = crypto.randomBytes(10).toString("hex") + ext(file.originalname);
  place(file, path.join(root(), dir, stored));
  return { orig: safeName(file.originalname), stored, size: file.size, mime: mimeOf(stored) };
}
const fullPath = (dir, stored) => path.join(root(), dir, path.basename(stored));
function remove(dir, stored) { try { fs.unlinkSync(fullPath(dir, stored)); } catch (e) { /* juba kadunud */ } }

module.exports = { save, imageSize, mimeOf, mailAttachable, contentOk, badContent, place, storage, cleanupTemp, purgeTemp, tmpDir, fullPath, remove, safeName, ext, root, IMAGE_EXT, DOC_EXT, CV_EXT, VIDEO_EXT };
