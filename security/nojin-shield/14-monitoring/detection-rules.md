# 14 — Monitoring & Detection (S14 output, first slice — F-08)

**Date:** 2026-12-03 · **Mission:** NS-M-005 · **Basis:** S0 finding F-08 ("no central
security logging/alerting/SIEM; audit rows live in the same DB without retention/export
policy"), S1 scenarios A/B/E, GOV-03 layer L10, program §۴۶ (start from existing
logs/audit, not from installing systems). **No SIEM is installed and no detection
coverage is claimed** — this slice makes the EXISTING audit trail queryable and names
the rules a deployed deployment SHOULD alert on.

## ۱. What exists now (witnessed)

| Capability | Witness |
|---|---|
| Audit trail writes across all domains (MRV, territory, economy, identity, hydroma runs, datasets, platform gate) | `db.mjs` `audit()`; route census in the authorization matrix (`06-authorization/authorization-matrix.md`, column `audit`) |
| **New:** failed logins are security events: `auth.login.failed` with `reason` (`unknown_account` / `inactive_account` / `invalid_password`) + client IP — never the password or email text; the response stays the generic 401 (no user enumeration) | `services/api/src/domains/identity.mjs` (login route); `services/api/tests/auth-security-events.test.mjs` (4 tests) |
| **New:** MFA outcomes are already audited (`mfa.enroll/confirm/challenge.passed/challenge.failed/disable`) — the S5 backend did this; now it is classified as detection input | `services/api/src/domains/mfa.mjs`; `mfa.test.mjs` |
| **New:** security-events report — read-only, stdlib-only CLI that classifies every audited action into its security family, summarises a window (auth/mfa/identity/…), extracts failed-login samples (reason + IP) and emits collector-ready JSON | `scripts/security/security-events.mjs` + 5 tests, wired into `test:arch`; `pnpm run security:events` |
| Rate-limit surface (per-IP limiter, public compute/metadata buckets, MFA limiter) | `server.mjs`; `rate-limit.test.mjs`, `public-endpoint-abuse.test.mjs` |

## ۲. Detection rules (what a deployed deployment SHOULD alert on)

These rules are **registered, not deployed** — there is no alerting infrastructure yet
(F-08 second half, owner-gated P6). They define exactly what to wire when deployment
exists, and they are computable from the audit stream the report emits today.

| Rule | Trigger (audit stream) | Sev anchor | First response |
|---|---|---|---|
| DR-01 Credential stuffing | `auth.login.failed` ≥ 10 for one IP in 15 min (the login limiter threshold) | High | rate limiter already throttles; investigate IP, consider blocklist |
| DR-02 Account-targeted attack | `auth.login.failed` ≥ 5 for one `entity_id` (account) from many IPs in 1 h | High | owner review; enforce MFA (`NOJIN_MFA_ENFORCEMENT=required`) |
| DR-03 Privileged MFA disable | `mfa.disable` on an owner/admin account | Critical | verify with the account owner out-of-band; revoke sessions (the route already revokes all sessions) |
| DR-04 MFA brute force | `mfa.challenge.failed` ≥ 3 for one actor in 5 min (the MFA limiter threshold) | High | MFA limiter already throttles; review session |
| DR-05 Privilege escalation | `member.role` transition to owner/admin by anyone except the org owner | High | dual-control review (NS-P05 gap — see S6 matrix note) |
| DR-06 Sensitive-role invite burst | `member.invite` with role owner/admin ≥ 3 in 1 h per org | Medium | owner review |
| DR-07 Engine integrity anomaly | `hydroma.execute` FAILED repeatedly (≥ 5 in 15 min per org) | Medium | engine health check; G4 stderr tail is the diagnostic |
| DR-08 Platform capability abuse | `platform.capability.request` denied (detail) ≥ 2 for one actor | Medium | owner review (fail-closed gate held) |
| DR-09 Data mass-mutation | `dataset.revision` / `soil.*` / `territory.*` ≥ 20 mutations per actor in 1 h | Medium | owner review |
| DR-10 Recovery anomaly | `hydroma.run.reconcile` ≥ 3 in 1 h | Medium | engine health; stale-run cause |

KPI mapping (program §۴۵): `Security Logging Coverage` = share of routes that emit an
audit action (computed from the authorization matrix: **60 of 153 routes carry audit
actions today — 43 of the 59 write-gated routes audit their mutation**; the read-only
remainder needs none); `MTTD`/`MTTR` are NOT computable until alerting exists — no
number is invented.

## ۳. Retention & export (registered design, no deployment claim)

- The audit table lives in the same SQLite file as the application data (recorded
  honestly in F-08). Before public deployment the owner decision (P6) must split it
  (attach-database or exported stream) so attackers cannot erase their own trail with
  the database.
- The `security-events` CLI is the export seam: it reads the trail read-only and emits
  JSON — a deployment can pipe it to any collector without schema work.
- Retention target (registered, needs P6): raw audit rows ≥ 90 days, security-events
  exports ≥ 1 year; a pruning job must never delete un-exported security events.

## ۴. Honesty note

S14 is `IN_PROGRESS` (first slice). Nothing here is `TESTED` beyond the committed
suites named above; DR-01…DR-10 are design registrations, not deployed detections.
AC-16 (security monitoring tested) stays open until alerting exists in a real
deployment and is exercised.
