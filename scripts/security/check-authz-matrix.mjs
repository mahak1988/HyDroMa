/**
 * Authorization matrix guardrail (NOJIN SHIELD S6 first slice — L03 gap "no
 * formal authZ test inventory per endpoint"; program AC-07 groundwork).
 * Stdlib only, no new dependencies.
 *
 * The S8 api-surface guardrail (`check-api-surface.mjs`) locks the PUBLIC
 * surface to a reviewed allowlist. This guardrail completes the picture for
 * EVERY route and fails closed on authorization drift:
 *
 *   G1 — a WRITE-method route (POST/PATCH/PUT/DELETE) must never be public
 *        unless it is on the reviewed public-write allowlist below (the auth
 *        lifecycle routes). A public write route that mutates data is a
 *        fail-open and can only exist with an explicit, reviewed entry.
 *   G2 — a route whose handler uses the `requireWrite(...)` role gate must be
 *        authenticated (a write gate on a public route is meaningless).
 *   G3 — every public route must carry an abuse-control witness: a
 *        `publicBucket` (compute/metadata limiter), in-handler `rate.*`
 *        limiter usage, or membership in the reviewed no-limiter exception
 *        list (`GET /health` liveness, `POST /v1/auth/logout` stateless
 *        cookie clear — neither touches data).
 *
 * `--write` regenerates the committed authorization matrix document
 * (security/nojin-shield/06-authorization/authorization-matrix.md): one row
 * per route with access class, rate bucket, write gate, org scoping and the
 * audited action — the per-endpoint authZ inventory the S0 gap analysis
 * registered as missing.
 *
 * Parser honesty: route extraction reuses the api-surface chunker (chunk =
 * one `route(` registration; the handler body sits inside its chunk, so
 * `requireWrite(`/`orgFrom(`/`rate.` markers are handler-level facts). The
 * chunker's known limitation (a comment mentioning `auth: true` inside a
 * chunk) applies here too — none exists today.
 *
 * Usage:
 *   node scripts/security/check-authz-matrix.mjs          # guardrail (exit 1 on drift)
 *   node scripts/security/check-authz-matrix.mjs --write  # regenerate matrix doc
 *
 * Run: node --test scripts/security/check-authz-matrix.test.mjs
 */
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { classifyRoutes, collectApiSurface } from "./check-api-surface.mjs";

export const PUBLIC_WRITE_ALLOWLIST = [
  { method: "POST", path: "/v1/auth/register", justification: "public registration; per-IP limiter counts every attempt" },
  { method: "POST", path: "/v1/auth/login", justification: "public login; per-IP limiter counts failures" },
  { method: "POST", path: "/v1/auth/logout", justification: "stateless cookie clear; no data mutation" },
  { method: "POST", path: "/v1/auth/accept-invite", justification: "public invite redemption; one-time hashed token + limiter" },
  // POST-as-compute semantics: deterministic local calculators, no data mutation,
  // 64 KB body cap + compute-bucket limiter (reviewed in the S8 allowlist).
  { method: "POST", path: "/v1/science/gdd", justification: "POST-as-compute: deterministic local calculator, no data mutation; compute-bucket limited" },
  { method: "POST", path: "/v1/science/et0", justification: "POST-as-compute: deterministic local calculator, no data mutation; compute-bucket limited" },
];

export const NO_LIMITER_EXCEPTIONS = [
  { method: "GET", path: "/health", justification: "liveness probe; no data, no compute" },
  { method: "POST", path: "/v1/auth/logout", justification: "stateless cookie clear; cheaper than any limiter" },
];

const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);
const key = (route) => `${route.method} ${route.path}`;

