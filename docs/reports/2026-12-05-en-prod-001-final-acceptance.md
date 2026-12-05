# EN-PROD-001 — final acceptance report (continuation mission completion)

**Date:** 2026-12-05
**Repository:** `mahak1988/HyDroMa` — main `0962f459` (parent `eb6b1db`, parent `af404994`)
**Classification: READY_FOR_STAGING** — evidence per section 2; this is a classification
proposal against the mission's five-level scale, **not a production approval**. Section 6
lists what remains owner-gated.

## 1. Mission execution summary

All ten sections of the continuation mission were executed with real engineering work on
main only (owner's Persian standing instruction honored; no branch deleted; no history
rewritten; no force-push; no production database contact; scientific status unchanged):

- **§1 RESTORE AND VERIFY** — reconnected; main HEAD read live (mission reported
  `af40499`, actual at resume `eb6b1db`, at completion `0962f459`); all previously
  reported commits verified present (`1649afa` workspace, `e90a3ca` report landing,
  `826f1d0`/`fbaaabd` NS-M-006 port + Dependabot, `af404994` closure record);
  security fixes verified in-tree (ROLE_RANK guard blob `854df57`, limiter `621359c`,
  scrypt2 profile, rate limiter); execution + discovery reports present
  (`docs/reports/2026-12-05-en-prod-001-execution-report.md`,
  `docs/reports/REPOSITORY_DISCOVERY_REPORT.md`); Dependabot config present and active
  (11 PRs); concurrent changes inventoried (11 Dependabot branches + 4 work branches —
  all preserved); the two commits this mission added (`eb6b1db`, `0962f459`) were
  re-verified byte-exact after each push by fresh-clone blob comparison.
- **§2 COMPLETE CI** — root cause reproduced exactly (pnpm 12 removed
  `--no-audit`/`--no-fund`; `error: unexpected argument '--no-audit' found`);
  proposed patch byte-verified and every one of its steps executed green locally;
  apply is owner-gated (403s recorded once each, never retried in violation);
  real runs #195–#197 recorded red. **CI IS NOT FIXED** — see
  `docs/reports/2026-12-05-ci-completion-report.md`.
- **§3 REVIEW DEPENDABOT** — all 11 open PRs diffed at their merge-bases, applied in
  isolated worktrees, relevant suites actually run; one real gate breaker found and its
  remediation proven (maplibre worker vendor refresh); no auto-merge; prioritized
  approval report delivered — see `docs/reports/2026-12-05-dependabot-approval-review.md`.
- **§4 COMPLETE SECURITY VALIDATION** — live HTTP testing against the real API server
  with an isolated `:memory:`/temp-file DB (never production): tenant isolation 7/7
  (Org B cannot list/GET/PATCH Org A farms or tasks), logout server-side invalidation,
  MFA full round-trip (enroll → confirm → all routes gated `mfa_challenge_required` →
  new-window challenge `{"ok":true,"mfaPassed":true}` → **replayed code rejected**),
  scrypt2 versioned hash verified in a live DB row (`scrypt2$7d477619a551…`), login
  limiter 429 exactly at the configured 20th attempt, CORS evil-origin write 403,
  unauthenticated write 401, wrong password 401, cookie `HttpOnly; SameSite=Lax`;
  security scripts: scan-secrets 1680 files 0 findings, authz-matrix PASS, api-surface
  PASS, backup verified (46 tables, integrity ok) + restore drill PASS, purge-sessions
  dry-run clean. Regression witnesses on main: role-rank-guard 7/7, rate-limiter 4/4,
  auth-hardening 6/6.
- **§5 EXECUTE ALL PLATFORM APPLICATIONS** — every real application executed with real
  startup commands against an isolated DB (matrix in section 3). No application was
  mocked into passing; every blocker found was recorded.
