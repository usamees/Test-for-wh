// Turvaparandused: IP-piirang proksi taga, Host-päis, failide sisu kontroll, viirusekontroll,
// e-kirja manused, sessioonide tühistamine parooli muutmisel, esmase parooli fail, EN masintõlke kuju.
const test = require("node:test");
const assert = require("node:assert");
const os = require("node:os");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "es-test-sec-"));
process.env.ADMIN_PASSWORD = "admin-parool-123";
process.env.FORM_RATE_LIMIT = "1000";
process.env.TRUST_PROXY = "true";
delete process.env.PUBLIC_URL;

const request = require("supertest");
const mailer = require("../site/mailer");
const sent = [];
mailer.setTransport({ async sendMail(m) { sent.push(m); return { messageId: "x" }; } });

const app = require("../server");
const cms = require("../site/cms");
const db = require("../site/db");
const files = require("../site/files");
const antivirus = require("../site/antivirus");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const DOCX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(30)]);
const inquiry = (over = {}) => ({
  svc: "elektritood",
  answers: { cl_type: "eraisik", el_type: "sise", el_building: "eramu", el_stage: "uus", el_project: "ei", loc: "Harjumaa", time: "kohe", desc: "Uus maja" },
  contact: { name: "Mari Maasikas", email: "mari@example.com", phone: "+372 5555 5555", pref: "email", consent: true },
  from: "test", ms: 5000, key: "ksec" + Math.random().toString(36).slice(2, 10), ...over
});
async function login(user, pw) {
  const agent = request.agent(app);
  const res = await agent.post("/haldus/login").type("form").send({ login: user, password: pw });
  assert.strictEqual(res.status, 303, "login " + user);
  const page = await agent.get("/haldus");
  return { agent, csrf: /name="_csrf" value="([^"]+)"/.exec(page.text)[1] };
}

/* ---------- proksi ja IP-piirangud ---------- */
test("TRUST_PROXY=true trusts one proxy hop, not every X-Forwarded-For entry", () => {
  const t = app.trustProxySetting;
  assert.strictEqual(t("true"), 1);
  assert.strictEqual(t("2"), 2);
  assert.strictEqual(t(""), false);
  assert.deepStrictEqual(t("127.0.0.1, 10.0.0.0/8"), ["127.0.0.1", "10.0.0.0/8"]);
  assert.strictEqual(app.get("trust proxy"), 1);
});

test("login attempts are limited per account even when the IP keeps changing", async () => {
  cms.saveUser({ id: "sihtmark", name: "Siht Märk", role: "pm", email: "siht@example.com" });
  cms.setPassword("sihtmark", "oige-parool-123");
  let last;
  for (let i = 0; i < 31; i++) {
    // vahelduvad tunnus ja e-post: mõlemad loetakse sama kasutaja katseteks
    last = await request(app).post("/haldus/login").set("X-Forwarded-For", `10.1.${i}.1`).type("form").send({ login: i % 2 ? "sihtmark" : "SIHT@example.com", password: "vale" + i });
  }
  assert.strictEqual(last.status, 429);
  // õige parool ka lukus olles ei aita (kuni aken möödub)
  const ok = await request(app).post("/haldus/login").set("X-Forwarded-For", "10.9.9.9").type("form").send({ login: "sihtmark", password: "oige-parool-123" });
  assert.strictEqual(ok.status, 429);
  // teised kasutajad saavad sisse
  await login("admin", "admin-parool-123");
});

