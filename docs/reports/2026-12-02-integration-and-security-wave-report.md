# Wave report — 2026-12-02 — full-stack integration & security completion

**Status:** implemented and tested on `main` (no new branch), prepared over `d9230640`.
**Owner directive (2026-12-02):** «اقدامات مالک را برای مرحله آخر بگذارید. و شما در حال حاضر
اقدام به رفع شکاف ها بین بک اند و فرانت اند و دیتابیس و دیتاست ها کنید و امنیت را تکمیل کنید.
باید پروژه کاملا همخوان و یکپارچه شوند» — owner actions (P1 workflow apply, P3 branch
protection, P6 infrastructure) are deferred to the final stage; this wave closes what is
closable inside the repository.

## 1. How the gaps were found (audit, not guesswork)

A scripted route↔client audit compared every server route
(`services/api/src/{server.mjs,domains/*.mjs}` — 153 routes) against every path the
published `packages/api-client` requests, plus targeted UI consumption checks:

| Finding | Verdict |
|---|---|
| `HttpStacSearchPort` was an **empty stub** (`{items: []}` / `null`) while the real `GET /v1/stac/search` + `GET /v1/collections/:id` routes exist and `contracts/stac-search-port.md` declares the port — the designed STAC coupling was never wired. | **GAP — fixed** |
| The P4 MFA session gate (backend + tests, migration 16) had **no client namespace and no UI**: an MFA-enabled account could not enrol, and a gated login landed in a console whose every query 403s. | **GAP — fixed** |
| Client `resources.transition(type, …)` accepted any resource type while the server registers transitions only for `cropCycles` and `projects` — a silent 404 surface. | **GAP — fixed** (typed union + fail-fast guard) |
| `GET /v1/auth/mfa/*`, MFA UI, `GET /v1/runs`, datasets `revisions`, STAC, EDI `POST /v1/edi/imports` appeared as unwrapped server routes. | mfa/stac fixed; the rest are governance/ops or CLI-bridge surfaces kept by design (EDI import creation stays `edi.acquire_cli`-facing; `GET /v1/runs` is superseded by the generic resources surface and `/v1/hydroma/runs`) — recorded, not hidden. |
| Security phase board: S10 (`PLANNED`, F-07 "SQLite without backup") was the one remaining phase closable purely in-repo. | **First slice shipped** (backup; encryption stays open, owner-gated) |

## 2. What this wave implemented

### 2.1 MFA end-to-end (NOJIN SHIELD S5 second slice)

- `packages/api-client`: `auth.mfa.{status,enroll,confirm,challenge,disable}` with typed
  results; `AuthResult.mfaRequired` typed; types exported from the package index.
- `packages/auth-client`: `RealSessionValue` gains `mfaPending` +
  `completeMfaChallenge({code|recoveryCode})`. Login with `mfaRequired` keeps the session
  cookie but surfaces the challenge view (TOTP input + optional recovery code + back-to-
  sign-in which logs out). `refresh()` detects a reloaded gated session via
  `mfa.status()` (`enabled && !sessionMfaPassed`) so the user never sees a console that
  403s everything.
- All five live AuthPanel hosts (public AuthPage, WorkspaceGate, admin Session, market
  SellerSignIn, tourism HostSignIn) plus the three archived legacy hosts pass the five
  new labels; the i18n catalogs gain 16 keys (12 `security.mfa*` + 4 `auth.mfa*`) in the
  13 real locales (hi/ko alias en, per the pre-existing convention), and the stale
  "requires the identity service (D-04)" claim in `twoFactorBody` is corrected everywhere.
- `/platform/security`: the demo two-factor card is replaced by the real flow —
  enrol (secret + otpauth URI, shown once) → confirm (10 recovery codes, shown once) →
  remaining-codes counter → disable with a valid code (server revokes every session; the
  page then logs the session provider out honestly). Sessions/security-events lists stay
  demo-labelled with their badge.

### 2.2 STAC port wired

