/**
 * Marketplace catalog backend completion (owner directive 2026-12-03):
 * user-registered sellers (POST/PATCH /v1/catalog/sellers), persisted product
 * updates (PATCH /v1/catalog/products/:id) and product filters.
 * Real service + SQLite.
 * Run: node --test services/api/tests/catalog.test.mjs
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

test("sellers are user-registered, org-scoped, and start pending", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@shop.local", "Market Org");
  const org = await orgIdOf(base, owner);

  // Validation.
  await call(base, "/v1/catalog/sellers", { method: "POST", cookie: owner, body: { name: "x" }, expect: 422 });
  await call(base, "/v1/catalog/sellers", { method: "POST", cookie: owner, body: { name: "Valid Name", kind: "empire" }, expect: 422 });

  // A user registers their own store — verification starts 'pending', never self-verified.
  const seller = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: owner, body: {
    name: "کوشش دشت امید", kind: "farm", region: "Sistan", summary: "لوکال گندم و حبوبات",
  }, expect: 201 })).json;
  assert.equal(seller.verification, "pending");
  assert.equal(seller.kind, "farm");
  assert.ok(seller.slug.length > 0);

  // A member without a write role cannot register a store.
  const member = await invite(base, owner, org, "v@shop.local", "viewer");
  await call(base, "/v1/catalog/sellers", { method: "POST", cookie: member.cookie, body: { name: "Nope Store" }, expect: 403 });

  // PATCH updates profile fields only.
  const patched = (await call(base, `/v1/catalog/sellers/${seller.id}`, { method: "PATCH", cookie: owner, body: { region: "Sistan-o-Baluchestan", summary: "غلات، حبوبات" } })).json;
  assert.equal(patched.region, "Sistan-o-Baluchestan");
  await call(base, `/v1/catalog/sellers/${seller.id}`, { method: "PATCH", cookie: owner, body: { kind: "empire" }, expect: 422 });

  // Tenant isolation: another org sees nothing and cannot touch the record.
  const other = await bootstrap(base, "b@shop.local", "Other Market Org");
  assert.equal((await call(base, "/v1/catalog/sellers", { cookie: other })).json.total, 0);
  await call(base, `/v1/catalog/sellers/${seller.id}`, { method: "PATCH", cookie: other, body: { name: "Hijack" }, expect: 404 });
});

test("products: create, filter, and persist updates (stock/price/seller)", async (t) => {
  const base = await mk(t);
  const owner = await bootstrap(base, "own@prd.local", "Product Org");
  const org = await orgIdOf(base, owner);

  const seller = (await call(base, "/v1/catalog/sellers", { method: "POST", cookie: owner, body: { name: "Kondor Village Store", kind: "cooperative" }, expect: 201 })).json;
  const wheat = (await call(base, "/v1/catalog/products", { method: "POST", cookie: owner, body: {
    name: "Wheat flour 10kg", priceMinor: 450000, currency: "IRR", unit: "bag", stock: 40, sellerId: seller.id,
  }, expect: 201 })).json;
  const saffron = (await call(base, "/v1/catalog/products", { method: "POST", cookie: owner, body: {
    name: "Saffron 1g", priceMinor: 9000000, currency: "IRR", unit: "piece", stock: 100, sellerId: seller.id,
  }, expect: 201 })).json;
  // Unknown references are refused.
  await call(base, "/v1/catalog/products", { method: "POST", cookie: owner, body: {
    name: "Ghost product", priceMinor: 1, sellerId: "sel_missing",
  }, expect: 404 });
  await call(base, "/v1/catalog/products", { method: "POST", cookie: owner, body: {
    name: "Ghost category", priceMinor: 1, categoryId: "cat.missing",
  }, expect: 404 });

  // Filters: sellerId and q.
  assert.equal((await call(base, `/v1/catalog/products?sellerId=${seller.id}`, { cookie: owner })).json.total, 2);
  assert.equal((await call(base, "/v1/catalog/products?q=saffron", { cookie: owner })).json.total, 1);
  assert.equal((await call(base, "/v1/catalog/products?q=zzz-none", { cookie: owner })).json.total, 0);

  // PATCH persists a stock change (the seller dashboard path).
  const updated = (await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: owner, body: { stock: 37 } })).json;
  assert.equal(updated.stock, 37);
  const reread = (await call(base, `/v1/catalog/products?sellerId=${seller.id}`, { cookie: owner })).json;
  assert.equal(reread.items.find((item) => item.id === wheat.id).stock, 37);

  // PATCH validates price/stock and seller assignment.
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: owner, body: { stock: -1 }, expect: 422 });
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: owner, body: { priceMinor: -5 }, expect: 422 });
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: owner, body: { sellerId: "sel_missing" }, expect: 404 });
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: owner, body: { categoryId: "cat.missing" }, expect: 404 });

  // Viewer role cannot update products.
  const member = await invite(base, owner, org, "v@prd.local", "viewer");
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: member.cookie, body: { stock: 1 }, expect: 403 });

  // Tenant isolation on PATCH and reads.
  const other = await bootstrap(base, "b@prd.local", "Other Product Org");
  await call(base, `/v1/catalog/products/${wheat.id}`, { method: "PATCH", cookie: other, body: { stock: 0 }, expect: 404 });
  assert.equal((await call(base, "/v1/catalog/products", { cookie: other })).json.total, 0);
});
