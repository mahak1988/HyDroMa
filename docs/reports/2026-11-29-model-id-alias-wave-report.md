# Report — model-id alias implemented (witness-report §3 follow-up closed) and the CI proposal synced

**Date:** 2026-11-29 (UTC)
**Branch:** `program/model-id-alias-r1` over main `0a85ecfd` (the witness-wave merge commit)
**Authorization:** owner directive — study the whole repository and fully implement the
master-blueprint program in it, creating and updating code files with utmost care (the same
directive recorded by the 2026-11-29 witness wave).

## 1. What this wave delivers

### 1.1 The model-id alias (closes the witness report's §3 prepared follow-up)

`GET /v1/models` publishes the canonical dotted id `eco-nojin.hydroma.water-balance`
(`MODEL_REGISTRY`) and the engine modules declare the dotted forms as their canonical ids —
the exec worker accepts them since the witness wave. The API layer did not: `MODEL_MAPPINGS`
was keyed by the short exec-worker ids only, so a run *created* with the registry's own id
could not bind a dataset snapshot (422 `mapping_failed`) and clients had to know the worker's
internal short id. The fix is the prepared two-line alias in `services/api/src/server.mjs`:

```js
MODEL_MAPPINGS["eco-nojin.hydroma.water-balance"] = MODEL_MAPPINGS.water_balance;
MODEL_MAPPINGS["eco-nojin.hydroma.fao56-et0"] = MODEL_MAPPINGS.fao56_et0;
```

Additive and behavior-preserving for the short ids (no route, schema or engine changes).
The dotted path is now proven end-to-end by the new contract test
`services/api/tests/model-id-alias.test.mjs`:

- `GET /v1/models` publishes the dotted id (version 1.1.0, `scientific_status: not_validated`);
- the dataset mapping endpoint accepts BOTH id forms with deep-equal inputs;
- a dataset-bound run created with the dotted id binds the immutable snapshot
  (64-hex fingerprint) and **executes on the REAL engine** (spawned exactly like
  production through `NOJIN_HYDROMA_PYTHON`, default `python3`) with
  `storageChangeMm = 30` (δS = 60 + 15 − 40 − 5);
- the run row preserves the canonical dotted id the client used, while the engine
  manifest echoes the worker's internal registry key (the short id) — that boundary
  is asserted explicitly so the `contracts/` stabilization sees it;
- unknown dotted ids stay fail-closed (422 `mapping_failed` at the mapping endpoint
  and at run creation);
- the fao56 dotted id resolves to its mapping — on a precipitation-only dataset its
  failure mode is a precise `missing model inputs` error, not `no mapping for model`;
- honesty guards: the run stays `NOT_VALIDATED`, software maturity stays unset.

### 1.2 The CI proposal made ready-to-apply (delivered on `ci/verify-gates-r1`, PR #4)

Writing `.github/workflows/verify.yml` was re-attempted in this session and is still refused
by the GitHub integration's missing `workflows` permission (`403 Resource not accessible by
integration` — third confirmation after 2026-11-28 and the witness wave). Regular file writes
work unchanged, isolating the block to the `workflows` permission class. The companion branch
`ci/verify-gates-r1` (merged as PR #4, merge commit `768085d8`) therefore synced
`docs/workflows/verify.yml.proposed` in place: the Install step drops the pnpm-12-removed
`--no-audit --no-fund` flags (the recorded root cause of the red CI `verify` job) and a
header comment documents the one-step owner action — copy the proposal over
`.github/workflows/verify.yml` and commit. The proposal keeps the `check:arch`/`test:arch`
steps and the `ai-workforce-python` job (99-test governance suite) prepared by the witness
wave. This branch carries the same proposal content so the tree stays consistent.

## 2. Files changed

| File | Change |
|---|---|
| `services/api/src/server.mjs` | +12 lines — the two dotted-id alias lines with a comment citing the closed follow-up |
| `services/api/tests/model-id-alias.test.mjs` | new — the alias contract test (real engine leg included) |
| `docs/workflows/verify.yml.proposed` | synced to the PR #4 content (pnpm-12 flags dropped, ready-to-apply header) |
| `CHANGELOG.md` | this wave's entry |
| `docs/reports/2026-11-29-model-id-alias-wave-report.md` | this report |

## 3. Evidence (local run, 2026-11-29, on main `0a85ecfd`, Node 24.22.3 / Python 3.12.16)

| Command | Result |
|---|---|
| `node --test services/api/tests/model-id-alias.test.mjs` | 1 pass (~0.4 s, real engine leg included) |
| `node --test services/api/tests/*.test.mjs` | 167 pass / 0 fail / 4 skipped (166 pre-existing + the new alias suite; skips = pre-existing opt-in suites) |
| `python3 -m pytest engines/hydroma/tests` | 108/108 (engine untouched) |
| `python3 -m pytest engines/ai-workforce/tests` | 99/99 (untouched) |
| `node scripts/architecture-guardrails.mjs` | OK — 38 files scanned |
| `node --test scripts/architecture-guardrails.test.mjs scripts/check-tokens.test.mjs` | 14 pass / 0 fail |

## 4. What remains (owner-gated or next waves)

- Apply `docs/workflows/verify.yml.proposed` to `.github/workflows/verify.yml`
  (owner action — `workflows` permission). Until then the CI `verify` job stays
  red on the pnpm-12 install flags; `hydroma-python` runs green.
- Mapping shape vs worker contract reconciliation (witness report §3 first bullet —
  still open, an owner decision for `contracts/` stabilization).
- Platform module wiring to `/v1/territories` and `/v1/mrv/*`; real owner data
  (کشت و صنعت دشت امید نارون); EDI opt-in source; ai-workforce execution-plane
  activation (requires an owner decision and a new ADR). Nothing in this wave
  touches these.
