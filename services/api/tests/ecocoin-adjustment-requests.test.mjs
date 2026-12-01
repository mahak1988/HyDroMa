/**
 * Four-eyes EcoCoin adjustment flow (Phase 3.65) — the server side of the
 * published api-client contract: REQUEST → APPROVE/REJECT → EXECUTE with a
 * deterministic ledger reference (adjustment-exec:<id>) and replay safety.
 * Real service + SQLite.
 * Run: node --test services/api/tests/ecocoin-adjustment-requests.test.mjs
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

test("four-eyes adjustments: request -> approve -> execute, replay-safe", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@adj.local", "Adjust Org");
  const org = await orgIdOf(base, owner);
  const ownerId = (await call(base, "/v1/auth/me", { cookie: owner })).json.user.id;
  const admin = await invite(base, owner, org, "a@adj.local", "admin");
  const member = await invite(base, owner, org, "m@adj.local", "member");

  // Validation and viewer-role refusal on request.
  await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: owner, body: { targetUserId: member.id, amount: 5, entryType: "gift", reason: "nope" }, expect: 422 });
  await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: owner, body: { targetUserId: member.id, amount: 0, entryType: "credit", reason: "nope" }, expect: 422 });
  await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: member.cookie, body: { targetUserId: member.id, amount: 5, entryType: "credit", reason: "viewer cannot" }, expect: 403 });

  // The manager requests a credit for the member (frozen fields).
  const request = (await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: admin.cookie, body: {
    targetUserId: member.id, amount: 25, entryType: "credit", reason: "manual correction for missed reward",
  }, expect: 201 })).json;
  assert.equal(request.status, "requested");
  assert.equal(request.amount, 25);
  assert.equal(request.targetUserId, member.id);
  assert.equal(request.requestedBy, admin.id);
  assert.equal(request.executionReference, null);

  // Not decidable before approval; the requester cannot self-approve.
  await call(base, `/v1/ecocoin/adjustment-requests/${request.id}/execute`, { method: "POST", cookie: owner, expect: 409 });
  await call(base, `/v1/ecocoin/adjustment-requests/${request.id}/approve`, { method: "POST", cookie: admin.cookie, body: { note: "self" }, expect: 403 });

  // A DIFFERENT owner/admin approves, then executes.
  const approved = (await call(base, `/v1/ecocoin/adjustment-requests/${request.id}/approve`, { method: "POST", cookie: owner, body: { note: "verified against ledger" } })).json;
  assert.equal(approved.status, "approved");
  assert.equal(approved.approverId, ownerId);
  assert.equal(approved.decisionNote, "verified against ledger");

  const executed = (await call(base, `/v1/ecocoin/adjustment-requests/${request.id}/execute`, { method: "POST", cookie: owner, expect: 201 })).json;
  assert.equal(executed.request.status, "executed");
  assert.equal(executed.request.executionReference, `adjustment-exec:${request.id}`);
  assert.equal(executed.entry.entryType, "credit");
  assert.equal(executed.entry.amount, 25);
  assert.equal(executed.entry.reference, `adjustment-exec:${request.id}`);
  assert.equal(executed.duplicate, false);

  // Replay is a no-op with the same entry and duplicate: true.
  const replay = (await call(base, `/v1/ecocoin/adjustment-requests/${request.id}/execute`, { method: "POST", cookie: owner })).json;
  assert.equal(replay.duplicate, true);
  assert.equal(replay.entry.id, executed.entry.id);

  // The ledger balance reflects exactly one credit.
  const balance = (await call(base, `/v1/ecocoin/balance?userId=${member.id}`, { cookie: owner })).json;
  assert.equal(balance.balance, 25);

  // Listed for the org; another org sees nothing.
  assert.equal((await call(base, "/v1/ecocoin/adjustment-requests", { cookie: owner })).json.total, 1);
  const other = await bootstrap(base, "b@adj.local", "Other Adjust Org");
  assert.equal((await call(base, "/v1/ecocoin/adjustment-requests", { cookie: other })).json.total, 0);
});

test("four-eyes adjustments: reject path and debit execution", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own2@adj.local", "Adjust Org Two");
  const org = await orgIdOf(base, owner);
  const admin = await invite(base, owner, org, "a2@adj.local", "admin");
  const member = await invite(base, owner, org, "m2@adj.local", "member");

  const credit = (await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: admin.cookie, body: {
    targetUserId: member.id, amount: 10, entryType: "credit", reason: "goodwill credit",
  }, expect: 201 })).json;
  const rejected = (await call(base, `/v1/ecocoin/adjustment-requests/${credit.id}/reject`, { method: "POST", cookie: owner, body: { note: "policy does not allow" } })).json;
  assert.equal(rejected.status, "rejected");
  await call(base, `/v1/ecocoin/adjustment-requests/${credit.id}/execute`, { method: "POST", cookie: owner, expect: 409 });

  // Seed a balance via a direct owner adjustment, then request a debit correction.
  await call(base, "/v1/ecocoin/adjustments", { method: "POST", cookie: owner, body: { userId: member.id, amount: 40, entryType: "credit", reason: "initial balance" }, expect: 201 });
  const debit = (await call(base, "/v1/ecocoin/adjustment-requests", { method: "POST", cookie: admin.cookie, body: {
    targetUserId: member.id, amount: 15, entryType: "debit", reason: "reverse mistaken credit",
  }, expect: 201 })).json;
  await call(base, `/v1/ecocoin/adjustment-requests/${debit.id}/approve`, { method: "POST", cookie: owner });
  const executed = (await call(base, `/v1/ecocoin/adjustment-requests/${debit.id}/execute`, { method: "POST", cookie: owner, expect: 201 })).json;
  assert.equal(executed.entry.entryType, "debit");
  assert.equal(executed.entry.amount, 15);
  const balance = (await call(base, `/v1/ecocoin/balance?userId=${member.id}`, { cookie: owner })).json;
  assert.equal(balance.balance, 25);
});
