# Report — platform wiring wave: Territory Registry UI + MRV workspace

**Date:** 2026-11-30 (UTC)
**Branch:** `program/territory-mrv-ui-r1` over main `768085d8`
**Authorization:** owner directive — study the whole repository and fully implement the
master-blueprint program in it, creating and updating code files with utmost care (the same
directive recorded by the 2026-11-29 witness and model-id-alias waves).

## 1. What this wave delivers

This wave closes the first two open items recorded in
`docs/reports/2026-11-29-model-id-alias-wave-report.md` §4 ("Platform module wiring to
`/v1/territories` and `/v1/mrv/*`"). Both registry subsystems shipped by ADR-0014 on the
backend had NO frontend surface: `/platform/mrv` rendered the generic
`ResourceListPage type="sites"`, and the territory page still used the legacy generic
resources route. Both are now wired end-to-end through the legal coupling chain
(UI → `packages/api-client` → `/v1/territories` · `/v1/mrv/*` → SQLite) with zero backend
changes.

### 1.1 Territory Registry UI (`/platform/territories`)

The module now speaks to the ADR-0014 registry instead of `/v1/resources/landscapes`:

- typed records (farm, pasture, watershed, village_area, protected_area,
  restoration_area, community, other) with localized type labels;
- unique org-scoped code, immutable after creation (disabled input on edit),
  validated client-side with the same pattern the API enforces;
- hierarchy via a parent-territory select (self-excluded; the cycle guard stays
  a backend responsibility and is exercised by `services/api/tests/territories.test.mjs`);
- optional GeoJSON geometry (Point/Polygon/MultiPolygon) validated client-side,
  submitted verbatim — no spatial inference;
- archive/restore instead of delete (the registry keeps provenance; the status
  gate lives in the backend `PATCH /v1/territories/:id`);
- honesty disclosure: the registry is structural; full GIS spatial analysis is
  NOT implemented and NOT claimed (blueprint §19 incremental-GIS rule).

### 1.2 MRV workspace (`/platform/mrv`)

A new five-tab module wiring the full §20–21 chain:

| Tab | Surface | Gates honored |
|---|---|---|
| Indicators | create (code/name/unit/method/source/measurementPeriod), archive | §21.2 completeness + immutable unit (disclosed in the form hint) |
| Baselines | create (title/asOf/territory/notes) | §21.1 |
| Monitoring plans | create (indicator/frequency/startDate/endDate), draft→active→closed | server-enforced transitions surfaced with server messages |
| Evidence | create (indicator/plan/kind/collectedAt/sourceRef/location/quality) | §21.3 kinds enum |
| Reports | create draft → add values → issue → verify | values must cite same-indicator evidence with matching unit; issue gate errors surfaced verbatim; §21.4 independence refusal surfaced verbatim; verification trail visible |

The page-level honesty note states in fa/en/ar: the chain is enforced in code,
every value must cite evidence, verification must be independent — and this
subsystem produces NO tradeable carbon credit and no scientifically validated
model exists (blueprint §21.5, AGENTS.md honesty rules).

### 1.3 Contract layer

`packages/api-client` gained `territories` + `mrv` namespaces and typed payloads
(re-exported from the package index). `apps/platform/src/services/hooks.ts` gained
17 hooks with org-scoped query keys and mutation-only invalidation, matching the
established query-layer policy (GET-only retries, no demo fallback).

## 2. Files changed

| File | Change |
|---|---|
| `packages/api-client/src/client.ts` | +211 lines — the two namespaces and 15 types |
| `packages/api-client/src/index.ts` | re-exports the new types |
| `apps/platform/src/services/hooks.ts` | +17 hooks (territories ×4, MRV ×13) |
| `apps/platform/src/sections/territory/TerritoriesModule.tsx` | rewritten onto `/v1/territories` |
| `apps/platform/src/sections/science/MrvModule.tsx` | new — the MRV workspace |
| `apps/platform/src/app/router.tsx` | `/platform/mrv` → `MrvModule` (lazy) |
| `apps/platform/src/services/capabilities.ts` | M01/M15 entries updated to the real API |
| `apps/platform/tests/unit/services/harness.tsx` | the two namespaces on the fake client |
| `apps/platform/tests/unit/services/TerritoriesModule.test.tsx` | rewritten (6 tests) |
| `apps/platform/tests/unit/services/MrvModule.test.tsx` | new (6 tests) |
| `apps/platform/tests/territories.spec.ts` | rewritten e2e (register/edit/archive/restore + disclosure) |
| `apps/platform/tests/mrv.spec.ts` | new e2e (3 tests incl. the full report chain) |
| `CHANGELOG.md`, `docs/blueprint/GOALS-STATUS-MATRIX.md` | this wave's records |

## 3. Evidence (local run, 2026-11-30, on main `768085d8`, Node 24.22.3 / Python 3.12.16)

| Command | Result |
|---|---|
| `pnpm run verify` | full chain green — typecheck, lint (0 warnings), boundaries (608 files / 21 units), architecture guardrails (38 files), guardrail tests 14/14, tokens (736 files), apps manifest, unit **589/589**, API **166 pass / 0 fail / 4 skipped**, build all, bundle budget OK (initial 771 KB / 900 KB) |
| `pnpm exec playwright test` (territories + mrv specs, real API on port 8000 + unified dev server on 5181) | **5 passed / 0 failed** — includes the full MRV report chain with the independence-gate refusal surfacing verbatim |
| Backend | untouched — `git diff --stat services/` is empty; engine untouched |

## 4. What remains (owner-gated or next waves)

- Apply `docs/workflows/verify.yml.proposed` to `.github/workflows/verify.yml`
  (owner action — `workflows` permission; three recorded 403s).
- Mapping shape vs worker contract reconciliation (witness report §3 — owner
  decision for `contracts/` stabilization).
- Real owner data (کشت و صنعت دشت امید نارون) to make MRV/territory rows real.
- EDI opt-in source integration; ai-workforce execution-plane activation
  (requires an owner decision and a new ADR).
- Baseline `items` entry UI (this wave creates baselines without items — the
  API supports up to 100 items; a structured items editor is a follow-up).