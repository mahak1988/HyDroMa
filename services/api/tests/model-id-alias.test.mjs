/**
 * Model-id alias contract (prepared follow-up of the 2026-11-29 witness wave).
 *
 * `GET /v1/models` publishes the canonical dotted registry id
 * (`eco-nojin.hydroma.water-balance`) while the dataset mappings were keyed by
 * the short exec-worker ids only — so a run created with the registry's own id
 * could not bind a dataset snapshot (422 mapping_failed). This suite pins the
 * alias at the API layer: either id form assembles the same mapping, a
 * dataset-bound run created with the dotted id carries the immutable snapshot,
 * and it executes on the REAL engine (the worker accepts the dotted id since
 * the witness wave — engines/hydroma/hydroma/exec_worker.py).
 *
 * Honesty guards: the run stays `NOT_VALIDATED` and software maturity stays
 * unset, exactly like every scientific artifact in this repository.
 *
 * Run: node --test services/api/tests/model-id-alias.test.mjs
 * Engine leg: NOJIN_HYDROMA_PYTHON (default `python3`; the engine is
 * stdlib-only, so any Python 3 works without installing the engine).
 */
process.env.NOJIN_HYDROMA_PYTHON = process.env.NOJIN_HYDROMA_PYTHON || "python3";

import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const { openDatabase } = await import("../src/db.mjs");
const { createApp } = await import("../src/server.mjs");

const PASS = "correct-horse-battery";
const DOTTED = "eco-nojin.hydroma.water-balance"; // the canonical registry id (GET /v1/models)
const FAO56_DOTTED = "eco-nojin.hydroma.fao56-et0"; // the engine module's canonical id
const SHORT = "water_balance"; // the exec-worker contract id
const VERSION = "1.1.0"; // the model module's declared version (registry + worker agree)

let pythonReady = true;
try {
  execFileSync(process.env.NOJIN_HYDROMA_PYTHON, ["-c", "import hydroma.exec_worker"], {
    cwd: resolve(process.cwd(), "engines/hydroma"),
  });
} catch {
  pythonReady = false;
}

