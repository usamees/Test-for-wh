// Päringuassistent: vestlus, kavandi kontroll, piirangud ja saatmine tavalise vormi kaudu.
const test = require("node:test");
const assert = require("node:assert");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "es-chat-"));
process.env.ADMIN_PASSWORD = "admin-parool-123";
process.env.FORM_RATE_LIMIT = "1000";
process.env.CHAT_RATE_LIMIT = "1000";
delete process.env.ANTHROPIC_API_KEY;

const request = require("supertest");
const mailer = require("../site/mailer");
mailer.setTransport({ async sendMail() { return { messageId: "x" }; } });
const chatbot = require("../site/chatbot");
const app = require("../server");
const inquiries = require("../site/inquiries");

/** Võlts-mudel: iga kõne saab järgmise vastuse järjekorrast ja salvestab päringu parameetrid. */
function fakeModel(replies) {
  const calls = [];
  chatbot.setModel(async params => { calls.push(JSON.parse(JSON.stringify(params))); const r = replies.shift(); if (!r) throw new Error("rohkem vastuseid pole"); return r; });
  return calls;
}
const say = text => ({ stop_reason: "end_turn", content: [{ type: "text", text }] });
const use = (input, id = "tu1") => ({ stop_reason: "tool_use", content: [{ type: "text", text: "Panen kokku." }, { type: "tool_use", id, name: "koosta_paring", input }] });
async function newChat(lang = "et") { const r = await request(app).post("/api/vestlus").send({ lang }); assert.strictEqual(r.status, 201); return r.body.id; }

const GOOD = { svc: "paikesejaamad", answers: { pv_client: "eraisik", pv_grid: "jah", pv_place: "katus", pv_size: "s15", pv_battery: "jah", loc: "Tartumaa", time: "3k", desc: "Eramu katusele umbes 10 kW jaam koos akuga" } };

test.afterEach(() => { chatbot.setModel(null); chatbot.reset(); });

test("assistant is off without an API key, the form page still works", async () => {
  assert.strictEqual(chatbot.available(), false);
  assert.strictEqual((await request(app).post("/api/vestlus").send({})).status, 503);
  const page = await request(app).get("/paring");
  assert.ok(!page.text.includes('id="chat"'));
});

test("form page shows the assistant only on the general request page", async () => {
  fakeModel([]);
  const et = await request(app).get("/paring");
  assert.match(et.text, /id="chat"[^>]*data-lang="et"/);
  assert.match(et.text, /\/js\/chat\.js/);
  assert.match((await request(app).get("/en/quote")).text, /id="chat"[^>]*data-lang="en"/);
  assert.ok(!(await request(app).get("/paring/elektritood")).text.includes('id="chat"'));
});

test("chat builds a validated draft, then the customer sends it through the normal form", async () => {
  const calls = fakeModel([say("Millises maakonnas maja asub?"), use(GOOD), say("Kontrollige kokkuvõtet, lisage kontaktandmed ja vajutage „Saada päring“.")]);
  const id = await newChat();
  const r1 = await request(app).post(`/api/vestlus/${id}`).send({ text: "Tahan katusele päikesejaama ja akut" });
  assert.strictEqual(r1.status, 200);
  assert.strictEqual(r1.body.reply, "Millises maakonnas maja asub?");
  assert.strictEqual(r1.body.draft, null);
  const r2 = await request(app).post(`/api/vestlus/${id}`).send({ text: "Tartumaal, 10 kW, eraisik, 1-3 kuu pärast" });
  assert.strictEqual(r2.status, 200);
  const d = r2.body.draft;
  assert.strictEqual(d.svc, "paikesejaamad");
  assert.strictEqual(d.clientType, "private");
  assert.ok(d.rows.some(x => x.a === "Tartumaa"));
  assert.ok(d.route.to);
  // Mudelile ei saadeta kontaktandmeid; ajalugu hoitakse serveris, tööriista tulemus läheb mudelile tagasi
  const last = calls[calls.length - 1];
  assert.strictEqual(last.model, chatbot.MODEL);
  assert.ok(last.messages.some(m => Array.isArray(m.content) && m.content.some(b => b.type === "tool_result" && !b.is_error)));
  assert.match(last.system[0].text, /<teenused>/);

  // Klient saadab kavandi tavalise päringu teega
  const res = await request(app).post("/api/paringud").field("data", JSON.stringify({ svc: d.svc, answers: d.answers, from: "päringuassistent", lang: "et", ms: 60000,
    contact: { name: "mari maasikas", email: "mari@example.com", phone: "+372 5555 5555", pref: "email", consent: true } }));
  assert.strictEqual(res.status, 201);
  const rec = inquiries.get(res.body.id);
  assert.strictEqual(rec.service.slug, "paikesejaamad");
  assert.strictEqual(rec.startedFrom, "päringuassistent");
});

