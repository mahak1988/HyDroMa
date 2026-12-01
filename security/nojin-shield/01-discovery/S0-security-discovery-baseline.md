# S0 — Security Discovery Baseline (Mission NS-M-001, first pass)

**Date:** 2026-12-02 · **Method:** strictly read-only audit (program S0 prohibitions respected — no code changes, no tool installs, no infrastructure changes) · **Evidence base:** repository main at `14848751` (the adoption commit), API core `services/api/src/server.mjs` (sha `84641470`), `services/api/src/auth.mjs` (sha `6add3fba`), root `package.json` (sha `2fc21d62`), the 44-file API test inventory, and CI check-run records observed through the GitHub API.

Every claim below cites its witness. Unknowns are registered as UNKNOWN per the S0 acceptance criterion — they are **not** assumed safe.

## 1. Security Baseline (summary)

The ecosystem currently consists of a monorepo with a modular-monolith API (20 domain modules over SQLite), a Python scientific engine with an isolated exec worker, a standalone EDI service, a stdlib-only governance engine, TypeScript packages and three app surfaces (platform SPA, marketplace, brand). There is **no documented production deployment** (no domain, TLS, WAF, cloud or backup evidence), so the live attack surface beyond the repository itself is UNKNOWN. Core application-layer controls exist and are test-covered (authentication, session security, RBAC, tenant isolation, rate limiting, CSRF/CORS, payload limits, run integrity fingerprints, engine boundary hardening, owner-gated capability gate, audit trail). The two largest verified gaps are pipeline-level: the CI `verify` job has been red at Install since 2026-11-28 and no SAST/SCA/secret-scanning/SBOM exists anywhere.

## 2. Asset Registry (GOV-05 initial)

| Asset ID | Asset | Type | Public exposure | Data class | Security status (evidence) |
|---|---|---|---|---|---|
| AS-01 | `apps/platform` — unified SPA + PWA (agriculture, communities, projects, territory, rewards, marketplace, models, notifications, resources sections) | Frontend | UNKNOWN (no deployment documented) | D1 | CSP/header set not verified; tokens via HttpOnly cookie (auth.mjs) |
| AS-02 | `apps/market` — marketplace storefront + seller dashboard | Frontend | UNKNOWN | D1 | content-backed catalog by design (apps.json v2 hybrid); no payment code exists |
| AS-03 | `apps/brand` — brand site | Frontend | UNKNOWN | D0 | static |
| AS-04 | `packages/*` — api-client, auth-client, ui, i18n, validation, scientific, hydroma-client, … | Libraries | none | D1 | lint/typecheck/guardrail-covered |
| AS-05 | `services/api` — modular monolith (server core + 20 domain modules) | Backend API | binds `127.0.0.1:8000` by default (`startServer` host default); real exposure depends on undocumented deployment | D2 | fail-closed per-route auth; RBAC + tenant isolation; rate limiter; CSRF origin check; payload caps |
| AS-06 | API SQLite database (`services/api/src/db.mjs`, migrations 1–14) | Data store | none (file) | D2 (scrypt password hashes, session token hashes, MRV, ledger, audit) | no at-rest encryption; no backup evidence; token stored hashed only |
| AS-07 | `engines/hydroma` — scientific engine + `exec_worker.py` | Compute (code execution) | none directly; spawned by API | D2 | isolated child process; fail-closed model registry; NOT_VALIDATED banner; SHA-256 manifest/input/output fingerprints; 44-test inventory incl. `exec-worker-security.test.mjs` |
| AS-08 | `engines/ai-workforce` — stdlib-only governance engine | Compute | none | D1 | stdlib-only enforced by R3 guardrail + 99-test suite |
| AS-09 | `services/edi` — standalone Python EDI service (contracts, provenance, quality, storage, security policy, registry) | Service | none documented | D2 | security policy module present; integration bridge test `edi-bridge.test.mjs` |
| AS-10 | `engines/hydroma/connect` — external data connectors (CHIRPS, ERA5, Sentinel-2) | Egress client | egress only | D1 | SSRF protection + SHA-256 verified cache (ADR-0011 witness) |
| AS-11 | `lab/` — benchmark harness, real-data pipeline | Dev tooling | none | D1 | dev-only |
| AS-12 | CI/CD — GitHub Actions `verify.yml` (jobs: `verify`, `hydroma-python`) | Pipeline | GitHub-hosted | D1 | **`verify` job red at Install since 2026-11-28 (pnpm 12 removed flags); 5th workflow-write refusal 2026-12-02; no SAST/SCA/secret scanning** |
| AS-13 | GitHub repository `mahak1988/HyDroMa` (public) + release path | Source/release | public read | D2 | direct pushes to `main` succeed without PR (observed); branch protection setting UNKNOWN |
| AS-14 | Integration credentials & env surface: `NOJIN_OWNER_EMAIL/PASSWORD`, `NOJIN_PLATFORM_OWNER_EMAILS`, `NOJIN_ORIGINS`, `NOJIN_RATE_LIMIT_*`, `NOJIN_TRUST_PROXY`, `NOJIN_COOKIE_SECURE`, `NOJIN_HYDROMA_PYTHON`, `PORT` | Secrets/config | none | D3 | env-only, never committed or printed (witnessed by `owner-seed.test.mjs`); no secret manager; production injection method UNKNOWN |
| AS-15 | Governance corpus — `docs/` (blueprint, ADRs, reports) + `security/nojin-shield/` | Documentation | public | D1 | honest-recording convention (AGENTS.md) |
| AS-16 | AI/Agent estate — the development agent integration (GitHub App: repo contents write, **workflows denied**), the HyDroMA exec worker, `ai-workforce` | Agents | scoped | D2 | effective permissions verified by refusal records; no agent identity registry yet (L01 gap) |

