/**
 * Tests for scripts/security/check-api-surface.mjs (NOJIN SHIELD S8/P5 wave).
 * Run: node --test scripts/security/check-api-surface.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { classifyRoutes, normalizePattern, checkApiSurface } from "./check-api-surface.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

test("normalizePattern reduces anchored regex literals to path form", () => {
  assert.equal(normalizePattern("/^\\/v1\\/auth\\/login$/u"), "/v1/auth/login");
  assert.equal(normalizePattern("/^\\/v1\\/stac\\/collections\\/(?<id>[\\w-]+)$/u"), "/v1/stac/collections/:id");
  assert.equal(normalizePattern("/^\\/health$/u"), "/health");
});

test("classifyRoutes marks only registrations without auth:true as public", () => {
  const src = [
    `  route("GET", /^\\/health$/u, async (req, res) => json(res, 200, {}));`,
    `  route("GET", /^\\/v1\\/x$/u, async () => {}, { auth: true });`,
    `  route("POST", /^\\/v1\\/science\\/gdd$/u, async () => {}, { auth: false });`,
  ].join("\n");
  const routes = classifyRoutes(src);
  assert.deepEqual(
    routes.map((r) => [r.method, r.path, r.authed]),
    [
      ["GET", "/health", false],
      ["GET", "/v1/x", true],
      ["POST", "/v1/science/gdd", false],
    ],
  );
});

test("multi-line registrations (route( on its own line) classify correctly", () => {
  const src = `  route(\n    "POST",\n    /^\\/v1\\/things$/u,\n    async (req, res) => {},\n    { auth: true },\n  );\n  route("GET", /^\\/v1\\/open$/u, async () => {});`;
  const routes = classifyRoutes(src);
  assert.equal(routes.length, 2);
  assert.equal(routes[0].authed, true);
  assert.equal(routes[1].authed, false);
});

test("the real repository passes: public surface equals the reviewed allowlist", () => {
  const result = checkApiSurface(ROOT);
  assert.equal(result.ok, true, `unexpected: ${JSON.stringify(result.unexpected)} missing: ${JSON.stringify(result.missing)}`);
  assert.equal(result.publicCount, 10);
  assert.ok(result.total > 100, "the census covers the full route set");
});

test("CLI exits 0 on the clean repo", () => {
  const run = spawnSync("node", [path.resolve(import.meta.dirname, "check-api-surface.mjs")], { encoding: "utf8", cwd: ROOT });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /PASS/u);
});