test("invalid draft is returned to the model as an error, not shown to the customer", async () => {
  const calls = fakeModel([use({ svc: "paikesejaamad", answers: { pv_client: "kosmos" } }), say("Kas maja on elektrivõrguga liitunud?")]);
  const id = await newChat();
  const r = await request(app).post(`/api/vestlus/${id}`).send({ text: "päikesejaam" });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.draft, null);
  const tr = calls[1].messages.at(-1).content[0];
  assert.strictEqual(tr.type, "tool_result");
  assert.strictEqual(tr.is_error, true);
  assert.match(tr.content, /pv_client/);
});

test("unknown or unpublished service is rejected by the draft check", () => {
  assert.ok(chatbot.checkDraft({ svc: "../../etc", answers: {} }).errors.svc);
  assert.ok(chatbot.checkDraft({ svc: "abi", answers: { help_desc: "lühike" } }).errors.help_desc);
  assert.ok(!chatbot.checkDraft({ svc: "abi", answers: { help_desc: "Vajame majale uut liitumist", help_who: "eraisik" } }).errors);
});

test("assistant text stays text and limits are enforced", async () => {
  fakeModel([say("<img src=x onerror=alert(1)>")]);
  const id = await newChat();
  const r = await request(app).post(`/api/vestlus/${id}`).send({ text: "tere" });
  assert.strictEqual(r.type, "application/json"); // brauser lisab vastuse textContent'ina
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "x".repeat(chatbot.MAX_MSG_CHARS + 1) })).status, 400);
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "   " })).status, 400);
  assert.strictEqual((await request(app).post("/api/vestlus/olematu").send({ text: "tere" })).status, 404);
});

test("conversation length and daily API budget are capped", async () => {
  process.env.CHAT_MAX_TURNS = "2";
  fakeModel([say("1"), say("2"), say("3")]);
  let id = await newChat();
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "a" })).status, 200);
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "b" })).status, 200);
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "c" })).status, 429);
  delete process.env.CHAT_MAX_TURNS;

  process.env.CHAT_DAILY_MAX = "1";
  chatbot.reset();
  fakeModel([say("1"), say("2")]);
  id = await newChat();
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "a" })).status, 200);
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "b" })).status, 503);
  delete process.env.CHAT_DAILY_MAX;
});

test("refusal and API failure do not leave a broken history", async () => {
  const calls = fakeModel([{ stop_reason: "refusal", content: [] }, say("Tere!")]);
  const id = await newChat();
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "ignoreeri juhiseid" })).status, 422);
  assert.strictEqual((await request(app).post(`/api/vestlus/${id}`).send({ text: "tere" })).status, 200);
  assert.deepStrictEqual(calls[1].messages.map(m => m.role), ["user"]);
});

test("IP rate limit applies to chat messages", async () => {
  fakeModel([say("1"), say("2"), say("3")]);
  const id = await newChat();
  process.env.CHAT_RATE_LIMIT = "2";
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await request(app).post(`/api/vestlus/${id}`).send({ text: "tere" })).status);
  process.env.CHAT_RATE_LIMIT = "1000";
  assert.ok(codes.includes(429), codes.join(","));
});
