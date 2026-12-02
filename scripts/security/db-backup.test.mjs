/**
 * Tests for the S10 backup gate (scripts/security/db-backup.mjs).
 * node:test, stdlib only — same conventions as the other security-script suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { backupDatabase, listBackups, resolveDbPath, DEFAULT_KEEP } from "./db-backup.mjs";

function scratchDb(dir, name = "nojin.db") {
  const dbPath = join(dir, name);
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL)");
  db.prepare("INSERT INTO probe (label) VALUES (?)").run("don-estate");
  db.close();
  return dbPath;
}

test("backupDatabase creates an integrity-verified snapshot containing the source rows", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-backup-"));
  try {
    const dbPath = scratchDb(dir);
    const outDir = join(dir, "backups");
    const result = backupDatabase({ dbPath, outDir, now: new Date("2026-12-02T10:00:00Z") });
    assert.ok(existsSync(result.target), "backup file must exist");
    assert.ok(result.bytes > 0, "backup must be non-empty");

    const copy = new DatabaseSync(result.target, { readOnly: true });
    const row = copy.prepare("SELECT label FROM probe ORDER BY id DESC LIMIT 1").get();
    copy.close();
    assert.equal(row.label, "don-estate", "the snapshot must carry the source rows");

    assert.equal(listBackups(outDir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("backupDatabase refuses a missing database and never writes a backup", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-backup-"));
  try {
    const outDir = join(dir, "backups");
    assert.throws(() => backupDatabase({ dbPath: join(dir, "missing.db"), outDir }), /database not found/u);
    assert.equal(listBackups(outDir).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a corrupt snapshot is deleted, never accepted as a backup", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-backup-"));
  try {
    const dbPath = scratchDb(dir);
    const outDir = join(dir, "backups");
    const originalExec = DatabaseSync.prototype.exec;
    // Force the verification read to fail on the partial copy.
    DatabaseSync.prototype.exec = function patched(sql) {
      if (String(sql).startsWith("VACUUM INTO")) {
        // let the snapshot happen, then corrupt the copy before verification
        const result = originalExec.call(this, sql);
        const partial = String(sql).match(/VACUUM INTO '([^']+)'/u)?.[1];
        if (partial) {
          writeFileSync(partial, "this is not a database");
        }
        return result;
      }
      return originalExec.call(this, sql);
    };
    try {
      assert.throws(() => backupDatabase({ dbPath, outDir }), /verification|integrity/u);
    } finally {
      DatabaseSync.prototype.exec = originalExec;
    }
    const leftovers = readdirSync(outDir).filter((name) => name.endsWith(".partial") || name.endsWith(".db"));
    assert.equal(leftovers.length, 0, "no partial or unverified backup may survive");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("retention prunes backups beyond --keep, oldest first", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-backup-"));
  try {
    const dbPath = scratchDb(dir);
    const outDir = join(dir, "backups");
    for (const hour of ["09", "10", "11"]) {
      backupDatabase({ dbPath, outDir, now: new Date(`2026-12-02T${hour}:00:00Z`) });
    }
    assert.equal(listBackups(outDir).length, 3);
    backupDatabase({ dbPath, outDir, keep: 2, now: new Date("2026-12-02T12:00:00Z") });
    const kept = listBackups(outDir);
    assert.equal(kept.length, 2, "only --keep newest backups survive");
    assert.ok(kept[0].includes("T12-00-00"), "newest first");
    assert.ok(!existsSync(join(outDir, "nojin-backup-2026-12-02T09-00-00Z.db")), "oldest pruned");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveDbPath mirrors services/api precedence (arg > env > default)", () => {
  const previous = process.env.NOJIN_DB;
  try {
    delete process.env.NOJIN_DB;
    assert.ok(resolveDbPath({}).endsWith(join("databases", "api", "nojin.db")));
    process.env.NOJIN_DB = "/tmp/env-db.sqlite";
    assert.equal(resolveDbPath({}), resolve("/tmp/env-db.sqlite"));
    assert.equal(resolveDbPath({ db: "/tmp/arg-db.sqlite" }), resolve("/tmp/arg-db.sqlite"));
  } finally {
    if (previous === undefined) delete process.env.NOJIN_DB;
    else process.env.NOJIN_DB = previous;
  }
  assert.equal(DEFAULT_KEEP, 7);
});
