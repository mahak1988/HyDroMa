/**
 * Tests for scripts/security/generate-sbom.mjs (NOJIN SHIELD S16/P2 wave).
 * Run: node --test scripts/security/generate-sbom.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { parseLockfilePackages, parsePyproject, splitLockfileKey, buildSbom } from "./generate-sbom.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

test("splitLockfileKey handles scoped, plain and invalid keys", () => {
  assert.deepEqual(splitLockfileKey("'@adobe/css-tools@4.5.0'"), { name: "@adobe/css-tools", version: "4.5.0" });
  assert.deepEqual(splitLockfileKey("is-odd@3.0.1"), { name: "is-odd", version: "3.0.1" });
  assert.deepEqual(splitLockfileKey("'@scope/pkg'"), null, "no version → not an external package");
  assert.deepEqual(splitLockfileKey("apps/platform"), null, "workspace path without version");
});

test("parseLockfilePackages reads every packages: section and deduplicates", () => {
  const text = [
    "lockfileVersion: '9.0'",
    "",
    "importers:",
    "  .:",
    "    dependencies: {}",
    "",
    "packages:",
    "",
    "  'is-odd@3.0.1':",
    "    resolution: {integrity: sha512-AAA}",
    "",
    "snapshots:",
    "  'is-odd@3.0.1': {}",
    "",
    "packages:",
    "",
    "  'is-odd@3.0.1':",
    "    resolution: {integrity: sha512-BBB}",
    "",
    "  'left-pad@1.3.0':",
    "    resolution: {integrity: sha512-CCC}",
    "",
    "snapshots:",
    "",
  ].join("\n");
  const pkgs = parseLockfilePackages(text);
  assert.deepEqual(pkgs, [
    { name: "is-odd", version: "3.0.1" },
    { name: "left-pad", version: "1.3.0" },
  ]);
});

test("parsePyproject reads name, version, dependencies and extras", () => {
  const parsed = parsePyproject(`
[build-system]
requires = ["setuptools>=68"]

[project]
name = "hydroma"
version = "0.1.0"
dependencies = []

[project.optional-dependencies]
api = ["fastapi", "uvicorn[standard]", "httpx"]
test = ["pytest", "httpx"]
`);
  assert.equal(parsed.name, "hydroma");
  assert.equal(parsed.version, "0.1.0");
  assert.deepEqual(parsed.dependencies, []);
  assert.deepEqual(parsed.optionalDependencies.api, ["fastapi", "uvicorn[standard]", "httpx"]);
});

test("buildSbom produces a valid CycloneDX 1.5 document from the real repo", () => {
  const bom = buildSbom(ROOT, { nowIso: "2026-12-02T00:00:00.000Z" });
  assert.equal(bom.bomFormat, "CycloneDX");
  assert.equal(bom.specVersion, "1.5");
  assert.match(bom.serialNumber, /^urn:uuid:[0-9a-f-]{36}$/u);
  assert.equal(bom.metadata.timestamp, "2026-12-02T00:00:00.000Z");
  assert.ok(bom.components.length > 50, "the real lockfile yields a large inventory");
  const npm = bom.components.filter((c) => c.properties?.[0]?.value.includes("pnpm-lock.yaml"));
  const engines = bom.components.filter((c) => c.properties?.[0]?.value.includes("pyproject.toml"));
  assert.ok(npm.length > 50, "external npm components come from the frozen lockfile");
  assert.equal(engines.length, 2, "hydroma + ai-workforce engines are inventoried");
  for (const component of bom.components) {
    assert.ok(component.name, "every component has a name");
    if (component.type === "library") assert.ok(component.version, "npm libraries are pinned");
  }
});

test("CLI writes artifacts/sbom.json", () => {
  const run = spawnSync("node", [path.resolve(import.meta.dirname, "generate-sbom.mjs")], { encoding: "utf8", cwd: ROOT });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /components → artifacts\/sbom\.json/u);
});
