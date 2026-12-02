# Agent Security Registry (S13 slice — first entry; program §۲۱–۲۹)

**Mission:** NS-M-002 · **Scope:** the one agent integration that exists today (the
development agent). Any future privileged agent MUST be registered here before its
first connection (program §۵۳ strategic decision; S1 P7).

## AIR-001 — Eco Nojin Development Agent

| Field (program §۲۲) | Value |
|---|---|
| AGENT ID | AIR-001 |
| AGENT NAME | Eco Nojin Development Agent (HyDroMa repo integration) |
| AGENT OWNER | کشت و صنعت دشت امید نارون (platform owner) |
| AGENT PURPOSE | Repository waves: implement, test, document; honest recording of limits |
| AGENT TYPE | Coding/development agent, human-directed per wave |
| MODEL PROVIDER / MODEL ID | Z.ai gateway (GLM-family); per-session instance, no persistence |
| TOOL SET | GitHub content read/write on `mahak1988/HyDroMa`, repo file ops in the sandbox, shell in sandbox, web fetch/search |
| API SCOPE | `contents: write` on `main` only; **`workflows` scope DENIED (verified 5× by 403 `Resource not accessible by integration`)**; issues/comments tooling present but constrained (recorded in NS-M-001 §5) |
| DATA SCOPE | Repository contents + CI check-run reads. **No secrets access, no cloud/infra, no user data systems** |
| EXECUTION POLICY | Sandbox-isolated; local test suites before any push; Conventional Commits; no branch creation (owner directive: main only); no force-push capability |
| NETWORK POLICY | Egress limited to github.com + package registries needed by tests; no production systems exist (U-01 unresolved) |
| MEMORY POLICY | No cross-session secret/state store; session context only |
| APPROVAL POLICY | A3 operations (sensitive changes) executed only on explicit owner directive (each wave); A4 operations (irreversible/critical) NEVER self-executed — owner action required (e.g. verify.yml apply stays owner-decision when tooling refuses) |
| STATUS | ACTIVE under the §۲۸ table below |
| CREATION / EXPIRATION | active since 2026-11 waves; review at each NOJIN SHIELD mission |
| AUDIT POLICY | Every wave = commit history + CHANGELOG entry + mission report (evidence trail) |

## Human-oversight mapping (program §۲۸)

| Level | Agent behaviour in this repo |
|---|---|
| A0–A1 | read/analyse repo, run tests — autonomous |
| A2 | reversible source/doc commits on `main` per owner directive — autonomous with audit |
| A3 | security architecture changes (this wave), CI proposal preparation — owner directive on record before execution |
| A4 | workflow-file application attempts when refused → recorded honestly, escalated to owner; NEVER bypassed |

## Kill-switch runbook (program §۲۹)

Immediate containment if AIR-001 is suspected compromised (IR-05):

1. **Revoke repo access:** GitHub → Settings → Applications → Installed GitHub Apps →
   the agent's app → **Configure → Repository access → remove `mahak1988/HyDroMa`** (or
   Uninstall). Effect: every content write starts failing — verified failure mode is
   the same 403 the agent already receives on workflows.
2. **Suspend the session:** close the chat session hosting the agent (gateway
   control). The agent has no cross-session persistence (memory policy above).
3. **Audit the damage window:** `git log --since="<window>" --stat` on `main`; revert
   suspect commits with `git revert` (history-true, no force push); check
   `CHANGELOG.md` claims against actual diffs.
4. **Rotate if credential exposure is suspected:** the agent holds no stored secrets
   (data scope above); rotate the GitHub App installation and any owner credentials
   that interacted with it during the window.
5. **Record:** append an IR-05 note to `CHANGELOG.md` + a mission-report addendum; set
   AIR-001 `STATUS: SUSPENDED` here until review completes.

Levels: NORMAL (current) / RESTRICTED (write limited to docs) / SUSPENDED (revoke
above) / REVOKED / TERMINATED. Verification note: the revoke step's effect is
**evidence-backed** — it is the same access boundary demonstrated by the five 403
workflow-write refusals recorded in the CHANGELOG.

## Tool-class risk mapping (program §۲۳)

| Tool (AIR-001) | Risk class | Control |
|---|---|---|
| Repo read/search | low–medium | public corpus anyway; no secrets in repo (scanner gate) |
| Content write on main | medium–high | owner directive per wave; Conventional Commits; CI on push; proposed branch protection (P3) |
| Workflow files | DENIED | App scope lacks `workflows` — enforced by GitHub, verified 5× |
| Sandbox shell | medium | sandboxed VM, no credentials in env, policy-blocked commands |
| Secrets/cloud/infra | **not granted** | absent from tooling entirely |
