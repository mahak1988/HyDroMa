# P3 — Branch protection runbook (owner one-step; S16/DevSecOps)

**Priority:** P3 in the S1 ranking — depends on P1 (CI visibility) · **Finding:** F-03 ·
**Risk:** R-03 (unauthorised/unreviewed mutation of main) · **Mission:** NS-M-002.

**Why a runbook:** branch protection is a repository *setting*, not a file in the
repository. The development agent's GitHub App tooling exposes content writes only
(no settings API, no `workflows` scope — verified five times by 403 refusals). Per
AGENTS.md the limitation is recorded, not hidden, and the owner receives the exact
steps below.

## Owner steps (GitHub web UI, ~2 minutes)

1. **Precondition — P1 first.** Apply `docs/workflows/verify.yml.proposed` to
   `.github/workflows/verify.yml` (the same one-step as F-01) and confirm the
   `verify`, `hydroma-python` and `ai-workforce-python` checks appear on a push to
   `main`. Required status checks can only reference checks that have run at least once.
2. Repository → **Settings → Branches → Add branch protection rule** (or "Add ruleset").
   - **Branch name pattern:** `main`
   - ✅ **Require a pull request before merging** — recommended for the future, with
     **"Do not allow bypassing the specified settings" left OFF** and the owner added
     to the bypass/allowlist, because the owner's current convention (AGENTS.md) is
     direct pushes to `main` by the owner and the authorized agent. Alternative
     minimal variant: leave PR requirement OFF but enable the two items below.
   - ✅ **Do not allow force pushes**
   - ✅ **Do not allow deletions**
   - ✅ **Require status checks to pass before merging** → select `verify`,
     `hydroma-python`, `ai-workforce-python`; enable **Require branches to be up to
     date before merging** only if the PR flow is enabled.
3. Optional hardening (same page): **Require conversation resolution before merging**;
   restrict who can push (owner + agent App).
4. Record the change: append one line to `CHANGELOG.md` under the current unreleased
   entry ("branch protection enabled for main — F-03 closed") so the audit trail
   (R-03 evidence column) stays honest.

## Evidence note

F-03 currently says "direct pushes to main succeed without PR" — witnessed by this
program's own commit history. After the owner completes step 2, the closure evidence
is the Settings screenshot (kept locally by the owner, never committed) plus the first
push after the rule (a forced/deleted-branch attempt would now fail; the status-check
requirement becomes visible in the PR or push UI).

## What the agent can and cannot do

| Action | Agent tooling | Status |
|---|---|---|
| Write the runbook | contents write | ✅ done (this file) |
| Read current protection state | no settings API access | ❌ — owner confirms manually |
| Apply the rule | no settings API access | ❌ — owner one step |
| Close F-03 after the fact | contents write (CHANGELOG evidence line) | ✅ after owner step |
