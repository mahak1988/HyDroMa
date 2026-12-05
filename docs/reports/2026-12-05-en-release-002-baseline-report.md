# EN-RELEASE-002 — baseline report (Phase 1, read-only verification)

**Date:** 2026-12-05
**Mission:** EN-RELEASE-002 — release blocker resolution, CI recovery & staging readiness
**Mode at time of writing:** read-only baseline, now complete. No repository file was
modified before this report; the report itself is the first write, landing after the
baseline it records.
**Method:** every claim below is a live measurement taken in this session (authenticated
API reads plus one anonymous control probe). Prior reports were used as leads and are
cited only where their claims were re-verified against the live repository.

## 1. Identity and repository state (measured)

| Item | Measured value |
|---|---|
| Authenticated account | `mahak1988` (id 221644385) |
| Repository | `mahak1988/HyDroMa` — accessible, default branch `main` |
| **main HEAD** | **`84f0d2154c4396167cc1f9c6d796c51bd93f20e3`** — 2026-12-05T00:38:09Z, author mahak1988, "docs(reports): CI completion report — restore the reviewed blob byte-exact (one-word transcription correction)" |
| Open PRs (measured, not assumed) | **11** — #10–#20, all `dependabot[bot]`, all based on `main@fbaaabd6` |
| Branches (measured) | 18 total: 11 `dependabot/*`, `en-release-002/s1-portability` @ `be5fdb79`, `exec/en-prod-001-workspace`, `feat/deployment-baseline`, `main`, `pr/role-rank-guard`, `security/ns-m-006-trustee-wave`, `security/role-rank-and-limiter-hardening` |
| Tags | 0 |
| Total workflow runs | 204; verify runs #175–#200 all `failure`; only successes are Dependabot's dynamic runs #1–#4 |

**Prior-session inheritance found (not in any report on main):** branch
`en-release-002/s1-portability` @ `be5fdb79` (2026-12-05T01:38:53Z) sits exactly one
commit ahead of current main (parent = `84f0d21`). It is an S-1 portability fix touching
4 files (+141/−19): new `services/api/src/python-discovery.mjs`, modified
`engine-execution.mjs`, `exec-worker-security.test.mjs`, `execution-api.test.mjs`. It
has **no CI run** — `verify.yml` triggers only on main push / PR / workflow_dispatch.
Its commit-message evidence is recorded but NOT yet trusted: Phase 2 re-executes the
suites on Linux before any landing decision.

**EN-RELEASE-001 note (honest):** no EN-RELEASE-001 artifact exists under
`docs/reports/` (full directory listing re-measured this session). The review's
findings survive only in the mission brief, which was context-truncated. This baseline
therefore anchors on live measurement plus the three 2026-12-05 reports that DO exist
on main and whose key claims were re-verified here.

## 2. CI state (measured)

- `.github/workflows/verify.yml` is the only workflow. Its Install step still reads
  `run: pnpm install --frozen-lockfile --no-audit --no-fund` — the pnpm-12 root cause
  recorded in `docs/reports/2026-12-05-ci-completion-report.md` is still present at the
  current HEAD, verbatim.
- Run #200 (current HEAD `84f0d21`, push event, id 47455799404): job `verify` —
  **Install step failure**, every later step skipped. Job `hydroma-python` —
  **success** (checkout → setup-python@v5 → editable install → pytest all green).
- Measured nuance the prior reports understate: the Python regression suite is NOT
  silently skipped in CI — it runs green on every push. What is skipped (because the
  verify job dies at Install) includes `pnpm run test:api`, i.e. the API-side security
  tests (`exec-worker-security.test.mjs` etc.).
- The reviewed fix exists on main as `docs/workflows/verify.yml.proposed` (content
  re-read this session: flags dropped, `permissions: contents: read`, `merge_group`
  trigger, `check:arch` + `test:arch` gates, new `ai-workforce-python` job). The
  ci-completion-report's apply-time requirement (bump to `checkout@v7`,
  `setup-python@v7`, `pnpm/action-setup@v6`) stands.
