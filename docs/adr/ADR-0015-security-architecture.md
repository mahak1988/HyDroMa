# ADR-0015 — NOJIN SHIELD security architecture: in-repo, stdlib-first controls for identity, API surface and DevSecOps

- **Status:** ACCEPTED
- **Date:** 2026-12-02
- **Deciders:** project owner (کشت و صنعت دشت امید نارون) via the 2026-12-02 directive
  "موج‌های بعدی طبق اولویت‌های P1–P7 … ادامه بدید و پس از اتمام اعمال
  `docs/workflows/verify.yml.proposed` روی `.github/workflows/verify.yml` (یک قدم) تا
  زنجیرهٔ کامل verify در CI سبز شود" — the P1–P7 priority chain from the S1 threat
  model, executed by the development agent on `main` over `2480a219`.
- **Related:** ADR-0012 (repo standardization), ADR-0014 (MRV/territory),
  `security/nojin-shield/PROGRAM.md` (owner program v1.0),
  `security/nojin-shield/02-architecture/GOV-03-security-architecture.md` (S3 output),
  `security/nojin-shield/01-discovery/S0-security-discovery-baseline.md` (findings
  F-01…F-10), `services/api/src/totp.mjs`, `services/api/src/domains/mfa.mjs`,
  `services/api/src/server.mjs`, `scripts/security/`, `package.json`.

## Context

The S1 threat model ranked the open gaps P1–P7. The owner directed the next waves to
work through them (explicitly naming protected branch, privileged-account MFA, public
endpoint control and the S3 architecture), finishing with the one-step CI apply. The
S0 findings showed: no MFA (F-04), unverified rate-limit coverage on public compute
routes (F-05), no SAST/SCA/secret-scanning/SBOM anywhere (F-02), no API inventory, and
no branch protection (F-03).

## Decision

1. **MFA (P4, S5 slice).** RFC 6238 TOTP implemented with stdlib only
   (`services/api/src/totp.mjs`, RFC 4226/6238 vectors tested). Enrolment, confirm
   (one-time recovery codes stored as SHA-256 hashes), challenge (marks the session
   row `mfa_passed`), disable (requires a valid code; revokes all sessions). The
   dispatch gate in `server.mjs` blocks every authenticated route for MFA-enabled
   accounts until the challenge passes, with an explicit exemption list
   (`/v1/auth/mfa/*`, logout, `/me`) — fail-secure by construction. Enforcement is a
   three-state switch (`challenge` default / `required` pre-deployment / `off` tests).
   Migration 16 adds `user_mfa` and `sessions.mfa_passed` additively.
2. **Public-endpoint abuse controls (P5, S8 slice).** Dedicated fixed-window
   per-IP buckets for unauthenticated traffic — `compute` (science calculators, STAC
   search; 30/min default) and `metadata` (models, collections; 120/min default) —
   with `/health` deliberately unthrottled for liveness probes. Public compute bodies
   capped at 64 KB (413). `scripts/security/check-api-surface.mjs` enforces the
   reviewed public-route allowlist (10 routes) and fails on any new public surface
   (NS-P03 deny by default); the generated API inventory is committed under
   `security/nojin-shield/08-api-security/`.
3. **Local DevSecOps gates (P2, S16 slice).** Stdlib scripts wired into
   `package.json` and `test:arch`: `security:secrets` (high-confidence token
   signatures, private keys, URL credentials, entropy-gated secret-named literals;
   deterministic, no network), `security:sbom` (CycloneDX 1.5 from
   `pnpm-lock.yaml` + workspace manifests + engines pyproject), `security:api-surface`
   (allowlist guardrail). CI mirroring remains the owner's one step (F-01).
4. **Governance by runbook, not by silent settings changes (P3/P7).** Branch
   protection is a repository setting outside the agent's tooling — delivered as an
   exact owner runbook (`16-devsecops/P3-branch-protection-runbook.md`) instead of
   pretending an automated change. The development agent receives an Agent Identity
   Record + kill-switch runbook (`13-agent-security/agent-registry.md`, §۲۲/§۲۹).
5. **S3 architecture (GOV-03).** The layer mapping L01–L13 → assets → witnesses →
   maturity is registered in `02-architecture/GOV-03-security-architecture.md`; this
   ADR is its decision anchor. No WAF/IAM/DAST procurement at this phase (program §۱۱).

## Alternatives considered

- **Keycloak/OIDC now** — rejected: heavy operation cost before real deployment need
  (program §۳۱ note); TOTP-in-service satisfies the GOV-02 requirement today.
- **Global rate limiter only** — rejected: a single bucket lets cheap metadata reads
  exhaust the compute budget and vice versa; per-class buckets match the attack
  paths in S1 scenario B.
- **Enforcing MFA for all accounts immediately (`required` default)** — rejected for
  now: it would lock existing seeded accounts (including the owner seed) out of the
  write paths in the same push; `challenge` mode delivers the control, `required`
  remains the documented pre-deployment switch the owner flips.
- **Gitleaks/OSV-Scanner immediately in CI** — deferred (program §۱۱ selection list):
  local stdlib gates are runnable today and CI mirroring is blocked by the App scope;
  the tools list stays the S16 plan.

## Consequences

- Positive: the highest-leverage open gaps (F-02, F-04, F-05) move from "absent" to
  `TESTED` with committed evidence; the public attack surface becomes script-checked;
  privileged-account takeover (R-04) gains its primary control.
- Negative/limits: the MFA gate applies only to accounts that enrol (adoption is
  voluntary until the owner sets `NOJIN_MFA_ENFORCEMENT=required`); rate limiters are
  in-process (single-instance) as before; SCA/DAST/backup/central logging remain open
  (F-02 residual, F-07, F-08); CI mirroring of all new gates still requires the F-01
  owner step.
- Honesty note: nothing here is claimed `VALIDATED` — independent review (§۴۹) and
  the owner's AC-04 approval are outstanding.

## Verification

`node --test services/api/tests/*.test.mjs` — 205 passing incl. 11 MFA and 6
public-endpoint tests; `node --test scripts/security/*.test.mjs` — 15 passing;
`node scripts/architecture-guardrails.mjs` and `node scripts/check-boundaries.mjs` —
OK; secret self-scan clean over 1634 files; SBOM renders 285 components.