/* ---------- Host-päis ---------- */
test("a forged Host header does not reach sitemap or robots.txt", async () => {
  const evil = await request(app).get("/sitemap.xml").set("Host", "evil.example\"><x>");
  assert.doesNotMatch(evil.text, /evil|<x>/);
  assert.match(evil.text, /<loc>http:\/\/localhost\/<\/loc>/);
  const robots = await request(app).get("/robots.txt").set("Host", "ründaja.example");
  assert.match(robots.text, /Sitemap: http:\/\/localhost\/sitemap.xml/);
  const good = await request(app).get("/robots.txt").set("Host", "www.eservice.ee");
  assert.match(good.text, /Sitemap: http:\/\/www.eservice.ee\/sitemap.xml/);
  process.env.ALLOWED_HOSTS = "www.eservice.ee";
  const notListed = await request(app).get("/robots.txt").set("Host", "muu.example");
  assert.match(notListed.text, /Sitemap: http:\/\/localhost\//);
  delete process.env.ALLOWED_HOSTS;
});

/* ---------- failide sisu ---------- */
test("file content must match its extension (public form)", async () => {
  const exe = await request(app).post("/api/paringud").field("data", JSON.stringify(inquiry())).attach("files", Buffer.from("MZ\x90\x00binary"), "hinnapakkumine.pdf");
  assert.strictEqual(exe.status, 422);
  assert.match(exe.body.error, /sisu ei vasta/);
  const html = await request(app).post("/api/kandideerimised")
    .field("data", JSON.stringify({ name: "jaan tamm", email: "jaan@example.com", phone: "+372 5111 2222", role: "Elektrik", consent: true }))
    .attach("files", Buffer.from("<html><script>alert(1)</script>"), "cv.jpg");
  assert.strictEqual(html.status, 422);
});

test("media bank rejects disguised files and serves images with the type from the extension", async () => {
  const { agent, csrf } = await login("admin", "admin-parool-123");
  const bad = await agent.post("/haldus/pildipank").field("_csrf", csrf).attach("images", Buffer.from("<svg onload=alert(1)>"), "pilt.png");
  assert.strictEqual(bad.status, 422);
  assert.match(bad.text, /sisu ei vasta/);
  const ok = await agent.post("/haldus/pildipank").field("_csrf", csrf).attach("images", PNG, "pilt.png", { contentType: "text/html" });
  assert.strictEqual(ok.status, 303);
  const m = db.get().prepare("SELECT * FROM media ORDER BY at DESC").get();
  assert.strictEqual(m.mime, "image/png");
  // ka vana kirje kliendi antud MIME-ga serveeritakse laiendi järgi
  db.get().prepare("UPDATE media SET mime = 'text/html', alt = 'x', rights = 1, consent = 1 WHERE id = ?").run(m.id);
  for (const url of [`/failid/pilt/${m.id}`, `/haldus/failid/pilt/${m.id}`]) {
    const r = await (url.startsWith("/haldus") ? agent : request(app)).get(url);
    assert.strictEqual(r.status, 200, url);
    assert.match(r.headers["content-type"], /^image\/png/, url);
  }
});

/* ---------- viirusekontroll ---------- */
test("infected files are rejected and an unreachable scanner fails closed", async () => {
  antivirus.setScanner(async () => ({ infected: true, name: "Eicar-Test-Signature" }));
  const inf = await request(app).post("/api/paringud").field("data", JSON.stringify(inquiry())).attach("files", Buffer.from("%PDF-1.4"), "a.pdf");
  assert.strictEqual(inf.status, 422);
  assert.match(inf.body.error, /viirusekontrolli/);
  antivirus.setScanner(async () => { throw new Error("maas"); });
  const down = await request(app).post("/api/paringud").field("data", JSON.stringify(inquiry())).attach("files", Buffer.from("%PDF-1.4"), "a.pdf");
  assert.strictEqual(down.status, 503);
  antivirus.setScanner(async () => ({ infected: false }));
  const clean = await request(app).post("/api/paringud").field("data", JSON.stringify(inquiry())).attach("files", Buffer.from("%PDF-1.4"), "a.pdf");
  assert.strictEqual(clean.status, 201);
  antivirus.setScanner(null);
});

test("clamd INSTREAM protocol: streams the file and reads the verdict", async () => {
  let got = Buffer.alloc(0);
  const server = net.createServer(sock => {
    sock.on("data", d => {
      got = Buffer.concat([got, d]);
      if (got.subarray(-4).equals(Buffer.alloc(4))) sock.end(got.includes(Buffer.from("EICAR")) ? "stream: Eicar-Signature FOUND\0" : "stream: OK\0");
    });
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  process.env.CLAMAV_HOST = "127.0.0.1"; process.env.CLAMAV_PORT = String(server.address().port);
  try {
    const f = path.join(process.env.DATA_DIR, "eicar.txt");
    fs.writeFileSync(f, "X5O!P%@AP EICAR test");
    assert.deepStrictEqual(await antivirus.scanFile(f), { infected: true, name: "Eicar-Signature" });
    assert.ok(got.subarray(0, 10).equals(Buffer.from("zINSTREAM\0")));
    got = Buffer.alloc(0);
    fs.writeFileSync(f, "puhas");
    assert.deepStrictEqual(await antivirus.scanFile(f), { infected: false });
  } finally {
    delete process.env.CLAMAV_HOST; delete process.env.CLAMAV_PORT;
    server.close();
  }
});

/* ---------- e-kirja manused ---------- */
test("office and zip files are not attached to staff e-mail but listed with a link", async () => {
  sent.length = 0;
  const r = await request(app).post("/api/paringud").field("data", JSON.stringify(inquiry()))
    .attach("files", Buffer.from("%PDF-1.4"), "joonis.pdf").attach("files", DOCX, "kirjeldus.docx");
  assert.strictEqual(r.status, 201);
  await app.locals.pending;
  const m = sent.find(x => x.subject.includes(r.body.id));
  assert.deepStrictEqual(m.attachments.map(a => a.filename), ["joonis.pdf"]);
  assert.match(m.text, /turvakaalutlustel kirjale ei lisatud.*kirjeldus\.docx/);
  assert.ok(files.mailAttachable("x.pdf") && !files.mailAttachable("x.zip"));
  process.env.MAIL_ATTACH_EXT = "all";
  assert.ok(files.mailAttachable("x.zip"));
  delete process.env.MAIL_ATTACH_EXT;
});

/* ---------- sessioonid ja paroolid ---------- */
test("changing the password logs out other sessions but keeps the current one", async () => {
  cms.saveUser({ id: "kasutaja2", name: "Kasutaja Kaks", role: "pm", email: "" });
  cms.setPassword("kasutaja2", "esimene-parool-1");
  const a = await login("kasutaja2", "esimene-parool-1"), b = await login("kasutaja2", "esimene-parool-1");
  const ch = await a.agent.post("/haldus/parool").type("form").send({ _csrf: a.csrf, old: "esimene-parool-1", new: "teine-parool-22" });
  assert.match(ch.text, /Parool on muudetud/);
  assert.strictEqual((await a.agent.get("/haldus")).status, 200);
  const other = await b.agent.get("/haldus");
  assert.strictEqual(other.status, 303);
  assert.match(other.headers.location, /\/haldus\/login/);
});

test("admin setting a user's password revokes that user's sessions", async () => {
  cms.saveUser({ id: "kasutaja3", name: "Kasutaja Kolm", role: "pm", email: "" });
  cms.setPassword("kasutaja3", "esimene-parool-1");
  const u = await login("kasutaja3", "esimene-parool-1");
  const adm = await login("admin", "admin-parool-123");
  const r = await adm.agent.post("/haldus/kasutajad").type("form").send({ _csrf: adm.csrf, id: "kasutaja3", name: "Kasutaja Kolm", role: "pm", email: "", password: "uus-parool-333" });
  assert.strictEqual(r.status, 303);
  assert.strictEqual((await u.agent.get("/haldus")).status, 303);
  assert.strictEqual((await adm.agent.get("/haldus")).status, 200);
});

test("generated admin password goes to a private file, removed after the password change", () => {
  const p = cms.writeInitialPasswordFile("ajutine-parool");
  assert.match(fs.readFileSync(p, "utf8"), /ajutine-parool/);
  if (process.platform !== "win32") assert.strictEqual(fs.statSync(p).mode & 0o777, 0o600);
  cms.removeInitialPasswordFile();
  assert.ok(!fs.existsSync(p));
});
