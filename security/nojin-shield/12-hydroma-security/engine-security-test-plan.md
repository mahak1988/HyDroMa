# 12 — HyDroMA Engine Security Test Plan (S12 output, first pass — AC-13)

**Date:** 2026-12-02 · **Mission:** NS-M-003 · **Basis:** S0 baseline (AS-07, AS-10),
S1 threat model (scenario G, priority P5 second half), GOV-03 layer L09,
ADR-0011 (`connect`), ADR-0015. Program acceptance criterion AC-13: «امنیت HyDroMA
آزموده شده است». This plan registers which engine-security controls are **tested
today, with which committed witness**, and which remain open — it claims nothing
`VALIDATED` (program §۴۳) and nothing beyond the repository's own gates.

## ۱. Scope and assets

- **AS-07** `engines/hydroma` — scientific engine + `exec_worker.py` (isolated child
  process spawned by the API; no shell; stdlib-only core).
- **AS-10** `engines/hydroma/connect` — egress connectors (CHIRPS, ERA5, Sentinel-2;
  SSRF-guarded; optional extra, never imported by the core).
- The API-side envelope that feeds the engine: run records, dataset binding,
  execution manifest, fingerprints (`services/api/src/domains/runs*.mjs`,
  `engine-gateway.mjs`, `engine-execution.mjs`).

Out of scope here: CI visibility (F-01/P1), infrastructure (P6/U-01), and the
ai-workforce governance layer (S13, `test_boundaries.py` suite — 99 tests).

## ۲. Control → witness matrix (observed, verifiable)

| # | Control (threat in parentheses) | Witness (committed, reproducible) | State |
|---|---|---|---|
| 1 | Worker is spawned as an isolated process, not a shell; malformed JSON and unsupported models are rejected structurally (T01/T04 crafted inputs) | `services/api/tests/exec-worker-security.test.mjs` (runs real worker when a Python interpreter is present, otherwise honest-skip); `engines/hydroma/tests/test_exec_worker.py` (6 tests incl. version banner + dotted-id aliasing) | `IMPLEMENTED` / `TESTED` |
| 2 | Fail-closed model registry: unknown model/version is refused before any compute (T01) | `services/api/tests/engine-gateway.test.mjs`, `engines/hydroma/tests/test_catalogue.py` | `IMPLEMENTED` / `TESTED` |
| 3 | Input validation before the engine is called; invalid input rejected with no engine invocation (T01) | `engine-gateway.test.mjs` ("invalid input is rejected before the engine is called"); model-level schema/unit/bounds tests (`test_data.py`, `test_contracts.py`) | `IMPLEMENTED` / `TESTED` |
| 4 | Payload caps: run input/output/provenance/units bounded; oversized engine output refused (T02 exhaustion) | `runs-hardening.test.mjs`, `engine-gateway.test.mjs` ("malformed engine output is rejected"); `MAX_INPUT_BYTES`/`MAX_OUTPUT_BYTES` in `server.mjs` | `IMPLEMENTED` / `TESTED` |
| 5 | Run integrity: canonical JSON + SHA-256 fingerprints over input/parameter/snapshot/manifest/output; immutable status transition machine (T06 tamper) | `runs-integrity.test.mjs`; `engines/hydroma/tests/test_execution_manifest.py` | `IMPLEMENTED` / `TESTED` |
| 6 | Egress safety: SSRF guard blocks metadata endpoints and non-HTTPS, path traversal and oversize artifacts rejected, no credentials persisted in artifacts (T07/T02) | `engines/hydroma/tests/test_connect_security.py` (6 tests); `assertSafeGatewayUrl` negative tests in `runs-integrity.test.mjs` | `IMPLEMENTED` / `TESTED` |
| 7 | Boundary integrity: engine core must not import `connect`; core dependencies stay empty; the API must not import into the engine tree (T07/T08) | `engines/hydroma/tests/test_connect_boundaries.py`, `test_boundaries.py`; repo guardrail `scripts/architecture-guardrails.mjs` (R3) in `test:arch` | `IMPLEMENTED` / `TESTED` |
| 8 | Tenant isolation on executions: another organization cannot read or re-run an execution (T06) | `engine-gateway.test.mjs` ("tenant isolation: another org cannot read or re-run the execution"); `tenant-isolation.test.mjs` | `IMPLEMENTED` / `TESTED` |
| 9 | Engine failures/timeouts map to `FAILED` (504) with **no fabricated output** (T01/T02) | `engine-gateway.test.mjs` ("timeout maps to FAILED and 504", "engine failure maps to FAILED with no fabricated output"); `engine-real.test.mjs` | `IMPLEMENTED` / `TESTED` |
| 10 | Honesty banner: engine results carry `NOT_VALIDATED`; exec contract forbids implicit scientific approval (integrity) | `engines/hydroma/tests/test_exec_worker.py`, `test_api.py` | `IMPLEMENTED` / `TESTED` |

