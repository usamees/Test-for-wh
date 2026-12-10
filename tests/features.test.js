// Prototüübi teise versiooni lisad: inglise keel, kandideerimine, referentsid, dokumendid, pildipank, kasutajad.
const test = require("node:test");
const assert = require("node:assert");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "es-test2-"));
process.env.ADMIN_PASSWORD = "admin-parool-123";
process.env.FORM_RATE_LIMIT = "1000";

const request = require("supertest");
const mailer = require("../site/mailer");
const sent = [];
mailer.setTransport({ async sendMail(m) { sent.push(m); return { messageId: "x" }; } });
const translate = require("../site/translate");

const app = require("../server");
const cms = require("../site/cms");
const library = require("../site/library");
const careers = require("../site/careers");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(12)]);
async function login(user, pw) {
  const agent = request.agent(app);
  const res = await agent.post("/haldus/login").type("form").send({ login: user, password: pw });
  assert.strictEqual(res.status, 303, "login " + user);
  const page = await agent.get("/haldus");
  return { agent, csrf: /name="_csrf" value="([^"]+)"/.exec(page.text)[1] };
}
const pw = id => { cms.setPassword(id, id + "-parool-123"); return login(id, id + "-parool-123"); };

/* ---------- avalikud lehed ---------- */
test("new pages and English pages render", async () => {
  for (const url of ["/padevused", "/ohutus", "/teenused/rikketood", "/teenused/tuulepargid", "/en", "/en/services", "/en/services/mootelabor", "/en/about", "/en/contact", "/en/quote", "/en/quote/elektritood", "/llms.txt"]) {
    const r = await request(app).get(url);
    assert.strictEqual(r.status, 200, url);
  }
  const en = await request(app).get("/en/services/kait-ja-hooldus");
  assert.match(en.text, /<html lang="en">/);
  assert.match(en.text, /Operation and maintenance 24\/7/);
  assert.match(en.text, /hreflang="et" href=|lang="et" hreflang="et"/);
  assert.match((await request(app).get("/sitemap.xml")).text, /\/en\/services\/mootelabor/);
});

test("service page answers the six questions and shows the 24/7 card for fault repair", async () => {
  const r = await request(app).get("/teenused/rikketood");
  assert.match(r.text, /Mis probleemi lahendame\?/);
  assert.match(r.text, /Kes vastutab ja kuidas ühendust võtta\?/);
  assert.match(r.text, /Operatiivtelefon 24\/7/);
  assert.match(r.text, /"@type":"FAQPage"/);
});

/* ---------- päringu uued reeglid ---------- */
test("company name and phone are required for a company client", async () => {
  const data = { svc: "rikketood", answers: { cl_type: "ettevote", rk_now: "plaan", rk_type: "kaabel", loc: "Harjumaa", time: "kohe" },
    contact: { name: "mari maasikas", email: "mari@example.com", phone: "", pref: "email", consent: true }, key: "kcompany1" };
  const bad = await request(app).post("/api/paringud").field("data", JSON.stringify(data));
  assert.strictEqual(bad.status, 422);
  assert.ok(bad.body.errors.c_company);
  assert.ok(bad.body.errors.c_phone);
  data.contact.company = "Firma OÜ"; data.contact.phone = "+372 5555 5555";
  sent.length = 0;
  const ok = await request(app).post("/api/paringud").field("data", JSON.stringify(data));
  assert.strictEqual(ok.status, 201);
  await app.locals.pending;
  const m = sent.find(x => x.subject.startsWith("Uus päring"));
  assert.deepStrictEqual(m.to, ["evgeny@eservice.ee"]); // rikketööd → käiduosakond
  assert.deepStrictEqual(m.cc, ["ahti@eservice.ee"]); // kaabel → mõõtelabor koopiasse
  assert.match(m.text, /Nimi: Mari Maasikas/); // nime suurtähed
  assert.ok((library.goals()["käidupäring"] || 0) >= 1);
});

