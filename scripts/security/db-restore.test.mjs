/**
 * Tests for the S15 restore & recovery-drill gate (scripts/security/db-restore.mjs).
 * node:test, stdlib only — same conventions as the other security-script suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backupDatabase } from "./db-backup.mjs";
import { parityCheck, restoreDatabase, restoreDrill, verifyBackup } from "./db-restore.mjs";

function scratchDb(dir, { name = "nojin.db", rows = 3 } = {}) {
  const dbPath = join(dir, name);
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL)");
  db.exec("CREATE TABLE second (id INTEGER PRIMARY KEY, note TEXT NOT NULL)");
  const insertProbe = db.prepare("INSERT INTO probe (label) VALUES (?)");
  const insertSecond = db.prepare("INSERT INTO second (note) VALUES (?)");
  for (let i = 1; i <= rows; i += 1) {
    insertProbe.run(`don-estate-${i}`);
    insertSecond.run(`note-${i}`);
  }
  db.close();
  return dbPath;
}

test("verifyBackup accepts a healthy database and refuses a missing or corrupt one", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-restore-"));
  try {
    const dbPath = scratchDb(dir);
    const verified = verifyBackup(dbPath);
    assert.equal(verified.integrity, "ok");
    assert.ok(verified.tables.includes("probe"));
    assert.ok(verified.tables.includes("second"));
    assert.ok(verified.bytes > 0);

    assert.throws(() => verifyBackup(join(dir, "missing.db")), /not found/u);
    const corrupt = join(dir, "corrupt.db");
    writeFileSync(corrupt, "this is not a database");
    assert.throws(() => verifyBackup(corrupt), /integrity_check|not a database|could not|unable/iu);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("restoreDatabase produces an identical, verified copy and refuses to clobber without force", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-restore-"));
  try {
    const dbPath = scratchDb(dir);
    const backup = backupDatabase({ dbPath, outDir: join(dir, "backups"), now: new Date("2026-12-03T08:00:00Z") });
    const target = join(dir, "restored.db");

    const result = restoreDatabase({ fromPath: backup.target, toPath: target });
    assert.equal(result.ok, true);
    assert.ok(existsSync(target));
    assert.ok(result.parity.every((row) => row.equal), JSON.stringify(result.parity));
    const restored = new DatabaseSync(target, { readOnly: true });
    const count = restored.prepare("SELECT COUNT(*) AS n FROM probe").get();
    restored.close();
    assert.equal(Number(count.n), 3, "restored copy carries the source rows");

    assert.throws(() => restoreDatabase({ fromPath: backup.target, toPath: target }), /already exists.*--force/u);
    const forced = restoreDatabase({ fromPath: backup.target, toPath: target, force: true });
    assert.equal(forced.ok, true, "explicit --force replaces the target");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("parityCheck reports divergence instead of hiding it", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-restore-"));
  try {
    const a = scratchDb(dir, { name: "a.db", rows: 3 });
    const b = scratchDb(dir, { name: "b.db", rows: 5 });
    const parity = parityCheck(a, b);
    const probe = parity.find((row) => row.table === "probe");
    assert.equal(probe.equal, false);
    assert.equal(probe.sourceRows, 3);
    assert.equal(probe.restoredRows, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("restore drill round-trips the live database without ever writing it", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-restore-"));
  try {
    const dbPath = scratchDb(dir, { name: "live.db", rows: 4 });
    const before = statSize(dbPath);
    const drill = restoreDrill({ dbPath, outDir: join(dir, "drill") });
    assert.equal(drill.ok, true, JSON.stringify(drill.parity));
    assert.ok(drill.parity.length >= 2, "both fixture tables are parity-checked");
    assert.equal(statSize(dbPath), before, "the live database file is untouched by the drill");
    assert.ok(!existsSync(join(dir, "drill", "drill-restored.db")), "rehearsal artifacts are cleaned up");
    assert.ok(existsSync(drill.backup), "the drill's backup stays as the evidence artifact");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a drill against a missing database fails closed", () => {
  const dir = mkdtempSync(join(tmpdir(), "nojin-restore-"));
  try {
    assert.throws(() => restoreDrill({ dbPath: join(dir, "missing.db") }), /database not found/u);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function statSize(path) {
  return statSync(path).size;
}
