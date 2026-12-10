// Referentsid, dokumendid, pildipank ja teekondade eesmärgid.
const crypto = require("node:crypto");
const db = require("./db");
const files = require("./files");
const ES = require("./data");

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Tallinn" });
const addD = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rid = p => p + crypto.randomBytes(5).toString("hex");

/* ---------- teekondade eesmärgid (ainult sündmuse liik, isikuandmeid ei koguta) ---------- */
const GOAL_KEYS = ["kõne_24/7", "kõne_muu", "e-kiri", "dok_allalaadimine"];
function goal(k) { db.get().prepare("INSERT INTO goals (k, n) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1").run(String(k).slice(0, 80)); }
function goals() { return Object.fromEntries(db.get().prepare("SELECT k, n FROM goals").all().map(r => [r.k, r.n])); }

/* ---------- pildipank ---------- */
const SLOTS = [["hero", "Avalehe päis"], ["career", "Avalehe karjääriplokk"]];
function media() { return db.get().prepare("SELECT * FROM media ORDER BY at DESC").all().map(m => ({ ...m, rights: !!m.rights, consent: !!m.consent })); }
function getMedia(id) { if (!id) return null; const m = db.get().prepare("SELECT * FROM media WHERE id = ?").get(id); return m ? { ...m, rights: !!m.rights, consent: !!m.consent } : null; }
/** Avalikult kasutatav: kasutusõigus, nõusolek ja alt-tekst olemas. */
const mediaOk = m => !!(m && m.rights && m.consent && String(m.alt || "").trim());
function addMedia(file, by, refId, subject) {
  const f = files.save("media", file), id = rid("M");
  db.get().prepare("INSERT INTO media (id, orig_name, stored_name, size, mime, subject, ref_id, by_user, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, f.orig, f.stored, f.size, f.mime, String(subject || "").slice(0, 200), refId || null, by, new Date().toISOString());
  return id;
}
function updateMedia(id, v) {
  const m = getMedia(id); if (!m) return;
  db.get().prepare("UPDATE media SET alt = ?, subject = ?, author = ?, rights = ?, consent = ? WHERE id = ?")
    .run(String(v.alt || "").trim().slice(0, 300), String(v.subject || "").trim().slice(0, 200), String(v.author || "").trim().slice(0, 120), v.rights ? 1 : 0, v.consent ? 1 : 0, id);
  if (!mediaOk(getMedia(id))) { const sl = slots(); for (const k of Object.keys(sl)) if (sl[k] === id) delete sl[k]; db.setSetting("slots", sl); }
}
function removeMedia(id) {
  const m = getMedia(id); if (!m) return;
  db.get().prepare("DELETE FROM media WHERE id = ?").run(id); files.remove("media", m.stored_name);
  const sl = slots(); for (const k of Object.keys(sl)) if (sl[k] === id) delete sl[k]; db.setSetting("slots", sl);
  for (const r of refs()) if (r.photos.includes(id)) { r.photos = r.photos.filter(x => x !== id); saveRef(r); }
}
function slots() { return db.getSetting("slots", {}); }
function setSlot(slot, id) {
  if (!SLOTS.some(s => s[0] === slot)) return;
  const sl = slots(); if (id && mediaOk(getMedia(id))) sl[slot] = id; else delete sl[slot]; db.setSetting("slots", sl);
}
/** Pildikoha URL ja alt-tekst (või vaikimisi pilt). */
function slot(slotKey, fallbackUrl, fallbackAlt) {
  const m = getMedia(slots()[slotKey]);
  return mediaOk(m) ? { url: `/failid/pilt/${m.id}`, alt: m.alt } : { url: fallbackUrl, alt: fallbackAlt };
}
/** Kas pilti võib avalikult näidata: pildipangas avaldatav või avaldatud referentsi foto. */
function mediaPublic(m) {
  if (!m) return false; if (mediaOk(m)) return true;
  if (m.ref_id) { const r = getRef(m.ref_id); return !!(r && r.state === "pub"); }
  return false;
}

/* ---------- dokumendid ---------- */
const DOC_CATS = [["padevused", "Pädevused ja sertifikaadid"], ["ohutus", "Ohutus ja kvaliteet"]];
function docs() { return db.get().prepare("SELECT * FROM docs ORDER BY at DESC").all(); }
function liveDocs(cat) { return db.get().prepare("SELECT * FROM docs WHERE cat = ? AND (valid_until IS NULL OR valid_until >= ?) ORDER BY title").all(cat, today()); }
const docLive = d => !!d && (!d.valid_until || d.valid_until >= today());
function getDoc(id) { if (!id) return null; return db.get().prepare("SELECT * FROM docs WHERE id = ?").get(id) || null; }
function addDoc({ title, cat, validUntil }, file, by) {
  const t = String(title || "").trim().slice(0, 200);
  if (!t || !file) return "Sisesta nimetus ja vali fail.";
  if (!DOC_CATS.some(c => c[0] === cat)) return "Vali leht.";
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) return "Vigane kuupäev.";
  const f = files.save("docs", file);
  db.get().prepare("INSERT INTO docs (id, title, cat, valid_until, orig_name, stored_name, size, mime, by_user, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(rid("D"), t, cat, validUntil || null, f.orig, f.stored, f.size, f.mime, by, new Date().toISOString());
  return null;
}
function removeDoc(id) { const d = getDoc(id); if (!d) return; db.get().prepare("DELETE FROM docs WHERE id = ?").run(id); files.remove("docs", d.stored_name); }

/* ---------- referentsid ----------
   Töövoog: projektijuht (mustand) → müük (kliendi luba ja tsitaat) → turundus (toimetab, avaldab 2 nädala jooksul). */
const SECTORS = ["Ehitus ja arendus", "Kinnisvara", "Tööstus", "Kaubandus", "Avalik sektor", "Energeetika ja võrk", "Eraklient"];
const REF_CAT = { elektritood: "Elektritööd", projekteerimine: "Projekteerimine", paikesejaamad: "Päikeseenergia", akusysteemid: "Energiasalvestus", autolaadijad: "E-mobiilsus",
  "kait-ja-hooldus": "Käit ja hooldus", jarelevaataja: "Käit ja hooldus", mootelabor: "Mõõtmised", raamlepingud: "Võrguehitus", tuulepargid: "Tuuleenergia", rikketood: "Käit ja hooldus" };
// inglise avalehe kliendikaardi jaoks (kategooria silt ja teenuse sildid, kui teenusel pole avaldatud ingliskeelset lehte)
const REF_CAT_EN = { elektritood: "Electrical works", projekteerimine: "Design", paikesejaamad: "Solar energy", akusysteemid: "Energy storage", autolaadijad: "E-mobility",
  "kait-ja-hooldus": "Operation and maintenance", jarelevaataja: "Operation and maintenance", mootelabor: "Measurements", raamlepingud: "Grid construction", tuulepargid: "Wind energy", rikketood: "Operation and maintenance" };
const SVC_EN = { projekteerimine: "Design", elektritood: "Electrical works", paikesejaamad: "Solar power plants", akusysteemid: "Battery storage", autolaadijad: "EV chargers",
  "kait-ja-hooldus": "Operation and maintenance", rikketood: "Fault repair 24/7", jarelevaataja: "Electrical supervision", mootelabor: "Measurement laboratory", raamlepingud: "Framework agreements", tuulepargid: "Wind farm maintenance" };
// ingliskeelsed väljad; tühjad tõlgitakse avaldamisel automaatselt, kui masintõlge on seadistatud
const REF_EN = [["title", "titleEn"], ["figText", "figTextEn"]];
const REF_ST = { pm: ["Projektijuhi mustand", "wait"], sales: ["Ootab kliendi luba (müük)", "wait"], mkt: ["Turunduse toimetamisel", "wait"], pub: ["Avaldatud", "ok"], declined: ["Klient ei luba", "bad"] };
const REF_FIELDS = ["service", "sector", "title", "client", "scope", "fig", "figText", "time", "year", "task", "solution", "result", "permDate", "quoteBy", "quote", "titleEn", "figTextEn"];
const refCat = r => REF_CAT[r.service] || "";
const refCatEn = r => REF_CAT_EN[r.service] || "";
function rowToRef(r) { return r ? { ...JSON.parse(r.data), id: r.id, state: r.state, created: r.created, by: r.by_user, pubAt: r.pub_at, deadline: r.deadline } : null; }
function refs() { return db.get().prepare("SELECT * FROM refs ORDER BY created DESC, id DESC").all().map(rowToRef); }
function getRef(id) { if (!id) return null; return rowToRef(db.get().prepare("SELECT * FROM refs WHERE id = ?").get(id)); }
function publishedRefs() { return refs().filter(r => r.state === "pub"); }
function saveRef(r) {
  const data = {}; [...REF_FIELDS, "tags", "permission", "photos", "history"].forEach(k => { data[k] = r[k]; });
  db.get().prepare(`INSERT INTO refs (id, state, data, created, by_user, pub_at, deadline) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET state = excluded.state, data = excluded.data, pub_at = excluded.pub_at, deadline = excluded.deadline`)
    .run(r.id, r.state, JSON.stringify(data), r.created, r.by, r.pubAt || null, r.deadline || null);
}
const canRef = (user, r) => user.role === "admin" || (r.state === "pm" && user.role === "pm") || (r.state === "sales" && user.role === "sales") || (r.state === "mkt" && user.role === "lang");
const canNewRef = user => ["pm", "admin"].includes(user.role);
const rlog = (r, by, act) => { (r.history = r.history || []).push({ at: today(), by, act }); };
/**
 * Referentsi tegevus. action: save | toSales | toMkt | decline | publish | unpub | delphoto:<mediaId>.
 * `id` puudub = uus referents. `photos` = uued multeri pildifailid. Tagastab { id } või { error }.
 */
async function refAct(action, id, user, body, photos, notify) {
  let r = id ? getRef(id) : null;
  if (id && !r) return { error: "Referentsi ei leitud." };
  if (!r) {
    if (!canNewRef(user)) return { error: "Referentsi saab lisada projektijuht." };
    r = { id: rid("R"), state: "pm", created: today(), by: user.id, tags: [], photos: [], history: [], permission: false };
  } else if (!canRef(user, r) && !(action === "unpub" && user.role === "admin")) return { error: "Sul ei ole selle referentsi muutmise õigust praeguses etapis." };
  // vormi väljad
  for (const k of REF_FIELDS) if (body[k] !== undefined) r[k] = String(body[k]).trim().slice(0, k === "task" || k === "solution" || k === "result" || k === "quote" ? 2000 : 200);
  if (!ES.SVC[r.service]) r.service = ES.ALL_SERVICES[0].slug;
  if (!SECTORS.includes(r.sector)) r.sector = SECTORS[0];
  r.tags = [r.service, ...[].concat(body.tags || r.tags || []).filter(t => ES.SVC[t] && t !== r.service)].filter((v, i, a) => a.indexOf(v) === i);
  if (body.permission !== undefined && (r.state === "sales" || user.role === "admin")) r.permission = [].concat(body.permission).some(v => v === "1" || v === true);
  if (!r.scope && (r.fig || r.figText)) r.scope = [r.fig, r.figText].filter(Boolean).join(" ");
  const [k, arg] = String(action).split(":");
  if (k === "delphoto") { r.photos = r.photos.filter(x => x !== arg); removeMedia(arg); }
  for (const f of (photos || []).slice(0, Math.max(0, 3 - r.photos.length))) r.photos.push(addMedia(f, user.id, r.id, r.title));
  const need = ["title", "client", "year"].filter(x => !r[x]);
  if (need.length) { if (id) saveRef(r); return { error: "Täida kohustuslikud väljad: objekt, klient, aasta.", id: id ? r.id : null }; }
  const isNew = !id; if (isNew) rlog(r, user.id, "Referents loodud");
  const fail = msg => { saveRef(r); return { error: msg, id: r.id }; };
  if (k === "toSales") {
    if (r.state !== "pm") return fail("Referents ei ole projektijuhi etapis.");
    if (!r.photos.length) return fail("Lisa vähemalt üks foto.");
    r.state = "sales"; rlog(r, user.id, "Saadetud müügile kliendi loa küsimiseks");
    await notify(`ref|${r.id}|sales`, usersByRole("sales"), `Referents ootab kliendi luba: „${r.title}“`, "Küsi kliendilt avaldamisluba ja tsitaat.");
  } else if (k === "toMkt") {
    if (r.state !== "sales" && user.role !== "admin") return fail("Referents ei ole müügi etapis.");
    if (!r.permission) return fail("Märgi, et klient andis loa.");
    r.state = "mkt"; r.deadline = addD(today(), 14); rlog(r, user.id, "Kliendi luba olemas, saadetud turundusele");
    await notify(`ref|${r.id}|mkt`, usersByRole("lang"), `Toimeta ja avalda referents: „${r.title}“`, `Avaldamise tähtaeg ${r.deadline}.`);
  } else if (k === "decline") { r.state = "declined"; rlog(r, user.id, "Klient ei andnud luba"); }
  else if (k === "publish") {
    if (r.state !== "mkt" && user.role !== "admin") return fail("Referents ei ole turunduse etapis.");
    if (!r.permission) return fail("Kliendi luba puudub.");
    if (!r.task || !r.solution) return fail("Lisa ülesanne ja lahendus.");
    r.state = "pub"; r.pubAt = today(); rlog(r, user.id, "Avaldatud");
  } else if (k === "unpub") { if (r.state === "pub") { r.state = "mkt"; rlog(r, user.id, "Võetud avalikust vaatest maha"); } }
  else if (!isNew) rlog(r, user.id, "Salvestatud");
  if (r.state === "pub") await translateRef(r, user); // ka varem avaldatud referentsid saavad tõlke järgmisel salvestamisel
  saveRef(r);
  return { id: r.id };
}
// puuduvad ingliskeelsed väljad masintõlkega; ebaõnnestumine avaldamist ei takista (inglise lehel on siis eestikeelne tekst)
async function translateRef(r, user) {
  const translate = require("./translate");
  const todo = REF_EN.filter(([et, en]) => r[et] && !r[en]);
  if (!todo.length || !translate.available()) return;
  try {
    const out = await translate.translate(Object.fromEntries(todo.map(([et]) => [et, r[et]])));
    todo.forEach(([et, en]) => { if (typeof out[et] === "string" && out[et].trim()) r[en] = out[et].trim().slice(0, 200); });
    rlog(r, user.id, "Ingliskeelsed väljad tõlgitud automaatselt");
  } catch (e) { rlog(r, user.id, "Automaattõlge ebaõnnestus – " + e.message); }
}
/* ---------- „Meid usaldavad“: avalehe kliendiloend (haldusest muudetav) ---------- */
const DEFAULT_CLIENTS = ["Elektrilevi", "Merko", "Rimi", "Selver", "Prisma", "Coop", "Bauhaus", "ABB", "Alexela", "Neste", "Viru Keskus", "Elektrum", "Connecto", "Leonhard Weiss", "Enersense"];
function clients() { const v = db.getSetting("clients", null); return Array.isArray(v) ? v : DEFAULT_CLIENTS; }
function saveClients(text) {
  const seen = new Set(), list = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const n = line.replace(/\s+/g, " ").trim().slice(0, 80);
    if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); list.push(n); }
  }
  db.setSetting("clients", list.slice(0, 40));
}
// ühekordne üleviimine: igale avalehe kliendile avaldamata mustand (ainult kliendi nimi), et senised kliendid oleksid referentside tabelis
function seedClientRefs() {
  if (db.getSetting("clientRefsSeeded", false)) return 0;
  const have = new Set(refs().map(r => r.client)), t = today();
  let n = 0;
  db.tx(() => {
    for (const name of clients()) {
      if (have.has(name)) continue;
      saveRef({ id: rid("R"), state: "pm", created: t, by: "admin", client: name, title: "", year: "", tags: [], photos: [], permission: false,
        history: [{ at: t, by: "admin", act: "Mustand loodud avalehe kliendiloendist" }] });
      n++;
    }
    db.setSetting("clientRefsSeeded", true);
  });
  return n;
}
function deleteRef(id) { const r = getRef(id); if (!r) return; r.photos.forEach(removeMedia); db.get().prepare("DELETE FROM refs WHERE id = ?").run(id); }
const usersByRole = role => db.get().prepare("SELECT id FROM users WHERE role = ?").all(role).map(u => u.id);
async function runRefReminders(notify) {
  for (const r of refs()) if (r.state === "mkt" && r.deadline && r.deadline < today())
    await notify(`ref|${r.id}|late|${r.deadline}`, [...usersByRole("lang"), "admin"], `Referents on avaldamata üle tähtaja: „${r.title}“`, `Tähtaeg oli ${r.deadline}.`);
}
function refTasks(user) {
  return refs().filter(r => (user.role === "pm" && r.state === "pm" && r.by === user.id) || (user.role === "sales" && r.state === "sales") || (user.role === "lang" && r.state === "mkt"))
    .map(r => ({ id: r.id, title: r.title, label: "Referents: " + REF_ST[r.state][0] }));
}

module.exports = { GOAL_KEYS, goal, goals, SLOTS, media, getMedia, mediaOk, addMedia, updateMedia, removeMedia, slots, setSlot, slot, mediaPublic,
  DOC_CATS, docs, liveDocs, docLive, getDoc, addDoc, removeDoc,
  SECTORS, REF_CAT, REF_CAT_EN, clients, saveClients, seedClientRefs, SVC_EN, REF_ST, refCat, refCatEn, refs, getRef, publishedRefs, refAct, deleteRef, canRef, canNewRef, runRefReminders, refTasks };
