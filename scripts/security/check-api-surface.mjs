/**
 * API-surface guardrail (NOJIN SHIELD S8 wave, P5; S0 finding F-05 + program
 * principle NS-P03 "Deny by Default"). Stdlib only.
 *
 * Every route registration in services/api/src is classified: a route is
 * PUBLIC exactly when its registration does not declare `{ auth: true }`
 * (the dispatch default is public; auth is opt-in per route). The canonical
 * allowlist below is the ONLY sanctioned public surface. A new public route
 * fails this check until it is reviewed and added here with a justification —
 * so the attack surface cannot grow silently.
 *
 * Parser honesty: routes are found by chunking source files on `route(`
 * registrations (one registration per chunk; comments inside a chunk that
 * merely mention `auth: true` would misclassify — no such comment exists
 * today; if one is added, reword it). `--write` regenerates the committed
 * inventory markdown.
 *
 * Usage:
 *   node scripts/security/check-api-surface.mjs          # guardrail (exit 1 on drift)
 *   node scripts/security/check-api-surface.mjs --write  # regenerate inventory doc
 *
 * Run: node --test scripts/security/check-api-surface.test.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const PUBLIC_ROUTE_ALLOWLIST = [
  { method: "GET", path: "/health", justification: "liveness probe; no data" },
  { method: "GET", path: "/v1/models", justification: "model registry metadata; static, payload-bounded" },
  { method: "GET", path: "/v1/stac/search", justification: "fixture-backed catalogue search; compute-bucket limited" },
  { method: "GET", path: "/v1/stac/collections/:id", justification: "fixture-backed catalogue read" },
  { method: "POST", path: "/v1/science/gdd", justification: "deterministic local calculator; compute-bucket limited, 64 KB body cap" },
  { method: "POST", path: "/v1/science/et0", justification: "deterministic local calculator; compute-bucket limited, 64 KB body cap" },
  { method: "POST", path: "/v1/auth/register", justification: "public registration; per-IP limiter, weak-password rejection" },
  { method: "POST", path: "/v1/auth/login", justification: "public login; per-IP limiter counts failures" },
  { method: "POST", path: "/v1/auth/logout", justification: "stateless cookie clear" },
  { method: "POST", path: "/v1/auth/accept-invite", justification: "public invite redemption; one-time hashed token + limiter" },
];

/** Normalise a route regex literal to a comparable path form. */
export function normalizePattern(regexLiteral) {
  let body = regexLiteral;
  // Strip enclosing slashes and flags: /^\/v1\/x$/u → ^\/v1\/x$
  const m = /^\/(.*)\/[a-z]*$/us.exec(body);
  if (m) body = m[1];
  body = body.replace(/^\^/u, "").replace(/\$$/u, "");
  body = body.replaceAll("\\/", "/");
  // Named groups (?<name>...) → :name (keeps paths self-documenting)
  body = body.replace(/\(\?<(\w+)>[^)]*\)/gu, ":$1");
  // Remaining non-capturing groups collapse to :param too
  body = body.replace(/\(\?:[^)]*\)/gu, ":param");
  return body;
}

/** Split a source file into route-registration chunks and classify each. */
export function classifyRoutes(sourceText) {
  const chunks = [];
  const marker = "route(";
  let index = sourceText.indexOf(marker);
  const positions = [];
  while (index >= 0) {
    positions.push(index);
    index = sourceText.indexOf(marker, index + marker.length);
  }
  for (let i = 0; i < positions.length; i += 1) {
    const chunk = sourceText.slice(positions[i], i + 1 < positions.length ? positions[i + 1] : sourceText.length);
    const method = /"([A-Z]+)"/u.exec(chunk)?.[1] ?? "?";
    // Route patterns in this codebase are anchored regex literals /^...$/u.
    const pattern = /\/\^[\s\S]*?\$\/[a-z]*/u.exec(chunk)?.[0] ?? "";
    chunks.push({
      method,
      pattern,
      path: normalizePattern(pattern),
      authed: /auth:\s*true/u.test(chunk),
    });
  }
  return chunks;
}

export function collectApiSurface(root = process.cwd()) {
  const srcDir = path.join(root, "services", "api", "src");
  const routes = [];
  for (const file of ["server.mjs", ...readdirSync(path.join(srcDir, "domains")).filter((f) => f.endsWith(".mjs")).map((f) => `domains/${f}`)]) {
    const text = readFileSync(path.join(srcDir, file), "utf8");
    for (const route of classifyRoutes(text)) routes.push({ ...route, file: `services/api/src/${file}` });
  }
  const publicRoutes = routes.filter((r) => !r.authed).map(({ method, path: p }) => ({ method, path: p }));
  return { total: routes.length, routes, publicRoutes };
}

const key = (route) => `${route.method} ${route.path}`;

export function checkApiSurface(root = process.cwd()) {
  const surface = collectApiSurface(root);
  const actual = new Set(surface.publicRoutes.map(key));
  const expected = new Set(PUBLIC_ROUTE_ALLOWLIST.map(key));
  const unexpected = [...actual].filter((k) => !expected.has(k)).sort();
  const missing = [...expected].filter((k) => !actual.has(k)).sort();
  return { total: surface.total, publicCount: actual.size, unexpected, missing, ok: unexpected.length === 0 && missing.length === 0 };
}

function writeInventory(root) {
  const surface = collectApiSurface(root);
  const lines = [
    "# API Inventory — public surface and route census",
    "",
    "**Generated** by `scripts/security/check-api-surface.mjs --write` — do not edit by hand;",
    "the allowlist of record lives in that script. Guardrail rule: a route is public exactly",
    "when its registration does not declare `{ auth: true }`; any public route outside the",
    "allowlist FAILS the check (NS-P03 deny by default).",
    "",
    `- Total registered routes: **${surface.total}**`,
    `- Public routes: **${surface.publicRoutes.length}** (all listed below, all justified)`,
    "",
    "## Public surface (allowlist)",
    "",
    "| Method | Path | Justification |",
    "|---|---|---|",
    ...PUBLIC_ROUTE_ALLOWLIST.map((r) => `| ${r.method} | \`${r.path}\` | ${r.justification} |`),
    "",
    "## All routes",
    "",
    "| Method | Path | Auth | File |",
    "|---|---|---|---|",
    ...surface.routes
      .slice()
      .sort((a, b) => `${a.file}${a.path}`.localeCompare(`${b.file}${b.path}`))
      .map((r) => `| ${r.method} | \`${r.path}\` | ${r.authed ? "session" : "public"} | ${r.file} |`),
    "",
  ];
  const target = path.join(root, "security", "nojin-shield", "08-api-security", "api-inventory.md");
  writeFileSync(target, lines.join("\n"));
  return target;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--write")) {
    const target = writeInventory(process.cwd());
    console.log(`check-api-surface: inventory regenerated → ${path.relative(process.cwd(), target)}`);
  }
  const result = checkApiSurface(process.cwd());
  console.log(`check-api-surface: ${result.total} routes, ${result.publicCount} public`);
  if (!result.ok) {
    if (result.unexpected.length) {
      console.error("check-api-surface: FAIL — public routes outside the allowlist (NS-P03):");
      for (const item of result.unexpected) console.error(`  + ${item}`);
    }
    if (result.missing.length) {
      console.error("check-api-surface: FAIL — allowlist entries with no matching route (stale allowlist):");
      for (const item of result.missing) console.error(`  - ${item}`);
    }
    process.exit(1);
  }
  console.log("check-api-surface: PASS — public surface matches the reviewed allowlist.");
}
