/**
 * datasets domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerDatasetsRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ------------------- scientific dataset assembly (3.97) ----------------- */

  route("POST", /^\/v1\/datasets\/assemble$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot assemble datasets.");
    const body = await readJson(req);
    const start = str(body.startDate, 40);
    const end = str(body.endDate, 40);
    const parameters = Array.isArray(body.parameters) ? body.parameters.map((p) => str(p, 40)).filter(Boolean) : [];
    if (!start || !end || parameters.length === 0) return fail(res, 422, "invalid_request", "startDate, endDate and parameters are required.");
    const farmId = str(body.farmId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);
    const rows = db.prepare("SELECT * FROM env_observations WHERE org_id = ? AND observed_at >= ? AND observed_at <= ?").all(scope.orgId, `${start}T00:00:00Z`, `${end}T23:59:59Z`);
    const id = newId("dataset");
    const dataset = { ...assembleDataset({ organizationId: scope.orgId, farmId, projectId, start, end, parameters, rows }), datasetId: id };
    db.prepare("INSERT INTO scientific_datasets (id, org_id, farm_id, project_id, start_date, end_date, parameters_json, payload_json, readiness, coverage, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, scope.orgId, farmId, projectId, start, end, canonicalJson(parameters), canonicalJson(dataset), dataset.readiness, dataset.coverage, ctx.user.id, now(), now());
    db.prepare("INSERT OR IGNORE INTO dataset_revisions (id, dataset_id, org_id, revision, payload_json, readiness, coverage, created_by, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)")
      .run(`${id}:r1`, id, scope.orgId, canonicalJson(dataset), dataset.readiness, dataset.coverage, ctx.user.id, now());
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "dataset.assemble", entity: "scientific_datasets", entityId: id, detail: { readiness: dataset.readiness, coverage: dataset.coverage } });
    return json(res, 201, { dataset: { id, ...dataset } });
  }, { auth: true });

  route("GET", /^\/v1\/datasets$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT id, farm_id, project_id, start_date, end_date, readiness, coverage, created_at FROM scientific_datasets WHERE org_id = ? ORDER BY created_at DESC LIMIT 100").all(scope.orgId);
    return json(res, 200, { items: rows.map((r) => ({ id: r.id, farmId: r.farm_id, projectId: r.project_id, startDate: r.start_date, endDate: r.end_date, readiness: r.readiness, coverage: r.coverage, createdAt: r.created_at })), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/datasets\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM scientific_datasets WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Dataset not found.");
    return json(res, 200, { dataset: { id: row.id, ...JSON.parse(row.payload_json) } });
  }, { auth: true });

  route("GET", /^\/v1\/datasets\/(?<id>[\w-]+)\/revisions$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT id, revision, readiness, coverage, created_at FROM dataset_revisions WHERE dataset_id = ? AND org_id = ? ORDER BY revision DESC").all(ctx.params.id, scope.orgId);
    return json(res, 200, { items: rows.map((r) => ({ id: r.id, revision: r.revision, readiness: r.readiness, coverage: r.coverage, createdAt: r.created_at })), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/datasets\/(?<id>[\w-]+)\/revisions$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot revise datasets.");
    const row = db.prepare("SELECT * FROM scientific_datasets WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Dataset not found.");
    const body = await readJson(req);
    const payload = body.payload && typeof body.payload === "object" ? body.payload : JSON.parse(row.payload_json);
    const revision = (row.current_revision ?? 1) + 1;
    const id = `${row.id}:r${revision}`;
    const at = now();
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO dataset_revisions (id, dataset_id, org_id, revision, payload_json, readiness, coverage, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, row.id, scope.orgId, revision, canonicalJson(payload), str(payload.readiness, 40) || row.readiness, Number(payload.coverage) || row.coverage, ctx.user.id, at);
      db.prepare("UPDATE scientific_datasets SET current_revision = ?, payload_json = ?, readiness = ?, coverage = ?, updated_at = ? WHERE id = ? AND org_id = ?")
        .run(revision, canonicalJson(payload), str(payload.readiness, 40) || row.readiness, Number(payload.coverage) || row.coverage, at, row.id, scope.orgId);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "dataset.revision", entity: "dataset_revisions", entityId: id, detail: { revision } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 201, { revision: { id, revision } });
  }, { auth: true });

  route("POST", /^\/v1\/datasets\/(?<id>[\w-]+)\/model-input$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot map model inputs.");
    const row = db.prepare("SELECT * FROM scientific_datasets WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Dataset not found.");
    const body = await readJson(req);
    try {
      return json(res, 200, { modelInput: mapModelInput(JSON.parse(row.payload_json), str(body.modelId, 80), str(body.modelVersion, 40) || "1.0.0") });
    } catch (error) {
      return fail(res, 422, "mapping_failed", error instanceof Error ? error.message : "mapping failed");
    }
  }, { auth: true });
}
