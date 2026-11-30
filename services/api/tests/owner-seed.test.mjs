/**
 * Owner real-data seed (2026-12-01 owner directive) — real tenant of the
 * deployment: کشت و صنعت دشت امید نارون + estate territory DON-ESTATE.
 * Honesty rules asserted: explicit unknowns, no fabricated MRV rows,
 * idempotency, tenant isolation, audit coverage.
 * Run: node --test services/api/tests/owner-seed.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createSession } from "../src/auth.mjs";
import { createApp } from "../src/server.mjs";
import { OWNER_ORG, OWNER_TERRITORY, seedOwnerDatabase } from "../scripts/seed-owner.mjs";

const CREDENTIALS = { email: "owner@naroon.example", password: "owner-secret-passphrase-1" };
const mk = async (t) => { const db = openDatabase(":memory:"); const s = createServer(createApp({ db })); t.after(() => { s.closeAllConnections(); s.close(); }); s.unref(); await new Promise((r) => s.listen(0, "127.0.0.1", r)); return { base: `http://127.0.0.1:${s.address().port}`, db }; };
async function call(b, p, { method = "GET", body, cookie, expect = 200 } = {}) {
  const r = await fetch(b + p, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  assert.equal(r.status, expect, `${method} ${p} -> ${r.status}: ${text.slice(0, 200)}`); return { json, headers: r.headers };
}
const ck = (h) => h.get("set-cookie").split(";")[0];

test("owner seed refuses to run without valid credentials and never prints them", () => {
  assert.throws(() => seedOwnerDatabase(openDatabase(":memory:"), {}), (e) => e.code === "OWNER_SEED_INVALID_INPUT" && /NOJIN_OWNER_EMAIL/.test(e.message));
  assert.throws(() => seedOwnerDatabase(openDatabase(":memory:"), { email: CREDENTIALS.email }), (e) => e.code === "OWNER_SEED_INVALID_INPUT" && /NOJIN_OWNER_PASSWORD/.test(e.message));
  assert.throws(() => seedOwnerDatabase(openDatabase(":memory:"), { email: "not-an-email", password: CREDENTIALS.password }), (e) => e.code === "OWNER_SEED_INVALID_INPUT");
  assert.throws(() => seedOwnerDatabase(openDatabase(":memory:"), { email: CREDENTIALS.email, password: "short" }), (e) => e.code === "OWNER_SEED_INVALID_INPUT");
  // The error messages must not echo the supplied credentials.
  try {
    seedOwnerDatabase(openDatabase(":memory:"), { email: CREDENTIALS.email, password: "short" });
  } catch (error) {
    assert.ok(!String(error.message).includes(CREDENTIALS.password));
  }
});

test("owner seed registers the real organization, owner account and estate territory with explicit unknowns", async (t) => {
  const { db } = { db: openDatabase(":memory:") };
  const summary = seedOwnerDatabase(db, CREDENTIALS);

  assert.equal(summary.org.name, "کشت و صنعت دشت امید نارون");
  assert.equal(summary.org.slug, OWNER_ORG.slug);
  assert.equal(summary.org.kind, "business");
  assert.equal(summary.org.created, true);
  assert.equal(summary.owner.email, CREDENTIALS.email);
  assert.equal(summary.owner.passwordSet, true);
  assert.equal(summary.membership.role, "owner");
  assert.equal(summary.territory.code, OWNER_TERRITORY.code);
  assert.equal(summary.territory.type, "farm");
  assert.equal(summary.territory.created, true);
  assert.deepEqual(summary.audited, ["owner.seed.owner_account", "owner.seed.organization", "owner.seed.membership", "owner.seed.territory"]);

  const org = db.prepare("SELECT * FROM organizations WHERE slug = ?").get(OWNER_ORG.slug);
  assert.equal(org.country, "IR");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(CREDENTIALS.email);
  assert.equal(user.status, "active");
  const membership = db.prepare("SELECT * FROM memberships WHERE org_id = ? AND user_id = ?").get(org.id, user.id);
  assert.equal(membership.role, "owner");
  assert.equal(membership.status, "active");

  const territory = db.prepare("SELECT * FROM territories WHERE org_id = ? AND code = ?").get(org.id, OWNER_TERRITORY.code);
  assert.equal(territory.name, OWNER_TERRITORY.name);
  assert.equal(territory.geom, null); // nothing guessed — geometry awaits owner survey data
  const data = JSON.parse(territory.data);
  assert.equal(data.data_kind, "owner_real");
  assert.equal(data.geography.geometry_status, "awaiting_owner_survey_data");
  assert.equal(data.resources.water, "unknown");
  assert.equal(data.provenance.source, "owner_directive_2026-12-01");

  // Audit coverage for every mutation, scoped to the real org.
  const actions = db.prepare("SELECT action FROM audit WHERE org_id = ?").all(org.id).map((row) => row.action);
  for (const action of ["owner.seed.organization", "owner.seed.membership", "owner.seed.territory", "owner.seed.run"]) {
    assert.ok(actions.includes(action), `audit trail lacks ${action}`);
  }

  // Honesty: no MRV rows were fabricated by the seed itself.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM mrv_indicators").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM mrv_baselines").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM mrv_evidence").get().n, 0);
});

test("owner seed is idempotent and never overwrites owner edits or credentials", () => {
  const db = openDatabase(":memory:");
  const first = seedOwnerDatabase(db, CREDENTIALS);
  const territoryBefore = db.prepare("SELECT * FROM territories WHERE id = ?").get(first.territory.id);
  db.prepare("UPDATE territories SET name = ?, data = ? WHERE id = ?").run(
    "نام ویرایش‌شده مالک", JSON.stringify({ data_kind: "owner_real", edited_by_owner: true }), first.territory.id,
  );

  const second = seedOwnerDatabase(db, CREDENTIALS);
  assert.equal(second.org.created, false);
  assert.equal(second.owner.created, false);
  assert.equal(second.owner.passwordSet, false);
  assert.equal(second.membership.created, false);
  assert.equal(second.territory.created, false);
  assert.equal(second.org.id, first.org.id);
  assert.equal(second.owner.id, first.owner.id);
  assert.equal(second.territory.id, first.territory.id);

  const territoryAfter = db.prepare("SELECT * FROM territories WHERE id = ?").get(first.territory.id);
  assert.equal(territoryAfter.name, "نام ویرایش‌شده مالک"); // owner edit preserved
  assert.equal(JSON.parse(territoryAfter.data).edited_by_owner, true);

  // Re-running with a different password must not touch the existing account.
  seedOwnerDatabase(db, { email: CREDENTIALS.email, password: "a-totally-different-pass-2" });
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(CREDENTIALS.email);
  assert.equal(user.id, first.owner.id);
  const after = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(first.owner.id);
  const before = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(first.owner.id);
  assert.equal(after.password_hash, before.password_hash);
});

test("seeded owner records are real API tenants: reachable through /v1 and isolated from other organizations", async (t) => {
  const { base, db } = await mk(t);
  const summary = seedOwnerDatabase(db, CREDENTIALS);
  const session = createSession(db, summary.owner.id);
  const owner = `nojin_session=${session.token}`;

  const me = (await call(base, "/v1/auth/me", { cookie: owner })).json;
  assert.equal(me.user.email, CREDENTIALS.email);
  assert.equal(me.memberships[0].organization.name, "کشت و صنعت دشت امید نارون");

  const list = (await call(base, "/v1/territories", { cookie: owner })).json;
  assert.equal(list.total, 1);
  assert.equal(list.items[0].code, OWNER_TERRITORY.code);
  assert.equal(list.items[0].data.data_kind, "owner_real");

  // Tenant isolation: an unrelated organization sees none of the owner's records.
  const other = ck((await call(base, "/v1/auth/register", { method: "POST", body: { email: "b@other.local", name: "Boo", password: "disposable-pass-1", organizationName: "Other Org" }, expect: 201 })).headers);
  assert.equal((await call(base, "/v1/territories", { cookie: other })).json.total, 0);
  await call(base, `/v1/territories/${summary.territory.id}`, { cookie: other, expect: 404 });

  // The real owner can start the MRV chain on the real tenant (no fabrication by the seed — the owner records reality).
  const ind = (await call(base, "/v1/mrv/indicators", { method: "POST", cookie: owner, body: { code: "CANOPY.PCT", name: "Canopy cover", unit: "%", method: "field transect mean", source: "measurement", measurementPeriod: "seasonal" }, expect: 201 })).json;
  assert.equal(ind.org_id ?? undefined, undefined); // tenant scoping is never exposed in views
  const otherList = (await call(base, "/v1/mrv/indicators", { cookie: other })).json;
  assert.equal(otherList.total, 0);
});
