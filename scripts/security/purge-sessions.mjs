/**
 * Expired-session purge (NOJIN SHIELD NS-M-006 trustee wave, 2026-12-04 —
 * finding A-02 in OWNER-TRUSTEE-REVIEW-AND-PLAN-2026-12-04.md: "sessions
 * survive forever when their token is never replayed").
 *
 * `readSession` in services/api/src/auth.mjs deletes an expired session only
 * when that exact token is presented again, so abandoned sessions accumulate
 * unboundedly. This maintenance script sweeps them on demand (cron-able);
 * auth.mjs exposes the same behaviour in-process as purgeExpiredSessions(db)
 * for a future server-internal sweeper.
 *
 * Usage:
 *   node scripts/security/purge-sessions.mjs                 # purge (default DB)
 *   node scripts/security/purge-sessions.mjs --dry-run       # report only
 *   node scripts/security/purge-sessions.mjs --db PATH       # explicit DB
 *
 * The database file is resolved exactly like services/api (NOJIN_DB env, else
 * databases/api/nojin.db relative to the repo root). Fail-closed: a missing
 * database exits non-zero and deletes nothing.
 *
 * Run: node --test scripts/security/purge-sessions.test.mjs
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

/** Resolve the database path exactly like services/api/src/db.mjs. */
export function resolveDbPath(args = {}) {
  if (args.db) return resolve(args.db);
  if (process.env.NOJIN_DB) return resolve(process.env.NOJIN_DB);
  return resolve(process.cwd(), "databases", "api", "nojin.db");
}

/**
 * Purge expired session rows. Returns { deleted }.
 * Fail-closed: throws when the database file does not exist or the sweep fails.
 */
export function purgeExpiredSessionsFile({ dbPath, nowIso = new Date().toISOString() } = {}) {
  if (!existsSync(dbPath)) {
    throw new Error(`database not found: ${dbPath}`);
  }
  const db = new DatabaseSync(dbPath);
  try {
    const result = db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(nowIso);
    return { deleted: Number(result.changes) };
  } finally {
    db.close();
  }
}

/** Report how many expired rows a purge would remove, without deleting. */
export function countExpiredSessionsFile({ dbPath, nowIso = new Date().toISOString() } = {}) {
  if (!existsSync(dbPath)) {
    throw new Error(`database not found: ${dbPath}`);
  }
  const db = new DatabaseSync(dbPath);
  try {
    const row = db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE expires_at < ?").get(nowIso);
    return { expired: Number(row.n) };
  } finally {
    db.close();
  }
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dbIndex = args.indexOf("--db");
  const dbPath = resolveDbPath({ db: dbIndex >= 0 ? args[dbIndex + 1] : undefined });
  try {
    if (dryRun) {
      const { expired } = countExpiredSessionsFile({ dbPath });
      console.log(`dry-run: ${expired} expired session(s) would be purged from ${dbPath}`);
    } else {
      const { deleted } = purgeExpiredSessionsFile({ dbPath });
      console.log(`purged ${deleted} expired session(s) from ${dbPath}`);
    }
  } catch (error) {
    console.error(`purge-sessions: ${error.message}`);
    process.exit(1);
  }
}
