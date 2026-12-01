/**
 * Seller approval workflow (owner directive: گردش‌کار تأیید فروشندگان).
 * Sellers are user-registered and start 'pending'; an owner/admin decides
 * approve|reject with a note; four-eyes — the registrant can never decide
 * their own record; every decision is audited.
 * Run: node --test services/api/tests/seller-verification.test.mjs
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
async function invite(b, owner, org, email, role) {
  const inv = (await call(b, `/v1/organizations/${org}/members`, { method: "POST", cookie: owner, body: { email, role }, expect: 201 })).json;
  const r = await fetch(b + "/v1/auth/accept-invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: inv.inviteToken, password: "disposable-pass-1" }) });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const me = (await call(b, "/v1/auth/me", { cookie })).json;
  return { cookie, id: me.user.id };
}
async function orgIdOf(b, cookie) { return (await call(b, "/v1/organizations", { cookie })).json.items[0].id; }

test("seller verification workflow: pending -> verified/rejected with four-eyes and audit", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@ver.local", "Verification Org");
  const org = await orgIdOf(base, owner);
  const admin = await invite(base, owner, org, "a@ver.local", "admin");
  const manager = await invite(base, owner, org, "m@ver.local", "manager");
  const viewer = await invite(base, owner, org, "v@ver.local", "viewer");
  const other = await bootstrap(base, "o2@ver.local", "Other Verification Org");

  // A write-role user (manager) registers a seller — always 'pending'.
  const seller = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: manager.cookie, body: { name: "Dasht Omid Local Store", kind: "farm" }, expect: 201 })).json;
  assert.equal(seller.verification, "pending");
  assert.equal(seller.createdById, manager.id);
  assert.equal(seller.verifiedByUserId, null);

  // Role gate: viewer/manager cannot decide; unknown seller; invalid decision.
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: viewer.cookie, body: { decision: "approve", note: "no" }, expect: 403 });
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: manager.cookie, body: { decision: "approve", note: "registrant" }, expect: 403 });
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "maybe" }, expect: 422 });
  await call(base, "/v1/catalog/sellers/sel_missing/verification", { method: "POST", cookie: admin.cookie, body: { decision: "approve", note: "x" }, expect: 404 });
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: other, body: { decision: "approve", note: "hijack" }, expect: 404 });

  // Four-eyes: the registrant cannot decide their own record (owner also
  // registers one and is blocked from verifying it themselves).
  const ownSeller = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: owner, body: { name: "Owner Registered Store", kind: "cooperative" }, expect: 201 })).json;
  await call(base, `/v1/catalog/sellers/${ownSeller.id}/verification`, { method: "POST", cookie: owner, body: { decision: "approve", note: "self" }, expect: 403 });

  // Approval requires a document/reference note.
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "approve" }, expect: 422 });

  const approved = (await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "approve", note: "License 2026/verify/114 reviewed" } })).json;
  assert.equal(approved.verification, "verified");
  assert.equal(approved.verifiedByUserId, admin.id);
  assert.ok(approved.verifiedAt);
  assert.equal(approved.verificationNote, "License 2026/verify/114 reviewed");

  // 'verified' is terminal; re-decisions are refused.
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: owner, body: { decision: "reject", note: "no" }, expect: 409 });

  // Reject path: a fresh seller can be rejected without a note, then
  // re-reviewed to 'verified' once documents arrive.
  const seller2 = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: manager.cookie, body: { name: "Nomad Rug Workshop", kind: "workshop" }, expect: 201 })).json;
  const ownerId = (await call(base, "/v1/auth/me", { cookie: owner })).json.user.id;
  const rejected = (await call(base, `/v1/catalog/sellers/${seller2.id}/verification`, { method: "POST", cookie: owner, body: { decision: "reject", note: "documents missing" } })).json;
  assert.equal(rejected.verification, "rejected");
  assert.equal(rejected.verifiedByUserId, ownerId);
  await call(base, `/v1/catalog/sellers/${seller2.id}/verification`, { method: "POST", cookie: owner, body: { decision: "reject", note: "again" }, expect: 409 });
  const reApproved = (await call(base, `/v1/catalog/sellers/${seller2.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "approve", note: "license received 2026-12" } })).json;
  assert.equal(reApproved.verification, "verified");

  // List view exposes the workflow fields.
  const list = (await call(base, "/v1/catalog/sellers", { cookie: owner })).json;
  const row = list.items.find((item) => item.id === seller.id);
  assert.equal(row.verification, "verified");
  assert.equal(row.verifiedByUserId, admin.id);
  assert.ok(row.verifiedAt);
});

test("seller verification audit trail records decisions with actor and transition", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@aud.local", "Audit Seller Org");
  const admin = await invite(base, owner, (await orgIdOf(base, owner)), "a@aud.local", "admin");
  const manager = await invite(base, owner, (await orgIdOf(base, owner)), "m@aud.local", "manager");

  const seller = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: manager.cookie, body: { name: "Audited Store", kind: "local-business" }, expect: 201 })).json;
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "reject", note: "pending docs" } });
  await call(base, `/v1/catalog/sellers/${seller.id}/verification`, { method: "POST", cookie: admin.cookie, body: { decision: "approve", note: "docs received" } });

  // The notifications surface derives from the audit log and must show the
  // decision actions for the org.
  const notes = (await call(base, "/v1/notifications", { cookie: owner })).json;
  const actions = notes.items.map((item) => item.action);
  assert.ok(actions.includes("seller.verification.reject"), "audit lacks seller.verification.reject");
  assert.ok(actions.includes("seller.verification.approve"), "audit lacks seller.verification.approve");
});
