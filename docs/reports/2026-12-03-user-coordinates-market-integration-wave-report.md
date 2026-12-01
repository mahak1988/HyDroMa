# Wave report — 2026-12-03 — user-provided coordinates, marketplace store completion and full-stack integration

**Status:** implemented and tested on `main` (no new branch).
**Owner directives covered (2026-12-03 message):**

1. «در زمینه ثبت مختصات باید توسط کاربران ثبت شود. مالک پلتفرم یعنی شرکت نارون فقط مالک پلتفرم است. و هر مختصات واقعی باید توسط کاربر ارائه شود.» — coordinates must be registered by users; Naroon is only the platform owner; every real coordinate is user-provided.
2. «بررسی کنید آیا بک اند فروشگاه و بازارگاه و سایر فایل هایی که در apps ایجاد شده اند تکمیل شدند و آیا فرانت اند و بک اند اتصال کامل و یکپارچگی کامل دارند؟ حسابداری و مالی و hci و...» — audit whether the store/marketplace backends and the other apps files are complete, and whether frontend and backend are fully connected (accounting, finance, HCI, ...).
3. «فایل های README.md در ریشه پروژه را بروز رسانی کنید و لایسنس را نیز بروزرسانی کنید» — update the root README and the license.
4. «تحقیق کنید که کداک ویژگی ها باید به پروژه اضافه شوند یا شکاف های علمی یا فناوری پروژه در کدام بخش ها است و برطرف کنید» — research missing features / scientific-technical gaps and fix them.

---

## 1. Layer-by-layer audit findings (before this wave)