test("English validation messages", async () => {
  const r = await request(app).post("/api/paringud").field("data", JSON.stringify({ svc: "elektritood", answers: {}, contact: {}, lang: "en" }));
  assert.strictEqual(r.status, 422);
  assert.strictEqual(r.body.errors.c_email, "Enter a valid email address.");
});

/* ---------- kandideerimine ---------- */
test("job ad appears on career page and expires", async () => {
  const { agent, csrf } = await pw("hr");
  const future = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10), past = "2020-01-01";
  assert.strictEqual((await agent.post("/haldus/kuulutused").type("form").send({ _csrf: csrf, title: "Elektrik (Tartu)", location: "Tartu", type: "Täistööaeg", deadline: future, descr: "Kaabeltööd" })).status, 303);
  assert.strictEqual((await agent.post("/haldus/kuulutused").type("form").send({ _csrf: csrf, title: "Vana kuulutus", deadline: past })).status, 303);
  const page = await request(app).get("/karjaar");
  assert.match(page.text, /Elektrik \(Tartu\)/);
  assert.doesNotMatch(page.text, /Vana kuulutus/);
  assert.match(page.text, /"@type":"JobPosting"/);
});

/** PNG antud mõõtudega (ainult päis; mõõtude kontrolliks piisab). */
const pngOf = (w, h) => { const b = Buffer.from(PNG); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
test("job ad image: size hint, minimum size, public only while active, removal", async () => {
  const { agent, csrf } = await pw("hr");
  const form = (await agent.get("/haldus/kuulutused")).text;
  assert.match(form, /enctype="multipart\/form-data"/);
  assert.match(form, /1200 × 800 px/);
  assert.match(form, /240 × 160 px/);
  assert.match(form, /800 × 1200 px/);
  assert.match(form, /name="orient" value="v"/);
  const future = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const small = await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("title", "Pildiga kuulutus").field("deadline", future).attach("image", pngOf(300, 200), "pisike.png");
  assert.strictEqual(small.status, 422);
  assert.match(small.text, /liiga väike \(300 × 200 px\)/);
  const noCsrf = await agent.post("/haldus/kuulutused").field("title", "X").field("deadline", future).attach("image", pngOf(1200, 800), "a.png");
  assert.strictEqual(noCsrf.status, 403);
  const ok = await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("title", "Pildiga kuulutus").field("deadline", future).attach("image", pngOf(1200, 800), "pilt.png");
  assert.strictEqual(ok.status, 303);
  const j = careers.jobs().find(x => x.title === "Pildiga kuulutus");
  assert.ok(j.image);
  const page = await request(app).get("/karjaar");
  assert.match(page.text, new RegExp(`src="/failid/kuulutus/${j.id}"`));
  const img = await request(app).get(`/failid/kuulutus/${j.id}`);
  assert.strictEqual(img.status, 200);
  assert.match(img.headers["content-type"], /image\/png/);
  assert.strictEqual((await agent.get(`/haldus/failid/kuulutus/${j.id}`)).status, 200);
  assert.strictEqual((await request(app).get(`/haldus/failid/kuulutus/${j.id}`)).status, 303);
  // aegunud kuulutuse pilt pole avalik
  assert.strictEqual((await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("id", j.id).field("title", j.title).field("deadline", "2020-01-01")).status, 303);
  assert.strictEqual((await request(app).get(`/failid/kuulutus/${j.id}`)).status, 404);
  assert.ok(careers.getJob(j.id).image, "pilt jääb muutmisel alles");
  const file = careers.jobImagePath(careers.getJob(j.id));
  assert.ok(fs.existsSync(file));
  assert.strictEqual((await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("id", j.id).field("title", j.title).field("deadline", future).field("delimage", "1")).status, 303);
  assert.strictEqual(careers.getJob(j.id).image, null);
  assert.ok(!fs.existsSync(file));
  // püstine: miinimum on 400 × 600 ja karjäärilehel on püstine kaader
  const wide = await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("id", j.id).field("title", j.title).field("deadline", future).field("orient", "v").attach("image", pngOf(600, 400), "lai.png");
  assert.strictEqual(wide.status, 422);
  assert.match(wide.text, /Püstine pilt peab olema vähemalt 400 × 600 px/);
  assert.strictEqual((await agent.post("/haldus/kuulutused").field("_csrf", csrf).field("id", j.id).field("title", j.title).field("deadline", future).field("orient", "v").attach("image", pngOf(800, 1200), "pysti.png")).status, 303);
  assert.strictEqual(careers.getJob(j.id).img_orient, "v");
  assert.match((await request(app).get("/karjaar")).text, new RegExp(`class="jimg v" src="/failid/kuulutus/${j.id}" alt="" width="800" height="1200"`));
});

test("image size is read from JPEG, PNG and WebP headers", () => {
  const files = require("../site/files");
  const at = (b, name) => files.imageSize({ buffer: b, originalname: name });
  assert.deepStrictEqual(at(pngOf(1200, 800), "a.png"), { w: 1200, h: 800 });
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x03, 0x20, 0x04, 0xb0, 3, 0, 0, 0]);
  assert.deepStrictEqual(at(jpg, "a.jpg"), { w: 1200, h: 800 });
  const webp = Buffer.alloc(30); webp.write("RIFF", 0); webp.write("WEBP", 8); webp.write("VP8X", 12); webp.writeUIntLE(1199, 24, 3); webp.writeUIntLE(799, 27, 3);
  assert.deepStrictEqual(at(webp, "a.webp"), { w: 1200, h: 800 });
  assert.strictEqual(at(Buffer.from("tere"), "a.png"), null);
});

