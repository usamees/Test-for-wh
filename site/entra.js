/* Microsoft Entra ID sisselogimine halduses (OpenID Connect, autoriseerimiskood + PKCE).
   Ainult üks rentnik (ENTRA_TENANT_ID). Lisateeke pole: PKCE ja ID-tokeni allkirja kontroll tehakse node:crypto-ga.
   Kasutaja ja roll tulevad halduse kasutajate tabelist: Entra konto seotakse esimesel sisselogimisel e-posti järgi,
   edaspidi tuvastatakse kasutaja Entra objekti-ID (oid) järgi. */
const crypto = require("node:crypto");

const AUTHORITY = "https://login.microsoftonline.com";
const FLOW_MS = 10 * 60 * 1000; // sisselogimine peab lõppema 10 minutiga
const SKEW_S = 300; // lubatud kellaaja erinevus
const JWKS_MS = 24 * 3600 * 1000;

const b64url = buf => Buffer.from(buf).toString("base64url");
const rnd = () => b64url(crypto.randomBytes(32));

function config() {
  const tenant = String(process.env.ENTRA_TENANT_ID || "").trim();
  const clientId = String(process.env.ENTRA_CLIENT_ID || "").trim();
  const secret = String(process.env.ENTRA_CLIENT_SECRET || "");
  if (!tenant || !clientId || !secret) return null;
  // Ühe rentniku rakendus: "common"/"organizations"/"consumers" lubaks võõraid kontosid
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenant)) throw new Error("ENTRA_TENANT_ID peab olema rentniku GUID (Directory (tenant) ID).");
  const redirect = process.env.ENTRA_REDIRECT_URI || (process.env.PUBLIC_URL ? new URL("/haldus/entra/callback", process.env.PUBLIC_URL).href : "");
  if (!redirect) throw new Error("Entra sisselogimine vajab PUBLIC_URL-i või ENTRA_REDIRECT_URI-t.");
  return {
    tenant: tenant.toLowerCase(), clientId, secret, redirect,
    issuer: `${AUTHORITY}/${tenant.toLowerCase()}/v2.0`,
    authorize: `${AUTHORITY}/${tenant}/oauth2/v2.0/authorize`,
    token: `${AUTHORITY}/${tenant}/oauth2/v2.0/token`,
    jwks: `${AUTHORITY}/${tenant}/discovery/v2.0/keys`
  };
}
const enabled = () => !!config();

/** Kohalik paroolisisselogimine: "all" (kõik), "admin" (ainult varukonto admin) või "off".
    Vaikimisi Entraga "admin", ilma Entrata "all". */
function localLogin() {
  const v = String(process.env.LOCAL_LOGIN || "").trim().toLowerCase();
  if (!enabled()) return "all";
  return ["all", "admin", "off"].includes(v) ? v : "admin";
}
function passwordAllowed(user) {
  const m = localLogin();
  return m === "all" || (m === "admin" && !!user && user.id === "admin");
}

/* Pooleli sisselogimise andmed (state, nonce, PKCE verifier, sihtleht, aegumine) on brauseri küpsises,
   allkirjastatud HMAC-iga. Serveris olekut ei hoita, nii et päringute tulv ei saa teiste sisselogimisi välja tõrjuda.
   Võti luuakse käivitamisel: taaskäivitus katkestab ainult pooleli sisselogimised. */
const KEY = crypto.randomBytes(32);
const mac = data => crypto.createHmac("sha256", KEY).update(data).digest("base64url");
function seal(obj) { const d = b64url(JSON.stringify(obj)); return d + "." + mac(d); }
function unseal(v) {
  const [d, m] = String(v || "").split(".");
  if (!d || !m) return null;
  const a = Buffer.from(m), b = Buffer.from(mac(d));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { return JSON.parse(Buffer.from(d, "base64url")); } catch { return null; }
}

/** Alustab sisselogimist: tagastab Microsofti aadressi ja küpsise väärtuse. */
function start(next) {
  const c = config();
  const state = rnd(), nonce = rnd(), verifier = rnd();
  const q = new URLSearchParams({
    client_id: c.clientId, response_type: "code", redirect_uri: c.redirect, response_mode: "query",
    scope: "openid profile email", state, nonce, prompt: "select_account",
    code_challenge: b64url(crypto.createHash("sha256").update(verifier).digest()), code_challenge_method: "S256"
  });
  return { url: `${c.authorize}?${q}`, cookie: seal({ state, nonce, verifier, next, exp: Date.now() + FLOW_MS }) };
}

