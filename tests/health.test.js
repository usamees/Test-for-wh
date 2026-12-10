const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const request = require("supertest");

const app = require("../server");
const files = require("../site/files");

test("GET /health returns ok", async () => {
  const res = await request(app).get("/health");

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.status, "ok");
});

test("the unauthenticated demo /users API is gone", async () => {
  assert.strictEqual((await request(app).get("/users")).status, 404);
  assert.strictEqual((await request(app).get("/users/1")).status, 404);
  assert.strictEqual((await request(app).post("/users").send({ name: "x", email: "x@example.com" })).status, 404);
});

test("an upload request larger than the total cap is refused before it is read", async () => {
  const res = await request(app).post("/api/kandideerimised")
    .set("Content-Type", "multipart/form-data; boundary=x").set("Content-Length", String(500 * 1024 * 1024)).send("--x--");
  assert.strictEqual(res.status, 413);
});

test("rejected uploads leave no temp files behind", async () => {
  const before = fs.readdirSync(files.tmpDir()).length;
  // Valideerimisviga (puuduvad väljad): fail on loetud, aga päringut ei salvestata
  const res = await request(app).post("/api/kandideerimised").field("data", "{}").attach("files", Buffer.from("%PDF"), "cv.pdf");
  assert.strictEqual(res.status, 422);
  await new Promise(r => setTimeout(r, 50));
  assert.strictEqual(fs.readdirSync(files.tmpDir()).length, before);
});

test("purgeTemp removes stale temp files", () => {
  const p = path.join(files.tmpDir(), "stale-test.part");
  fs.writeFileSync(p, "x");
  const old = new Date(Date.now() - 24 * 3600 * 1000); fs.utimesSync(p, old, old);
  assert.ok(files.purgeTemp() >= 1);
  assert.ok(!fs.existsSync(p));
});
