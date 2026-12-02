/**
 * Security-events report (NOJIN SHIELD S14 first slice — finding F-08: "no
 * central security logging/alerting; audit rows live in the same DB without
 * retention/export"). Stdlib only (node:sqlite).
 *
 * Honesty: this slice does NOT install a SIEM and does NOT claim detection
 * coverage. It makes the EXISTING audit trail queryable as a security-events
 * stream — a read-only report over the committed `audit` table:
 *
 *   - classifies every audited action into its security family (auth, mfa,
 *     identity, hydroma, data, economy),
 *   - summarises authentication events over a window (login success/FAILED,
 *     MFA enroll/confirm/challenge/disable),
 *   - emits a JSON report a deployment can ship to any collector as-is.
 *
 * The rules a deployed deployment SHOULD alert on are documented in
 * security/nojin-shield/14-monitoring/detection-rules.md; the failed-login
 * event itself (`auth.login.failed`, S14 slice) is written by the login route.
 *
 * Usage:
 *   node scripts/security/security-events.mjs                     # default DB, 24h window
 *   node scripts/security/security-events.mjs --db PATH --since 7d
 *   node scripts/security/security-events.mjs --format summary
 *
 * Run: node --test scripts/security/security-events.test.mjs
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { resolveDbPath } from "./db-backup.mjs";

/** Action families (prefix → family) used to classify the audit stream. */
export const ACTION_FAMILIES = [
  { prefix: "auth.", family: "auth" },
  { prefix: "mfa.", family: "mfa" },
  { prefix: "member.", family: "identity" },
  { prefix: "user.", family: "identity" },
  { prefix: "organization.", family: "identity" },
  { prefix: "hydroma.", family: "hydroma" },
  { prefix: "dataset.", family: "data" },
  { prefix: "soil.", family: "data" },
  { prefix: "territory.", family: "data" },
  { prefix: "mrv.", family: "data" },
  { prefix: "env.", family: "data" },
  { prefix: "ecocoin.", family: "economy" },
  { prefix: "hic.", family: "economy" },
  { prefix: "product.", family: "market" },
  { prefix: "seller.", family: "market" },
  { prefix: "platform.", family: "platform" },
  { prefix: "owner.seed.", family: "platform" },
  { prefix: "project.", family: "work" },
  { prefix: "cropCycle.", family: "work" },
];

export function classifyAction(action) {
  const match = ACTION_FAMILIES.find((entry) => action.startsWith(entry.prefix));
  return match?.family ?? "other";
}

export function parseSince(value) {
  if (!value) return 24 * 60 * 60 * 1000;
  const match = /^(\d+)([hdwm])?$/u.exec(String(value));
  if (!match) throw new Error(`invalid --since value: ${value} (use forms like 24h, 7d, 2w)`);
  const unit = { h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000, w: 7 * 24 * 60 * 60 * 1000, m: 30 * 24 * 60 * 60 * 1000 }[match[2] ?? "h"];
  return Number(match[1]) * unit;
}

/** Read-only security-events report over the audit trail. */
export function securityEvents({ dbPath, sinceMs = 24 * 60 * 60 * 1000, now = new Date(), failedLoginLimit = 100 } = {}) {
  const path = resolve(dbPath);
  if (!existsSync(path)) {
    throw new Error(`database not found: ${path}`);
  }
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const since = new Date(now.getTime() - sinceMs).toISOString();
    const until = now.toISOString();
    const rows = db
      .prepare("SELECT action, COUNT(*) AS n, MAX(at) AS lastAt FROM audit WHERE at >= ? AND at <= ? GROUP BY action ORDER BY n DESC, action")
      .all(since, until);
    const total = rows.reduce((sum, row) => sum + Number(row.n), 0);
    const byFamily = {};
    for (const row of rows) {
      const family = classifyAction(row.action);
      byFamily[family] = (byFamily[family] ?? 0) + Number(row.n);
    }
    const failed = db
      .prepare("SELECT at, org_id, actor_id, entity_id, detail FROM audit WHERE action = 'auth.login.failed' AND at >= ? AND at <= ? ORDER BY at DESC LIMIT ?")
      .all(since, until, failedLoginLimit)
      .map((row) => {
        let detail = null;
        try { detail = row.detail ? JSON.parse(row.detail) : null; } catch { detail = { unparsed: true }; }
        return { at: row.at, actorId: row.actor_id, entityId: row.entity_id, reason: detail?.reason ?? null, ip: detail?.ip ?? null };
      });
    return {
      generatedAt: now.toISOString(),
      dbPath: path,
      window: { since, until: now.toISOString() },
      total,
      byFamily,
      actions: rows.map((row) => ({ action: row.action, family: classifyAction(row.action), count: Number(row.n), lastAt: row.lastAt })),
      authentication: {
        failedLogins: failed.length,
        failedLoginSample: failed,
      },
    };
  } finally {
    db.close();
  }
}

function renderSummary(report) {
  const lines = [
    `security-events: ${report.total} audited events since ${report.window.since}`,
    `families: ${Object.entries(report.byFamily).map(([family, count]) => `${family}=${count}`).join(", ") || "(none)"}`,
  ];
  for (const action of report.actions.slice(0, 15)) {
    lines.push(`  ${String(action.count).padStart(5)}  ${action.action} (last ${action.lastAt})`);
  }
  lines.push(`authentication: ${report.authentication.failedLogins} failed login(s) in window`);
  return lines.join("\n");
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  try {
    const report = securityEvents({
      dbPath: value("--db") ? resolve(value("--db")) : resolveDbPath({}),
      sinceMs: parseSince(value("--since")),
    });
    if (value("--format") === "summary") {
      console.log(renderSummary(report));
    } else {
      console.log(JSON.stringify(report, null, 2));
    }
  } catch (error) {
    console.error(`security-events: FAIL — ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
