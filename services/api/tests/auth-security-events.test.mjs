/**
 * S14 first slice (NS-M-005) — failed logins are audited as security events
 * (finding F-08: authentication events must be detectable). The response stays
 * the generic 401 (no user enumeration) while the audit row carries the reason
 * and the source IP — never the attempted password or the email text.
 * Run: node --test services/api/tests/auth-security-events.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";

const PASS = "correct-horse-battery";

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

function failedLogins(db) {
  return db.prepare("SELECT actor_id, entity_id, action, detail FROM audit WHERE action = 'auth.login.failed' ORDER BY at, id").all()
    .map((row) => ({ ...row, detail: row.detail ? JSON.parse(row.detail) : null }));
}

test("a wrong password for an existing account audits invalid_password without leaking secrets", async (t) => {
  const { base, db } = await makeApp(t);
  await call(base, "/v1/auth/register", { body: { email: "ali@nojin.example", name: "Ali", password: PASS, organizationName: "Farm" }, expect: 201 });
  await call(base, "/v1/auth/login", { body: { email: "ali@nojin.example", password: "wrong-password" }, expect: 401 });

  const rows = failedLogins(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action, "auth.login.failed");
  assert.ok(rows[0].actor_id, "the existing account id is recorded (detection across accounts)");
  assert.equal(rows[0].entity_id, rows[0].actor_id);
  assert.equal(rows[0].detail.reason, "invalid_password");
  assert.ok(rows[0].detail.ip, "the client ip is recorded for credential-stuffing detection");
  assert.ok(!JSON.stringify(rows[0].detail).includes("wrong-password"), "the attempted password is never stored");
  assert.ok(!JSON.stringify(rows[0].detail).includes("ali@nojin.example"), "the email text is never stored");
});

test("an unknown account audits unknown_account with no actor", async (t) => {
  const { base, db } = await makeApp(t);
  await call(base, "/v1/auth/login", { body: { email: "ghost@nojin.example", password: "whatever" }, expect: 401 });
  const rows = failedLogins(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].detail.reason, "unknown_account");
  assert.equal(rows[0].actor_id, null, "no account id exists for an unknown email");
});

test("an inactive account audits inactive_account", async (t) => {
  const { base, db } = await makeApp(t);
  await call(base, "/v1/auth/register", { body: { email: "inactive@nojin.example", name: "Xiao Min", password: PASS, organizationName: "Farm" }, expect: 201 });
  db.prepare("UPDATE users SET status = 'inactive' WHERE email = ?").run("inactive@nojin.example");
  await call(base, "/v1/auth/login", { body: { email: "inactive@nojin.example", password: PASS }, expect: 401 });
  const rows = failedLogins(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].detail.reason, "inactive_account");
});

test("failures then success: both event kinds land in the trail; the response stays generic", async (t) => {
  const { base, db } = await makeApp(t);
  await call(base, "/v1/auth/register", { body: { email: "sara@nojin.example", name: "Sara", password: PASS, organizationName: "Farm" }, expect: 201 });
  const failed = await fetch(base + "/v1/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "sara@nojin.example", password: "nope" }) });
  assert.equal(failed.status, 401);
  const failedBody = await failed.json();
  assert.equal(failedBody.error.code, "invalid_credentials", "the 401 envelope is unchanged by the audit slice");
  await call(base, "/v1/auth/login", { body: { email: "sara@nojin.example", password: PASS }, expect: 200 });

  const failures = db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.login.failed'").get();
  const logins = db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.login'").get();
  const registrations = db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.register'").get();
  assert.equal(Number(failures.n), 1);
  assert.equal(Number(logins.n), 1, "the successful login is audited as auth.login");
  assert.equal(Number(registrations.n), 1, "the registration is still audited as auth.register");
});
