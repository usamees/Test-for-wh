// Microsoft Entra ID sisselogimine: PKCE, state/nonce, ID-tokeni kontroll, kasutaja sidumine, varukonto.
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "es-test-entra-"));
process.env.ADMIN_PASSWORD = "admin-parool-123";
const TENANT = "11111111-2222-3333-4444-555555555555", CLIENT = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
process.env.ENTRA_TENANT_ID = TENANT;
process.env.ENTRA_CLIENT_ID = CLIENT;
process.env.ENTRA_CLIENT_SECRET = "saladus";
process.env.ENTRA_REDIRECT_URI = "https://www.eservice.ee/haldus/entra/callback";
delete process.env.LOCAL_LOGIN;
delete process.env.PUBLIC_URL;

const request = require("supertest");
const app = require("../server");
const cms = require("../site/cms");
const entra = require("../site/entra");

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", use: "sig" };
const ISS = `https://login.microsoftonline.com/${TENANT}/v2.0`;

function jwt(claims, { key = privateKey, kid = "k1", alg = "RS256" } = {}) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data = enc({ alg, kid, typ: "JWT" }) + "." + enc(claims);
  return data + "." + crypto.sign("RSA-SHA256", Buffer.from(data), key).toString("base64url");
}

/* Microsofti otspunktide asendus: token-päring tagastab järgmise ID-tokeni, mille koostab `nextToken(nonce, body)`. */
let nextToken = null, lastTokenBody = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.endsWith("/discovery/v2.0/keys")) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
  if (url.endsWith("/oauth2/v2.0/token")) {
    lastTokenBody = new URLSearchParams(String(opts.body));
    return new Response(JSON.stringify({ id_token: nextToken(lastTokenBody) }), { status: 200 });
  }
  return realFetch(url, opts);
};

const now = () => Math.floor(Date.now() / 1000);
const claims = (nonce, over = {}) => ({ iss: ISS, aud: CLIENT, tid: TENANT, oid: "oid-pavel", preferred_username: "Pavel@eservice.ee", name: "Pavel", nonce, iat: now(), nbf: now(), exp: now() + 3600, ...over });

/** Käib läbi kogu voo. `make(nonce)` annab ID-tokeni väited või valmis tokeni. */
async function msLogin(make, { tamperState = false, next } = {}) {
  const agent = request.agent(app);
  const start = await agent.get("/haldus/entra/start" + (next ? "?next=" + encodeURIComponent(next) : ""));
  assert.strictEqual(start.status, 302);
  const loc = new URL(start.headers.location);
  assert.strictEqual(loc.origin + loc.pathname, `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`);
  const q = loc.searchParams;
  assert.strictEqual(q.get("code_challenge_method"), "S256");
  const nonce = q.get("nonce");
  nextToken = body => {
    // PKCE: verifier peab vastama algul saadetud challenge'ile
    assert.strictEqual(crypto.createHash("sha256").update(body.get("code_verifier")).digest("base64url"), q.get("code_challenge"));
    const c = make(nonce);
    return typeof c === "string" ? c : jwt(c);
  };
  const state = tamperState ? "vale" : q.get("state");
  const cb = await agent.get(`/haldus/entra/callback?code=abc&state=${encodeURIComponent(state)}`);
  return { agent, cb };
}

test.beforeEach(() => entra._reset());

test("Microsoft login maps the Entra account to the admin user by e-mail, then by object id", async () => {
  const { agent, cb } = await msLogin(n => claims(n), { next: "/haldus/paringud" });
  assert.strictEqual(cb.status, 303);
  assert.strictEqual(cb.headers.location, "/haldus/paringud");
  assert.strictEqual(lastTokenBody.get("client_secret"), "saladus");
  const page = await agent.get("/haldus");
  assert.strictEqual(page.status, 200);
  assert.match(page.text, /Pavel Maltsev · Projektijuht/);
  assert.doesNotMatch(page.text, /Muuda parooli/);
  assert.strictEqual((await agent.get("/haldus/parool")).status, 403);
  // seotud: hiljem tuvastatakse oid järgi ka siis, kui UPN muutub
  const again = await msLogin(n => claims(n, { preferred_username: "p.maltsev@eservice.ee" }));
  assert.strictEqual(again.cb.status, 303);
});

test("unknown account and an e-mail already bound to another Entra account are refused", async () => {
  const unknown = await msLogin(n => claims(n, { oid: "oid-x", preferred_username: "vooras@eservice.ee" }));
  assert.strictEqual(unknown.cb.status, 403);
  assert.match(unknown.cb.text, /ei ole halduse ligipääsu/);
  // pavel on juba seotud oid-pavel-iga; teine konto sama e-postiga ei pääse
  const clash = await msLogin(n => claims(n, { oid: "oid-teine", preferred_username: "pavel@eservice.ee" }));
  assert.strictEqual(clash.cb.status, 403);
});

