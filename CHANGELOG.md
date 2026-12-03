# Changelog

All notable changes to this repository are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/) from v1.0.0 onward
(the project is in `0.x` while capabilities are unverified).
Dates are UTC.

## [Unreleased] — 2026-12-03 — NOJIN SHIELD mission NS-M-005: S4/S6/S14/S15 first slices + S12 gap G4 closed + datasets `revisions` client namespace + NS-M-004 follow-up re-delivery (owner directive "موج بعدی را اجرا کن")

### Added

- **S6 — per-endpoint authorization matrix (first slice; finding L03).**
  `scripts/security/check-authz-matrix.mjs` reuses the api-surface route chunker
  to classify every route (access class, rate bucket, write gate, org scoping,
  audit action) and fails closed on three drift rules: G1 no public WRITE-method
  route outside the reviewed allowlist (the 4 auth lifecycle routes + the 2
  POST-as-compute calculators), G2 a `requireWrite` route must be authenticated,
  G3 every public route needs a limiter witness or a reviewed exception
  (`/health` excepted). `--write` regenerates the committed
  `security/nojin-shield/06-authorization/authorization-matrix.md` (153 routes:
  10 public, 59 write-gated, 60 audited) — do not edit by hand. Wired as
  `pnpm run security:authz-matrix` and into `test:arch`. Witness tests: 5,
  including a negative fixture per rule and a closed-allowlist assertion that
  runs the guardrail against the real repository census.
- **S15 — verified restore & recovery drill (first slice; R-07 second half).**
  `scripts/security/db-restore.mjs`: fail-closed `PRAGMA integrity_check`
  verification, staged copy + atomic rename, no clobber without `--force`,
  table-level row-count parity. `--drill` runs backup → restore-into-temp →
  parity **against the live database** (backup↔restored equality alone would be
  a byte-copy tautology) and never writes the live file. Wired as
  `pnpm run security:restore` and into `test:arch`.
  `security/nojin-shield/15-incident-response/incident-response-plan.md`
  registers the severity ladder (program §۱۴), the roles (owner = incident
  commander), playbooks PB-01…PB-06 and a drill log with real CLI evidence
  (2026-12-03: drill PASS, parity equal, live file untouched). Witness tests: 5.
- **S14 — failed-login security events + detection rules (first slice; F-08
  detection half).** Every failed login in
  `services/api/src/domains/identity.mjs` is audited as `auth.login.failed`
  with a reason (`unknown_account` | `inactive_account` | `invalid_password`)
  and the client IP — never the attempted password or the email text; the
  account id is recorded only when the account exists; the 401 envelope is
  unchanged (no user enumeration). `scripts/security/security-events.mjs`
  (read-only, `pnpm run security:events`) classifies the audit trail into
  security families, summarises a bounded window (`since` AND `until` — no
  future leak), extracts failed-login samples and emits collector-ready JSON.
  `security/nojin-shield/14-monitoring/detection-rules.md` registers
  DR-01…DR-10 with triggers and first responses plus the measured KPI base
  (60 of 153 routes audited, 43 of 59 write-gated; MTTD/MTTR deliberately not
  computed — no invented numbers). Witness tests: 5 CLI + 4 API.
- **S4 — security foundation controls (first slice).**
  `security/nojin-shield/04-foundation/foundation-controls.md` documents the
  base-control inventory with witnesses, the full documented `NOJIN_*`
  environment surface (AS-14) and the dependency decision: the `[test]` PyPI
  extras pinned exact (`pytest==9.0.2`, `httpx==0.28.1`) in
  `engines/hydroma/pyproject.toml` and `engines/ai-workforce/pyproject.toml` —
  closing the unpinned-PyPI SCA residual (F-02/R-02) for the exercised extras;
  `[api]`/`[connect]`/`[raster]` stay unpinned by the recorded owner-gated
  decision (program §۱۱). Validated by a real
  `pip install -e "engines/hydroma[api,test]"` + full suite run.
- **Integration — datasets `revisions` client namespace (the last recorded
  backend↔client gap of the NS-M-004 audit).** `packages/api-client` gains the
  typed `datasets.listRevisions(id)` (GET `/v1/datasets/:id/revisions`,
  descending revision order) and `datasets.createRevision(id, { payload? })`
  (POST, write-role gated, audited as `dataset.revision`, returns the created
  `{ id, revision }` reference), plus the `DatasetRevision`,
  `DatasetRevisionList`, `DatasetRevisionRef` and `DatasetRevisionCreateInput`
  types exported from the package index. No UI was invented around the
  endpoints — the typed namespace closes the backend↔client gap only, exactly
  as the NS-M-004 wave report recorded it. Witness tests: 2 (api-client suite
  7 → 9).
- **Integration — `resources.transition` contract narrowed + `stac` client
  namespace (NS-M-004 follow-up re-delivery).** `api.resources.transition` is
  now typed `(type: "cropCycles" | "projects", …)` matching the only two server
  transition routes (`/v1/resources/projects/:id/transition`,
  `/v1/resources/cropCycles/:id/transition`), and the platform-app
  `useTransitionResource` fail-fast guard (an explicit
  `transition_not_supported` error for every other resource type instead of a
  silent 404 round-trip, with its witness row in `Hooks.test.tsx`) is verified
  locally (Hooks suite 4/4) and lands in the immediate follow-up push
  (session tool budget) — until that push the remote tree does not contain
  the guard. The client also gains the typed `stac.search` / `stac.collection`
  namespace mirroring the real public routes (`GET /v1/stac/search`,
  `GET /v1/stac/collections/:id`) alongside the already-landed
  `HttpStacSearchPort` adapter — same transport, same scalar/comma
  conventions.

### Fixed

- **S12 gap G4 — worker stderr volume (AC-13).**
  `services/api/src/engine-execution.mjs`: worker stderr no longer shares the
  8 MB stdout payload cap — it has its own cap
  (`NOJIN_HYDROMA_STDERR_CAP_BYTES`, default 64 KB, minimum 1 KB), and the
  failure paths where stdout carries nothing usable (non-zero exit without a
  structured error, non-JSON stdout) surface a bounded stderr tail
  (≤ 2048 chars + a `stderrTruncated` flag) so a crash is diagnosable without
  ever persisting an unbounded stream. The S12 plan records the precision note
  honestly: the old text overstated "logged server-side" — the stderr was
  captured then discarded; both real surfaces (unbounded in-memory capture,
  missing diagnosability) are closed. Witness tests: 3
  (`engine-execution.test.mjs` now 12).

### Changed

- `package.json` (wiring only; the dependency tree is unchanged and
  `pnpm-lock.yaml` untouched): `security:authz-matrix`, `security:restore`,
  `security:events` commands; `test:arch` now runs the three new security
  suites alongside secrets/SBOM/api-surface/backup (39 → 54 tests).

### Attempted

- **P1 — the one-step verbatim apply of `docs/workflows/verify.yml.proposed`
  (blob `57c8eb4c…`) onto `.github/workflows/verify.yml`** attempted again on
  2026-12-03 after the follow-up push, per the owner's standing directive.
  Outcome: **refused — 403 "Resource not accessible by integration"** on
  `POST /repos/mahak1988/HyDroMa/git/trees` — the 8th recorded workflow-write
  403 (the integration still lacks the `workflows` scope for workflow-file
  writes; regular file pushes on the same content succeed). No retry with
  identical parameters. The byte-exact apply-ready workflow (proposal
  verbatim: `permissions: contents: read`, `merge_group: types:
  [checks_requested]`, the pnpm-12 install flag fix, `check:arch` +
  `test:arch` gates, and the `hydroma-python` job) is preserved for the owner
  and `docs/workflows/merge-queue-runbook.md` documents the two owner-side
  settings that close the CI task: the workflow apply (manual edit or
  granting the integration the `workflows` permission) and the Merge Queue
  enablement (admin branch setting; the `checks_requested` trigger is already
  in the proposed workflow).

### Verification (local, 2026-12-03, Node 24.22.3 / pnpm 12.18.0 / Python 3.12.16)

- `pnpm run test:arch` — 54 pass / 0 fail (base 39 → +5 authz, +5 restore,
  +5 events). `pnpm run test:api` — 217 pass / 0 fail / 4 skipped (pre-existing
  opt-in skips). `pnpm run test` (vitest) — 597 pass over 91 files including
  the 2 revisions witness rows. `typecheck` green; `lint` 442 files, 0 warnings
  / 0 errors; `check:boundaries` 610 files / 21 units OK; `check:arch` 44 files
  OK; `check:tokens` 754 files OK; `check:apps` OK; `build:all` +
  `check:bundle` OK; `pytest engines/hydroma/tests` 1548 passed and
  `engines/ai-workforce` 99 passed (recorded on the NS-M-005 slices before the
  docs pushes). The datasets-revisions, transition-narrowing and stac slices
  were verified on the api-client subset (api-client vitest 9/9, typecheck)
  with this push; the deferred transition-guard witness row was verified on
  the platform Hooks suite (4/4) locally and lands with the follow-up push.

