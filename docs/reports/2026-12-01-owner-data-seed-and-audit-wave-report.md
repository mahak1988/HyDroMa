# Report — owner real-data seed wave: the real tenant (کشت و صنعت دشت امید نارون) + blueprint implementation audit

**Date:** 2026-12-01 (UTC)
**Prepared on:** `main` over `ea49c277` (direct main work — no feature branch, per the owner's standing directive)
**Authorization:** owner directive 2026-12-01 — "وارد کردن داده‌های واقعی مالک (کشت و صنعت دشت امید نارون) تا رکوردهای MRV/سرزمین واقعی شوند. باید کل برنامه ای که اعلام کردیم پیاده سازی شده باشد. و شکافی بین برنامه و وضع موجود در مخزن نباشد." (import the owner's real data so MRV/territory records become real; the announced program must be implemented with no gap between program and repository state) — together with the standing directive to continue on the `main` branch only and re-audit the program across all layers and files.

## 1. What this wave delivers

The 2026-12-01 baseline-items-editor wave report (§4) recorded **"Real owner data (کشت و صنعت دشت امید نارون) to make MRV/territory rows real"** as the next actionable item, and ADR-0014 (§Non-goals) had left "registering the first real territory/indicator for کشت و صنعت دشت امید نارون" as an owner action. This wave closes exactly that item — with an honest, idempotent, test-covered import of the **real owner tenant** — and attaches the requested layer-by-layer audit of the master-blueprint program (§2).

### 1.1 `services/api/scripts/seed-owner.mjs` — the owner real-data bootstrap

- **Registers the real organization** `کشت و صنعت دشت امید نارون` (slug `dasht-omid-naroon`, country `IR`, `kind: "business"` from the `OrganizationKind` vocabulary in `packages/domain-types/src/identity.ts`).
- **Registers the real estate territory** `DON-ESTATE` — «املاک کشت و صنعت دشت امید نارون», type `farm` — in the Territory Registry (`/v1/territories` surface, ADR-0014), carrying the §8.2 identity payload with `data_kind: "owner_real"` and full provenance (`source: owner_directive_2026-12-01`, the directive quote, blueprint refs §8/§3.2/§53).
- **Honesty by construction** (blueprint §3.2, §53 principles 6–7):
  - Geometry is **not guessed**: `geom` stays `null` and the payload records `geometry_status: "awaiting_owner_survey_data"`; water/soil/vegetation/climate/activity/economy are recorded as explicit `"unknown"` until the owner supplies them.
  - **No MRV indicator, baseline, evidence, plan or report is fabricated** — the seed asserts zero rows in `mrv_*` tables; measured values are registered by the owner through `/platform/mrv` or `POST /v1/mrv/*` (§21 chain).
  - No demo record is touched; nothing claims scientific validation, carbon value or any financial capability (AGENTS.md).
- **Idempotent and safe:** create-if-missing only — re-running is a no-op; owner edits made through the platform are never clobbered; an existing owner account's password is never overwritten; a slug collision with a different organization name is refused (`OWNER_SEED_ORG_CONFLICT`) instead of silently renamed.
- **Credentials never touch the repo:** `NOJIN_OWNER_EMAIL` / `NOJIN_OWNER_PASSWORD` (min 10 chars, same policy as `/v1/auth/register`) / optional `NOJIN_OWNER_NAME` are read from the environment; the script refuses to run without them (`OWNER_SEED_INVALID_INPUT`) and prints only a secret-free summary plus a runbook for the owner's next MRV steps.
- **Audit trail:** every mutation lands in `audit` (`owner.seed.owner_account`, `owner.seed.organization`, `owner.seed.membership`, `owner.seed.territory`, plus a per-run `owner.seed.run` summary).

Run: `npm run seed:owner -w @eco-nojin/api` (new `seed:owner` script in `services/api/package.json`).

### 1.2 The blueprint implementation audit (owner question: "آیا برنامه کامل پیاده سازی شده است یا خیر؟")

See §2 below; the canonical, per-goal status table with witnesses is
[`docs/blueprint/GOALS-STATUS-MATRIX.md`](../../blueprint/GOALS-STATUS-MATRIX.md) (this wave bumps it to **v8**).

## 2. Layer-by-layer audit: program vs. repository reality

Method: the master blueprint's section map (§8 territories, §10–11 agriculture/irrigation, §12–15 HyDroMA, §16–18 EDI, §19 GIS, §20–21 MRV, §22–23 economy/tourism, §24–27 community/EcoCoin/HIC, §28–30 AI, §31–35 architecture/data/API, §36–38 identity/governance, §39 security, §40–41 UX/i18n, §42–43 infrastructure, §44–48 products/projects/resources, §49–50 roadmap, §57–58 priorities/vertical slices) was checked against actual files, not against prose claims. Verdicts below cite the files opened during this audit.

| # | Layer (program section) | Witness files verified this audit | Verdict vs. program |
|---|---|---|---|
| 1 | Philosophy, goals G01–G16, four-state capability model (§1–7, §49–52, §64–69) | `docs/blueprint/ECO-NOJIN-MASTER-BLUEPRINT-v1.0.md`, `GOALS-STATUS-MATRIX.md` (v7→v8), `ROADMAP-ALIGNMENT.md`, `docs/adr/ADR-0001…0014` | **Implemented as documentation + governance**; every claim is status-tagged with witnesses |
| 2 | Experience layer / unified SPA (§40, §44) | `apps/platform/src/sections/` — agriculture, communities, territory, projects, science, rewards, market, tourism, api-pages, landscape (all present on disk); router/manifest; PWA basics | **Implemented** (ADR-0010 unified SPA); marketplace/tourism pages remain demo-data pages, honestly labeled |
| 3 | Territory Registry (§8, Vertical Slice 3) | `services/api/src/domains/territories.mjs` (typed registry, codes, hierarchy + cycle guard, GeoJSON check, §8.2 `data` payload), `apps/platform/src/sections/territory/TerritoriesModule.tsx`, `services/api/tests/territories.test.mjs` | **Implemented end-to-end**; **real owner territory registered by this wave** (`DON-ESTATE`, geometry honestly pending) |
| 4 | MRV (§20–21, Vertical Slice 6) | `services/api/src/domains/mrv.mjs` (indicators/baselines/plans/evidence/reports/verifications + §21.1–21.4 gates), `apps/platform/src/sections/science/MrvModule.tsx` (five tabs + §21.1 items editor), `services/api/tests/mrv.test.mjs`, ADR-0014 | **Implemented end-to-end**; chain runs UI→api-client→SQLite with issue/verification gates; **no real indicator/evidence values yet — the owner's next step** (runbook in §4) |
| 5 | Agriculture & irrigation (§10–11, Slices 1–2) | `apps/platform/src/sections/agriculture/` (farms, crop cycles, tasks, observations, irrigation, readiness, intelligence), `services/api/src/domains/agri.mjs`, `irrigation.mjs`, `soil.mjs`, `datasets.mjs` + their test suites | **Implemented (partial by design)**; full engine coupling via EngineGateway continues per roadmap |
| 6 | HyDroMA scientific engine (§12–15) | `engines/hydroma/hydroma/` — 80+ modules verified on disk (FAO-56/Hargreaves ET0, water balance, soil water + series, crop water/chain, irrigation, drought ×3, groundwater + spatial, watershed, soil physics/rosetta, carbon, GDD/crop growth/DSSAT, SDG, water footprint/productivity, remote sensing, exec worker, execution manifest, registry, provenance, units, connect) + offline regression suite | **Implemented (software-tested)**; scientific status of every model `NOT_VALIDATED` — exactly as the program demands until owner-approved validation (`lab/` evidence pipeline) |
| 7 | Engine isolation & gateway (§14.1) | `services/api/src/engine-gateway.mjs`, `engine-execution.mjs`, `engines/hydroma/hydroma/exec_worker.py`, `scripts/architecture-guardrails.mjs` (R1–R3) | **Implemented**; frontend reaches science only via `packages/scientific`; engines never import services |
| 8 | EDI (§16–18) | `services/edi/` (contracts v1, provenance, quality, storage), `services/api/src/domains/edi.mjs` + migration `13_edi_ingest` (2026-11-30 wave), `env-sources` catalog, `engines/hydroma/hydroma/free_sources.py` | **Implemented (early, opt-in sources)**; live third-party acquisition remains opt-in by design |
| 9 | GIS (§19) | `packages/spatial/adapters/map-adapter.ts`, `contracts/map-adapter.md`, `stac-search-port.md`, MapLibre wiring in platform | **Implemented (2D)**; the program's own caveat (2D map ≠ full GIS/raster/3D) is honored and stated in the matrix |
| 10 | Identity, organizations, RBAC, tenancy (§36–37) | `services/api/src/domains/identity.mjs` (register/login/invites/roles), 5-role `ROLE_RANK`, tenant isolation tests (`tenant-isolation`, `security`), membership-scoped queries everywhere | **Implemented**; **the real owner tenant now exists as a seeded, audited organization** |
| 11 | Economy: marketplace/tourism (§22–23) | `apps/platform/src/sections/market/`, `tourism/`, `services/api/src/domains/economy.mjs`, catalog seed | **Implemented as surfaces with demo data** — the program itself orders demo/real separation and forbids payments at this stage (AGENTS.md); honestly labeled |
| 12 | Rewards, EcoCoin, HIC (§25–27) | `services/api/src/domains/economy.mjs` (ledger, four-eyes adjustments), `hic.mjs` (`GET /v1/hic/status` → INACTIVE), rewards/challenges platform sections | **Implemented (controlled, non-financial)**; HIC `INACTIVE`, no token/payments — as the program mandates |
| 13 | AI & agents (§28–30) | `engines/ai-workforce/ai_workforce/` governance layer (registry, fail-closed access table, hash-chained audit, policy) + 99 pytest; execution plane deliberately `NOT_ACTIVE` (ADR-0013) | **Implemented (governance layer only)** — activation requires owner decision + ADR, exactly per program §30 |
| 14 | Data architecture (§34) | `services/api/src/db.mjs` (13 additive migrations, org-scoped tables, immutable revisions/ledger, triggers), SQLite per program §34.1; PostgreSQL remains evidence-gated (§34.2) | **Implemented (SQLite path)** |
| 15 | i18n (§41) | `packages/i18n/src/catalogs/` — 15 locales verified on disk (ar, de, en, es, fa, fr, hi, id, it, ja, ko, pt, ru, tr, zh) with real copy; RTL from first screen | **Implemented (15 languages = the program's stated long-term target set)** |
| 16 | Security & audit (§39) | `auth.mjs` (scrypt, hashed sessions), rate-limit/cookie/cors/security/exec-worker-security suites, audit log on all mutations, `SECURITY.md` | **Implemented (foundations)**; independent full security audit still outstanding (matrix honesty row) |
| 17 | Infrastructure & CI (§42–43) | `.github/workflows/verify.yml` (core gates), `docs/workflows/verify.yml.proposed` (arch gates + ai-workforce job) | **Implemented (core)**; the proposed workflow-file update remains blocked by the integration's missing `workflows` permission — recorded owner action (4 refusals logged) |
| 18 | Owner real data (§3.2 principle 7, ADR-0014 non-goal) | — was the recorded gap → **this wave**: `services/api/scripts/seed-owner.mjs` + `services/api/tests/owner-seed.test.mjs` | **Closed by this wave** (org + estate territory real; MRV values await the owner's measurements) |

**Audit answer to "آیا برنامه کامل پیاده سازی شده است یا خیر؟":** the program is implemented across every layer it defines as *current-phase* work — platform, backend domains, MRV/Territory chain, engine, EDI, i18n, governance — with the four-state vocabulary keeping vision/design/implementation honestly separated. The remaining non-code items are exactly the ones the program itself reserves for the owner or for later phases: CI workflow-file application (`workflows` permission), real MRV measurement values, estate geometry, marketplace/tourism real data + payments (forbidden now), scientific validation (`lab/` ladder), AI execution-plane activation, PostgreSQL migration, scale testing. No hidden capability claims were found; the earlier documentation-vs-reality drift (ADR-0013/0014 subject) has not reappeared.

## 3. Files changed

| File | Change |
|---|---|
| `services/api/scripts/seed-owner.mjs` | **new** — owner real-data bootstrap (org + estate territory + owner account + audit, idempotent, env-credentials) |
| `services/api/tests/owner-seed.test.mjs` | **new** — 4 node:test suites (credential refusal, seeded rows + honesty unknowns + zero fabricated MRV, idempotency/owner-edit preservation, real-API tenancy + isolation) |
| `services/api/package.json` | `seed:owner` script added |
| `docs/blueprint/GOALS-STATUS-MATRIX.md` | → v8: G01/G03/G10 gain the real-owner witnesses; honesty list updated; owner-seed suite added to the engineering-VERIFIED table |
| `CHANGELOG.md` | this wave's record |
| `docs/reports/2026-12-01-owner-data-seed-and-audit-wave-report.md` | this report |

## 4. Runbook for the owner (from real tenant to real MRV records)

```bash
# one-time import of the real tenant (credentials stay in your shell, never in git):
export NOJIN_OWNER_EMAIL="you@dasht-omid-naroon.example"
export NOJIN_OWNER_PASSWORD="<at least 10 characters>"
node services/api/scripts/seed-owner.mjs        # or: npm run seed:owner -w @eco-nojin/api
```

1. Log into the platform with those credentials — the workspace organization is «کشت و صنعت دشت امید نارون».
2. `/platform/mrv` → Indicators: register the real indicators you will actually measure (unit, method, source, measurement period — §21.2).
3. `/platform/mrv` → Baselines: register the DON-ESTATE baseline (items editor, §21.1) as of your survey date.
4. Record real evidence (field observations, sensor/satellite artifacts, §21.3), then draft → issue → independent verification (§21.4).
5. When the estate survey/GIS data is ready: `PATCH /v1/territories/<DON-ESTATE id>` with the GeoJSON geometry (the registry validates Point/Polygon/MultiPolygon structurally).
6. Optional: declare `kind: "restoration"` projects on the territory — the ADR-0014 gates (baseline before activation, issued report before completion) are already enforced.

## 5. Evidence (local run, 2026-12-01, main `ea49c277`, Node 24.22.3)

| Command | Result |
|---|---|
| `node --test services/api/tests/owner-seed.test.mjs` | **4 pass / 0 fail** (~0.3 s) |
| `node --test services/api/tests/*.test.mjs` | **181 tests — 177 pass / 0 fail / 4 skipped** (baseline 173+4; the 4 skips are the pre-existing opt-in engine-real/exec-worker suites) |
| CLI run 1 (fresh scratch DB) | org/account/membership/territory **created**; audit rows `owner.seed.*` present; secret-free output only |
| CLI run 2 (same scratch DB) | **idempotent** — everything "already present", owner edits and password untouched |
| CLI run 3 (no env) | **refused** (exit 1) with a clear message; no partial writes |
| `node` inspection of the scratch DB | organizations: the real org only; territories: `DON-ESTATE` type farm `geom=null`; memberships: role owner; audit trail complete |

## 6. What remains (owner-gated or later waves)

- Apply `docs/workflows/verify.yml.proposed` to `.github/workflows/verify.yml` (owner action; the integration's `workflows`-permission refusal is recorded four times).
- The owner registers real MRV indicators/baseline/evidence (§4 runbook) — the chain and the real tenant are ready; measured values cannot be invented by the agent by design.
- Estate geometry (survey data), marketplace/tourism real data, payments (forbidden until an owner decision), scientific validation ladder, AI execution-plane activation (needs ADR), PostgreSQL migration, scale testing — all owner-gated per the goals matrix.
