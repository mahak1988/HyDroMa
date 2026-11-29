/**
 * irrigation domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerIrrigationRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* --------------------- controlled irrigation execution (3.85) ----------- */
  // Backend -> EngineGateway -> HyDroMA HTTP contract -> persisted run.
  // Only the existing irrigation model is callable; the engine is never imported.

  route("POST", /^\/v1\/hydroma\/irrigation\/runs$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot request model execution.");

    const body = await readJson(req);
    const runKey = str(body.runKey, 120);
    if (!runKey) return fail(res, 422, "invalid_run", "runKey is required.");
    const input = body.input;
    const validation = validateIrrigationInput(input);
    if (validation.length > 0) return fail(res, 422, "invalid_input", validation[0]);
    if (byteLength(input) > MAX_INPUT_BYTES) return fail(res, 413, "payload_too_large", "input exceeds the allowed size.");
    if (findSensitiveKey(input)) return fail(res, 422, "sensitive_input", "input must not contain credentials or secrets.");

    const existing = db.prepare("SELECT * FROM hydroma_runs WHERE org_id = ? AND run_key = ?").get(scope.orgId, runKey);
    if (existing) return json(res, 200, { run: runView(existing), duplicate: true });

    if (!tryAcquireExecutionSlot()) {
      return fail(res, 429, "execution_capacity_exceeded", "Too many concurrent model executions.");
    }

    try {
    const modelId = IRRIGATION_MODEL.id;
    const modelVersion = IRRIGATION_MODEL.version;
    const id = newId("run");
    const at = now();
    const correlationId = str(body.correlationId, 120) || null;
    const farmId = str(body.farmId, 80) || null;
    const cropCycleId = str(body.cropCycleId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const soilProfileId = str(body.soilProfileId, 80) || null;
    const soilProfileVersion = body.soilProfileVersion == null ? null : Number(body.soilProfileVersion);
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);
    if (soilProfileId) {
      const profile = db.prepare("SELECT id FROM soil_profiles WHERE id = ? AND org_id = ?").get(soilProfileId, scope.orgId);
      if (!profile) return fail(res, 422, "invalid_context", "soil profile not found in organization");
      if (soilProfileVersion !== null && !db.prepare("SELECT id FROM soil_profile_versions WHERE profile_id = ? AND org_id = ? AND version = ?").get(soilProfileId, scope.orgId, soilProfileVersion)) {
        return fail(res, 422, "invalid_context", "soil profile version not found");
      }
    }
    let inserted = false;

    db.exec("BEGIN");
    try {
      const info = db
        .prepare(
          `INSERT OR IGNORE INTO hydroma_runs
             (id, org_id, run_key, model_id, model_version, status, farm_id, crop_cycle_id, project_id, soil_profile_id, soil_profile_version,
              input_json, input_hash, parameter_hash, requested_by, correlation_id,
              scientific_status, attempts, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'QUEUED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NOT_VALIDATED', 0, ?, ?)`,
        )
        .run(id, scope.orgId, runKey, modelId, modelVersion, farmId, cropCycleId, projectId, soilProfileId, soilProfileVersion, canonicalJson(input), hashJson(input), hashJson({ modelId, modelVersion, input }), ctx.user.id, correlationId, at, at);
      if (info.changes > 0) {
        inserted = true;
        audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.create", entity: "hydroma_runs", entityId: id, detail: { runKey, modelId, modelVersion, via: "gateway" } });
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    if (!inserted) {
      const duplicateRun = db.prepare("SELECT * FROM hydroma_runs WHERE org_id = ? AND run_key = ?").get(scope.orgId, runKey);
      return json(res, 200, { run: runView(duplicateRun), duplicate: true });
    }

    db.exec("BEGIN");
    try {
      db.prepare("UPDATE hydroma_runs SET status = 'RUNNING', started_at = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(at, at, id, scope.orgId);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.status", entity: "hydroma_runs", entityId: id, detail: { from: "QUEUED", to: "RUNNING", via: "gateway" } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    let result;
    try {
      result = await executeIrrigation({ input, runKey, correlationId, requestedBy: ctx.user.id, tenantId: scope.orgId });
    } catch (error) {
      const code = error instanceof GatewayError ? error.code : "engine_error";
      const status = code === "invalid_input" ? 422 : code === "timeout" ? 504 : code === "invalid_configuration" ? 500 : 502;
      const uncertain = code === "timeout" || code === "engine_unavailable";
      const message = code === "timeout" ? "Model execution timed out; reconciliation required." : uncertain ? "Engine unreachable; reconciliation required." : "Model execution failed.";
      db.exec("BEGIN");
      try {
        const info = db.prepare("UPDATE hydroma_runs SET status = 'FAILED', error = ?, reconciliation_required = ?, completed_at = ?, updated_at = ? WHERE id = ? AND org_id = ? AND status = 'RUNNING'").run(message, uncertain ? 1 : 0, now(), now(), id, scope.orgId);
        if (info.changes > 0) {
          audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.status", entity: "hydroma_runs", entityId: id, detail: { from: "RUNNING", to: "FAILED", code, reconciliationRequired: uncertain } });
        }
        db.exec("COMMIT");
        if (info.changes === 0) return fail(res, 409, "run_state_changed", "Run state changed during execution.");
      } catch (rollbackError) {
        db.exec("ROLLBACK");
        throw rollbackError;
      }
      return fail(res, status, code === "timeout" ? "engine_timeout" : "engine_error", message);
    }

    if (!result || result.status !== "COMPLETED") {
      const message = "Model execution failed.";
      db.exec("BEGIN");
      try {
        const info = db.prepare("UPDATE hydroma_runs SET status = 'FAILED', error = ?, completed_at = ?, updated_at = ? WHERE id = ? AND org_id = ? AND status = 'RUNNING'").run(message, now(), now(), id, scope.orgId);
        if (info.changes > 0) {
          audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.status", entity: "hydroma_runs", entityId: id, detail: { from: "RUNNING", to: "FAILED", code: "engine_error" } });
        }
        db.exec("COMMIT");
        if (info.changes === 0) return fail(res, 409, "run_state_changed", "Run state changed during execution.");
      } catch (rollbackError) {
        db.exec("ROLLBACK");
        throw rollbackError;
      }
      return fail(res, 502, "engine_error", message);
    }

    db.exec("BEGIN");
    try {
      const info = db.prepare(
        `UPDATE hydroma_runs
            SET status = 'COMPLETED', output_json = ?, provenance_json = ?, units_json = ?,
                result_summary = ?, completed_at = ?, updated_at = ?, software_maturity = NULL,
                scientific_status = 'NOT_VALIDATED', engine_run_id = ?, attempts = attempts + 1,
                reconciliation_required = 0
          WHERE id = ? AND org_id = ? AND status = 'RUNNING'`,
      ).run(canonicalJson(result.output), canonicalJson(result.provenance), canonicalJson(result.units), "Irrigation model completed.", now(), now(), result.engineRunId ?? null, id, scope.orgId);
      if (info.changes === 0) {
        db.exec("COMMIT");
        return fail(res, 409, "run_state_changed", "Run state changed during execution; result not applied.");
      }
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.status", entity: "hydroma_runs", entityId: id, detail: { from: "RUNNING", to: "COMPLETED", via: "gateway", engineRunId: result.engineRunId ?? null } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 200, { run: runView(db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(id, scope.orgId)) });
    } finally {
      releaseExecutionSlot();
    }
  }, { auth: true });
}
