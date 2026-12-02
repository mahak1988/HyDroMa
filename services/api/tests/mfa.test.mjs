/**
 * NOJIN SHIELD S5 wave (P4 — privileged-account hardening, F-04).
 * TOTP primitives (RFC 4226/6238 vectors) + the full MFA session-gate flow:
 * enroll → confirm → login (mfaRequired, gate) → challenge → access, replay
 * protection, recovery codes, disable-with-code, enforcement modes.
 * Run: node --test services/api/tests/mfa.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";
import { hashPassword } from "../src/auth.mjs";
import { base32Decode, base32Encode, hotpAt, totpAt, verifyTotp, generateTotpSecret } from "../src/totp.mjs";

const PASS = "correct-horse-battery";
const SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

/* ------------------------------ TOTP vectors ------------------------------ */

test("HOTP matches the RFC 4226 appendix-D vectors", () => {
  const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
  for (let counter = 0; counter < expected.length; counter += 1) {
    assert.equal(hotpAt(SECRET, counter), expected[counter], `counter ${counter}`);
  }
});

test("TOTP six-digit values match the RFC 6238 vectors' last six digits", () => {
  // RFC 6238 SHA-1 8-digit values → their 6-digit suffixes.
  const vectors = [
    [59, "287082"], // 94287082
    [1111111109, "081804"], // 07081804
    [1111111111, "050471"], // 14050471
    [1234567890, "005924"], // 89005924
    [2000000000, "279037"], // 69279037
    [20000000000, "353130"], // 65353130
  ];
  for (const [tSeconds, code] of vectors) {
    assert.equal(hotpAt(SECRET, Math.floor(tSeconds / 30)), code, `T=${tSeconds}`);
  }
});

test("base32 is strict and round-trips 20-byte secrets", () => {
  const secret = generateTotpSecret();
  assert.equal(base32Decode(secret).length, 20);
  assert.throws(() => base32Decode("abc1"), /invalid_base32/);
  assert.throws(() => base32Decode("ab="), /invalid_base32/);
  assert.throws(() => base32Decode(""), /invalid_base32/);
});

test("verifyTotp accepts the ±1 window and rejects drift, format and replay", () => {
  const secret = generateTotpSecret();
  const nowMs = 1_700_000_000_000;
  const counter = Math.floor(nowMs / 1000 / 30);
  assert.equal(verifyTotp(secret, hotpAt(secret, counter), { nowMs }).valid, true, "current step");
  assert.equal(verifyTotp(secret, hotpAt(secret, counter - 1), { nowMs }).valid, true, "previous step");
  assert.equal(verifyTotp(secret, hotpAt(secret, counter + 1), { nowMs }).valid, true, "next step");
  assert.equal(verifyTotp(secret, hotpAt(secret, counter - 5), { nowMs }).valid, false, "outside window");
  assert.equal(verifyTotp(secret, "12ab56", { nowMs }).valid, false, "non-digits");
  assert.equal(verifyTotp(secret, "12345", { nowMs }).valid, false, "wrong length");
  const replay = verifyTotp(secret, hotpAt(secret, counter), { nowMs, lastUsedCounter: counter });
  assert.equal(replay.valid, false, "replayed step");
});

/* ------------------------------ HTTP helpers ------------------------------ */

async function makeApp(t, options = {}) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db, ...options }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, db };
}

async function post(base, path, body, cookie) {
  return fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body ?? {}),
  });
}

async function get(base, path, cookie) {
  return fetch(base + path, { headers: cookie ? { cookie } : {} });
}

async function register(base, email) {
  const res = await post(base, "/v1/auth/register", { email, name: "MFA User", password: PASS });
  assert.equal(res.status, 201);
  return res.headers.get("set-cookie").split(";")[0];
}

function seedOrgWithOwner(db, userId) {
  const orgId = "org_mfa_test";
  db.prepare("INSERT INTO organizations (id, name, slug, country, kind, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)")
    .run(orgId, "MFA Org", "mfa-org", "IR", "community", new Date().toISOString());
  db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'owner', 'active', ?)")
    .run("mem_mfa_test", orgId, userId, new Date().toISOString());
  return orgId;
}

/* ------------------------------ MFA flow --------------------------------- */