## [Unreleased] — 2026-12-02 — NOJIN SHIELD mission NS-M-004 (retroactive record): S5 MFA second slice + S10 backup gate + integration-gap closure (owner directive "اقدامات مالک را برای مرحله آخر بگذارید…")

### Added

- **S10 first slice — verified SQLite backup gate (F-07 first half).**
  `scripts/security/db-backup.mjs`: `VACUUM INTO` snapshot → `PRAGMA
  integrity_check` on the copy (a failing copy is deleted, never counted) →
  retention `--keep` (default 7) → DB path resolution mirrors `services/api`
  (`NOJIN_DB` env, else `databases/api/nojin.db`). Wired as
  `pnpm run security:backup` and into `test:arch` (+5 witness tests). At-rest
  encryption remains open (F-07 second half, owner-gated infrastructure
  decision) — recorded, never claimed.
- **S5 second slice — MFA client surface (verified present on `main`,
  2026-12-03).** `packages/api-client/src/mfa.ts` — `createMfaClient` over the
  real `/v1/auth/mfa/{status,enroll,confirm,challenge,disable}` contract,
  exported from the package index — and `packages/auth-client` `mfaPending` +
  `completeMfaChallenge({ code | recoveryCode })`: a login that answers
  `mfaRequired` keeps the session cookie but surfaces the challenge view (TOTP
  input + optional recovery code + back-to-sign-in which logs out), and
  `refresh()` detects a reloaded gated session via `mfa.status()`
  (`enabled && !sessionMfaPassed`) so the user never lands in a console whose
  every query 403s.
- **Integration — STAC port wired (verified present on `main`, 2026-12-03).**
  `packages/api-client/src/adapters/stac-search-port.ts`: `HttpStacSearchPort`
  drives the real public routes through the shared transport — scalar params
  verbatim, arrays joined with the STAC comma convention, fail-closed on an
  empty collection id; the empty-stub era (`{items: []}` / `null`) is gone.
  The port test asserts exact paths and param passthrough.

### Honest delivery correction (re-recorded 2026-12-03)

- The wave's "immediate follow-up push" for the remaining NS-M-004 slices was
  lost with a recycled session — the claimed local commits never reached
  `main`. Re-verified against the remote tree on 2026-12-03 and corrected
  here: the MFA client surface and the STAC port **are** on `main`; the
  `/platform/security` MFA enrol/confirm/disable UI card and the 16 i18n keys
  × 13 locales **are not** and stay registered as the remaining S5 product
  slice (backend, client module and session gate are in place, so the UI slice
  has every surface it needs); the `resources.transition` narrowing, the
  client `stac` namespace and the datasets `revisions` namespace are delivered
  with the NS-M-005 entry above. Route↔client audit at the wave: 153 server
  routes → 0 broken client references after these closures.

## [Unreleased] — 2026-12-02 — NOJIN SHIELD mission NS-M-003: S7 response security headers (first slice) + S12 engine security test plan (AC-13) + P1 apply attempt (owner directive "موج بعدی را اجرا کنید")

### Added

- **S7 — response security headers (first slice; finding F-09).** Every API JSON
  response (success, error, rate-limited 429, CORS preflight 204) now carries
  `x-content-type-options: nosniff`, `x-frame-options: DENY`,
  `referrer-policy: no-referrer` and `content-security-policy: default-src 'none';
  frame-ancestors 'none'` (callers may still override per response). The unified
  production host (`scripts/unified-serve.mjs`) pins
  `referrer-policy: strict-origin-when-cross-origin` on every static/404/500/301/
  proxy-failure response, adds `nosniff` to its text and JSON error paths, and
  gives HTML responses `x-frame-options: DENY` plus the inline-safe CSP subset
  `frame-ancestors 'none'; object-src 'none'; base-uri 'self'` — the strict
  `script-src 'self'` value is deliberately not registered because the platform
  entry page uses an inline bootstrap script; HSTS belongs to the undocumented
  TLS layer (U-01). Witnesses: `services/api/tests/security-headers.test.mjs`
  (5 passing) and `scripts/unified-serve.test.mjs` (5 passing, incl. raw-wire
  path-traversal rejection), wired into `test:arch`.
- **S12 — HyDroMA engine security test plan (AC-13 first pass; P5 second half).**
  `security/nojin-shield/12-hydroma-security/engine-security-test-plan.md` maps
  ten engine-security controls to committed witnesses (worker isolation, fail-
  closed registry, input validation, payload caps, fingerprints, SSRF egress
  guard, boundary guardrails, tenant isolation, failure honesty, NOT_VALIDATED
  banner), publishes the adversary-action coverage matrix and registers four open
  gaps (OS-level per-run quotas, fuzzing, dataset-poisoning adversarial tests,
  uncapped worker log volume) with dispositions. Nothing claimed VALIDATED.

### Attempted

- **P1 — the one-step apply of `docs/workflows/verify.yml.proposed` to
  `.github/workflows/verify.yml`** attempted again after the wave push, per the
  owner's standing directive; the outcome is recorded in the addendum below.

### CI observation & P1 apply outcome (addendum)

- **CI on the wave pushes (legacy workflow still active until P1 lands):**
  `aaeeb27` → `verify` **failure** (16 s — the Install step fails with exit code 2,
  the documented F-01 shape); `d8cf9ed` → `verify` **failure** (11 s, same Install
  shape). The wave content itself is byte-verified on `main` (blob-SHA match for
  all five commit-A files and all three commit-B documents), so the red shape is
  attributable to the legacy workflow only, not to the wave content.
- **P1 apply — seventh confirmation (recorded honestly):** the verbatim write of
  `docs/workflows/verify.yml.proposed` onto `.github/workflows/verify.yml` was
  attempted once more per the owner directive and refused again with
  `403 Resource not accessible by integration` on the workflow-file PUT; the
  gateway attributes the refusal to the GitHub App's authorization scope and
  instructs not to retry with identical parameters. No bypass was attempted.
  The proposal stays in place untouched (blob
  `57c8eb4c3bd2a61d7d57fc08756bb9e168ccb1a3`; current target blob
  `33c9d400b2c6ce54ee61a9f46dfc5503f0e89987`).
