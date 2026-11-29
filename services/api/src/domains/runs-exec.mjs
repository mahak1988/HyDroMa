/**
 * runs-exec domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerRunsExecRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  route("POST", /^\/v1\/hydroma\/runs\/reconcile$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot reconcile runs.");
    const staleMs = Math.max(60_000, Number(process.env.NOJIN_HYDROMA_STALE_MS ?? 300_000));
    const cutoff = new Date(Date.now() - staleMs).toISOString();
    const rows = db.prepare("SELECT id FROM hydroma_runs WHERE org_id = ? AND status = 'RUNNING' AND updated_at < ?").all(scope.orgId, cutoff);
    let reconciled = 0;
    db.exec("BEGIN");
    try {
      for (const row of rows) {
        const info = db.prepare("UPDATE hydroma_runs SET status = 'FAILED', reconciliation_required = 1, error = ?, completed_at = ?, updated_at = ? WHERE id = ? AND org_id = ? AND status = 'RUNNING'").run("Stale execution; reconciliation required.", now(), now(), row.id, scope.orgId);
        if (info.changes > 0) {
          reconciled += 1;
          audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.run.reconcile", entity: "hydroma_runs", entityId: row.id, detail: { from: "RUNNING", to: "FAILED", reconciliationRequired: true } });
        }
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 200, { reconciled });
  }, { auth: true });

  /* ------------------ controlled model execution (3.101) ------------------ */

  route("POST", /^\/v1\/hydroma\/runs\/(?<id>[\w-]+)\/execute$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot execute models.");
    const row = db.prepare("SELECT * FROM hydroma_runs WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Run not found.");

    const latest = db.prepare("SELECT * FROM hydroma_execution_attempts WHERE run_id = ? AND org_id = ? ORDER BY attempt DESC LIMIT 1").get(row.id, scope.orgId);
    if (latest?.status === "SUCCEEDED") return json(res, 200, { attempt: attemptView(latest), duplicate: true });
    if (latest?.status === "RUNNING") return fail(res, 409, "execution_in_progress", "Execution already in progress.");

    if (row.snapshot_json) {
      let snapshot = null;
      try { snapshot = JSON.parse(row.snapshot_json); } catch { snapshot = null; }
      if (!snapshot || hashJson(snapshot) !== row.snapshot_fingerprint) {
        return fail(res, 409, "snapshot_integrity", "snapshot fingerprint mismatch");
      }
    }
    if (row.dataset_id && row.dataset_revision !== null && !db.prepare("SELECT id FROM dataset_revisions WHERE dataset_id = ? AND org_id = ? AND revision = ?").get(row.dataset_id, scope.orgId, row.dataset_revision)) {
      return fail(res, 422, "invalid_revision", "dataset revision not found");
    }

    const body = await readJson(req);
    const mode = str(body.mode, 20) || "client";
    if (mode !== "client" && mode !== "snapshot") return fail(res, 422, "invalid_mode", "mode must be client or snapshot");
    if (!body.modelInput || typeof body.modelInput !== "object" || Array.isArray(body.modelInput)) {
      if (mode === "snapshot") return fail(res, 422, "snapshot_input_unsupported", "snapshot-derived model input is not implemented; supply explicit modelInput");
      return fail(res, 422, "invalid_input", "modelInput object is required (scientific transformations are not inferred)");
    }
    const inputSource = "client";
    const inputJson = canonicalJson(body.modelInput);
    const inputFingerprint = hashJson(body.modelInput);

    const attemptNo = (latest?.attempt ?? 0) + 1;
    const attemptId = newId("attempt");
    const started = now();
    db.prepare("INSERT INTO hydroma_execution_attempts (id, run_id, org_id, attempt, status, model_id, model_version, input_json, input_fingerprint, input_source, started_at) VALUES (?, ?, ?, ?, 'RUNNING', ?, ?, ?, ?, ?, ?)")
      .run(attemptId, row.id, scope.orgId, attemptNo, row.model_id, row.model_version, inputJson, inputFingerprint, inputSource, started);

    const execution = await executeModel({ modelId: row.model_id, modelVersion: row.model_version, input: body.modelInput, runId: row.id });
    if (!execution.ok) {
      const message = execution.message ?? "execution failed";
      db.prepare("UPDATE hydroma_execution_attempts SET status = 'FAILED', error = ?, finished_at = ? WHERE id = ?").run(message, now(), attemptId);
      db.prepare("UPDATE hydroma_runs SET status = 'FAILED', error = ?, completed_at = ?, updated_at = ? WHERE id = ? AND org_id = ? AND status IN ('QUEUED','RUNNING')").run(message, now(), now(), row.id, scope.orgId);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.execute", entity: "hydroma_runs", entityId: row.id, detail: { attempt: attemptNo, status: "FAILED", code: execution.code } });
      const status = execution.code === "timeout" ? 504 : execution.code === "capacity_exhausted" ? 503 : 502;
      return fail(res, status, execution.code ?? "engine_error", message);
    }

    const outputFingerprint = hashJson(execution.result);
    db.prepare("UPDATE hydroma_execution_attempts SET status = 'SUCCEEDED', manifest_json = ?, manifest_fingerprint = ?, output_json = ?, output_fingerprint = ?, finished_at = ? WHERE id = ?")
      .run(canonicalJson(execution.manifest), execution.manifestFingerprint ?? null, canonicalJson(execution.result), outputFingerprint, now(), attemptId);
    db.prepare("UPDATE hydroma_runs SET status = 'COMPLETED', output_json = ?, result_summary = ?, provenance_json = ?, completed_at = ?, updated_at = ?, scientific_status = 'NOT_VALIDATED', software_maturity = NULL WHERE id = ? AND org_id = ? AND status IN ('QUEUED','RUNNING')")
      .run(canonicalJson(execution.result), "Model execution completed.", canonicalJson(execution.manifest), now(), now(), row.id, scope.orgId);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "hydroma.execute", entity: "hydroma_runs", entityId: row.id, detail: { attempt: attemptNo, status: "SUCCEEDED" } });
    return json(res, 200, { attempt: attemptView(db.prepare("SELECT * FROM hydroma_execution_attempts WHERE id = ?").get(attemptId)) });
  }, { auth: true });
}
