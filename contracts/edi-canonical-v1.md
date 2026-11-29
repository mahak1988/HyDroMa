# Contract: EDI Canonical Data v1 → Eco Nojin API ingest bridge

**Status:** IMPLEMENTED (consumer side) — this document records an implemented,
two-sided boundary, not a proposal.
**Producer:** `services/edi` (Environmental Data Infrastructure service, Python).
**Consumer:** `services/api` — `services/api/src/domains/edi.mjs` (`/v1/edi/imports`).
**Schema of record:** `services/edi/edi/schemas/canonical-data-v1.schema.json`
(JSON Schema draft 2020-12, `$id: https://ecojin.local/schemas/edi-canonical-data-v1.json`).
**Introduced:** roadmap priority 3 ("connect the EDI output to the Dataset
Builder"), wave 2026-11-30.

This is the ONLY legal coupling between the two services. Neither side imports
the other; `services/api` re-declares the structural subset of the schema it
enforces (see `validateCanonicalRecord` in the consumer), and this document is
the human-readable agreement both sides point at.

## 1. What crosses the boundary

`POST /v1/edi/imports` (session + write role required) accepts:

```json
{
  "records": [ { "...one canonical record...": true } ],
  "farmId": "optional farm context (validated, tenant-scoped)",
  "projectId": "optional project context (validated, tenant-scoped)"
}
```

- `records`: 1–500 EDI canonical-data-v1 records. Every record in one call MUST
  carry the same `dataset_id`, `dataset_version` and `source_id` — a batch is
  one dataset snapshot, so the dataset-level provenance stored by the API never
  lies about a mixed origin (`422 mixed_batch` otherwise).
- The full canonical record shape (every required field, enums, `sha256:…`
  id patterns, `provenance` object, `uncertainty` object, geometry, ISO-8601
  duration pattern for `temporal_resolution`) is validated structurally against
  the schema of record. Records that fail are **counted per reason code** and
  rejected — never coerced.

## 2. Consumer-side restrictions (honesty rules, blueprint §17)

The contract allows more than the API ingests. The consumer intentionally
accepts a subset and refuses the rest with explicit reason codes:

| Restriction | Reason code | Why |
|---|---|---|
| `temporal_resolution` must be `P1D` | `non_daily_resolution` | The Dataset Builder matches days exactly (`/v1/datasets/assemble`); this bridge performs no aggregation or interpolation. |
| `timestamp` must already be UTC (`Z`/`+00:00`) | `non_utc_timestamp` | No silent timezone conversion. |
| Only the 7 catalogue variables: `air_temperature`, `precipitation`, `relative_humidity`, `wind_speed`, `solar_radiation`, `soil_moisture`, `soil_temperature` | `unsupported_variable` | The API environmental catalogue (`env_parameters`) has no parameter for the other contract variables (`ndvi`, `evi`, `air_pressure`, `max/min_air_temperature`, `land_surface_temperature`, `evapotranspiration`); no parameter, no invention. |
| `unit` must be in the parameter's `allowed_units` (then canonicalised server-side, same path as every other import) | `unsupported_unit` | Single source of truth for units; no silent unit inference. |
| `value_encoding: "scalar"` only | `missing_value` / `asset_record` | `missing` carries no data; `asset`-backed rasters belong to EDI query/STAC, not the scalar observation store. |
| `quality_flag` in `unchecked`, `valid`, `suspect` | `quality_flag` | `invalid`/`missing` records are never imported as data. |
| `measurement_depth_m` (metres) → stored as `depth_mm × 1000` | `invalid_number` | Deterministic unit conversion, not inference. |

Quality mapping (never stronger than the record): `suspect` → `WARNING` (+ reason
`edi quality_flag=suspect`); `unchecked` → `UNREVIEWED` unless range findings
exist; `valid` → the shared range check decides (`VALID`/`WARNING`).

## 3. Provenance that lands in the API

Each stored observation carries `source = "edi:<source_id>"`,
`method = "edi:<source_type>"` and `instrument = source_product`, so dataset
assembly (`GET /v1/datasets/:id` → `provenance.sources`) names the real origin.
Every call also writes:

- one `env_imports` row (`source = "edi"`, `filename = "<dataset_id>@<dataset_version>"`), and
- one `edi_imports` row (migration v13): dataset identity, per-reason rejection
  counts, and the batch-level `provenance` object of the contract.

`GET /v1/edi/imports` returns the ingest history (tenant-scoped). The whole
path is audited (`edi.import`).

## 4. Versioning

- `contract_version` is part of every record and MUST be `"1.0.0"` today
  (`422 contract_version` otherwise).
- Schema evolution happens in `services/edi` with a new contract version; the
  consumer adopts a new version explicitly (new accepted value + mapping), never
  by silently widening the check.
