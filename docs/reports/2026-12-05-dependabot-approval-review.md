# Dependabot approval review — 11 open update PRs (#10–#20)

**Date:** 2026-12-05
**Scope:** every open Dependabot PR on `mahak1988/HyDroMa` at main `0962f459`.
**Method:** each PR's diff taken against its merge-base (not against main — the branches
base on `fbaaabd`, two commits behind, so `main..branch` diffs carry a stale-base
reversal of `eb6b1db` + `0962f459` that is NOT part of any PR). Every npm and pip PR
was applied in an isolated worktree and its relevant tests were actually run on this
sandbox (pnpm store shared; engines installed editable exactly per the CI job
definitions). The three GitHub Actions PRs cannot execute locally; they are assessed
from their exact one-line diffs plus the upstream release notes for each major.
**Policy:** reviewable PRs only — **no auto-merge**; merge decisions are the owner's
(per `.github/dependabot.yml`).

## Verdict table

| PR | Update | Semver | Empirical evidence on the exact PR content | Verdict |
|---|---|---|---|---|
| #20 | vitest 5.1.1 → 5.1.2 (root) | patch | worktree: full vitest suite **598/598** (91 files) | **APPROVE** |
| #19 | @playwright/test 1.65.1 → 1.65.2 (root) | patch | worktree: typecheck exit 0, vitest **598/598**, `playwright --version` = 1.65.2 | **APPROVE** |
| #18 | @deck.gl/core 9.4.1 → 9.4.2 (apps/platform + packages/spatial) | patch | worktree: typecheck exit 0, vitest **598/598**, build:all **ok** (platform + brand) | **APPROVE** |
| #17 | react-router-dom 7.18.5 → 7.18.7 (apps/platform) | patch | worktree: typecheck exit 0, vitest **598/598**, build:all **ok** | **APPROVE** |
| #15 | maplibre-gl 6.19.0 → 6.20.0 (packages/spatial) | minor | worktree: **2 test rows FAIL** — `worker-version.test.ts` (vendored worker ≠ installed worker, sha256 mismatch `c8564c4a…` vs `03106a5a…`; header version check). Remediation **proven locally**: refresh `packages/spatial/src/maplibre-gl-worker.mjs` from the installed 6.20.0 worker → guard 2/2, full suite **598/598**, build:all ok | **MERGE WITH ONE REQUIRED FOLLOW-UP** (see below) |
| #16 | pytest 9.0.2 → 9.2.0 (engines/hydroma `[test]` pin) | minor | editable install at the new pin: HyDroMA suite **1548 passed** | **APPROVE** |
| #13 | httpx 0.28.1 → 0.29.0 (engines/hydroma `[test]` pin) | minor | editable install at the new pin: HyDroMA suite **1548 passed** | **APPROVE** |
| #14 | pytest 9.0.2 → 9.2.0 (engines/ai-workforce `[test]` pin) | minor | editable install at the new pin: ai-workforce **99 passed**; HyDroMA suite also green under pytest 9.2.0 (1548) | **APPROVE** |
| #10 | actions/checkout v4 → v7 (both jobs) | major | diff = 2 version pins only. Upstream: v5 = node24 runtime (hosted runners current); v6 = credentials moved to `$RUNNER_TEMP` (no workflow change); v7 = ESM + **fork-PR checkout refusal by default** — that default only changes behaviour for `pull_request_target` / `workflow_run` triggers, which **this repo does not use** (`push`/`pull_request`/`workflow_dispatch` only; same-repo PRs unaffected) | **APPROVE** |
| #12 | actions/setup-python v5 → v7 (hydroma-python job) | major | diff = 1 version pin. v6 breaking change is node24 (self-hosted runners only); v7 = ESM, upstream: "No changes to action inputs, outputs, or behavior". Workflow passes only `python-version: "3.12"` on ubuntu-latest | **APPROVE** |
| #11 | pnpm/action-setup v4 → v6 (Install step) | major | diff = 1 version pin. `version: 12.18.0` input remains supported and is consistent with `packageManager: pnpm@12.18.0`. Upstream issue #227 affects the `package_json_file` input path, not the explicit `version` input | **APPROVE — watch the first run** (if v6 misbehaves, fall back to v5) |

## Priority order for the owner

1. **#15 maplibre-gl** — the only PR that does NOT pass the verify gate as shipped. It is
   landable only with the mechanical vendor refresh (one `cp` + commit, proven above:
   `cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs
   packages/spatial/src/maplibre-gl-worker.mjs`). Either apply that one-file follow-up to
   the PR branch, or merge the PR and land the refresh on main immediately after. Do not
   merge it bare.
2. **#16, #13, #14 (pip pins)** — both engine suites empirically green at the new pins.
   Note the `[test]` pins are exact-by-policy (supply-chain hardening, S4/NS-M-005);
   these PRs re-pin to a new exact version, which is consistent with that policy once
   locally verified — which this review has done.
3. **#20, #19, #18, #17 (npm patches)** — all empirically green, no interaction with each
   other (disjoint package sets). Merge in any order; Dependabot will rebase the rest.
4. **#10, #12, #11 (Actions majors)** — safe on this repo's triggers, but **coordinate
   them with the CI fix apply** (see the CI completion report): the reviewed
   `docs/workflows/verify.yml.proposed` still pins `@v4`/`@v5`/`@v4`. Either
   (a) merge these three PRs first, then apply the proposed content **with the version
   lines updated to `actions/checkout@v7`, `actions/setup-python@v7`,
   `pnpm/action-setup@v6`**, or (b) apply the proposed file with the bumped versions and
   close the three PRs as superseded. Both paths end at the identical final workflow.

## Coordination note

All 11 PR runs on GitHub (verify #184–#194) fail in 20–39 s at the Install step — the
same `pnpm@12` `--no-audit` root cause as every main push (runs #195–#197). Until
blocker 2 (owner-gated workflow apply) is resolved, merged updates cannot be validated
by a green GitHub run; the local evidence above is the verification record for each.
No PR was merged by this review; no branch was modified or deleted.
