/**
 * env-data domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerEnvDataRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ---------------------- environmental data (3.95) ----------------------- */

  route("GET", /^\/v1\/env\/parameters$/u, async (req, res, ctx) => {
    const rows = db.prepare("SELECT * FROM env_parameters ORDER BY category, code").all();
    return json(res, 200, { items: rows.map((r) => ({ code: r.code, name: r.name, category: r.category, dimension: r.dimension, canonicalUnit: r.canonical_unit, dataType: r.data_type, allowedUnits: parseJson(r.allowed_units_json) ?? [], minValue: r.min_value, maxValue: r.max_value, notes: r.notes })), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/env\/observations$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    for (const key of ["farmId", "projectId", "parameter", "quality"]) {
      const value = str(url.searchParams.get(key) ?? "", 80);
      if (value) {
        const column = { farmId: "farm_id", projectId: "project_id", parameter: "parameter", quality: "quality" }[key];
        where.push(`${column} = ?`);
        params.push(value);
      }
    }
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 100, 1), 500);
    const rows = db.prepare(`SELECT * FROM env_observations WHERE ${where.join(" AND ")} ORDER BY observed_at DESC LIMIT ?`).all(...params, limit);
    return json(res, 200, { items: rows.map(envObservationView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/env\/observations$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot record environmental data.");
    const body = await readJson(req);
    const result = validateEnvRecord(db, scope.orgId, body, null);
    if (result.error) return fail(res, 422, "invalid_observation", result.error);
    const id = newId("env");
    db.prepare("INSERT OR IGNORE INTO env_observations (id, org_id, farm_id, project_id, import_id, parameter, value, unit, canonical_value, canonical_unit, observed_at, depth_mm, source, method, instrument, quality, quality_reasons_json, dedupe_key, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, scope.orgId, result.farmId, result.projectId, result.parameter, result.value, result.unit, result.canonicalValue, result.canonicalUnit, result.observedAt, result.depthMm, result.source, result.method, result.instrument, result.quality, canonicalJson(result.reasons), result.dedupeKey, now());
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "env.observation.create", entity: "env_observations", entityId: id, detail: { parameter: result.parameter, quality: result.quality } });
    return json(res, 201, { observation: envObservationView(db.prepare("SELECT * FROM env_observations WHERE id = ? AND org_id = ?").get(id, scope.orgId)) });
  }, { auth: true });

  route("GET", /^\/v1\/env\/imports$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM env_imports WHERE org_id = ? ORDER BY created_at DESC LIMIT 100").all(scope.orgId);
    return json(res, 200, { items: rows.map((r) => ({ id: r.id, filename: r.filename, source: r.source, status: r.status, total: r.total, imported: r.imported_count, rejected: r.rejected_count, duplicates: r.duplicate_count, createdAt: r.created_at })), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/env\/imports$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot import environmental data.");
    const body = await readJson(req);
    const csv = str(body.csv, 300_000);
    if (!csv) return fail(res, 422, "invalid_file", "csv is required.");
    const lines = csv.split(/\r?\n/u).filter((line) => line.trim() !== "");
    if (lines.length < 2) return fail(res, 422, "invalid_file", "csv must contain a header and at least one row.");
    if (lines.length > 1001) return fail(res, 413, "too_many_rows", "csv exceeds 1000 rows.");
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const required = ["parameter", "unit", "value", "observed_at"];
    if (required.some((key) => !headers.includes(key))) return fail(res, 422, "invalid_header", "required columns: parameter, unit, value, observed_at.");
    const farmId = str(body.farmId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);
    const source = str(body.source, 24) || "imported";
    const importId = newId("envimp");
    let imported = 0;
    let rejected = 0;
    let duplicates = 0;
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO env_imports (id, org_id, farm_id, project_id, filename, source, status, total, imported_count, rejected_count, duplicate_count, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 'PROCESSING', 0, 0, 0, 0, ?, ?)")
        .run(importId, scope.orgId, farmId, projectId, str(body.filename, 200) || "import.csv", source, ctx.user.id, now());
      for (const line of lines.slice(1)) {
        const cells = line.split(",").map((c) => c.trim());
        const row = {};
        headers.forEach((key, index) => { row[key] = cells[index] ?? ""; });
        row.observedAt = row.observed_at;
        row.depthMm = row.depth_mm;
        const result = validateEnvRecord(db, scope.orgId, { ...row, farmId, projectId }, importId);
        if (result.error) { rejected += 1; continue; }
        const info = db.prepare("INSERT OR IGNORE INTO env_observations (id, org_id, farm_id, project_id, import_id, parameter, value, unit, canonical_value, canonical_unit, observed_at, depth_mm, source, method, instrument, quality, quality_reasons_json, dedupe_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(newId("env"), scope.orgId, farmId, projectId, importId, result.parameter, result.value, result.unit, result.canonicalValue, result.canonicalUnit, result.observedAt, result.depthMm, result.source, result.method, result.instrument, result.quality, canonicalJson(result.reasons), result.dedupeKey, now());
        if (info.changes > 0) imported += 1; else duplicates += 1;
      }
      db.prepare("UPDATE env_imports SET status = 'COMPLETED', total = ?, imported_count = ?, rejected_count = ?, duplicate_count = ? WHERE id = ?").run(lines.length - 1, imported, rejected, duplicates, importId);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "env.import", entity: "env_imports", entityId: importId, detail: { imported, rejected, duplicates } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 201, { import: { id: importId, total: lines.length - 1, imported, rejected, duplicates } });
  }, { auth: true });
}
