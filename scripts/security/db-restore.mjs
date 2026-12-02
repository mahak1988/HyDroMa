/**
 * SQLite restore & recovery drill (NOJIN SHIELD S15 first slice — risk R-07
 * second half "backup + restore test"; AC-17/AC-18 groundwork). Stdlib only
 * (node:sqlite).
 *
 * A backup without a proven restore path is not recovery. This script closes
 * the loop the S10 backup gate opened:
 *
 *   1. verify a backup file with `PRAGMA integrity_check` (fail-closed),
 *   2. restore it over a target path (staged copy + atomic rename),
 *   3. re-verify the restored file,
 *   4. parity-check table row counts between the source DB and the restore.
 *
 * The `--drill` mode runs the full round trip — backup → restore into a TEMP
 * file → parity — without ever touching the live database file. It is the
 * command the incident-response plan names as the recovery rehearsal.
 *
 * Usage:
 *   node scripts/security/db-restore.mjs --verify PATH          # verify only
 *   node scripts/security/db-restore.mjs --from B --to T        # restore
 *   node scripts/security/db-restore.mjs --force                # overwrite --to
 *   node scripts/security/db-restore.mjs --drill                # rehearsal round trip
 *
 * The database file is resolved like services/api (NOJIN_DB env, else
 * databases/api/nojin.db relative to the repo root) — same convention as the
 * S10 backup script.
 *
 * Run: node --test scripts/security/db-restore.test.mjs
 */
import { DatabaseSync } from "node:sqlite";
import { copyFileSync, existsSync, mkdtempSync, renameSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { backupDatabase, resolveDbPath } from "./db-backup.mjs";

/** Resolve the source database path exactly like services/api/src/db.mjs. */
export function resolveLiveDbPath(args = {}) {
  return resolveDbPath(args);
}

/** Fail-closed verification: integrity_check must return exactly "ok". */
export function verifyBackup(dbPath) {
  if (!existsSync(dbPath)) {
    throw new Error(`restore source not found: ${dbPath}`);
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const row = db.prepare("PRAGMA integrity_check").get();
    const integrity = row?.["integrity_check"] ?? "error";
    if (integrity !== "ok") {
      throw new Error(`restore source failed integrity_check: ${integrity}`);
    }
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);
    return { dbPath: resolve(dbPath), bytes: statSync(dbPath).size, integrity, tables };
  } finally {
    db.close();
  }
}

/** Row-count parity between two databases — the restore's content witness. */
export function parityCheck(sourcePath, restoredPath) {
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  const restored = new DatabaseSync(restoredPath, { readOnly: true });
  try {
    const tables = source
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);
    return tables.map((table) => {
      const counted = (db, name) => {
        if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name)) return null;
        const count = db.prepare(`SELECT COUNT(*) AS n FROM "${name.replaceAll('"', '""')}"`).get();
        return Number(count.n);
      };
      const sourceRows = counted(source, table);
      const restoredRows = counted(restored, table);
      return { table, sourceRows, restoredRows, equal: sourceRows === restoredRows && sourceRows !== null };
    });
  } finally {
    source.close();
    restored.close();
  }
}

/**
 * Restore a verified backup over a target path. The target is written
 * atomically (staged copy → verify → rename) and an existing target is only
 * replaced with an explicit `force` (a restore must never silently clobber).
 */
export function restoreDatabase({ fromPath, toPath, force = false }) {
  const verified = verifyBackup(fromPath);
  if (existsSync(toPath) && !force) {
    throw new Error(`restore target already exists (use --force): ${toPath}`);
  }
  const staging = `${toPath}.restoring`;
  rmSync(staging, { force: true });
  copyFileSync(fromPath, staging);
  try {
    const reverified = verifyBackup(staging);
    if (reverified.integrity !== "ok") {
      throw new Error(`staged restore failed integrity_check: ${reverified.integrity}`);
    }
    renameSync(staging, toPath);
  } catch (error) {
    rmSync(staging, { force: true });
    throw error;
  }
  const parity = parityCheck(fromPath, toPath);
  const ok = parity.length > 0 && parity.every((row) => row.equal);
  return { fromPath: verified.dbPath, toPath: resolve(toPath), bytes: statSync(toPath).size, tables: verified.tables.length, parity, ok };
}

/**
 * Recovery rehearsal: backup the live DB, restore the snapshot into a TEMP
 * file and parity-check it. The live database file is never written.
 */
export function restoreDrill({ dbPath, outDir, keep = undefined, now = new Date() } = {}) {
  const source = dbPath ?? resolveLiveDbPath();
  if (!existsSync(source)) {
    throw new Error(`database not found: ${source}`);
  }
  const drillDir = outDir ?? mkdtempSync(join(tmpdir(), "nojin-drill-"));
  const createdDrillDir = outDir ? false : true;
  try {
    const backup = backupDatabase({ dbPath: source, outDir: drillDir, ...(keep === undefined ? {} : { keep }), now });
    const restoredPath = join(drillDir, "drill-restored.db");
    const result = restoreDatabase({ fromPath: backup.target, toPath: restoredPath });
    // The rehearsal's decisive witness is parity between the LIVE database and
    // the restored copy (backup↔restored equality alone would be a byte-copy
    // tautology): a snapshot that lost rows must fail the drill.
    const liveParity = parityCheck(source, restoredPath);
    const liveOk = liveParity.length > 0 && liveParity.every((row) => row.equal);
    // The rehearsal's own artifacts are temporary: they are deleted once the
    // evidence (parity rows) has been captured.
    rmSync(restoredPath, { force: true });
    return {
      source: resolve(source),
      backup: backup.target,
      tables: result.tables,
      parity: liveParity,
      ok: result.ok && liveOk,
    };
  } finally {
    if (createdDrillDir) rmSync(drillDir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  try {
    if (args.includes("--verify")) {
      const verified = verifyBackup(resolve(value("--verify")));
      console.log(`db-restore: verified ${verified.dbPath} (${verified.bytes} bytes, ${verified.tables.length} tables, integrity ${verified.integrity})`);
    } else if (args.includes("--drill")) {
      const result = restoreDrill({ dbPath: value("--db") ? resolve(value("--db")) : undefined, outDir: value("--out") ? resolve(value("--out")) : undefined, keep: value("--keep") ? Number(value("--keep")) : undefined });
      const failed = result.parity.filter((row) => !row.equal);
      console.log(`db-restore: drill ${result.ok ? "PASS" : "FAIL"} — ${result.tables} tables restored from ${result.backup}`);
      if (failed.length) {
        for (const row of failed) console.error(`  parity mismatch: ${row.table} source=${row.sourceRows} restored=${row.restoredRows}`);
        process.exit(1);
      }
    } else if (args.includes("--from") || args.includes("--to")) {
      const result = restoreDatabase({ fromPath: resolve(value("--from")), toPath: resolve(value("--to")), force: args.includes("--force") });
      console.log(`db-restore: restored ${result.fromPath} → ${result.toPath} (${result.bytes} bytes, ${result.tables} tables, parity ${result.ok ? "equal" : "MISMATCH"})`);
      if (!result.ok) process.exit(1);
    } else {
      console.error("db-restore: nothing to do. Use --verify PATH, --from B --to T [--force], or --drill.");
      console.error("db-restore: the drill is the recovery rehearsal — it never writes the live database.");
      process.exit(2);
    }
  } catch (error) {
    console.error(`db-restore: FAIL — ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