- **Owner-side one-step fix (unchanged, any one suffices):** GitHub → Settings →
  Applications → the installed integration → include `mahak1988/HyDroMa` in its
  authorized repositories (organization repositories additionally need the org
  admin's approval) and grant the `workflows` permission; after either, this
  apply re-runs (or the proposal file is copied over the workflow manually —
  identical bytes) and the complete chain executes end-to-end in CI.
- **Run 46720803339 has concluded** (it had stayed queued during earlier
  observations): conclusion **failure** — `verify` failed at the Install step
  (14 s, exit code 2); on this run `hydroma-python` **failed** (29 s) — the page
  summary shows only the Node.js 20 deprecation warning and does not expose the
  failing step; on the earlier run 46706340715 the same job succeeded (19 s).
  Recorded as observed, without inventing a root cause.

## [Unreleased] — 2026-12-02 — NOJIN SHIELD mission NS-M-002: priority waves P2/P4/P5 implemented, S3 architecture registered, P3/P7 governance by runbook (owner directive "موج‌های بعدی طبق اولویت‌های P1–P7 … ادامه بدید")

### Added

- **P4 — MFA for privileged accounts (S5 first slice; finding F-04; GOV-02
  authentication policy).** RFC 6238 TOTP implemented stdlib-only
  (`services/api/src/totp.mjs`; RFC 4226 appendix-D and RFC 6238 vector-verified):
  per-user enrolment with the secret shown exactly once, confirmation that issues
  ten single-use recovery codes stored only as SHA-256 hashes, per-session challenge
  with a replay-guarded counter high-water mark, and disable that requires a valid
  code and revokes every session of the account. The dispatch gate in `server.mjs`
  blocks **all** authenticated routes for MFA-enabled accounts until the session has
  passed the challenge (fail-secure NS-P08; exempt: `/v1/auth/mfa/*`, logout, `/me`).
  Enforcement switch `NOJIN_MFA_ENFORCEMENT` = `challenge` (default — accounts that
  enabled MFA are gated) / `required` (additionally blocks privileged write-role
  accounts without MFA — the documented pre-deployment GOV-02 switch) / `off`
  (tests only). Migration 16 adds `user_mfa` and `sessions.mfa_passed` additively;
  login responses now carry `mfaRequired`. Witnesses: `services/api/src/domains/mfa.mjs`,
  `services/api/tests/mfa.test.mjs` (11 passing incl. vectors, replay, recovery,
  disable, enforcement modes).
- **P5 — public-endpoint abuse controls (S8 first slice; finding F-05).** Dedicated
  fixed-window per-IP buckets for the unauthenticated surface: `compute`
  (`/v1/science/gdd`, `/v1/science/et0`, `/v1/stac/search`; 30/min default, shared) and
  `metadata` (`/v1/models`, `/v1/stac/collections/:id`; 120/min default), `/health`
  deliberately unthrottled for liveness probes; public compute bodies capped at 64 KB
  (413 beyond). `scripts/security/check-api-surface.mjs` enforces the reviewed
  10-route public allowlist (NS-P03 deny by default — any new public route fails the
  gate) and `--write` regenerates the committed inventory
  `security/nojin-shield/08-api-security/api-inventory.md` (153 routes, 10 public).
  Witnesses: `services/api/tests/public-endpoint-abuse.test.mjs` (6 passing),
  `scripts/security/check-api-surface.test.mjs` (5 passing).
- **P2 — local DevSecOps gates (S16 first slice; finding F-02).** Stdlib-only,
  wired into `package.json` and `test:arch`: `security:secrets` (high-confidence
  token signatures, private-key blocks, URL credentials, entropy-gated
  secret-named literals; **self-scan: 1634 files, 0 findings**), `security:sbom`
  (CycloneDX 1.5 from `pnpm-lock.yaml` + workspace manifests + engines pyproject;
  285 components → `artifacts/sbom.json`, gitignored), `security:api-surface`.
  Tool selections for later waves (gitleaks, OSV-Scanner, Semgrep, ZAP) remain the
  program §۱۱ plan. Witness: `scripts/security/*.test.mjs` (15 passing),
  `16-devsecops/P2-devsecops-local-gates.md`.
- **S3 — Security Architecture (GOV-03).**
  `security/nojin-shield/02-architecture/GOV-03-security-architecture.md` maps the
  thirteen defensive layers L01–L13 to concrete repo assets with file witnesses and
  program-§۴۳ maturity states, maps data classes D0–D3, links AC-04/05/08/19 and
  carries every open gap forward; decision anchor
  `docs/adr/ADR-0015-security-architecture.md` (in-repo stdlib-first controls; deny
  by default; MFA as a session gate; runbook governance; no WAF/IAM/DAST procurement
  at this phase).
- **P3 — branch protection runbook (owner one-step).**
  `security/nojin-shield/16-devsecops/P3-branch-protection-runbook.md`: exact GitHub
  steps (ruleset for `main`: no force pushes/deletions, required checks
  `verify`/`hydroma-python`/`ai-workforce-python` after the P1 apply, owner bypass
  preserving the direct-push convention). Branch protection is a repository setting
  outside the agent's tooling — recorded honestly, not silently skipped (F-03/R-03).
- **P7 — agent security control plane (S13 first slice).**
  `security/nojin-shield/13-agent-security/agent-registry.md`: Agent Identity Record
  AIR-001 (program §۲۲ fields; verified scopes incl. the five-times-confirmed
  `workflows` denial), §۲۸ human-oversight mapping A0–A4, §۲۹ kill-switch runbook
  (revoke → suspend → audit → rotate → record) and §۲۳ tool-class risk table.

### Changed

- `package.json`: new scripts `security:secrets`, `security:sbom`,
  `security:api-surface`; `test:arch` extended with the three security-script test
  files (they run in the local verify chain now and in CI once the P1 one-step lands).
- `services/api/src/auth.mjs`: `readSession` also returns the per-session
  `mfaPassed` state.
- `services/api/tests/runs.test.mjs`: migration-list assertion updated to 1–16.
- `security/nojin-shield/README.md`: layout, mission register (NS-M-002) and phase
  board (S3 `IMPLEMENTED` first pass; S5/S8/S13/S16 `IN_PROGRESS`).

### Registered (not fixed in this wave)

- **`pnpm-lock.yaml` anomaly discovered:** the committed lockfile contains duplicated
  top-level section sets (`importers`/`packages`/`snapshots` appear twice; the second
  set carries the real dependency tree). pnpm resolves it and the SBOM parser merges
  all sections, but a clean re-generation by the owner in a maintenance window is the
  honest follow-up — recorded per AGENTS.md, not silently repaired.
- P1 (CI visibility) was attempted at the end of this wave per the owner's
  directive and is recorded as a separate entry below (sixth 403 confirmation).
  P6 remains owner-blocked (U-01/U-06).
- Full local verification before push: API suite **205 passing / 0 failing**
  (incl. 11 MFA + 6 public-endpoint tests), security-script suite 15 passing,
  `architecture-guardrails` OK, `check-boundaries` OK.

## [Unreleased] — 2026-12-02 — P1 apply attempt after the P1–P7 waves (recorded honestly — sixth confirmation) + CI evidence

### Attempted but blocked (recorded honestly — sixth confirmation)

- **Applying `docs/workflows/verify.yml.proposed` verbatim to
  `.github/workflows/verify.yml` was attempted once more this wave** — the
  owner directive: "…پس از اتمام اعمال docs/workflows/verify.yml.proposed روی
  .github/workflows/verify.yml (یک قدم) تا زنجیرهٔ کامل verify در CI سبز شود" —
  after the P1–P7 waves (P2 local gates, P4 MFA, P5 public-endpoint controls,
  S3 architecture, P3 runbook, P7 agent registry) were implemented, tested and
  pushed to `main`. The write is still refused: `403 Resource not accessible
  by integration` on the workflow-file PUT; the gateway attributes the refusal
  to the GitHub App's authorization scope (repository outside the App's
  authorized set, or missing `workflows` permission). This is the **sixth
  confirmation** of the same limitation (2026-11-28 standardization,
  2026-11-29 witness, 2026-11-29 proposal sync, 2026-12-01 attempt,
  2026-12-02 re-run, 2026-12-02 NS-M-002 now). No bypass was attempted; per
  the gateway guidance the identical write is not retried — the proposal file
  stays in place and the full local verify chain remains the executable gate.