- **Workflow-scope writes remain blocked:** nine apply attempts across prior missions
  returned 403 "Resource not accessible by integration" (last one recorded in
  `1037116a9`). Per the standing red line (a recorded 403 is never retried), this
  session made **zero** workflow-write attempts and will not. CI apply is therefore
  owner-gated, and goal 4 (a real green run on an integration commit) is **not
  reachable by this token** until the owner applies the patch.

## 3. S-1 portability (measured)

- main defect confirmed verbatim — `services/api/src/engine-execution.mjs` line 11:
  `const PYTHON = process.env.NOJIN_HYDROMA_PYTHON || resolve(ENGINE_DIR, ".venv/Scripts/python.exe");`
  (Windows-only venv layout as the default; ENOENT on Linux without the env override).
- Default-branch code search: `"D:/NOJIN"` → 4 hits
  (`services/api/tests/exec-worker-security.test.mjs`,
  `services/api/tests/execution-api.test.mjs`, plus two non-code data files:
  `docs/reports/legacy-2026-11/SCREENSHOTS-2026-11-19.html`,
  `brand/eco-nojin-design-system-v2-qa/validation/audit-raw.json`);
  `"Scripts/python.exe"` → 4 hits (the same two test files,
  `services/api/src/engine-execution.mjs`, and one report document). The two data
  files are historical artifacts, not runtime code — out of repair scope, recorded for
  completeness.
- The branch fix's new module was read in full: ranked discovery (explicit
  `NOJIN_HYDROMA_PYTHON` verbatim → `VIRTUAL_ENV` → `engines/hydroma/.venv`
  (bin/python3, bin/python on POSIX; Scripts/python.exe on Windows) → system
  `python3`/`python`), stdlib-only, no spawn at import time, `candidates()` exported
  for diagnostics. Design is sound; empirical proof scheduled Phase 2 (P0-A).

## 4. Dependabot (measured)

- `.github/dependabot.yml` present on main (`e3637774`): npm root + 2 pip engines +
  github-actions, weekly, reviewable-only, no auto-merge — matches the port record.
- The 11 open PRs enumerated this session match the exact set covered by
  `docs/reports/2026-12-05-dependabot-approval-review.md` (blob `dacb9f5f`): no new and
  no disappeared PRs. Verdicts in that report: 10 APPROVE, #15 maplibre-gl = gate
  breaker with a proven one-file remediation.
