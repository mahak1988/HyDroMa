/**
 * S7 wave (NOJIN SHIELD) — unified-host security headers (finding F-09, U-04).
 * The production host factory `createUnifiedHost` is exercised against a fixture
 * tree so the committed header set is test-enforced, not just claimed:
 * HTML responses deny framing + carry the inline-safe CSP subset; every static
 * and error response pins a referrer policy and `nosniff`.
 * Run: node --test scripts/unified-serve.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createUnifiedHost } from "./unified-serve.mjs";
import { request as httpRequest } from "node:http";

async function makeHost(t) {
  const root = await mkdtemp(path.join(tmpdir(), "nojin-host-"));
  const dist = path.join(root, "apps", "testapp", "dist");
  await mkdir(path.join(dist, "assets"), { recursive: true });
  // brandapp intentionally has no dist directory — exercises the 404 path.
  await writeFile(
    path.join(root, "apps.json"),
    JSON.stringify([
      { id: "testapp", path: "/", status: "live" },
      { id: "brandapp", path: "/brand/", status: "live" },
    ]),
  );
  await writeFile(path.join(dist, "index.html"), "<!doctype html><html><body>fixture</body></html>");
  await writeFile(path.join(dist, "assets", "app-abc123.js"), "export const x = 1;\n");
  const server = createUnifiedHost({ root, appsFile: path.join(root, "apps.json") });
  t.after(() => { server.closeAllConnections(); server.close(); });
  server.unref();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${server.address().port}`;
}

test("S7 host: HTML responses deny framing and carry the inline-safe CSP subset", async (t) => {
  const base = await makeHost(t);
  const res = await fetch(base);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/html/u);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("content-security-policy"), "frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
});

test("S7 host: static assets carry nosniff + referrer policy, without HTML-only headers", async (t) => {
  const base = await makeHost(t);
  const res = await fetch(`${base}/assets/app-abc123.js`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(res.headers.get("x-frame-options"), null);
  assert.equal(res.headers.get("content-security-policy"), null);
});

test("S7 host: 404 and proxy-failure responses are not sniffable either", async (t) => {
  const base = await makeHost(t);
  // brandapp has no dist tree: unknown and known paths alike fall through to 404.
  const notFound = await fetch(`${base}/brand/no/such/file`);
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get("x-content-type-options"), "nosniff");
  assert.equal(notFound.headers.get("referrer-policy"), "strict-origin-when-cross-origin");

  const proxy = await fetch(`${base}/api/v1/models`);
  assert.equal(proxy.status, 502);
  assert.equal(proxy.headers.get("x-content-type-options"), "nosniff");
  assert.equal(proxy.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(await proxy.text(), /api_unavailable/u);
});

test("S7 host: path traversal never escapes the dist tree", async (t) => {
  const base = await makeHost(t);
  // fetch() normalizes `..` before sending, so exercise the raw wire path with
  // http.request — the server itself must reject it via the resolveAsset guard.
  const { port } = new URL(base);
  const body = await new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path: "/..%2f..%2fapps.json", method: "GET" }, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => resolve({ status: res.statusCode, text: data }));
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal(body.status, 404);
  // The 404 body echoes the raw URL; the fixture FILE must not be served.
  assert.equal(body.text.includes("brandapp"), false, "fixture apps.json content must not leak");
});

test("S7 host: bare app prefix still redirects with a referrer policy", async (t) => {
  const base = await makeHost(t);
  const res = await fetch(`${base}/brand`, { redirect: "manual" });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), "/brand/");
  assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
});
