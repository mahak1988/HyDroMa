/**
 * Platform capability gate (owner directive 2026-12-03: تأیید مالک برای
 * فعال‌سازی پرداخت/HCI). A write-role user requests activation of 'payment'
 * or 'hic'; ONLY the configured platform owner decides approve|reject; the
 * gate fails closed when no platform owner is configured; every decision is
 * audited; runtimes stay honest (no payment runtime, HIC stays INACTIVE).
 * Run: node --test services/api/tests/platform-capability-gate.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { openDatabase } from "../src/db.mjs";
import { createApp } from "../src/server.mjs";

const PASS = "correct-horse-battery";
const OWNER_EMAIL = "platform-owner@naroon.example";

const mk = async (t, { platformOwnerEmails = [OWNER_EMAIL] } = {}) => {
  const db = openDatabase(":memory:");
  const options = { db };
  if (platformOwnerEmails !== undefined) options.platformOwnerEmails = platformOwnerEmails;
  const s = createServer(createApp(options));
  t.after(() => { s.closeAllConnections(); s.close(); });
  s.unref();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${s.address().port}`;
};
async function call(b, p, { method = "GET", body, cookie, expect = 200 } = {}) {
  const r = await fetch(b + p, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  assert.equal(r.status, expect, `${method} ${p} -> ${r.status}: ${text.slice(0, 300)}`); return { json, headers: r.headers };
}
const ck = (h) => h.get("set-cookie").split(";")[0];
const bootstrap = async (b, e, o) => ck((await call(b, "/v1/auth/register", { method: "POST", body: { email: e, name: e, password: PASS, organizationName: o }, expect: 201 })).headers);
async function invite(b, owner, org, email, role) {
  const inv = (await call(b, `/v1/organizations/${org}/members`, { method: "POST", cookie: owner, body: { email, role }, expect: 201 })).json;
  const r = await fetch(b + "/v1/auth/accept-invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: inv.inviteToken, password: "disposable-pass-1" }) });
  return r.headers.get("set-cookie").split(";")[0];
}
async function orgIdOf(b, cookie) { return (await call(b, "/v1/organizations", { cookie })).json.items[0].id; }

test("capability gate: locked by default, write-role request, platform-owner approval for hic", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@cap.local", "Capability Org");
  const org = await orgIdOf(base, owner);
  const viewer = await invite(base, owner, org, "v@cap.local", "viewer");

  // Unauthenticated reads are refused; the gate starts locked.
  await call(base, "/v1/platform/capabilities", { expect: 401 });
  const initial = (await call(base, "/v1/platform/capabilities", { cookie: owner })).json;
  assert.equal(initial.ownerConfigured, true);
  const hic0 = initial.items.find((item) => item.capability === "hic");
  const pay0 = initial.items.find((item) => item.capability === "payment");
  assert.equal(hic0.gateStatus, "locked");
  assert.equal(hic0.runtimeStatus, "INACTIVE");
  assert.equal(pay0.gateStatus, "locked");
  assert.equal(pay0.runtimeStatus, "NOT_IMPLEMENTED");

  // Only a write role can request activation.
  await call(base, "/v1/platform/capabilities/hic/activation-requests", { method: "POST", cookie: viewer, body: { note: "viewer" }, expect: 403 });
  await call(base, "/v1/platform/capabilities/bitcoin/activation-requests", { method: "POST", cookie: owner, body: {}, expect: 404 });

  const requested = (await call(base, "/v1/platform/capabilities/hic/activation-requests", { method: "POST", cookie: owner, body: { note: "governance review complete on our side" }, expect: 201 })).json;
  assert.equal(requested.gateStatus, "requested");
  assert.ok(requested.request.requestedByUserId);

  // A duplicate open request is refused.
  await call(base, "/v1/platform/capabilities/hic/activation-requests", { method: "POST", cookie: owner, body: {}, expect: 409 });

  // Decisions belong to the platform owner only. The platform owner's own
  // account is registered on the platform like any other user — the AUTHORITY
  // comes from the configured email allowlist.
  await call(base, `/v1/platform/capabilities/requests/${requested.request.id}/decision`, { method: "POST", cookie: owner, body: { decision: "approve" }, expect: 403 });
  const platformOwner = ck((await call(base, "/v1/auth/register", { method: "POST", body: { email: OWNER_EMAIL, name: "Naroon Platform Owner", password: PASS, organizationName: "Naroon Platform" }, expect: 201 })).headers);
  const approved = (await call(base, `/v1/platform/capabilities/requests/${requested.request.id}/decision`, { method: "POST", cookie: platformOwner, body: { decision: "approve", note: "Owner decision 2026-12-03" }, expect: 200 })).json;
  assert.equal(approved.gateStatus, "approved");
  assert.equal(approved.request.decisionNote, "Owner decision 2026-12-03");

  // After approval no further request is possible; the decided request is final.
  await call(base, "/v1/platform/capabilities/hic/activation-requests", { method: "POST", cookie: owner, body: {}, expect: 409 });
  await call(base, `/v1/platform/capabilities/requests/${requested.request.id}/decision`, { method: "POST", cookie: platformOwner, body: { decision: "reject" }, expect: 409 });

  // HIC runtime honesty: still INACTIVE, governance approval recorded, the
  // governance requirement drops off the remaining list, D-15/D-24/D-14 stay.
  const hic = (await call(base, "/v1/hic/status", { cookie: owner })).json;
  assert.equal(hic.status, "INACTIVE");
  assert.equal(hic.issuable, false);
  assert.equal(hic.governanceStatus, "OWNER_APPROVAL_RECORDED");
  assert.equal(hic.activationGate.gateStatus, "approved");
  assert.ok(!hic.activationGate.remainingActivationRequirements.includes("Explicit governance activation separate from this mission"));
  assert.ok(hic.activationGate.remainingActivationRequirements.some((item) => item.includes("D-15")));
  assert.ok(hic.activationGate.remainingActivationRequirements.some((item) => item.includes("D-14")));

  // Platform-level decision audit rows carry no org_id; the requester org sees
  // only its own request audit.
  const notes = (await call(base, "/v1/notifications", { cookie: owner })).json;
  const actions = notes.items.map((item) => item.action);
  assert.ok(actions.includes("platform.capability.request"));
  void org;
});

test("capability gate fails closed without a configured platform owner and records rejections", async (t) => {
  const noOwner = await mk(t, { platformOwnerEmails: [] });
  const owner0 = await bootstrap(noOwner, "own@nc.local", "No-Config Org");
  const request0 = (await call(noOwner, "/v1/platform/capabilities/payment/activation-requests", { method: "POST", cookie: owner0, body: { note: "please" }, expect: 201 })).json;
  assert.equal(request0.gateStatus, "requested");
  // Even with an open request, decisions are impossible — the gate stays shut.
  await call(noOwner, `/v1/platform/capabilities/requests/${request0.request.id}/decision`, { method: "POST", cookie: owner0, body: { decision: "approve" }, expect: 503 });
  const state0 = (await call(noOwner, "/v1/platform/capabilities", { cookie: owner0 })).json;
  assert.equal(state0.ownerConfigured, false);
  assert.equal(state0.items.find((item) => item.capability === "payment").gateStatus, "requested");
  assert.equal(state0.items.find((item) => item.capability === "payment").runtimeStatus, "NOT_IMPLEMENTED");

  // Rejection path with a configured owner: reject, then a new request may open.
  const base = await mk(t);
  const owner = await bootstrap(base, "own@rj.local", "Reject Org");
  const request = (await call(base, "/v1/platform/capabilities/payment/activation-requests", { method: "POST", cookie: owner, body: { note: "need payments" }, expect: 201 })).json;
  const ownerCookie = ck((await call(base, "/v1/auth/register", { method: "POST", body: { email: OWNER_EMAIL, name: "Naroon Platform Owner 2", password: PASS, organizationName: "Naroon Platform 2" }, expect: 201 })).headers);
  const rejected = (await call(base, `/v1/platform/capabilities/requests/${request.request.id}/decision`, { method: "POST", cookie: ownerCookie, body: { decision: "reject", note: "payment runtime is not implemented" }, expect: 200 })).json;
  assert.equal(rejected.gateStatus, "rejected");
  const reopened = (await call(base, "/v1/platform/capabilities/payment/activation-requests", { method: "POST", cookie: owner, body: { note: "re-request after docs" }, expect: 201 })).json;
  assert.equal(reopened.gateStatus, "requested");
  // The payment runtime does not exist and is never simulated.
  await call(base, "/v1/payments", { cookie: owner, expect: 404 });
});
