/**
 * Phase 3.102 — worker subprocess security (no shell, bounded, structured errors).
 *
 * S-1 (EN-RELEASE-002): the worker interpreter is now resolved through the
 * platform-aware discovery contract (services/api/src/python-discovery.mjs)
 * instead of the hardcoded `D:/NOJIN/...` Windows path, and a missing
 * worker-capable interpreter FAILS with a diagnostic instead of silently
 * skipping — a skipped security test is not a passing security test.
 *
 * Run: node --test services/api/tests/exec-worker-security.test.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { defaultHydromaPython, hydromaPythonCandidates, HYDROMA_ENGINE_DIR } from "../src/python-discovery.mjs";

const PY = defaultHydromaPython();
const probe = spawnSync(PY, ["-c", "import hydroma.exec_worker"], { cwd: HYDROMA_ENGINE_DIR, encoding: "utf8", timeout: 15000 });
const probeFailure = probe.status === 0 && !probe.error
  ? null
  : `resolved default interpreter: ${PY} (status ${probe.status}${probe.error ? `, error: ${probe.error.code ?? probe.error.message}` : ""}${probe.stderr ? `, stderr: ${String(probe.stderr).slice(0, 200)}` : ""})`;

function requireWorkerInterpreter() {
  if (!probeFailure) return PY;
  throw new Error(
    `S-1 worker security tests cannot execute: no Python interpreter able to import hydroma.exec_worker was found ` +
    `(${probeFailure}). Probed candidates, in preference order: ${hydromaPythonCandidates().join(", ")}. ` +
    `Set NOJIN_HYDROMA_PYTHON to a working Python 3 executable (the engine worker is stdlib-only).`,
  );
}

function run(input) {
  return spawnSync(requireWorkerInterpreter(), ["-m", "hydroma.exec_worker"], { cwd: HYDROMA_ENGINE_DIR, input, encoding: "utf8", timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
}

test("worker rejects malformed JSON and unsupported models without a shell", () => {
  const bad = run("not-json");
  assert.equal(bad.status, 2);
  assert.equal(JSON.parse(bad.stdout).error.code, "invalid_request");

  const unsupported = run(JSON.stringify({ model_id: "unknown", model_version: "1.0.0", input: {} }));
  assert.equal(unsupported.status, 2);
  assert.equal(JSON.parse(unsupported.stdout).error.code, "unsupported_model");
});
