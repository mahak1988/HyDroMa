# Report — wave 2026-12-02: EDI connected to a REAL source + the DON-ESTATE sample restoration project + platform unification

**Date:** 2026-12-02 (UTC) · **Prepared on:** `main` (direct main work — no feature branch, per the owner's standing directive)
**Authorization:** owner directive 2026-12-02 — «موج بعدی را (مثلاً اتصال EDI به منبع واقعی یا ثبت پروژه احیایی نمونه روی DON-ESTATE) و باید بک اند و دیتابیس و دیتاها کامل شوند. و باید بک اند و فرانت اند کاملا متصل شوند و در همین راستا به دیتابیس و دیتاها نیز متصل شوند و پروژه یکپارچه شود»

## 1. What this wave delivers

### 1.1 EDI connected to a REAL source (`services/edi`)

- **`edi/sources/open_meteo.py`** — the first real-source adapter: daily aggregates from the **Open-Meteo Historical Weather API** (`https://archive-api.open-meteo.com/v1/archive`, ERA5/ERA5-Land reanalysis, ECMWF/Copernicus — free, no API key, HTTPS-only, CC BY 4.0 with attribution recorded per batch). Provider daily rows map **1:1** into canonical v1 records — `air_temperature` (daily mean), `precipitation` (daily sum), `relative_humidity` (daily mean), `solar_radiation` (daily sum), all `P1D`, UTC, no aggregation/interpolation/timezone conversion of its own.
- **Honest exclusions** recorded in every batch: `temperature_2m_max`/`min` (no catalogue parameters — we do not invent them) and `wind_speed_10m_mean` (the HyDroMA mapping requires wind at 2 m; ERA5 provides 10 m — awaiting owner anemometer data). Every record carries `quality_flag=unchecked` and `scientific_status=NOT_VALIDATED` with full provenance (source URL, raw sha256, adapter/transform versions, processing history).
- **`edi/sources/http_transport.py`** — stdlib-only HTTPS transport; urllib's automatic redirect following is disabled and replaced by a bounded follower that re-validates **every hop** through the SSRF-safe `SecurityPolicy` (HTTPS-only, domain allowlist, resolved-IP checks, size cap, content-type allowlist).
- **`edi/acquire_cli.py`** — the pipeline: `SecurityPolicy.check_live_acquisition_gate()` (four honesty gates — live opt-in, security tests, provider authorization, owner approval — env flags, all default OFF) → gate-checked fetch → canonical batch → atomic artefact (`write_batch`) → optional `post_batch_to_api` (`POST /v1/edi/imports`; session login via `EDI_API_EMAIL`/`EDI_API_PASSWORD`, never printed or stored).
- **Offline tests:** `tests/sources/test_open_meteo.py` — 9 suites with a fake transport proving the registry-valid free/no-key descriptor, the closed gate by default, the policy-validated URL, `edi.contracts.canonical.validate_record` passing on every record, explicit exclusion reasons, loud provider errors, atomic/idempotent artefacts, and the API-ingest payload/cookie shape.

### 1.2 The EDI → API unit-alias gap closed (`services/api/src/domains/edi.mjs`)

A contract-valid EDI record for `relative_humidity` carries unit `%`, but the environmental catalogue spells the same scale `percent` — the bridge rejected such records on spelling alone. The bridge now applies an **explicit, deterministic, value-preserving alias map** (`%`→`percent`, `m/s`→`m_per_s`, `MJ/m2/day`→`MJ_per_m2_day`, `m3/m3`→`m3_per_m3`, `mm/day`→`mm` for P1D daily rows, `%vol`→`percent`, `km/h`→`km_per_h`, `hPa`/`mb`/`kPa`/`K`/`degC`/`mm` identity). Values pass through untouched; a unit outside both vocabularies is still rejected with `unsupported_unit`. New test suite in `edi-bridge.test.mjs` posts the exact Open-Meteo shapes (5/5 imported, catalogue units stored) and an unknown-unit refusal.

### 1.3 The DON-ESTATE sample restoration project (`services/api/scripts/seed-don-sample.mjs`)

Registers **one** `kind: "restoration"` project on the real `DON-ESTATE` registry territory of «کشت و صنعت دشت امید نارون» — `sampleCode: "DON-RESTORE-SAMPLE-001"`, `data_kind: "sample"`, full directive provenance (real / sample / synthetic never mixed). **Honesty by construction:** `areaHa` null, `geometry_status: "awaiting_owner_survey_data"`, restoration targets `unknown`, **zero MRV rows created** — the ADR-0014 gates stay closed **on purpose**. Idempotent, credential-free (attaches to `seed-owner.mjs` rows; refuses `DON_SAMPLE_MISSING_TENANT/TERRITORY/OWNER` otherwise; never clobbers owner edits). `don-sample.test.mjs` exercises the REAL API: `planned → active` answers `409 baseline_required (gate: restoration.baseline)`; after a baseline the gate opens; `→ completed` answers `409 evaluation_report_required (gate: restoration.evaluation)`.

### 1.4 Frontend ⇄ backend ⇄ database unification for the new data path

`packages/api-client` gains `edi.listImports()` + `EdiImportSummary` (exported from the index); the platform gains the `useEdiImports()` hook (`services/edi.ts`) and `EnvDataModule` renders the **EDI canonical-import history** (dataset@version, source + type, contract version, imported/rejected/duplicates, rejected-reason breakdown) with an explicit NOT_VALIDATED notice — trilingual fa/en/ar. Result: **real source → EDI canonical v1 → API import → SQLite → Dataset Builder → platform UI** is one connected, inspectable chain.

## 2. Verified end-to-end run (live, 2026-12-02)

Scratch DB (`/tmp/e2e`, never committed). The estate's coordinates remain owner-supplied; the run used a generic Khuzestan test point purely as a pipeline parameter — no geometry is written to any territory.

| Step | Result |
|---|---|
| `seed-owner.mjs` | real org + owner account + `DON-ESTATE` created (geometry awaiting survey data) |
| `seed-don-sample.mjs` | sample restoration project created (status `planned`, gates closed) |
| `python -m edi.acquire_cli --lat 31.5 --lon 48.75 --start 2026-02-01 --end 2026-02-07 --post-to http://127.0.0.1:8000` (four gate flags set) | **28 canonical v1 records** from the live Open-Meteo archive; exclusions recorded; atomic batch artefact |
| `POST /v1/edi/imports` | **imported=28, rejected=0, duplicates=0** |
| `GET /v1/edi/imports` | batch listed with dataset/source/contract/provenance (raw sha256, source URL) |
| `GET /v1/env/observations?parameter=precipitation` | 7 real ERA5 rows (`source: edi:OPEN_METEO_ARCHIVE_ERA5_LAND`, `quality: UNREVIEWED`, incl. a real 27.1 mm rainfall event on 2026-02-07) |
| `POST /v1/datasets/assemble` (4 parameters) | **`READY_FOR_MAPPING`, coverage 1.0**, `provenance.sources: ["edi:OPEN_METEO_ARCHIVE_ERA5_LAND"]`, `scientificStatus: NOT_VALIDATED` — the EDI → Dataset Builder link runs on real data |
| Gate default check | CLI without env flags → `SECURITY_POLICY_VIOLATION: live acquisition is disabled` (refused before any connection) |
| `pnpm run verify` | **green end-to-end** (typecheck, lint 0/0, boundaries, arch guardrails + tests, tokens, apps, unit, API suite, build, bundle budget) |
| API suite | **186 tests — 182 pass / 0 fail / 4 skipped** (baseline 177+4) |
| `pytest` (services/edi) | **67 passed / 1 skipped** (pre-existing Parquet skip) |

## 3. What must still NOT be claimed

The ERA5 rows are **real data with `quality_flag=unchecked`** — no QC, calibration or scientific validation is claimed (`NOT_VALIDATED` until the owner promotes via the `lab/` ladder). The sample restoration project is **sample data clearly labeled as such** — no measured values, no MRV rows; real indicators/baselines/evidence/reports remain the owner's actions via `/platform/mrv` or `POST /v1/mrv/*`. No estate geometry, no marketplace/tourism real data, no payments, no AI execution-plane activation, no PostgreSQL migration — all owner-gated per `GOALS-STATUS-MATRIX.md` v9.

## 4. Runbook for the owner (repeatable real ingest)

```bash
# 1 — once per deployment: the real tenant (credentials stay in your shell)
export NOJIN_OWNER_EMAIL="you@dasht-omid-naroon.example"
export NOJIN_OWNER_PASSWORD="<at least 10 characters>"
node services/api/scripts/seed-owner.mjs
node services/api/scripts/seed-don-sample.mjs      # the sample restoration project

# 2 — start the API, then ingest REAL daily reanalysis rows for any point/period:
export EDI_LIVE_ACQUISITION=1 EDI_SECURITY_TESTS_PASSED=1 \
       EDI_PROVIDER_AUTHORIZED=1 EDI_OWNER_APPROVAL=1 \
       EDI_ALLOWED_DOMAINS="archive-api.open-meteo.com" \
       EDI_API_EMAIL="$NOJIN_OWNER_EMAIL" EDI_API_PASSWORD="$NOJIN_OWNER_PASSWORD"
python -m edi.acquire_cli \
  --lat <estate latitude> --lon <estate longitude> \
  --start <YYYY-MM-DD> --end <YYYY-MM-DD> \
  --data-dir data/edi-batches \
  --post-to http://127.0.0.1:8000
# → the batch appears in /platform/agriculture → Environmental data → "EDI canonical imports"
#   and feeds /v1/datasets/assemble directly.
```

## 5. What remains (owner-gated or later waves)

Estate survey data (coordinates/geometry for `DON-ESTATE` via `PATCH /v1/territories/<id>`) — until then the adapter's `--lat/--lon` is a run parameter, never estate truth. Real MRV measurements by the owner; marketplace/tourism real data and payments (owner decision; forbidden now); scientific validation ladder promotion; AI execution-plane activation (ADR); PostgreSQL migration; scale testing — unchanged, per `GOALS-STATUS-MATRIX.md` v9.

**END OF WAVE REPORT.**
