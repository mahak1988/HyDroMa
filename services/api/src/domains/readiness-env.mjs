/**
 * readiness-env domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerReadinessEnvRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  route("GET", /^\/v1\/hydroma\/readiness$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const { out } = computeReadiness(scope.orgId, str(url.searchParams.get("farmId") ?? "", 80), str(url.searchParams.get("cropCycleId") ?? "", 80));
    return json(res, 200, out);
  }, { auth: true });

  route("POST", /^\/v1\/hydroma\/readiness\/assessments$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create assessments.");
    const body = await readJson(req);
    const farmId = str(body.farmId, 80); const cropCycleId = str(body.cropCycleId, 80) || null;
    const { out, fingerprint } = computeReadiness(scope.orgId, farmId, cropCycleId);
    const id = newId("hra"); const at = now();
    db.prepare(`INSERT INTO hydroma_readiness_assessments (id, org_id, farm_id, crop_cycle_id, contract_id, contract_version, rules_version, state, snapshot, sources, fingerprint, created_by, created_at, review_state)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSESSMENT_CREATED')`)
      .run(id, scope.orgId, farmId, cropCycleId, out.contractId, out.contractVersion, "1.0.0", out.state, JSON.stringify(out), JSON.stringify(out.sources), fingerprint, ctx.user.id, at);
    return json(res, 201, assessView(db.prepare("SELECT * FROM hydroma_readiness_assessments WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/hydroma\/readiness\/assessments$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"]; const params = [scope.orgId];
    const farmId = url.searchParams.get("farmId"); if (farmId) { where.push("farm_id = ?"); params.push(farmId); }
    const rows = db.prepare(`SELECT * FROM hydroma_readiness_assessments WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 100`).all(...params);
    return json(res, 200, { items: rows.map(assessView), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/hydroma\/readiness\/assessments\/(?<id>[\w-]+)$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM hydroma_readiness_assessments WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Assessment not found.");
    const { fingerprint } = computeReadiness(scope.orgId, row.farm_id, row.crop_cycle_id);
    const current = fingerprint === row.fingerprint ? "current" : "inputs_changed";
    return json(res, 200, { ...assessView(row), currentness: current });
  }, { auth: true });

  route("POST", /^\/v1\/hydroma\/readiness\/assessments\/(?<id>[\w-]+)\/review$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin", "manager"].includes(scope.membership.role)) return fail(res, 403, "forbidden", "Your role cannot review assessments.");
    const row = db.prepare("SELECT * FROM hydroma_readiness_assessments WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Assessment not found.");
    if (row.review_state !== "ASSESSMENT_CREATED" && row.review_state !== "PENDING_REVIEW") return json(res, 200, assessView(row));
    const body = await readJson(req); const decision = str(body.decision, 24);
    if (!["acceptable", "findings"].includes(decision)) return fail(res, 422, "invalid_decision", "decision must be 'acceptable' or 'findings'.");
    const at = now(); const reviewState = decision === "acceptable" ? "REVIEWED_ACCEPTABLE" : "REVIEWED_WITH_FINDINGS";
    db.prepare("INSERT INTO hydroma_readiness_reviews (id, org_id, assessment_id, decision, note, actor_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(newId("hrev"), scope.orgId, row.id, decision, str(body.note, 500) || null, ctx.user.id, at);
    db.prepare("UPDATE hydroma_readiness_assessments SET review_state = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(reviewState, ctx.user.id, at, str(body.note, 500) || null, row.id);
    return json(res, 200, assessView(db.prepare("SELECT * FROM hydroma_readiness_assessments WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("GET", /^\/v1\/hydroma\/readiness\/assessments\/(?<id>[\w-]+)\/reviews$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM hydroma_readiness_reviews WHERE org_id = ? AND assessment_id = ? ORDER BY at ASC").all(scope.orgId, ctx.params.id);
    return json(res, 200, { items: rows.map((e) => ({ id: e.id, decision: e.decision, note: e.note, actorId: e.actor_id, at: e.at })) });
  }, { auth: true });

  // Phase 3.77 — environmental data source registry (catalog only; NO live acquisition).
  const ENV_CATEGORIES = ["weather", "satellite", "soil", "terrain", "water", "landcover", "other"];
  const ENV_STATUSES = ["CATALOGUED", "DOCUMENTED", "CONTRACT_DEFINED", "ADAPTER_IMPLEMENTED", "TESTED"];
  const envView = (r) => ({ id: r.id, orgId: r.org_id, name: r.name, category: r.category, sourceType: r.source_type, provider: r.provider, description: r.description, url: r.url, status: r.status, integrationStatus: r.integration_status, dataAvailability: r.data_availability, spatialCoverage: r.spatial_coverage, temporalCoverage: r.temporal_coverage, updateFrequency: r.update_frequency, variables: r.variables ? JSON.parse(r.variables) : [], units: r.units ? JSON.parse(r.units) : [], dataFormat: r.data_format, accessMethod: r.access_method, license: r.license, licenseReview: r.license_review, provenanceReq: r.provenance_req, limitations: r.limitations, contractVersion: r.contract_version, createdAt: r.created_at, updatedAt: r.updated_at });

  route("GET", /^\/v1\/env\/sources$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"]; const params = [scope.orgId];
    const category = url.searchParams.get("category"); if (category) { where.push("category = ?"); params.push(category); }
    const rows = db.prepare(`SELECT * FROM env_sources WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 200`).all(...params);
    return json(res, 200, { items: rows.map(envView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/env\/sources$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot add sources.");
    const body = await readJson(req);
    const name = str(body.name, 200); if (name.length < 2) return fail(res, 422, "invalid_name", "A name is required.");
    const category = str(body.category, 24); if (!ENV_CATEGORIES.includes(category)) return fail(res, 422, "invalid_category", "Unknown category.");
    const sourceType = str(body.sourceType, 24); if (!sourceType) return fail(res, 422, "invalid_type", "sourceType is required.");
    const status = str(body.integrationStatus, 24) || "CATALOGUED";
    if (status === "INTEGRATION_APPROVED") return fail(res, 422, "approval_not_implemented", "Integration approval is not implemented; live acquisition is not authorized.");
    if (!ENV_STATUSES.includes(status)) return fail(res, 422, "invalid_status", "Unknown integration status.");
    const id = newId("env"); const at = now();
    db.prepare(`INSERT INTO env_sources (id, org_id, name, category, source_type, provider, description, url, status, integration_status, data_availability, spatial_coverage, temporal_coverage, update_frequency, variables, units, data_format, access_method, license, license_review, provenance_req, limitations, contract_version, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, scope.orgId, name, category, sourceType, str(body.provider, 120) || null, str(body.description, 500) || null, str(body.url, 300) || null, status, status, str(body.dataAvailability, 24) || "unknown", str(body.spatialCoverage, 120) || null, str(body.temporalCoverage, 120) || null, str(body.updateFrequency, 60) || null, JSON.stringify(body.variables ?? []), JSON.stringify(body.units ?? []), str(body.dataFormat, 40) || null, str(body.accessMethod, 40) || null, str(body.license, 120) || null, "unknown", str(body.provenanceReq, 300) || null, str(body.limitations, 500) || null, str(body.contractVersion, 40) || null, ctx.user.id, at, at);
    return json(res, 201, envView(db.prepare("SELECT * FROM env_sources WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/env\/sources\/(?<id>[\w-]+)$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM env_sources WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Source not found.");
    return json(res, 200, envView(row));
  }, { auth: true });

  route("PATCH", /^\/v1\/env\/sources\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update sources.");
    const row = db.prepare("SELECT * FROM env_sources WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Source not found.");
    const body = await readJson(req);
    const status = body.integrationStatus != null ? str(body.integrationStatus, 24) : row.integration_status;
    if (status === "INTEGRATION_APPROVED") return fail(res, 422, "approval_not_implemented", "Integration approval is not implemented.");
    if (!ENV_STATUSES.includes(status)) return fail(res, 422, "invalid_status", "Unknown integration status.");
    db.prepare("UPDATE env_sources SET name = ?, description = ?, integration_status = ?, status = ?, limitations = ?, updated_at = ? WHERE id = ?")
      .run(body.name != null ? str(body.name, 200) : row.name, body.description != null ? str(body.description, 500) : row.description, status, status, body.limitations != null ? str(body.limitations, 500) : row.limitations, now(), row.id);
    return json(res, 200, envView(db.prepare("SELECT * FROM env_sources WHERE id = ?").get(row.id)));
  }, { auth: true });
}
