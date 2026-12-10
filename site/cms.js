// Teenuslehtede haldus: kasutajad, töövoog ja ülevaatuse meeldetuletused.
// Töövoog: Avaldatud → [omanik muudab] Mustand → Keelekontroll → Avaldatud
//                                     ↖ Tagasi omanikule (kommentaariga) ↙
// Ülevaatus: omanik kinnitab sisu iga N kuu tagant. Enne tähtaega meeldetuletus,
// tähtajal teavitus, X päeva pärast eskalatsioon administraatorile.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const db = require("./db");
const mailer = require("./mailer");
const ES = require("./data");

const ROLE_L = { admin: "Peaadministraator", owner: "Teenuse omanik", lang: "Turundus (kinnitaja)", hr: "Personalijuht", pm: "Projektijuht", sales: "Müügijuht" };
const STATE_L = { avaldatud: "Avaldatud", mustand: "Mustand", keel: "Turunduse kontrollis", tagasi: "Tagasi omanikule" };
const FIELD_L = { name: "Teenuse nimi", lead: "Sissejuhatus", problem: "Millise probleemi lahendab", note: "Lisamärkus", forWho: "Kellele", includes: "Mida teeme", notIncluded: "Mida me ei tee", duration: "Kui kaua töö võtab", order: "Kuidas tellimine käib", facts: "Eelised", related: "Sageli tellitakse koos", contact: "Kontaktisik" };
const FIELDS = ES.CONTENT_FIELDS;
const DEFAULT_SETTINGS = { remindDays: 14, escalateDays: 7, langSlaDays: 3, adminEmail: "", retentionMonths: 24, appRetentionMonths: 6, maxFileMB: 20, autoTranslate: true, autoPublishEn: false };

const SEED_USERS = [
  { id: "admin", name: "Peaadministraator", role: "admin", email: "" },
  { id: "vaido", name: "Vaido Sooäär", role: "owner", email: "vaido@eservice.ee" },
  { id: "indrek", name: "Indrek Lillemäe", role: "owner", email: "indrek.lillemae@eservice.ee" },
  { id: "jaan", name: "Jaan Räni", role: "owner", email: "solar@eservice.ee" },
  { id: "evgeny", name: "Evgeny Emeliyanov", role: "owner", email: "evgeny@eservice.ee" },
  { id: "ahti", name: "Ahti Sillat", role: "owner", email: "ahti@eservice.ee" },
  { id: "priit", name: "Priit Paltmann", role: "owner", email: "priit.paltmann@eservice.ee" },
  { id: "keel", name: "Turundus", role: "lang", email: "" },
  { id: "hr", name: "Kristina Straukaite", role: "hr", email: "cv@eservice.ee" },
  { id: "pavel", name: "Pavel Maltsev", role: "pm", email: "pavel@eservice.ee" },
  { id: "madis", name: "Madis Hunt", role: "sales", email: "madis.hunt@eservice.ee" }
];
const SEED_OWNERS = { elektritood: ["vaido", 6], projekteerimine: ["indrek", 12], paikesejaamad: ["jaan", 6], akusysteemid: ["jaan", 6],
  autolaadijad: [null, 6], "kait-ja-hooldus": ["evgeny", 12], jarelevaataja: ["evgeny", 12], mootelabor: ["ahti", 6], raamlepingud: ["priit", 12], rikketood: ["evgeny", 6], tuulepargid: ["evgeny", 6] };

const clone = x => JSON.parse(JSON.stringify(x));
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Tallinn" }); // YYYY-MM-DD
const iso = d => d.toISOString().slice(0, 10);
const addM = (s, m) => { const d = new Date(s + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + m); return iso(d); };
const days = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
const fmt = s => s ? new Date(String(s).slice(0, 10) + "T12:00:00Z").toLocaleDateString("et-EE") : "—";

