/**
 * Platform-aware Python executable discovery for the HyDroMA engine worker
 * (EN-RELEASE-002 S-1).
 *
 * Replaces the hardcoded `.venv/Scripts/python.exe` Windows-only default in
 * engine-execution.mjs and the `D:/NOJIN/...` developer-specific paths in the
 * API tests with one ranked, repository-relative discovery contract.
 *
 * Preference order (EN-RELEASE-002 §4.2):
 *   1. explicit configuration — NOJIN_HYDROMA_PYTHON (documented contract;
 *      honored verbatim, no silent fallback that could hide a misconfiguration);
 *   2. the active virtual environment — VIRTUAL_ENV (bin/python on POSIX,
 *      Scripts/python.exe on Windows);
 *   3. the engine venv — engines/hydroma/.venv (bin/python3, bin/python on
 *      POSIX; Scripts/python.exe on Windows);
 *   4. the system interpreter — python3 (POSIX) / python (Windows).
 *
 * The engine worker (hydroma.exec_worker) is stdlib-only, so any Python 3 can
 * run it from the engine directory without installing the engine package.
 *
 * No third-party dependency and no process spawning at import time: this
 * module only resolves and ranks candidate paths with existsSync. Callers
 * that need certainty can validate the chosen interpreter by importing the
 * worker (the API tests do exactly that and FAIL with a diagnostic — they do
 * not silently skip — when no worker-capable interpreter exists); a spawn
 * failure of the default interpreter surfaces as the existing
 * engine_unavailable outcome with its bounded stderr witness.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const HYDROMA_ENGINE_DIR = resolve(process.cwd(), "engines/hydroma");

const isWindows = process.platform === "win32";

function venvInterpreter(venvDir) {
  return isWindows ? resolve(venvDir, "Scripts", "python.exe") : resolve(venvDir, "bin", "python");
}

function engineVenvInterpreters(engineDir) {
  const venvDir = resolve(engineDir, ".venv");
  if (isWindows) return [resolve(venvDir, "Scripts", "python.exe")];
  return [resolve(venvDir, "bin", "python3"), resolve(venvDir, "bin", "python")];
}

/**
 * Ranked Python candidates for the engine worker, most preferred first
 * (explicit config → active venv → engine venv → system interpreter).
 * Used for diagnostics: tests list what was probed when none validates.
 */
export function hydromaPythonCandidates(engineDir = HYDROMA_ENGINE_DIR) {
  const candidates = [];
  if (process.env.NOJIN_HYDROMA_PYTHON) candidates.push(process.env.NOJIN_HYDROMA_PYTHON);
  if (process.env.VIRTUAL_ENV) candidates.push(venvInterpreter(process.env.VIRTUAL_ENV));
  candidates.push(...engineVenvInterpreters(engineDir));
  candidates.push(isWindows ? "python" : "python3");
  return [...new Set(candidates)];
}

/**
 * The interpreter engine-execution.mjs spawns by default. An explicit
 * NOJIN_HYDROMA_PYTHON wins verbatim (same contract as before this module
 * existed). Otherwise the first candidate that exists on disk wins; the bare
 * system interpreter name is the final fallback, resolved through PATH at
 * spawn time so the existing engine_unavailable failure path keeps working.
 */
export function defaultHydromaPython(engineDir = HYDROMA_ENGINE_DIR) {
  if (process.env.NOJIN_HYDROMA_PYTHON) return process.env.NOJIN_HYDROMA_PYTHON;
  if (process.env.VIRTUAL_ENV && existsSync(venvInterpreter(process.env.VIRTUAL_ENV))) {
    return venvInterpreter(process.env.VIRTUAL_ENV);
  }
  for (const candidate of engineVenvInterpreters(engineDir)) {
    if (existsSync(candidate)) return candidate;
  }
  return isWindows ? "python" : "python3";
}