- All 11 PR verify runs (#184–#194) measured `failure` — same Install root cause.
- #15 gate hardware verified present: `packages/spatial/tests/worker-version.test.ts`
  (2 rows — vendored-worker sha256 byte-match against the installed worker + header
  version declaration) and `packages/spatial/src/maplibre-gl-worker.mjs` exist on main.
  Vendored version is 6.19.0 per the prior review; empirical guard re-run is Phase 2
  P0-B.

## 5. GHCR availability (measured — the "403 ≠ missing" trap resolved)

- **Control probe:** this sandbox's anonymous token request to `ghcr.io` for a
  known-public scope (`homebrew/core:pull`) ALSO returns `403 DENIED` — identical to
  the target probe. The prior session's "GHCR 403" was therefore environmental egress
  behavior and carries zero information about image existence. Noted once; not retried.
- **Direct existence evidence:** the public packages page for `mahak1988` renders
  **"Packages 0"** — no package of any type has ever been published.
- **Pipeline evidence:** the repository contains no image-publish workflow (only
  `verify.yml`; no GHCR push step anywhere), the Dockerfile is a local-build recipe
  (`docker build -t hydroma .`), and the primary Fly path builds remotely from source.
- **Conclusion: `ghcr.io/mahak1988/hydroma` does not exist and was never published.**
- **New concrete defect found (not recorded in any prior report):**
  `infrastructure/deployment/vps/docker-compose.yml` pins
  `image: ghcr.io/mahak1988/hydroma:latest` with the comment "The image is pulled from
  GHCR … Nothing is built on the server." That reference is **dangling** — the VPS path
  as documented fails at `docker compose up` with a pull error. Narrow fix required
  (Phase 2 P0-C): give the compose file a `build:` section so the server builds the
  committed Dockerfile, and correct the README wording; no publish pipeline is added
  (that is an owner decision).

## 6. Deployment / staging artifacts (measured)

Present on main and re-read: `infrastructure/README.md` (ADR-0016 baseline status
table — monitoring/backup/security-configuration still "Not implemented" boundaries),
`infrastructure/deployment/Dockerfile` (sound: multi-stage, `node:24-bookworm-slim`,
SQLite volume at `/data`, HEALTHCHECK on 127.0.0.1:5180, entrypoint supervising API +
unified host), `fly.toml` (valid app definition, `shared-cpu-1x/512mb`, volume mount,
force HTTPS), `vps/Caddyfile` + `docker-compose.yml`, `environments/example.env`
(no-secret template). Backup/restore scripts exist and are wired into `test:arch`
(`scripts/security/db-backup.mjs`, `db-restore.mjs` + tests). Isolated-environment
backup/restore drill and staging-config validation are Phase 2 items.

## 7. Deviations vs prior recorded state

| # | Prior record | Measured now | Verdict |
|---|---|---|---|
| 1 | Reports landed at `0962f459`/`fbaaabd6` era | HEAD moved 3 docs commits to `84f0d21` | Expected drift; no code delta on the fix surface |
| 2 | "11 open Dependabot PRs" | 11 measured (#10–#20, same set) | Confirmed by measurement, not assumption |
| 3 | "CI IS NOT FIXED until a real green run exists" | Root cause still in HEAD workflow; #200 red at Install; hydroma-python green | Confirmed; still NOT FIXED (owner-gated) |
| 4 | S-1 = open defect (hardcoded Windows paths) | Defect confirmed on main; **plus** an unreported fix branch `en-release-002/s1-portability` @ `be5fdb7` already exists | New fact; fix must be re-proven on Linux before landing |
| 5 | GHCR 403, meaning unknown | 403 reproduced as environmental; image proven absent (Packages 0, no publish pipeline); VPS compose reference dangling | Resolved + new defect recorded |
| 6 | Verify job = the only CI signal discussed | hydroma-python job runs green in CI (Python regressions execute for real) | Nuance recorded for goal 2 |

## 8. Red-line ledger for this session

- 403s encountered: 0 new (workflow writes not attempted; ghcr.io probes recorded as
  environmental once, with a control probe, then abandoned).
- Files modified before this report: none (read-only baseline held).
- Scientific status: untouched — `NOT_VALIDATED` everywhere; no status escalation.
- Branches deleted: none; history untouched; no force-push.

## 9. Phase 2 execution order (post-baseline)

1. **P0-A S-1 empirical proof** — fresh clone at `be5fdb7`, run
   `exec-worker-security` + `execution-api` + full API suite on Linux; negative
   control with an invalid `NOJIN_HYDROMA_PYTHON` (must FAIL loudly, not skip).
2. **P0-B MapLibre #15** — run the worker guard on main; apply PR #15 head + vendor
   refresh in an isolated worktree; guard 2/2 + vitest + build:all evidence.
3. **P0-C VPS compose fix** — dangling GHCR reference repaired narrowly; validated
   locally as far as the sandbox allows (no Docker daemon — compose file validation
   and README correction; image build itself stays CI/owner-side, recorded honestly).
4. **P0-D CI** — no workflow write attempts (red line). Deliverable: re-verified
   patch + owner apply steps; goals 3/4 classified OWNER-GATED with all
   non-workflow prerequisites green.
5. **P1** — Dependabot verdicts spot-re-validated empirically (pip PRs + one npm PR
   minimum); backup/restore drill in an isolated environment; staging configuration
   validation.
6. **Final** — evidence-backed staging readiness report; HyDroMA status stays
   `NOT_VALIDATED`.
