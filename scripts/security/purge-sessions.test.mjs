/**
 * Tests for the NS-M-006 expired-session purge script
 * (scripts/security/purge-sessions.mjs).
 * node:test, stdlib only — same conventions as the other security suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { countExpiredSessionsFile, purgeExpiredSessionsFile, resolveDbPath } from "./purge-sessions.mjs";

function scratchDb(dir, name = "nojin.db") {
  const dbPath = join(dir, name);
  const db = new DatabaseSync(dbPath);
  db.exec(
    "CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
  );
  const insert = db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)");
  insert.run("expired-a", "u1", "2026-01-01T00:00:00.000Z", "2026-01-08T00:00:00.000Z");
  insert.run("expired-b", "u1", "2026-01-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z");
  insert.run("live-a", "u1", "2026-06-01T00:00:00.000Z", "2099-01-01T00:00:00.000Z");
  db.close();
  return dbPath;
}

test("resolveDbPath honours args, env and the repo default in order", () => {
  assert.equal(resolveDbPath({ db: "/tmp/x.db" }), resolve("/tmp/x.db"));
  const previous = process.env.NOJIN_DB;
  try {
    process.env.NOJIN_DB = "/tmp/env.db";
    assert.equal(resolveDbPath(), resolve("/tmp/env.db"));
    assert.equal(resolveDbPath({ db: "/tmp/x.db" }), resolve("/tmp/x.db"), "explicit args win over env");
  } finally {
    if (previous === undefined) delete process.env.NOJIN_DB; else process.env.NOJIN_DB = previous;
  }
});

test("countExpiredSessionsFile reports without deleting; purge removes exactly the expired rows", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-purge-"));
  const dbPath = scratchDb(dir);
  const nowIso = "2026-06-02T00:00:00.000Z";
  assert.equal(countExpiredSessionsFile({ dbPath, nowIso }).expired, 2, "two rows are expired at the cutoff");
  const { deleted } = purgeExpiredSessionsFile({ dbPath, nowIso });
  assert.equal(deleted, 2, "exactly the two expired rows are purged");
  const db = new DatabaseSync(dbPath);
  const remaining = db.prepare("SELECT token_hash FROM sessions ORDER BY token_hash").all().map((r) => r.token_hash);
  db.close();
  assert.deepEqual(remaining, ["live-a"], "the live session survives");
  assert.equal(purgeExpiredSessionsFile({ dbPath, nowIso }).deleted, 0, "a second sweep is a no-op");
});

test("both operations fail closed on a missing database file", () => {
  const missing = join(tmpdir(), `nojin-missing-${Date.now()}.db`);
  assert.throws(() => countExpiredSessionsFile({ dbPath: missing }), /database not found/);
  assert.throws(() => purgeExpiredSessionsFile({ dbPath: missing }), /database not found/);
});
