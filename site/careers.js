// Karjäär: töökuulutused ja kandideerimised.
const crypto = require("node:crypto");
const fs = require("node:fs");
const db = require("./db");
const mailer = require("./mailer");
const files = require("./files");
const ES = require("./data");

const APP_ROLES = ["Elektrik", "Insener või projektijuht", "Projekteerija", "Käidu- või hooldustehnik", "Praktika", "Muu või vabakandideerimine"];
const JOB_TYPES = ["Täistööaeg", "Osaline tööaeg", "Praktika", "Hooajatöö"];
const STATUSES = ["Uus", "Vaadatud", "Vestlusele", "Suletud"];
const HR_EMAIL = () => process.env.HR_EMAIL || "cv@eservice.ee";
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Tallinn" });
const stamp = () => new Date().toLocaleString("et-EE", { timeZone: "Europe/Tallinn" });

/* ---------- töökuulutused ---------- */
function jobs() { return db.get().prepare("SELECT * FROM jobs ORDER BY deadline DESC").all(); }
/** Avalikud kuulutused: tähtaeg pole möödas, lähim tähtaeg eespool. */
function activeJobs() { return db.get().prepare("SELECT * FROM jobs WHERE deadline >= ? ORDER BY deadline").all(today()); }
function getJob(id) { return db.get().prepare("SELECT * FROM jobs WHERE id = ?").get(id) || null; }
/* Kuulutuse pilt: 3:2 kaader rõhtsalt või püstiselt. Karjäärilehel rõhtne 240 × 160 px (mobiilis kaardi
   laiuses), püstine 160 × 240 px (mobiilis 240 × 360 px). Soovituslik suurus on kuvatavast vähemalt kaks
   korda suurem, et pilt oleks terav ka kõrge tihedusega ekraanidel. */
