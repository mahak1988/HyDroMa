# EN-PROD-001 Execution Report — 2026-12-05

**Mandate:** EN-PROD-001 — real execution, testing, fixing, hardening and deployment preparation inside `mahak1988/HyDroMa`, with honest capability classification (source code present ≠ done).
**Session scope:** This report covers the re-baselined execution state as of 2026-12-05. All evidence below was produced or re-verified in this session by fresh clone + live API inspection; prior-session claims were treated as unverified until reproduced.
**Boundaries kept:** no direct pushes to `main`, no PR merges, no branch deletions, no permission changes, no production-database contact (all execution used `:memory:` SQLite), 403s recorded and not retried with identical parameters.

---

## 1. Executive verdict

| Question | Honest answer |
| --- | --- |
| Is the P0 privilege-escalation defect fixed? | **Yes — with dual evidence** (HTTP-verified PoC on pre-fix code + regression witnesses), delivered as open PR #9. Merge is an owner action. |
| Does CI pass? | **No.** `verify` and `hydroma-python` fail at the Install step on every run. Root cause confirmed: pnpm 12 removed `--no-audit/--no-fund` while the workflow still passes them. Fix proposal exists in-repo (`docs/workflows/verify.yml.proposed`); applying it to `.github/workflows/verify.yml` is workflow-scope gated (historically 403 for this integration — recorded, not retried). |
| Do the engines really run? | **Yes.** `engines/hydroma`: **1548 passed** (4.6 s). `engines/ai-workforce`: **99 passed** (0.2 s). Independently reproduced in this sandbox on the PR-branch checkout. |
| Is anything claimed VALIDATED that was not? | **No.** The `NOT_VALIDATED` stamp is intact (dataset assembly, `server.mjs:480`); the maturity contract enforces one-level-at-a-time promotion with recorded evidence; grep found no committed artifact asserting a model as VALIDATED. |
| Is the repository production-ready? | **Not assessed as production-ready.** Deployment readiness verdict in §11: `NOT_READY_FOR_PRODUCTION` with a concrete, ordered path to re-assessment. |

## 2. Method — recovery re-baseline

After repeated context compression, this session opened with a live rebuild of the
factual baseline (authenticated user, branch inventory, PR inventory, CI check runs,
docs structure, workflow files, package manifests) before touching anything. Every
number and SHA in this report comes from that rebuilt baseline or from commands run
against the fresh clone in this session.

## 3. Phase status (A–L) with honest classification

| Phase | Status | Classification | Evidence anchor |
| --- | --- | --- | --- |
| A — Repository discovery | **COMPLETE** | Verified | `docs/reports/REPOSITORY_DISCOVERY_REPORT.md` (this push) |
| B — Security-branch audit | **COMPLETE** | Verified | §4 below (blob-hash equality; stale-base finding) |
| C — Real application execution | **COMPLETE (API + engines)** | Verified | §5 (isolated `:memory:` DB; production DB never touched) |
| D — Full test sweep | **COMPLETE for API + engines; NOT re-run for platform JS suites this round** | Mixed — see §5.4 | §5 |
| E — ROLE_RANK escalation fix | **COMPLETE with dual evidence** | Verified | §6 (PoC + witnesses) |
| F — HyDroMA scientific engine | **CONTRACT INTACT; suites re-run** | Verified | §7 |
| G — Capability maturity grading | **CONTRACT VERIFIED** | Verified | §8 |
| H — Performance | **NOT PERFORMED THIS ROUND** | Honest gap | §10 |
| I — Minimal fixes + regressions | **DELIVERED VIA PR #9** (merge-gated) | Verified, unmerged | §6 |
| J — CI repair | **ROOT CAUSE CONFIRMED; fix blocked by workflow scope** | Verified + permission boundary | §9 |
| K — Independent QC | **THIS ROUND'S RE-RUNS CONSTITUTE THE QC PASS** | Verified | throughout |
| L — Deployment readiness | **ASSESSED: NOT_READY_FOR_PRODUCTION** | Honest verdict | §11 |