test("application with CV is stored and sent to HR; missing CV is rejected", async () => {
  const data = { name: "jaan tamm", email: "jaan@example.com", phone: "+372 5111 2222", role: "Elektrik", consent: true, keep: false, key: "aapp00001" };
  const noCv = await request(app).post("/api/kandideerimised").field("data", JSON.stringify(data));
  assert.strictEqual(noCv.status, 422);
  assert.ok(noCv.body.errors.ap_files);
  sent.length = 0;
  const ok = await request(app).post("/api/kandideerimised").field("data", JSON.stringify(data)).attach("files", Buffer.from("%PDF-1.4"), "cv.pdf").attach("video", MP4, "tutvustus.mp4");
  assert.strictEqual(ok.status, 201);
  await app.locals.pending;
  const m = sent.find(x => x.subject.startsWith("Kandideerimine " + ok.body.id));
  assert.deepStrictEqual(m.to, ["cv@eservice.ee"]);
  assert.strictEqual(m.attachments[0].filename, "cv.pdf");
  const a = careers.get(ok.body.id);
  assert.strictEqual(a.name, "Jaan Tamm");
  assert.strictEqual(a.files.length, 2);
  // ainult personal ja admin näevad kandideerimisi
  const { agent } = await pw("vaido");
  assert.strictEqual((await agent.get("/haldus/kandideerimised")).status, 403);
});

test("applications without consent are purged after the retention period", () => {
  const { record } = careers.create({ name: "Vana", email: "v@example.com", phone: "+3725", role: "Elektrik", keep: false }, [], [], null);
  require("../site/db").get().prepare("UPDATE applications SET created_at = '2020-01-01T00:00:00Z' WHERE id = ?").run(record.id);
  careers.purgeOld(6, 24);
  assert.strictEqual(careers.get(record.id), null);
});