/* ---------- paroolid ja sessioonid ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${h.toString("hex")}`;
}
function checkPassword(pw, stored) {
  if (!stored || !pw) return false;
  const [, salt, h] = stored.split("$");
  const calc = crypto.scryptSync(pw, Buffer.from(salt, "hex"), 64);
  const want = Buffer.from(h, "hex");
  return calc.length === want.length && crypto.timingSafeEqual(calc, want);
}
const SESSION_MS = 12 * 3600 * 1000;
function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex"), csrf = crypto.randomBytes(24).toString("hex");
  db.get().prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());
  db.get().prepare("INSERT INTO sessions (token, user_id, csrf, expires) VALUES (?, ?, ?, ?)").run(token, userId, csrf, Date.now() + SESSION_MS);
  return token;
}
function getSession(token) {
  if (!token) return null;
  const s = db.get().prepare("SELECT * FROM sessions WHERE token = ? AND expires > ?").get(token, Date.now());
  if (!s) return null;
  const user = getUser(s.user_id);
  return user ? { token, csrf: s.csrf, user } : null;
}
function destroySession(token) { db.get().prepare("DELETE FROM sessions WHERE token = ?").run(token); }

/* ---------- kasutajad ---------- */
function users() { return db.get().prepare("SELECT id, name, role, email, pass_hash IS NOT NULL AS has_pw, entra_oid IS NOT NULL AS has_entra FROM users ORDER BY role, name").all(); }
function getUser(id) { return db.get().prepare("SELECT id, name, role, email FROM users WHERE id = ?").get(id) || null; }
function findLogin(login) {
  const l = String(login || "").trim().toLowerCase();
  return db.get().prepare("SELECT * FROM users WHERE lower(id) = ? OR (email <> '' AND lower(email) = ?)").get(l, l) || null;
}
/** Uus parool tühistab kõik selle kasutaja sessioonid (ka varastatud küpsised). */
function setPassword(id, pw) {
  db.get().prepare("UPDATE users SET pass_hash = ? WHERE id = ?").run(hashPassword(pw), id);
  db.get().prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
}
/** Entra konto -> halduse kasutaja. Seotud konto leitakse objekti-ID järgi; sidumata kasutaja seotakse esimesel
    sisselogimisel e-posti järgi. Kui e-postiga kasutaja on juba seotud teise Entra kontoga, sisse ei lasta. */
function findEntraUser(oid, emails) {
  const d = db.get();
  const byOid = d.prepare("SELECT * FROM users WHERE entra_oid = ?").get(String(oid));
  if (byOid) return byOid;
  for (const e of emails) {
    const u = d.prepare("SELECT * FROM users WHERE email <> '' AND lower(email) = ?").get(e);
    if (!u) continue;
    if (u.entra_oid) return null;
    d.prepare("UPDATE users SET entra_oid = ? WHERE id = ? AND entra_oid IS NULL").run(String(oid), u.id);
    return getUser(u.id);
  }
  return null;
}
function saveUser({ id, name, role, email }) {
  if (!/^[a-z0-9._-]{2,40}$/.test(id || "")) throw new Error("Kasutajatunnus: 2–40 väiketähte, numbrit või . _ -");
  if (!ROLE_L[role]) throw new Error("Tundmatu roll");
  if (!String(name || "").trim()) throw new Error("Nimi on kohustuslik");
  // e-posti muutmisel kaob Entra sidumine: uus aadress seotakse uuesti esimesel sisselogimisel
  const old = getUser(id);
  if (old && old.email.toLowerCase() !== String(email || "").trim().toLowerCase()) {
    db.get().prepare("UPDATE users SET entra_oid = NULL WHERE id = ?").run(id);
  }
  db.get().prepare(`INSERT INTO users (id, name, role, email) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role, email = excluded.email`).run(id, name.trim(), role, String(email || "").trim());
}
const userName = id => (id && getUser(id)?.name) || (id ? id : "Määramata");

/* ---------- seadistus ja algandmed ---------- */
function settings() { return { ...DEFAULT_SETTINGS, ...db.getSetting("cms", {}) }; }
function saveSettings(s) { db.setSetting("cms", { ...settings(), ...s }); }

/* Genereeritud esmane admini parool kirjutatakse faili (õigused 600), mitte konsooli/logisse,
   kust see võiks sattuda hostingu logidesse. Fail kustutatakse, kui admin parooli muudab. */
const initialPasswordFile = () => path.join(process.env.DATA_DIR || path.join(__dirname, "..", "data"), "admin-esmane-parool.txt");
function writeInitialPasswordFile(pw) {
  const p = initialPasswordFile();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `kasutaja: admin\nparool: ${pw}\n\nMuuda parool halduses (Muuda parooli); see fail kustutatakse siis automaatselt.\n`, { mode: 0o600 });
  fs.chmodSync(p, 0o600);
  return p;
}
function removeInitialPasswordFile() { fs.rmSync(initialPasswordFile(), { force: true }); }

