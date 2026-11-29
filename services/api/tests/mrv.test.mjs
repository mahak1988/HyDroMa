/**
 * Phase 4.1 — MRV subsystem (Monitoring, Reporting, Verification).
 * Master blueprint §20–21, Vertical Slice 6. Real service + SQLite.
 * Run: node --test services/api/tests/mrv.test.mjs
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
  assert.equal(r.status, expect, `${method} ${p} -> ${r.status}: ${text.slice(0, 200)}`); return { json, headers: r.headers };
}
const ck = (h) => h.get("set-cookie").split(";")[0];
const bootstrap = async (b, e, o) => ck((await call(b, "/v1/auth/register", { method: "POST", body: { email: e, name: e, password: PASS, organizationName: o }, expect: 201 })).headers);
async function invite(b, owner, org, email, role) { const inv = (await call(b, `/v1/organizations/${org}/members`, { method: "POST", cookie: owner, body: { email, role }, expect: 201 })).json; const r = await fetch(b + "/v1/auth/accept-invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: inv.inviteToken, password: "disposable-pass-1" }) }); const cookie = r.headers.get("set-cookie").split(";")[0]; const me = (await call(b, "/v1/auth/me", { cookie })).json; return { cookie, id: me.user.id }; }
async function orgIdOf(b, cookie) { return (await call(b, "/v1/organizations", { cookie })).json.items[0].id; }

const INDICATOR = { code: "VEG.NDVI.MEAN", name: "Mean NDVI", unit: "index", method: "Sentinel-2 NDVI mean over the parcel, monthly composite", source: "satellite", measurementPeriod: "monthly", limits: "cloud cover reduces reliability" };

test("indicator registry: honesty fields are mandatory, unit immutable", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@mrv.local", "MRV Org");
  const org = await orgIdOf(base, owner);

  // An indicator without unit/method/period is rejected (blueprint §21.2).
  await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: { code: "X", name: "Broken", unit: "", method: "m", source: "measurement", measurementPeriod: "monthly" }, expect: 422 });
  await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: { ...INDICATOR, source: "magic" }, expect: 422 });
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: INDICATOR, expect: 201 })).json;
  assert.equal(ind.status, "defined");
  // Duplicate code in the same organization is rejected.
  await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: INDICATOR, expect: 409 });
  // A member (non-write role) cannot define indicators.
  const member = await invite(base, owner, org, "m@mrv.local", "member");
  await call(base, "/v1/mrv/indicators", { method: "POST", cookie: member.cookie, body: INDICATOR, expect: 403 });
  // Update keeps the unit immutable; archive works.
  await call(base, `/v1/mrv/indicators/${ind.id}`, { method: "PATCH", cookie: owner, body: { unit: "kg/ha" }, expect: 200 });
  const after = (await call(base, `/v1/mrv/indicators/${ind.id}`, { cookie: owner })).json;
  assert.equal(after.unit, "index");
  await call(base, `/v1/mrv/indicators/${ind.id}`, { method: "PATCH", cookie: owner, body: { status: "archived" } });
  const archived = (await call(base, `/v1/mrv/indicators/${ind.id}`, { cookie: owner })).json;
  assert.equal(archived.status, "archived");
});

test("baseline + monitoring plan lifecycle + evidence", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own2@mrv.local", "MRV Org 2");
  const org = await orgIdOf(base, owner);
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: INDICATOR, expect: 201 })).json;
  const territory = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "WS-01", name: "Watershed 1", type: "watershed" }, expect: 201 })).json;
  const project = (await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Rangeland rehab" }, expect: 201 })).json;

  // Baseline validation.
  await call(base, "/v1/mrv/baselines", { method: "POST", cookie: owner, body: { title: "B", asOf: "2026-13-01" }, expect: 422 });
  await call(base, "/v1/mrv/baselines", { method: "POST", cookie: owner, body: { title: "B", asOf: "2026-01-01", projectId: "res_missing" }, expect: 422 });
  await call(base, "/v1/mrv/baselines", { method: "POST", cookie: owner, body: { title: "B", asOf: "2026-01-01", items: [{ topic: "canopy", value: "high", unit: "%" }] }, expect: 422 });
  const baseline = (await call(base, "/v1/mrv/baselines", { method: "POST", cookie: owner, body: {
    title: "Baseline 2026", asOf: "2026-01-01", projectId: project.id, territoryId: territory.id, notes: "pre-intervention state",
    items: [{ topic: "canopy", value: 12, unit: "%", source: "measurement", method: "field transect" }],
  }, expect: 201 })).json;
  assert.equal(baseline.status, "registered");

  // Plan lifecycle draft → active → closed; invalid jumps rejected.
  await call(base, "/v1/mrv/plans", { method: "POST", cookie: owner, body: { indicatorId: "missing", frequency: "monthly", startDate: "2026-02-01" }, expect: 422 });
  await call(base, "/v1/mrv/plans", { method: "POST", cookie: owner, body: { indicatorId: ind.id, frequency: "monthly", startDate: "2026-02-01", endDate: "2026-01-01" }, expect: 422 });
  const plan = (await call(base, "/v1/mrv/plans", { method: "POST", cookie: owner, body: { indicatorId: ind.id, baselineId: baseline.id, projectId: project.id, frequency: "monthly", startDate: "2026-02-01", endDate: "2026-12-31" }, expect: 201 })).json;
  assert.equal(plan.status, "draft");
  await call(base, `/v1/mrv/plans/${plan.id}/transition`, { method: "POST", cookie: owner, body: { to: "closed" }, expect: 409 });
  await call(base, `/v1/mrv/plans/${plan.id}/transition`, { method: "POST", cookie: owner, body: { to: "active" } });
  await call(base, `/v1/mrv/plans/${plan.id}/transition`, { method: "POST", cookie: owner, body: { to: "closed" } });
  await call(base, `/v1/mrv/plans/${plan.id}/transition`, { method: "POST", cookie: owner, body: { to: "active" }, expect: 409 });

  // Evidence: kind enum + indicator binding.
  await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, kind: "selfie", collectedAt: "2026-03-01" }, expect: 422 });
  await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, kind: "satellite_data", collectedAt: "2026-03-40" }, expect: 422 });
  const ev = (await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, planId: plan.id, kind: "satellite_data", sourceRef: "S2_tile_T39SPL", collectedAt: "2026-03-01", location: "Dasht-e Omid", quality: "cloud free", provenance: { provider: "Sentinel-2", method: "NDVI composite" } }, expect: 201 })).json;
  const evList = (await call(base, `/v1/mrv/evidence?indicatorId=${ind.id}`, { cookie: owner })).json;
  assert.equal(evList.total, 1);
  assert.equal(evList.items[0].provenance.provider, "Sentinel-2");
});

test("report lifecycle: evidence-backed issue, independent verification", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own3@mrv.local", "MRV Org 3");
  const org = await orgIdOf(base, owner);
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: INDICATOR, expect: 201 })).json;
  const ev = (await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, kind: "satellite_data", collectedAt: "2026-03-01" }, expect: 201 })).json;

  const value = { indicatorId: ind.id, value: 0.42, unit: "index", note: "March composite" };
  // A draft report may be created without values; issuing requires them.
  const report = (await call(base, "/v1/mrv/reports", { method: "POST", cookie: owner, body: { title: "Q1 evaluation", periodStart: "2026-01-01", periodEnd: "2026-03-31" }, expect: 201 })).json;
  await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner, expect: 422 });
  await call(base, `/v1/mrv/reports/${report.id}`, { method: "PATCH", cookie: owner, body: { summary: "First quarter", values: [value] }, expect: 200 });
  // Unit mismatch and evidence mismatch are rejected.
  await call(base, `/v1/mrv/reports/${report.id}`, { method: "PATCH", cookie: owner, body: { values: [{ ...value, unit: "kg/ha" }] }, expect: 422 });
  await call(base, `/v1/mrv/reports/${report.id}`, { method: "PATCH", cookie: owner, body: { values: [{ ...value, evidenceIds: ["mrve_missing"] }] }, expect: 422 });
  await call(base, `/v1/mrv/reports/${report.id}`, { method: "PATCH", cookie: owner, body: { values: [{ ...value, evidenceIds: [ev.id] }] } });

  const issued = (await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner })).json;
  assert.equal(issued.status, "issued");
  assert.ok(issued.issuedAt);

  // Verification: needs_more_evidence sends it back to draft; re-issue; then
  // the issuer cannot verify their own report (blueprint §21.4 independence).
  const member = await invite(base, owner, org, "rev@mrv.local", "manager");
  const back = (await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: member.cookie, body: { verdict: "needs_more_evidence", notes: "add field transect data" } })).json;
  assert.equal(back.status, "draft");
  await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner });
  await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: owner, body: { verdict: "verified" }, expect: 422 });
  await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: owner, body: { verdict: "nope" }, expect: 422 });
  const verdict = (await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: member.cookie, body: { verdict: "verified", notes: "evidence consistent" } })).json;
  assert.equal(verdict.status, "verified");
  const history = (await call(base, `/v1/mrv/reports/${report.id}/verifications`, { cookie: owner })).json;
  assert.equal(history.total, 2);
  // Terminal verified reports can neither be edited nor re-verified.
  await call(base, `/v1/mrv/reports/${report.id}`, { method: "PATCH", cookie: owner, body: { summary: "x" }, expect: 409 });
  await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner, expect: 409 });
});

test("rejected verdict is terminal; tenant isolation", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own4@mrv.local", "MRV Org 4");
  const org = await orgIdOf(base, owner);
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: INDICATOR, expect: 201 })).json;
  const ev = (await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, kind: "measurement", collectedAt: "2026-04-01" }, expect: 201 })).json;
  const report = (await call(base, "/v1/mrv/reports", { method: "POST", cookie: owner, body: { title: "April", periodStart: "2026-04-01", periodEnd: "2026-04-30", values: [{ indicatorId: ind.id, value: 3.5, unit: "index", evidenceIds: [ev.id] }] }, expect: 201 })).json;
  await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner });
  const reviewer = await invite(base, owner, org, "rev4@mrv.local", "manager");
  const rejected = (await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: reviewer.cookie, body: { verdict: "rejected", notes: "values contradict raw data" } })).json;
  assert.equal(rejected.status, "rejected");
  await call(base, `/v1/mrv/reports/${report.id}/verification`, { method: "POST", cookie: reviewer.cookie, body: { verdict: "verified" }, expect: 409 });

  // Another organization sees nothing: list, get-one and evidence citation.
  const other = await bootstrap(base, "b@mrv.local", "Other Org");
  assert.equal((await call(base, "/v1/mrv/indicators", { cookie: other })).json.total, 0);
  await call(base, `/v1/mrv/reports/${report.id}`, { cookie: other, expect: 404 });
  const otherInd = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: other, body: { code: "OTHER.1", name: "Other", unit: "m", method: "x", source: "sensor", measurementPeriod: "daily" }, expect: 201 })).json;
  await call(base, "/v1/mrv/reports", { method: "POST", cookie: other, body: { title: "steal", periodStart: "2026-04-01", periodEnd: "2026-04-30", values: [{ indicatorId: otherInd.id, value: 1, unit: "m", evidenceIds: [ev.id] }] }, expect: 422 });
});
