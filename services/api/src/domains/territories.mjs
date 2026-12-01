/**
 * Territory Registry domain routes — blueprint §8 digital identity, ADR-0014 (Phase 4.1).
 * Registration order is owned by server.mjs and matches the original order.
 */
import { domainContext as D } from "./context.mjs";
export function registerTerritoriesRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ---------------------------------------------------------------------------
   * Territory Registry (blueprint §8). A first-class digital identity per
   * territory: typed, hierarchical, code-addressable, optional GeoJSON geometry
   * and the §8.2 identity payload in `data`. Integrity checks are structural
   * (this is a registry, not a GIS engine — full spatial analysis is a
   * separate capability).
   * ------------------------------------------------------------------------- */
  const TERRITORY_TYPES = new Set([
    "farm",
    "pasture",
    "watershed",
    "village_area",
    "protected_area",
    "restoration_area",
    "community",
    "other",
  ]);
  const GEOMETRY_TYPES = new Set(["Point", "Polygon", "MultiPolygon"]);

  const territoryView = (row, { withChildren = false } = {}) => {
    const view = {
      id: row.id,
      code: row.code,
      name: row.name,
      type: row.type,
      parentId: row.parent_id,
      geom: row.geom ? JSON.parse(row.geom) : null,
      geomProvenance: {
        // Coordinates are ALWAYS user-provided. The platform owner (Naroon)
        // operates the platform only; it never supplies geometry. When no user
        // has provided coordinates yet, source stays 'none' and nothing is
        // guessed — matching the owner-real seed's
        // geometry_status: "awaiting_owner_survey_data".
        source: row.geom_source ?? "none",
        providedByUserId: row.geom_provided_by ?? null,
        providedAt: row.geom_provided_at ?? null,
      },
      status: row.status,
      data: JSON.parse(row.data ?? "{}"),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    if (withChildren) {
      view.children = db.prepare("SELECT id, code, name, type, status FROM territories WHERE org_id = ? AND parent_id = ? ORDER BY code").all(row.org_id, row.id);
    }
    return view;
  };
  const isValidPosition = (pos) =>
    Array.isArray(pos)
    && pos.length >= 2
    && typeof pos[0] === "number" && Number.isFinite(pos[0])
    && typeof pos[1] === "number" && Number.isFinite(pos[1])
    && pos[0] >= -180 && pos[0] <= 180
    && pos[1] >= -90 && pos[1] <= 90;

  // Real coordinates (owner rule: every coordinate is user-provided) must be
  // plausible WGS84 longitudes/latitudes. Garbage ranges are rejected at the
  // registry door so no nonsense geometry is ever persisted with a provenance
  // stamp. Point = [lon, lat]; Polygon = rings of positions; MultiPolygon =
  // polygons of rings of positions.
  const isValidGeom = (geom) => {
    if (!geom
      || typeof geom !== "object"
      || Array.isArray(geom)
      || !GEOMETRY_TYPES.has(geom.type)
      || !Array.isArray(geom.coordinates)
      || geom.coordinates.length === 0) return false;
    const positions = geom.type === "Point"
      ? [geom.coordinates]
      : geom.coordinates.flat(geom.type === "Polygon" ? 1 : 2);
    return positions.every(isValidPosition);
  };

  route("POST", /^\/v1\/territories$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot register territories.");
    const body = await readJson(req);
    const code = str(body.code, 40);
    const name = str(body.name, 160);
    const type = str(body.type, 24);
    const parentId = str(body.parentId, 80) || null;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/u.test(code)) return fail(res, 422, "invalid_code", "A territory code uses letters, digits, dot, underscore or dash (2–40 chars).");
    if (!name) return fail(res, 422, "invalid_name", "A territory needs a name.");
    if (!TERRITORY_TYPES.has(type)) {
      return fail(res, 422, "invalid_type", "Unknown territory type (farm, pasture, watershed, village_area, protected_area, restoration_area, community or other).");
    }
    if (db.prepare("SELECT id FROM territories WHERE org_id = ? AND code = ?").get(scope.orgId, code)) {
      return fail(res, 409, "duplicate_code", "A territory with this code already exists in the organization.");
    }
    if (parentId && !db.prepare("SELECT id FROM territories WHERE id = ? AND org_id = ?").get(parentId, scope.orgId)) {
      return fail(res, 422, "unknown_parent", "The parent territory does not exist in this organization.");
    }
    let geom = null;
    if (body.geom !== undefined && body.geom !== null) {
      if (!isValidGeom(body.geom)) {
        return fail(res, 422, "invalid_geom", "Geometry must be a GeoJSON Point, Polygon or MultiPolygon with a non-empty coordinates array.");
      }
      geom = JSON.stringify(body.geom);
    }
    let data = {};
    if (body.data !== undefined) {
      if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
        return fail(res, 422, "invalid_data", "Territory data must be an object.");
      }
      data = body.data;
    }
    const id = newId("ter");
    const at = now();
    // Geometry provenance is server-owned: whichever user actually submits the
    // coordinates is recorded — never the platform, never a guess.
    const geomProvided = geom ? { source: "user_provided", providedBy: ctx.user.id, providedAt: at } : null;
    db.prepare(
      "INSERT INTO territories (id, org_id, code, name, type, parent_id, geom, geom_source, geom_provided_by, geom_provided_at, status, data, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)",
    ).run(id, scope.orgId, code, name, type, parentId, geom, geomProvided?.source ?? "none", geomProvided?.providedBy ?? null, geomProvided?.providedAt ?? null, JSON.stringify(data), ctx.user.id, at, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "territory.create", entity: "territories", entityId: id, detail: { code, type, parentId, geomSource: geomProvided?.source ?? "none", geomProvidedBy: geomProvided?.providedBy ?? null } });
    return json(res, 201, { id, code, name, type, parentId, geom: body.geom ?? null, geomProvenance: geomProvided ? { source: geomProvided.source, providedByUserId: geomProvided.providedBy, providedAt: geomProvided.providedAt } : { source: "none", providedByUserId: null, providedAt: null }, status: "active", data });
  }, { auth: true });

  route("GET", /^\/v1\/territories$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const type = url.searchParams.get("type");
    const status = url.searchParams.get("status");
    let rows;
    if (type && status) {
      rows = db.prepare("SELECT * FROM territories WHERE org_id = ? AND type = ? AND status = ? ORDER BY code").all(scope.orgId, type, status);
    } else if (type) {
      rows = db.prepare("SELECT * FROM territories WHERE org_id = ? AND type = ? ORDER BY code").all(scope.orgId, type);
    } else if (status) {
      rows = db.prepare("SELECT * FROM territories WHERE org_id = ? AND status = ? ORDER BY code").all(scope.orgId, status);
    } else {
      rows = db.prepare("SELECT * FROM territories WHERE org_id = ? ORDER BY code").all(scope.orgId);
    }
    return json(res, 200, { items: rows.map((row) => territoryView(row)), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/territories\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM territories WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Territory not found.");
    return json(res, 200, territoryView(row, { withChildren: true }));
  }, { auth: true });

  route("PATCH", /^\/v1\/territories\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update territories.");
    const row = db.prepare("SELECT * FROM territories WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Territory not found.");
    const body = await readJson(req);
    const merged = territoryView(row);
    if (body.name !== undefined) merged.name = str(body.name, 160) || merged.name;
    if (body.geom !== undefined) {
      if (body.geom === null) merged.geom = null;
      else {
        if (!isValidGeom(body.geom)) return fail(res, 422, "invalid_geom", "Geometry must be a GeoJSON Point, Polygon or MultiPolygon with a non-empty coordinates array.");
        merged.geom = body.geom;
      }
    }
    if (body.data !== undefined) {
      if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
        return fail(res, 422, "invalid_data", "Territory data must be an object.");
      }
      merged.data = { ...merged.data, ...body.data };
    }
    // Geometry provenance: a user-supplied geometry is recorded against the
    // submitting user; clearing it clears the provenance. The platform itself
    // is never a source of coordinates (owner directive 2026-12-03).
    let geomProvenance = null;
    if (body.geom !== undefined) {
      if (body.geom === null) {
        geomProvenance = { source: "none", providedByUserId: null, providedAt: null };
      } else {
        geomProvenance = { source: "user_provided", providedByUserId: ctx.user.id, providedAt: now() };
      }
    }
    if (body.parentId !== undefined) {
      const parentId = str(body.parentId, 80) || null;
      if (parentId) {
        if (parentId === row.id) return fail(res, 422, "invalid_parent", "A territory cannot be its own parent.");
        if (!db.prepare("SELECT id FROM territories WHERE id = ? AND org_id = ?").get(parentId, scope.orgId)) {
          return fail(res, 422, "unknown_parent", "The parent territory does not exist in this organization.");
        }
        // Cycle guard: walk up from the candidate parent; reaching this
        // territory would create a loop in the hierarchy.
        let cursor = parentId;
        for (let depth = 0; cursor && depth < 25; depth += 1) {
          if (cursor === row.id) return fail(res, 422, "invalid_parent", "This parent would create a cycle in the territory hierarchy.");
          cursor = db.prepare("SELECT parent_id FROM territories WHERE id = ? AND org_id = ?").get(cursor, scope.orgId)?.parent_id ?? null;
        }
      }
      merged.parentId = parentId;
    }
    if (body.status !== undefined) {
      if (!["active", "archived"].includes(body.status)) return fail(res, 422, "invalid_status", "Territory status must be active or archived.");
      merged.status = body.status;
    }
    const at = now();
    const nextGeomSource = geomProvenance ? geomProvenance.source : (row.geom_source ?? (merged.geom ? "user_provided" : "none"));
    const nextGeomProvidedBy = geomProvenance ? geomProvenance.providedByUserId : (row.geom_provided_by ?? null);
    const nextGeomProvidedAt = geomProvenance ? geomProvenance.providedAt : (row.geom_provided_at ?? null);
    db.prepare("UPDATE territories SET name = ?, parent_id = ?, geom = ?, geom_source = ?, geom_provided_by = ?, geom_provided_at = ?, status = ?, data = ?, updated_at = ? WHERE id = ?").run(
      merged.name, merged.parentId, merged.geom ? JSON.stringify(merged.geom) : null, nextGeomSource, nextGeomProvidedBy, nextGeomProvidedAt, merged.status, JSON.stringify(merged.data), at, row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "territory.update", entity: "territories", entityId: row.id, detail: { status: merged.status, parentId: merged.parentId, geomSource: nextGeomSource, geomProvidedBy: nextGeomProvidedBy } });
    return json(res, 200, { ...merged, geomProvenance: { source: nextGeomSource, providedByUserId: nextGeomProvidedBy, providedAt: nextGeomProvidedAt } });
  }, { auth: true });
}
