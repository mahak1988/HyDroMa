/**
 * S7 wave (NOJIN SHIELD) — baseline response security headers (finding F-09).
 * Every JSON response of the API carries the four hardening headers; callers
 * can override per response but the default is secure. HSTS is deliberately
 * absent (TLS-terminating deployment layer, U-01) and asserted as such.
 * Run: node --test services/api/tests/security-headers.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";

async function makeApp(t) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${server.address().port}`;
}

test("S7: every JSON response carries the baseline security headers (200 route)", async (t) => {
  const base = await makeApp(t);
  const res = await fetch(`${base}/v1/models`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'");
});

test("S7: error responses carry the same headers (401 fail-closed + 404)", async (t) => {
  const base = await makeApp(t);
  for (const path of ["/v1/resources", "/v1/definitely-not-a-route"]) {
    const res = await fetch(`${base}${path}`);
    assert.notEqual(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'");
  }
});

test("S7: CORS preflight (204) carries the headers too", async (t) => {
  const base = await makeApp(t);
  const res = await fetch(`${base}/v1/models`, {
    method: "OPTIONS",
    headers: { origin: "http://localhost:5180", "access-control-request-method": "GET" },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'");
});

test("S7: rate-limit responses keep their retry-after header alongside the security headers", async (t) => {
  const base = await makeApp(t);
  const body = JSON.stringify({ latitude: 1, longitude: 1, date: "2026-01-01" });
  // The public compute bucket allows a small burst; exhaust it and expect 429
  // with both the retry-after override and the security headers present.
  let saw429 = false;
  for (let i = 0; i < 60 && !saw429; i += 1) {
    const res = await fetch(`${base}/v1/science/gdd`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    if (res.status === 429) {
      saw429 = true;
      assert.ok(res.headers.get("retry-after"));
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    } else {
      assert.ok([200, 422].includes(res.status), `unexpected status ${res.status}`);
    }
  }
  assert.ok(saw429, "compute bucket did not trigger 429 within the burst");
});

test("S7: HSTS is deliberately not set by the API (TLS layer decision, U-01)", async (t) => {
  const base = await makeApp(t);
  const res = await fetch(`${base}/v1/models`);
  assert.equal(res.headers.get("strict-transport-security"), null);
});
