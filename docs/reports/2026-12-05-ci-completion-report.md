# CI completion report — verify.yml root cause, exact patch, owner actions

**Date:** 2026-12-05
**Status: CI IS NOT FIXED.** No green GitHub Actions run exists. What exists is the
reproduced root cause, a reviewed and locally-verified exact patch, and the precise
owner-side actions required. Per the standing red line, this report does not claim
completion beyond that evidence.

## 1. Failure record (real runs, not assumptions)

Every `verify` run on the repository fails at the Install step within 18–49 seconds:

| Run | Commit / PR | Result |
|---|---|---|
| #197 | `0962f459` (deployment baseline port, main) | failed, 24 s |
| #196 | `eb6b1db3` (portal header fix, main) | failed, 20 s |
| #195 | `af404994` (main at mission start) | failed, 25 s |
| #184–#194 | all 11 Dependabot PRs | failed, 20–39 s each |

## 2. Root cause — reproduced exactly

`package.json` declares `packageManager: pnpm@12.18.0`. pnpm 12 removed the
`--no-audit` / `--no-fund` flags that pnpm 10/11 accepted. `.github/workflows/verify.yml`
(Install step) still passes them:

```
run: pnpm install --frozen-lockfile --no-audit --no-fund
```

Reproduction with pnpm 12.18.0 on the exact main content:

```
$ pnpm install --frozen-lockfile --no-audit --no-fund
error: unexpected argument '--no-audit' found

  tip: a similar argument exists: '--no-bail'
```

That instant CLI failure is the whole story of the 18–49 s red runs: checkout +
setup-node + pnpm setup consume the first ~20 s, then Install dies before any typecheck,
test or build runs.

## 3. The exact patch (already reviewed and on main)

`docs/workflows/verify.yml.proposed` (landed earlier, byte-verified — the earlier
`branches: ain]` reading was a display-layer artifact; the octal dump and TOML/YAML
parse confirm `branches: [main]` byte-exact):

- Install step fixed: `run: pnpm install --frozen-lockfile` (flags dropped; frozen
  lockfile retained).
- Adds `permissions: contents: read` (least privilege).
- Adds `merge_group` trigger.
- Adds `check:arch` + `test:arch` gates (57/57 locally).
- Adds the missing `ai-workforce-python` job (99/99 locally).

**Every step of the proposed file has been executed locally on the exact main tree
`0962f459`**: typecheck exit 0; oxlint 0 warnings/0 errors (442 files); check:boundaries,
check:arch, check:tokens, check:apps all pass; vitest 601/601; API suite 238/234/0/4;
test:arch 57/57; build:all ok; bundle budget ok; HyDroMA pytest 1548/1548;
ai-workforce 99/99; EDI 67 passed/1 skipped.

**One adjustment required at apply time:** the proposed file pins
`actions/checkout@v4`, `actions/setup-python@v5`, `pnpm/action-setup@v4`. The open
Dependabot PRs #10/#12/#11 (reviewed and approved separately) move those to v7/v7/v6.
Apply the proposed content **with those three version lines updated**, or merge the
three PRs first and then apply the proposed file with the same updates. The final
workflow body is otherwise identical to the proposed file.

## 4. Owner actions required (workflow scope is owner-gated)

Nine apply attempts from this integration have returned
**403 "Resource not accessible by integration"** (the ninth recorded under the
main-only standing instruction, per the landing record in `1037116a`) — workflow files
are not writable by this token, and the refusal is recorded once per attempt, not
retried, per the red line. This session made no further attempts.

The owner (any of these, from a machine with push rights):

1. **Apply the patch** — copy `docs/workflows/verify.yml.proposed` to
   `.github/workflows/verify.yml` with the three action version lines updated
   (`checkout@v7`, `setup-python@v7`, `pnpm/action-setup@v6`), commit on main, push.
   Or via UI: open the proposed file, copy its content into the workflow editor.
2. **Watch run #198+** — the first run must go green end-to-end (Install → typecheck →
   lint → boundaries → arch → test:arch → tokens → apps → vitest → API tests →
   build:all, plus the hydroma-python and ai-workforce-python jobs).
3. Only after a real green run: blocker 2 may be marked RESOLVED, and the
   `docs/workflows/merge-queue-runbook.md` owner settings can be enabled.

## 5. What "fixed" will mean

The claim "CI is fixed" is reserved for: a real GitHub Actions run of the patched
workflow succeeding on a main commit. Until that run exists, this report's status line
stands: **CI IS NOT FIXED — root cause reproduced, patch verified locally, apply is
owner-gated.**
