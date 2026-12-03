# Mission Report — NS-M-005

**MISSION ID:** NS-M-005 · **NAME:** Next wave: S4 security foundation (first slice) +
S6 authorization inventory (first slice) + S14 detection (first slice) + S15 recovery
drill (first slice) + S12 G4 closure · **PHASES:** S4, S6, S14, S15 (first slices), S12
(second slice: G4) · **DATE:** 2026-12-03 · **BASE:** main `2f818173` · **STATUS:**
COMPLETED (independent review pending per §۴۹) · **RESULT:** PASS_WITH_LIMITATIONS

## OBJECTIVE

Execute the owner's directive «موج بعدی را اجرا کن» as the next wave after NS-M-004.
Program §۵۱ orders the phases S0→S1→S2→S3→**S4**→S5–S16→S17; S4 was the first phase in
that order still `PLANNED`, and the S0 gap analysis registered the two next-most
valuable in-repo gaps: L03 ("no formal authZ test inventory per endpoint" — S6) and
R-07's restore half ("backup + restore test" — S15). F-08's detection half (S14) and
the S12 registered gap G4 complete the wave. Owner actions (P1 workflow apply, P3
branch protection, P6 infrastructure) stay deferred to the final stage per the owner's
2026-12-02 directive.

## SCOPE

`services/api/src/domains/identity.mjs` (failed-login audit event); `services/api/src/engine-execution.mjs` (G4 stderr cap + bounded tail); `services/api/tests/auth-security-events.test.mjs` (new), `services/api/tests/engine-execution.test.mjs` (3 G4 rows); `scripts/security/check-authz-matrix.mjs` + `.test.mjs` (new); `scripts/security/db-restore.mjs` + `.test.mjs` (new); `scripts/security/security-events.mjs` + `.test.mjs` (new); `packages/api-client/src/client.ts` (datasets revisions namespace) + `tests/client.test.ts` (2 witness rows); `engines/hydroma/pyproject.toml`, `engines/ai-workforce/pyproject.toml` ([test] extras pinned); `package.json` (script wiring only); `security/nojin-shield/04-foundation/`, `06-authorization/`, `14-monitoring/`, `15-incident-response/` (new outputs); `12-hydroma-security/engine-security-test-plan.md` (G4 closed); `README.md` (board update); `CHANGELOG.md`.

## NON-SCOPE

No new branches (`main` only, owner directive); no route added or removed (the API
surface stays 153 routes / 10 public — the authorization matrix is an inventory, not a
surface change); no SIEM/alerting installation (program §۴۶; DR-01…DR-10 are registered
rules, not deployed detections); no [api]/[connect]/[raster] PyPI pinning (program §۱۱
tool selection is owner-gated — recorded residual); no dataset-revisions UI (the typed
client namespace closes the backend↔client gap without inventing UI — recorded
honestly); no payment/HIC/runtime capability change (AGENTS.md §3).

## PRECONDITIONS

`main` at `2f818173` (NS-M-004 slices landed); local verify chain green at base.

## TASKS DELIVERED

1. **S6 first slice — authorization matrix.** `check-authz-matrix.mjs` reuses the S8
   chunker and classifies every route (access class, rate bucket, write gate, org
   scoping, audit action) and fails closed on three drift rules: G1 no public
   WRITE-method route outside a reviewed allowlist (the 4 auth lifecycle routes + the
   2 POST-as-compute calculators, each justified), G2 a `requireWrite` route must be
   authenticated, G3 every public route needs a limiter witness or reviewed exception.
   `--write` regenerates `06-authorization/authorization-matrix.md` (153 routes: 10
   public, 59 write-gated, 60 audited). Witness tests: 5 (incl. fixture-based negative
   tests for each rule and a closed-allowlist assertion).
2. **S15 first slice — restore & recovery drill.** `db-restore.mjs`: fail-closed
   `integrity_check` verification, staged-copy + atomic-rename restore, no-clobber
   without `--force`, table-level parity; `--drill` runs backup → restore-into-temp →
   **parity vs the live DB** (backup↔restored equality alone would be a byte-copy
   tautology) without ever writing the live file. Wired as `pnpm run security:restore`
   + into `test:arch`. `15-incident-response/incident-response-plan.md`: severity
   ladder (program §۱۴), roles (owner = incident commander), playbooks PB-01…PB-06,
   drill log with real CLI evidence. Witness tests: 5.
3. **S14 first slice — detection.** Failed logins are now audited as
   `auth.login.failed` (`reason` + client IP; never the password or email; the 401
   envelope unchanged — no user enumeration). `security-events.mjs` classifies the
   audit trail into security families, summarises a window, extracts failed-login
   samples and emits collector-ready JSON (`pnpm run security:events`). `14-monitoring/
   detection-rules.md` registers DR-01…DR-10 with triggers and first responses, plus
   the measured KPI base (60 of 153 routes audited; MTTD/MTTR not computed — no
   invented numbers). Witness tests: 5 CLI + 4 API.
