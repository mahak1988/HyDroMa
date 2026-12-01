/**
 * Phase 4.1 — Territory Registry (blueprint §8) + restoration-project gates
 * (Vertical Slice 3). Real service + SQLite.
 * Run: node --test services/api/tests/territories.test.mjs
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

const POLYGON = { type: "Polygon", coordinates: [[[51.2, 35.7], [51.3, 35.7], [51.3, 35.8], [51.2, 35.8], [51.2, 35.7]]] };

test("territory registry: typed, code-addressable, hierarchical, GeoJSON-checked", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@ter.local", "Territory Org");
  const org = await orgIdOf(base, owner);

  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "WS 01", name: "Bad code", type: "watershed" }, expect: 422 });
  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "WS01", name: "Bad type", type: "kingdom" }, expect: 422 });
  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "WS01", name: "Bad geom", type: "watershed", geom: { type: "Triangle", coordinates: [1] } }, expect: 422 });
  const watershed = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: {
    code: "WS01", name: "Upper Watershed", type: "watershed", geom: POLYGON,
    data: { ownership: "کشت و صنعت دشت امید نارون", climate: "semi-arid", resources: { water: "qanat", soil: "loam" } },
  }, expect: 201 })).json;
  assert.equal(watershed.status, "active");
  assert.equal(watershed.geom.type, "Polygon");
  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "WS01", name: "Dup", type: "pasture" }, expect: 409 });

  // Hierarchy: pasture inside watershed; village_area inside pasture.
  const pasture = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "PS01", name: "North Pasture", type: "pasture", parentId: watershed.id }, expect: 201 })).json;
  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "VL01", name: "Hamlet", type: "village_area", parentId: pasture.id }, expect: 201 });
  const ws = (await call(base, `/v1/territories/${watershed.id}`, { cookie: owner })).json;
  assert.equal(ws.children.length, 1);
  assert.equal(ws.children[0].code, "PS01");
  // Unknown parent and self-parent rejected; cycle guarded.
  await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "ORF", name: "Orphan", type: "other", parentId: "ter_missing" }, expect: 422 });
  await call(base, `/v1/territories/${watershed.id}`, { method: "PATCH", cookie: owner, body: { parentId: watershed.id }, expect: 422 });
  await call(base, `/v1/territories/${watershed.id}`, { method: "PATCH", cookie: owner, body: { parentId: pasture.id }, expect: 422 });

  // Filters, archive, data merge.
  assert.equal((await call(base, "/v1/territories?type=pasture", { cookie: owner })).json.total, 1);
  const patched = (await call(base, `/v1/territories/${pasture.id}`, { method: "PATCH", cookie: owner, body: { status: "archived", data: { economy: "livestock" } } })).json;
  assert.equal(patched.status, "archived");
  assert.equal(patched.data.economy, "livestock");
  assert.equal(ws.data.ownership, "کشت و صنعت دشت امید نارون");
  assert.equal((await call(base, "/v1/territories?status=active", { cookie: owner })).json.total, 2);

  // Tenant isolation: another organization sees nothing and cannot collide.
  const other = await bootstrap(base, "b@ter.local", "Other Territory Org");
  assert.equal((await call(base, "/v1/territories", { cookie: other })).json.total, 0);
  await call(base, `/v1/territories/${watershed.id}`, { cookie: other, expect: 404 });
  const member = await invite(base, owner, org, "m@ter.local", "member");
  await call(base, "/v1/territories", { method: "POST", cookie: member.cookie, body: { code: "NO", name: "No", type: "farm" }, expect: 403 });
});

test("restoration gates: territory link, baseline before activation, report before completion", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@res.local", "Restoration Org");
  const org = await orgIdOf(base, owner);
  const territory = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "RA01", name: "Restoration Area 1", type: "restoration_area" }, expect: 201 })).json;
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: { code: "CANOPY.PCT", name: "Canopy cover", unit: "%", method: "field transect mean", source: "measurement", measurementPeriod: "seasonal" }, expect: 201 })).json;

  // A restoration project must be born from a territory.
  await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Restoration", kind: "restoration" }, expect: 422 });
  await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Restoration", kind: "restoration", territoryId: "ter_missing" }, expect: 422 });
  await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Bad kind", kind: "mining" }, expect: 422 });
  const project = (await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Rangeland restoration", kind: "restoration", territoryId: territory.id }, expect: 201 })).json;
  assert.equal(project.kind, "restoration");
  assert.equal(project.territoryId, territory.id);

  // Gate 1: no baseline → activation blocked.
  await call(base, `/v1/resources/projects/${project.id}/transition`, { method: "POST", cookie: owner, body: { to: "active" }, expect: 409 });
  const baseline = (await call(base, "/v1/mrv/baselines", { method: "POST", cookie: owner, body: { title: "Baseline 2026", asOf: "2026-03-01", projectId: project.id, territoryId: territory.id, items: [{ topic: "canopy", value: 8, unit: "%" }] }, expect: 201 })).json;
  await call(base, `/v1/resources/projects/${project.id}/transition`, { method: "POST", cookie: owner, body: { to: "active" } });

  // Gate 2: no evaluation report → completion blocked.
  await call(base, `/v1/resources/projects/${project.id}/transition`, { method: "POST", cookie: owner, body: { to: "completed" }, expect: 409 });
  const ev = (await call(base, "/v1/mrv/evidence", { method: "POST", cookie: owner, body: { indicatorId: ind.id, kind: "field_observation", collectedAt: "2026-09-01" }, expect: 201 })).json;
  const report = (await call(base, "/v1/mrv/reports", { method: "POST", cookie: owner, body: { title: "Season evaluation", periodStart: "2026-03-01", periodEnd: "2026-09-30", projectId: project.id, values: [{ indicatorId: ind.id, value: 21, unit: "%", evidenceIds: [ev.id] }] }, expect: 201 })).json;
  // A draft report does not satisfy the gate — only issued/verified ones do.
  await call(base, `/v1/resources/projects/${project.id}/transition`, { method: "POST", cookie: owner, body: { to: "completed" }, expect: 409 });
  await call(base, `/v1/mrv/reports/${report.id}/issue`, { method: "POST", cookie: owner });
  const done = (await call(base, `/v1/resources/projects/${project.id}/transition`, { method: "POST", cookie: owner, body: { to: "completed" } })).json;
  assert.equal(done.status, "completed");
  assert.equal(done.kind, "restoration");

  // Standard projects keep the old, ungated lifecycle.
  const plain = (await call(base, "/v1/resources/projects", { method: "POST", cookie: owner, body: { name: "Plain project" }, expect: 201 })).json;
  assert.equal(plain.kind, "standard");
  assert.equal(plain.territoryId, null);
  await call(base, `/v1/resources/projects/${plain.id}/transition`, { method: "POST", cookie: owner, body: { to: "active" } });
  await call(base, `/v1/resources/projects/${plain.id}/transition`, { method: "POST", cookie: owner, body: { to: "completed" } });
});

test("coordinates provenance: geometry is always user-provided and audited", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@geo.local", "Geo Org");
  const org = (await call(base, "/v1/organizations", { cookie: owner })).json.items[0];
  const ownerId = (await call(base, "/v1/auth/me", { cookie: owner })).json.user.id;

  // Created WITHOUT geometry: provenance states 'none' — nothing is guessed
  // and the platform never supplies coordinates.
  const bare = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: { code: "NG01", name: "No Geometry Yet", type: "farm" }, expect: 201 })).json;
  assert.equal(bare.geom, null);
  assert.equal(bare.geomProvenance.source, "none");
  assert.equal(bare.geomProvenance.providedByUserId, null);

  // A user (a manager with a write role) provides the real coordinates; the
  // server records WHO and WHEN.
  const manager = await invite(base, owner, org.id, "mgr@geo.local", "manager");
  const provided = (await call(base, "/v1/territories", { method: "POST", cookie: manager.cookie, body: { code: "GP01", name: "User Provided", type: "farm", geom: POLYGON }, expect: 201 })).json;
  assert.equal(provided.geomProvenance.source, "user_provided");
  assert.equal(provided.geomProvenance.providedByUserId, manager.id);
  assert.ok(provided.geomProvenance.providedAt);

  // Replacing the geometry re-attributes provenance to the new provider.
  const replaced = (await call(base, `/v1/territories/${provided.id}`, { method: "PATCH", cookie: owner, body: { geom: POLYGON } })).json;
  assert.equal(replaced.geomProvenance.source, "user_provided");
  assert.equal(replaced.geomProvenance.providedByUserId, ownerId);

  // Clearing the geometry clears the provenance.
  const cleared = (await call(base, `/v1/territories/${provided.id}`, { method: "PATCH", cookie: owner, body: { geom: null } })).json;
  assert.equal(cleared.geom, null);
  assert.equal(cleared.geomProvenance.source, "none");
  assert.equal(cleared.geomProvenance.providedByUserId, null);

  // The provenance is visible on reads (list + detail).
  const listed = (await call(base, "/v1/territories?type=farm", { cookie: owner })).json;
  const row = listed.items.find((item) => item.id === bare.id);
  assert.equal(row.geomProvenance.source, "none");
  const detail = (await call(base, `/v1/territories/${bare.id}`, { cookie: owner })).json;
  assert.equal(detail.geomProvenance.source, "none");
});

test("real coordinates from the owner user: Point capture, WGS84 range guard, DON-ESTATE flow", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@don.local", "کشت و صنعت دشت امید نارون");

  // Estate territory registered by the seed pattern: identity only, geometry
  // explicitly awaiting the owner survey data — nothing guessed.
  const estate = (await call(base, "/v1/territories", { method: "POST", cookie: owner, body: {
    code: "DON-ESTATE",
    name: "املاک کشت و صنعت دشت امید نارون",
    type: "farm",
    data: { data_kind: "owner_real", geography: { geometry_status: "awaiting_owner_survey_data" } },
  }, expect: 201 })).json;
  assert.equal(estate.geom, null);
  assert.equal(estate.geomProvenance.source, "none");

  // Unrealistic coordinates are refused at the registry door — no nonsense is
  // ever persisted with a provenance stamp.
  await call(base, `/v1/territories/${estate.id}`, { method: "PATCH", cookie: owner, body: { geom: { type: "Point", coordinates: [210, 35] } }, expect: 422 });
  await call(base, `/v1/territories/${estate.id}`, { method: "PATCH", cookie: owner, body: { geom: { type: "Point", coordinates: [51.2, 95] } }, expect: 422 });
  await call(base, `/v1/territories/${estate.id}`, { method: "PATCH", cookie: owner, body: { geom: { type: "Polygon", coordinates: [[[999, 999], [51.3, 35.7], [51.3, 35.8], [999, 999]]] } }, expect: 422 });

  // The OWNER USER (tenant owner role) submits the real estate coordinates as
  // a Point — the platform never fills this in.
  const withCoords = (await call(base, `/v1/territories/${estate.id}`, { method: "PATCH", cookie: owner, body: { geom: { type: "Point", coordinates: [60.874, 29.052] } } })).json;
  assert.deepEqual(withCoords.geom, { type: "Point", coordinates: [60.874, 29.052] });
  assert.equal(withCoords.geomProvenance.source, "user_provided");
  const ownerId = (await call(base, "/v1/auth/me", { cookie: owner })).json.user.id;
  assert.equal(withCoords.geomProvenance.providedByUserId, ownerId);
  assert.ok(withCoords.geomProvenance.providedAt);

  // The audit trail records who provided the geometry.
  const notes = (await call(base, "/v1/notifications", { cookie: owner })).json;
  const updateEvents = notes.items.filter((item) => item.action === "territory.update" && item.entityId === estate.id);
  assert.ok(updateEvents.length >= 1, "audit lacks territory.update for the coordinate submission");

  // A Point survives a round-trip read with its provenance intact.
  const detail = (await call(base, `/v1/territories/${estate.id}`, { cookie: owner })).json;
  assert.equal(detail.geom.type, "Point");
  assert.equal(detail.geomProvenance.source, "user_provided");
});
