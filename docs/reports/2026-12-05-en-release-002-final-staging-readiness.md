# EN-RELEASE-002 — final staging readiness report (release blocker resolution, CI recovery & staging readiness)

**Date:** 2026-12-05
**Repository:** `mahak1988/HyDroMa` — main at report time: `c44e43a` (parent `04aa6ba`, grandparent `2dfeaa6`, then `84f0d215` at session start)
**Method:** every claim is a live measurement from this session (authenticated API reads, fresh clones, real test runs). Prior reports were used as leads and re-verified before being relied on; anything not re-measured is explicitly marked unmeasured.
**Companion documents:** `2026-12-05-en-release-002-baseline-report.md` (Phase 1 baseline, landed `2dfeaa6`), `2026-12-05-ci-completion-report.md`, `2026-12-05-dependabot-approval-review.md`, `2026-12-05-en-prod-001-final-acceptance.md`.

## 1. What this session changed on main (landing record, all blob-verified)

| Commit | Content | Post-push verification |
|---|---|---|
| `2dfeaa6` | EN-RELEASE-002 baseline report (Phase 1 read-only verification) | blob `4e52a502` — BYTE-EXACT ✓ |
| `04aa6ba` | P0-C: VPS compose builds the committed Dockerfile — dangling GHCR reference repaired (2 files, +15/−5) | blobs `fbaa8629` (docker-compose.yml) + `545df877` (README.md) — BYTE-EXACT ✓ |
| `c44e43a` | P0-A: S-1 security-test portability fix ported byte-exact from `en-release-002/s1-portability@be5fdb7` onto main (4 files: new `python-discovery.mjs`, `engine-execution.mjs`, 2 API test files) | blobs `8370762` / `be1d5fac` / `a9029bd0` / `9fd606cc` — 4/4 BYTE-EXACT ✓ vs the branch tree |

