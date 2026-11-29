/**
 * runs domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerRunsRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ------------------------- scientific runs (3.83) ---------------------- */
  // Persistence-only foundation for the irrigation vertical slice. No model is
  // executed here: the future EngineGateway will create QUEUED runs and update
  // them through this boundary. Tenant-owned, idempotent by (org_id, run_key).

  route("POST", /^\/v1\/hydroma\/runs$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create scientific runs.");

    const body = await readJson(req);
    const runKey = str(body.runKey, 120);
    const modelId = str(body.modelId, 120);
    const modelVersion = str(body.modelVersion, 40);
    if (!runKey || !modelId || !modelVersion) return fail(res, 422, "invalid_run", "runKey, modelId and modelVersion are required.");
    if (!body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
      return fail(res, 422, "invalid_input", "input must be a JSON object.");
    }
    if (byteLength(body.input) > MAX_INPUT_BYTES) return fail(res, 413, "payload_too_large", "input exceeds the allowed size.");
    if (findSensitiveKey(body.input)) return fail(res, 422, "sensitive_input", "input must not contain credentials or secrets.");
    const inputHash = hashJson(body.input);
    const parameterHash = hashJson({ modelId, modelVersion, input: body.input });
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
    const datasetId = str(body.datasetId, 80) || null;
    let snapshot = null;
    let snapshotFingerprint = null;
    let datasetRevision = null;
    if (datasetId) {
      const datasetRow = db.prepare("SELECT * FROM scientific_datasets WHERE id = ? AND org_id = ?").get(datasetId, scope.orgId);
      if (!datasetRow) return fail(res, 422, "invalid_dataset", "dataset not found in organization");
      const dataset = JSON.parse(datasetRow.payload_json);
      dataset.datasetId = datasetRow.id;
      datasetRevision = body.datasetRevision == null ? (datasetRow.current_revision ?? 1) : Number(body.datasetRevision);
      if (!db.prepare("SELECT id FROM dataset_revisions WHERE dataset_id = ? AND org_id = ? AND revision = ?").get(datasetRow.id, scope.orgId, datasetRevision)) {
        return fail(res, 422, "invalid_revision", "dataset revision not found");
      }
      try {
        const mapped = mapModelInput(dataset, modelId, modelVersion);
        snapshot = { ...mapped, datasetId: datasetRow.id, datasetRevision, datasetRevisionId: `${datasetRow.id}:r${datasetRevision}`, datasetRevisionOf: datasetRow.created_at, assemblyVersion: dataset.provenance?.assemblyVersion ?? "1.0.0", snapshotVersion: "1.0.0", hashAlgorithm: "sha256", scientificStatus: "NOT_VALIDATED" };
        snapshotFingerprint = hashJson(snapshot);
      } catch (error) {
        return fail(res, 422, "mapping_failed", error instanceof Error ? error.message : "mapping failed");
      }
      if (farmId && datasetRow.farm_id && datasetRow.farm_id !== farmId) return fail(res, 422, "invalid_context", "dataset farm does not match run farm");
      if (projectId && datasetRow.project_id && datasetRow.project_id !== projectId) return fail(res, 422, "invalid_context", "dataset project does not match run project");
    }
    const id = newId("run");
    const at = now();
    let info;
    db.exec("BEGIN");
    try {
      info = db
        .prepare(
          `INSERT OR IGNORE INTO hydroma_runs
             (id, org_id, run_key, model_id, model_version, status, farm_id, crop_cycle_id, project_id,
              soil_profile_id, soil_profile_version, dataset_id, dataset_revision, snapshot_json, snapshot_fingerprint,
              input_json, input_hash, parameter_hash, requested_by, correlation_id,
              scientific_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'QUEUED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NOT_VALIDATED', ?, ?)`,
        )
        .run(
          id,
          scope.orgId,
          runKey,
          modelId,
          modelVersion,
          farmId,
          cropCycleId,
          projectId,
          soilProfileId,
          soilProfileVersion,
          datasetId,
          datasetRevision,
          snapshot === null ? null : canonicalJson(snapshot),
          snapshotFingerprint,
          canonicalJson(body.input),
          inputHash,
          parameterHash,
          ctx.user.id,
          str(body.correlationId, 120) || null,
          at,
          at,
        );
      if (info.changes > 0) {
        audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.create", entity: "hydroma_runs", entityId: id, detail: { runKey, modelId, modelVersion } });
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    if (info.changes > 0) {
      return json(res, 201, { run: runView(db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(id, scope.orgId)) });
    }
    const existing = db.prepare("SELECT * FROM hydroma_runs WHERE org_id = ? AND run_key = ?").get(scope.orgId, runKey);
    return json(res, 200, { run: runView(existing), duplicate: true });
  }, { auth: true });

  route("GET", /^\/v1\/hydroma\/runs$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const status = str(url.searchParams.get("status") ?? "", 20);
    const farmId = str(url.searchParams.get("farmId") ?? "", 80);
    const projectId = str(url.searchParams.get("projectId") ?? "", 80);
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    if (status) { where.push("status = ?"); params.push(status); }
    if (farmId) { where.push("farm_id = ?"); params.push(farmId); }
    if (projectId) { where.push("project_id = ?"); params.push(projectId); }
    const total = db.prepare(`SELECT COUNT(*) AS n FROM hydroma_runs WHERE ${where.join(" AND ")}`).get(...params).n;
    let offset = 0;
    const cursor = url.searchParams.get("cursor");
    if (cursor) { try { offset = Math.max(0, Number(Buffer.from(cursor, "base64").toString("utf8")) || 0); } catch { offset = 0; } }
    const rows = db
      .prepare(`SELECT * FROM hydroma_runs WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);
    const nextOffset = offset + rows.length;
    const nextCursor = nextOffset < total ? Buffer.from(String(nextOffset)).toString("base64") : null;
    return json(res, 200, { items: rows.map(runView), total, nextCursor, limit });
  }, { auth: true });

  route("GET", /^\/v1\/hydroma\/runs\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Scientific run not found.");
    return json(res, 200, { run: runView(row) });
  }, { auth: true });

  route("POST", /^\/v1\/hydroma\/runs\/(?<id>[\w-]+)\/status$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update scientific runs.");
    const row = db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Scientific run not found.");

    const body = await readJson(req);
    const status = str(body.status, 20).toUpperCase();
    // Completion is authoritative: only the gateway may persist COMPLETED after a
    // real engine result. Clients may only move QUEUED->RUNNING or abort to FAILED.
    if (status === "COMPLETED" || status === "CANCELLED") {
      return fail(res, 409, "forbidden_transition", "Completion is controlled by the execution gateway.");
    }
    if (["COMPLETED", "FAILED", "CANCELLED"].includes(row.status)) {
      return fail(res, 409, "invalid_transition", `Run is already ${row.status}.`);
    }
    if (!RUN_TRANSITIONS[row.status].includes(status)) {
      return fail(res, 409, "invalid_transition", `Cannot move a run from ${row.status} to ${status}.`);
    }
    const at = now();
    if (body.output !== undefined) {
      if (byteLength(body.output) > MAX_OUTPUT_BYTES) return fail(res, 413, "payload_too_large", "output exceeds the allowed size.");
      if (findSensitiveKey(body.output)) return fail(res, 422, "sensitive_output", "output must not contain credentials or secrets.");
    }
    if (body.provenance !== undefined) {
      if (byteLength(body.provenance) > MAX_PROVENANCE_BYTES) return fail(res, 413, "payload_too_large", "provenance exceeds the allowed size.");
      if (findSensitiveKey(body.provenance)) return fail(res, 422, "sensitive_provenance", "provenance must not contain credentials or secrets.");
    }
    if (body.units !== undefined) {
      if (byteLength(body.units) > MAX_UNITS_BYTES) return fail(res, 413, "payload_too_large", "units exceed the allowed size.");
    }
    const outputJson = body.output === undefined ? null : canonicalJson(body.output);
    const provenanceJson = body.provenance === undefined ? null : canonicalJson(body.provenance);
    const unitsJson = body.units === undefined ? null : canonicalJson(body.units);
    db.exec("BEGIN");
    try {
      db.prepare(
        `UPDATE hydroma_runs
            SET status = ?, output_json = COALESCE(?, output_json), result_summary = COALESCE(?, result_summary),
                provenance_json = COALESCE(?, provenance_json), units_json = COALESCE(?, units_json),
                software_maturity = NULL, scientific_status = 'NOT_VALIDATED',
                error = COALESCE(?, error), updated_at = ?,
                started_at = COALESCE(started_at, ?), completed_at = ?
          WHERE id = ? AND org_id = ?`,
      ).run(
        status,
        outputJson,
        str(body.resultSummary, 500) || null,
        provenanceJson,
        unitsJson,
        str(body.error, 500) || null,
        at,
        status === "RUNNING" ? at : null,
        ["COMPLETED", "FAILED", "CANCELLED"].includes(status) ? at : null,
        row.id,
        scope.orgId,
      );
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.status", entity: "hydroma_runs", entityId: row.id, detail: { from: row.status, to: status } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 200, { run: runView(db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(row.id, scope.orgId)) });
  }, { auth: true });
}
