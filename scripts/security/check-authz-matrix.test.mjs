/**
 * Tests for the S6 authorization-matrix guardrail (scripts/security/check-authz-matrix.mjs).
 * node:test, stdlib only — same conventions as the other security-script suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAuthzMatrix, PUBLIC_WRITE_ALLOWLIST, NO_LIMITER_EXCEPTIONS } from "./check-authz-matrix.mjs";

/** Minimal repo fixture: services/api/src/{server.mjs,domains/demo.mjs} with synthetic routes. */
function fixtureRepo(routes) {
  const root = mkdtempSync(join(tmpdir(), "nojin-authz-"));
  mkdirSync(join(root, "services", "api", "src", "domains"), { recursive: true });
  writeFileSync(join(root, "services", "api", "src", "server.mjs"), routes.server ?? "");
  writeFileSync(join(root, "services", "api", "src", "domains", "demo.mjs"), routes.domains ?? "");
  return root;
}

test("a public write route outside the allowlist fails G1", () => {
  const root = fixtureRepo({ domains: `route("POST", /^\\/v1\\/things$/u, async () => {}, { auth: false, publicBucket: "compute" });\n` });
  try {
    const result = buildAuthzMatrix(root);
    assert.equal(result.ok, false);
    assert.ok(result.violations.some((v) => v.rule === "G1" && v.route === "POST /v1/things"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a requireWrite role gate on a public route fails G2", () => {
  const root = fixtureRepo({
    domains: `route("POST", /^\\/v1\\/auth\\/register$/u, async (req, res, ctx) => { requireWrite(ctx.membership); }, { auth: false });\n`,
  });
  try {
    const result = buildAuthzMatrix(root);
    assert.equal(result.ok, false);
    assert.ok(result.violations.some((v) => v.rule === "G2" && v.route === "POST /v1/auth/register"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a public route without any limiter witness fails G3 (health excepted)", () => {
  const root = fixtureRepo({
    server: `route("GET", /^\\/health$/u, async (req, res) => {}, { auth: false });\n`,
    domains: `route("GET", /^\\/v1\\/open$/u, async (req, res) => {}, { auth: false });\nroute("GET", /^\\/v1\\/limited$/u, async (req, res) => { const retry = rate.retryAfter(ip); }, { auth: false });\n`,
  });
  try {
    const result = buildAuthzMatrix(root);
    assert.equal(result.ok, false);
    assert.ok(result.violations.some((v) => v.rule === "G3" && v.route === "GET /v1/open"));
    assert.ok(!result.violations.some((v) => v.route === "GET /health"), "health is a reviewed exception");
    assert.ok(!result.violations.some((v) => v.route === "GET /v1/limited"), "in-handler limiter usage is a witness");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an authed write route with org scoping passes all gates", () => {
  const root = fixtureRepo({
    domains: `route("PATCH", /^\\/v1\\/things\\/(?<id>[\\w-]+)$/u, async (req, res, ctx) => { const scope = orgFrom(ctx, new URL(req.url, "http://localhost")); if (!requireWrite(scope.membership)) return; audit(db, { action: "thing.update" }); }, { auth: true });\n`,
  });
  try {
    const result = buildAuthzMatrix(root, { staleAllowlistCheck: false });
    assert.equal(result.ok, true, JSON.stringify(result.violations));
    const row = result.rows.find((r) => r.path === "/v1/things/:id");
    assert.equal(row.authed, true);
    assert.equal(row.writeGate, true);
    assert.equal(row.orgScoped, true);
    assert.equal(row.auditAction, "thing.update");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the public-write allowlist is closed and its entries match the real public surface", () => {
  // The real repository must pass (regression witness) and the allowlist must
  // never silently grow: every entry is asserted explicitly.
  assert.deepEqual(
    PUBLIC_WRITE_ALLOWLIST.map((entry) => `${entry.method} ${entry.path}`),
    [
      "POST /v1/auth/register",
      "POST /v1/auth/login",
      "POST /v1/auth/logout",
      "POST /v1/auth/accept-invite",
      "POST /v1/science/gdd",
      "POST /v1/science/et0",
    ],
  );
  assert.deepEqual(
    NO_LIMITER_EXCEPTIONS.map((entry) => `${entry.method} ${entry.path}`),
    ["GET /health", "POST /v1/auth/logout"],
  );
  const result = buildAuthzMatrix(process.cwd());
  assert.equal(result.ok, true, JSON.stringify(result.violations));
  assert.ok(result.total >= 150, "the real route census is present");
});