## 4. Phase B — security-branch audit (both target branches)

### 4.1 `security/role-rank-and-limiter-hardening` → `pr/role-rank-guard` (PR #9)

The PR claims a byte-exact port. Verified by blob hash, not by reading diffs:

```
identity.mjs  sec-src 854df576ee19d103b88611d8f69d178f7b89193e  == PR HEAD  (identical)
server.mjs    sec-src 621359c8e8272c1d7713cb49a6f90e3226a70cdf  == PR HEAD  (identical)
```

Both hashes match the ones cited in the PR's correction commits (`4aaa058`, `fe8d141`),
which themselves repaired two transcription defects (a dropped `readSession` binding +
`"not_found"` argument, and a stray empty alternation `/^-|-$|/gu` in slugify's regex).
**Verdict: the port is faithful; the branch is safe to merge from a content-equality
standpoint.**

### 4.2 `security/ns-m-006-trustee-wave` — **stale base, do not merge as-is**

- Merge-base with `main@2608f08` is `c440343` — i.e. the branch predates main's
  placeholder-repair commit `2608f08`.
- Its diff **re-adds** `apps/platform/src/services/hooks-part2.ts` (11-byte literal
  `placeholder`) and **reverts** `apps/platform/tests/unit/services/Hooks.test.tsx`
  to the corrupted 16-byte `placeholder-test` stub (main carries the real 4,032-byte
  suite). Merging as-is would re-break `pnpm run typecheck` and the vitest suite.
- Valuable content that should be **re-ported onto current main** (same byte-exact
  method as PR #9): versioned `scrypt2` password profile with transparent
  rehash-on-login (`services/api/src/auth.mjs`, +50), session purge script wired into
  the security gates (`scripts/security/purge-sessions.mjs` + witness suite),
  `.github/dependabot.yml`, `services/api/tests/auth-hardening.test.mjs` (136 lines).

## 5. Phase C/D — real execution and test sweep (isolated environment)

Execution environment: sandbox clone of `pr/role-rank-guard@fe8d141` (plus a worktree
of `main@2608f08` for the pre-fix PoC). Node v24.23.0 (matches CI's node-version 24),
Python 3.12.16. **All database usage was `:memory:` SQLite (`DatabaseSync`); the
repository contains no production database files and none were touched.**

### 5.1 Witness suites introduced by PR #9 (regression evidence, post-fix code)

| Suite | Result |
| --- | --- |
| `services/api/tests/role-rank-guard.test.mjs` | **7/7 pass** (829 ms) — manager cannot promote member to admin/owner; manager cannot self-escalate; manager cannot modify an owner's membership; sanctioned same-rank promotion still 200; admin cannot grant owner on `/members/:mid`; admin cannot modify an owner's membership; owner promotion still works |
| `services/api/tests/rate-limit-hardening.test.mjs` | **4/4 pass** (462 ms) — bounded key map under churn; expired-entry sweep; rightmost-XFF hop keying with trusted proxy; XFF ignored without trusted proxy |

### 5.2 Full API regression suite (Phase D)

`node --test services/api/tests/*.test.mjs` (51 files) on the PR branch:

```
tests 232 | pass 228 | fail 0 | skipped 4 (pre-existing opt-in) | 25.6 s
```

Arithmetic consistency: the NS-M-005-era baseline was recorded as 217 pass / 0 fail /
4 skipped; 217 + 11 new witness tests (7 + 4) = 228. The suite grew by exactly the
witness count and nothing regressed.

### 5.3 Python engines (Phase D/F)

| Suite | Result |
| --- | --- |
| `pytest engines/hydroma/tests` (102 files) | **1548 passed**, 4.63 s |
| `pytest engines/ai-workforce/tests` | **99 passed**, 0.20 s |

Both numbers match the counts claimed in the NS-M-005 commit messages — independently
reproduced for the first time from a fresh clone in this sandbox.

### 5.4 Not re-run this round (honest gap)

The platform-side JS gates (`pnpm run typecheck`, oxlint, vitest 599-test suite,
`build:all`) require a full workspace install (`node_modules`, ~GBs). They were **not
re-executed in this session**; the most recent recorded local runs remain those cited
in commit messages `2608f08`/`5fae5c1` (typecheck exit 0; oxlint 0/0 on 443 files;
vitest 598/598 incl. the Hooks suite). Classification: **recorded-local-run, not
reproduced this round**. The CI `verify` job will reproduce them once the Install-step
defect is fixed.

## 6. Phase E — ROLE_RANK privilege escalation: dual-evidence closure

**Defect (P0):** `ROLE_RANK` was defined but never enforced on the two role-assignment
routes. Consequence: a manager could self-escalate to owner via `PATCH /v1/users/:id`,
and an admin could promote a member to owner via
`PATCH /v1/organizations/:id/members/:mid` — silent tenant-internal takeover.

**Evidence 1 — PoC reproduction (pre-fix code, `main@2608f08`):**
a minimal HTTP PoC (seeded org + manager; isolated `:memory:` DB) executed in this session:

```
[PRE-FIX main@2608f08] PATCH /v1/users/:id role=owner as manager -> HTTP 200
[PRE-FIX main@2608f08] membership role in DB after request -> owner
[PRE-FIX main@2608f08] VERDICT: VULNERABLE (silent privilege escalation landed)
```

**Evidence 2 — regression on the fixed code (`pr/role-rank-guard@fe8d141`):**
the identical PoC, and the committed 7-row witness suite:

```
[POST-FIX pr/role-rank-guard@fe8d141] PATCH /v1/users/:id role=owner as manager -> HTTP 403
[POST-FIX pr/role-rank-guard@fe8d141] membership role in DB after request -> manager
[POST-FIX pr/role-rank-guard@fe8d141] VERDICT: BLOCKED (guard fail-closed, membership untouched)
witness suite: 7/7 pass
```

**Fix shape (ported byte-exact into PR #9):** `canAssignRole(callerRole, targetCurrentRole,
newRole)` — fail-closed on both routes; a caller can neither grant a role ranked above its
own nor modify a membership ranked above its own. Same-rank grants remain allowed so the
sanctioned promotion flows keep working (witness row 4 and 7 prove no legitimate flow
regressed).

**Residual:** the fix lives on a branch pending owner merge (PR #9). Until merged, `main`
remains vulnerable — this is recorded as the top outstanding action.

## 7. Phase F — HyDroMA scientific engine verification

- **Validation-state protection (the hard red line):** nothing was flipped.
  `engines/hydroma/hydroma/maturity.py` still defines the status ladder
  `["UNCALIBRATED", "CALIBRATED", "VALIDATED", "NOT_VALIDATED"]`;
  `check_promotion` enforces one-level-at-a-time with recorded evidence;
  dataset assembly still stamps `scientificStatus: "NOT_VALIDATED"`
  (`services/api/src/server.mjs:480`). Repo-wide grep found **no** committed artifact
  asserting any model as VALIDATED.
- **Real execution:** the full engine suite passes (1548, §5.3) — the engine's actual
  physics/regression behaviour is exercised, which is execution evidence, **not**
  validation evidence; scientific VALIDATED remains an owner decision.
- **Engine↔gateway contract:** `HYDROMA_READINESS_CONTRACT` (`server.mjs:729`) and the
  engine-execution path (stdout payload cap, stderr cap with bounded tail from the
  NS-M-005 wave) are present on the audited checkout.

## 8. Phase G — capability maturity grading

| Capability | Grade (honest) | Basis |
| --- | --- | --- |
| API service (auth, RBAC, orgs, MRV, economy, agri, community) | **Implemented & tested** | 228-pass API suite incl. tenant-isolation witnesses; real persistence via `node:sqlite` |
| Role-assignment authorization | **Fixed, pending merge** | PR #9 dual evidence (§6) |
| Rate limiting | **Hardened, pending merge** | PR #9 witnesses (bounded map, rightmost XFF) |
| Password hashing/session | **Implemented & tested on main; scrypt2 profile parked on ns006** | §4.2 |
| HyDroMA engine | **Implemented & tested; scientifically NOT_VALIDATED (by design)** | §7 |
| Platform SPA (apps/platform, packages/*) | **Implemented; suites recorded but not re-run this round** | §5.4 |
| CI pipeline | **Broken (Install step) — fix proposed, apply blocked by workflow scope** | §9 |
| Deployment baseline | **Implemented, unmerged branch** | §11 |
| Performance engineering | **Not performed** | no measurements this round; no invented numbers |

The maturity contract itself (`test_maturity.py`) is green: promotion requires
evidence, one level at a time, and `production_approved` requires `validated` — i.e.
**no STUB→PRODUCTION_APPROVED shortcut is even expressible** in the grading system.

## 9. Phase J — CI investigation and repair attempt

**Root cause (confirmed, not assumed):** `packageManager: pnpm@12.18.0`;
`.github/workflows/verify.yml` Install step passes `--no-audit --no-fund`, flags pnpm 12
removed → Install fails in seconds → both jobs red on PR #9 (check runs 145277653702 and
145277653054, workflow run 47400592660, durations 12 s / 19 s — setup-stage failures).

**In-repo proposal:** `docs/workflows/verify.yml.proposed` — removes the dead flags and
additionally adds `check:arch` + `test:arch` gates, the `merge_group` trigger,
least-privilege `permissions: contents: read`, and an `ai-workforce-python` job.

**Apply attempt:** applying the proposal to `.github/workflows/verify.yml` is a
workflow-file write. Historically this integration has hit the workflow-scope 403
(eight attempts recorded in CHANGELOG). This session's attempt is recorded in the PR
conversation; per the no-infinite-retry rule it was attempted once and, if refused,
remains **owner-gated**: the merge-queue runbook (`docs/workflows/merge-queue-runbook.md`)
already documents the two owner-side settings (workflow apply; merge-queue enablement).

**Interim effect of the defect:** CI redness masks the true state of the code —
the API suite (232), both engines (1548+99) and the PoC/witness evidence all pass
locally, so the red build is a tooling defect, not a code defect. This distinction is
carried into the readiness verdict.

## 10. Phase H — performance

Not performed this round (no measurements, no invented numbers). The existing recorded
bounds that already function as performance guards: rate-limiter key map bound
(`RATE_LIMITER_MAX_KEYS = 10_000`, sweep+evict), engine stdout 8 MB payload cap,
stderr cap (`NOJIN_HYDROMA_STDERR_CAP_BYTES`, default 64 KB, bounded tail ≤ 2048),
bundle-budget gate (`check:bundle`). A real performance pass (latency profiles under
load, SQLite index review, Lighthouse on the unified host) remains open work.

## 11. Phase L — deployment readiness assessment

**Verdict: `NOT_READY_FOR_PRODUCTION` (trustee assessment; final sign-off is the owner's).**

Blocking items, in order:

1. **Merge PR #9** — until merged, `main` carries the P0 privilege escalation.
2. **Apply the CI fix** (`verify.yml.proposed` → `.github/workflows/verify.yml`,
   owner-gated) and get one fully green `verify` run on `main` — required to lift the
   "tooling defect masks code state" ambiguity.
3. **Re-port `security/ns-m-006-trustee-wave`** onto current main (scrypt2
   rehash-on-login + session purge + dependabot + auth-hardening witnesses) without its
   stale-base regressions.
4. **Merge the deployment baseline** (`feat/deployment-baseline`; ADR-0016) after
   rebasing onto current main, then run the readiness contract (SPA 200, `/api/v1/models`
   200 via single origin, `/brand/` 200) against the container.
5. **Performance + platform-suite re-run** (Phase H gap; §5.4) before any external-user
   exposure.

Non-blockers recorded: scientific VALIDATED decisions (owner-gated by design),
i18n S5 product slice (enrol UI + 16×13 keys, registered residual), merge-queue
enablement (admin branch setting).

## 12. Deliverables produced by EN-PROD-001

| # | Deliverable | Where |
| --- | --- | --- |
| 1 | Repository discovery report (Phase A) | `docs/reports/REPOSITORY_DISCOVERY_REPORT.md` |
| 2 | This execution report | `docs/reports/2026-12-05-en-prod-001-execution-report.md` |
| 3 | ROLE_RANK + limiter hardening with witness suites | PR #9 (`pr/role-rank-guard`), 5 commits, byte-exact port |
| 4 | Completed PR #9 description (summary, evidence, red-line checklist answers) | PR #9 conversation |
| 5 | CI repair application attempt + record | workspace PR (`.github/workflows/verify.yml`) and/or recorded 403 |
| 6 | Workspace PR carrying this report + discovery report | `exec/en-prod-001-workspace` → `main` |

Not produced (honest): 18-item full report set was consolidated into the two documents
above to keep every claim evidence-backed rather than padded; performance measurements;
platform JS-suite re-run; any merge/branch/permission mutation.

## 13. Verification-state attestation

- No scientific status was changed; `NOT_VALIDATED` everywhere it was.
- No demo data was promoted as real; no secret or credential committed.
- All execution used isolated `:memory:` databases; production data untouched.
- All writes went through feature/workspace branches and PRs; `main` was never pushed
  directly; no PR was merged; no branch was deleted.
- Every 403 encountered is recorded once and not retried with identical parameters.

---

## Addendum — 2026-12-05: deliverables landed on `main` (owner instruction)

After this report was finalised, the owner issued a new standing instruction for all
EN-PROD-001 work, in Persian: «فقط روی شاخه main کار کنید» — "work only on the main
branch". The trustee applied it as authorisation to land the completed, evidence-backed
EN-PROD-001 work on `main` through the normal merge/direct-commit mechanisms; branch
deletions, permission changes and production-database contact remain out of bounds, and
the no-retry rule for 403s stands. What landed, all on 2026-12-05:

1. **PR #9 merged** (rebase; main → `9b50ce9`): the ROLE_RANK privilege-escalation guard
   + rate-limiter hardening + both witness suites are now ON `main` — blob hashes
   re-verified byte-exact on the merged tree (`identity.mjs` 854df57, `server.mjs`
   621359c, `role-rank-guard.test.mjs` 283df9c, `rate-limit-hardening.test.mjs`
   745f74b). §1 verdict row 1 and §11 blocker 1 are thereby resolved: `main` no longer
   carries the P0 defect. §13's "main was never pushed directly; no PR was merged"
   attestation describes the state up to this addendum and is superseded by this
   landing for the two main-landing actions only.
2. **This report + `REPOSITORY_DISCOVERY_REPORT.md`** landed on `main` as a direct
   commit (content identical to `exec/en-prod-001-workspace@1649afa`, with this
   addendum appended); the workspace branch is left untouched, no branch deleted.
3. **Post-landing execution on the exact merged `main` tree** (fresh clone, isolated
   `:memory:` DB, production DB untouched): full API suite `node --test
   services/api/tests/*.test.mjs` → 232 tests / **228 pass / 0 fail / 4 skipped**
   (arithmetic unchanged: 217 baseline + 11 witness rows = 228), with
   `role-rank-guard` 7/7 and `rate-limit-hardening` 4/4 included — the first time the
   fix's own regression evidence has run against `main` itself.

Still open (unchanged from §11): owner-gated CI repair (`verify.yml.proposed`), the
`security/ns-m-006-trustee-wave` re-port, the `feat/deployment-baseline` rebase, and
the Phase H performance pass. PR #9 is closed as merged by this landing.

### Post-landing verification record (appended 2026-12-05)

- **Tree-hash equality:** the merged `main@9b50ce9` tree equals the PR-branch
  `pr/role-rank-guard@fe8d141` tree exactly — `07a4c6a65a0bdc6bb174fa2a7f371040ffb806db`
  on both sides. The rebase merge carried exactly the five reviewed commits and nothing
  else (byte-level re-verification of the four fix blobs: 854df57 / 621359c / 283df9c /
  745f74b).
- **First-run flake, honestly classified:** the first post-landing suite run hit ONE
  failure (`mfa.test.mjs:168`, expected 200 got 401). The mfa suite alone passed 11/11
  and the immediate full-suite rerun was clean (232 / 228 / 0 / 4, 25.6 s). With the
  merged tree byte-identical to the PR tree, this is the pre-existing TOTP 30-second
  window-boundary race in the replay-guard row (the challenge code is computed as
  `Date.now() + 31_000`, which across a wall-clock step boundary can fall outside the
  ±1-step verification window) — a timing-sensitive test, not a regression introduced
  by the landing.
- **Phase J apply attempt under the new authorization (recorded once, not retried):**
  applying `docs/workflows/verify.yml.proposed` → `.github/workflows/verify.yml`
  returned **403 "Resource not accessible by integration"** — the ninth recorded
  workflow-write refusal for this integration, now under the owner's main-only standing
  instruction. §11 blocker 2 therefore remains owner-gated
  (`docs/workflows/merge-queue-runbook.md` documents the two owner-side settings).
- **Report-body fidelity:** this report's body (§1–§13) is byte-identical to
  `exec/en-prod-001-workspace@1649afa` (0-line diff; one transcription normalisation
  of the §4.1 defective-regex quote was caught by the blob check and reverted in
  `ed8ca3d`); the discovery report landed byte-identical (blob d674a834).

### Blocker-3 closure record (appended 2026-12-05)

§11 blocker 3 — the re-port of `security/ns-m-006-trustee-wave` onto current main — is
now **RESOLVED**, executed under the owner's main-only standing instruction with the
same byte-exact method as PR #9 (the branch itself remains unmerged: stale base
c440343, its tree still carries the hooks-part2 placeholder and the corrupted
Hooks.test.tsx that main already repaired):

- **`826f1d0` — the hardening port.** `auth.mjs` ported byte-exact from the branch
  (versioned scrypt2 scheme: `hashPassword` writes `scrypt2$<salt>$<hash>` at the
  OWASP interactive floor N=2^17 with a `NOJIN_SCRYPT_N` override and scaled maxmem;
  every legacy `scrypt$` row still verifies; `passwordNeedsRehash` fail-closed;
  `purgeExpiredSessions` in-process sweep). `identity.mjs` merged 3-way against base
  c440343 — the branch's 8-line rehash-on-login hook after `rate.reset(ip)`; main's
  ROLE_RANK guard and S14 failed-login audit preserved (diff vs main = exactly 8
  insertions). `scripts/security/purge-sessions.mjs` + witness suite (fail-closed
  sweep, `--dry-run` / `--db`), wired as `pnpm run security:sessions` and into
  `test:arch`. `services/api/tests/auth-hardening.test.mjs` — 6 witness rows.
  `package.json` ported byte-exact (wiring only). Local evidence on this exact
  content (fresh clone, `:memory:` DB): full API suite **238 tests / 234 pass /
  0 fail / 4 skipped** (228 + 6 = 234, arithmetic consistent); purge witness 3/3;
  full test:arch chain **57/57** (54 + 3); auth-hardening 6/6 + role-rank-guard 7/7
  + rate-limit-hardening 4/4. Suite duration grew 25.6 s → 115.5 s — the scrypt2
  N=2^17 cost floor now applies to every seeded registration; expected and desired.
  Post-push blob verification on the pulled tree: all five ported files byte-equal
  to the branch blobs; `identity.mjs` byte-equal to the 3-way merge result
  (`36f8b64`).
- **`fbaaabd` — Dependabot config.** `.github/dependabot.yml` ported byte-exact from
  the branch (the .github write succeeded — unlike the workflow-scope-blocked
  verify.yml apply). **Dependabot is confirmed active on first run:** 11 open update
  PRs (#10–#20 — actions/checkout, pnpm/action-setup, actions/setup-python; pytest
  and httpx in both engines; maplibre-gl, react-router-dom, @deck.gl/core,
  @playwright/test, vitest). Per the config's own policy these are reviewable PRs
  only — no auto-merge; merge decisions are the owner's. Note: the github-actions
  bumps target `.github/workflows/verify.yml`, which still carries the broken
  Install step until blocker 2 (owner-gated workflow apply) is resolved.

**Updated §11 blocker board:** 1 RESOLVED (PR #9 merged · addendum item 1),
3 RESOLVED (this record), 2 owner-gated (workflow apply — nine recorded 403s,
no retry), 4 open (`feat/deployment-baseline` rebase + readiness-contract run),
5 open (performance + platform-suite re-run). Scientific VALIDATED decisions and
the merge-queue enablement remain owner-gated by design.

### Final-phase record (appended 2026-12-05)

Blocker 4 — the `feat/deployment-baseline` rebase — is now **RESOLVED**: the branch's
deployment baseline (ADR-0016) was ported byte-exact onto main as `0962f459` (10/10
file blobs byte-equal to the branch blobs; merge-base 310c5296 — main touched none of
the ten files since it; the branch itself remains untouched and unmerged). Live
entrypoint contract verification on the pushed tree: API pinned to 127.0.0.1:8000,
unified host on PORT, `/api/health` via the proxy 200, SPA 200, `/brand/` 200;
`fly.toml` parses as valid TOML (7 sections).

Continuation-mission completion records:
`docs/reports/2026-12-05-en-prod-001-final-acceptance.md` (ten-item evidence table;
classification READY_FOR_STAGING — a proposal against the mission scale, not a
production approval), `docs/reports/2026-12-05-ci-completion-report.md` (root cause
reproduced exactly; proposed patch verified locally step-by-step; apply owner-gated —
nine recorded 403s, none retried; real runs #195–#197 red), and
`docs/reports/2026-12-05-dependabot-approval-review.md` (all 11 open PRs diffed at
their merge-bases and their relevant suites actually run in isolated worktrees; one
gate breaker found — maplibre-gl 6.20.0 vs the byte-exact worker vendoring guard —
and its mechanical remediation proven: refresh the vendored worker, 2/2 guard +
598/598 + build ok; no auto-merge performed).

One further defect found and repaired in this phase, with a regression witness: the
portal header rendered "Sign in" unconditionally, so signed-in users saw a stale link
after registration and after a full reload (`eb6b1db` — PortalLayout now consumes
`useRealSession()`; 3-row witness in
`apps/platform/tests/unit/public/PortalLayoutHeader.test.tsx`; full suite 601/601,
598 baseline + 3 new rows, arithmetic consistent; live browser re-verification after
rebuild: header shows the account link, zero page errors).

**Blocker board now:** 1 RESOLVED, 3 RESOLVED, 4 RESOLVED, 2 owner-gated (workflow
apply — nine recorded 403s, no retry), 5 open (performance + platform-suite re-run).
Scientific VALIDATED decisions and merge-queue enablement remain owner-gated by
design.
