/**
 * EDI canonical-import bridge (blueprint §16–18 / roadmap priority 3).
 * Real service + SQLite. Proves the EDI → Dataset Builder link: canonical
 * records import as honest, unit-canonicalised environmental observations
 * (with source/product provenance) and the Dataset Builder assembles them.
 * Run: node --test services/api/tests/edi-bridge.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";

const PASS = "correct-horse-battery";
const mk = async (t) => { const db = openDatabase(":memory:"); const s = createServer(createApp({ db })); t.after(() => { s.closeAllConnections(); s.close(); }); s.unref(); await new Promise((r) => s.listen(0, "127.0.0.1", r)); return `http://127.0.0.1:${s.address().port}`; };
async function call(b, p, { method = "GET", body, cookie, expect = 200 } = {}) {
  const r = await fetch(b + p, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  assert.equal(r.status, expect, `${method} ${p} -> ${r.status}: ${text.slice(0, 300)}`); return { json, headers: r.headers };
}
const ck = (h) => h.get("set-cookie").split(";")[0];
const bootstrap = async (b, e, o) => ck((await call(b, "/v1/auth/register", { method: "POST", body: { email: e, name: e, password: PASS, organizationName: o }, expect: 201 })).headers);

const PROVENANCE = {
  source_url: "https://example.org/era5-daily",
  raw_file: "era5_2026-05.nc",
  raw_sha256: `sha256:${"a".repeat(64)}`,
  retrieved_at: "2026-05-02T06:00:00Z",
  adapter_version: "connect-1.0.0",
  transform_version: "normalize-1.0.0",
  processing_history: ["download", "normalize"],
  dataset_version: "1.0.0",
  upstream_sources: [" ECMWF ERA5-Land"],
};
const baseRecord = (overrides = {}) => ({
  contract_version: "1.0.0",
  record_kind: "time_series_record",
  observation_id: `sha256:${"0123abcdef".repeat(4).slice(0, 32)}`,
  source_id: "era5",
  source_product: "ERA5-Land daily",
  source_type: "reanalysis",
  variable: "air_temperature",
  dataset_id: "era5-land-daily",
  dataset_version: "1.0.0",
  value_encoding: "scalar",
  value: 18.4,
  unit: "degC",
  timestamp: "2026-05-01T00:00:00Z",
  timezone: "UTC",
  hour_labeling: "unknown",
  hour_labeling_status: "NOT_APPLICABLE",
  hour_labeling_evidence: "daily aggregate",
  temporal_resolution: "P1D",
  temporal_basis: "daily_mean",
  spatial_resolution: "9km",
  geometry_crs: "EPSG:4326",
  geometry: null,
  grid: null,
  asset: null,
  spatial_support: { type: "grid_cell" },
  measurement_height_m: 2,
  measurement_depth_m: null,
  sensor_elevation_m: 1200,
  elevation_datum: "MSL",
  quality_flag: "valid",
  uncertainty: null,
  provenance: PROVENANCE,
  retrieved_at: "2026-05-02T06:00:00Z",
  valid_from: "2026-05-01T00:00:00Z",
  valid_to: null,
  stale: false,
  stale_since: null,
  alternate_of: null,
  selection_id: null,
  processing_version: "edi-1.0.0",
  scientific_status: "NOT_VALIDATED",
  ...overrides,
});
const patch = (record, i) => ({ ...record, observation_id: `sha256:${(record.observation_id.slice(7) + String(i)).slice(0, 32)}` });

test("edi bridge: canonical batch imports as honest observations and feeds the Dataset Builder", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi.local", "EDI Org");
  const batch = [
    baseRecord({ variable: "air_temperature", value: 18.4, unit: "degC", timestamp: "2026-05-01T00:00:00Z" }),
    patch(baseRecord({ variable: "air_temperature", value: 21.1, unit: "degC", timestamp: "2026-05-02T00:00:00Z" }), 2),
    patch(baseRecord({ variable: "precipitation", value: 6.5, unit: "mm", timestamp: "2026-05-02T00:00:00Z", temporal_basis: "daily_sum" }), 3),
    patch(baseRecord({ variable: "soil_moisture", value: 25, unit: "percent", timestamp: "2026-05-02T00:00:00Z", measurement_depth_m: 0.1 }), 4),
  ];
  const out = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: batch }, expect: 201 })).json.import;
  assert.equal(out.total, 4);
  assert.equal(out.imported, 4);
  assert.equal(out.rejected, 0);
  assert.equal(out.datasetId, "era5-land-daily");

  // Honest provenance on every stored observation: source=edi:<source_id>,
  // instrument=source_product, method=edi:<source_type>.
  const obs = (await call(base, "/v1/env/observations?parameter=air_temperature", { cookie: owner })).json.items;
  assert.equal(obs.length, 2);
  assert.equal(obs[0].source, "edi:era5");
  assert.equal(obs[0].instrument, "ERA5-Land daily");
  assert.equal(obs[0].method, "edi:reanalysis");
  assert.equal(obs[0].quality, "VALID");
  assert.equal(obs[0].canonicalUnit, "degC");

  // Unit canonicalisation across the bridge: percent → m3_per_m3.
  const soil = (await call(base, "/v1/env/observations?parameter=soil_moisture", { cookie: owner })).json.items;
  assert.equal(soil.length, 1);
  assert.equal(soil[0].canonicalUnit, "m3_per_m3");
  assert.ok(Math.abs(soil[0].canonicalValue - 0.25) < 1e-9);
  assert.equal(soil[0].depthMm, 100);

  // EDI → Dataset Builder: the assembled dataset carries the EDI sources.
  const ds = (await call(base, "/v1/datasets/assemble", { method: "POST", cookie: owner, body: { startDate: "2026-05-01", endDate: "2026-05-02", parameters: ["air_temperature", "precipitation"] }, expect: 201 })).json.dataset;
  assert.equal(ds.readiness, "READY_FOR_MAPPING");
  assert.equal(ds.coverage, 1);
  assert.deepEqual(ds.provenance.sources, ["edi:era5"]);
  assert.equal(ds.byParameter.air_temperature.length, 2);
  assert.equal(ds.byParameter.precipitation[0].value, 6.5);

  // Ingest registry keeps dataset-level provenance and an env-imports link.
  const list = (await call(base, "/v1/edi/imports", { cookie: owner })).json;
  assert.equal(list.total, 1);
  assert.equal(list.items[0].sourceProduct, "ERA5-Land daily");
  assert.equal(list.items[0].provenance.raw_file, "era5_2026-05.nc");
  const envImports = (await call(base, "/v1/env/imports", { cookie: owner })).json.items;
  assert.equal(envImports.length, 1);
  assert.equal(envImports[0].source, "edi");
  assert.equal(envImports[0].filename, "era5-land-daily@1.0.0");
});

test("edi bridge: dedupe is idempotent — a re-posted batch imports nothing new", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi2.local", "EDI Org 2");
  const batch = [baseRecord(), patch(baseRecord({ value: 21.1, timestamp: "2026-05-02T00:00:00Z" }), 2)];
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: batch }, expect: 201 });
  const again = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: batch }, expect: 201 })).json.import;
  assert.equal(again.imported, 0);
  assert.equal(again.duplicates, 2);
});

test("edi bridge: quality_flag maps explicitly, never stronger than the record", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi3.local", "EDI Org 3");
  const batch = [
    patch(baseRecord({ variable: "air_temperature", value: 18, timestamp: "2026-05-01T00:00:00Z", quality_flag: "suspect" }), 11),
    patch(baseRecord({ variable: "air_temperature", value: 19, timestamp: "2026-05-02T00:00:00Z", quality_flag: "unchecked" }), 12),
    patch(baseRecord({ variable: "air_temperature", value: 999, timestamp: "2026-05-03T00:00:00Z", quality_flag: "valid" }), 13),
    patch(baseRecord({ variable: "air_temperature", value: 21, timestamp: "2026-05-04T00:00:00Z", quality_flag: "unchecked" }), 14),
  ];
  const out = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: batch }, expect: 201 })).json.import;
  assert.equal(out.imported, 4);
  const obs = (await call(base, "/v1/env/observations?parameter=air_temperature", { cookie: owner })).json.items;
  const byTs = Object.fromEntries(obs.map((o) => [o.observedAt, o]));
  assert.equal(byTs["2026-05-01T00:00:00Z"].quality, "WARNING");
  assert.ok(byTs["2026-05-01T00:00:00Z"].qualityReasons.some((r) => r.includes("suspect")));
  assert.equal(byTs["2026-05-02T00:00:00Z"].quality, "UNREVIEWED");
  assert.equal(byTs["2026-05-03T00:00:00Z"].quality, "WARNING");
  assert.equal(byTs["2026-05-04T00:00:00Z"].quality, "UNREVIEWED");
  // The Dataset Builder surfaces the warnings instead of hiding them.
  const ds = (await call(base, "/v1/datasets/assemble", { method: "POST", cookie: owner, body: { startDate: "2026-05-01", endDate: "2026-05-04", parameters: ["air_temperature"] }, expect: 201 })).json.dataset;
  assert.equal(ds.readiness, "READY_WITH_WARNINGS");
  assert.ok(ds.warnings.length > 0);
});

test("edi bridge: contract violations are rejected per-record with explicit reasons", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi4.local", "EDI Org 4");
  const bad = [
    baseRecord({ contract_version: "0.9.0" }),
    patch(baseRecord({ variable: "ndvi" }), 2),
    patch(baseRecord({ temporal_resolution: "PT1H" }), 3),
    patch(baseRecord({ quality_flag: "invalid" }), 4),
    patch(baseRecord({ quality_flag: "missing" }), 5),
    patch(baseRecord({ value_encoding: "missing" }), 6),
    patch(baseRecord({ timestamp: "2026-05-01T03:30:00+03:30" }), 7),
    patch(baseRecord({ provenance: { ...PROVENANCE, raw_sha256: "not-a-hash" } }), 8),
    patch(baseRecord({ record_kind: "unknown_kind" }), 9),
    baseRecord({ variable: "solar_radiation", unit: "J_per_m2", temporal_basis: "daily_sum" }),
  ];
  const ok = patch(baseRecord({ variable: "precipitation", value: 2, unit: "mm", timestamp: "2026-05-01T00:00:00Z", temporal_basis: "daily_sum" }), 10);
  const out = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: [...bad, ok] }, expect: 201 })).json.import;
  assert.equal(out.imported, 1);
  assert.equal(out.rejected, 10);
  assert.equal(out.rejectedReasons.contract_version, 1);
  assert.equal(out.rejectedReasons.unsupported_variable, 1);
  assert.equal(out.rejectedReasons.non_daily_resolution, 1);
  assert.equal(out.rejectedReasons.quality_flag, 2);
  assert.equal(out.rejectedReasons.missing_value, 1);
  assert.equal(out.rejectedReasons.non_utc_timestamp, 1);
  assert.equal(out.rejectedReasons.provenance, 1);
  assert.equal(out.rejectedReasons.record_kind, 1);
  assert.equal(out.rejectedReasons.unsupported_unit, 1);

  // A batch with zero contract-valid records fails outright.
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: [baseRecord({ variable: "ndvi" })] }, expect: 422 });
  // Structural garbage is rejected at the request level.
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: [] }, expect: 422 });
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: "nope" }, expect: 422 });
  // Unknown farm context is rejected before any record is inspected.
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: [baseRecord()], farmId: "farm_missing" }, expect: 422 });
});

test("edi bridge: one batch is one dataset snapshot (mixed batches are refused)", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi5.local", "EDI Org 5");
  const mixed = [baseRecord(), patch(baseRecord({ dataset_id: "chirps-daily", source_id: "chirps" }), 2)];
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: mixed }, expect: 422 });
  // A same-dataset different-version drift is equally refused.
  const versionDrift = [baseRecord(), patch(baseRecord({ dataset_version: "2.0.0" }), 2)];
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: versionDrift }, expect: 422 });
});

test("edi bridge: tenant isolation, RBAC and audit coverage", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi6.local", "EDI Org 6");
  await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: [baseRecord({ variable: "wind_speed", value: 3.2, unit: "m_per_s" })] }, expect: 201 });

  const other = await bootstrap(base, "b@edi6.local", "Other EDI Org");
  assert.equal((await call(base, "/v1/edi/imports", { cookie: other })).json.total, 0);
  await call(base, "/v1/edi/imports", { method: "POST", body: { records: [baseRecord()] }, expect: 401 });
  // Unauthenticated reads are refused.
  await call(base, "/v1/edi/imports", { expect: 401 });

  // The audit trail records the ingest action for the acting organization.
  const notes = (await call(base, "/v1/notifications", { cookie: owner })).json.items;
  assert.ok(notes.some((n) => n.action === "edi.import"), "edi.import audit entry expected");
});

test("edi bridge: explicit unit-alias map accepts EDI-spelled units (Open-Meteo ERA5 case) and still refuses unknown ones", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@edi7.local", "EDI Org 7");
  // The exact shapes the real Open-Meteo archive adapter emits (wave
  // 2026-12-02): relative_humidity in "%", solar_radiation in "MJ/m2/day",
  // precipitation as a mm/day daily sum — all catalogue-valid after the
  // deterministic alias, values untouched.
  const batch = [
    baseRecord({ variable: "relative_humidity", value: 63.0, unit: "%", timestamp: "2026-05-01T00:00:00Z" }),
    patch(baseRecord({ variable: "relative_humidity", value: 71.5, unit: "%", timestamp: "2026-05-02T00:00:00Z" }), 2),
    patch(baseRecord({ variable: "solar_radiation", value: 11.9, unit: "MJ/m2/day", timestamp: "2026-05-01T00:00:00Z", temporal_basis: "daily_sum" }), 3),
    patch(baseRecord({ variable: "precipitation", value: 4.7, unit: "mm/day", timestamp: "2026-05-01T00:00:00Z", temporal_basis: "daily_sum" }), 4),
    patch(baseRecord({ variable: "wind_speed", value: 3.1, unit: "m/s", timestamp: "2026-05-01T00:00:00Z" }), 5),
  ];
  const out = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: batch }, expect: 201 })).json.import;
  assert.equal(out.imported, 5);
  assert.equal(out.rejected, 0);

  const humidity = (await call(base, "/v1/env/observations?parameter=relative_humidity", { cookie: owner })).json.items;
  assert.equal(humidity.length, 2);
  assert.equal(humidity[0].unit, "percent"); // catalogue spelling after alias
  assert.equal(humidity[0].canonicalUnit, "percent");
  assert.deepEqual(humidity.map((h) => h.value).sort((a, b) => a - b), [63.0, 71.5]); // values untouched — spelling-only mapping

  const radiation = (await call(base, "/v1/env/observations?parameter=solar_radiation", { cookie: owner })).json.items;
  assert.equal(radiation.length, 1);
  assert.equal(radiation[0].unit, "MJ_per_m2_day");
  assert.equal(radiation[0].canonicalUnit, "MJ_per_m2_day");

  const wind = (await call(base, "/v1/env/observations?parameter=wind_speed", { cookie: owner })).json.items;
  assert.equal(wind[0].unit, "m_per_s");

  // The edi import provenance carries the dataset head record (original units).
  const imports = (await call(base, "/v1/edi/imports", { cookie: owner })).json.items;
  assert.equal(imports[0].sourceId, "era5");
  assert.equal(imports[0].imported, 5);

  // A unit outside both vocabularies is still rejected explicitly — no alias invention.
  const unknown = [baseRecord({ variable: "air_temperature", value: 20, unit: "degR", timestamp: "2026-05-01T00:00:00Z" })];
  const out2 = (await call(base, "/v1/edi/imports", { method: "POST", cookie: owner, body: { records: unknown }, expect: 201 })).json.import;
  assert.equal(out2.imported, 0);
  assert.equal(out2.rejectedReasons.unsupported_unit, 1);
});