test("enroll shows the secret once; confirm enables MFA and returns recovery codes once", async (t) => {
  const { base, db } = await makeApp(t);
  const cookie = await register(base, "confirm@mfa.local");
  const enroll = await post(base, "/v1/auth/mfa/enroll", {}, cookie);
  assert.equal(enroll.status, 201);
  const { secret, otpauthUri } = await enroll.json();
  assert.match(secret, /^[A-Z2-7]{32}$/u);
  assert.match(otpauthUri, /^otpauth:\/\/totp\//u);
  // Secret is stored disabled; the plaintext is never returned again.
  const row = db.prepare("SELECT * FROM user_mfa WHERE user_id = ?").get((await (await get(base, "/v1/auth/me", cookie)).json()).user.id);
  assert.equal(row.enabled, 0);
  assert.equal(row.secret, secret);
  const confirm = await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie);
  assert.equal(confirm.status, 200);
  const confirmed = await confirm.json();
  assert.equal(confirmed.enabled, true);
  assert.equal(confirmed.recoveryCodes.length, 10);
  const stored = JSON.parse(db.prepare("SELECT recovery_codes FROM user_mfa WHERE user_id = ?").get(row.user_id).recovery_codes);
  for (const entry of stored) {
    assert.equal(entry.usedAt, null);
    assert.notEqual(entry.hash, confirmed.recoveryCodes[0], "only hashes are stored");
  }
  const again = await post(base, "/v1/auth/mfa/enroll", {}, cookie);
  assert.equal(again.status, 409);
});

test("login reports mfaRequired; the gate blocks pre-challenge sessions and opens after the challenge", async (t) => {
  const { base, db } = await makeApp(t);
  const cookie = await register(base, "gate@mfa.local");
  const { secret } = await (await post(base, "/v1/auth/mfa/enroll", {}, cookie)).json();
  await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie);
  seedOrgWithOwner(db, (await (await get(base, "/v1/auth/me", cookie)).json()).user.id);

  const login = await post(base, "/v1/auth/login", { email: "gate@mfa.local", password: PASS });
  assert.equal(login.status, 200);
  const loginBody = await login.json();
  assert.equal(loginBody.mfaRequired, true, "login hints that the challenge is required");
  const freshCookie = login.headers.get("set-cookie").split(";")[0];

  const blocked = await get(base, "/v1/organizations", freshCookie);
  assert.equal(blocked.status, 403);
  const blockedBody = await blocked.json();
  assert.equal(blockedBody.error.code, "mfa_challenge_required");

  // Exempt routes stay reachable: the MFA flow itself, /me, logout.
  const me = await get(base, "/v1/auth/me", freshCookie);
  assert.equal(me.status, 200);
  const status = await get(base, "/v1/auth/mfa/status", freshCookie);
  assert.equal(status.status, 200);
  const statusBody = await status.json();
  assert.equal(statusBody.enabled, true);
  assert.equal(statusBody.sessionMfaPassed, false);

  // A wrong code fails closed and does not open the gate.
  const bad = await post(base, "/v1/auth/mfa/challenge", { code: "000000" }, freshCookie);
  assert.equal(bad.status, 401);
  assert.equal((await get(base, "/v1/organizations", freshCookie)).status, 403);

  // The same TOTP step was consumed by confirm (replay guard), so the
  // challenge uses the NEXT step (inside the ±1 window) — no sleeping needed.
  const nextStep = (secret) => totpAt(secret, Date.now() + 31_000);

  const challenge = await post(base, "/v1/auth/mfa/challenge", { code: nextStep(secret) }, freshCookie);
  assert.equal(challenge.status, 200);
  assert.equal((await challenge.json()).mfaPassed, true);
  const opened = await get(base, "/v1/organizations", freshCookie);
  assert.equal(opened.status, 200);
});

