/**
 * Vertical Slice 1 — end-to-end reproducible witness (roadmap priority 2).
 *
 * Exercises the full blueprint chain against the REAL API (in-memory SQLite)
 * and the REAL scientific engine (the engine's own stdlib-only Python worker,
 * spawned exactly like production — engine-gateway contract, no HTTP mock):
 *
 *   Organization → Territory Registry (§8) → Farm → Crop cycle (agronomy
 *   workflow) → Environmental observations (unit-canonicalised) → Dataset
 *   assembly (coverage/readiness/provenance) → Dataset-bound scientific run
 *   (immutable snapshot + fingerprints) → REAL engine execution
 *   (water-balance model) → MRV indicator/evidence/report → independent
 *   verification (§21.4).
 *
 * Honesty assertions are part of the witness: every scientific artifact stays
 * `NOT_VALIDATED`, software maturity stays unset, completion is gateway-owned
 * and MRV verification is refused to the report author/issuer.
 *
 * Run: node --test services/api/tests/slice1-witness.test.mjs
 * Engine leg: NOJIN_HYDROMA_PYTHON (default `python3`; the engine is
 * stdlib-only, so any Python 3 works without installing the engine).
 */
process.env.NOJIN_HYDROMA_PYTHON = process.env.NOJIN_HYDROMA_PYTHON || "python3";

import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
const { openDatabase } = await import("../src/db.mjs");
const { createApp } = await import("../src/server.mjs");

