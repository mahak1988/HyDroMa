/**
 * catalog domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerCatalogRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ------------------------------- runs -------------------------------- */

  route("GET", /^\/v1\/runs$/u, async (req, res, ctx) => {
    const orgId = membershipsOf(ctx.user.id)[0]?.org_id;
    if (!orgId) return json(res, 200, { items: [], nextCursor: null, total: 0 });
    const rows = db
      .prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = 'runs' ORDER BY created_at DESC LIMIT 200")
      .all(orgId);
    const items = rows.map((row) => ({ id: row.id, ...JSON.parse(row.data), createdAt: row.created_at }));
    return json(res, 200, { items, nextCursor: null, total: items.length });
  }, { auth: true });

  /* ------------------------------ catalog ------------------------------- */

  route("GET", /^\/v1\/catalog\/categories$/u, async (req, res) => {
    const rows = db.prepare("SELECT * FROM categories ORDER BY COALESCE(parent_id, ''), label_key").all();
    return json(res, 200, {
      items: rows.map((row) => ({ id: row.id, parentId: row.parent_id, labelKey: row.label_key })),
      nextCursor: null,
      total: rows.length,
    });
  }, { auth: true });


  route("GET", /^\/v1\/catalog\/sellers$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM sellers WHERE org_id = ? ORDER BY name").all(scope.orgId);
    return json(res, 200, {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        kind: row.kind,
        country: row.country,
        region: row.region,
        verification: row.verification,
        summary: row.summary,
      })),
      nextCursor: null,
      total: rows.length,
    });
  }, { auth: true });

  route("GET", /^\/v1\/catalog\/products$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM products WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    return json(res, 200, {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        sellerId: row.seller_id,
        categoryId: row.category_id,
        name: row.name,
        price: { amountMinor: row.price_minor, currency: row.currency },
        unit: row.unit,
        stock: row.stock,
      })),
      nextCursor: null,
      total: rows.length,
    });
  }, { auth: true });

  route("POST", /^\/v1\/catalog\/products$/u, async (req, res, ctx) => {
    const body = await readJson(req);
    const orgId = str(body.organizationId) || membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot create products.");

    const name = str(body.name, 160);
    const priceMinor = Number(body.priceMinor);
    if (name.length < 2) return fail(res, 422, "invalid_name", "A product name is required.");
    if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) return fail(res, 422, "invalid_price", "priceMinor must be an integer.");

    const id = newId("prd");
    db.prepare(
      "INSERT INTO products (id, org_id, seller_id, category_id, slug, name, price_minor, currency, unit, stock, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      orgId,
      str(body.sellerId) || null,
      str(body.categoryId) || null,
      slugify(name),
      name,
      priceMinor,
      str(body.currency) || "IRR",
      str(body.unit) || "kg",
      Number.isSafeInteger(body.stock) ? body.stock : 0,
      now(),
    );
    audit(db, { orgId, actorId: ctx.user.id, action: "product.create", entity: "product", entityId: id });
    return json(res, 201, { id, name, price: { amountMinor: priceMinor, currency: str(body.currency) || "IRR" } });
  }, { auth: true });
}
