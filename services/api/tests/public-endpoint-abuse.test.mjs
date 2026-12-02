/**
 * NOJIN SHIELD S8 wave (P5 — public-endpoint abuse controls, F-05).
 * Every unauthenticated route is covered by a rate-limit bucket (compute |
 * metadata), /health stays unthrottled for liveness probes, and public
 * compute bodies are capped far below the authenticated default.
 * Run: node --test services/api/tests/public-endpoint-abuse.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";

async function makeApp(t, options = {}) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db, ...options }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}` };
}

const post = (base, path, body) =>
  fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const get = (base, path) => fetch(base + path);

test("science compute routes are throttled per IP with Retry-After", async (t) => {
  const { base } = await makeApp(t, { publicComputeRateLimit: { max: 2, windowMs: 60_000 } });
  for (let i = 0; i < 2; i += 1) {
    const r = await post(base, "/v1/science/gdd", { tMax: 30, tMin: 18, tBase: 10 });
    assert.equal(r.status, 200, `attempt ${i} computes`);
  }
  const blocked = await post(base, "/v1/science/gdd", { tMax: 30, tMin: 18, tBase: 10 });
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers.get("retry-after"), "429 must carry Retry-After");
  assert.equal((await blocked.json()).error.code, "rate_limited");
  // The bucket is per-endpoint-class, not per-model: et0 shares the budget.
  const et0 = await post(base, "/v1/science/et0", { tMax: 30, tMin: 18, ra: 20 });
  assert.equal(et0.status, 429, "the compute bucket is shared across science routes");
});

test("STAC search shares the compute budget; collection reads use the metadata bucket", async (t) => {
  const { base } = await makeApp(t, {
    publicComputeRateLimit: { max: 1, windowMs: 60_000 },
    publicMetadataRateLimit: { max: 1, windowMs: 60_000 },
  });
  assert.equal((await get(base, "/v1/stac/search")).status, 200);
  assert.equal((await get(base, "/v1/stac/search")).status, 429, "search rides the compute bucket");
  const collection = await get(base, "/v1/stac/collections/some-id");
  assert.ok([200, 404].includes(collection.status), "metadata bucket is separate (not already exhausted)");
  assert.equal((await get(base, "/v1/stac/collections/some-id")).status, 429, "collection reads are throttled too");
});

test("metadata routes (/v1/models) are throttled independently of compute", async (t) => {
  const { base } = await makeApp(t, { publicMetadataRateLimit: { max: 1, windowMs: 60_000 } });
  assert.equal((await get(base, "/v1/models")).status, 200);
  assert.equal((await get(base, "/v1/models")).status, 429);
  // Compute was not consumed by the metadata hits.
  const science = await post(base, "/v1/science/gdd", { tMax: 30, tMin: 18, tBase: 10 });
  assert.equal(science.status, 200);
});

test("/health is never throttled (liveness probes must keep working)", async (t) => {
  const { base } = await makeApp(t, {
    publicComputeRateLimit: { max: 1, windowMs: 60_000 },
    publicMetadataRateLimit: { max: 1, windowMs: 60_000 },
  });
  for (let i = 0; i < 10; i += 1) {
    const r = await get(base, "/health");
    assert.equal(r.status, 200, `health attempt ${i}`);
  }
});

test("public compute bodies are capped at 64 KB (413 beyond)", async (t) => {
  const { base } = await makeApp(t, { publicComputeRateLimit: { disabled: true } });
  const big = { tMax: 30, tMin: 18, tBase: 10, padding: "x".repeat(70 * 1024) };
  const res = await post(base, "/v1/science/gdd", big);
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error.code, "payload_too_large");
  const ok = await post(base, "/v1/science/gdd", { tMax: 30, tMin: 18, tBase: 10 });
  assert.equal(ok.status, 200, "normal payloads still compute");
});

test("rate limiting does not leak internal state and keeps JSON error shape", async (t) => {
  const { base } = await makeApp(t, { publicMetadataRateLimit: { max: 1, windowMs: 60_000 } });
  await get(base, "/v1/models");
  const blocked = await get(base, "/v1/models");
  const body = await blocked.json();
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.equal(typeof body.error.retryable, "boolean");
  assert.equal(body.error.retryable, true, "429 is retryable");
  assert.equal(body.error.correlation_id, null);
});