/* ---------- referentsid ---------- */
test("reference workflow: project manager → sales → marketing → public", async () => {
  const pm = await pw("pavel");
  const created = await pm.agent.post("/haldus/referentsid").field("_csrf", pm.csrf).field("action", "save")
    .field("service", "paikesejaamad").field("sector", "Kaubandus").field("title", "Katusejaam laohoonel").field("client", "Coop").field("year", "2026")
    .field("task", "Vähendada elektrikulu").field("solution", "Paigaldasime 200 kW jaama").attach("photos", PNG, "foto.png");
  assert.strictEqual(created.status, 303);
  const id = /ava=([\w]+)/.exec(created.headers.location)[1];
  // aasta pole kohustuslik
  const noYear = await pm.agent.post("/haldus/referentsid").field("_csrf", pm.csrf).field("action", "save").field("title", "Aastata objekt").field("client", "Rimi").field("year", "");
  assert.strictEqual(noYear.status, 303);
  assert.strictEqual((await pm.agent.post(`/haldus/referentsid/${id}`).field("_csrf", pm.csrf).field("action", "toSales")).status, 303);
  // projektijuht ei saa enam muuta
  assert.strictEqual((await pm.agent.post(`/haldus/referentsid/${id}`).field("_csrf", pm.csrf).field("action", "save")).status, 422);
  assert.doesNotMatch((await request(app).get("/tehtud-tood")).text, /Katusejaam laohoonel/);

  const sales = await pw("madis");
  const noPerm = await sales.agent.post(`/haldus/referentsid/${id}`).field("_csrf", sales.csrf).field("action", "toMkt").field("permission", "0");
  assert.strictEqual(noPerm.status, 422);
  assert.strictEqual((await sales.agent.post(`/haldus/referentsid/${id}`).field("_csrf", sales.csrf).field("action", "toMkt").field("permission", "0").field("permission", "1").field("quote", "Hea töö")).status, 303);

  const mkt = await pw("keel");
  translate.setTranslator(async obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, "EN: " + v])));
  assert.strictEqual((await mkt.agent.post(`/haldus/referentsid/${id}`).field("_csrf", mkt.csrf).field("action", "publish")).status, 303);
  translate.setTranslator(null);
  // avalehe kliendikaart: eesti lehel eesti, inglise lehel inglise keeles
  const card = async url => JSON.parse(/id="es-clients">([\s\S]*?)<\/script>/.exec((await request(app).get(url)).text)[1]).find(c => c.name === "Coop").top;
  const et = await card("/"), en = await card("/en");
  assert.deepStrictEqual([et.figText, et.cat, et.tags[0]], ["Katusejaam laohoonel", "Päikeseenergia", "Päikesejaamad"]);
  assert.deepStrictEqual([en.figText, en.cat, en.tags[0], en.et], ["EN: Katusejaam laohoonel", "Solar energy", "Solar power plants", false]);
  const list = await request(app).get("/tehtud-tood?teenus=paikesejaamad");
  assert.match(list.text, /Katusejaam laohoonel/);
  const detail = await request(app).get(`/tehtud-tood/${id}`);
  assert.match(detail.text, /Hea töö/);
  const photo = /\/failid\/pilt\/(M[0-9a-f]+)/.exec(detail.text)[1];
  assert.strictEqual((await request(app).get(`/failid/pilt/${photo}`)).status, 200); // avaldatud referentsi foto
  assert.match((await request(app).get("/teenused/paikesejaamad")).text, /Millised tööd seda tõestavad\?/);
});

test("homepage clients are moved once into the references table as unpublished drafts", async () => {
  const drafts = library.refs().filter(r => r.state === "pm" && r.by === "admin" && !r.title);
  assert.deepStrictEqual(drafts.map(r => r.client).sort(), [...library.clients()].sort());
  assert.strictEqual(library.seedClientRefs(), 0); // ainult üks kord
  assert.doesNotMatch((await request(app).get("/tehtud-tood")).text, /Viru Keskus/);
  const pm = await pw("pavel"), id = drafts.find(r => r.client === "Rimi").id;
  assert.match((await pm.agent.get(`/haldus/referentsid?ava=${id}`)).text, /value="Rimi"/);
});

