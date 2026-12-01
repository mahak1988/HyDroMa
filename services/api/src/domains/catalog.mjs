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
        verifiedByUserId: row.verified_by ?? null,
        verifiedAt: row.verified_at ?? null,
        verificationNote: row.verification_note || null,
        createdById: row.created_by ?? null,
        summary: row.summary,
      })),
      nextCursor: null,
      total: rows.length,
    });
  }, { auth: true });

  route("GET", /^\/v1\/catalog\/products$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    // Optional filters so the marketplace catalog/dashboard can be served by
    // the API directly: by seller, by category and by free-text name search.
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    const sellerId = str(url.searchParams.get("sellerId") ?? "", 80);
    if (sellerId) { where.push("seller_id = ?"); params.push(sellerId); }
    const categoryId = str(url.searchParams.get("categoryId") ?? "", 80);
    if (categoryId) { where.push("category_id = ?"); params.push(categoryId); }
    const q = str(url.searchParams.get("q") ?? "", 80);
    if (q) { where.push("name LIKE ?"); params.push(`%${q}%`); }
    const rows = db.prepare(`SELECT * FROM products WHERE ${where.join(" AND ")} ORDER BY created_at DESC`).all(...params);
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

    const sellerId = str(body.sellerId) || null;
    if (sellerId && !db.prepare("SELECT id FROM sellers WHERE id = ? AND org_id = ?").get(sellerId, orgId)) {
      return fail(res, 404, "not_found", "Seller not found in this organization.");
    }
    const categoryId = str(body.categoryId) || null;
    if (categoryId && !db.prepare("SELECT id FROM categories WHERE id = ?").get(categoryId)) {
      return fail(res, 404, "not_found", "Category not found.");
    }

    const id = newId("prd");
    db.prepare(
      "INSERT INTO products (id, org_id, seller_id, category_id, slug, name, price_minor, currency, unit, stock, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      orgId,
      sellerId,
      categoryId,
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

  route("PATCH", /^\/v1\/catalog\/products\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update products.");
    const row = db.prepare("SELECT * FROM products WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Product not found.");
    const body = await readJson(req);
    const patch = {};
    if (body.name !== undefined) {
      const name = str(body.name, 160);
      if (name.length < 2) return fail(res, 422, "invalid_name", "A product name is required.");
      patch.name = name;
    }
    if (body.priceMinor !== undefined) {
      const priceMinor = Number(body.priceMinor);
      if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) return fail(res, 422, "invalid_price", "priceMinor must be an integer.");
      patch.priceMinor = priceMinor;
    }
    if (body.currency !== undefined) patch.currency = str(body.currency, 8) || row.currency;
    if (body.unit !== undefined) patch.unit = str(body.unit, 24) || row.unit;
    if (body.stock !== undefined) {
      const stock = Number(body.stock);
      if (!Number.isSafeInteger(stock) || stock < 0) return fail(res, 422, "invalid_stock", "stock must be a non-negative integer.");
      patch.stock = stock;
    }
    if (body.sellerId !== undefined) {
      const sellerId = str(body.sellerId, 80) || null;
      if (sellerId && !db.prepare("SELECT id FROM sellers WHERE id = ? AND org_id = ?").get(sellerId, scope.orgId)) {
        return fail(res, 404, "not_found", "Seller not found in this organization.");
      }
      patch.sellerId = sellerId;
    }
    if (body.categoryId !== undefined) {
      const categoryId = str(body.categoryId, 80) || null;
      if (categoryId && !db.prepare("SELECT id FROM categories WHERE id = ?").get(categoryId)) {
        return fail(res, 404, "not_found", "Category not found.");
      }
      patch.categoryId = categoryId;
    }
    const currency = patch.currency ?? row.currency;
    db.prepare("UPDATE products SET name = ?, price_minor = ?, currency = ?, unit = ?, stock = ?, seller_id = ?, category_id = ? WHERE id = ?").run(
      patch.name ?? row.name,
      patch.priceMinor ?? row.price_minor,
      currency,
      patch.unit ?? row.unit,
      patch.stock ?? row.stock,
      patch.sellerId !== undefined ? patch.sellerId : row.seller_id,
      patch.categoryId !== undefined ? patch.categoryId : row.category_id,
      row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "product.update", entity: "product", entityId: row.id, detail: { stock: patch.stock ?? row.stock } });
    const fresh = db.prepare("SELECT * FROM products WHERE id = ?").get(row.id);
    return json(res, 200, {
      id: fresh.id,
      slug: fresh.slug,
      sellerId: fresh.seller_id,
      categoryId: fresh.category_id,
      name: fresh.name,
      price: { amountMinor: fresh.price_minor, currency: fresh.currency },
      unit: fresh.unit,
      stock: fresh.stock,
    });
  }, { auth: true });

  /* ------------------------- seller registration -------------------------- */
  //
  // Sellers are USER-registered records (owner directive 2026-12-03: the
  // platform owner operates the platform only — store data comes from users).
  // A new seller is always verification 'pending': verification is never
  // self-claimed and stays an explicit governance step.
  const SELLER_KINDS = new Set([
    "rural-producer", "nomadic-community", "cooperative", "farm", "workshop",
    "service", "local-business", "equipment-supplier", "service-provider",
    "tourism-operator", "other",
  ]);

  const sellerView = (row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    country: row.country,
    region: row.region,
    verification: row.verification,
    verifiedByUserId: row.verified_by ?? null,
    verifiedAt: row.verified_at ?? null,
    verificationNote: row.verification_note || null,
    createdById: row.created_by ?? null,
    summary: row.summary,
  });

  route("POST", /^\/v1\/catalog\/sellers$/u, async (req, res, ctx) => {
    const body = await readJson(req);
    const orgId = str(body.organizationId) || membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot register a seller.");

    const name = str(body.name, 160);
    if (name.length < 2) return fail(res, 422, "invalid_name", "A seller name is required.");
    const kind = str(body.kind, 40) || "other";
    if (!SELLER_KINDS.has(kind)) {
      return fail(res, 422, "invalid_kind", "Unknown seller kind (rural-producer, nomadic-community, cooperative, farm, workshop, service, local-business, equipment-supplier, service-provider, tourism-operator or other).");
    }
    const baseSlug = slugify(name) || newId("sel");
    let slug = baseSlug;
    for (let attempt = 1; db.prepare("SELECT id FROM sellers WHERE slug = ?").get(slug); attempt += 1) {
      if (attempt > 20) return fail(res, 409, "slug_taken", "Could not derive a unique slug from this name.");
      slug = `${baseSlug}-${attempt}`;
    }
    const id = newId("sel");
    db.prepare(
      "INSERT INTO sellers (id, org_id, slug, name, kind, country, region, verification, summary, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
    ).run(id, orgId, slug, name, kind, str(body.country, 8) || "IR", str(body.region, 120) || "", str(body.summary, 600) || "", ctx.user.id, now());
    audit(db, { orgId, actorId: ctx.user.id, action: "seller.create", entity: "seller", entityId: id, detail: { slug, kind, verification: "pending" } });
    return json(res, 201, sellerView(db.prepare("SELECT * FROM sellers WHERE id = ?").get(id)));
  }, { auth: true });

  route("PATCH", /^\/v1\/catalog\/sellers\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update sellers.");
    const row = db.prepare("SELECT * FROM sellers WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Seller not found.");
    const body = await readJson(req);
    const patch = {};
    if (body.name !== undefined) {
      const name = str(body.name, 160);
      if (name.length < 2) return fail(res, 422, "invalid_name", "A seller name is required.");
      patch.name = name;
    }
    if (body.kind !== undefined) {
      const kind = str(body.kind, 40) || row.kind;
      if (!SELLER_KINDS.has(kind)) return fail(res, 422, "invalid_kind", "Unknown seller kind.");
      patch.kind = kind;
    }
    if (body.region !== undefined) patch.region = str(body.region, 120);
    if (body.summary !== undefined) patch.summary = str(body.summary, 600);
    db.prepare("UPDATE sellers SET name = ?, kind = ?, region = ?, summary = ? WHERE id = ?").run(
      patch.name ?? row.name,
      patch.kind ?? row.kind,
      patch.region !== undefined ? patch.region : row.region,
      patch.summary !== undefined ? patch.summary : row.summary,
      row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "seller.update", entity: "seller", entityId: row.id });
    return json(res, 200, sellerView(db.prepare("SELECT * FROM sellers WHERE id = ?").get(row.id)));
  }, { auth: true });

  /* ----------------------- seller verification workflow -------------------- */
  //
  // Seller verification (owner directive: گردش‌کار تأیید فروشندگان) is an
  // explicit governance step, never self-claimed. Lifecycle: a user-registered
  // seller starts 'pending'; an owner/admin DECIDES approve|reject through
  // POST /v1/catalog/sellers/:id/verification with a note; four-eyes applies —
  // the deciding user must differ from the seller's registrant when the
  // registrant is known. A rejected seller can be re-reviewed to 'verified'
  // once documents arrive; 'verified' is terminal (no auto-revoke).
  // Every decision is audited with the deciding user, the note and the prior
  // state, and the catalog views expose who verified what and when.
  const SELLER_VERIFICATION_TRANSITIONS = {
    pending: ["verified", "rejected"],
    rejected: ["verified"],
    verified: [],
  };

  route("POST", /^\/v1\/catalog\/sellers\/(?<id>[\w-]+)\/verification$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) {
      return fail(res, 403, "forbidden", "Only the organization owner or an admin can decide seller verification.");
    }
    const row = db.prepare("SELECT * FROM sellers WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Seller not found.");
    const body = await readJson(req);
    const decision = str(body.decision, 10);
    if (!["approve", "reject"].includes(decision)) {
      return fail(res, 422, "invalid_decision", "decision must be 'approve' or 'reject'.");
    }
    const target = decision === "approve" ? "verified" : "rejected";
    if (!SELLER_VERIFICATION_TRANSITIONS[row.verification]?.includes(target)) {
      return fail(res, 409, "not_decidable", `A ${row.verification} seller cannot be ${target} through this workflow.`);
    }
    // Four-eyes: the registrant (when recorded) can never verify themselves.
    if (row.created_by && row.created_by === ctx.user.id) {
      return fail(res, 403, "self_approval", "The user who registered a seller cannot decide its verification.");
    }
    const note = str(body.note, 600);
    if (target === "verified" && note.length < 2) {
      return fail(res, 422, "invalid_note", "A verification note (document/reference) is required to approve a seller.");
    }
    const at = now();
    db.prepare("UPDATE sellers SET verification = ?, verified_by = ?, verified_at = ?, verification_note = ? WHERE id = ?").run(
      target, ctx.user.id, at, note, row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: `seller.verification.${decision}`, entity: "seller", entityId: row.id, detail: { from: row.verification, to: target, note: note || null } });
    return json(res, 200, sellerView(db.prepare("SELECT * FROM sellers WHERE id = ?").get(row.id)));
  }, { auth: true });
}