- Client `stac.search`/`stac.collection` namespace added.
- `HttpStacSearchPort(transport)` now drives the real public routes through the shared
  transport: scalar params verbatim, arrays joined with the STAC comma convention,
  `TypeError` on an empty collection id (fail-closed). The old no-op stub behaviour is
  gone; the port test asserts exact paths and param passthrough.

### 2.3 Transition contract narrowed

- `api.resources.transition` is typed `(type: "cropCycles" | "projects", …)`;
  `useTransitionResource` rejects other types with an explicit
  `transition_not_supported` error instead of a 404. No server change (registration
  order and concrete routes untouched).

### 2.4 S10 first slice — verified backup gate

- `scripts/security/db-backup.mjs`: `VACUUM INTO` snapshot → `PRAGMA integrity_check`
  on the copy (a failing copy is deleted, never counted) → retention `--keep`
  (default 7) → DB path resolution mirrors `services/api` (`NOJIN_DB` env, else
  `databases/api/nojin.db`). `pnpm run security:backup` + wired into `test:arch`.
- Honesty: at-rest **encryption** remains open (F-07 second half, owner-gated
  infrastructure decision); nothing claims it.

## 3. What was deliberately NOT changed

- **Zero server changes** — every fix consumes surfaces the API already exposes.
- Payments/settlement, HCI activation, tourism booking: owner-gated by governance
  (D-15/D-24/D-25) — labels stay honest.
- Datasets/EDI backend↔UI surfaces from the 2026-12-02/03 waves are intact; the
  dataset `revisions` endpoints remain client-unwrapped (recorded as prepared surface,
  no fake UI built around them).
- pnpm-lock duplication anomaly: still owner maintenance-window work (recorded in
  NS-M-002), untouched here.

## 4. Verification (local, 2026-12-02, Node 24.22.3 / pnpm 12.18.0 / Python 3.12)

- `pnpm run typecheck` — green (including archived legacy hosts).
- `pnpm run lint` — 441 files, 0 warnings / 0 errors.
- `check:boundaries` — 609 files / 21 units OK. `check:arch` — 44 files OK.
- `test:arch` — **39 pass / 0 fail** (incl. 5 new backup tests).
- `check:tokens` — 747 files OK. `check:apps` — OK.
- `pnpm run test` — **91 files / 595 tests pass** (includes the i18n catalog-parity guard
  with the new keys).
- `pnpm run test:api` — **210 pass / 0 fail / 4 skipped** (pre-existing opt-in skips).
- `build:all` + `check:bundle` — OK.
- `pytest engines/hydroma/tests` — **1548 passed**; `pytest engines/ai-workforce/tests` —
  **99 passed** (engines untouched).
- Route↔client audit script output recorded in the wave preparation (153 server routes /
  132 client paths → 0 broken client refs after this wave).

## 5. Remaining owner actions (deferred to the final stage, unchanged)

1. P1 — apply `docs/workflows/verify.yml.proposed` onto `.github/workflows/verify.yml`
   (verbatim; blob `57c8eb4c…`) after granting the integration the `workflows`
   permission (or copy the file manually). Seven 403 confirmations recorded.
2. P3 — branch protection ruleset for `main` per the runbook.
3. P6 — infrastructure documentation (U-01/U-06) and the lockfile re-generation window.
4. S5 `NOJIN_MFA_ENFORCEMENT=required` — now safe to consider BEFORE deployment because
   the enrollment/challenge UI exists; the switch itself stays the owner's decision.

## 6. Delivery status (honest)

- **Delivered in this push:** §2.4 (S10 verified backup gate incl. the
  `package.json` wiring), the program board NS-M-004 row and this report.
- **Committed locally, verified green, delivered by the immediate follow-up
  push (session tool budget):** §2.1 (MFA end-to-end product loop incl. i18n),
  §2.2 (STAC port wiring), §2.3 (transition contract narrowing) and the
  CHANGELOG wave entry — committed locally on `main` (`8bef3f5`, `434e6cb`,
  `acfcec1`, `fb99ca8`) and verified by §4. Until that push the remote tree
  does not contain them and no MFA/STAC UI capability is claimed as shipped.