const JOB_IMG = {
  h: { label: "Rõhtne", w: 1200, h: 800, minW: 600, minH: 400, showW: 240, showH: 160, mobile: "kogu kaardi laiuses" },
  v: { label: "Püstine", w: 800, h: 1200, minW: 400, minH: 600, showW: 160, showH: 240, mobile: "240 × 360 px" }
};
const jobOrient = j => (j && j.img_orient === "v" ? "v" : "h");
const jobImg = j => JOB_IMG[jobOrient(j)];
const jobImagePath = j => (j && j.image ? files.fullPath("jobs", j.image) : null);
function dropJobImage(j) { if (j && j.image) files.remove("jobs", j.image); }
/** `file` on valikuline uus pilt; `input.delimage === "1"` eemaldab olemasoleva. */
function saveJob(input, by, file) {
  const j = { title: String(input.title || "").trim().slice(0, 150), location: String(input.location || "").trim().slice(0, 100),
    type: JOB_TYPES.includes(input.type) ? input.type : JOB_TYPES[0], deadline: String(input.deadline || ""), descr: String(input.descr || "").trim().slice(0, 2000) };
  if (!j.title || !/^\d{4}-\d{2}-\d{2}$/.test(j.deadline)) return { error: "Täida ametikoht ja tähtaeg." };
  j.img_orient = input.orient === "v" ? "v" : "h";
  const I = JOB_IMG[j.img_orient];
  if (file) {
    const size = files.imageSize(file);
    if (!size) return { error: "Pildi mõõte ei õnnestunud lugeda. Kasuta JPG-, PNG- või WebP-pilti." };
    if (size.w < I.minW || size.h < I.minH) return { error: `Pilt on liiga väike (${size.w} × ${size.h} px). ${I.label} pilt peab olema vähemalt ${I.minW} × ${I.minH} px, soovituslik ${I.w} × ${I.h} px.` };
  }
  const old = input.id ? getJob(input.id) : null;
  let image = old ? old.image : null;
  if (old && (file || input.delimage === "1")) { dropJobImage(old); image = null; }
  if (file) image = files.save("jobs", file).stored;
  if (old) {
    db.get().prepare("UPDATE jobs SET title = ?, location = ?, type = ?, deadline = ?, descr = ?, image = ?, img_orient = ? WHERE id = ?").run(j.title, j.location, j.type, j.deadline, j.descr, image, j.img_orient, old.id);
    return { id: old.id };
  }
  const id = "J" + crypto.randomBytes(5).toString("hex");
  db.get().prepare("INSERT INTO jobs (id, title, location, type, deadline, descr, image, img_orient, created, by_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(id, j.title, j.location, j.type, j.deadline, j.descr, image, j.img_orient, today(), by);
  return { id };
}
function deleteJob(id) { dropJobImage(getJob(id)); db.get().prepare("DELETE FROM jobs WHERE id = ?").run(id); }
/** Avalikult näidatav: kuulutus on aktiivne (tähtaeg pole möödas). */
const jobLive = j => !!(j && j.deadline >= today());

/* ---------- kandideerimised ---------- */
function newId() { return `KA-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`; }
/** Kontroll (sama mis brauseris). `fileCount` = CV-failide arv. */
function validate(v, fileCount) {
  const e = {};
  if (!v.name) e.ap_name = "Sisesta nimi.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email || "")) e.ap_email = "Sisesta korrektne e-posti aadress.";
  if (!/^[+\d][\d\s-]{5,}$/.test(v.phone || "")) e.ap_phone = "Sisesta telefoninumber.";
  const roles = [...APP_ROLES, ...activeJobs().map(j => j.title)];
  if (!roles.includes(v.role)) e.ap_role = "Vali valdkond.";
  if (!fileCount) e.ap_files = "Lisa vähemalt üks fail (CV).";
  if (v.videoLink && !/^https?:\/\/\S+\.\S+/.test(v.videoLink)) e.ap_vlink = "Kontrolli linki: see peab algama https://";
  if (!v.consent) e.ap_consent = "Kandideerimiseks on vaja nõusolekut.";
  if ((v.msg || "").length > 4000) e.ap_msg = "Tekst on liiga pikk.";
  return e;
}
function create(input, cvFiles, videoFiles, idemKey) {
  const d = db.get();
  if (idemKey) { const dup = d.prepare("SELECT id FROM applications WHERE idem_key = ?").get(idemKey); if (dup) return { record: get(dup.id), duplicate: true }; }
  let id = newId(); while (d.prepare("SELECT 1 FROM applications WHERE id = ?").get(id)) id = newId();
  const saved = [...cvFiles.map(f => ["files", files.save("applications/" + id, f)]), ...videoFiles.map(f => ["video", files.save("applications/" + id, f)])];
  db.tx(t => {
    t.prepare(`INSERT INTO applications (id, idem_key, created_at, name, email, phone, role, msg, video_link, keep, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, idemKey || null, new Date().toISOString(), input.name, input.email, input.phone, input.role, input.msg || "", input.videoLink || "", input.keep ? 1 : 0, String(input.source || "").slice(0, 80));
    const ins = t.prepare("INSERT INTO application_files (app_id, kind, orig_name, stored_name, size, mime) VALUES (?, ?, ?, ?, ?, ?)");
    saved.forEach(([kind, f]) => ins.run(id, kind, f.orig, f.stored, f.size, f.mime));
  });
  return { record: get(id), duplicate: false };
}
function get(id) {
  const r = db.get().prepare("SELECT * FROM applications WHERE id = ?").get(id); if (!r) return null;
  return { ...r, keep: !!r.keep, notify_log: JSON.parse(r.notify_log), files: db.get().prepare("SELECT * FROM application_files WHERE app_id = ? ORDER BY id").all(id) };
}
function list() { return db.get().prepare("SELECT id FROM applications ORDER BY created_at DESC LIMIT 300").all().map(r => get(r.id)); }
const filePath = (appId, f) => files.fullPath("applications/" + appId, f.stored_name);
function setStatus(id, s) { if (STATUSES.includes(s)) db.get().prepare("UPDATE applications SET status = ? WHERE id = ?").run(s, id); }
function remove(id) {
  db.get().prepare("DELETE FROM applications WHERE id = ?").run(id);
  fs.rmSync(files.fullPath("applications", id), { recursive: true, force: true });
}
function logNotify(id, state, line) {
  const r = db.get().prepare("SELECT notify_log FROM applications WHERE id = ?").get(id);
  const log = JSON.parse(r.notify_log); log.push(line);
  db.get().prepare("UPDATE applications SET notify_state = ?, notify_log = ? WHERE id = ?").run(state, JSON.stringify(log), id);
}
/** Teavitus personalile (CV failid manusena; video jääb haldusesse) ja kinnitus kandidaadile. */
async function notify(id) {
  const a = get(id); if (!a) return;
  const base = require("./inquiries").baseUrl();
  const all = a.files.filter(f => f.kind === "files"), cv = all.filter(f => files.mailAttachable(f.stored_name)), held = all.filter(f => !files.mailAttachable(f.stored_name)), video = a.files.filter(f => f.kind === "video");
  const text = [`Uus kandideerimine ${a.id}`, "", `Nimi: ${a.name}`, `E-post: ${a.email}`, `Telefon: ${a.phone}`, `Valdkond / ametikoht: ${a.role}`,
    a.source ? `Allikas: ${a.source}` : null, a.keep ? "Nõus andmete säilitamisega tulevaste konkursside jaoks." : "Andmeid ei soovi säilitada tulevaste konkursside jaoks.", "",
    a.msg ? "Tutvustus:\n" + a.msg + "\n" : null, a.video_link ? "Videolink: " + a.video_link : null,
    video.length ? `Video (${video.map(f => f.orig_name).join(", ")}) on halduses.` : null,
    held.length ? `Failid, mida turvakaalutlustel kirjale ei lisatud (ava halduses): ${held.map(f => f.orig_name).join(", ")}` : null, "", `Halduses: ${base}/haldus/kandideerimised/${a.id}`].filter(x => x !== null).join("\n");
  const attachments = cv.map(f => ({ filename: f.orig_name, path: filePath(a.id, f) })).filter(x => fs.existsSync(x.path));
  try {
    const res = await mailer.send({ to: HR_EMAIL(), replyTo: a.email, subject: `Kandideerimine ${a.id} · ${a.role} · ${a.name}`, text, attachments });
    logNotify(id, "saadetud", `${stamp()} · saadetud: ${res.to.join(", ")}`);
  } catch (e) { logNotify(id, "ebaõnnestus", `${stamp()} · ebaõnnestus: ${e.message}`); }
  if (process.env.SEND_CUSTOMER_CONFIRMATION === "false") return;
  try {
    await mailer.send({ to: a.email, replyTo: HR_EMAIL(), subject: `Kandideerimine on vastu võetud · ${ES.ORG.name}`,
      text: [`Tere, ${a.name}!`, "", `Täname kandideerimast (${a.role}). Personaliosakond vaatab Sinu andmed üle ja võtab ühendust.`, "", `Kandideerimise tunnus: ${a.id}`, "", "Lugupidamisega", ES.ORG.name].join("\n") });
    logNotify(id, get(id).notify_state, `${stamp()} · kinnitus kandidaadile saadetud`);
  } catch (e) { logNotify(id, get(id).notify_state, `${stamp()} · kinnitus kandidaadile ebaõnnestus: ${e.message}`); }
}
/** Säilitusaeg: nõusolekuta kandideerimised kustuvad `months` kuu pärast, nõusolekuga `keepMonths` pärast. */
function purgeOld(months, keepMonths) {
  const cut = m => { const d = new Date(); d.setMonth(d.getMonth() - m); return d.toISOString(); };
  let n = 0;
  if (months > 0) db.get().prepare("SELECT id FROM applications WHERE keep = 0 AND created_at < ?").all(cut(months)).forEach(r => { remove(r.id); n++; });
  if (keepMonths > 0) db.get().prepare("SELECT id FROM applications WHERE keep = 1 AND created_at < ?").all(cut(keepMonths)).forEach(r => { remove(r.id); n++; });
  return n;
}

module.exports = { APP_ROLES, JOB_TYPES, STATUSES, JOB_IMG, jobOrient, jobImg, jobs, activeJobs, getJob, saveJob, deleteJob, jobLive, jobImagePath, validate, create, get, list, filePath, setStatus, remove, notify, purgeOld };