/** Handler-level facts from the same route chunks the api-surface chunker yields. */
function enrichRoutes(sourceText) {
  const marker = "route(";
  const positions = [];
  let index = sourceText.indexOf(marker);
  while (index >= 0) {
    positions.push(index);
    index = sourceText.indexOf(marker, index + marker.length);
  }
  return positions.map((start, i) => {
    const chunk = sourceText.slice(start, i + 1 < positions.length ? positions[i + 1] : sourceText.length);
    return {
      publicBucket: /publicBucket:\s*"(\w+)"/u.exec(chunk)?.[1] ?? null,
      writeGate: chunk.includes("requireWrite("),
      orgScoped: chunk.includes("orgFrom("),
      limiterUsed: /rate\.(retryAfter|hit|reset)/u.test(chunk),
      auditAction: /action:\s*"([^"]+)"/u.exec(chunk)?.[1] ?? null,
    };
  });
}

/** Build the full authorization matrix: one row per registered route.
 * `staleAllowlistCheck` (default true) additionally verifies that every
 * public-write allowlist entry still matches a registered route; fixture
 * callers with synthetic route sets may disable it. */
export function buildAuthzMatrix(root = process.cwd(), { staleAllowlistCheck = true } = {}) {
  const surface = collectApiSurface(root);
  const srcDir = path.join(root, "services", "api", "src");
  const rows = [];
  for (const file of ["server.mjs", ...readdirSync(path.join(srcDir, "domains")).filter((f) => f.endsWith(".mjs")).map((f) => `domains/${f}`)]) {
    const text = readFileSync(path.join(srcDir, file), "utf8");
    const classified = classifyRoutes(text);
    const enriched = enrichRoutes(text);
    if (classified.length !== enriched.length) {
      throw new Error(`chunk alignment failed in ${file} (${classified.length} vs ${enriched.length})`);
    }
    classified.forEach((route, i) => {
      const extra = enriched[i];
      rows.push({
        method: route.method,
        path: route.path,
        file: `services/api/src/${file}`,
        authed: route.authed,
        public: !route.authed,
        ...extra,
        writeMethod: WRITE_METHODS.has(route.method),
      });
    });
  }
  const byKey = new Map(rows.map((row) => [key(row), row]));
  const isAllowlisted = (route, list) => list.some((entry) => entry.method === route.method && entry.path === route.path);
  const violations = [];
  for (const row of rows) {
    const id = `${row.method} ${row.path}`;
    if (row.public && row.writeMethod && !isAllowlisted(row, PUBLIC_WRITE_ALLOWLIST)) {
      violations.push({ rule: "G1", route: id, reason: "public WRITE-method route outside the reviewed public-write allowlist" });
    }
    if (row.public && row.writeGate) {
      violations.push({ rule: "G2", route: id, reason: "requireWrite role gate on a public route is meaningless — route must be authenticated" });
    }
    if (row.public && !row.publicBucket && !row.limiterUsed && !isAllowlisted(row, NO_LIMITER_EXCEPTIONS)) {
      violations.push({ rule: "G3", route: id, reason: "public route without a rate bucket, limiter usage or reviewed exception" });
    }
  }
  // Cross-check: every public-write allowlist entry must still exist as a route.
  if (staleAllowlistCheck) {
    for (const entry of PUBLIC_WRITE_ALLOWLIST) {
      if (!byKey.has(key(entry))) violations.push({ rule: "G1", route: key(entry), reason: "allowlist entry has no matching route (stale allowlist)" });
    }
  }
  return {
    total: rows.length,
    rows,
    publicCount: rows.filter((row) => row.public).length,
    writeGated: rows.filter((row) => row.writeGate).length,
    violations,
    ok: violations.length === 0,
    allowlistPublicWrite: PUBLIC_WRITE_ALLOWLIST,
    noLimiterExceptions: NO_LIMITER_EXCEPTIONS,
  };
}

