/**
 * NS-M-006 (owner-trustee wave, 2026-12-04) — password-hash versioning and
 * session sweep witnesses.
 *
 * Covers three hardening gaps found in the independent review:
 *  1. scrypt cost parameters are versioned (`scrypt2$` = N=2^17 OWASP floor)
 *     while every legacy `scrypt$` row (Node defaults, N=2^14) still verifies.
 *  2. A successful login on a legacy row transparently re-hashes it (the
 *     plaintext is used to derive the new hash only, never stored).
 *  3. Expired session rows are purged by `purgeExpiredSessions` instead of
 *     surviving forever when their token is never replayed.
 *
 * Run: node --test services/api/tests/auth-hardening.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createHash, scryptSync } from "node:crypto";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";
import { hashPassword, passwordNeedsRehash, purgeExpiredSessions, verifyPassword } from "../src/auth.mjs";

const PASS = "correct-horse-battery";

/** A legacy-format hash exactly as every pre-NS-M-006 account row looks. */
function legacyHash(password) {
  const salt = createHash("sha256").update(`legacy-salt-${password.length}`).digest("hex").slice(0, 32);
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

async function makeApp(t) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db }));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  server.unref();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, db };
}

async function call(base, path, { method = "POST", body, expect = 200 } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  assert.equal(response.status, expect, `${method} ${path} -> ${response.status}: ${text.slice(0, 200)}`);
  return { json, headers: response.headers };
}

test("hashPassword writes the versioned scrypt2 scheme and verifyPassword accepts it", () => {
  const stored = hashPassword(PASS);
  assert.ok(stored.startsWith("scrypt2$"), `new hashes carry the scrypt2 prefix: ${stored.slice(0, 16)}...`);
  assert.equal(stored.split("$").length, 3, "scheme, salt and hash stay the three-part envelope");
  assert.equal(verifyPassword(PASS, stored), true, "the password verifies against the scrypt2 hash");
  assert.equal(verifyPassword("wrong", stored), false, "a wrong password fails under scrypt2");
});

test("verifyPassword still accepts every legacy scrypt$ row (zero-downtime migration)", () => {
  const stored = legacyHash(PASS);
  assert.equal(verifyPassword(PASS, stored), true, "a pre-existing account still logs in");
  assert.equal(verifyPassword("wrong", stored), false, "a wrong password against a legacy row fails");
  assert.equal(verifyPassword(PASS, "not-a-scheme$x$y"), false, "an unparseable row fails closed");
  assert.equal(verifyPassword(PASS, "bcrypt$abc$def"), false, "a foreign scheme fails closed");
});

test("passwordNeedsRehash flags legacy and corrupt rows but not scrypt2 rows", () => {
  assert.equal(passwordNeedsRehash(legacyHash(PASS)), true, "legacy rows need the upgrade");
  assert.equal(passwordNeedsRehash(hashPassword(PASS)), false, "scrypt2 rows are already strong");
  assert.equal(passwordNeedsRehash("garbage"), true, "a corrupt row fail-closed reports rehash");
});

test("purgeExpiredSessions deletes only expired rows and reports the count", () => {
  const db = openDatabase(":memory:");
  db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES ('u1', 'a@x.example', 'A', 'x', 'active', '2026-01-01T00:00:00.000Z')").run();
  const expired = {
    token: createSessionRow(db, "u1", "2026-01-01T00:00:00.000Z"),
  };
  const live = createSessionRow(db, "u1", "2099-01-01T00:00:00.000Z");
  assert.ok(expired.token && live, "both session rows are created");
  const removed = purgeExpiredSessions(db, "2026-06-01T00:00:00.000Z");
  assert.equal(removed, 1, "exactly the expired row is removed");
  const remaining = db.prepare("SELECT token_hash FROM sessions").all().map((r) => r.token_hash);
  assert.equal(remaining.length, 1, "the live session survives the sweep");
  assert.notEqual(remaining[0], expired.token, "the expired token hash is gone");
});

/** Insert a session row directly with a fixed expiry (test helper). */
function createSessionRow(db, userId, expiresAt) {
  const token = `${userId}-${expiresAt}-${Math.random().toString(36).slice(2)}`;
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
    createHash("sha256").update(token).digest("hex"),
    userId,
    "2026-01-01T00:00:00.000Z",
    expiresAt,
  );
  return token;
}

test("a successful login transparently re-hashes a legacy row to scrypt2 (and the new hash still verifies)", async (t) => {
  const { base, db } = await makeApp(t);
  db.prepare(
    "INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES ('u-legacy', 'legacy@nojin.example', 'Legacy', ?, 'active', '2026-01-01T00:00:00.000Z')",
  ).run(legacyHash(PASS));

  const before = db.prepare("SELECT password_hash FROM users WHERE id = 'u-legacy'").get().password_hash;
  assert.ok(before.startsWith("scrypt$"), "the row starts in the legacy scheme");

  const login = await call(base, "/v1/auth/login", { body: { email: "legacy@nojin.example", password: PASS } });
  assert.ok(login.json.user, "the legacy account logs in successfully");

  const after = db.prepare("SELECT password_hash FROM users WHERE id = 'u-legacy'").get().password_hash;
  assert.ok(after.startsWith("scrypt2$"), "the stored row is upgraded to scrypt2");
  assert.notEqual(after, before, "the hash actually changed");
  assert.equal(verifyPassword(PASS, after), true, "the same password verifies against the upgraded hash");
  assert.equal(verifyPassword(PASS, before), true, "sanity: the legacy hash verified before the upgrade");

  // A second login on the upgraded row keeps working and does not re-hash again.
  await call(base, "/v1/auth/login", { body: { email: "legacy@nojin.example", password: PASS } });
  assert.equal(db.prepare("SELECT password_hash FROM users WHERE id = 'u-legacy'").get().password_hash, after, "an scrypt2 row is left untouched");
});

test("a failed login never mutates the stored legacy hash", async (t) => {
  const { base, db } = await makeApp(t);
  db.prepare(
    "INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES ('u-legacy2', 'legacy2@nojin.example', 'Legacy2', ?, 'active', '2026-01-01T00:00:00.000Z')",
  ).run(legacyHash(PASS));
  await call(base, "/v1/auth/login", { body: { email: "legacy2@nojin.example", password: "wrong" }, expect: 401 });
  const row = db.prepare("SELECT password_hash FROM users WHERE id = 'u-legacy2'").get();
  assert.ok(row.password_hash.startsWith("scrypt$"), "a failed attempt leaves the legacy row untouched");
});
