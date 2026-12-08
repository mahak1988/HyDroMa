/**
 * Rate-limiter hardening witnesses (external review 2026-12-04).
 *
 * Two hardening changes are witnessed here:
 *   1. Bounded in-memory key map: the per-IP limiter used to reclaim entries
 *      only lazily, so an attacker controlling many keys could grow the map
 *      unboundedly. Saturation now sweeps expired entries and then evicts the
 *      oldest ones (observable behaviour: a long-evicted cold key is fresh
 *      again, a retained hot key still throttles).
 *   2. clientIp uses the RIGHTMOST X-Forwarded-For hop when a proxy is
 *      trusted, so rotating the client-controlled leftmost hop can no longer
 *      bypass the per-IP limiter. Without a trusted proxy XFF is ignored.
 * Run: node --test services/api/tests/rate-limit-hardening.test.mjs
 *
 * Deterministic clock (rate-limit-test-determinism): the sweep row freezes
 * Date.now() via t.mock and advances it explicitly instead of racing a real
 * setTimeout sleep under CI load. t.mock restores the clock when the test ends.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp, createRateLimiter, RATE_LIMITER_MAX_KEYS } from "../src/server.mjs";
import { hashPassword } from "../src/auth.mjs";

const PASS = "correct-horse-battery";

test("limiter: the key map is bounded under unique-key churn (no unbounded growth)", () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 3_600_000 }); // nothing expires during the test
  for (let i = 0; i < RATE_LIMITER_MAX_KEYS + 500; i += 1) {
    limiter.hit(`k${i}`);
  }
  // The 500 coldest keys were evicted head-first (insertion order), so they
  // behave as fresh keys; the newest keys keep their throttle state.
  assert.equal(limiter.retryAfter("k0"), null, "evicted coldest key must be fresh again");
  assert.equal(limiter.retryAfter(`k${RATE_LIMITER_MAX_KEYS + 499}`) !== null, true, "retained newest key must still throttle");
});

test("limiter: expired entries are swept when the map saturates", async (t) => {
  let value = 1_700_000_000_000;
  t.mock.method(Date, "now", () => value);
  const limiter = createRateLimiter({ max: 1, windowMs: 40 });
  for (let i = 0; i < RATE_LIMITER_MAX_KEYS; i += 1) {
    limiter.hit(`a${i}`);
  }
  value += 80; // windows elapse — explicit, no real sleep
  for (let i = 0; i < 50; i += 1) {
    limiter.hit(`b${i}`); // triggers the sweep on a saturated map
  }
  assert.equal(limiter.retryAfter("a0"), null, "expired entry must have been swept, not evicted-while-hot");
  assert.equal(limiter.retryAfter("b49") !== null, true, "new keys must still be counted");
});

async function makeApp(t, rateLimit) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db, rateLimit }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, db };
}

function seedUser(db, email) {
  const id = `usr_${email.replace(/[^a-z0-9]/giu, "")}`;
  db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)").run(
    id, email, "Seed", hashPassword(PASS), new Date().toISOString(),
  );
  return id;
}

const login = (base, email, xff) =>
  fetch(base + "/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", ...(xff ? { "x-forwarded-for": xff } : {}) },
    body: JSON.stringify({ email, password: "wrong-pass-x" }),
  });

test("clientIp: with a trusted proxy, rotating the leftmost XFF hop does not bypass the limiter", async (t) => {
  const prev = process.env.NOJIN_TRUST_PROXY;
  process.env.NOJIN_TRUST_PROXY = "true";
  try {
    const { base, db } = await makeApp(t, { max: 1, windowMs: 60_000 });
    seedUser(db, "xff@rl.local");
    const first = await login(base, "xff@rl.local", "9.9.9.9, 10.0.0.1");
    assert.equal(first.status, 401);
    // Leftmost hop rotated; rightmost (proxy-appended) hop unchanged → same limiter key.
    const second = await login(base, "xff@rl.local", "8.8.8.8, 10.0.0.1");
    assert.equal(second.status, 429, "rightmost hop must key the limiter");
    // A genuinely different rightmost hop gets its own bucket.
    const other = await login(base, "xff@rl.local", "7.7.7.7, 10.0.0.2");
    assert.equal(other.status, 401);
  } finally {
    if (prev === undefined) delete process.env.NOJIN_TRUST_PROXY; else process.env.NOJIN_TRUST_PROXY = prev;
  }
});

test("clientIp: without a trusted proxy, XFF is ignored entirely (socket address keys the limiter)", async (t) => {
  const { base, db } = await makeApp(t, { max: 1, windowMs: 60_000 });
  seedUser(db, "noff@rl.local");
  const first = await login(base, "noff@rl.local", "9.9.9.9");
  assert.equal(first.status, 401);
  const second = await login(base, "noff@rl.local", "8.8.8.8");
  assert.equal(second.status, 429, "XFF rotation must not help when no proxy is trusted");
});