test("changing a user's e-mail removes the Entra binding", async () => {
  cms.saveUser({ id: "madis", name: "Madis Hunt", role: "sales", email: "madis.hunt@eservice.ee" });
  assert.strictEqual((await msLogin(n => claims(n, { oid: "oid-madis", preferred_username: "madis.hunt@eservice.ee" }))).cb.status, 303);
  cms.saveUser({ id: "madis", name: "Madis Hunt", role: "sales", email: "madis@eservice.ee" });
  assert.strictEqual(cms.users().find(u => u.id === "madis").has_entra, 0);
});

test("ID token checks: signature, algorithm, issuer, audience, tenant, expiry, nonce, state", async () => {
  const bad = {
    "wrong key": n => jwt(claims(n), { key: other.privateKey }),
    "unknown kid": n => jwt(claims(n), { kid: "k2" }),
    "alg none": n => { const t = jwt(claims(n), { alg: "none" }); return t; },
    "issuer": n => claims(n, { iss: "https://login.microsoftonline.com/99999999-2222-3333-4444-555555555555/v2.0" }),
    "audience": n => claims(n, { aud: "muu-rakendus" }),
    "tenant": n => claims(n, { tid: "99999999-2222-3333-4444-555555555555" }),
    "expired": n => claims(n, { exp: now() - 3600 }),
    "nonce": () => claims("vale-nonce")
  };
  for (const [name, make] of Object.entries(bad)) {
    const { agent, cb } = await msLogin(make);
    assert.strictEqual(cb.status, 401, name);
    assert.strictEqual((await agent.get("/haldus")).status, 303, name + ": no session");
  }
  const st = await msLogin(n => claims(n), { tamperState: true });
  assert.strictEqual(st.cb.status, 401, "state");
  // callback ilma alustatud vooluta (nt ründaja saadetud link)
  assert.strictEqual((await request(app).get("/haldus/entra/callback?code=x&state=y")).status, 401);
});

test("a forged or expired flow cookie is refused", async () => {
  nextToken = () => jwt(claims("n"));
  const forged = entra._seal({ state: "s", nonce: "n", verifier: "v", exp: Date.now() + 60000 }).replace(/\.[^.]+$/, ".vale");
  assert.strictEqual((await request(app).get("/haldus/entra/callback?code=a&state=s").set("Cookie", "es_entra=" + forged)).status, 401);
  const expired = entra._seal({ state: "s", nonce: "n", verifier: "v", exp: Date.now() - 1 });
  assert.strictEqual((await request(app).get("/haldus/entra/callback?code=a&state=s").set("Cookie", "es_entra=" + expired)).status, 401);
  const ok = entra._seal({ state: "s", nonce: "n", verifier: "v", exp: Date.now() + 60000 });
  assert.strictEqual((await request(app).get("/haldus/entra/callback?code=a&state=s").set("Cookie", "es_entra=" + ok)).status, 303);
});

test("with Entra enabled only the break-glass admin can use a password (LOCAL_LOGIN)", async () => {
  cms.setPassword("pavel", "pavel-parool-123");
  const page = await request(app).get("/haldus/login");
  assert.match(page.text, /Logi sisse Microsofti kontoga/);
  assert.match(page.text, /Varukonto/);
  assert.strictEqual((await request(app).post("/haldus/login").type("form").send({ login: "pavel", password: "pavel-parool-123" })).status, 401);
  assert.strictEqual((await request(app).post("/haldus/login").type("form").send({ login: "admin", password: "admin-parool-123" })).status, 303);
  process.env.LOCAL_LOGIN = "all";
  try { assert.strictEqual((await request(app).post("/haldus/login").type("form").send({ login: "pavel", password: "pavel-parool-123" })).status, 303); } finally { delete process.env.LOCAL_LOGIN; }
  process.env.LOCAL_LOGIN = "off";
  try {
    assert.doesNotMatch((await request(app).get("/haldus/login")).text, /Varukonto|name="password"/);
    assert.strictEqual((await request(app).post("/haldus/login").type("form").send({ login: "admin", password: "admin-parool-123" })).status, 403);
  } finally { delete process.env.LOCAL_LOGIN; }
});

test("tenant must be a GUID (no multi-tenant authorities)", () => {
  process.env.ENTRA_TENANT_ID = "common";
  try { assert.throws(() => entra.config(), /GUID/); } finally { process.env.ENTRA_TENANT_ID = TENANT; }
});