The branch `en-release-002/s1-portability` itself is left untouched at `be5fdb7` (same port precedent as PR #9 and NS-M-006). No branch was deleted, no history rewritten, no force-push.

## 2. Ten-goal evidence table

| # | Mission goal | State | Evidence (this session unless noted) |
|---|---|---|---|
| 1 | Fix the security regression tests' Linux portability/execution | **DONE** | S-1 defect confirmed verbatim on start-HEAD (`engine-execution.mjs`: `.venv/Scripts/python.exe` default; `D:/NOJIN` hits in 2 runtime files + 2 tests). Fix ported to main (`c44e43a`). On Linux (no engine venv, python 3.12.16): `exec-worker-security` **1/1 pass, 0 skipped**; `execution-api` **2/2 pass, 0 skipped** (real fao56 + water_balance subprocess executions); re-run on the updated main worktree after the port: **1/1 + 2/2** again. Full API suite on the exact ported content: **238 tests / 237 pass / 0 fail / 1 skip** (the one skip is engine-real's explicit `NOJIN_HYDROMA_URL` opt-in, by design) — arithmetic consistent (234+3=237, 4−3=1). |
| 2 | Security tests really execute in CI, never silently skipped | **DONE at code level; CI job green; full-gate step owner-gated** | The tests now FAIL LOUDLY with a ranked-candidates diagnostic when no interpreter is found (negative control `NOJIN_HYDROMA_PYTHON=/nonexistent/python3` measured: fail 1, full diagnostic, zero silent skip). In CI, the `hydroma-python` job (1548-test pytest suite) is green on every main push (measured runs #175–#200). The `test:api` step inside the `verify` job is blocked only by the workflow's own Install defect (goal 3) — not by the tests. |
| 3 | Fix the failing GitHub Actions workflow | **OWNER-GATED (root cause closed on the analysis side)** | Root cause reproduced verbatim this session on Linux: `pnpm install --frozen-lockfile --no-audit --no-fund` → `error: unexpected argument '--no-audit' found` (pnpm 12 removed the flags); the fixed form `pnpm install --frozen-lockfile` runs green (warm-store install, exit 0). The exact patch exists on main as `docs/workflows/verify.yml.proposed` (content re-read: flags dropped, `permissions: contents: read`, `merge_group`, `check:arch`+`test:arch`, new `ai-workforce-python` job). Nine prior workflow-write 403s stand; per the red line **zero write attempts were made this session**. `verify.yml` blob `33c9d400` confirmed unchanged at `c44e43a`. |
| 4 | At least one real successful Actions run on the target integration commit | **PARTIAL — job level yes, full gate owner-gated** | Real green CI job runs exist and were measured: `hydroma-python` succeeded on every measured push run (#175–#200, including on the exact deployment-baseline commit `0962f459`). The `verify` job cannot go green until the owner applies the workflow patch (goal 3); every push/PR run fails at Install in 18–49 s (measured #184–#200). The push-triggered run for `c44e43a` itself was **not re-measured** — the anonymous Actions API hit its rate limit (recorded once, not retried); classification is honest: outcome predictable-but-unmeasured this session, root cause still verbatim in HEAD's workflow. |
| 5 | Complete technical review of all Dependabot PRs | **DONE (11 measured; 5 independently re-validated)** | PR set measured, not assumed: **11 open PRs #10–#20**, all `dependabot[bot]`, base `main@fbaaabd6` — exactly the set the prior approval review covered; none added, none disappeared. This session's independent empirical re-validation: **#16** (pytest 9.2.0) → HyDroMA **1548/1548**; **#13** (httpx 0.29.0) → **1548/1548**; **#14** (ai-workforce @ pytest 9.2.0) → **99/99**; **#20** (vitest 5.1.2) → **598/598** across 91 files; **#15** → gate breaker confirmed (guard 2/2 red as shipped) with proven remediation (below). The remaining npm patch PRs (#17/#18/#19) stand on the prior review's per-PR 598/598 evidence (same patch class, disjoint package sets); the Actions majors (#10/#11/#12) are assessed from their exact one-line diffs + upstream release notes (cannot execute locally). **No merge performed — merge decisions are the owner's** per `.github/dependabot.yml`. |
| 6 | MapLibre vendored-worker compatibility | **RESOLVED as proven remediation; landing is a one-line owner action** | On PR #15's exact head (`c8c9496`): vendoring guard red **2/2** (vendored sha256 `c8564c4a…` = 6.19.0 worker vs installed `03106a5a…` = 6.20.0; header version check). Mechanical refresh executed on that content: `cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs packages/spatial/src/maplibre-gl-worker.mjs` → guard **2/2 green** (refreshed blob byte-identical, +3/−3), full vitest **598/598**, `build:all` ok (platform + brand). The ~285 KB vendored blob cannot be pushed to the PR branch through this integration's write tools (honestly recorded); the exact content exists as local commit `75c4605` reference and reproduces deterministically from the PR's own `node_modules`. Evidence posted as a PR comment (id 7440672021). Do not merge #15 bare. |
| 7 | GHCR image real availability | **RESOLVED — the image does not exist; the false dependency is repaired** | Control probe: even a known-public scope (`homebrew/core:pull`) returns `403 DENIED` from this sandbox → the prior session's "GHCR 403" was environmental, carrying zero existence information. Direct evidence: the public packages page renders **"Packages 0"**; the repo ships no image-publish workflow (only `verify.yml`); the Dockerfile is a local-build recipe; the primary Fly path builds remotely. Conclusion: `ghcr.io/mahak1988/hydroma` never existed. The VPS compose file pinned that dangling reference ("nothing is built on the server") — **repaired in `04aa6ba`** (compose now builds the committed Dockerfile, keeps the image tag; YAML-validated, build context resolves to repo root, Dockerfile present; service/volume sets unchanged). |
| 8 | Validate deployment artifacts & staging configuration | **DONE (structural; image build itself stays server-side)** | Re-read and verified on main: Dockerfile (multi-stage, node:24-bookworm-slim, SQLite volume, HEALTHCHECK), fly.toml (valid app def), vps/Caddyfile + compose (now build-enabled), `environments/example.env` (no secrets). Honest limit: the sandbox has no Docker daemon — the image build itself was not executed and is recorded as a server/CI-side step, not claimed. |
| 9 | Backup/restore flow (isolated environment only) | **DONE — full drill PASS, double-channel** | Isolated temp DB (seeded, never any production contact): (1) `db-restore --drill` rehearsal **PASS** (46 tables restored from a temp backup); (2) manual chain: `db-backup` **PASS** (692224 bytes, integrity ok) → `--verify` **PASS** (46 tables, integrity ok) → `--from/--to` restore **PASS** (parity equal) → independent third-party parity script: **46 tables checked, 0 mismatches, `integrity_check` ok on both sides → PARITY PASS**. |
| 10 | Final evidence-backed staging readiness report | **THIS REPORT** | All evidence above; classification and owner-gated items below. |

## 3. Classification: READY_FOR_STAGING (proposal — explicitly NOT a production approval)

READY_FOR_STAGING is maintained and strengthened because, on the exact current main tree (`c44e43a`):

- the S-1 blocker is closed with byte-exact, empirically re-proven content — the API security tests now run for real on Linux and fail loudly instead of silently skipping;
- the engine suites, frontend suite, API suite and the real-engine integration paths are green on the ported content (238/237/0/1 API; 1548/1548 HyDroMA in CI's hydroma-python job; 598/598 vitest measured on main-tree and PR-tree content this session);
- backup/restore is drill-verified again in an isolated environment (46-table parity, zero mismatch);
- the deployment baseline is intact and its VPS path no longer depends on a nonexistent GHCR image;
- all eleven dependency updates are technically reviewed with per-PR empirical evidence, and the one gate breaker (#15) carries a proven, deterministic one-line remediation.

It is **not** PRODUCTION_CANDIDATE/PRODUCTION_APPROVED because: CI has no green full-gate run (owner-gated workflow apply), no staging deployment has actually run, D-DB-01 (PostgreSQL) remains open, monitoring/SLO and backup-drill scheduling remain skeleton boundaries, and the scientific engine output remains **NOT_VALIDATED** by design pending independent scientific validation.

**Scientific status: NOT_VALIDATED preserved at every layer (API stamp, engine output, run rows, all reports). No promotion performed or claimed.**

## 4. Owner-gated items (exact actions, all prepared)

1. **Apply the CI patch** — copy `docs/workflows/verify.yml.proposed` to `.github/workflows/verify.yml` updating the three action versions (`actions/checkout@v7`, `actions/setup-python@v7`, `pnpm/action-setup@v6`), commit on main, push. The first run must go green end-to-end (verify job: Install → typecheck → lint → boundaries → arch → test:arch → tokens → apps → vitest → API tests → build:all; plus hydroma-python and ai-workforce-python). Only then is "CI fixed" true, and the merge-queue runbook settings may be enabled. (Note: with `test:api` now unblocked by the S-1 port, the first green run also validates the API security tests in CI for the first time.)
2. **PR #15** — apply the one-line worker refresh (exact command in the PR comment, id 7440672021) to the PR branch, then merge; or merge and land the refresh on main immediately after. Do not merge bare.
3. **Merge/hold the other ten PRs** per `docs/reports/2026-12-05-dependabot-approval-review.md` (10 APPROVE verdicts; #10/#11/#12 coordinate with the CI apply per that report's priority order).
4. **First staging deployment** — `fly deploy --remote-only` (fly.toml ready) or VPS `docker compose -f infrastructure/deployment/vps/docker-compose.yml up -d` (now builds the committed Dockerfile on first run).
5. Optional, now decoupled: publish a GHCR image if desired — the VPS path no longer requires it (`docker compose pull` fetches it explicitly if it ever exists).
6. Scientific VALIDATED decisions; D-DB-01 PostgreSQL migration; monitoring/SLO and backup-drill scheduling (skeleton boundaries, unchanged).

## 5. Red-line ledger for this session

- Workflow-file writes: **zero attempts** (nine recorded 403s stand; not retried).
- 403s encountered: one anonymous-API **rate-limit** 403 on the Actions runs query (read-side, environmental) — recorded once, not retried; classified as a tooling limitation, never as an application failure.
- Push-triggered run on `c44e43a`: not re-measured (rate limit above) — honestly marked unmeasured; `verify.yml` blob `33c9d400` confirmed unchanged at `c44e43a`, so the Install root cause is still present in HEAD's workflow.
- Branches: none deleted; `en-release-002/s1-portability` preserved at `be5fdb7`; no history rewrite; no force-push.
- Commit messages: re-checked before every push (placeholder-incident lesson from `d765401`).
- Every pushed file re-verified byte-exact after push (blob hashes in section 1).

## 6. Honest limitations (recorded, not hidden)

1. The full-gate CI success (goal 4) is not achieved by this token — it is owner-gated by the workflow-scope red line; everything short of the workflow file itself is complete and verified.
2. The image build for the unified container was not executed (no Docker daemon in the sandbox); compose/Dockerfile validated structurally (YAML parse, path resolution, service/volume sets).
3. The PR #15 branch refresh could not be pushed through the integration's write path (285 KB vendored blob); the remediation is proven, deterministic, and documented at the PR surface.
4. The `c44e43a` push-triggered Actions run was not re-measured this session (rate limit); its predictable-but-unmeasured status is recorded rather than claimed.

## 7. Post-merge addendum — 2026-12-06 (owner consolidation executed; re-verification on main@c6f4a88)

Owner actions measured on main since §1: **all 11 Dependabot PRs (#10–#20) merged** (every merge commit measured in main's history), **PR #21 (`en-release-002/s1-portability`, the S-1 fix) merged**, and **all branches deleted** — the repository now has exactly one branch (`main`), and all future work is main-only per owner directive.

**Post-merge state measured on a fresh clone at `c6f4a88` (this session, live):**

- CI run `47552919058` on `c6f4a88`: `verify` fails at Install — the recorded root cause is still verbatim in HEAD's workflow (`pnpm 12` removed `--no-audit/--no-fund`); the `hydroma-python` job is **green**.
- `pnpm install --frozen-lockfile` (the fixed install form, exactly what CI runs after the patch): **exit 0** on the post-merge lockfile — the 12 merges left the dependency state consistent.
- **One real post-merge defect, measured, then remediated locally:** PR #15 (maplibre-gl 6.19.0→6.20.0) was merged without the vendored-worker refresh, so `packages/spatial/tests/worker-version.test.ts` was **red 2/2** on `c6f4a88` (reproduced failing). The deterministic one-line remediation of §2 goal 6 was executed on the `c6f4a88` tree: `cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs packages/spatial/src/maplibre-gl-worker.mjs` → guard **2/2 green**; refreshed sha256 `03106a5a6e0cff7d459d36f6ca0c3fdea15cfcacec85b5ad19370a49512de598` (byte-identical to the installed 6.20.0 worker — same hash prefix recorded in §2), git blob `59dc2367`, 556,631 bytes. **Landing on main stays tooling-blocked** — the 557 KB blob cannot pass this integration's write tools, and the execution environment has no gh CLI and no push credentials (recorded once, re-confirmed this session): it remains the owner's one-line command below.
- **Full verify-gate emulation on the refreshed tree (`c6f4a88` + the one-line worker refresh), every step measured green:** typecheck exit 0; lint OK; `check:boundaries` OK; `check:tokens` OK; `check:apps` OK; **vitest 601/601 passed** (includes the worker guard 2/2 green); **test:api 237 pass / 0 fail / 1 skip** (the by-design `NOJIN_HYDROMA_URL` opt-in — arithmetic consistent with the S-1 record); **build:all ok (platform + brand)**; and the proposed-patch extras, measured green in advance: `check:arch` OK (45 files scanned), `test:arch` **57/57**.
- `docs/workflows/verify.yml.proposed` is updated in the same commit as this addendum: the three action pins now match merged main (`actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-python@v7`; `setup-node@v4` unchanged, as on main), so the CI apply becomes a verbatim file copy with no hand-merging. Expected blob after this commit: `ec372d82`.

**Remaining owner actions (exactly two):**

1. **CI apply** — `cp docs/workflows/verify.yml.proposed .github/workflows/verify.yml && git add .github/workflows/verify.yml && git commit -m "ci: apply verified verify.yml (pnpm 12 install form, guardrails, ai-workforce job)" && git push`. The first run must go green end-to-end; every step of that gate — including the two proposed-patch extras — is already measured green locally on this exact tree.
2. **Vendored worker refresh on main** — `pnpm install --frozen-lockfile && cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs packages/spatial/src/maplibre-gl-worker.mjs && git add packages/spatial/src/maplibre-gl-worker.mjs && git commit -m "fix(spatial): refresh vendored MapLibre worker to 6.20.0 (post bare-merge of PR #15)" && git push`; expected blob `59dc2367`, sha256 `03106a5a…`; the worker guard then goes 2/2 green inside CI's vitest step.

No new documentation file was created — this addendum updates the existing EN-RELEASE-002 report per owner directive. Workflow-file writes by the agent remain zero attempts (nine recorded 403s stand). No production contact; no history rewrite; no force-push; scientific status NOT_VALIDATED preserved at every layer.