async function makeApp(t) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}` };
}

async function call(base, path, { method = "GET", body, cookie, expect = 200 } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  assert.equal(r.status, expect, `${method} ${path} -> ${r.status}: ${text.slice(0, 300)}`);
  return { json, headers: r.headers };
}

const cookieOf = (h) => h.get("set-cookie").split(";")[0];

const RAIN = [20, 15, 25]; // mm per day, 2026-11-01..03, sum = 60
const csv = ["parameter,unit,value,observed_at", ...RAIN.map((v, i) => `precipitation,mm,${v},2026-11-0${i + 1}T00:00:00Z`)].join("\n");
const SCALARS = { precipitation: 60, irrigation: 15, runoff: 5, evapotranspiration: 40, periodDays: 3, areaHa: 2 }; // deltaS = 30

test("MODEL-ID ALIAS: the registry's dotted id maps, binds and executes like the short worker id", { skip: pythonReady ? false : "python3 (stdlib engine worker) is required for the engine leg" }, async (t) => {
  const { base } = await makeApp(t);
  const reg = await call(base, "/v1/auth/register", { method: "POST", body: { email: "alias@eco.local", name: "alias", password: PASS, organizationName: "Eco Nojin Alias Org" }, expect: 201 });
  const owner = cookieOf(reg.headers);

  /* ---- the registry publishes the dotted id --------------------------- */
  const models = (await call(base, "/v1/models")).json.models;
  const waterBalance = models.find((m) => m.id === DOTTED);
  assert.ok(waterBalance, "GET /v1/models publishes eco-nojin.hydroma.water-balance");
  assert.equal(waterBalance.version, VERSION);
  assert.equal(waterBalance.scientific_status, "not_validated");

  /* ---- minimal dataset (same recipe as the witness) ------------------- */
  const farm = (await call(base, "/v1/resources/farms", { method: "POST", cookie: owner, body: { name: "Alias Farm", areaHa: 2 }, expect: 201 })).json;
  const imported = (await call(base, "/v1/env/imports", { method: "POST", cookie: owner, body: { csv, farmId: farm.id, source: "imported" }, expect: 201 })).json.import;
  assert.equal(imported.imported, 3);
  const dataset = (await call(base, "/v1/datasets/assemble", { method: "POST", cookie: owner, body: { farmId: farm.id, projectId: null, startDate: "2026-11-01", endDate: "2026-11-03", parameters: ["precipitation"] }, expect: 201 })).json.dataset;
  assert.equal(dataset.readiness, "READY_FOR_MAPPING");

  /* ---- the mapping endpoint accepts BOTH id forms --------------------- */
  const viaShort = (await call(base, `/v1/datasets/${dataset.id}/model-input`, { method: "POST", cookie: owner, body: { modelId: SHORT, modelVersion: VERSION }, expect: 200 })).json.modelInput;
  const viaDotted = (await call(base, `/v1/datasets/${dataset.id}/model-input`, { method: "POST", cookie: owner, body: { modelId: DOTTED, modelVersion: VERSION }, expect: 200 })).json.modelInput;
  assert.equal(viaDotted.modelId, DOTTED);
  assert.deepEqual(viaDotted.inputs, viaShort.inputs, "dotted id maps to the same series as the short id");

  /* ---- a run created with the DOTTED id binds the dataset snapshot ---- */
  const run = (await call(base, "/v1/hydroma/runs", { method: "POST", cookie: owner, body: {
    runKey: "alias-wb-1", modelId: DOTTED, modelVersion: VERSION,
    input: SCALARS, datasetId: dataset.id, farmId: farm.id,
  }, expect: 201 })).json.run;
  assert.equal(run.status, "QUEUED");
  assert.equal(run.modelId, DOTTED);
  assert.equal(run.datasetId, dataset.id);
  assert.match(run.snapshotFingerprint, /^[0-9a-f]{64}$/);
  assert.ok(run.snapshot.inputs.precipitation, "dataset snapshot bound through the dotted id");
  assert.equal(run.scientificStatus, "NOT_VALIDATED");

  /* ---- the aliased run executes on the REAL engine -------------------- */
  const execution = (await call(base, `/v1/hydroma/runs/${run.id}/execute`, { method: "POST", cookie: owner, body: { modelInput: SCALARS }, expect: 200 })).json.attempt;
  assert.equal(execution.status, "SUCCEEDED");
  assert.match(execution.manifestFingerprint, /^[0-9a-f]{64}$/);
  const executed = (await call(base, `/v1/hydroma/runs/${run.id}`, { cookie: owner })).json.run;
  assert.equal(executed.status, "COMPLETED");
  assert.equal(executed.output.result.storageChangeMm, 30, "deltaS = 60 + 15 - 40 - 5");
  assert.equal(executed.modelId, DOTTED, "the run row preserves the canonical dotted id the client used");
  assert.equal(executed.provenance.engine.modelVersion, VERSION);
  // The worker's manifest echoes its internal registry key (the short id) —
  // the dotted id resolved to the same model and version. Documented here so
  // the contracts/ stabilization sees the boundary explicitly.
  assert.equal(executed.provenance.engine.modelId, SHORT);
  assert.equal(executed.scientificStatus, "NOT_VALIDATED");
  assert.equal(executed.softwareMaturity, null);

  /* ---- aliases do not open the gate to unknown ids -------------------- */
  await call(base, `/v1/datasets/${dataset.id}/model-input`, { method: "POST", cookie: owner, body: { modelId: "eco-nojin.hydroma.not-a-model", modelVersion: "1.0.0" }, expect: 422 });
  await call(base, "/v1/hydroma/runs", { method: "POST", cookie: owner, body: {
    runKey: "alias-bad-1", modelId: "eco-nojin.hydroma.not-a-model", modelVersion: "1.0.0",
    input: SCALARS, datasetId: dataset.id,
  }, expect: 422 });

  /* ---- the fao56 dotted id maps too (engine module's canonical id) ---- */
  // The fao56 mapping resolves (no "no mapping for model") — its failure mode
  // on this precipitation-only dataset is a precise missing-inputs error.
  const err = await call(base, `/v1/datasets/${dataset.id}/model-input`, { method: "POST", cookie: owner, body: { modelId: FAO56_DOTTED, modelVersion: "1.0.0" }, expect: 422 });
  assert.match(err.json.error.message, /missing model inputs/, "fao56 dotted id resolves to its mapping (missing inputs), not to 'no mapping for model'");
});
