# Merge Queue & workflow apply — owner runbook (P1 + Merge Queue)

**Date:** 2026-12-03 · **Status:** owner actions (agent-side apply is
permission-blocked) · **Supersedes:** nothing · **Related:** the CI
12-constraint task, `docs/workflows/verify.yml.proposed` (blob
`57c8eb4c…`), NS-M-002 P3 branch-protection runbook.

This runbook documents the two remaining owner-side settings that close the
CI task. The agent-side apply of the proposed workflow has been attempted 8
times and refused each time with 403 "Resource not accessible by
integration" — the integration used for pushes can write regular files on
`main` but does not hold the `workflows` scope required to write workflow
files, and it holds no admin permission, so both settings below must be done
by the owner (or by granting the integration the scope first).

## 1. Apply the proposed workflow (P1)

The proposal at `docs/workflows/verify.yml.proposed` (blob `57c8eb4c…`) is
the verified target: `permissions: contents: read`,
`merge_group: types: [checks_requested]`, the pnpm-12 install fix (the
`--no-audit/--no-fund` flags pnpm 12 removed — verified to fail with pnpm
12.18.0), the `check:arch` + `test:arch` gates, and both Python jobs
(`hydroma-python`, `ai-workforce-python`). A byte-exact copy is preserved as
`verify.yml.apply-ready.yml` in the delivery folder.

Option A — manual apply (2 minutes, no permission change needed):

1. Open `https://github.com/mahak1988/HyDroMa/edit/main/.github/workflows/verify.yml`.
2. Replace the entire content with `docs/workflows/verify.yml.proposed`
   verbatim (or with the preserved `verify.yml.apply-ready.yml` copy).
3. Commit directly to `main` with the message
   `ci(verify): apply verify.yml.proposed verbatim (P1) — permissions + merge_group + pnpm-12 install fix`.
4. Verify: the next push to `main` shows the `verify` workflow running
   `Architecture guardrails` and `Guardrail and token tests` steps and the
   `ai-workforce-python` job appears in the Actions list.

Option B — grant the integration the `workflows` scope first:

1. GitHub → Settings → Applications → Installed GitHub Apps → open the
   integration used for pushes (GitHub MCP) → Repository access: ensure
   `mahak1988/HyDroMa` is selected.
2. Under Permissions → Repository permissions → Workflows: set
   **Read and write**, then Save. (Organization repos additionally need the
   org admin to approve the request.)
3. Re-run the one-step apply (a single `push_files` of the proposal onto
   `.github/workflows/verify.yml` on `main`); the 403 disappears once the
   scope is live.

## 2. Enable the Merge Queue on `main`

The `merge_group: types: [checks_requested]` trigger is already in the
proposed workflow — once applied, Merge Queue can be switched on without any
further workflow edit. Merge Queue is an admin repository setting; there is
no REST write for it, so:

1. Open `https://github.com/mahak1988/HyDroMa/settings/branches` (owner
   required).
2. Under the protection rule (or ruleset) for `main`, tick
   **Require merge queue**, then:
   - **Merge method:** merge (or squash — keep it consistent with the
     existing history style; the repo's pushes are linear so squash keeps
     one commit per queued PR).
   - **Group size:** 5 (default is fine for a single-developer flow; smaller
     groups merge faster).
   - **Checks required:** `verify` (the combined status check from
     `.github/workflows/verify.yml`) — with `checks_requested`, the queue
     re-triggers the workflow per candidate group.
   - **Waiting time:** 10 minutes is a sane default for the ~35-minute
     verify chain; raise it if runs are slower than expected.
3. Save the rule. GitHub creates a `gh-readonly-queue/main/...` ref on the
   first queued PR — that is the queue working, not a stray branch.
4. Verify: open a PR, click **Merge when ready** (merge button menu) — the
   PR should enter the queue and gain the `merge-queue` label.

Notes: Merge Queue needs GitHub Team/Enterprise on private repos; public
repos have it on all plans. While Merge Queue is enabled, direct `main`
pushes bypass it (branch protection should be tightened later per the P3
runbook to make the queue the only path).

## 3. Post-apply verification checklist

- [ ] `.github/workflows/verify.yml` blob SHA equals `57c8eb4c…`
      (byte-identical to the proposal).
- [ ] Latest `verify` run on `main` is green **including** the
      `ai-workforce-python` job and the two guardrail steps.
- [ ] `merge_group` appears in the workflow's trigger list on the Actions
      page ("Run workflow" dropdown shows the events it listens to).
- [ ] A test PR queued with **Merge when ready** merges only after the
      checks_requested run passes.
