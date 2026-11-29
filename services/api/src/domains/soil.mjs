/**
 * soil domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerSoilRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* --------------------------- soil profiles (3.93) ----------------------- */

  route("GET", /^\/v1\/soil\/profiles$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    const farmId = str(url.searchParams.get("farmId") ?? "", 80);
    const projectId = str(url.searchParams.get("projectId") ?? "", 80);
    if (farmId) { where.push("farm_id = ?"); params.push(farmId); }
    if (projectId) { where.push("project_id = ?"); params.push(projectId); }
    const rows = db.prepare(`SELECT * FROM soil_profiles WHERE ${where.join(" AND ")} ORDER BY updated_at DESC`).all(...params);
    return json(res, 200, { items: rows.map(soilProfileView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/soil\/profiles$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create soil profiles.");
    const body = await readJson(req);
    const name = str(body.name, 120);
    if (!name) return fail(res, 422, "invalid_profile", "name is required.");
    const layers = body.layers;
    const layerErrors = validateIrrigationInput({ layers, p: 1, depletion_mm: 0 });
    if (layerErrors.length > 0) return fail(res, 422, "invalid_layers", layerErrors[0]);
    const farmId = str(body.farmId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);
    const source = str(body.source, 20) || "user_entered";
    if (!["measured", "user_entered", "estimated", "imported", "derived"].includes(source)) {
      return fail(res, 422, "invalid_source", "unsupported soil source.");
    }
    const id = newId("soil");
    const at = now();
    try {
      db.prepare("INSERT INTO soil_profiles (id, org_id, farm_id, project_id, name, layers_json, source, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, scope.orgId, farmId, projectId, name, canonicalJson(layers), source, str(body.notes, 500) || null, ctx.user.id, at, at);
    } catch (error) {
      if (/UNIQUE/i.test(String(error?.message))) return fail(res, 409, "duplicate_profile", "A soil profile with this name already exists.");
      throw error;
    }
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "soil.profile.create", entity: "soil_profiles", entityId: id, detail: { name, source } });
    db.prepare("INSERT INTO soil_profile_versions (id, profile_id, org_id, version, layers_json, source, notes, created_by, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)")
      .run(newId("soilv"), id, scope.orgId, canonicalJson(layers), source, str(body.notes, 500) || null, ctx.user.id, at);
    return json(res, 201, { profile: soilProfileView(db.prepare("SELECT * FROM soil_profiles WHERE id = ? AND org_id = ?").get(id, scope.orgId)) });
  }, { auth: true });

  route("GET", /^\/v1\/soil\/profiles\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM soil_profiles WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Soil profile not found.");
    return json(res, 200, { profile: soilProfileView(row) });
  }, { auth: true });

  route("PATCH", /^\/v1\/soil\/profiles\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update soil profiles.");
    const row = db.prepare("SELECT * FROM soil_profiles WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Soil profile not found.");
    const body = await readJson(req);
    const layers = body.layers ?? parseJson(row.layers_json);
    const layerErrors = validateIrrigationInput({ layers, p: 1, depletion_mm: 0 });
    if (layerErrors.length > 0) return fail(res, 422, "invalid_layers", layerErrors[0]);
    const source = str(body.source, 20) || row.source;
    if (!["measured", "user_entered", "estimated", "imported", "derived"].includes(source)) return fail(res, 422, "invalid_source", "unsupported soil source.");
    const at = now();
    const version = (row.version ?? 1) + 1;
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE soil_profiles SET version = ?, layers_json = ?, source = ?, notes = COALESCE(?, notes), updated_at = ? WHERE id = ? AND org_id = ?")
        .run(version, canonicalJson(layers), source, str(body.notes, 500) || null, at, row.id, scope.orgId);
      db.prepare("INSERT INTO soil_profile_versions (id, profile_id, org_id, version, layers_json, source, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(newId("soilv"), row.id, scope.orgId, version, canonicalJson(layers), source, str(body.notes, 500) || null, ctx.user.id, at);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "soil.profile.update", entity: "soil_profiles", entityId: row.id, detail: { version } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 200, { profile: soilProfileView(db.prepare("SELECT * FROM soil_profiles WHERE id = ? AND org_id = ?").get(row.id, scope.orgId)) });
  }, { auth: true });

  route("GET", /^\/v1\/soil\/profiles\/(?<id>[\w-]+)\/versions$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM soil_profile_versions WHERE profile_id = ? AND org_id = ? ORDER BY version DESC").all(ctx.params.id, scope.orgId);
    return json(res, 200, { items: rows.map((r) => ({ id: r.id, profileId: r.profile_id, version: r.version, layers: parseJson(r.layers_json), source: r.source, notes: r.notes, createdAt: r.created_at })), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/soil\/profiles\/(?<id>[\w-]+)\/versions\/(?<version>\d+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM soil_profile_versions WHERE profile_id = ? AND org_id = ? AND version = ?").get(ctx.params.id, scope.orgId, Number(ctx.params.version));
    if (!row) return fail(res, 404, "not_found", "Soil profile version not found.");
    return json(res, 200, { version: { id: row.id, profileId: row.profile_id, version: row.version, layers: parseJson(row.layers_json), source: row.source, notes: row.notes, createdAt: row.created_at } });
  }, { auth: true });

  route("GET", /^\/v1\/soil\/observations$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    for (const key of ["farmId", "projectId", "profileId", "parameter"]) {
      const value = str(url.searchParams.get(key) ?? "", 80);
      if (value) {
        const column = { farmId: "farm_id", projectId: "project_id", profileId: "profile_id", parameter: "parameter" }[key];
        where.push(`${column} = ?`);
        params.push(value);
      }
    }
    const rows = db.prepare(`SELECT * FROM soil_observations WHERE ${where.join(" AND ")} ORDER BY observed_at DESC`).all(...params);
    return json(res, 200, { items: rows.map(soilObservationView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/soil\/observations$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot record observations.");
    const body = await readJson(req);
    const parameter = str(body.parameter, 40);
    const unit = str(body.unit, 24);
    const value = Number(body.value);
    const observedAt = str(body.observedAt, 40);
    if (!parameter || !unit || !Number.isFinite(value) || !observedAt) return fail(res, 422, "invalid_observation", "parameter, unit, value and observedAt are required.");
    const source = str(body.source, 24) || "user_entered";
    if (!["field_measurement", "lab_measurement", "user_entered", "imported", "estimated", "derived"].includes(source)) return fail(res, 422, "invalid_source", "unsupported observation source.");
    const farmId = str(body.farmId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const profileId = str(body.profileId, 80) || null;
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);
    if (profileId && !db.prepare("SELECT id FROM soil_profiles WHERE id = ? AND org_id = ?").get(profileId, scope.orgId)) return fail(res, 422, "invalid_context", "soil profile not found in organization");
    const depth = body.depthMm === undefined || body.depthMm === null ? null : Number(body.depthMm);
    if (depth !== null && !Number.isFinite(depth)) return fail(res, 422, "invalid_depth", "depthMm must be numeric.");
    const id = newId("obs");
    db.prepare("INSERT INTO soil_observations (id, org_id, farm_id, project_id, profile_id, observed_at, depth_mm, parameter, value, unit, source, method, instrument, quality, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, scope.orgId, farmId, projectId, profileId, observedAt, depth, parameter, value, unit, source, str(body.method, 80) || null, str(body.instrument, 120) || null, str(body.quality, 40) || null, str(body.notes, 500) || null, ctx.user.id, now());
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "soil.observation.create", entity: "soil_observations", entityId: id, detail: { parameter, source } });
    return json(res, 201, { observation: soilObservationView(db.prepare("SELECT * FROM soil_observations WHERE id = ? AND org_id = ?").get(id, scope.orgId)) });
  }, { auth: true });
}