/** Loob puuduvad kasutajad ja teenuste kirjed. Tagastab admini parooli, kui see genereeriti. */
function seed() {
  const d = db.get();
  let generated = null;
  for (const u of SEED_USERS) {
    if (!getUser(u.id)) d.prepare("INSERT INTO users (id, name, role, email) VALUES (?, ?, ?, ?)").run(u.id, u.name, u.role, u.email);
  }
  const admin = d.prepare("SELECT pass_hash FROM users WHERE id = 'admin'").get();
  if (!admin.pass_hash) {
    const pw = process.env.ADMIN_PASSWORD || (generated = crypto.randomBytes(9).toString("base64url"));
    setPassword("admin", pw);
  }
  // vana nimetus „Keeletoimetaja“ → „Turundus“ (prototüübi uus roll)
  d.prepare("UPDATE users SET name = 'Turundus' WHERE id = 'keel' AND name = 'Keeletoimetaja'").run();
  d.prepare("UPDATE users SET name = 'Peaadministraator' WHERE id = 'admin' AND name = 'Administraator'").run();
  const t = today();
  for (const s of ES.ALL_SERVICES) {
    const row = d.prepare("SELECT * FROM cms_services WHERE slug = ?").get(s.slug);
    if (!row) {
      const [owner, interval] = SEED_OWNERS[s.slug] || [null, 6];
      const pub = ES.DEFAULTS[s.slug];
      d.prepare(`INSERT INTO cms_services (slug, published, owner, interval_months, last_reviewed, en) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(s.slug, JSON.stringify(pub), owner, interval, t, JSON.stringify(enSeed(s.slug, pub)));
      d.prepare("INSERT INTO cms_history (slug, at, by_user, act) VALUES (?, ?, ?, ?)").run(s.slug, t, "admin", "Algandmed avaldatud (prototüübi sisu)");
      continue;
    }
    // esimese versiooni andmed: uued väljad ja ingliskeelne algsisu
    const pub = JSON.parse(row.published); let changed = false;
    if (!Array.isArray(pub.notIncluded)) { pub.notIncluded = []; changed = true; }
    if (typeof pub.duration !== "string") { pub.duration = ""; changed = true; }
    if (changed) d.prepare("UPDATE cms_services SET published = ? WHERE slug = ?").run(JSON.stringify(pub), s.slug);
    if (!row.en) d.prepare("UPDATE cms_services SET en = ? WHERE slug = ?").run(JSON.stringify(enSeed(s.slug, pub)), s.slug);
  }
  applyPublished();
  return generated;
}

/* ---------- teenuse kirje ---------- */
function rowToSvc(r) {
  return { slug: r.slug, published: JSON.parse(r.published), draft: r.draft ? JSON.parse(r.draft) : null, state: r.state, owner: r.owner,
    interval: r.interval_months, lastReviewed: r.last_reviewed, version: r.version, comment: r.comment, submittedAt: r.submitted_at,
    live: r.live !== 0, en: r.en ? JSON.parse(r.en) : enSeed(r.slug, JSON.parse(r.published)) };
}
function svc(slug) { const r = db.get().prepare("SELECT * FROM cms_services WHERE slug = ?").get(slug); return r ? rowToSvc(r) : null; }
function allSvc() { return ES.ALL_SERVICES.map(s => svc(s.slug)).filter(Boolean); }
function saveSvc(r) {
  db.get().prepare(`UPDATE cms_services SET published = ?, draft = ?, state = ?, owner = ?, interval_months = ?, last_reviewed = ?, version = ?, comment = ?, submitted_at = ?, live = ?, en = ? WHERE slug = ?`)
    .run(JSON.stringify(r.published), r.draft ? JSON.stringify(r.draft) : null, r.state, r.owner, r.interval, r.lastReviewed, r.version, r.comment || "", r.submittedAt, r.live === false ? 0 : 1, JSON.stringify(r.en), r.slug);
}
function history(slug) {
  const rows = slug ? db.get().prepare("SELECT * FROM cms_history WHERE slug = ? ORDER BY id DESC").all(slug)
    : db.get().prepare("SELECT * FROM cms_history ORDER BY id DESC LIMIT 300").all();
  return rows;
}
function log(slug, by, act) { db.get().prepare("INSERT INTO cms_history (slug, at, by_user, act) VALUES (?, ?, ?, ?)").run(slug, new Date().toISOString(), by, act); }

/** Avalik leht näitab ainult avaldatud versiooni. */
function applyPublished() {
  const map = {}, live = {};
  for (const r of db.get().prepare("SELECT slug, published, live FROM cms_services").all()) { map[r.slug] = JSON.parse(r.published); live[r.slug] = r.live !== 0; }
  ES.applyContent(map, live);
}

function nextReview(r) { return addM(r.lastReviewed, r.interval); }
function reviewStatus(r, now = today()) {
  const due = nextReview(r), d = days(now, due), st = settings();
  if (d < -st.escalateDays) return { k: "esc", l: `Eskaleeritud · ${-d} p üle`, c: "bad" };
  if (d < 0) return { k: "over", l: `Üle tähtaja · ${-d} p`, c: "bad" };
  if (d <= st.remindDays) return { k: "soon", l: `Tähtaeg ${d} p pärast`, c: "wait" };
  return { k: "ok", l: "Korras", c: "ok" };
}

/* ---------- teavitused ---------- */
function notifications(limit = 200) { return db.get().prepare("SELECT * FROM notifications ORDER BY at DESC LIMIT ?").all(limit).map(n => ({ ...n, recipients: JSON.parse(n.recipients) })); }
function emailsOf(ids) {
  const st = settings();
  return [...new Set(ids.filter(Boolean).map(id => {
    const u = getUser(id); const e = u && u.email;
    return e || (u && u.role === "admin" ? st.adminEmail : "");
  }).filter(Boolean))];
}
/** Sama võtmega teavitust ei saadeta topelt. */
async function notify(key, toIds, subject, body) {
  if (db.get().prepare("SELECT 1 FROM notifications WHERE k = ?").get(key)) return false;
  const to = emailsOf(toIds);
  let state;
  db.get().prepare("INSERT INTO notifications (k, at, recipients, subject, body, state) VALUES (?, ?, ?, ?, ?, ?)").run(key, new Date().toISOString(), JSON.stringify(to.length ? to : toIds.filter(Boolean)), subject, body, "saatmisel");
  if (!to.length) state = "saajal puudub e-post";
  else if (!mailer.configured()) state = "e-posti kanal seadistamata";
  else {
    try { await mailer.send({ to, subject: "[Koduleht] " + subject, text: body + `\n\nHaldus: ${require("./inquiries").baseUrl()}/haldus` }); state = "saadetud"; }
    catch (e) { state = "ebaõnnestus: " + e.message; }
  }
  db.get().prepare("UPDATE notifications SET state = ? WHERE k = ?").run(state, key);
  return true;
}

async function runReminders(now = today()) {
  await require("./library").runRefReminders(notify);
  const st = settings();
  for (const s of ES.ALL_SERVICES) {
    const r = svc(s.slug); if (!r || !r.live) continue;
    const name = r.published.name, due = nextReview(r), d = days(now, due);
    const to = r.owner ? [r.owner] : ["admin"];
    if (!r.owner) await notify(`${s.slug}|noowner`, ["admin"], `Teenusel „${name}“ puudub omanik`, "Määrake teenusele omanik, kes vastutab sisu ja ülevaatuse eest.");
    if (d <= st.remindDays) await notify(`${s.slug}|remind|${due}`, to, `Meeldetuletus: vaata üle „${name}“`, `Teenuse lehe ülevaatuse tähtaeg on ${fmt(due)}. Kontrolli sisu ja kinnita või tee muudatused.`);
    if (d < 0) await notify(`${s.slug}|over|${due}`, to, `Tähtaeg möödas: „${name}“`, `Teenuse lehe ülevaatus pidi olema tehtud ${fmt(due)}.`);
    if (d < -st.escalateDays) await notify(`${s.slug}|esc|${due}`, ["admin", r.owner], `Eskalatsioon: „${name}“ ülevaatamata`, `Ülevaatus on ${-d} päeva üle tähtaja. Omanik: ${userName(r.owner)}.`);
    if (r.state === "keel" && r.submittedAt && days(r.submittedAt.slice(0, 10), now) > st.langSlaDays)
      await notify(`${s.slug}|langwait|${r.submittedAt}`, [...langUsers(), "admin"], `Keelekontroll ootab: „${name}“`, `Muudatus on oodanud keelekontrolli alates ${fmt(r.submittedAt)}.`);
  }
}
const langUsers = () => db.get().prepare("SELECT id FROM users WHERE role = 'lang'").all().map(u => u.id);

/* ---------- õigused ---------- */
const isOwnerOrAdmin = (u, r) => u.id === r.owner || u.role === "admin";
const can = {
  edit: (u, r) => isOwnerOrAdmin(u, r) && ["avaldatud", "mustand", "tagasi"].includes(r.state),
  review: (u, r) => isOwnerOrAdmin(u, r) && r.state === "avaldatud",
  lang: (u, r) => (u.role === "lang" || u.role === "admin") && r.state === "keel",
  settings: u => u.role === "admin"
};

/* ---------- toimeti vorm → sisu ---------- */
const linesTo = v => String(v || "").split("\n").map(x => x.trim()).filter(Boolean);
const pairsTo = v => linesTo(v).map(l => { const [a, ...b] = l.split("|"); return [a.trim(), b.join("|").trim()]; });
function readEditor(d, body, langOnly, slug) {
  const n = clone(d), v = k => String(body["ed_" + k] ?? "");
  n.name = v("name").trim(); n.lead = v("lead").trim(); n.problem = v("problem").trim(); n.note = v("note").trim();
  n.forWho = linesTo(v("forWho")); n.includes = linesTo(v("includes")); n.notIncluded = linesTo(v("notIncluded")); n.duration = v("duration").trim(); n.order = pairsTo(v("order"));
  const f = pairsTo(v("facts")); n.facts = d.facts.map((x, i) => f[i] ? [x[0], f[i][0], f[i][1]] : x);
  const checked = langOnly ? d.related.map(x => x[0]) : [].concat(body.rel || []).filter(s => ES.SVC[s] && s !== slug);
  const why = s => String(body["relwhy_" + s] ?? (d.related.find(x => x[0] === s) || [])[1] ?? "").trim();
  n.related = [...d.related.map(x => x[0]).filter(s => checked.includes(s)), ...checked.filter(s => !d.related.some(x => x[0] === s))].map(s => [s, why(s)]);
  ["name", "role", "email", "phone"].forEach(k => { if (!langOnly || k === "role") n.contact[k] = String(body["ed_c_" + k] ?? n.contact[k]).trim(); });
  return n;
}

/* ---------- tegevused (tagastavad veateate või null) ---------- */
async function act(action, slug, user, body = {}) {
  const r = svc(slug); if (!r) return "Teenust ei leitud.";
  const now = new Date().toISOString();
  const deny = "Sul ei ole selle tegevuse õigust.";
  switch (action) {
    case "startEdit":
      if (!can.edit(user, r)) return deny;
      if (!r.draft) { r.draft = clone(r.published); r.state = "mustand"; log(slug, user.id, "Alustas muutmist (mustand)"); }
      break;
    case "saveDraft":
      if (!can.edit(user, r) || r.state === "avaldatud") return deny;
      r.draft = readEditor(r.draft, body, false, slug); log(slug, user.id, "Salvestas mustandi");
      break;
    case "submit": {
      if (!can.edit(user, r) || r.state === "avaldatud") return deny;
      r.draft = readEditor(r.draft, body, false, slug); saveSvc(r);
      const miss = ["name", "lead", "problem"].filter(f => !String(r.draft[f]).trim()).concat(["forWho", "includes"].filter(f => !r.draft[f].length));
      if (miss.length) return "Täida enne saatmist: " + miss.map(f => FIELD_L[f]).join(", ");
      if (JSON.stringify(r.draft) === JSON.stringify(r.published)) return "Muudatusi ei ole. Kui sisu on ajakohane, kasuta „Kinnitan, et sisu on ajakohane“.";
      r.state = "keel"; r.submittedAt = now; r.comment = ""; log(slug, user.id, "Saatis keelekontrolli");
      saveSvc(r);
      await notify(`${slug}|tolang|${now}`, langUsers(), `Keelekontroll: „${r.draft.name}“`, `${user.name} saatis teenuse lehe muudatuse keelekontrolli.`);
      return null;
    }
    case "discard":
      if (!can.edit(user, r) || r.state === "avaldatud") return deny;
      r.draft = null; r.state = "avaldatud"; r.comment = ""; log(slug, user.id, "Loobus muudatustest");
      break;
    case "review":
      if (!can.review(user, r)) return deny;
      r.lastReviewed = today(); log(slug, user.id, "Kinnitas, et sisu on ajakohane (muudatusteta)");
      break;
    case "langSave":
      if (!can.lang(user, r)) return deny;
      r.draft = readEditor(r.draft, body, true, slug); log(slug, user.id, "Keeletoimetaja parandas teksti");
      break;
    case "publish":
      if (!can.lang(user, r)) return deny;
      r.draft = readEditor(r.draft, body, true, slug); r.published = clone(r.draft); r.draft = null; r.state = "avaldatud";
      r.version++; r.lastReviewed = today(); r.submittedAt = null; log(slug, user.id, `Keelekontroll tehtud, avaldatud versioon ${r.version}`);
      if (!r.live) r.live = true;
      saveSvc(r); applyPublished();
      enPending = enOnEtPublished(slug).catch(e => console.error("EN tõlke viga", e));
      await notify(`${slug}|pub|${r.version}`, [r.owner || "admin"], `Avaldatud: „${r.published.name}“`, `Teenuse leht on keelekontrolli läbinud ja avaldatud (versioon ${r.version}). Järgmine ülevaatus ${fmt(nextReview(r))}.`);
      return null;
    case "reject": {
      if (!can.lang(user, r)) return deny;
      const c = String(body.langComment || "").trim();
      if (!c) return "Lisa kommentaar, mida omanik peab parandama.";
      r.draft = readEditor(r.draft, body, true, slug); r.state = "tagasi"; r.comment = c; r.submittedAt = null; log(slug, user.id, "Saatis tagasi omanikule: " + c);
      saveSvc(r);
      await notify(`${slug}|back|${now}`, [r.owner || "admin"], `Tagasi parandamiseks: „${r.draft.name}“`, c);
      return null;
    }
    default: return "Tundmatu tegevus.";
  }
  saveSvc(r);
  return null;
}

function myTasks(user) {
  const out = [];
  for (const r of allSvc()) {
    const rs = reviewStatus(r), name = r.published.name;
    if (user.role === "lang" && r.live && r.en.state !== "ok") out.push([r.slug, name, "Ingliskeelne tõlge vajab ülevaatust", "wait"]);
    if ((user.role === "lang" || user.role === "admin") && r.state === "keel") out.push([r.slug, name, `Keelekontroll ootab alates ${fmt(r.submittedAt)}`, "wait"]);
    if ((user.id === r.owner || (user.role === "admin" && !r.owner)) && r.state === "tagasi") out.push([r.slug, name, "Tagasi parandamiseks: " + r.comment, "bad"]);
    if (user.id === r.owner && r.state === "mustand") out.push([r.slug, name, "Pooleli mustand", "wait"]);
    if (user.role === "admin" && !r.owner) out.push([r.slug, name, "Omanik määramata (Seaded)", "bad"]);
    if ((user.id === r.owner || (user.role === "admin" && (rs.k === "esc" || !r.owner))) && rs.k !== "ok") out.push([r.slug, name, "Ülevaatus: " + rs.l + (r.owner ? "" : " · omanik määramata"), rs.c]);
  }
  return out;
}

function setOwnership(slug, owner, interval, by) {
  const r = svc(slug); if (!r) return;
  const o = owner || null;
  if (o && !getUser(o)) return;
  if (o !== r.owner) {
    r.owner = o; log(slug, by, "Omanikuks määrati " + userName(o));
    if (o) notify(`${slug}|own|${o}|${today()}`, [o], `Sind määrati teenuse omanikuks: „${r.published.name}“`, `Vastutad teenuse lehe sisu ja ülevaatuse eest. Järgmine ülevaatus ${fmt(nextReview(r))}.`).catch(() => {});
  }
  if ([3, 6, 12].includes(interval) && interval !== r.interval) { r.interval = interval; log(slug, by, `Ülevaatuse intervall: ${interval} kuud`); }
  saveSvc(r);
}

/* ---------- ingliskeelne versioon ---------- */
// Iga teenuse `en`: { pub, work, src, edited, sugg, stale, state, at }
//   pub = avaldatud tõlge, work = töökoopia, src = eestikeelse välja räsi tõlkimise hetkel,
//   edited = käsitsi parandatud väljad (masintõlge neid üle ei kirjuta, pakub ettepaneku), stale = muutunud väljad.
const TR_FIELDS = ["name", "lead", "problem", "note", "forWho", "includes", "notIncluded", "order", "duration", "facts", "related", "role"];
const TR_L = f => f === "role" ? "Kontaktisiku ametinimetus" : FIELD_L[f];
const hsh = v => crypto.createHash("sha1").update(JSON.stringify(v ?? "")).digest("hex").slice(0, 12);
function etVal(pub, f) {
  return f === "role" ? pub.contact.role : f === "facts" ? pub.facts.map(x => [x[1], x[2]]) : f === "related" ? (pub.related || []).map(x => [x[0], x[1]]) : pub[f] ?? "";
}
function enSeed(slug, pub) {
  const e = ES.EN_SEED[slug];
  const src = {}; TR_FIELDS.forEach(f => { src[f] = hsh(etVal(pub, f)); });
  if (!e) return { pub: null, work: null, src: {}, edited: {}, sugg: {}, stale: [], state: "missing", at: null };
  const w = { name: e.name, lead: e.lead, problem: e.problem, note: e.note || "", forWho: e.forWho, includes: e.includes, notIncluded: [], order: e.order, duration: "",
    facts: e.facts.map(x => [x[0], x[1]]), related: (pub.related || []).map(([sl, why]) => [sl, ES.REL_EN[why] || why]), role: e.role };
  return { pub: clone(w), work: w, src, edited: {}, sugg: {}, stale: [], state: "ok", at: null };
}
const toTxt = (f, v) => f === "facts" || f === "order" ? (v || []).map(x => x.join(" | ")).join("\n") : f === "related" ? (v || []).map(x => x[1]).join("\n") : Array.isArray(v) ? v.join("\n") : (v || "");
const fromTxt = (f, txt, prev) => f === "facts" || f === "order" ? linesTo(txt).map(l => { const [a, ...b] = l.split("|"); return [a.trim(), b.join("|").trim()]; })
  : f === "related" ? (prev || []).map((x, i) => [x[0], (linesTo(txt)[i] || "").trim()]) : Array.isArray(prev) ? linesTo(txt) : String(txt).trim();
let enPending = null;
const isStrDeep = v => typeof v === "string" ? v.length <= 20000 : Array.isArray(v) && v.length <= 200 && v.every(isStrDeep);
/** Kas masintõlke väli on sama kujuga kui eestikeelne (string / stringide loend / paaride loend). */
function trShapeOk(src, out) {
  if (typeof src === "string") return typeof out === "string" && out.length <= 20000;
  if (!Array.isArray(src) || !Array.isArray(out) || !isStrDeep(out)) return false;
  return out.every(x => Array.isArray(x) === Array.isArray(src[0] ?? x));
}
/** Pärast eestikeelse lehe avaldamist: märgi muutunud väljad, tõlgi automaatselt (kui lubatud) ja teavita turundust. */
async function enOnEtPublished(slug) {
  const translate = require("./translate");
  const r = svc(slug), en = r.en, st = settings();
  const changed = TR_FIELDS.filter(f => hsh(etVal(r.published, f)) !== en.src[f]);
  if (!changed.length && en.pub) return;
  if (!en.work) { en.work = {}; TR_FIELDS.forEach(f => { en.work[f] = f === "facts" ? r.published.facts.map(() => ["", ""]) : Array.isArray(etVal(r.published, f)) ? [] : ""; }); }
  const todo = en.pub ? changed : TR_FIELDS;
  en.stale = [...new Set([...(en.stale || []), ...todo])]; en.state = "review";
  let ok = false;
  if (st.autoTranslate && translate.available()) {
    try {
      const src = {}; todo.forEach(f => { src[f] = etVal(r.published, f); });
      const out = await translate.translate(src);
      // masintõlkest võetakse ainult õige kujuga väljad (tekst → tekst, loend → tekstide loend)
      todo.forEach(f => { if (out[f] === undefined || !trShapeOk(etVal(r.published, f), out[f])) return; if (en.edited[f]) en.sugg[f] = out[f]; else en.work[f] = out[f]; en.src[f] = hsh(etVal(r.published, f)); });
      en.stale = en.stale.filter(f => !todo.includes(f) || en.edited[f]); en.at = new Date().toISOString(); ok = true;
      log(slug, "admin", `EN: automaattõlge tehtud (${todo.length} välja)`);
    } catch (e) { log(slug, "admin", "EN: automaattõlge ebaõnnestus – " + e.message); }
  }
  const conflicts = todo.filter(f => en.edited[f]);
  const cur = svc(slug); cur.en = en;
  if (ok && st.autoPublishEn && !conflicts.length && !en.stale.length) {
    en.pub = clone(en.work); en.state = "ok"; en.stale = []; log(slug, "admin", "EN: avaldatud automaatselt"); saveSvc(cur);
    // automaatselt avaldatud masintõlge vaadatakse siiski üle: turundus saab teavituse
    await notify(`${slug}|en|${cur.version}|auto`, langUsers(), `EN masintõlge avaldati automaatselt: „${cur.published.name}“`,
      `Eestikeelne leht muutus (${todo.map(TR_L).join(", ")}) ja ingliskeelne masintõlge avaldati ilma ülevaatuseta. Vaata avalik tõlge üle ja paranda vajadusel.`);
    return;
  }
  saveSvc(cur);
  await notify(`${slug}|en|${cur.version}`, langUsers(), `EN tõlge vajab ülevaatust: „${cur.published.name}“`, conflicts.length
    ? `Eestikeelne tekst muutus väljadel, mida oli käsitsi parandatud: ${conflicts.map(TR_L).join(", ")}. Varasem parandus on alles, uus masintõlge on ettepanekuna kõrval.`
    : `Eestikeelne leht muutus (${todo.map(TR_L).join(", ")}). Vaata tõlge üle ja avalda.`);
}
/** Halduse EN tegevused: save | auto | pub | usesugg:<väli>. Tagastab veateate või null. */
async function enAct(action, slug, user, body = {}) {
  if (!(user.role === "lang" || user.role === "admin")) return "Tõlget saab muuta ja avaldada turundus.";
  const r = svc(slug); if (!r) return "Teenust ei leitud."; const en = r.en;
  if (!en.work) { en.work = {}; TR_FIELDS.forEach(f => { en.work[f] = f === "facts" ? r.published.facts.map(() => ["", ""]) : Array.isArray(etVal(r.published, f)) ? [] : ""; }); }
  const [k, f] = String(action).split(":");
  if (k === "usesugg" && TR_FIELDS.includes(f) && en.sugg[f] !== undefined) {
    en.work[f] = en.sugg[f]; delete en.sugg[f]; en.edited[f] = false; en.stale = (en.stale || []).filter(x => x !== f); en.src[f] = hsh(etVal(r.published, f));
    saveSvc(r); return null;
  }
  // loe vormi väljad töökoopiasse; käsitsi muudetud väli märgitakse parandatuks
  for (const fld of TR_FIELDS) {
    if (body["tr_" + fld] === undefined) continue;
    const nv = fromTxt(fld, body["tr_" + fld], en.work[fld] ?? etVal(r.published, fld));
    if (JSON.stringify(nv) !== JSON.stringify(en.work[fld])) { en.work[fld] = nv; en.edited[fld] = true; en.stale = (en.stale || []).filter(x => x !== fld); en.src[fld] = hsh(etVal(r.published, fld)); delete en.sugg[fld]; }
  }
  if (k === "save") { log(slug, user.id, "EN: tõlge salvestatud"); saveSvc(r); return null; }
  if (k === "auto") {
    const translate = require("./translate");
    if (!translate.available()) { saveSvc(r); return "Automaattõlge pole seadistatud (serveril puudub ANTHROPIC_API_KEY). Sisesta tõlge käsitsi."; }
    const todo = en.pub && (en.stale || []).length ? en.stale.slice() : TR_FIELDS.slice();
    try {
      const src = {}; todo.forEach(x => { src[x] = etVal(r.published, x); });
      const out = await translate.translate(src);
      todo.forEach(x => { if (out[x] === undefined) return; if (en.edited[x]) en.sugg[x] = out[x]; else en.work[x] = out[x]; en.src[x] = hsh(etVal(r.published, x)); });
      en.stale = (en.stale || []).filter(x => en.edited[x] && todo.includes(x)); en.state = "review"; en.at = new Date().toISOString();
      log(slug, user.id, `EN: automaattõlge (${todo.length} välja)`); saveSvc(r); return null;
    } catch (e) { saveSvc(r); return "Tõlge ebaõnnestus: " + e.message; }
  }
  if (k === "pub") {
    const empty = ["name", "lead", "problem"].filter(x => !String(en.work[x] || "").trim());
    if (empty.length) { saveSvc(r); return "Tõlgi enne avaldamist: " + empty.map(TR_L).join(", "); }
    en.pub = clone(en.work); en.state = "ok"; en.stale = []; en.sugg = {}; log(slug, user.id, "EN: tõlge üle vaadatud ja avaldatud"); saveSvc(r); return null;
  }
  return "Tundmatu tegevus.";
}
/** Avaliku ingliskeelse lehe objekt (või null, kui tõlge pole avaldatud). */
function enObj(slug) {
  const s = ES.SVC[slug], r = svc(slug); if (!s || !r || !r.live || !r.en.pub) return null;
  const e = r.en.pub, p = r.published;
  return { ...s, ...e, slug, icon: s.icon, group: s.group, notIncluded: e.notIncluded || [], duration: e.duration || "", note: e.note || "",
    facts: p.facts.map((x, i) => [x[0], (e.facts[i] || [])[0] || "", (e.facts[i] || [])[1] || ""]),
    related: (e.related || []).filter(([x]) => ES.SERVICES.includes(ES.SVC[x]) && enName(x)),
    contact: { ...p.contact, role: e.role || p.contact.role } };
}
function enName(slug) { if (slug === "abi") return ES.UI.en.help; const r = svc(slug); return r && r.live && r.en.pub ? r.en.pub.name : null; }
const enLive = () => ES.SERVICES.filter(s => enName(s.slug));

/* ---------- kasutaja eemaldamine ---------- */
function deleteUser(id, by) {
  const u = getUser(id); if (!u) return "Kasutajat ei leitud.";
  if (id === "admin" || id === by) return "Seda kasutajat ei saa eemaldada.";
  if (allSvc().some(r => r.owner === id)) return "Kasutaja on teenuse omanik. Määra enne teenustele uus omanik.";
  db.get().prepare("DELETE FROM users WHERE id = ?").run(id);
  return null;
}

module.exports = { ROLE_L, STATE_L, FIELD_L, FIELDS, seed, svc, allSvc, history, applyPublished, nextReview, reviewStatus, notifications, runReminders,
  can, act, myTasks, settings, saveSettings, setOwnership, users, getUser, findLogin, findEntraUser, setPassword, saveUser, userName, checkPassword,
  createSession, getSession, destroySession, initialPasswordFile, writeInitialPasswordFile, removeInitialPasswordFile, fmt, today, readEditor,
  TR_FIELDS, TR_L, etVal, toTxt, enSeed, enOnEtPublished, enAct, enObj, enName, enLive, deleteUser, langUsers, notify, pendingEn: () => enPending };