## ۳. Negative-test matrix — status

Realistic engine abuses from S1 scenario G, with today's coverage:

| Adversary action | Covered by a committed test? |
|---|---|
| Malformed/oversized JSON to the worker | Yes — witness rows 1, 4 |
| Unknown model or version id | Yes — rows 1, 2 |
| Out-of-bounds / wrong-unit scientific inputs | Yes — rows 3 (per-model suites) |
| SSRF via gateway URL / connector URL | Yes — rows 6 |
| Fingerprint/provenance tampering | Yes — rows 5 |
| Cross-tenant execution read/re-run | Yes — row 8 |
| Worker crash / timeout mid-run | Yes — row 9 |
| Resource exhaustion **inside the OS process** (CPU/memory/file descriptors) | **No** — registered gap below |
| Fuzzed/property-based random inputs across the whole input schema | **No** — registered gap below |
| Dataset poisoning via crafted dataset binding | Partial — fingerprint binding tested (`runs-integrity`, `dataset_assembly`), adversarial-content fuzzing absent |

## ۴. Registered gaps (honest; none silently fixed)

| Gap | Risk reference | Proposed disposition |
|---|---|---|
| G1 — No OS-level per-run resource quota (CPU/memory/duration) is enforced or documented; "execution slots" bound concurrency only | R-05 class | Owner decision (deployment facts U-01/U-06) → S11/S12 later wave; until then the documented limit is the 256 KB payload caps + slots |
| G2 — No fuzzing/property-based testing of model input schemas | T01/T03 | Later S12/S17 wave after tool selection (program §۱۱ defers tool choices); stdlib-only constraint kept until then |
| G3 — No adversarial-content tests for dataset binding (semantic poisoning) | T03 | Registered; requires owner-level scientific governance (lab/) before it is meaningful |
| ~~G4 — Worker stdout/stderr are logged server-side without volume caps (log-flood surface)~~ | T02 | **CLOSED (NS-M-005, 2026-12-03):** worker stderr now has its own small cap (`NOJIN_HYDROMA_STDERR_CAP_BYTES`, default 64 KB, min 1 KB — independent of the 8 MB stdout payload cap), and on the failure paths where stdout carries nothing usable (crash, non-JSON output, empty stream) a bounded stderr **tail** (≤ 2048 chars, `stderrTruncated` flag) is surfaced with the outcome so a crash is diagnosable without ever persisting an unbounded stream. Precision note from the fix: the S12 plan overstated "logged server-side" — the captured stderr was never written to logs, it was captured up to 8 MB and then *discarded*; the real surfaces were the unbounded in-memory capture and the missing diagnosability. Both are closed. Witness: `engine-execution.test.mjs` G4 rows (3 tests), `engines/hydroma` suite still 1548-passed. |

## ۵. Rules for extending engine security coverage

1. Every new model must ship schema/unit/bounds validation tests **and** at least one
   negative test (witness convention of this plan).
2. Every new egress connector must extend `test_connect_security.py` (SSRF, size,
   credential hygiene) before the `check:arch` R3 guardrail accepts it.
3. Any quota enforcement (G1) must be a deliberate ADR-anchored change, never a
   silent limit.
4. Nothing in this plan may be re-labelled `VALIDATED` without the §۴۹ independent
   review; local `TESTED` is the ceiling claim of this wave.

## ۶. Honesty note

All witnesses above are committed suites runnable offline (`node --test`,
`pytest engines/hydroma/tests`); their CI mirror is still dark until P1/F-01 closes
(verify.yml proposal pending application — owner one-step). No engine security
property is claimed `VALIDATED`; AC-13 remains OPEN until validation per §۴۳.
