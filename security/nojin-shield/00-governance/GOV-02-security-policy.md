# GOV-02 — Nojin Shield Security Policy

**Document code:** GOV-02 · **Status:** `IMPLEMENTED` (adopted 2026-12-02) · **Supersedes:** nothing · **Review:** with every S-phase wave

This policy consolidates GOV-06, GOV-08, GOV-09, GOV-10, GOV-11, GOV-12, GOV-13, GOV-14 and GOV-15 until they earn standalone documents.

## 1. Access Control Policy (GOV-10)

- Deny by default (NS-P03); least privilege (NS-P02).
- Authorization is enforced server-side per endpoint. Hiding UI elements is not access control (program L03).
- Role model: `viewer < member < manager < admin < owner`; write operations require `owner|admin|manager`.
- Tenant isolation is mandatory: every data access is scoped to an active organization membership.
- Privileged accounts (admin/owner) must not share credentials; each human and each service/agent identity is separate (L01).
- Admin/owner accounts must be protected with MFA before any public production deployment (S5 target; gap recorded in the S0 baseline F-04).
- Access review: privileged memberships and integration credentials are reviewed with every Nojin Shield wave; findings are registered, not silently fixed.

## 2. Data Classification (GOV-06)

| سطح | نام | نمونه |
|---|---|---|
| D0 | Public | محتوای عمومی |
| D1 | Internal | داده داخلی سازمان |
| D2 | Confidential | داده محرمانه (هویت، نشست، MRV، حسابداری) |
| D3 | Restricted | داده بسیار حساس (کلیدها، Secretها، Backupها) |

Rules: data minimisation (NS-P09); encryption in transit everywhere in production; at-rest encryption and key management are S10 scope (current state recorded honestly in the S0 baseline F-07); secrets never enter the repository (GOV-14); keys are separated from data, rotated per risk and never logged; dev and prod keys are separate.

## 3. Authentication & Session Policy (GOV-10/L02)

- Passwords: scrypt with a per-user salt, constant-time verification (implemented; `services/api/src/auth.mjs`).
- Sessions: opaque random tokens, only the SHA-256 hash stored, HttpOnly + SameSite=Lax + Secure cookies, defined expiry, revocation on logout; risk-based rotation and MFA are S5 scope (gaps F-04).
- Login abuse controls: per-IP rate limiting with secure defaults (implemented; SEC-03); no per-account lockout vector by design.

## 4. AI Agent Security Policy (GOV-11)

- Every agent needs an identity record before operating (program §۲۲); no shared human credentials (NS-P10).
- Tool permission is enforced outside the model; prompt text can never grant permission (§۲۳).
- Agents run in the least isolation that covers their capability (sandbox §۲۴); research agents get no infrastructure tools; data-analysis agents get no secrets; development agents get no unconditional production path.
- Approval classes A0–A4 (§۲۸): A3/A4 require explicit human approval bound to a concrete operation, concrete parameters and a valid time window.
- Kill switch: NORMAL / RESTRICTED / SUSPENDED / REVOKED / TERMINATED states must be enforceable and testable (§۲۹; currently `PLANNED` — the agent integration's effective permissions are audited in the S0 baseline).
- Memory/context never creates authorization and never overrides security policy (§۲۶).

## 5. Developer Agent Security (GOV-11/GOV-14)

- Read/search inside scope: allowed. Edit source: controlled. Run tests: sandboxed. Install dependencies: controlled. Shell: restricted. **Read secrets: forbidden unless approved.** Git push / remote changes / deployment / infrastructure changes: require permission. Delete critical data: forbidden without approval (§۳۳.۲).
- Pre-execution control must verify the real operation — not the agent's description of it — and log the decision (§۳۳.۳).
- Current witness: the GitHub App integration writes to `main` directly and holds **no** `workflows` permission (workflow writes refused, five confirmations through 2026-12-02). This is recorded as finding F-03, not treated as a substitute for branch protection.

## 6. Incident Response Policy (GOV-08)

- Cycle: PREPARE → DETECT → ANALYZE → CONTAIN → ERADICATE → RECOVER → LEARN (L11).
- Playbooks IR-01…IR-12 (account/admin compromise, API abuse, data exposure, agent compromise, secret leakage, infrastructure compromise, malware, supply chain, HyDroMA compromise, backup compromise, ransomware). Every playbook must be exercised in a controlled scenario before it counts as tested.
- Emergency tools to be built/tested in S15: emergency account lock, session/token revocation, agent kill switch, service isolation, evidence preservation.

## 7. Backup & Recovery Policy (GOV-09)

- Backups for database, files, configuration, application artifacts and the critical-secret recovery plan (L12).
- Controls: isolation, access control, encryption, integrity checks, retention, protection from unauthorised deletion, **practical restore tests with recorded evidence**.
- RPO/RTO are set per service based on criticality and cost — never uniformly assumed. Current state: no backup/restore evidence exists (S0 baseline F-06/F-07); this policy is forward-binding.

## 8. Security Testing Policy (GOV-12)

- Test classes: SAST, SCA, secret scanning, DAST, API security, authentication/authorization, infrastructure/configuration, file security, agent security (prompt injection, tool misuse, approval bypass, kill switch), sandbox testing, backup restore testing, incident drills, authorised penetration testing with scope and retest (§۳۹).
- Every security claim in reports must cite evidence (NS-P11). DAST never runs against production without an explicit scope.

## 9. Vulnerability Management Policy (GOV-13)

- Cycle: DISCOVER → CLASSIFY → ASSESS → PRIORITIZE → REMEDIATE → TEST → VERIFY → CLOSE.
- Priority uses severity, exposure, exploitability, asset criticality, data sensitivity, attack path and business impact — not CVSS alone.
- SLA (proposed, pending owner ratification): Critical — contain immediately, fix ≤ 72 h; High ≤ 7 d; Medium ≤ 30 d; Low ≤ 90 d. Active exploit on a public critical asset forces immediate containment.

## 10. Secure Development & Change Management (GOV-14/GOV-15)

- Conventional Commits; changes land on `main` with a `CHANGELOG.md` entry; every wave records evidence and honestly records blocked/attempted work.
- Security-relevant changes must state the security impact in the commit/report; secret scanning and dependency review become mandatory gates in S16 before any release path is exercised.
- Release integrity: SBOM for important releases, artifact verification, rollback plan (L13).