- **The one-step owner fix is unchanged**: GitHub → Settings → Applications →
  include `mahak1988/HyDroMa` in the GitHub App's authorized repositories
  (organization repositories additionally need the org admin's approval), or
  grant the App the `workflows` permission; after either, the proposal applies
  (or this wave's apply can be re-run) and the complete chain — typecheck →
  lint → boundaries → check:arch → test:arch → tokens → apps manifest → unit
  → API → build, plus the `hydroma-python` and `ai-workforce-python` jobs —
  executes end-to-end in CI. The newly shipped security gates
  (`test:arch` incl. the three `scripts/security/*.test.mjs` suites) ride the
  same application with no further edits.

### Evidence (observed 2026-12-02)

- **run 46720803339 has now concluded** (it had stayed queued during the S0/S1
  wave observation): status `completed`, conclusion **failure**, run_number
  132, head `723d3666`, 2026-12-01T18:57:43Z → 18:58:17Z — the previously
  pending check is closed with the F-01 expected shape.
- NS-M-002 push train (legacy workflow still active until P1 lands):
  `6440b92` → run 144 **failure**, `498eb7a` → run 145 **failure**,
  `15392072` → run 146 **failure** — each `verify` red **at the Install step**
  (latest: 15 s; all later steps skipped) with `hydroma-python` **success**
  (latest: 18 s, all steps green; job-level witness on run 46789609767). The
  F-01 expected shape holds on every push of this wave.
- Byte-faithfulness witness: every pushed file of this wave was verified with
  `git show origin/main:<path> | diff - <local path>` → IDENTICAL for all nine
  P4/P5 code files, the seven P2 script/config files and the nine governance
  documents, so the red CI shape is attributable to the legacy workflow only,
  not to the wave content.


## [Unreleased] — 2026-12-02 — NOJIN SHIELD adoption wave: the cybersecurity program is executed S0–S2 (Mission NS-M-001; prepared on main over `14848751`)

### Added

- **The owner's NOJIN SHIELD program v1.0 (Eco Nojin Cybersecurity, AI Security & Cyber
  Resilience Program) is adopted into the repository** under `security/nojin-shield/`
  (the §۴۸ layout): `README.md` index with the phase status board and mission register,
  `PROGRAM.md` structured rendition of the program (all normative identifiers NS-OBJ-*,
  NS-P*, GOV-*, T01–T08, IR-01–12, S0–S17, AC-01–25, A0–A4, D0–D3, SEV-*, L01–L13
  reproduced verbatim), `00-governance/GOV-01-security-charter.md` (mission, principles,
  governance structure, mission standard §۵۰, maturity model §۴۳, agent roles §۴۹) and
  `00-governance/GOV-02-security-policy.md` (access control, data classification D0–D3,
  authentication/session policy, AI-agent security incl. developer-agent rules,
  incident response IR-01–12, backup/recovery, testing, vulnerability SLA, secure
  development/change management).
- **S0 — Security Discovery executed (read-only, first pass)**:
  `01-discovery/S0-security-discovery-baseline.md` — security baseline; asset registry
  AS-01…AS-16 with per-asset security status; attack surface map (including the verified
  public unauthenticated routes `/health`, `/v1/models`, `/v1/stac/*`, `/v1/science/gdd`,
  `/v1/science/et0` and the 127.0.0.1 default bind); existing-controls table with file
  witnesses (scrypt+salt password hashing, hashed opaque sessions, HttpOnly/SameSite/
  Secure cookies, fail-closed per-route auth, RBAC + tenant isolation, per-IP rate
  limiting, CSRF origin rejection, CORS allowlist, payload caps, run-integrity SHA-256
  fingerprints, engine boundary hardening, platform-owner capability gate, audit trail,
  credential hygiene) mapped to the 44-file API test inventory; findings F-01…F-10
  (all evidence-backed: CI verify red at Install since 2026-11-28 — HIGH; no
  SAST/SCA/secret-scanning/SBOM — HIGH; direct main pushes without branch protection —
  HIGH; no MFA; public compute endpoints; undocumented infrastructure; SQLite without
  at-rest encryption/backup; in-process rate limiter; missing security headers; public
  governance corpus); initial risk register R-01…R-08; gap analysis vs L01–L13;
  unknowns U-01…U-07 registered explicitly (never assumed safe).
- **S1 — Threat Model executed**: `03-threat-models/S1-threat-model.md` — six observed
  trust boundaries, the eight adversary groups T01–T08 mapped to real attack paths,
  scenarios A–H analysed against the actual controls, and a priority ranking P1–P7
  that drives the next waves (P1 restore CI visibility → P2 DevSecOps gates → P3 branch
  protection → P4 privileged-account hardening → …).
- **Mission record** `20-reports/2026-12-02-nojin-shield-mission-ns-m-001-report.md` in
  the §۵۰ standard format: NS-M-001 COMPLETED, result **PASS_WITH_LIMITATIONS**
  (independent reviewer §۴۹ pending; S0 first-pass depth bounds recorded honestly).
- Execution tracks for S0–S17 recorded on the program status board
  (`security/nojin-shield/README.md`). **GitHub-issue registration attempted three
  times and refused by the integration tooling** — the issue-creation call fails
  validation with `missing required parameter: title` (a parameter the gateway does
  not expose; three identical failures, 2026-12-02). Recorded honestly per AGENTS.md,
  not silently skipped; the status board is the authoritative register until the
  owner creates the issue manually.

### Recorded honestly

- **S0 prohibitions respected:** zero product-code changes — the wave touches only
  `security/` (new) and `CHANGELOG.md`; no tool installs, no infrastructure changes,
  no dashboard, no release. The S0 deliverables themselves are the documentation.
- The workflow-file write limitation stands (fifth confirmation recorded 2026-12-02);
  `docs/workflows/verify.yml.proposed` remains the one-step owner action (finding
  F-01 / risk R-01 in the new register).
- No security capability is claimed TESTED-beyond-existing-suites, VERIFIED, VALIDATED
  or PRODUCTION_APPROVED by this wave; the maturity ladder (§۴۳) is applied verbatim.

### Evidence (2026-12-02)

- Read witnesses: `server.mjs` (sha 84641470), `auth.mjs` (sha 6add3fba), root
  `package.json` (sha 2fc21d62), 44-file `services/api/tests/` inventory, prior CI runs
  46701207368 / 46706340715 / 46720803339.
- Final CI observations (check-runs API, 2026-12-02): `14848751` (adoption) →
  `verify` **failure** at the Install step (23 s), `hydroma-python` **success** (19 s);
  `a94c036c` (this wave) → `verify` **failure** at the Install step (14 s),
  `hydroma-python` **success** (19 s); `723d3666` (run 46720803339) → remained
  `queued`/`in_progress` at the final check, never concluded while observed (runner
  queue). The expected shape per F-01 holds on every push; recorded in the mission
  report.

## [Unreleased] — 2026-12-02 — CI-gates wave re-run (self-executed; prepared on main over `aae5cbb4`)

### Attempted but blocked (recorded honestly — fifth confirmation)

- **Re-applying `docs/workflows/verify.yml.proposed` (verbatim, plus the
  Bundle-budget step) into `.github/workflows/verify.yml` was attempted again
  this wave** — the owner directive this time: "run the wave again yourself" —
  and is still refused: `403 Resource not accessible by integration` on the
  workflow-file write. The integration gateway additionally instructs not to
  retry with identical parameters and attributes the refusal to the GitHub
  App's authorization scope: the repository is not inside the App's
  authorized repository set, or the App lacks the `workflows` permission.
  This is the **fifth confirmation** of the same limitation (2026-11-28
  standardization wave, 2026-11-29 witness wave, 2026-11-29 proposal sync,
  2026-12-01 attempt wave, 2026-12-02 now). No alternative workflow write was
  attempted — CI behaviour on `main` is unchanged by this wave.
- **The one-step owner fix is unchanged**: GitHub → Settings → Applications →
  include `mahak1988/HyDroMa` in the GitHub App's authorized repositories
  (organization repositories additionally need the org admin's approval), or
  grant the App the `workflows` permission; after either, the proposal
  applies (or this wave re-runs itself) and the full `pnpm run verify` chain —
  typecheck → lint → boundaries → check:arch → test:arch → tokens → apps
  manifest → unit → API → build → bundle budget, plus the
  `ai-workforce-python` governance job — executes end-to-end in CI instead of
  the red-at-Install legacy workflow.

### Evidence (observed 2026-12-02, main `aae5cbb4`)

- Check runs on the latest main push (`aae5cbb4`, the previous wave's
  CHANGELOG commit, run
  https://github.com/mahak1988/HyDroMa/actions/runs/46706340715): `verify` —
  **failure** (15 s, failed at the Install step — consistent with the
  2026-11-28 pnpm-12 root-cause analysis: `--no-audit --no-fund` are removed
  flags in pnpm 12 → `unexpected argument`); `hydroma-python` — **success**
  (19 s). Same shape as the `5deaba5` observation of 2026-12-01 (run
  46701207368): the gates this directive asks to observe on main pushes stay
  `verify` red at Install + `hydroma-python` green until the proposal is
  applied.
- This CHANGELOG commit itself pushes to `main`, so CI runs the same legacy
  workflow on it — `verify` red at Install, `hydroma-python` green — the
  expected visible state until the owner applies the one-step fix.

## [Unreleased] — 2026-12-01 — CI verify-gates application attempt (prepared on main over `5deaba5`)

### Attempted but blocked (recorded honestly — fourth confirmation)

- **Applying `docs/workflows/verify.yml.proposed` into
  `.github/workflows/verify.yml` was attempted again this wave** (owner
  directive 2026-12-01: "run `pnpm run verify` in CI to see the gates' result
  on main pushes") and is still refused: `403 Resource not accessible by
  integration` on the workflow-file write. The integration gateway
  additionally attributes the refusal to the GitHub App's scope/permissions —
  the repository may not be inside the App's authorized repository set, or the
  App lacks the `workflows` permission. This is the fourth confirmation of the
  same limitation (2026-11-28 standardization wave, 2026-11-29 witness wave,
  2026-11-29 proposal sync, 2026-12-01 now). No alternative workflow write was
  attempted — CI behaviour on `main` is unchanged by this wave.
- **What the proposal unlocks once applied** (owner action, one step — copy
  `docs/workflows/verify.yml.proposed` over `.github/workflows/verify.yml` and
  commit): the `verify` job then runs the full `pnpm run verify` chain on
  every push to `main` and every PR — typecheck → lint → boundaries →
  **check:arch** → **test:arch** → tokens → apps manifest → unit → API →
  build → **bundle budget** (bold gates have never run in CI so far; the
  bundle-budget step is the one addition this wave prepared on top of the
  2026-11-29 sync) — the Install step drops the pnpm-12-removed
  `--no-audit --no-fund` flags that have kept the job red since the
  2026-11-28 root-cause analysis, and the `ai-workforce-python` governance
  job (99-test stdlib-only suite) ships in the same workflow. Fix for the
  write refusal: GitHub → Settings → Applications → include
  `mahak1988/HyDroMa` in the GitHub App's authorized repositories
  (organization repositories additionally need the org admin's approval), or
  grant the App the `workflows` permission; after either, the proposal applies
  (or this wave can be re-run) and the chain executes end-to-end in CI.

### Evidence (observed 2026-12-01, main `5deaba5`)

- Check runs on the latest main push (`5deaba5`, run
  https://github.com/mahak1988/HyDroMa/actions/runs/46701207368): `verify` —
  **failure** (failed in 14 s at the Install step, consistent with the
  2026-11-28 pnpm-12 root-cause analysis: `--no-audit --no-fund` are removed
  flags in pnpm 12 → `unexpected argument`); `hydroma-python` — **success**
  (36 s). These are exactly the gate results the directive asked to observe on
  main pushes, and they stay red at Install until the proposal is applied.
- This CHANGELOG commit itself pushes to `main`, so CI will show the same
  result on it: `verify` red at Install, `hydroma-python` green — the
  expected visible state until the owner applies the one-step proposal.

## [Unreleased] — 2026-12-03 — user-provided coordinates, marketplace store completion and full-stack integration wave (prepared on main over `79675ec`)

### Added

- **Coordinates provenance (owner directive 2026-12-03)** — migration 14
  `territories_geometry_provenance` (`geom_source` CHECK-constrained to
  `'none' | 'user_provided'`, `geom_provided_by`, `geom_provided_at`); the territories API
  records which user provided every geometry (and when), clears the provenance when geometry
  is cleared, exposes `geomProvenance` in every view and audits `geomSource`/`geomProvidedBy`.
  Rule enforced by construction: the platform owner (Naroon) operates the platform only and
  never supplies coordinates; every real coordinate is user-provided. Territory UI shows a
  Coordinates column (User-provided / Awaiting user data) and the rule note in fa/en/ar.
- **Marketplace store backend completion** — `POST /v1/catalog/sellers` (user-registered
  sellers; slug collision handling; verification starts `'pending'`, never self-verified),
  `PATCH /v1/catalog/sellers/:id`, `PATCH /v1/catalog/products/:id` (persisted stock/price/
  name/unit/currency/seller/category with validation + audit), `sellerId`/`categoryId`/`q`
  filters on `GET /v1/catalog/products`, and seller/category existence validation on product
  create. `packages/api-client` gains `catalog.createSeller/updateSeller/updateProduct` and
  `ListQuery.sellerId/categoryId/q`.
- **Four-eyes EcoCoin adjustments (Phase 3.65)** — the designed-but-unregistered routes are
  now live: `POST/GET /v1/ecocoin/adjustment-requests`, `.../:id/approve`, `.../:id/reject`
  (owner/admin, never the requester; status `requested → approved|rejected`) and
  `.../:id/execute` (deterministic ledger reference `adjustment-exec:<id>`, idempotent replay
  `duplicate: true`). This closes the frontend↔backend contract break: the Rewards UI and the
  api-client already called these endpoints, the server 404'd them.
- `services/api/tests/catalog.test.mjs` (seller registration RBAC/tenancy, product update
  persistence/validation/filters), `services/api/tests/ecocoin-adjustment-requests.test.mjs`
  (approve/execute/reject/replay/debit paths), and the territories provenance suite in
  `services/api/tests/territories.test.mjs`; `runs.test.mjs` migration list updated to 1–14.

### Changed

- **Marketplace seller side is now fully API-connected** — `market/hooks/api/catalog.ts` adds
  `useApiSellers`/`useApiProducts`/`useRegisterSeller`/`useUpdateApiProduct` (real queries +
  invalidation); `SellerDashboardPage` reads sellers/products from the API and persists every
  stock change via `PATCH /v1/catalog/products/:id` (fa/en/ar live-data note); `StoresPage`
  adds a "Register your store" dialog posting to `/v1/catalog/sellers`. The public catalog
  stays content-backed by design (apps.json v2 `dataMode: hybrid`); orders/finance remain
  demo-labelled — payments stay owner-gated (no payment exists anywhere).
- `docs/reports/2026-12-03-user-coordinates-market-integration-wave-report.md` — the wave
  report with the layer-by-layer audit (economy/catalog/territories/market hooks/finance/HIC)
  and the deliberately-open gaps list.
- Root `README.md` + `apps/README.md` + `LICENSE` updated (coordinates rule, store completion,
  four-eyes accounting, license holder line).

## [Unreleased] — 2026-12-01 — owner real-data seed wave (prepared on main over `ea49c277`)

### Added

- **`services/api/scripts/seed-owner.mjs`** — the owner real-data bootstrap
  (owner directive 2026-12-01, closing the ADR-0014 non-goal and the
  "real owner data" follow-up recorded by the baseline-items wave): registers
  the REAL tenant — organization «کشت و صنعت دشت امید نارون» (slug
  `dasht-omid-naroon`, `kind: business`) with its owner account and
  membership — and the real estate territory `DON-ESTATE` («املاک کشت و صنعت
  دشت امید نارون», type `farm`) in the Territory Registry with the §8.2
  identity payload, `data_kind: "owner_real"` and full provenance of the
  directive. Honesty by construction: geometry stays `null` with
  `geometry_status: "awaiting_owner_survey_data"`, water/soil/vegetation/
  climate/activity/economy are explicit `"unknown"`, and **zero MRV
  indicator/baseline/evidence/report rows are fabricated** — measured values
  are registered by the owner via `/platform/mrv` or `/v1/mrv/*`. The script
  is additive and idempotent (create-if-missing; owner edits and existing
  passwords are never overwritten; slug conflicts are refused, not renamed),
  reads credentials only from the environment
  (`NOJIN_OWNER_EMAIL`/`NOJIN_OWNER_PASSWORD`, never printed or stored) and
  writes every mutation to the audit trail (`owner.seed.*`).
- `services/api/tests/owner-seed.test.mjs` — 4 node:test suites: credential
  refusal (without echoing secrets), seeded rows + honesty unknowns + zero
  fabricated MRV rows + audit coverage, idempotency/owner-edit/password
  preservation, and real-API tenancy (`/v1/auth/me`, `/v1/territories`) with
  tenant isolation and an owner-side MRV indicator creation proving the chain
  is ready for real data.
- `docs/reports/2026-12-01-owner-data-seed-and-audit-wave-report.md` — this
  wave's report, including the requested layer-by-layer audit of the master
  blueprint program against actual files (18 layers verified with witnesses;
  verdict: the program's current-phase scope is implemented; the remaining
  items are exactly the owner-gated/later-phase ones the program itself
  reserves).

### Changed

- `services/api/package.json` — new `seed:owner` script
  (`npm run seed:owner -w @eco-nojin/api`).
- `docs/blueprint/GOALS-STATUS-MATRIX.md` → **v8**: G01/G03/G10 gain the
  real-owner witnesses (`DON-ESTATE`, `dasht-omid-naroon`,
  `data_kind: owner_real`); the honesty list now states that the real
  organization/territory exist while no real restoration project or measured
  MRV value exists yet; the engineering-VERIFIED table gains the owner-seed
  suite row.

### Evidence (local run, 2026-12-01, main `ea49c277`, Node 24.22.3)

- `node --test services/api/tests/owner-seed.test.mjs` → **4 pass / 0 fail**.
- `node --test services/api/tests/*.test.mjs` → **181 tests — 177 pass /
  0 fail / 4 skipped** (baseline 173+4; skips are the pre-existing opt-in
  engine-real/exec-worker suites).
- CLI exercised on a scratch DB: fresh seed created org/account/membership/
  territory with complete `owner.seed.*` audit rows; second run fully
  idempotent ("already present", owner edits untouched); run without
  credentials refused with exit 1 and no partial writes.

## [Unreleased] — 2026-12-01 — baseline items editor wave (prepared on main over `112695d9`)

### Added

- **`apps/platform/src/sections/science/MrvModule.tsx`** — a structured
  **baseline items editor** in the MRV baseline dialog (the recorded follow-up
  of the 2026-11-30 territory-mrv-ui wave, §4): add/remove item rows, each with
  topic (≤80, required), numeric value (required), unit (≤20, required),
  source (the shared measurement-source vocabulary, defaults to
  `user_entry`), method (≤120, optional) and quality (≤120, optional). The
  client-side validation mirrors the backend §21.1 gate exactly: fully empty
  rows are dropped on save, an incomplete row (topic/value/unit missing or
  non-finite, or over-limit strings) blocks the submit with the §21.1 message,
  and the editor cannot add beyond the 100-item API limit. The baselines table
  now carries the persisted items as a `title` summary on the items cell
  (`topic = value unit · …`) so a registered baseline's items are inspectable
  without any backend change (`api-client` already carried the typed
  `items` payload; `services/` is untouched).
- `apps/platform/tests/unit/services/MrvModule.test.tsx` — 3 new unit tests:
  a baseline created with a complete item (payload asserted verbatim), an
  incomplete item row blocked client-side with the gate message, and fully
  empty rows submitted as `items: []` (suite now 9 tests for this module).
- `apps/platform/tests/mrv.spec.ts` — a new real e2e test: a baseline is
  registered with one structured item through the editor and the persisted
  item round-trips through the live API back into the row's items summary
  (suite now 4 tests).

### Evidence (local run, 2026-12-01, main `112695d9`, Node 24.22.3)

- `pnpm run typecheck` — green; `pnpm run lint` — 0 warnings / 0 errors.
- `pnpm run check:boundaries` (608 files / 21 units), `pnpm run check:arch`
  (39 files), `pnpm run test:arch` — 14/14, `pnpm run check:tokens` — 736
  files OK.
- `pnpm run test` — unit **592/592** (+3); `pnpm run test:api` — **173 pass /
  0 fail / 4 skipped**; `pnpm run build:all` + `pnpm run check:bundle` — OK.
- `pnpm exec playwright test mrv.spec.ts` (real API on :8000 + unified dev
  server on :5181, bundled Chromium v1255) — **4 passed / 0 failed**,
  including the new baseline-items round-trip.
- Backend untouched: zero changes in `services/` and `engines/`.

## [Unreleased] — 2026-11-30 — platform wiring wave: Territory Registry UI + MRV workspace (prepared on `program/territory-mrv-ui-r1` over main `768085d8`)

### Added

- **`apps/platform/src/sections/science/MrvModule.tsx`** — the MRV workspace
  (blueprint §20–21, Vertical Slice 6): five tabs wiring the full
  `/v1/mrv/*` chain — indicators (create/archive, §21.2 completeness),
  baselines (§21.1), monitoring plans (draft→active→closed transitions),
  evidence (§21.3 kinds), and reports (draft → values-with-evidence → issue →
  independent verification). The page surfaces the backend gates honestly:
  the issue gate's evidence/unit errors and the §21.4 independence refusal
  are shown verbatim, the verification trail is visible, and the honesty note
  states the chain produces NO tradeable carbon credit and no scientifically
  validated model exists.
- `packages/api-client`: `territories` + `mrv` namespaces and typed payloads
  (`Territory*`, `MrvIndicator*`, `MrvBaseline*`, `MrvPlan*`, `MrvEvidence*`,
  `MrvReport*`, `MrvVerification`) — the only legal coupling stays the
  package contract, never engine/service internals.
- `apps/platform/src/services/hooks.ts` — 17 query/mutation hooks for the two
  domains (org-scoped query keys, mutation-only invalidation).
- `apps/platform/tests/unit/services/MrvModule.test.tsx` — 6 unit tests
  (listing + honesty note, indicator creation, issue gate, evidence-cited
  value builder, independence-gate disclosure, viewer role).
- `apps/platform/tests/mrv.spec.ts` — 3 real e2e tests against the live API:
  honesty note; indicator → monitoring plan; the full report chain (draft →
  cited value → issue → independence refusal surfaced verbatim).
- `docs/reports/2026-11-30-territory-mrv-ui-wave-report.md` — this wave's report.

### Changed

- **`apps/platform/src/sections/territory/TerritoriesModule.tsx`** — rewired
  from the generic `/v1/resources/landscapes` to the entity-based Territory
  Registry `/v1/territories` (ADR-0014): typed records (8 types), unique
  org-scoped code (immutable after creation), hierarchy parent select,
  optional GeoJSON geometry with client-side validation, archive/restore
  instead of delete, registry disclosure naming ADR-0014 and the missing GIS
  capability. E2E (`territories.spec.ts`) re-verified against the live API.
- `apps/platform/src/app/router.tsx` — `/platform/mrv` now renders
  `MrvModule` instead of the generic `ResourceListPage type="sites"`.
- `apps/platform/src/services/capabilities.ts` — M01/M15 capability entries
  updated to the real API surfaces with precise limitation statements.
- Unit/e2e suites updated; test harness gains the two namespaces.

### Evidence (local run, 2026-11-30, main `768085d8`, Node 24.22.3 / Python 3.12.16)

- `pnpm run verify` — full chain green (typecheck, lint, boundaries, arch
  guardrails + tests, tokens, apps manifest, unit 589/589, API 166 pass /
  0 fail / 4 skipped, build, bundle budget).
- `pnpm exec playwright test` (territories + mrv specs) — 5 passed / 0 failed
  (real API + real engine-free persistence; chromium v1255 local run).
- Backend untouched: zero changes in `services/` — this wave is the recorded
  "platform module wiring" follow-up.

## [Unreleased] — 2026-11-29 — model-id alias implemented (prepared on `program/model-id-alias-r1` over main `0a85ecfd`)

### Added

- **`services/api/tests/model-id-alias.test.mjs`** — the contract test for the
  alias below: `GET /v1/models` publishes the dotted registry id, the mapping
  endpoint accepts both id forms with deep-equal inputs, a dataset-bound run
  created with the dotted id binds the immutable snapshot and **executes on the
  real engine** (the worker accepts dotted ids since the witness wave), unknown
  dotted ids stay fail-closed (422), and the fao56 dotted id resolves to its
  mapping (a precise `missing model inputs` error, not `no mapping for model`).
  Honesty guards asserted: the run stays `NOT_VALIDATED`, software maturity
  stays unset, and the manifest/provenance boundary is pinned explicitly (the
  worker's manifest echoes its internal short id while the run row preserves
  the canonical dotted id the client used).
- `docs/reports/2026-11-29-model-id-alias-wave-report.md` — this wave's report
  (§1.2 also records the CI-proposal sync delivered on `ci/verify-gates-r1`).

### Changed

- `services/api/src/server.mjs`: `MODEL_MAPPINGS` now also keys the canonical
  dotted ids (`eco-nojin.hydroma.water-balance`, `eco-nojin.hydroma.fao56-et0`)
  — two alias lines resolving to the same mappings as the short exec-worker
  ids. **This closes the prepared follow-up recorded in
  `docs/reports/2026-11-29-slice1-witness-and-guardrails-report.md` §3**: a run
  can now be *created* with the registry's own id and bind a dataset snapshot
  end-to-end (before: 422 `mapping_failed` at the API layer even though the
  worker already accepted the dotted id).

### Evidence (local run, 2026-11-29, on main `0a85ecfd`, Node 24.22.3 / Python 3.12.16)

- `node --test services/api/tests/model-id-alias.test.mjs` → 1 pass (~0.4 s,
  real engine leg included).
- `node --test services/api/tests/*.test.mjs` → 167 pass / 0 fail / 4 skipped
  (166 pre-existing + the new alias suite; skips unchanged opt-in suites).
- `python3 -m pytest engines/hydroma/tests` → 108/108 (engine untouched).
- `python3 -m pytest engines/ai-workforce/tests` → 99/99 (untouched).
- `node scripts/architecture-guardrails.mjs` → OK, 38 files scanned;
  `node --test scripts/architecture-guardrails.test.mjs scripts/check-tokens.test.mjs`
  → 14 pass / 0 fail.

## [Unreleased] — 2026-11-29 — CI gates proposal synced (ready to apply) (prepared on `ci/verify-gates-r1` over main `0a85ecfd`)

### Changed

- `docs/workflows/verify.yml.proposed` is now **ready to apply verbatim**: the
  Install step drops the pnpm-12-incompatible `--no-audit --no-fund` flags (the
  2026-11-28 root-cause analysis identified them as the reason the CI `verify`
  job is red — pnpm 12 removed both flags → `unexpected argument`), and a
  header comment states the exact owner steps. The proposal keeps the two
  previously unwired gates (`check:arch`, `test:arch`) and the
  `ai-workforce-python` job (the 99-test governance suite) that the
  2026-11-29 witness wave prepared.

### Attempted but blocked (recorded honestly)

- Writing `.github/workflows/verify.yml` was re-attempted while preparing this
  sync (the third confirmation of the same limitation after 2026-11-28 and the
  witness wave) and is still refused by the GitHub integration's missing
  `workflows` permission (`403 Resource not accessible by integration`).
  Applying the synced proposal remains a one-step owner action: copy
  `docs/workflows/verify.yml.proposed` over `.github/workflows/verify.yml` and
  commit. Once applied, CI gains the two architecture gates and the
  governance-suite job, and the `verify` job turns green again.

### Evidence (local, 2026-11-29)

- The proposal's steps were executed locally with exactly the CI
  configuration: `node scripts/architecture-guardrails.mjs` → OK (38 files
  scanned), `node --test scripts/architecture-guardrails.test.mjs
  scripts/check-tokens.test.mjs` → 14 pass / 0 fail,
  `python3 -m pytest engines/ai-workforce/tests` → 99/99 (after
  `pip install -e engines/ai-workforce`, matching the job's install step).

## [Unreleased] — 2026-11-29 — Vertical Slice 1 witness, exec-worker alignment and the ai-workforce guardrail (prepared on `program/slice1-witness-r1` over main `ef9a33b8`)

### Added

- **`services/api/tests/slice1-witness.test.mjs`** — the reproducible
  end-to-end witness for Vertical Slice 1 (roadmap priority 2): Organization →
  Territory Registry (§8, GeoJSON) → Farm → crop-cycle workflow →
  unit-canonicalised environmental observations → dataset assembly
  (coverage/readiness/provenance) → dataset-bound scientific run (immutable
  snapshot + fingerprints) → **real engine execution** (the engine's own
  stdlib-only Python worker, spawned exactly like production via
  `NOJIN_HYDROMA_PYTHON`, default `python3`) → MRV indicator →
  `scientific_run` evidence citing the run id and manifest fingerprint →
  report issue → independent verification (§21.4) → tenant isolation →
  audit-trail coverage. Honesty guards are asserted inside the witness:
  every scientific artifact stays `NOT_VALIDATED`, software maturity stays
  unset, run completion stays gateway-owned, and the report author/issuer
  cannot verify their own report.
- **`engines/hydroma/tests/test_exec_worker.py`** — worker-registry contract
  tests guarding the exec-worker fixes below (versions sourced from the model
  modules, canonical dotted ids accepted, unknown model/version/input refused,
  NOT_VALIDATED banner preserved).

### Changed

- `engines/hydroma/hydroma/exec_worker.py`: the worker's model registry now
  sources expected versions from the model modules themselves
  (`FAO56_ET0_MODEL["version"]`, `WATER_BALANCE_MODEL["version"]`) instead of
  a literal pin, and accepts the canonical dotted ids declared by
  `GET /v1/models` as aliases of the short worker ids. These two misalignments
  made every `/v1/hydroma/runs/:id/execute` call for the registry's canonical
  model (`eco-nojin.hydroma.water-balance@1.1.0`) fail with
  `unsupported_model`/`unsupported_version` even though the engine module
  itself supports it. Full engine regression suite passes unchanged.
- `scripts/architecture-guardrails.mjs` (+ tests): new rule **R3** — the
  `check:arch` gate now scans `engines/ai-workforce` Python files and refuses
  imports of apps/services/packages/contracts/architecture/archive/lab/brand/
  src, path-style imports of other engines, and relative imports that escape
  the `ai_workforce` package (the engine's own pytest suite continues to
  enforce the strict stdlib-only audit). Guardrails scan count rises
  30 → 38 files; `test:arch` 11 → 14 tests.
- `docs/blueprint/ROADMAP-ALIGNMENT.md` → v4: priority 2 marked done (the
  witness), Vertical Slices 1/6 and phases 4/10/11 updated — including fixing
  the stale phase-11 row that still described ai-workforce as
  "documents only" (ADR-0013 implemented the governance layer).
- `docs/blueprint/GOALS-STATUS-MATRIX.md` → v5: the engineering-VERIFIED
  table gains the end-to-end witness row and the exec-worker contract tests.

### Attempted but blocked (recorded honestly)

- Applying `docs/workflows/verify.yml.proposed` into
  `.github/workflows/verify.yml` (the `check:arch`/`test:arch` CI steps and
  the `ai-workforce-python` job) was attempted in this session and is still
  refused by the GitHub integration's missing `workflows` permission
  (`403 Resource not accessible by integration` on any workflow-file write).
  The proposal file stays in place; moving it into the workflow remains an
  owner action, exactly as recorded by the 2026-11-28 standardization wave
  and ADR-0014.

### Findings recorded (not silently fixed)

- **Mapping shape vs worker contract.** The dataset `model-input` mapping
  produces dataset-shaped **series** (`MODEL_MAPPINGS`), while both exec-worker
  models (`fao56_et0`, `water_balance`) gate **scalar period quantities** at
  their validate boundary (plain numbers, same convention as the HTTP-gateway
  inputs). `/execute` therefore (by design) requires an explicit scalar
  `modelInput` and uses the dataset only as the provenance snapshot.
  Reconciling the two shapes (worker accepting series, or mapping aggregating
  to period scalars) is a contract decision left to the owner (`contracts/`
  stabilization, roadmap priority 1 remainder).
- **API-side dotted-id mapping alias (prepared follow-up).** The worker now
  accepts the canonical dotted registry id, but `MODEL_MAPPINGS` in
  `services/api/src/server.mjs` still keys the short ids only, so a run
  created with the registry's dotted id cannot yet bind a dataset snapshot at
  the API layer (422 `mapping_failed`); runs use the short worker id until the
  two-line alias is added. Deliberately left unimplemented this wave to avoid
  a large core-file rewrite without review; the witness covers the dotted-id
  path at the worker boundary instead.

### Evidence (local run, 2026-11-29, on main `ef9a33b8`)

- `node --test services/api/tests/*.test.mjs` → 166 pass / 0 fail / 4 skipped
  (the skips are the pre-existing opt-in engine-real/exec-worker suites).
- `python3 -m pytest engines/hydroma/tests` → full regression green
  (including the new `test_exec_worker.py`).
- `node scripts/architecture-guardrails.mjs` → OK, 38 files scanned.
- `node --test scripts/architecture-guardrails.test.mjs scripts/check-tokens.test.mjs`
  → 14 pass / 0 fail.
- `python3 -m pytest engines/ai-workforce/tests` → 99/99 (untouched).

## [Unreleased] — 2026-11-29 — MRV subsystem, Territory Registry and restoration gates (prepared on `program/mrv-territory-r1` over main `caf3330`; ADR-0014)

### Added

- **MRV subsystem** (`services/api/src/domains/mrv.mjs`, master blueprint §20–21,
  Vertical Slice 6):
  `/v1/mrv/indicators` (immutable unit; `source ∈ measurement | estimate | model |
  satellite | sensor | user_entry`), `/v1/mrv/baselines`, `/v1/mrv/plans`
  (`draft → active → closed`), `/v1/mrv/evidence` (9 kinds with provenance and
  quality), `/v1/mrv/reports` (`draft → issued → verified | rejected`;
  `needs_more_evidence` returns to draft) and per-report verification history.
  Honesty gates enforced in code: issue requires at least one value with a unit
  matching the indicator declaration and ≥1 same-indicator evidence record;
  verification is refused to the report author/issuer (§21.4 independence).
- **Territory Registry** (§8): `territories` table + `/v1/territories` routes in
  `domains/territories.mjs` with typed entities (farm/pasture/watershed/village_area/
  protected_area/restoration_area/community/other), org-unique codes, parent
  hierarchy with a cycle guard, optional GeoJSON Point/Polygon/MultiPolygon
  validation and the §8.2 digital-identity payload in `data`.
- **Restoration-project gates** (Vertical Slice 3, in `domains/resources.mjs`):
  projects may declare
  `kind: "restoration"`; activation requires a registered baseline
  (`baseline_required`), completion requires an issued/verified MRV report
  (`evaluation_report_required`); territory links resolve against the new
  registry first with backward-compatible `landscapes`/`sites` fallback.
  Standard projects keep their ungated lifecycle.
- `services/api/tests/mrv.test.mjs` and `services/api/tests/territories.test.mjs`
  (11 node:test suites covering honesty gates, reviewer independence, tenant
  isolation, hierarchy cycles and both restoration gates).
- `docs/adr/ADR-0014-mrv-territory-restoration.md` — decision record with
  options, consequences and non-goals (no tradeable carbon, no monetary claims,
  no scientific-validation claim).
- **CI proposal** delivered as `docs/workflows/verify.yml.proposed` — the GitHub
  integration lacks the `workflows` permission, so `.github/workflows/verify.yml`
  itself cannot be edited by the agent (the same limitation the 2026-11-28
  standardization wave recorded). The proposal adds `check:arch` and `test:arch`
  steps (they previously ran only in the local `pnpm run verify` chain) and a
  new `ai-workforce-python` job running the 99-test governance suite. Owner
  action: move the proposal into `.github/workflows/verify.yml`.

### Changed

- **Modular-monolith refactor (roadmap priority 1, behavior-preserving):**
  `services/api/src/server.mjs` (4,598 lines) is now a thin core (~800 lines:
  imports, utilities, shared helpers, createApp scaffolding, request-handler
  loop, core meta routes) and all route domains live in
  `services/api/src/domains/*.mjs` (identity, catalog, resources,
  notifications, economy, agri, community, intelligence, readiness-env, runs,
  soil, env-data, datasets, irrigation, runs-exec, hic, mrv, territories)
  wired through a shared context bag (`domains/context.mjs`). Route
  registration order is byte-for-byte the original order; cross-region
  declarations (orgFrom, RESOURCE_TYPES, agri/community views and validators,
  readiness contract/computeReadiness, isoDate) moved into the core. The
  pre-existing ~119-line dead comment block at the top of `server.mjs` was
  removed. Evidence: the 159-test pre-wave API suite passes unchanged.
- `services/api/src/db.mjs`: additive migration `12_mrv_and_territories`
  (6 MRV tables + `territories` + indexes); SCHEMA and MIGRATIONS kept in sync.
- `docs/blueprint/GOALS-STATUS-MATRIX.md` → v4: G01 (Territory Registry added),
  G03 (DESIGNED → IMPLEMENTED for the workflow gates, no real project yet),
  G10 (MRV subsystem implemented, no real data yet) with reproducible
  witnesses; the "not VERIFIED" list gains the carbon and restoration-data
  honesty rows.
- `docs/blueprint/ROADMAP-ALIGNMENT.md` → v3: phase 7/10 and priorities 1/5/6
  plus Vertical Slices 3/6 updated to the new reality.
- `services/api/tests/runs.test.mjs`: schema test now expects migrations 1–12.
- `docs/adr/README.md`: ADR-0014 registered.

### Evidence (local run, 2026-11-29)

- `node --test services/api/tests/*.test.mjs` → 165 pass / 0 fail.
- `pnpm exec vitest run` → 90 files / 581 tests pass (incl. the three
  territory↔project relationship suites).
- `pnpm run typecheck`, `lint`, `check:boundaries`, `check:arch`, `test:arch`,
  `check:tokens`, `check:apps` → all green.
- `pytest engines/hydroma/tests` and `pytest engines/ai-workforce/tests` →
  green (untouched engines).

## [Unreleased] — 2026-11-28 — repository standardization (prepared on `standards/blueprint-v1`; re-applied on `standards/blueprint-v1-r2` over main `01782c1f`)

### Added

- `docs/blueprint/` — Eco Nojin Master Blueprint v1.0 (structured rendition), blueprint
  index with the four-state capability model (VISION / DESIGNED / IMPLEMENTED / VERIFIED),
  `GOALS-STATUS-MATRIX.md` (G01–G16 with evidence, refreshed after the implementation wave)
  and `ROADMAP-ALIGNMENT.md` (14 phases, 10 priorities, 6 vertical slices).
- `docs/adr/ADR-0012-master-blueprint-and-repo-standardization.md` — adoption decision
  (owner-authorized; renumbered from a transient 0011 because ADR-0011 was concurrently
  adopted on main) and the completed ADR register (`docs/adr/README.md`, ADR-0001…0012).
- Community health files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`,
  `CHANGELOG.md` (this file), `.editorconfig`.
- GitHub templates: `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/`
  (bug report, feature request, config).
- Root `package.json` metadata: `name` (`@eco-nojin/monorepo`), `license` (MIT),
  `repository`, `bugs`, `homepage`, `author`.
- Execution tracks recorded as GitHub issues (label `blueprint-track`).
- `docs/reports/2026-11-28-repo-standardization-completion-report.md` — the standardization
  completion report with evidence and follow-up tracks.

### Changed

- Root `README.md` and `docs/README.md` rewritten to match the implemented reality
  (services/api real backend with engine gateway/execution/science/stac/transparency,
  engines/hydroma Python engine + optional connect package, services/edi service,
  unified platform SPA, 15 shipped locales, pnpm-based tooling).
- `.github/README.md` updated: CI is active (verify.yml), templates documented.

### Removed

- Root artifact `tatus` — an accidentally committed terminal log from commit 01782c1f
  (a truncated `git status` typo capturing stdout). Removed per ADR-0012; no project
  content lost (the history it captured is in git itself).

### Fixed

- Documentation/reality drift: README no longer claims the backend and scientific engine
  are "not implemented".
- ADR references inside `docs/blueprint/` point to ADR-0012.
- `test:api` now runs `node --test services/api/tests/*.test.mjs` — the bare-directory
  form stopped resolving on Node 24 (`MODULE_NOT_FOUND`), which broke API tests locally
  and in CI. Verified: 159 pass / 4 skipped / 0 fail.
- HyDroMA regression suite passes from the repo root: the architecture-boundary test in
  `engines/hydroma/tests/test_climate_crop_workflow.py` resolves the engine file via
  `__file__` instead of the process CWD (CI invokes pytest from the root).
- CI root-cause analysis recorded: `pnpm install --frozen-lockfile --no-audit --no-fund`
  in `verify.yml` fails on pnpm 12 (flags removed in pnpm 12 → `unexpected argument`) and
  the local-only architecture gates (`check:arch`, `test:arch`) are not yet wired into the
  workflow. Editing workflow files requires the `workflows` permission, so these two
  verify.yml corrections are recorded as owner follow-ups in the standardization
  completion report and the `blueprint-track` issue, not silently skipped.

## [2026-11-28] — ecosystem implementation wave (on `main`, commit `01782c1f`)

### Added

- Platform sections in `apps/platform`: agriculture (farms, crop cycles, task schedule &
  detail, irrigation, field observations, env data/sources, dataset builder, HyDroMA
  workspace, intelligence, readiness, overview), communities (villages, community
  workspace), projects, territory, rewards & challenges; API-backed pages (marketplace,
  models, notifications, resources); `DemoLayout`, `WorkspaceGate`, `ApiState`,
  `CapabilityBoundary`; PWA basics (manifest, service worker, icons).
- `services/api`: `engine-gateway.mjs`, `engine-execution.mjs`, `science.mjs`,
  `stac.mjs`, `stac-contract.mjs`, `transparency.mjs`; expanded persistence (`db.mjs`)
  and server; expanded test suite (security, rate-limit, tenant-isolation, cookie, cors,
  runs hardening/integrity, engine gateway/execution/real, rewards, EcoCoin ledger,
  challenge workflow, agri tasks, soil versioning/context, dataset API, env data/sources,
  STAC, science, intelligence, readiness, quality, transparency).
- `engines/hydroma`: ~30 new scientific modules (agroclimate, drought ×3, groundwater
  + spatial, surface hydrology, watershed, soil physics, rosetta, crop growth / DSSAT /
  dual / GDD, carbon, chilling, biodiversity stress, pest risk, plant strengthening,
  isotope, remote sensing, SDG indicators, water footprint, water productivity,
  calibration, execution manifest, exec worker, free sources) plus the optional
  `connect` package per ADR-0011 (CHIRPS, ERA5, Sentinel-2 reference connectors,
  acquisition with SSRF protection, SHA-256 verified cache, artifact manifest,
  STAC discovery) with an offline test suite.
- `services/edi` — a standalone Python EDI service: canonical data contracts v1
  (JSON schema), provenance metadata, quality validation, storage (SQLite/Parquet/
  atomic writes/manifest/recovery), security policy, registry, tests.
- `lab/` — scientific benchmark harness (`run_real.py`, pilots, real-data pipeline:
  acquire/normalize/provenance/quality/consistency/independence/benchmark, SPI/SPEI)
  with benchmark results, provenance-and-status reports and an independent scientific
  review package. Evidence-gathering pending owner-approved validation; models remain
  `NOT_VALIDATED`.
- `contracts/`: `hydro-model-port.md`, `map-adapter.md`, `stac-search-port.md`.
- `docs/architecture/`: architecture overview/principles/status/roadmap, guardrails,
  C4 diagrams, component & domain registries, a full frontend architecture set
  (modules/routes registries, auth & permissions, migration plan, current-vs-target),
  per-domain READMEs and the technology-selection ADR series under
  `docs/architecture/adr/` (0011 MapLibre, 0012 CesiumJS, 0013 pgSTAC, 0014 Hydromt-wflow,
  0015 connectors) with registries.
- `docs/adr/ADR-0011-optional-environmental-connectors.md` (ACCEPTED, 2026-11-27).
- `docs/reports/`: ~50 phase reports (phases 3.60–3.105, autonomous engineering phases,
  scientific-run persistence, EDI acquisition, dataset binding, reality audits) and the
  continuation prompt for the unified-platform agent.
- Root reports: `SMART_CONTRACT_ARCHITECTURE_DISCOVERY_AND_DESIGN.md`,
  `SMART_CONTRACT_AGENT_TRAINING_REPORT.md`.
- TS parity packages: scientific engine port, GDD model, Hargreaves ET0, hydro-model-port
  adapter, STAC search port, map adapter; i18n catalogs updated.

### Changed

- `package.json`: verify chain extended with `check:arch` and `test:arch`
  (architecture guardrails); `test:api` now runs the whole `services/api/tests/`
  directory.
- `scripts/`: `architecture-guardrails.mjs` (+ tests), extended `check-tokens.mjs`,
  unified dev/serve updates, Playwright config updated.

### Removed

- (handled on this branch) the accidental `tatus` terminal-log artifact.

## Historical (before this changelog existed)

### 2026-11-26

- Merged `mahak1988/HyDroMa` remote history into the Eco Nojin local history
  (unrelated-histories merge; local Eco Nojin content kept, original HyDroMa Persian
  content preserved as `LICENSE` and `src/README.md`).
- `feat(hic)`: controlled HIC foundation — `GET /v1/hic/status` returning `INACTIVE`,
  non-issuable, non-transferable, non-convertible, non-financial metadata; API client type,
  `useHicStatus` hook, `/platform/hic` module, read-only constraint tests
  (phase 3.78 integration report).

### 2026-11-23 — platform unification (phases 5b–8) and app archival

- Phase 5b: field collection nested under `/landscape/field` with **real** sync to
  `/v1/resources/surveys` (guest pending → authenticated POST → synced/failed states).
- Phase 5c: administration section at `/landscape/admin` (shell, identity, users,
  notifications, profile, security, settings on the real root session).
- Phase 5d: profile and security pages in the public core (`/profile`, `/security`).
- Phase 6: science section at `/science` (lazy, MapLibre/deck.gl excluded from entry)
  and `GET /v1/runs` listing recorded runs (organization-scoped).
- Phase 7: bundle budget gate (initial 900 KB / section entries 700 KB), marketplace page
  splitting, SPA-only host; legacy apps archived under `archive/legacy-*` (sources tracked,
  build output ignored) and removed from build/dev/serve (owner-approved).
- Phase 8: ADR-0010 (unified platform sections) recorded; routing guide rewritten for the
  section model; apps guide updated.
- Indonesian public-core content completed so all 15 shipped locales carry real copy.
- Repository scaffolding on `develop` (README, folder structure, `.gitignore`, MIT license).