| Layer | Finding | Verdict |
|---|---|---|
| `services/api/src/domains/economy.mjs` + `eco_coin_adjustment_requests` (schema Phase 3.65) | The four-eyes adjustment table existed and `packages/api-client` already published `requestAdjustment`/`approveAdjustmentRequest`/`rejectAdjustmentRequest`/`executeAdjustmentRequest` targeting `/v1/ecocoin/adjustment-requests`, and `apps/platform` RewardsModule called those hooks — but **no server routes existed** (every call 404'd). Accounting backend was incomplete. | **GAP — fixed in this wave** |
| `services/api/src/domains/catalog.mjs` | Sellers had a read endpoint only — no way to register a store (`POST` missing), so `MarketSession.isRegisteredSeller` could never become true through the API; products had `POST` only — seller-dashboard stock/price edits were local-only and never persisted; no product filters for the catalog/dashboard. | **GAP — fixed in this wave** |
| `services/api/src/domains/territories.mjs` | Geometry was stored without provenance. Nothing enforced or recorded *who* provided coordinates — required by the new owner rule (coordinates are user-provided; the platform never supplies them). | **GAP — fixed in this wave** |
| `apps/platform/src/sections/market/hooks/api/catalog.ts` + `SellerDashboardPage` | The seller workspace read static fixtures (`PRODUCTS`/`SELLERS` from `data/catalog.ts`) and mutated local state only — the frontend↔backend loop was open on the seller side. The public catalog staying content-backed is the documented hybrid (apps.json v2 `dataMode`), not a defect. | **GAP (seller side) — fixed** |
| `services/api/src/domains/hic.mjs` + `GET /v1/hic/status` | Read-only, deliberately `INACTIVE` with `governanceStatus: OWNER_DECISION_REQUIRED` (D-15/D-24/D-25/D-14 pending). No issuance/transfer/conversion possible. | **By governance — no change** (HCI remains inactive until the owner activates it) |
| Finance (invoices/payments/tax/settlement) | Intentionally absent everywhere; checkout is explicitly labelled demo (`market.paymentNotEnabled`), settlement shows `settlementNotConnected`. Owner-gated (master blueprint §12.4, D-15). | **By governance — no change** |
| `seed-owner.mjs` / `seed-don-sample.mjs` | Already comply with the coordinates rule: geometry stays `null` / `awaiting_owner_survey_data`; only owner-supplied facts are written. | **Compliant — verified** |

## 2. What this wave implemented

### 2.1 Coordinates are user-provided — enforced, recorded, audited

- **Migration 14 `territories_geometry_provenance`** (`services/api/src/db.mjs`): adds
  `geom_source TEXT NOT NULL DEFAULT 'none'` (CHECK-constrained to `'none' | 'user_provided'` —
  no platform-provided state exists), `geom_provided_by` (FK to users) and `geom_provided_at`;
  backfills existing rows honestly (geometry written through the API was written by users).
- **`territories.mjs`**: create/update with geometry now records the submitting user and time;
  clearing geometry clears the provenance; `territoryView` exposes `geomProvenance`;
  audit details carry `geomSource`/`geomProvidedBy`.
- **`packages/api-client`**: `Territory.geomProvenance` typed.
- **`TerritoriesModule.tsx`**: new Coordinates column (`User-provided` / `Awaiting user data`)
  and the platform-owner rule note in fa/en/ar.
- Evidence: `services/api/tests/territories.test.mjs` — "coordinates provenance" suite.

### 2.2 Marketplace store backend completed (user-registered sellers, persisted products)

- `POST /v1/catalog/sellers` — a user registers a store for their organization; slug derived
  from the name with collision handling; verification starts `'pending'` (never self-verified).
- `PATCH /v1/catalog/sellers/:id` — profile fields only (name/kind/region/summary).
- `PATCH /v1/catalog/products/:id` — persists stock/price/name/unit/currency/seller/category
  with validation and audit (`product.update`).
- `GET /v1/catalog/products` — now serves `sellerId`, `categoryId` and `q` filters;
  product create validates seller/category belong to the organization.
- `packages/api-client`: `catalog.createSeller`, `catalog.updateSeller`, `catalog.updateProduct`;
  `ListQuery` gained `sellerId`/`categoryId`/`q` (serialised by `toQuery`).
- Evidence: `services/api/tests/catalog.test.mjs` (registration, RBAC, tenant isolation,
  persistence, filters, validation).

### 2.3 Four-eyes EcoCoin adjustments — the accounting gap closed

Registered the designed-but-missing routes in `economy.mjs`, matching the published contract:

- `POST /v1/ecocoin/adjustment-requests` (write role requests; fields frozen at request time),
- `GET /v1/ecocoin/adjustment-requests`,
- `POST .../:id/approve` / `POST .../:id/reject` (owner/admin **and never the requester** —
  four-eyes; status `requested → approved|rejected`),
- `POST .../:id/execute` (owner/admin; writes the ledger entry with deterministic reference
  `adjustment-exec:<id>`, idempotent replay returns `duplicate: true`).

Evidence: `services/api/tests/ecocoin-adjustment-requests.test.mjs` — request → approve →
execute → replay, reject path, debit execution, RBAC, tenant isolation, balance reconstruction.

### 2.4 Frontend ↔ backend loop closed on the seller side

- `market/hooks/api/catalog.ts`: API-backed hooks `useApiSellers`, `useApiProducts`,
  `useRegisterSeller`, `useUpdateApiProduct` (real TanStack Query reads/mutations with
  invalidation; sparse API shapes — no fixture fields invented).
- `SellerDashboardPage.tsx`: sellers/products now read from the real API; ±stock adjustments
  persist via `PATCH /v1/catalog/products/:id`; explicit live-data note (fa/en/ar); orders and
  finance panels stay demo-labelled (payments owner-gated).
- `StoresPage.tsx`: "Register your store" dialog (POST /v1/catalog/sellers) with the
  user-registered-sellers rule note; guests see a sign-in hint.

## 3. Scientific / technical gap research (requested) — what remains, deliberately

1. **Payments/settlement/invoicing** — absent by governance (owner gates D-15/D-24/D-25). The
   marketplace runs listing-level until the owner activates finance. Not fabricated.
2. **HCI** — inactive by governance; the status endpoint is honest and audited.
3. **GIS spatial analysis** — the Territory Registry is intentionally a registry, not a GIS;
   geometry is validated GeoJSON only. Map tiles/geometry tooling remain owner-gated (Wave 1
   upstream items, e.g. maplibre, titiler — none merged so far, per plan).
4. **Scientific models** — all HyDroMA models remain `NOT_VALIDATED`; the validation ladder
   (`lab/`) is the path; no scientific claim is made by this wave.
5. **Tourism booking backend** — still pending (labels stay honest).
6. **Suggested next features (owner-gated):** seller verification workflow (admin decision on
   `verification`), product archive/withdraw status, category-aware catalog UI backed by
   `GET /v1/catalog/categories`, and a buyer-order ledger once finance is authorised.

## 4. Verification (all run locally on the wave tree)

- `node --test services/api/tests/*.test.mjs` — **0 failures across all 42 files**
  (incl. new `catalog`, `ecocoin-adjustment-requests`, extended `territories`, updated
  `runs` migration list 1–14).
- `pnpm run typecheck` — clean across the workspace.
- `pnpm run lint` (oxlint, 441 files) — 0 warnings, 0 errors.
- `pnpm vitest run apps/platform/tests/unit` — 37 files / **177 tests pass**.
- `node scripts/check-boundaries.mjs`, `architecture-guardrails.mjs`, `app-manifest.mjs` — OK.
- `pnpm run build:all` — platform + brand build OK.
- E2E (playwright) expectations of the public catalog are untouched (hybrid preserved).