/* Microsofti avalikud allkirjavõtmed, puhver 24 h; tundmatu võtme korral loetakse korra uuesti. */
let jwks = { at: 0, keys: [] };
async function signingKey(kid) {
  const c = config();
  const find = () => jwks.keys.find(k => k.kid === kid && k.kty === "RSA" && (!k.use || k.use === "sig"));
  if (Date.now() - jwks.at > JWKS_MS || !find()) {
    if (Date.now() - jwks.at < 60 * 1000 && jwks.keys.length && !find()) throw new Error("Tundmatu allkirjavõti");
    const r = await fetch(c.jwks, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error("Võtmete laadimine ebaõnnestus: " + r.status);
    const body = await r.json();
    jwks = { at: Date.now(), keys: Array.isArray(body.keys) ? body.keys : [] };
  }
  const k = find();
  if (!k) throw new Error("Tundmatu allkirjavõti");
  return crypto.createPublicKey({ key: { kty: k.kty, n: k.n, e: k.e }, format: "jwk" });
}

/** Kontrollib ID-tokeni allkirja ja väiteid. Tagastab väited. */
async function verifyIdToken(idToken, nonce) {
  const c = config();
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw new Error("Vigane ID-token");
  const header = JSON.parse(Buffer.from(parts[0], "base64url"));
  const claims = JSON.parse(Buffer.from(parts[1], "base64url"));
  if (header.alg !== "RS256" || !header.kid) throw new Error("Lubamatu allkirja algoritm");
  const key = await signingKey(header.kid);
  const ok = crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), key, Buffer.from(parts[2], "base64url"));
  if (!ok) throw new Error("ID-tokeni allkiri ei klapi");
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== c.issuer) throw new Error("Vale väljastaja");
  if (claims.aud !== c.clientId) throw new Error("Vale sihtrakendus");
  if (String(claims.tid || "").toLowerCase() !== c.tenant) throw new Error("Vale rentnik");
  if (!(claims.exp > now - SKEW_S)) throw new Error("ID-token on aegunud");
  if (claims.nbf && claims.nbf > now + SKEW_S) throw new Error("ID-token ei kehti veel");
  if (!nonce || claims.nonce !== nonce) throw new Error("Vale nonce");
  if (!claims.oid) throw new Error("Kasutaja ID puudub");
  return claims;
}

/** Lõpetab sisselogimise: kontrollib state'i, vahetab koodi tokeni vastu ja kontrollib ID-tokenit.
    Küpsis kehtib ühe katse: route kustutab selle kohe. Tagastab { claims, next }. Viga visatakse Errorina. */
async function finish({ state, cookie, code, error }) {
  const p = unseal(cookie);
  if (!p || !state || p.state !== state) throw new Error("Sisselogimise seanss ei klapi");
  if (!(p.exp > Date.now())) throw new Error("Sisselogimise seanss on aegunud");
  if (error) throw new Error("Microsoft keeldus: " + String(error).slice(0, 100));
  if (!code) throw new Error("Kood puudub");
  const c = config();
  const r = await fetch(c.token, {
    method: "POST", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: c.clientId, client_secret: c.secret, code: String(code), redirect_uri: c.redirect, code_verifier: p.verifier, scope: "openid profile email" })
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.id_token) throw new Error("Tokeni vahetus ebaõnnestus: " + (body.error || r.status));
  const claims = await verifyIdToken(body.id_token, p.nonce);
  return { claims, next: p.next };
}

/** Kõik e-posti kujud, mille järgi Entra kontot saab halduse kasutajaga siduda. */
function emailsOf(claims) {
  return [...new Set([claims.email, claims.preferred_username, claims.upn].filter(x => typeof x === "string" && x.includes("@")).map(x => x.trim().toLowerCase()))];
}

const _reset = () => { jwks = { at: 0, keys: [] }; };

module.exports = { config, enabled, localLogin, passwordAllowed, start, finish, verifyIdToken, emailsOf, FLOW_MS, _reset, _seal: seal };