test("homepage client list is edited in admin (Referentsid)", async () => {
  const admin = await login("admin", "admin-parool-123");
  assert.match((await admin.agent.get("/haldus/referentsid")).text, /Avalehe kliendid/);
  assert.strictEqual((await admin.agent.post("/haldus/kliendid").type("form").send({ _csrf: admin.csrf, clients: "Uus Klient OÜ\n\nCoop\ncoop\n<b>X</b>" })).status, 303);
  assert.deepStrictEqual(library.clients(), ["Uus Klient OÜ", "Coop", "<b>X</b>"]);
  const home = (await request(app).get("/en")).text;
  assert.match(home, /data-cl="0"[^>]*>Uus Klient OÜ</);
  assert.match(home, /&lt;b&gt;X&lt;\/b&gt;/);
  assert.strictEqual((await admin.agent.post("/haldus/kliendid").type("form").send({ clients: "Häkker" })).status, 403); // CSRF
  const sales = await pw("madis");
  assert.strictEqual((await sales.agent.post("/haldus/kliendid").type("form").send({ _csrf: sales.csrf, clients: "Häkker" })).status, 403);
  assert.ok(!library.clients().includes("Häkker"));
});

/* ---------- dokumendid ja pildipank ---------- */
test("documents: public while valid, hidden when expired", async () => {
  const mkt = await pw("keel");
  await mkt.agent.post("/haldus/dokumendid").field("_csrf", mkt.csrf).field("title", "Akrediteerimistunnistus L121").field("cat", "padevused").attach("file", Buffer.from("%PDF-1.4"), "l121.pdf");
  await mkt.agent.post("/haldus/dokumendid").field("_csrf", mkt.csrf).field("title", "Aegunud sertifikaat").field("cat", "padevused").field("validUntil", "2020-01-01").attach("file", Buffer.from("%PDF-1.4"), "old.pdf");
  const page = await request(app).get("/padevused");
  assert.match(page.text, /Akrediteerimistunnistus L121/);
  assert.doesNotMatch(page.text, /Aegunud sertifikaat/);
  const id = /\/failid\/dokument\/(D[0-9a-f]+)/.exec(page.text)[1];
  assert.strictEqual((await request(app).get(`/failid/dokument/${id}`)).status, 200);
  const old = library.docs().find(d => d.title === "Aegunud sertifikaat");
  assert.strictEqual((await request(app).get(`/failid/dokument/${old.id}`)).status, 404);
});

test("media bank: image goes public only with rights, consent and alt text", async () => {
  const { agent, csrf } = await login("admin", "admin-parool-123");
  await agent.post("/haldus/pildipank").field("_csrf", csrf).attach("images", PNG, "hero.png");
  const m = library.media().find(x => x.orig_name === "hero.png");
  assert.strictEqual((await request(app).get(`/failid/pilt/${m.id}`)).status, 404);
  await agent.post("/haldus/pildipank/kohad").type("form").send({ _csrf: csrf, slot_hero: m.id });
  assert.doesNotMatch((await request(app).get("/")).text, new RegExp(m.id)); // ei sobi veel
  await agent.post(`/haldus/pildipank/${m.id}`).type("form").send({ _csrf: csrf, action: "save", alt: "Elektrik alajaamas", rights: "1", consent: "1" });
  await agent.post("/haldus/pildipank/kohad").type("form").send({ _csrf: csrf, slot_hero: m.id });
  assert.match((await request(app).get("/")).text, new RegExp(`/failid/pilt/${m.id}`));
  assert.strictEqual((await request(app).get(`/failid/pilt/${m.id}`)).status, 200);
});

test("multipart POST to a non-upload admin route is refused (CSRF)", async () => {
  const { agent } = await login("admin", "admin-parool-123");
  const m = library.media()[0];
  const r = await agent.post(`/haldus/pildipank/${m.id}`).field("action", "delete");
  assert.strictEqual(r.status, 403);
  assert.ok(library.getMedia(m.id));
});