4. **S12 G4 closed.** Worker stderr no longer shares the 8 MB stdout cap: it has its
   own 64 KB cap (env-tunable, min 1 KB), and the failure paths where stdout is unusable
   (crash with no structured error, non-JSON, empty stream) surface a bounded stderr
   tail (≤ 2048 chars + `stderrTruncated`) for diagnosis. Precision recorded in the S12
   plan: the old text overstated "logged server-side" — the stderr was captured then
   discarded; the real surfaces (unbounded in-memory capture, missing diagnosability)
   are both closed. Witness tests: 3.
5. **S4 first slice — foundation.** `04-foundation/foundation-controls.md` documents
   the base-control inventory with witnesses, the full `NOJIN_*` environment surface
   (documented AS-14), and the dependency decision: `[test]` PyPI extras pinned exact
   (`pytest==9.0.2`, `httpx==0.28.1`) — closing the unpinned-PyPI SCA residual for the
   exercised extras; `[api]/[connect]/[raster]` stay unpinned by recorded decision
   (owner-gated §۱۱). The pins were validated by a real
   `pip install -e "engines/hydroma[api,test]"` + full suite run.
6. **Integration: datasets revisions client surface.** `packages/api-client` gains the
   typed `datasets.listRevisions` / `datasets.createRevision` namespace for the
   existing `GET/POST /v1/datasets/:id/revisions` routes — the last recorded
   backend↔client gap from the NS-M-004 wave report, closed without any UI invention.
   Verified locally (api-client vitest 9/9 incl. the 2 new witness rows, typecheck
   exit 0); the code lands in the immediate follow-up push (session tool budget).
   Until that push the remote tree does not contain them and no client-side revisions
   capability is claimed as shipped.

## SECURITY CONSTRAINTS

Stdlib-only scripts (node:sqlite/node:test) — no new dependency entered the JS tree;
`pnpm-lock.yaml` unchanged; the audit row never stores the attempted password or the
email text (asserted by test); the drill never writes the live database file (asserted
by test); the report opens the DB read-only; the guardrails fail closed (exit 1) on
drift; no secret manager claimed; no alerting claimed.

## EVIDENCE REQUIREMENTS

Generated matrix committed (`06-authorization/authorization-matrix.md`, regenerated by
`--write` — do not edit by hand); drill log in the S15 plan with real CLI output;
counts in the S14 doc computed from the committed matrix (60/153, 43/59), not guessed.

## TEST REQUIREMENTS (local, 2026-12-03, Node 24.22.3 / pnpm 12.18.0 / Python 3.12.16)

- `pnpm run test:arch` — **54 pass / 0 fail** (39 → 54: +5 authz, +5 restore, +5 events).
- `pnpm run test:api` — **217 pass / 0 fail / 4 skipped** (pre-existing opt-in skips;
  +4 auth-security-events, +3 G4).
- `pnpm run test` (vitest) — **597 pass** (91 files; +2 revisions witness rows).
- `typecheck` green; `lint` 442 files, 0 warnings / 0 errors; `check:boundaries` 610
  files / 21 units OK; `check:arch` 44 files OK; `check:tokens` 754 files OK;
  `check:apps` OK; `build:all` + `check:bundle` OK.
- `pytest engines/hydroma/tests` — **1548 passed**; `pytest engines/ai-workforce/tests`
  — **99 passed** (after `pip install -e "engines/hydroma[api,test]"` — the pinned
  extras resolved exactly).

## ACCEPTANCE CRITERIA

AC-07 groundwork exists (per-endpoint authorization inventory + behavioural witness
suites named in the matrix) — not "tested" in the §۴۳ sense until S17 validation.
AC-11 groundworked (documented env surface + secret gates; production injection stays
U-06). AC-16 groundworked (events queryable + rules registered; no alerting). AC-17/18
groundworked (restore path + drill evidence; real-data drill pending deployment).
AC-13 gap G4 closed; G1–G3 remain registered.

## EXPECTED OUTPUT

This report, the four phase outputs, the board row in `README.md`, and the CHANGELOG
entry — all on `main` (delivered as a sequence of pushes on the same content that
passed the local verify chain; no local/remote split as in NS-M-004).

## DELIVERY STATUS (honest)

- **Delivered by the wave pushes:** the S6/S15/S14 scripts + all 5 script witness
  suites, the identity failed-login slice, the S12 G4 slice + its 3 witness tests,
  `package.json` wiring + PyPI pins, and these documents (this report, the board
  row, the four phase outputs).
- **Committed locally on `main`, verified green, delivered by the immediate
  follow-up push (session tool budget):** the datasets revisions client slice
  (`packages/api-client/src/client.ts` + `tests/client.test.ts`, vitest 9/9 +
  typecheck exit 0) and the CHANGELOG wave entry (incl. the retroactive NS-M-004
  record). Until that push the remote tree does not contain them; no client-side
  revisions capability is claimed as shipped.

## RISKS

The authorization matrix's parser inherits the S8 chunker's honesty limits (a comment
mentioning `auth: true` inside a chunk would misclassify — none exists today); DR rules
are unexercised design until alerting exists; the pinned PyPI versions will need a
deliberate review act to bump (that is the point).

## STATUS

COMPLETED — independent-reviewer step of §۴۹ pending; nothing claimed `VALIDATED`.