- **§6 COMPLETE HYDROMA INTEGRATION** — real Python engine execution through the API:
  run created (`QUEUED`, `NOT_VALIDATED` recorded), executed via EngineGateway →
  spawned `python -m hydroma.exec_worker` subprocess → `SUCCEEDED` → persisted
  `COMPLETED` with full provenance (dependency manifest, engine source fingerprint,
  canonical version), arithmetic verified (`dS = 84 + 40 + 0 − 96 − 12 − 0 = 16.0 mm`
  with the literal substitution carried in the output), units (mm/ha/day/m³), equation,
  sign convention, assumptions, limitations, references (FAO-56, Dingman). **Scientific
  status NOT_VALIDATED preserved at every layer** (API stamp, engine output, run row) —
  the engine itself states "Green unit tests are not equivalent to scientific
  validation."
- **§7 REPAIR AND REGRESSION TEST** — one confirmed defect found live (portal header
  rendered "Sign in" unconditionally — signed-in users saw a stale link after
  registration and full reload): reproduced in the browser, root-caused
  (`PortalLayout.tsx` never consumed `useRealSession`), minimally fixed (state-aware
  link to `/profile` with the user name; no new provider, no locale keys), regression
  witness added (3 rows in
  `apps/platform/tests/unit/public/PortalLayoutHeader.test.tsx`), full suite re-run:
  **601/601** (598 baseline + 3 new rows, arithmetic consistent), rebuild + live
  browser re-verification: header shows the account link, zero page errors. Landed as
  `eb6b1db`. No failing test was removed; no security check weakened.
- **§8 BUILD AND DEPLOYMENT PREPARATION** — production builds verified (`build:all`
  platform + brand ok, bundle budget ok); deployment baseline (ADR-0016) ported
  byte-exact from `feat/deployment-baseline@346eb3b` onto main as `0962f459` (10/10
  blobs byte-equal to the branch; branch untouched); entrypoint contract executed live
  (API pinned 127.0.0.1:8000, unified host on PORT, `/api/health` via proxy 200, SPA
  200, `/brand/` 200); staging artifacts now on main: unified image Dockerfile,
  `fly.toml` (valid TOML, 7 sections), VPS compose + Caddy (automatic TLS + HSTS),
  no-secret `example.env`. **No production deployment was made or self-approved.**
- **§9 WORKING POLICY** — honored throughout (main-only; branches preserved; concurrent
  Dependabot work untouched; every commit message carries its evidence).
- **§10 FINAL ACCEPTANCE** — this report.

## 2. Ten-item acceptance evidence

| # | Item | Evidence | State |
|---|---|---|---|
| 1 | CI fixed | Root cause reproduced; patch verified locally; apply owner-gated; runs #195–#197 red | **OWNER-GATED** |
| 2 | All applications execute | Matrix in section 3 — 7/7 applications executed live | **DONE** |
| 3 | Backend API works | 18/18 live smoke + 238/234/0/4 suite + 150 routes registered | **DONE** |
| 4 | Frontend works | Production build + browser E2E (render, register, login, HyDroMA module nav, session-aware header) + 601/601 | **DONE** |
| 5 | DB integration | Real persistence verified live (users/orgs/resources/runs/attempts in SQLite; tenant isolation; backup 46 tables + restore drill) | **DONE** |
| 6 | HyDroMA executes | Real Python subprocess run via EngineGateway: QUEUED→SUCCEEDED→COMPLETED with provenance/units; 1548/1548 engine suite | **DONE** |
| 7 | Security validation | 12 dimensions tested live + witness suites + security scripts PASS | **DONE** |
| 8 | Integration tests | Full pipeline live E2E (auth → org → farm → task → run → engine → persistence) + cross-module browser workflows | **DONE** |
| 9 | Production build | `build:all` ok (platform + brand) + bundle budget ok + Dockerfile/fly.toml/VPS paths landed (`0962f459`) | **DONE** |
| 10 | Staging readiness | Deployment baseline + env template + backup/restore scripts verified live; first staging deploy requires owner approval by design | **READY (deploy is owner-gated)** |

## 3. Platform application execution matrix

