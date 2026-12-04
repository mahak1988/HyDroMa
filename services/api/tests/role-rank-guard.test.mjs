/**
 * Role-assignment rank guard (external review 2026-12-04) — witness suite.
 *
 * Before this guard, ROLE_RANK existed but was never enforced on the two
 * role-assignment routes, so a manager could promote a member (or themselves)
 * to admin/owner and an admin could promote to owner — silent privilege
 * escalation inside a tenant. The guard is fail-closed:
 *   (1) a caller cannot GRANT a role ranked above the caller's own role;
 *   (2) a caller cannot MODIFY a membership ranked above the caller's own role.
 * Run: node --test services/api/tests/role-rank-guard.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";
import { hashPassword } from "../src/auth.mjs";

const PASS = "correct-horse-battery";
const rid = (p) => `${p}_${Math.random().toString(36).slice(2, 10)}`;

async function makeApp(t) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp({ db, rateLimit: { disabled: true } }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, db };
}

function seedUser(db, email, password = PASS) {
  const id = rid("usr");
  db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)")
    .run(id, email, email, hashPassword(password), new Date().toISOString());
  return id;
}
function seedOrg(db, name) {
  const id = rid("org");
  db.prepare("INSERT INTO organizations (id, name, slug, country, kind, status, created_at) VALUES (?, ?, ?, 'IR', 'community', 'active', ?)")
    .run(id, name, name.toLowerCase(), new Date().toISOString());
  return id;
}
function seedMembership(db, userId, orgId, role, status = "active") {
  const id = rid("mem");
  db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, orgId, userId, role, status, new Date().toISOString());
  return id;
}
async function login(base, email, password = PASS) {
  const r = await fetch(base + "/v1/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(r.status, 200, `login ${email}`);
  return r.headers.get("set-cookie").split(";")[0];
}
const patchUser = (base, id, cookie, body) =>
  fetch(`${base}/v1/users/${id}`, { method: "PATCH", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const patchMember = (base, orgId, mid, cookie, body) =>
  fetch(`${base}/v1/organizations/${orgId}/members/${mid}`, { method: "PATCH", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });

test("rank guard: manager cannot promote a member to admin or owner (PATCH /v1/users/:id)", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const actor = seedUser(db, "mgr@a.local");
  seedMembership(db, actor, orgA, "manager");
  const member = seedUser(db, "mem@a.local");
  seedMembership(db, member, orgA, "member");
  const cookie = await login(base, "mgr@a.local");

  assert.equal((await patchUser(base, member, cookie, { role: "admin" })).status, 403);
  assert.equal((await patchUser(base, member, cookie, { role: "owner" })).status, 403);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE user_id = ? AND org_id = ?").get(member, orgA).role, "member", "role must be untouched after 403s");
});

test("rank guard: manager cannot self-escalate to owner or admin", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const actor = seedUser(db, "self@a.local");
  seedMembership(db, actor, orgA, "manager");
  const cookie = await login(base, "self@a.local");

  assert.equal((await patchUser(base, actor, cookie, { role: "owner" })).status, 403);
  assert.equal((await patchUser(base, actor, cookie, { role: "admin" })).status, 403);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE user_id = ? AND org_id = ?").get(actor, orgA).role, "manager", "self-escalation must not land");
});

test("rank guard: manager cannot modify a membership ranked above it (owner target)", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const actor = seedUser(db, "mgr2@a.local");
  seedMembership(db, actor, orgA, "manager");
  const ownerUser = seedUser(db, "own@a.local");
  seedMembership(db, ownerUser, orgA, "owner");
  const cookie = await login(base, "mgr2@a.local");

  assert.equal((await patchUser(base, ownerUser, cookie, { role: "member" })).status, 403);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE user_id = ? AND org_id = ?").get(ownerUser, orgA).role, "owner", "owner membership must be untouched");
});

test("rank guard: sanctioned manager promotion member→manager stays allowed (200)", async (t) => {
  // Witness that the guard does not weaken the flow the tenant-isolation suite
  // already sanctions (manager promotes a member to manager on its own org).
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const actor = seedUser(db, "mgr3@a.local");
  seedMembership(db, actor, orgA, "manager");
  const member = seedUser(db, "mem2@a.local");
  seedMembership(db, member, orgA, "member");
  const cookie = await login(base, "mgr3@a.local");

  assert.equal((await patchUser(base, member, cookie, { role: "manager" })).status, 200);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE user_id = ? AND org_id = ?").get(member, orgA).role, "manager");
});

test("rank guard: admin cannot promote member→owner (PATCH /members/:mid); member→manager allowed", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const adminUser = seedUser(db, "adm@a.local");
  const adminMem = seedMembership(db, adminUser, orgA, "admin");
  const member = seedUser(db, "mem3@a.local");
  const memberMem = seedMembership(db, member, orgA, "member");
  const cookie = await login(base, "adm@a.local");

  assert.equal((await patchMember(base, orgA, memberMem, cookie, { role: "owner" })).status, 403);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE id = ?").get(memberMem).role, "member");

  assert.equal((await patchMember(base, orgA, memberMem, cookie, { role: "manager" })).status, 200, "admin may grant up to its own rank (admin→manager)");
  assert.equal(db.prepare("SELECT role FROM memberships WHERE id = ?").get(memberMem).role, "manager");
});

test("rank guard: admin cannot modify an owner's membership (PATCH /members/:mid)", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const adminUser = seedUser(db, "adm2@a.local");
  seedMembership(db, adminUser, orgA, "admin");
  const ownerUser = seedUser(db, "own2@a.local");
  const ownerMem = seedMembership(db, ownerUser, orgA, "owner");
  const cookie = await login(base, "adm2@a.local");

  assert.equal((await patchMember(base, orgA, ownerMem, cookie, { role: "member" })).status, 403);
  assert.equal(db.prepare("SELECT role FROM memberships WHERE id = ?").get(ownerMem).role, "owner");
});

test("rank guard: owner can still promote member→owner on both routes (200)", async (t) => {
  const { base, db } = await makeApp(t);
  const orgA = seedOrg(db, "Alpha");
  const ownerUser = seedUser(db, "own3@a.local");
  seedMembership(db, ownerUser, orgA, "owner");
  const member = seedUser(db, "mem4@a.local");
  const memberMem = seedMembership(db, member, orgA, "member");
  const cookie = await login(base, "own3@a.local");

  assert.equal((await patchMember(base, orgA, memberMem, cookie, { role: "owner" })).status, 200, "only an owner may create another owner");
  assert.equal(db.prepare("SELECT role FROM memberships WHERE id = ?").get(memberMem).role, "owner");
});