/* ---------- omanikud ja kasutajad ---------- */
test("admin adds and removes users; owners cannot be removed", async () => {
  const { agent, csrf } = await login("admin", "admin-parool-123");
  assert.strictEqual((await agent.post("/haldus/kasutajad").type("form").send({ _csrf: csrf, id: "uus.omanik", name: "uus omanik", role: "owner", email: "uus@eservice.ee", password: "uus-parool-123" })).status, 303);
  assert.strictEqual(cms.getUser("uus.omanik").name, "Uus Omanik");
  await login("uus.omanik", "uus-parool-123");
  sent.length = 0;
  await agent.post("/haldus/omanikud").type("form").send({ _csrf: csrf, own_autolaadijad: "uus.omanik", int_autolaadijad: "6" });
  assert.strictEqual(cms.svc("autolaadijad").owner, "uus.omanik");
  assert.ok(sent.some(m => m.to.includes("uus@eservice.ee") && /omanikuks/.test(m.subject)));
  assert.strictEqual((await agent.post("/haldus/kasutajad/uus.omanik/eemalda").type("form").send({ _csrf: csrf })).status, 422);
  await agent.post("/haldus/omanikud").type("form").send({ _csrf: csrf, own_autolaadijad: "", int_autolaadijad: "6" });
  assert.strictEqual((await agent.post("/haldus/kasutajad/uus.omanik/eemalda").type("form").send({ _csrf: csrf })).status, 303);
  assert.strictEqual(cms.getUser("uus.omanik"), null);
});

/* ---------- ingliskeelne tõlge ---------- */
test("publishing Estonian changes marks English for review and machine-translates changed fields", async () => {
  translate.setTranslator(async obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === "string" ? "EN: " + v : v])));
  const owner = await pw("ahti");
  await owner.agent.post("/haldus/teenused/mootelabor").type("form").send({ _csrf: owner.csrf, action: "startEdit" });
  const d = cms.svc("mootelabor").draft;
  const form = { _csrf: owner.csrf, action: "submit", ed_name: d.name, ed_lead: "Uus juhtlõik mõõtelaborile.", ed_problem: d.problem, ed_note: "", ed_notIncluded: "", ed_duration: "Tavaliselt 1–2 nädalat",
    ed_forWho: d.forWho.join("\n"), ed_includes: d.includes.join("\n"), ed_order: d.order.map(x => x.join(" | ")).join("\n"), ed_facts: d.facts.map(x => x.slice(1).join(" | ")).join("\n"),
    rel: d.related.map(x => x[0]), ...Object.fromEntries(d.related.map(x => ["relwhy_" + x[0], x[1]])), ed_c_name: d.contact.name, ed_c_role: d.contact.role, ed_c_email: d.contact.email, ed_c_phone: d.contact.phone };
  assert.strictEqual((await owner.agent.post("/haldus/teenused/mootelabor").type("form").send(form)).status, 303);
  const mkt = await pw("keel");
  assert.strictEqual((await mkt.agent.post("/haldus/teenused/mootelabor").type("form").send({ ...form, _csrf: mkt.csrf, action: "publish" })).status, 303);
  await cms.pendingEn();
  const en = cms.svc("mootelabor").en;
  assert.strictEqual(en.work.lead, "EN: Uus juhtlõik mõõtelaborile.");
  assert.strictEqual(en.state, "review");
  // avalik EN-leht näitab veel eelmist tõlget, kuni turundus avaldab
  assert.doesNotMatch((await request(app).get("/en/services/mootelabor")).text, /EN: Uus juhtlõik/);
  assert.strictEqual((await mkt.agent.post("/haldus/teenused/mootelabor/en").type("form").send({ _csrf: mkt.csrf, action: "pub" })).status, 303);
  assert.match((await request(app).get("/en/services/mootelabor")).text, /EN: Uus juhtlõik/);
  translate.setTranslator(null);
});

test("in the admin area, links to the public site open in a new tab", async () => {
  const { agent } = await login("admin", "admin-parool-123");
  const page = (await agent.get("/haldus")).text;
  assert.match(page, /<a class="logo" href="\/" target="_blank" rel="noopener"/);
  assert.match(page, /<a href="\/teenused" target="_blank" rel="noopener"/);
  assert.match(page, /<a href="\/haldus\/paringud"(?![^>]*target)/); // halduse sisemised lingid jäävad samasse vahekaarti
  assert.doesNotMatch((await request(app).get("/")).text, /target="_blank" rel="noopener"[^>]*>Teenused</); // avalikul lehel muutust pole
});