Critical assets: AS-05, AS-06, AS-07, AS-12, AS-13, AS-14. No asset inventory entry may be added without its security status; unknowns stay explicit.

## 3. Attack Surface Map

- **Unauthenticated (public) API routes (verified in `server.mjs` core):** `GET /health`, `GET /v1/models`, `GET /v1/stac/search`, `GET /v1/stac/collections/:id`, `POST /v1/science/gdd`, `POST /v1/science/et0` (both `auth:false`), plus the identity endpoints (login/register/logout — necessarily public). JSON body limited to 1 MB; science calculators are deterministic and payload-bounded. **Rate-limit coverage on the public compute routes is not evidenced** (finding F-05).
- **Authenticated API:** every other `/v1/*` route fails closed without a valid session cookie; user must be `active`; write routes further require owner/admin/manager; all data access org-scoped.
- **Network position:** the API server binds `127.0.0.1` by default; production exposure requires a deliberate deployment step that is currently undocumented → the browser↔API trust boundary in production is UNKNOWN.
- **Repository surface (public):** the repo is publicly readable; issues/PRs can be opened by anyone; write requires the owner account or the App integration (contents write, no workflows). Supply-chain surface: npm/pnpm dependencies (`pnpm-lock.yaml`, frozen install in CI), PyPI installs (`engines/*[api,test]`, pytest), GitHub Actions (actions/checkout@v4, setup-node@v4, setup-python@v5, pnpm/action-setup@v4).
- **Agent surface:** one development agent integration with repo contents write on `main` (verified, this wave's commits); no production agent with tool/data access beyond the repository exists today.
- **Payments/HIC:** no payment code exists anywhere (owner-gated by design); HIC is hard-INACTIVE, non-issuable/non-transferable (`hic.test.mjs`) → the financial fraud scenarios of program §۳۵ have no surface yet.
- **File upload:** no upload endpoints found in the audited API core; file security is mostly future scope (program §۳۶).

## 4. Existing Security Controls (with witnesses)

| Control | Witness | State |
|---|---|---|
| Password storage: scrypt, per-user 16-byte salt, `timingSafeEqual`, scheme-prefixed format | `services/api/src/auth.mjs` (read 2026-12-02); `security.test.mjs` | `IMPLEMENTED` / `TESTED` (suite runs in `test:api`) |
| Sessions: opaque 32-byte token, only SHA-256 hash stored, 7-day expiry, expiry sweep on read, revocation; cookie HttpOnly + SameSite=Lax + Secure(auto, proxy-aware) | `auth.mjs`; `cookie.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Fail-closed per-route authentication; user must be `active` | `server.mjs` dispatch loop | `IMPLEMENTED` |
| RBAC + tenant isolation (org-scoped queries, membership checks, write-role gate) | `server.mjs` core; `tenant-isolation.test.mjs`, `security.test.mjs`, `seller-verification.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Per-IP fixed-window rate limiting, secure defaults, invalid-config fails safe, no per-account lockout; documented multi-instance limit | `server.mjs` (`createRateLimiter`); `rate-limit.test.mjs` | `IMPLEMENTED` / `TESTED` (single-instance) |
| CSRF: cross-origin state-changing requests rejected via `Origin`; SameSite=Lax second layer | `server.mjs` handler; `cors.test.mjs` | `IMPLEMENTED` / `TESTED` |
| CORS allowlist; wildcard never combined with credentials | `server.mjs` (`cors`) | `IMPLEMENTED` |
| Payload limits: 1 MB JSON; 256 KB run input/output; provenance/units caps; SENSITIVE_KEY scrubbing (secrets never logged) | `server.mjs` (`readJson`, `findSensitiveKey`, MAX_* constants) | `IMPLEMENTED` |
| Run integrity: canonical JSON + SHA-256 fingerprints (input/parameter/snapshot/manifest/output), immutable status transition machine | `server.mjs`; `runs-integrity.test.mjs`, `runs-hardening.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Engine boundary: isolated worker process, fail-closed model/version registry, NOT_VALIDATED banner, dotted-id aliasing, gateway URL safety (`assertSafeGatewayUrl`), execution slots | `engines/hydroma/hydroma/exec_worker.py`; `exec-worker-security.test.mjs`, `engine-gateway.test.mjs`, `engine-execution.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Platform-owner capability gate: payments/HIC decisions need an explicit allowlist (`NOJIN_PLATFORM_OWNER_EMAILS`); empty list disables decisions (fail-closed) | `server.mjs`; `platform-capability-gate.test.mjs`, `hic.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Audit trail: `audit()` writes across domains (`owner.seed.*`, task/activity events, MRV/territory audits) | `db.mjs`; `owner-seed.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Credential hygiene: seed refuses to run without env credentials, never prints them; slug conflicts refused | `services/api/scripts/seed-owner.mjs`; `owner-seed.test.mjs` | `IMPLEMENTED` / `TESTED` |
| Architecture guardrails R1–R3 (incl. ai-workforce stdlib-only), boundaries, tokens, apps manifest, bundle budget | `scripts/architecture-guardrails.mjs` etc.; `test:arch` | `IMPLEMENTED` / `TESTED` (local) — **not monitored in CI (F-01)** |
| EDI security policy + provenance/quality storage | `services/edi` (ADR-0012-era witness); `edi-bridge.test.mjs` | `IMPLEMENTED` (service-level) |

## 5. Security Findings (all with evidence; none silently fixed)

| ID | Severity | Finding | Evidence | Disposition owner |
|---|---|---|---|---|
| F-01 | **HIGH** | CI `verify` job red at Install since 2026-11-28 (pnpm 12 removed `--no-audit --no-fund`); all application gates unmonitored in CI; 5th workflow-file write refusal 2026-12-02 (`403 Resource not accessible by integration`) | run 46706340715 (verify failure 15 s); run 46720803339 (queued on the 2026-12-02 pushes); CHANGELOG 2026-12-01/02 entries | Owner applies `docs/workflows/verify.yml.proposed` (one step) or grants the App `workflows` scope |
| F-02 | **HIGH** | No SAST, SCA, secret scanning, SBOM or DAST anywhere (verify chain and CI both lack them) — L13/S16 empty | root `package.json` scripts (verified); `verify.yml` content (verified) | S16 wave: gitleaks + osv-scanner/semgrep locally first, then CI proposal |
| F-03 | **HIGH** | Direct pushes to `main` succeed without PR; branch protection not verifiable from here → review-before-merge is not enforced | this wave's own commits (14848751, 723d3666); §۲۰.۱ | Owner enables branch protection with required checks (depends on F-01) |
| F-04 | MEDIUM | No MFA/passkey for privileged accounts; sessions fixed 7-day expiry without risk-based rotation; no separate admin identity hardening | `auth.mjs` + `server.mjs` core (no MFA symbols) | S5 wave |
| F-05 | MEDIUM | Public unauthenticated compute endpoints (`/v1/science/gdd`, `/v1/science/et0`, STAC search) — abuse/DoS surface; rate-limit coverage on them not evidenced | `server.mjs` `auth:false` routes | S8 wave: verify limiter coverage, add per-route limits |
| F-06 | MEDIUM | No documented production infrastructure: domain, TLS, WAF/CDN, backups, secret injection, monitoring — all UNKNOWN; L08/L12 cannot be assessed | absence of deployment docs/config in repo | Owner provides deployment facts; then S11/S12 waves |
| F-07 | MEDIUM | SQLite persistence without at-rest encryption, external backup or key management; DB file holds D2 data (password/session hashes, MRV, ledger) | `db.mjs` migrations 1–14; no backup artifacts in repo | S10 wave; acceptable for current dev-only phase, registered as risk R-07 |
| F-08 | LOW | Rate limiter is in-process (single-instance); no central security logging/alerting/SIEM; audit rows live in the same DB without retention/export policy | `server.mjs` comments; absence of log pipeline | S14 wave |
| F-09 | LOW | API responses carry no security headers (CSP/HSTS/X-Content-Type-Options absent in `json()`); frontend host headers UNKNOWN | `server.mjs` `json()` helper | S7 wave |
| F-10 | INFO | Repository is public; governance corpus (including this baseline) exposes security internals by design of honest documentation; acceptable while no production deployment exists — re-evaluate before public deployment | repo visibility; AGENTS.md convention | Re-assess at S3 |

## 6. Initial Risk Register (GOV-04 first pass)

| ID | Risk | Asset | Threat | Level | Existing control | Proposed control | Owner | Status |
|---|---|---|---|---|---|---|---|---|
| R-01 | Undetected regressions/vulnerabilities merge to main | AS-12 | T01/T02/T07 | High | local verify chain only | restore CI verify (F-01), then add DevSecOps gates (F-02) | Owner | OPEN |
| R-02 | Supply-chain injection (npm/PyPI/Actions) reaching build & runtime | AS-04/05/07/12 | T07 | High | frozen lockfile; first-party actions | SCA + lockfile audit + SBOM (S16) | Executor→Owner | OPEN |
| R-03 | Unauthorised/unreviewed mutation of main | AS-13 | T05/T06 | High | Conventional Commits discipline, audit via git history | branch protection + required checks (F-03) | Owner | OPEN |
| R-04 | Privileged account takeover | AS-05/14 | T01–T05 | Medium (High once deployed) | scrypt + sessions + rate limit + RBAC | MFA for admin/owner, risk-based session policy (F-04, S5) | Owner | OPEN |
| R-05 | Abuse of public compute endpoints | AS-05 | T01/T02 | Medium | payload caps; (unverified) rate limit | per-route limits + abuse detection (F-05, S8) | Executor | OPEN |
| R-06 | Production exposure of unknown shape (no TLS/WAF/hardening facts) | AS-05/11 | T01–T05 | Medium | API binds localhost by default | deployment fact-gathering then S11 | Owner | OPEN |
| R-07 | Data loss / DB compromise without recovery | AS-06 | T06/T07 | Medium | integrity fingerprints | backup + restore test (S15), at-rest encryption decision (S10) | Owner | OPEN |
| R-08 | Development agent misuse (scope creep, silent changes) | AS-16 | T04/T08 | Medium | honest-recording convention; scoped App permissions; no workflows right | mission-scoped tasks, reviewer agent (§۴۹), kill-switch design (S13) | Executor→Owner | OPEN |

## 7. Gap Analysis vs the 13 defensive layers

L01 partial (user/org/membership identity exists; no service/agent identity registry, no MFA coverage). L02 partial-strong (scrypt, sessions, rate limit tested; no MFA/passkey, no risk-based rotation). L03 partial-strong (RBAC + tenant isolation tested; no ABAC/policy engine; no formal authZ test inventory per endpoint). L04 partial (cookie flags + CSRF ok; CSP/security headers and client storage review open). L05 partial (validation, limits, fingerprints; no API inventory document, no gateway). L06 partial (lint/typecheck/guardrails; no SAST/SCA). L07 partial (sensitive-key scrubbing; no at-rest encryption, no key management). L08 UNKNOWN (no infrastructure facts). L09 partial-strong (engine boundary hardened and tested; provenance integrity covered; formal engine security test plan open). L10 partial (audit trail + fingerprints; no detection rules/alerting). L11 DESIGNED (playbook index adopted; no drills). L12 DESIGNED (no backups/restore evidence). L13 partial (guardrails + verify local; CI dark; no SBOM).

## 8. Registered Unknowns (explicit, per S0 acceptance criterion)

U-01 production deployment topology (domain/TLS/proxy/WAF/cloud). U-02 branch protection and required-check settings of the repository. U-03 rate-limit coverage of public science/STAC routes. U-04 unified-serve security headers and static-file hardening. U-05 EDI service exposure and storage location in deployment. U-06 production secret injection method. U-07 second/third-party GitHub App scopes beyond the observed contents-write/workflows-deny. Each unknown is inherited by the S1 threat model and must be resolved or re-registered in later waves.

## 9. Evidence index

API core + auth module + package.json blob SHAs as listed in the header; test inventory = the 44 files of `services/api/tests/` (listing retrieved 2026-12-02); CI records: runs 46701207368 (5deaba5, verify fail 14 s), 46706340715 (aae5cbb4, verify fail 15 s / hydroma-python success 19 s), 46720803339 (723d3666, queued at report time); five workflow-write refusals recorded in `CHANGELOG.md` (2026-11-28 → 2026-12-02).