| Application | Kind | Real startup command used | Verification performed | Result |
|---|---|---|---|---|
| `services/api` | Node HTTP API (zero runtime deps) | `NOJIN_DB=<isolated> PORT=8000 node services/api/src/server.mjs` | 18/18 live smoke (health, models, register, login, scrypt2, me, MFA enroll, RBAC, tenant isolation, rate limit 429, CORS, GDD/ET0 compute) + 238-test suite | PASS |
| unified host (`scripts/unified-serve.mjs`) | Production static+proxy host | `PORT=5180 node scripts/unified-serve.mjs` | SPA 200, `/brand/` 200, `/api/*` proxy 200, `/hydroma-api/*` proxy wired | PASS |
| `apps/platform` | React SPA (production build) | `pnpm run build:all` + served by unified host | Browser E2E: render zero JS errors, register→login→session cookie→authenticated header, HyDroMA module navigation, 601/601 vitest | PASS |
| `apps/brand` | Design-system site (production build) | `pnpm run build:all` | HTTP 200, title "Eco Nojin — design system" | PASS |
| `engines/hydroma` | Python scientific engine | spawned via API EngineGateway (`python -m hydroma.exec_worker`) + `pip install -e "engines/hydroma[api,test]"` for the suite | 1548/1548 pytest; live run through API: water-balance executed, provenance + units + NOT_VALIDATED persisted | PASS |
| `engines/ai-workforce` | Python governance layer | 18-check API-surface execution (register → ALLOW → DENY → scope enforcement → execute_tool refusals → audit chain link check → financial-tooling rejection) + 99/99 pytest | PASS (execution plane NOT_ACTIVE by design — honest capability banner verified) |
| `services/edi` | Python data infrastructure | 3-check execution (schema init, integrity, fail-closed live-acquisition gate) + 67 passed/1 skipped pytest | PASS |

Blockers encountered during §5 (all recorded, none hidden): sandbox background-process
lifetime forced single-session start-and-verify batches; Docker unavailable in the
sandbox (image build itself remains a CI/owner-side step); a prior-session display-layer
artifact twice misreported bracket characters (`ain]`, `ttp_service]`) — both resolved
by octal-dump/TOML-parse byte evidence, and every MCP-pushed file was re-verified
byte-exact by fresh-clone blob comparison.

## 4. Classification rationale

**READY_FOR_STAGING** because: all five test suites are green on the exact pushed tree
(`0962f459`: vitest 601/601, API 238/234/0/4, test:arch 57/57, HyDroMA 1548/1548,
ai-workforce 99/99, EDI 67+1skip); every application executes for real with an isolated
DB; security validation is live-tested across 12 dimensions; the production build and
complete deployment artifacts exist on main; the one confirmed defect was repaired with
a regression witness. It is **not** PRODUCTION_CANDIDATE/PRODUCTION_APPROVED because:
CI has no green run (owner-gated apply), no staging deployment has actually run yet,
monitoring/backup-drill schedules remain skeleton boundaries, D-DB-01 (PostgreSQL) is
open, and the scientific engine output remains NOT_VALIDATED by design pending
independent scientific validation.

## 5. Scientific status

Unchanged: **NOT_VALIDATED** everywhere (API stamp, engine output, run rows, report
body). No VALIDATED promotion was performed or claimed; independent scientific
validation has not occurred and remains owner-gated by design.

## 6. Owner-gated items (not self-approved)

1. Apply the CI patch (workflow scope 403-gated) → first green run → then blocker 2
   RESOLVED.
2. Merge/hold the 11 Dependabot PRs per the approval review (merge decisions are the
   owner's).
3. First staging deployment (`fly deploy --remote-only` or VPS compose) — requires
   explicit owner approval; artifacts and steps are on main (`infrastructure/README.md`).
4. Merge-queue enablement per `docs/workflows/merge-queue-runbook.md`.
5. Scientific VALIDATED decisions; D-DB-01 PostgreSQL migration; monitoring/SLO and
   backup-drill scheduling (skeleton boundaries, unchanged).
