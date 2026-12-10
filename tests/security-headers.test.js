const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const request = require("supertest");

const app = require("../server");

test("security headers: HSTS, Permissions-Policy and a strict CSP are sent", async () => {
  for (const url of ["/", "/haldus/login", "/css/site.css"]) {
    const res = await request(app).get(url);
    assert.match(res.headers["strict-transport-security"] || "", /^max-age=\d{7,}; includeSubDomains$/, url);
    assert.match(res.headers["permissions-policy"] || "", /camera=\(\)/, url);
    const csp = res.headers["content-security-policy"] || "";
    assert.match(csp, /script-src 'self'/, url);
    assert.match(csp, /object-src 'none'/, url);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|data:/, url);
    assert.strictEqual(res.headers["x-frame-options"], "DENY");
    assert.strictEqual(res.headers["x-content-type-options"], "nosniff");
  }
});

test("pages contain no inline style attributes or style elements (CSP style-src has no 'unsafe-inline')", async () => {
  for (const url of ["/", "/en", "/teenused", "/karjaar", "/kontakt", "/tehtud-tood", "/paring", "/en/quote", "/ettevottest", "/haldus/login"]) {
    const res = await request(app).get(url);
    assert.strictEqual(res.status, 200, url);
    assert.doesNotMatch(res.text, /\sstyle\s*=|<style[\s>]/i, url);
  }
});

test("server templates and browser scripts do not build inline style attributes", () => {
  const root = path.join(__dirname, "..");
  const sources = [...fs.readdirSync(path.join(root, "site")).map(f => path.join("site", f)), ...fs.readdirSync(path.join(root, "public/js")).map(f => path.join("public/js", f))]
    .filter(f => f.endsWith(".js") && f !== path.join("site", "mailer.js"));
  for (const f of sources) assert.doesNotMatch(fs.readFileSync(path.join(root, f), "utf8"), /\sstyle=["']|<style[\s>]/, f);
});