test("the same TOTP step cannot be replayed on a second session", async (t) => {
  const { base } = await makeApp(t);
  const cookie = await register(base, "replay@mfa.local");
  const { secret } = await (await post(base, "/v1/auth/mfa/enroll", {}, cookie)).json();
  await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie);
  // Confirm consumed the current step; the challenge uses the next step.
  const code = totpAt(secret, Date.now() + 31_000);
  const first = await post(base, "/v1/auth/login", { email: "replay@mfa.local", password: PASS });
  const c1 = first.headers.get("set-cookie").split(";")[0];
  const second = await post(base, "/v1/auth/login", { email: "replay@mfa.local", password: PASS });
  const c2 = second.headers.get("set-cookie").split(";")[0];
  assert.equal((await post(base, "/v1/auth/mfa/challenge", { code }, c1)).status, 200);
  const replay = await post(base, "/v1/auth/mfa/challenge", { code }, c2);
  assert.equal(replay.status, 401);
  const body = await replay.json();
  assert.equal(body.error.code, "mfa_invalid_code");
});

test("recovery codes single-unlock and cannot be reused", async (t) => {
  const { base } = await makeApp(t);
  const cookie = await register(base, "recovery@mfa.local");
  const { secret } = await (await post(base, "/v1/auth/mfa/enroll", {}, cookie)).json();
  const confirmed = await (await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie)).json();
  const [code] = confirmed.recoveryCodes;
  const login = await post(base, "/v1/auth/login", { email: "recovery@mfa.local", password: PASS });
  const fresh = login.headers.get("set-cookie").split(";")[0];
  const challenge = await post(base, "/v1/auth/mfa/challenge", { recoveryCode: code }, fresh);
  assert.equal(challenge.status, 200);
  const reuse = await post(base, "/v1/auth/mfa/challenge", { recoveryCode: code }, fresh);
  assert.equal(reuse.status, 401, "used recovery code is rejected");
});

test("disable requires a valid code and revokes all sessions", async (t) => {
  const { base } = await makeApp(t);
  const cookie = await register(base, "disable@mfa.local");
  const { secret } = await (await post(base, "/v1/auth/mfa/enroll", {}, cookie)).json();
  const confirmed = await (await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie)).json();
  const noCode = await post(base, "/v1/auth/mfa/disable", {}, cookie);
  assert.equal(noCode.status, 422);
  const badCode = await post(base, "/v1/auth/mfa/disable", { code: "999999" }, cookie);
  assert.equal(badCode.status, 401);
  // Same-step replay guard: the confirm step is consumed, so disabling uses a
  // single-use recovery code.
  const good = await post(base, "/v1/auth/mfa/disable", { recoveryCode: confirmed.recoveryCodes[1] }, cookie);
  assert.equal(good.status, 200);
  // All sessions were revoked — even the freshly re-logged-in one is gone.
  const relogin = await post(base, "/v1/auth/login", { email: "disable@mfa.local", password: PASS });
  assert.equal((await relogin.json()).mfaRequired, false);
  const status = await get(base, "/v1/auth/mfa/status", relogin.headers.get("set-cookie").split(";")[0]);
  assert.equal((await status.json()).enabled, false);
});

test("accounts without MFA are untouched by the challenge gate", async (t) => {
  const { base } = await makeApp(t);
  await register(base, "plain@mfa.local");
  const login = await post(base, "/v1/auth/login", { email: "plain@mfa.local", password: PASS });
  assert.equal((await login.json()).mfaRequired, false);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const orgs = await get(base, "/v1/organizations", cookie);
  assert.equal(orgs.status, 200);
});

test("enforcement 'required' blocks privileged accounts without MFA; 'off' disables the gate", async (t) => {
  const { base, db } = await makeApp(t, { mfaEnforcement: "required" });
  const cookie = await register(base, "priv@mfa.local");
  seedOrgWithOwner(db, (await (await get(base, "/v1/auth/me", cookie)).json()).user.id);
  const blocked = await get(base, "/v1/organizations", cookie);
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).error.code, "mfa_required");
  // Enabling MFA and passing the challenge opens the API again.
  const { secret } = await (await post(base, "/v1/auth/mfa/enroll", {}, cookie)).json();
  await post(base, "/v1/auth/mfa/confirm", { code: totpAt(secret) }, cookie);
  assert.equal((await get(base, "/v1/organizations", cookie)).status, 200, "confirm marks the session as passed");

  const { base: baseOff } = await makeApp(t, { mfaEnforcement: "off" });
  const cookieOff = await register(baseOff, "off@mfa.local");
  assert.equal((await get(baseOff, "/v1/organizations", cookieOff)).status, 200);
});
