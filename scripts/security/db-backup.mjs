/**
 * SQLite backup & verification (NOJIN SHIELD S10 first slice — finding F-07:
 * "SQLite without at-rest encryption/backup"). Stdlib only (node:sqlite).
 *
 * Honesty by construction: this slice closes the BACKUP half of F-07. At-rest
 * encryption stays open and is NOT claimed here (the encryption decision is
 * owner-gated infrastructure work, P6/U-01).
 *
 * The backup uses SQLite `VACUUM INTO` — a consistent, compacted snapshot of
 * the live database (the node:sqlite DatabaseSync in this Node exposes no
 * online-backup API). The copy is then opened and verified with
 * `PRAGMA integrity_check` before it is accepted; a backup that does not
 * verify is deleted, never counted. Old backups beyond --keep are pruned.
 *
 * Usage:
 *   node scripts/security/db-backup.mjs                        # default DB → artifacts/backups
 *   node scripts/security/db-backup.mjs --db PATH --out DIR    # explicit paths
 *   node scripts/security/db-backup.mjs --keep 14              # retention window
 *
 * The database file is resolved like services/api (NOJIN_DB env, else
 * databases/api/nojin.db relative to the repo root).
 *
 * Run: node --test scripts/security/db-backup.test.mjs
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export const DEFAULT_KEEP = 7;

/** Resolve the source database path exactly like services/api/src/db.mjs. */
export function resolveDbPath(args = {}) {
  if (args.db) return resolve(args.db);
  if (process.env.NOJIN_DB) return resolve(process.env.NOJIN_DB);
  return resolve(process.cwd(), "databases", "api", "nojin.db");
}

/** List existing backup files (newest first by name timestamp). */
export function listBackups(outDir) {
  if (!existsSync(outDir)) return [];
  return readdirSync(outDir)
    .filter((name) => /^nojin-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:\.\d+)?Z\.db$/u.test(name))
    .sort()
    .reverse()
    .map((name) => join(outDir, name));
}

/**
 * Create one verified backup. Returns { target, bytes, kept }.
 * Throws (and cleans the partial copy) when any step fails.
 */
export function backupDatabase({ dbPath, outDir, keep = DEFAULT_KEEP, now = new Date() }) {
  if (!existsSync(dbPath)) {
    throw new Error(`database not found: ${dbPath}`);
  }
  const stamp = now.toISOString().replace(/:/gu, "-");
  const target = join(outDir, `nojin-backup-${stamp}.db`);
  const partial = `${target}.partial`;
  mkdirSync(outDir, { recursive: true });

  // 1. Consistent snapshot via VACUUM INTO (single transaction, compacted).
  const source = new DatabaseSync(dbPath, { readOnly: true });
  try {
    source.exec(`VACUUM INTO '${partial.replaceAll("'", "''")}'`);
  } finally {
    source.close();
  }

  // 2. Verify the copy before accepting it — a corrupt backup is worse than none.
  let integrity;
  try {
    const copy = new DatabaseSync(partial, { readOnly: true });
    try {
      integrity = copy.prepare("PRAGMA integrity_check").get();
    } finally {
      copy.close();
    }
  } catch (error) {
    rmSync(partial, { force: true });
    throw new Error(`backup copy could not be opened for verification: ${error?.message ?? error}`);
  }
  if (!integrity || integrity.integrity_check !== "ok") {
    rmSync(partial, { force: true });
    throw new Error(`integrity_check failed on the backup copy: ${JSON.stringify(integrity ?? null)}`);
  }

  // 3. Rename the verified copy into its retention-managed name.
  try {
    renameSync(partial, target);
  } catch (error) {
    rmSync(partial, { force: true });
    throw error;
  }

  // 4. Retention: prune backups beyond --keep (oldest first).
  const backups = listBackups(outDir);
  for (const old of backups.slice(keep)) {
    rmSync(old, { force: true });
  }

  return { target, bytes: statSync(target).size, kept: Math.min(backups.length, keep) };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log("node scripts/security/db-backup.mjs [--db PATH] [--out DIR] [--keep N]");
  } else {
    const args = {};
    for (let i = 0; i < argv.length; i += 1) {
      if (argv[i] === "--db") args.db = argv[i + 1];
      else if (argv[i] === "--out") args.out = argv[i + 1];
      else if (argv[i] === "--keep") args.keep = Number.parseInt(argv[i + 1], 10);
    }
    const outDir = resolve(args.out ?? process.cwd(), "artifacts", "backups");
    try {
      const result = backupDatabase({
        dbPath: resolveDbPath(args),
        outDir,
        keep: Number.isSafeInteger(args.keep) && args.keep >= 1 ? args.keep : DEFAULT_KEEP,
      });
      console.log(`db-backup: PASS — verified backup at ${result.target} (${result.bytes} bytes, ${result.kept} kept)`);
    } catch (error) {
      console.error(`db-backup: FAIL — ${String(error?.message ?? error)}`);
      process.exitCode = 1;
    }
  }
}
