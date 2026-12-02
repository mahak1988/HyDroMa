# GOV-03 — Security Architecture (S3 output, first pass)

**Date:** 2026-12-02 · **Basis:** NOJIN SHIELD `PROGRAM.md` (§۴, §۷–۸, §۴۰); S0 discovery
baseline (`01-discovery/`); S1 threat model (`03-threat-models/`); GOV-02 security policy.
**Mission:** NS-M-002 · **Maturity:** `DESIGNED` → partially `IMPLEMENTED`/`TESTED`
(where code exists, each mapping row cites its witness). This document is re-issued
whenever the architecture changes (program §۶).

## 1. Architectural decision record

ADR-0015 (`docs/adr/ADR-0015-security-architecture.md`) registers the decision set this
document operationalises. Headlines:

- **D1 — In-repo, stdlib-first controls.** No WAF/IAM/DAST/SIEM procurement at this
  phase. Controls are implemented in the existing Node/Python services with
  `node:crypto`/stdlib only (program §۱۱ cost model; §۲۰ economy).
- **D2 — Deny by default at every boundary.** Unauthenticated routes are an explicit,
  script-checked allowlist (`scripts/security/check-api-surface.mjs`); authorization is
  per-route session + RBAC + tenant isolation; the platform-owner capability gate fails
  closed without a configured owner.
- **D3 — MFA as a session gate, not a checkbox.** TOTP enrolment per user, challenge
  marked on the session row, dispatch gate blocks all other routes until passed
  (fail-secure NS-P08). Enforcement switch `NOJIN_MFA_ENFORCEMENT`:
  `challenge` (default) / `required` (GOV-02 pre-deployment target) / `off` (tests).
- **D4 — Evidence over claims.** A security control is `TESTED` only when a committed
  test exercises it (`services/api/tests/*`, `scripts/security/*.test.mjs`) and never
  `VALIDATED` without independent review (program §۴۳).

## 2. Layer mapping L01–L13 → assets and witnesses

Maturity per program §۴۳: `PLANNED` / `DESIGNED` / `IMPLEMENTED` / `TESTED`.

