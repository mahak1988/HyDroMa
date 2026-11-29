/**
 * resources domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerResourcesRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ----------------------------- resources ------------------------------ */


  // Project status workflow (state machine). Status is NOT a free string: it only
  // advances along the allowed edges below, through the transition endpoint.
  const PROJECT_STATUS = ["planned", "active", "on_hold", "completed"];
  const PROJECT_TRANSITIONS = {
    planned: ["active", "on_hold"],
    active: ["on_hold", "completed"],
    on_hold: ["planned", "active"],
    completed: [],
  };

  // Crop-cycle (agricultural season) workflow. A crop cycle is a real agronomic
  // record: it belongs to a farm, covers a season window and an area, and moves
  // through a planting→harvest lifecycle. Status is workflow-owned (transition
  // endpoint only); the create step validates the agronomy against the farm.
  const CROP_CYCLE_STATUS = ["planned", "approved", "planted", "growing", "harvested"];
  const CROP_CYCLE_TRANSITIONS = {
    planned: ["approved"],
    approved: ["planted", "planned"],
    planted: ["growing"],
    growing: ["harvested"],
    harvested: [],
  };


  // Validate a crop cycle against agronomic rules. Returns an error tuple or null.
  // Rules: a farm must exist in the same org; area > 0 and ≤ the farm's areaHa
  // (when the farm declares one); a crop name is required; the season window must
  // be a valid date range with end strictly after start.
  const validateCropCycle = (orgId, data) => {
    const name = str(data.crop, 120);
    if (name.length < 2) return [422, "invalid_crop", "A crop name is required."];
    const farmId = str(data.farmId, 80);
    if (!farmId) return [422, "invalid_farm", "A farm is required for a crop cycle."];
    const farm = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'farms'").get(farmId, orgId);
    if (!farm) return [404, "not_found", "Farm not found."];
    const areaHa = Number(data.areaHa);
    if (!Number.isFinite(areaHa) || areaHa <= 0) return [422, "invalid_area", "Area must be a positive number of hectares."];
    const farmArea = Number(JSON.parse(farm.data).areaHa);
    if (Number.isFinite(farmArea) && farmArea > 0 && areaHa > farmArea) {
      return [422, "area_exceeds_farm", "The crop area cannot exceed the farm area."];
    }
    if (!isoDate(data.seasonStart) || !isoDate(data.seasonEnd)) {
      return [422, "invalid_season", "A valid season start and end date are required."];
    }
    if (Date.parse(data.seasonEnd) <= Date.parse(data.seasonStart)) {
      return [422, "invalid_season", "The season end must be after the start."];
    }
    return null;
  };

  // Derived, read-only agronomic indicator: yield attainment = actual / expected.
  // Computed on read (never stored), null until a harvest is recorded.
  const withYieldAttainment = (record) => {
    if (record.type !== "cropCycles") return record;
    const expected = Number(record.expectedYield);
    const actual = record.actualYield == null ? NaN : Number(record.actualYield);
    const attainment =
      Number.isFinite(expected) && expected > 0 && Number.isFinite(actual) && actual >= 0
        ? Math.round((actual / expected) * 1000) / 10
        : null;
    return { ...record, yieldAttainmentPct: attainment };
  };

  // Irrigation event (field observation). This is a RECORDED OBSERVATION, not a
  // modeled or scientifically validated result: no ET0, water balance or schedule
  // is computed here. Validation enforces agronomic/operational integrity only:
  // a known unit, a positive quantity, a valid date/time, a farm that exists in
  // the same org, and — when a crop cycle is referenced — that it belongs to the
  // same farm and org.
  const IRRIGATION_UNITS = ["mm", "m3", "L", "m3/ha"];
  const IRRIGATION_METHODS = ["surface", "sprinkler", "drip", "manual", "other"];
  const validateIrrigationEvent = (orgId, data) => {
    const farmId = str(data.farmId, 80);
    if (!farmId) return [422, "invalid_farm", "A farm is required for an irrigation record."];
    const farm = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'farms'").get(farmId, orgId);
    if (!farm) return [404, "not_found", "Farm not found."];
    const quantity = Number(data.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return [422, "invalid_quantity", "Quantity must be a positive number."];
    const unit = str(data.unit, 16);
    if (!IRRIGATION_UNITS.includes(unit)) return [422, "invalid_unit", "Unknown irrigation unit."];
    const method = str(data.method, 24) || "other";
    if (!IRRIGATION_METHODS.includes(method)) return [422, "invalid_method", "Unknown irrigation method."];
    const occurredAt = str(data.occurredAt, 40);
    if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) return [422, "invalid_datetime", "A valid irrigation date/time is required."];
    const cropCycleId = str(data.cropCycleId, 80);
    if (cropCycleId) {
      const cycle = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'cropCycles'").get(cropCycleId, orgId);
      if (!cycle) return [404, "not_found", "Crop cycle not found."];
      if (str(JSON.parse(cycle.data).farmId, 80) !== farmId) {
        return [422, "crop_cycle_farm_mismatch", "The crop cycle must belong to the same farm."];
      }
    }
    return null;
  };

  // Field observation (agronomic field condition record). A RECORDED OBSERVATION,
  // not a verified scientific conclusion: no diagnosis, no recommendation, no model.
  // Validation enforces operational integrity only: a farm that exists in the same
  // org, a known category and severity, an observer, a valid date/time and a
  // description; when a crop cycle is referenced it must belong to the same farm.
  const OBS_CATEGORIES = ["soil", "water", "crop_health", "pest", "weed", "disease", "growth", "other"];
  const OBS_SEVERITY = ["none", "low", "moderate", "high", "critical"];
  const validateFieldObservation = (orgId, data) => {
    const farmId = str(data.farmId, 80);
    if (!farmId) return [422, "invalid_farm", "A farm is required for a field observation."];
    const farm = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'farms'").get(farmId, orgId);
    if (!farm) return [404, "not_found", "Farm not found."];
    const category = str(data.category, 32);
    if (!OBS_CATEGORIES.includes(category)) return [422, "invalid_category", "Unknown observation category."];
    const severity = str(data.severity, 16) || "none";
    if (!OBS_SEVERITY.includes(severity)) return [422, "invalid_severity", "Unknown severity level."];
    const observer = str(data.observer, 120);
    if (observer.length < 2) return [422, "invalid_observer", "An observer is required."];
    const description = str(data.description, 2000);
    if (description.length < 2) return [422, "invalid_description", "A description is required."];
    const observedAt = str(data.observedAt, 40);
    if (!observedAt || Number.isNaN(Date.parse(observedAt))) return [422, "invalid_datetime", "A valid observation date/time is required."];
    const cropCycleId = str(data.cropCycleId, 80);
    if (cropCycleId) {
      const cycle = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'cropCycles'").get(cropCycleId, orgId);
      if (!cycle) return [404, "not_found", "Crop cycle not found."];
      if (str(JSON.parse(cycle.data).farmId, 80) !== farmId) {
        return [422, "crop_cycle_farm_mismatch", "The crop cycle must belong to the same farm."];
      }
    }
    return null;
  };

  route("GET", /^\/v1\/resources\/(?<type>[A-Za-z-]+)$/u, async (req, res, ctx, url) => {
    const type = ctx.params.type;
    if (!RESOURCE_TYPES.has(type)) return fail(res, 404, "not_found", "Unknown resource type.");
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM resources WHERE org_id = ? AND type = ? ORDER BY updated_at DESC").all(scope.orgId, type);
    return json(res, 200, { items: rows.map((row) => withYieldAttainment({ id: row.id, type: row.type, ...JSON.parse(row.data) })), nextCursor: null, total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/resources\/(?<type>[A-Za-z-]+)$/u, async (req, res, ctx) => {
    const type = ctx.params.type;
    if (!RESOURCE_TYPES.has(type)) return fail(res, 404, "not_found", "Unknown resource type.");
    const body = await readJson(req);
    const orgId = str(body.organizationId) || membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot create records.");
    const id = newId("res");
    const at = now();
    const { organizationId: _ignored, ...data } = body;
    // A project's status is owned by the workflow, not the client: a new project
    // always starts `planned` and can only change via the transition endpoint.
    if (type === "projects") {
      data.status = "planned";
      // Vertical Slice 3 (Restoration Project): a restoration project is born
      // from a territory of the same organization and declares its kind up
      // front. Standard projects are unaffected (kind defaults to "standard").
      const kind = data.kind === undefined ? "standard" : str(data.kind, 20);
      if (!["standard", "restoration"].includes(kind)) {
        return fail(res, 422, "invalid_kind", "Project kind must be standard or restoration.");
      }
      data.kind = kind;
      const territoryId = str(data.territoryId, 80) || null;
      if (kind === "restoration" && !territoryId) {
        return fail(res, 422, "territory_required", "A restoration project must be linked to a territory of this organization.");
      }
      if (territoryId) {
        // Vertical Slice 3 links a project to a territory. The link resolves
        // against the Phase 4.1 Territory Registry first; if it is not a
        // registry entry it may still reference a legacy generic resource
        // (landscapes/sites) so existing platform relationships keep working.
        const inRegistry = db.prepare("SELECT id FROM territories WHERE id = ? AND org_id = ?").get(territoryId, orgId);
        const legacy = inRegistry
          ? null
          : db.prepare("SELECT id FROM resources WHERE id = ? AND org_id = ? AND type IN ('landscapes','sites')").get(territoryId, orgId);
        if (!inRegistry && !legacy) {
          return fail(res, 422, "unknown_territory", "The linked territory does not exist in this organization.");
        }
        data.territoryKind = inRegistry ? "registry" : "resource";
      }
      data.territoryId = territoryId;
    }
    // A crop cycle is validated against the farm and starts its lifecycle `planned`.
    if (type === "cropCycles") {
      const invalid = validateCropCycle(orgId, data);
      if (invalid) return fail(res, ...invalid);
      data.status = "planned";
      data.expectedYield = Number(data.expectedYield) || null;
      data.actualYield = null;
      data.farmId = str(data.farmId, 80);
      data.crop = str(data.crop, 120);
      data.areaHa = Number(data.areaHa);
      data.seasonStart = str(data.seasonStart, 10);
      data.seasonEnd = str(data.seasonEnd, 10);
    }
    // An irrigation event is a validated field observation linked to a farm and
    // (optionally) a crop cycle. No science is performed; only integrity checks.
    if (type === "irrigationEvents") {
      const invalid = validateIrrigationEvent(orgId, data);
      if (invalid) return fail(res, ...invalid);
      data.farmId = str(data.farmId, 80);
      data.cropCycleId = str(data.cropCycleId, 80) || null;
      data.quantity = Number(data.quantity);
      data.unit = str(data.unit, 16);
      data.method = str(data.method, 24) || "other";
      data.occurredAt = str(data.occurredAt, 40);
      data.notes = str(data.notes, 500);
    }
    // A field observation is a validated record of field conditions linked to a
    // farm and (optionally) a crop cycle. No diagnosis/recommendation is produced.
    if (type === "fieldObservations") {
      const invalid = validateFieldObservation(orgId, data);
      if (invalid) return fail(res, ...invalid);
      data.farmId = str(data.farmId, 80);
      data.cropCycleId = str(data.cropCycleId, 80) || null;
      data.category = str(data.category, 32);
      data.severity = str(data.severity, 16) || "none";
      data.observer = str(data.observer, 120);
      data.description = str(data.description, 2000);
      data.observedAt = str(data.observedAt, 40);
      data.notes = str(data.notes, 500);
    }
    db.prepare("INSERT INTO resources (id, org_id, type, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      id,
      orgId,
      type,
      JSON.stringify(data),
      at,
      at,
    );
    audit(db, { orgId, actorId: ctx.user.id, action: `${type}.create`, entity: type, entityId: id });
    return json(res, 201, withYieldAttainment({ id, type, ...data }));
  }, { auth: true });

  route("GET", /^\/v1\/resources\/(?<type>[A-Za-z-]+)\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = ?").get(ctx.params.id, scope.orgId, ctx.params.type);
    if (!row) return fail(res, 404, "not_found", "Record not found.");
    return json(res, 200, withYieldAttainment({ id: row.id, type: row.type, ...JSON.parse(row.data) }));
  }, { auth: true });

  route("PATCH", /^\/v1\/resources\/(?<type>[A-Za-z-]+)\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update records.");
    const row = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = ?").get(ctx.params.id, scope.orgId, ctx.params.type);
    if (!row) return fail(res, 404, "not_found", "Record not found.");
    const body = await readJson(req);
    const { organizationId: _ignored, ...patch } = body;
    // Project status is workflow-owned: reject a direct status write so the state
    // machine cannot be bypassed. Clients must POST …/projects/:id/transition.
    if (ctx.params.type === "projects" && Object.prototype.hasOwnProperty.call(patch, "status")) {
      return fail(res, 409, "status_is_workflow_owned", "Project status changes must use the transition endpoint.");
    }
    // Crop-cycle status is workflow-owned too. Agronomic fields may be edited only
    // while still `planned` (before approval locks the plan).
    if (ctx.params.type === "cropCycles") {
      if (Object.prototype.hasOwnProperty.call(patch, "status")) {
        return fail(res, 409, "status_is_workflow_owned", "Crop-cycle status changes must use the transition endpoint.");
      }
      const current = JSON.parse(row.data);
      if (String(current.status ?? "planned") !== "planned") {
        return fail(res, 409, "plan_locked", "A crop cycle can only be edited while it is planned.");
      }
      const candidate = { ...current, ...patch };
      const invalid = validateCropCycle(scope.orgId, candidate);
      if (invalid) return fail(res, ...invalid);
      patch.areaHa = Number(candidate.areaHa);
    }
    // Irrigation events are always editable (observations), but every edit is
    // re-validated for integrity (farm/crop-cycle/quantity/unit/datetime).
    if (ctx.params.type === "irrigationEvents") {
      const candidate = { ...JSON.parse(row.data), ...patch };
      const invalid = validateIrrigationEvent(scope.orgId, candidate);
      if (invalid) return fail(res, ...invalid);
      patch.quantity = Number(candidate.quantity);
    }
    // Field observations are editable but every edit is re-validated for integrity.
    if (ctx.params.type === "fieldObservations") {
      const candidate = { ...JSON.parse(row.data), ...patch };
      const invalid = validateFieldObservation(scope.orgId, candidate);
      if (invalid) return fail(res, ...invalid);
    }
    const merged = { ...JSON.parse(row.data), ...patch };
    db.prepare("UPDATE resources SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(merged), now(), row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: `${ctx.params.type}.update`, entity: ctx.params.type, entityId: row.id });
    return json(res, 200, { id: row.id, type: row.type, ...merged });
  }, { auth: true });

  // Project status transition (state machine). The only legal way to change a
  // project's status. Enforces the allowed edge, tenancy and write role, and
  // writes an audit row describing the from→to change.
  route("POST", /^\/v1\/resources\/projects\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change project status.");
    const row = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'projects'").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Project not found.");
    const body = await readJson(req);
    const to = str(body.to, 40);
    const projectData = JSON.parse(row.data);
    const from = String(projectData.status ?? "planned");
    // Vertical Slice 3 (Restoration Project) honesty gates: Territory →
    // Baseline → Project → Activities → Tasks → Observations → Indicators →
    // Monitoring → Evaluation. A restoration project cannot start execution
    // without a registered baseline, and cannot be closed without an issued
    // MRV evaluation report. Standard projects pass through unchanged.
    const gates = { restorationBaseline: false, restorationEvaluation: false };
    if (projectData.kind === "restoration" && from === "planned" && to === "active") {
      const baselines = db.prepare("SELECT COUNT(*) AS n FROM mrv_baselines WHERE org_id = ? AND project_id = ?").get(scope.orgId, row.id).n;
      if (!baselines) {
        return fail(res, 409, "baseline_required", "A restoration project needs a registered baseline before it can start execution.", { gate: "restoration.baseline" });
      }
      gates.restorationBaseline = true;
    }
    if (projectData.kind === "restoration" && to === "completed") {
      const reports = db.prepare("SELECT COUNT(*) AS n FROM mrv_reports WHERE org_id = ? AND project_id = ? AND status IN ('issued','verified')").get(scope.orgId, row.id).n;
      if (!reports) {
        return fail(res, 409, "evaluation_report_required", "A restoration project needs an issued MRV evaluation report before it can be completed.", { gate: "restoration.evaluation" });
      }
      gates.restorationEvaluation = true;
    }
    if (!PROJECT_STATUS.includes(to)) return fail(res, 422, "invalid_status", "Unknown project status.");
    if (to === from) return json(res, 200, { id: row.id, type: "projects", ...projectData });
    if (!(PROJECT_TRANSITIONS[from] ?? []).includes(to)) {
      return fail(res, 409, "invalid_transition", `Cannot move a project from ${from} to ${to}.`, { from, to, allowed: PROJECT_TRANSITIONS[from] ?? [] });
    }
    const merged = { ...projectData, status: to };
    db.prepare("UPDATE resources SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(merged), now(), row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "project.transition", entity: "projects", entityId: row.id, detail: { from, to, gates } });
    return json(res, 200, { id: row.id, type: "projects", ...merged });
  }, { auth: true });

  // Crop-cycle status transition (agronomic lifecycle state machine). The only
  // legal way to advance a crop cycle. Recording a harvest captures actualYield.
  route("POST", /^\/v1\/resources\/cropCycles\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change crop-cycle status.");
    const row = db.prepare("SELECT * FROM resources WHERE id = ? AND org_id = ? AND type = 'cropCycles'").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Crop cycle not found.");
    const body = await readJson(req);
    const to = str(body.to, 40);
    const data = JSON.parse(row.data);
    const from = String(data.status ?? "planned");
    if (!CROP_CYCLE_STATUS.includes(to)) return fail(res, 422, "invalid_status", "Unknown crop-cycle status.");
    if (to === from) return json(res, 200, withYieldAttainment({ id: row.id, type: "cropCycles", ...data }));
    if (!(CROP_CYCLE_TRANSITIONS[from] ?? []).includes(to)) {
      return fail(res, 409, "invalid_transition", `Cannot move a crop cycle from ${from} to ${to}.`, { from, to, allowed: CROP_CYCLE_TRANSITIONS[from] ?? [] });
    }
    const merged = { ...data, status: to };
    if (to === "harvested") {
      const actual = Number(body.actualYield);
      if (!Number.isFinite(actual) || actual < 0) {
        return fail(res, 422, "invalid_yield", "A non-negative actualYield is required to record a harvest.");
      }
      merged.actualYield = actual;
    }
    db.prepare("UPDATE resources SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(merged), now(), row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "cropCycle.transition", entity: "cropCycles", entityId: row.id, detail: { from, to } });
    return json(res, 200, withYieldAttainment({ id: row.id, type: "cropCycles", ...merged }));
  }, { auth: true });

  route("DELETE", /^\/v1\/resources\/(?<type>[A-Za-z-]+)\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) return fail(res, 403, "forbidden", "Only owner or admin can delete records.");
    const info = db.prepare("DELETE FROM resources WHERE id = ? AND org_id = ? AND type = ?").run(ctx.params.id, scope.orgId, ctx.params.type);
    if (info.changes === 0) return fail(res, 404, "not_found", "Record not found.");
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: `${ctx.params.type}.delete`, entity: ctx.params.type, entityId: ctx.params.id });
    return json(res, 200, { ok: true });
  }, { auth: true });
}
