/**
 * Isolated local execution adapter (Phase 3.101 → Phase 5 async).
 * Spawns the engine's own Python worker in the engine venv via async `spawn`, so
 * the Node event loop is never blocked. The API never imports engine internals;
 * the worker emits result + observed manifest on stdout.
 *
 * Concurrency is bounded by an in-process semaphore (fail-fast when full — no
 * unbounded pending queue). The slot is always released. Per-process only; a
 * multi-instance deployment needs a shared coordinator (documented limitation).
 */
import { spawn } from "node:child_process";
// S-1 (EN-RELEASE-002): the default interpreter is resolved by the shared,
// platform-aware discovery contract (explicit NOJIN_HYDROMA_PYTHON → active
// VIRTUAL_ENV → engines/hydroma/.venv with POSIX and Windows layouts → system
// python3/python) instead of the hardcoded Windows-only venv layout.
import { HYDROMA_ENGINE_DIR, defaultHydromaPython } from "./python-discovery.mjs";

const ENGINE_DIR = HYDROMA_ENGINE_DIR;
const DEFAULT_TIMEOUT_MS = Number(process.env.NOJIN_HYDROMA_EXEC_TIMEOUT_MS ?? 30000);
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
// S12 gap G4 hardening (NS-M-005): worker stderr is diagnostic-only and must
// never become an unbounded volume surface. It gets its own small cap
// (env-tunable, minimum 1 KB), independent of the 8 MB stdout payload cap.
// On the failure paths where stdout cannot be parsed, a bounded TAIL of the
// stderr is surfaced with the outcome so operators can diagnose a crash
// without ever persisting or returning an unbounded stream.
const DEFAULT_STDERR_CAP_BYTES = 64 * 1024;
const STDERR_TAIL_CHARS = 2048;
export const stderrCapBytes = () =>
  Math.max(1024, Number(process.env.NOJIN_HYDROMA_STDERR_CAP_BYTES ?? DEFAULT_STDERR_CAP_BYTES));

// ---- bounded in-process concurrency (SEC-04) --------------------------------
let activeExecutions = 0;
export const executionCapacity = () => Math.max(1, Number(process.env.NOJIN_HYDROMA_MAX_CONCURRENT ?? 4));
export const activeExecutionCount = () => activeExecutions;
function tryAcquire() {
  if (activeExecutions >= executionCapacity()) return false;
  activeExecutions += 1;
  return true;
}
function release() {
  activeExecutions = Math.max(0, activeExecutions - 1);
}

// Minimal environment: no inherited secrets. Keep only what the Python runtime
// needs to start on the host platform.
function defaultEnv() {
  const env = { PATH: process.env.PATH ?? "", PYTHONIOENCODING: "utf-8" };
  for (const key of ["SystemRoot", "windir", "TEMP", "TMP", "PATHEXT"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

/**
 * Execute a model in the local Python worker.
 * @returns {Promise<object>} parsed worker output on success, or
 *   { ok:false, code, message, details? } on failure. New code `capacity_exhausted`
 *   is returned (fail-fast) when no execution slot is free.
 */
export async function executeModel({
  modelId,
  modelVersion,
  input,
  runId,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  python = defaultHydromaPython(),
  args = ["-m", "hydroma.exec_worker"],
  env = defaultEnv(),
  maxOutputBytes = MAX_OUTPUT_BYTES,
  spawnFn = spawn,
} = {}) {
  if (!tryAcquire()) {
    return { ok: false, code: "capacity_exhausted", message: "engine execution capacity exhausted" };
  }
  try {
    return await runProcess({ modelId, modelVersion, input, runId, timeoutMs, python, args, env, maxOutputBytes, spawnFn });
  } finally {
    release(); // released on every termination path (success, error, timeout, spawn failure)
  }
}

async function runProcess({ modelId, modelVersion, input, runId, timeoutMs, python, args, env, maxOutputBytes, spawnFn }) {
  let child;
  try {
    child = spawnFn(python, args, { cwd: ENGINE_DIR, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  } catch (error) {
    return { ok: false, code: "engine_unavailable", message: "engine execution failed" };
  }

  const errCap = stderrCapBytes();
  let stdout = "";
  let stderr = "";
  let outLen = 0;
  let errLen = 0;
  let truncated = false;
  let errTruncated = false;
  let timedOut = false;
  let spawnError = null;

  const capture = (chunk, isOut) => {
    const text = chunk.toString("utf8");
    if (isOut) {
      if (outLen < maxOutputBytes) { stdout += text; outLen += chunk.length; } else { truncated = true; }
    } else {
      if (errLen < errCap) {
        stderr += text;
        errLen += chunk.length;
        if (errLen > errCap) { stderr = stderr.slice(0, errCap); errTruncated = true; }
      } else {
        errTruncated = true;
      }
    }
  };
  child.stdout.on("data", (c) => capture(c, true));
  child.stderr.on("data", (c) => capture(c, false));
  child.stdin.on("error", () => {}); // ignore EPIPE if the worker exits early
  child.stdin.write(JSON.stringify({ model_id: modelId, model_version: modelVersion, input, run_id: runId }));
  child.stdin.end();

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL"); // force-terminate the child (Windows: TerminateProcess; tree not killed — documented)
  }, timeoutMs);

  const outcome = await new Promise((resolvePromise) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolvePromise(value); } };
    child.on("error", (error) => { spawnError = error; done({ spawnError: true }); });
    child.on("close", (code, signal) => done({ code, signal }));
  });
  clearTimeout(timer);

  if (spawnError) return { ok: false, code: "engine_unavailable", message: "engine execution failed" };
  if (timedOut) return { ok: false, code: "timeout", message: "engine execution timed out" };
  if (truncated) return { ok: false, code: "engine_error", message: "engine output exceeded the allowed size" };
  if (outcome.code !== 0) {
    let parsed = null;
    try {
      parsed = JSON.parse(stdout || "{}");
    } catch {
      parsed = null;
    }
    if (parsed?.error) {
      return { ok: false, code: parsed.error.code ?? "engine_error", message: parsed.error.message ?? "engine error", details: parsed.error.details };
    }
    // Non-zero exit without a structured error payload: stdout carries nothing
    // usable (crash, hang killed by the cap, empty stream). The bounded stderr
    // tail is the only diagnostic (S12 G4) — it is capped and marked truncated.
    return { ok: false, code: "engine_error", message: "engine exited with an error", ...stderrWitness(stderr, errLen, errTruncated, errCap) };
  }
  try {
    return JSON.parse(stdout);
  } catch {
    return { ok: false, code: "invalid_output", message: "engine output was not JSON", ...stderrWitness(stderr, errLen, errTruncated, errCap) };
  }
}

/** Bounded stderr tail surfaced only when stdout is unusable (S12 G4). */
function stderrWitness(stderr, errLen, errTruncated, errCap) {
  if (!stderr) return {};
  return {
    stderrTail: stderr.slice(-STDERR_TAIL_CHARS),
    stderrTruncated: errTruncated || errLen > errCap,
  };
}
