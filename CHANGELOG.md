# Changelog

All notable changes to this repository are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/) from v1.0.0 onward
(the project is in `0.x` while capabilities are unverified).
Dates are UTC.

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