| Layer | Control (this repo) | Witness | Maturity |
|---|---|---|---|
| L01 Identity | users/memberships tables, role rank viewer→owner, account lifecycle via invites | `services/api/src/db.mjs`, `domains/identity.mjs` | `IMPLEMENTED` |
| L02 Authentication | scrypt+salt passwords, opaque sessions (SHA-256 at rest), HttpOnly/SameSite/Secure cookies, **TOTP MFA + per-session challenge gate + single-use recovery codes** | `services/api/src/auth.mjs`, `services/api/src/totp.mjs`, `services/api/src/domains/mfa.mjs`, `tests/mfa.test.mjs` (11 passing) | `TESTED` (MFA: first pass) |
| L03 Authorization | per-route `auth: true`, RBAC `requireWrite`, tenant-isolation tests, four-eyes seller verification, platform-owner capability gate | `domains/economy.mjs`, `tests/tenant-isolation.test.mjs`, `tests/seller-verification.test.mjs`, `tests/platform-capability-gate.test.mjs` | `TESTED` |
| L04 Frontend Security | token in HttpOnly cookie (no localStorage secrets), origin allowlist, RTL apps behind shared shell | `packages/auth-client/src`, `server.mjs` CORS/CSRF layers | `IMPLEMENTED` |
| L05 API Security | CSRF origin rejection, CORS allowlist, 1 MB authed body cap, **64 KB public-compute cap, per-IP compute/metadata buckets, public-route allowlist guardrail, API inventory** | `server.mjs`, `tests/public-endpoint-abuse.test.mjs` (6), `tests/rate-limit.test.mjs`, `scripts/security/check-api-surface.mjs`, `08-api-security/api-inventory.md` | `TESTED` (P5: first pass) |
| L06 Application Security | **local secret scanner** (high-confidence signatures + entropy gate), oxlint, tsc | `scripts/security/scan-secrets.mjs`, `package.json` `security:secrets` | `TESTED` (P2: first pass) |
| L07 Data Security | D0–D3 classification (GOV-02); hashed passwords/tokens; geometry provenance `user_provided`-only; **at-rest encryption & backups still ABSENT (F-07/R-07)** | `db.mjs` migrations 1–16 | `IMPLEMENTED` / gap open |
| L08 Infrastructure Security | 127.0.0.1 default bind; NOJIN_TRUST_PROXY opt-in; **production facts UNKNOWN (U-01, owner-blocked)** | `server.mjs` startServer | `PLANNED` (P6) |
| L09 HyDroMA Security | schema/unit/bounds validation, 256 KB caps, fail-closed model registry, isolated worker, SHA-256 fingerprints, immutable run transitions, `assertSafeGatewayUrl` | `engine-gateway.mjs`, `tests/exec-worker-security.test.mjs`, `tests/runs-integrity.test.mjs` | `TESTED` |
| L10 Detection & Monitoring | audit trail table (all sensitive actions); **no central log/alert pipeline (F-08)** | `db.mjs` audit, domain audit calls | `IMPLEMENTED` / gap open |
| L11 Incident Response | IR policy in GOV-02; **playbooks unexercised (S15 open)** | `00-governance/GOV-02` | `DESIGNED` |
| L12 Recovery | **no backup/restore evidence (F-07)** — S12 scope | — | `PLANNED` |
| L13 DevSecOps | frozen lockfile; four first-party actions; **local gates: secrets scan, SBOM (CycloneDX 1.5), API-surface guardrail wired into `test:arch`/`verify`-adjacent scripts; CI mirror still blocked (F-01)** | `scripts/security/*`, `package.json`, `docs/workflows/verify.yml.proposed` | `TESTED` locally / `PLANNED` in CI |

## 3. Trust boundaries (unchanged from S1, one upgraded)

Boundary 4 (agent↔repo) now carries a written identity record and kill-switch runbook
(`13-agent-security/agent-registry.md`): the development agent holds contents-write on
`main`, no `workflows` scope (verified five times by 403 refusals), no secrets access,
and is bound by the AGENTS.md honesty conventions. Boundaries 1–6 as in S1; the
production edge remains UNKNOWN until P6 fact-gathering.

## 4. Data classification mapping (GOV-02 D0–D3)

| Class | Assets | Controls today |
|---|---|---|
| D0 Public | governance corpus, blueprint, reports, SBOM | none needed; integrity via git history |
| D1 Internal | source, tests, inventories | repo access control; secret scanner keeps it credential-free |
| D2 Confidential | users, sessions, MFA secrets, MRV data, EcoCoin ledger, geometry | scrypt/SHA-256 hashing, MFA gate, tenant isolation, audit trail; **no at-rest encryption** |
| D3 Restricted | platform-owner allowlist decisions, future payment state | capability gate fail-closed; audit with org_id NULL |

## 5. Acceptance-criteria linkage

AC-04 (security architecture approved) — this document is the first-pass deliverable;
approval is the owner's step. AC-05 (sensitive accounts protected) — MFA exists with
voluntary `challenge` mode; `required` mode is the pre-deployment switch (GOV-02).
AC-08 (sensitive APIs tested) — advanced by the public-endpoint and abuse tests.
AC-19 (DevSecOps active) — local gates active; CI mirror pending F-01.

## 6. Open gaps carried forward

F-01 (CI visibility) → owner applies `docs/workflows/verify.yml.proposed` (one step).
F-02 residual (SCA/DAST tools) → S16 later waves. F-03 (branch protection) → runbook
`16-devsecops/P3-branch-protection-runbook.md`, owner one step after F-01. F-06/U-01
(deployment facts) → owner. F-07 (backup/encryption) → S10/S12. F-08 (central logging)
→ S14. All recorded in the S0 register with owners; nothing assumed safe.
