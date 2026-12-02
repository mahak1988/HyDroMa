/**
 * Tests for the S14 security-events report (scripts/security/security-events.mjs).
 * Uses the REAL audit schema (services/api/src/db.mjs openDatabase) so the
 * report is exercised against the production shape of the audit trail.
 * node:test, stdlib only — same conventions as the other security-script suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../../services/api/src/db.mjs";
import { classifyAction, parseSince, securityEvents, ACTION_FAMILIES } from "./security-events.mjs";

function seededDb(dir) {
  const dbPath = join(dir, "nojin.db");
  const db = openDatabase(dbPath);
  const t = (h, m) => new Date(Date.UTC(2026, 11, 3, h, m, 0)).toISOString();
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(null, "user_1", "auth.login", "user", "user_1", t(7, 10), null);
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(null, "user_2", "auth.login", "user", "user_2", t(7, 12), null);
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(null, null, "auth.login.failed", "user", null, t(7, 15), JSON.stringify({ reason: "unknown_account", ip: "203.0.113.10" }));
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(null, "user_1", "auth.login.failed", "user", "user_1", t(7, 16), JSON.stringify({ reason: "invalid_password", ip: "203.0.113.10" }));
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(null, "user_1", "mfa.enroll", "user_mfa", "user_1", t(7, 20), null);
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("org_1", "user_1", "hydroma.execute", "hydroma_runs", "run_1", t(7, 25), JSON.stringify({ attempt: 1, status: "FAILED" }));
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("org_1", "user_9", "totally.custom.event", "widget", "w1", t(7, 30), null);
  db.close();
  return dbPath;
}

test("classifyAction maps every audited action to its security family", () => {
  assert.equal(classifyAction("auth.login"), "auth");
  assert.equal(classifyAction("auth.login.failed"), "auth");
  assert.equal(classifyAction("mfa.challenge.failed"), "mfa");
  assert.equal(classifyAction("member.role"), "identity");
  assert.equal(classifyAction("hydroma.execute"), "hydroma");
  assert.equal(classifyAction("mrv.report.create"), "data");
  assert.equal(classifyAction("ecocoin.adjustment.execute"), "economy");
  assert.equal(classifyAction("totally.custom.event"), "other");
});

test("parseSince accepts windows and rejects garbage", () => {
  assert.equal(parseSince(undefined), 24 * 60 * 60 * 1000);
  assert.equal(parseSince("7d"), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseSince("2w"), 14 * 24 * 60 * 60 * 1000);
  assert.equal(parseSince("5h"), 5 * 60 * 60 * 1000);
  assert.throws(() => parseSince("yesterday"), /invalid --since/u);
});

test("securityEvents classifies the audit trail and reports failed logins", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-events-"));
  try {
    const dbPath = seededDb(dir);
    const report = securityEvents({ dbPath, sinceMs: 24 * 60 * 60 * 1000, now: new Date(Date.UTC(2026, 11, 3, 8, 0, 0)) });
    assert.equal(report.total, 7);
    assert.equal(report.byFamily.auth, 4);
    assert.equal(report.byFamily.mfa, 1);
    assert.equal(report.byFamily.hydroma, 1);
    assert.equal(report.byFamily.other, 1);
    assert.equal(report.authentication.failedLogins, 2);
    const reasons = report.authentication.failedLoginSample.map((row) => row.reason).sort();
    assert.deepEqual(reasons, ["invalid_password", "unknown_account"]);
    const failed = report.actions.find((row) => row.action === "auth.login.failed");
    assert.equal(failed.count, 2);
    assert.equal(failed.family, "auth");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the window filters events outside its bounds out", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-events-"));
  try {
    const dbPath = seededDb(dir);
    // now = 07:08 → window [06:38, 07:08]; every seeded event is stamped 07:10+
    // and must be excluded by the upper bound (no future leak into the report).
    const report = securityEvents({ dbPath, sinceMs: 30 * 60 * 1000, now: new Date(Date.UTC(2026, 11, 3, 7, 8, 0)) });
    assert.equal(report.total, 0, "events stamped after the report's `until` are excluded");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing database fails closed and the family registry stays explicit", () => {
  assert.throws(() => securityEvents({ dbPath: "/tmp/definitely-missing-nojin.db" }), /not found/u);
  assert.ok(ACTION_FAMILIES.length >= 15, "family registry is the documented mapping, not ad hoc");
});