const PASS = "correct-horse-battery";
const WORKER_MODEL_ID = "water_balance"; // the exec-worker contract id (plain)
const MODEL_VERSION = "1.1.0"; // the model module's declared version (registry + worker agree)
const DOTTED_MODEL_ID = "eco-nojin.hydroma.water-balance"; // the canonical registry id (GET /v1/models)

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
  return { base: `http://127.0.0.1:${server.address().port}`, db };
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
async function bootstrap(base, email, orgName) {
  const { headers } = await call(base, "/v1/auth/register", { method: "POST", body: { email, name: email, password: PASS, organizationName: orgName }, expect: 201 });
  return cookieOf(headers);
}
async function inviteMember(base, owner, orgId, email, role) {
  const inv = (await call(base, `/v1/organizations/${orgId}/members`, { method: "POST", cookie: owner, body: { email, role }, expect: 201 })).json;
  const r = await fetch(base + "/v1/auth/accept-invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: inv.inviteToken, password: "disposable-pass-1" }) });
  assert.equal(r.status, 200);
  return cookieOf(r.headers);
}
async function orgIdOf(base, cookie) {
  return (await call(base, "/v1/organizations", { cookie })).json.items[0].id;
}

const POLYGON = { type: "Polygon", coordinates: [[[51.2, 35.7], [51.3, 35.7], [51.3, 35.8], [51.2, 35.8], [51.2, 35.7]]] };
const RAIN = [20, 15, 25, 10, 18, 17, 15]; // mm per day, 2026-11-01..07, sum = 120
const csv = ["parameter,unit,value,observed_at", ...RAIN.map((v, i) => `precipitation,mm,${v},2026-11-0${i + 1}T00:00:00Z`)].join("\n");

// Worker-boundary probe source: feeds one dotted-id request to the real
// stdlib-only worker and prints its JSON envelope (see exec_worker.main).
const PROBE = `
import json, sys
from hydroma.exec_worker import main
raise SystemExit(main())
`;

test("SLICE 1 WITNESS: org → territory → farm → cycle → observations → dataset → run → REAL engine → MRV verification", { skip: pythonReady ? false : "python3 (stdlib engine worker) is required for the engine leg" }, async (t) => {
  const { base, db } = await makeApp(t);
  const owner = await bootstrap(base, "witness@eco.local", "Eco Nojin Witness Org");
  const orgId = await orgIdOf(base, owner);

  /* ---- §8 Territory Registry ------------------------------------------ */
  const territory = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: {
    code: "WS-W1", name: "Witness Watershed", type: "watershed", geom: POLYGON,
    data: { ownership: "Eco Nojin witness", climate: "semi-arid", resources: { water: "qanat" } },
  }, expect: 201 })).json;
  assert.equal(territory.status, "active");
  assert.equal(territory.geom.type, "Polygon");

  /* ---- Farm + agronomic crop-cycle workflow --------------------------- */
  const farm = (await call(base, "/v1/resources/farms", { method: "POST", cookie: owner, body: { name: "Witness Farm", areaHa: 2, territoryId: territory.id }, expect: 201 })).json;
  const cycle = (await call(base, "/v1/resources/cropCycles", { method: "POST", cookie: owner, body: { farmId: farm.id, crop: "wheat", areaHa: 1.5, seasonStart: "2026-11-01", seasonEnd: "2027-06-10" }, expect: 201 })).json;
  assert.equal(cycle.status, "planned");
  const cycleTransition = (await call(base, `/v1/resources/cropCycles/${cycle.id}/transition`, { method: "POST", cookie: owner, body: { to: "approved" } })).json;
  assert.equal(cycleTransition.status, "approved");

  /* ---- Environmental observations (canonical units) ------------------- */
  const imported = (await call(base, "/v1/env/imports", { method: "POST", cookie: owner, body: { csv, farmId: farm.id, source: "imported" }, expect: 201 })).json.import;
  assert.equal(imported.imported, 7);
  assert.equal(imported.rejected, 0);

  /* ---- Dataset assembly (coverage + provenance) ----------------------- */
  const dataset = (await call(base, "/v1/datasets/assemble", { method: "POST", cookie: owner, body: { farmId: farm.id, projectId: null, startDate: "2026-11-01", endDate: "2026-11-07", parameters: ["precipitation"] }, expect: 201 })).json.dataset;
  assert.equal(dataset.readiness, "READY_FOR_MAPPING");
  assert.equal(dataset.coverage, 1);
  assert.equal(dataset.provenance.scientificStatus, "NOT_VALIDATED");

  /* ---- Dataset mapping for the worker model --------------------------- */
  const mapped = (await call(base, `/v1/datasets/${dataset.id}/model-input`, { method: "POST", cookie: owner, body: { modelId: WORKER_MODEL_ID, modelVersion: MODEL_VERSION }, expect: 200 })).json.modelInput;
  assert.ok(mapped.inputs.precipitation.length === 7, "precipitation series mapped for the worker model id");

  /* ---- Dataset-bound run: immutable snapshot + fingerprints ----------- */
  const run = (await call(base, "/v1/hydroma/runs", { method: "POST", cookie: owner, body: {
    runKey: "witness-wb-1", modelId: WORKER_MODEL_ID, modelVersion: MODEL_VERSION,
    input: { precipitation: 120, irrigation: 30, runoff: 10, evapotranspiration: 80, periodDays: 7, areaHa: 2 },
    datasetId: dataset.id, farmId: farm.id, cropCycleId: cycle.id,
  }, expect: 201 })).json.run;
  assert.equal(run.status, "QUEUED");
  assert.equal(run.datasetId, dataset.id);
  assert.match(run.snapshotFingerprint, /^[0-9a-f]{64}$/);
  assert.ok(run.snapshot.inputs.precipitation, "dataset snapshot bound to the run");
  assert.equal(run.scientificStatus, "NOT_VALIDATED");

  /* ---- REAL engine execution (worker subprocess) ----------------------- */
  // The mapping output is a dataset-shaped series (kept in the snapshot);
  // /execute deliberately requires the worker's explicit scalar input.
  const execution = (await call(base, `/v1/hydroma/runs/${run.id}/execute`, { method: "POST", cookie: owner, body: {
    modelInput: { precipitation: 120, irrigation: 30, runoff: 10, evapotranspiration: 80, periodDays: 7, areaHa: 2 },
  }, expect: 200 })).json.attempt;
  assert.equal(execution.status, "SUCCEEDED");
  assert.match(execution.manifestFingerprint, /^[0-9a-f]{64}$/);

  const executed = (await call(base, `/v1/hydroma/runs/${run.id}`, { cookie: owner })).json.run;
  assert.equal(executed.status, "COMPLETED");
  assert.equal(executed.output.result.storageChangeMm, 60, "deltaS = 120 + 30 - 80 - 10");
  assert.ok(executed.provenance, "engine manifest persisted as provenance");
  assert.equal(executed.provenance.engine.modelVersion, MODEL_VERSION);
  assert.equal(executed.scientificStatus, "NOT_VALIDATED");
  assert.equal(executed.softwareMaturity, null);
  const attempts = db.prepare("SELECT COUNT(*) AS n, SUM(status = 'SUCCEEDED') AS ok FROM hydroma_execution_attempts WHERE run_id = ?").get(run.id);
  assert.equal(attempts.n, 1);
  assert.equal(attempts.ok, 1);

  /* ---- Canonical dotted registry id executes at the worker boundary --- */
  // The registry (GET /v1/models) declares eco-nojin.hydroma.water-balance;
  // the worker accepts it as an alias of the plain id (see exec_worker.py and
  // engines/hydroma/tests/test_exec_worker.py). Probed here through the real
  // worker subprocess so the witness covers the dotted-id path end-to-end.
  const probe = spawnSync(process.env.NOJIN_HYDROMA_PYTHON, ["-c", PROBE], {
    cwd: resolve(process.cwd(), "engines/hydroma"),
    input: JSON.stringify({ model_id: DOTTED_MODEL_ID, model_version: MODEL_VERSION, input: { precipitation: 120, irrigation: 30, runoff: 10, evapotranspiration: 80, periodDays: 7, areaHa: 2 }, run_id: "probe-1" }),
    encoding: "utf8",
  });
  assert.equal(probe.status, 0, probe.stderr);
  const probeResponse = JSON.parse(probe.stdout);
  assert.equal(probeResponse.ok, true);
  assert.equal(probeResponse.result.result.storageChangeMm, 60);
  assert.equal(probeResponse.engineRunId, "probe-1");

  /* ---- Completion is gateway-owned (honesty guard) --------------------- */
  await call(base, `/v1/hydroma/runs/${run.id}/status`, { method: "POST", cookie: owner, body: { status: "COMPLETED" }, expect: 409 });

  /* ---- MRV: indicator → scientific-run evidence → report → issue ------- */
  const indicator = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: {
    code: "WB.DELTA_S.MM", name: "Root-zone storage change", unit: "mm",
    method: "HyDroMA water balance over the witness farm, 7-day period",
    source: "model", measurementPeriod: "weekly", limits: "single control volume; NOT_VALIDATED model",
  }, expect: 201 })).json;
  const evidence = (await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: {
    indicatorId: indicator.id, kind: "scientific_run", sourceRef: run.id, collectedAt: "2026-11-08",
    location: "Witness Farm", quality: "engine manifest fingerprint recorded",
    provenance: { engine: "hydroma", runId: run.id, manifestFingerprint: execution.manifestFingerprint },
  }, expect: 201 })).json;
  const report = (await call(base, "/v1/mrv/reports", { method: "POST", cookie: owner, body: {
    title: "Witness week evaluation", periodStart: "2026-11-01", periodEnd: "2026-11-07", projectId: null,
    summary: "First end-to-end witness: territory → dataset → engine run → MRV.",
    values: [{ indicatorId: indicator.id, value: 60, unit: "mm", note: "deltaS per engine output", evidenceIds: [evidence.id] }],
  }, expect: 201 })).json;
  assert.equal(report.status, "draft");
  const issued = (await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner })).json;
  assert.equal(issued.status, "issued");

  /* ---- Independent verification (§21.4) -------------------------------- */
  await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: owner, body: { verdict: "verified" }, expect: 422 });
  const reviewer = await inviteMember(base, owner, orgId, "reviewer@eco.local", "manager");
  const verdict = (await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: reviewer, body: { verdict: "verified", notes: "engine manifest fingerprint matches the cited run" } })).json;
  assert.equal(verdict.status, "verified");

  /* ---- Tenant isolation ------------------------------------------------ */
  const other = await bootstrap(base, "other@eco.local", "Other Org");
  await call(base, `/v1/hydroma/runs/${run.id}`, { cookie: other, expect: 404 });
  await call(base, `/v1/mrv/reports/${report.id}`, { cookie: other, expect: 404 });

  /* ---- Audit trail ------------------------------------------------------ */
  const audited = db.prepare("SELECT COUNT(DISTINCT action) AS n FROM audit WHERE action IN ('territory.create','hydroma.run.create','hydroma.execute','mrv.report.issue','mrv.report.verification') AND org_id = ?").get(orgId);
  assert.equal(audited.n, 5, "every leg of the slice is audit-logged");
});