/** Regenerate the committed authorization-matrix document. */
export function writeMatrix(root = process.cwd(), result = buildAuthzMatrix(root)) {
  const rel = (p) => path.relative(root, p);
  const lines = [
    "# Authorization Matrix — per-endpoint authZ inventory (S6 first slice)",
    "",
    `**Generated** by \`scripts/security/check-authz-matrix.mjs --write\` — do not edit by hand.`,
    `Total routes: **${result.total}** · public: **${result.publicCount}** · write-role-gated: **${result.writeGated}**.`,
    "",
    "Access classes: **public** (no `{ auth: true }` — guarded by the S8 allowlist,",
    "`security/nojin-shield/08-api-security/api-inventory.md`) and **session**",
    "(fail-closed session check in the dispatch loop). The `write` column marks routes",
    "whose handler additionally enforces `requireWrite` (owner/admin/manager,",
    "`WRITE_ROLES` in `server.mjs`). `org` marks routes whose handler scopes every",
    "query by organization (`orgFrom`). `audit` is the trail action emitted on",
    "mutation (S14 detection input).",
    "",
    "## Guardrail rules (fail closed)",
    "",
    "| Rule | Meaning |",
    "|---|---|",
    "| G1 | A public WRITE-method route must be on the reviewed public-write allowlist |",
    "| G2 | A `requireWrite` route must be authenticated |",
    "| G3 | A public route needs a rate bucket, limiter usage or a reviewed exception |",
    "",
    "Public-write allowlist (the only sanctioned public mutations):",
    "",
    "| Method | Path | Justification |",
    "|---|---|---|",
    ...result.allowlistPublicWrite.map((entry) => `| ${entry.method} | \`${entry.path}\` | ${entry.justification} |`),
    "",
    "## All routes",
    "",
    "| Method | Path | Access | Rate | Write | Org | Audit action | File |",
    "|---|---|---|---|---|---|---|---|",
    ...result.rows
      .slice()
      .sort((a, b) => `${a.file}${a.path}`.localeCompare(`${b.file}${b.path}`))
      .map((row) => {
        const rate = row.publicBucket ?? (row.limiterUsed ? "per-IP limiter" : row.public ? "exception" : "authed");
        return `| ${row.method} | \`${row.path}\` | ${row.public ? "public" : "session"} | ${rate} | ${row.writeGate ? "write" : "—"} | ${row.orgScoped ? "org" : "—"} | ${row.auditAction ? `\`${row.auditAction}\`` : "—"} | ${row.file} |`;
      }),
    "",
    "## Role model (evidence pointers)",
    "",
    "- Role gate: `requireWrite(membership)` → `WRITE_ROLES` = owner/admin/manager",
    "  (`services/api/src/server.mjs`; witnesses `security.test.mjs`,",
    "  `tenant-isolation.test.mjs`, `seller-verification.test.mjs`).",
    "- Platform-owner capability gate: payments/HIC decisions require the explicit",
    "  `NOJIN_PLATFORM_OWNER_EMAILS` allowlist; empty list disables decisions",
    "  (fail-closed; `platform-capability-gate.test.mjs`).",
    "- Negative authZ coverage: `tenant-isolation.test.mjs` (cross-org read/write),",
    "  `security.test.mjs` (role gates), `exec-worker-security.test.mjs`",
    "  (execution boundary). This matrix is the *inventory*; the listed suites are",
    "  the behavioural witnesses (S17 validation stays open).",
    "",
  ];
  const target = path.join(root, "security", "nojin-shield", "06-authorization", "authorization-matrix.md");
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, lines.join("\n"));
  return rel(target);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const result = buildAuthzMatrix(process.cwd());
  console.log(`check-authz-matrix: ${result.total} routes, ${result.publicCount} public, ${result.writeGated} write-gated`);
  if (args.includes("--write")) {
    const target = writeMatrix(process.cwd(), result);
    console.log(`check-authz-matrix: matrix regenerated → ${target}`);
  }
  if (!result.ok) {
    console.error("check-authz-matrix: FAIL — authorization drift:");
    for (const violation of result.violations) console.error(`  [${violation.rule}] ${violation.route}: ${violation.reason}`);
    process.exit(1);
  }
  console.log("check-authz-matrix: PASS — no public write surface outside the allowlist, no ungated public route.");
}
