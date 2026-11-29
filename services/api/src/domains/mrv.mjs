/**
 * MRV (Monitoring, Reporting, Verification) domain routes — blueprint §20–21 / Vertical Slice 6, ADR-0014 (Phase 4.1).
 * Registration order is owned by server.mjs and matches the original order.
 */
import { domainContext as D } from "./context.mjs";

export function registerMrvRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ---------------------------------------------------------------------------
   * MRV subsystem — Monitoring, Reporting, Verification (blueprint §20–21,
   * Vertical Slice 6). The chain is enforced in code: indicators declare unit /
   * method / source / measurement period (§21.2); evidence carries provenance
   * and quality (§21.3); a report can only be issued when every value cites
   * evidence from its own indicator with a matching unit; verification is a
   * separate, independent review by someone who neither created nor issued the
   * report (§21.4). A report is NOT scientific validation and this subsystem
   * NEVER produces tradeable carbon or monetary claims.
   * ------------------------------------------------------------------------- */
  const MRV_INDICATOR_SOURCES = new Set(["measurement", "estimate", "model", "satellite", "sensor", "user_entry"]);
  const MRV_EVIDENCE_KINDS = new Set([
    "measurement",
    "photo",
    "document",
    "report",
    "satellite_data",
    "sensor_data",
    "field_observation",
    "scientific_run",
    "operations_log",
  ]);
  const MRV_PLAN_STATUS = ["draft", "active", "closed"];
  const MRV_PLAN_TRANSITIONS = {
    draft: ["active"],
    active: ["closed"],
    closed: [],
  };
  const MRV_VERDICTS = new Set(["verified", "rejected", "needs_more_evidence"]);

  const mrvIndicatorView = (row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    unit: row.unit,
    method: row.method,
    source: row.source,
    measurementPeriod: row.measurement_period,
    limits: row.limits,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  const mrvBaselineView = (row) => ({
    id: row.id,
    projectId: row.project_id,
    territoryId: row.territory_id,
    title: row.title,
    asOf: row.as_of,
    items: JSON.parse(row.items ?? "[]"),
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  const mrvPlanView = (row) => ({
    id: row.id,
    indicatorId: row.indicator_id,
    baselineId: row.baseline_id,
    projectId: row.project_id,
    frequency: row.frequency,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  const mrvEvidenceView = (row) => ({
    id: row.id,
    indicatorId: row.indicator_id,
    planId: row.plan_id,
    kind: row.kind,
    sourceRef: row.source_ref,
    collectedAt: row.collected_at,
    location: row.location,
    quality: row.quality,
    provenance: JSON.parse(row.provenance ?? "{}"),
    createdAt: row.created_at,
  });
  const mrvReportView = (row) => ({
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    summary: row.summary,
    values: JSON.parse(row.entries ?? "[]"),
    status: row.status,
    issuedAt: row.issued_at,
    issuedBy: row.issued_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

  // Validates a report value set against the organization's indicator registry.
  // `final` marks the issue gate: everything must be complete and every value
  // must cite evidence from its own indicator with a matching unit. Draft
  // create/patch validate structure only (indicator, value, unit and any cited
  // evidence that is present), so a report can be assembled incrementally.
  // Returns [status, code, message, details] on the first problem, or null.
  const mrvReportValuesProblem = (orgId, values, { final = false } = {}) => {
    if (!Array.isArray(values) || (final && values.length === 0)) {
      return [422, "values_required", "A report must reference at least one indicator value before it can be issued."];
    }
    if (values.length > 200) return [422, "too_many_values", "A report can carry at most 200 indicator values."];
    for (const entry of values) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return [422, "invalid_value", "Each report value must be an object."];
      }
      const indicatorId = str(entry.indicatorId, 80);
      if (!indicatorId) return [422, "invalid_value", "Each report value needs an indicatorId."];
      const indicator = db.prepare("SELECT id, unit FROM mrv_indicators WHERE id = ? AND org_id = ?").get(indicatorId, orgId);
      if (!indicator) return [422, "unknown_indicator", "A report value references an indicator that does not exist in this organization.", { indicatorId }];
      if (!Number.isFinite(Number(entry.value)) || Number(entry.value) < 0) {
        return [422, "invalid_value", "Each report value needs a non-negative finite number.", { indicatorId }];
      }
      const unit = str(entry.unit, 20);
      if (unit && unit !== indicator.unit) {
        return [422, "unit_mismatch", "The reported unit must match the indicator's declared unit.", { indicatorId, expected: indicator.unit, got: unit }];
      }
      if (final && !unit) {
        return [422, "unit_required", "An issued report value must carry the indicator's declared unit.", { indicatorId, expected: indicator.unit }];
      }
      const evidenceIds = entry.evidenceIds;
      if (final && (!Array.isArray(evidenceIds) || evidenceIds.length === 0)) {
        return [422, "evidence_required", "Every reported value must cite at least one piece of evidence.", { indicatorId }];
      }
      if (Array.isArray(evidenceIds)) {
        if (evidenceIds.length > 50) {
          return [422, "too_much_evidence", "A report value can cite at most 50 evidence records.", { indicatorId }];
        }
        for (const evidenceId of evidenceIds) {
          const evidence = db.prepare("SELECT id, indicator_id FROM mrv_evidence WHERE id = ? AND org_id = ?").get(str(evidenceId, 80), orgId);
          if (!evidence) return [422, "unknown_evidence", "A cited evidence record does not exist in this organization.", { indicatorId, evidenceId }];
          if (evidence.indicator_id !== indicatorId) {
            return [422, "evidence_indicator_mismatch", "Evidence must belong to the same indicator as the value it supports.", { indicatorId, evidenceId }];
          }
        }
      }
    }
    return null;
  };

  route("POST", /^\/v1\/mrv\/indicators$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot define indicators.");
    const body = await readJson(req);
    const code = str(body.code, 40);
    const name = str(body.name, 160);
    const unit = str(body.unit, 20);
    const method = str(body.method, 300);
    const source = str(body.source, 20);
    const measurementPeriod = str(body.measurementPeriod, 40);
    const limits = str(body.limits, 600) || null;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/u.test(code)) return fail(res, 422, "invalid_code", "An indicator code uses letters, digits, dot, underscore or dash (2–40 chars).");
    if (!name || !unit || !method || !measurementPeriod) {
      return fail(res, 422, "indicator_incomplete", "An indicator needs a name, a unit, a method and a measurement period (blueprint §21.2).");
    }
    if (!MRV_INDICATOR_SOURCES.has(source)) {
      return fail(res, 422, "invalid_source", "An indicator source must be measurement, estimate, model, satellite, sensor or user_entry.");
    }
    if (db.prepare("SELECT id FROM mrv_indicators WHERE org_id = ? AND code = ?").get(scope.orgId, code)) {
      return fail(res, 409, "duplicate_code", "An indicator with this code already exists in the organization.");
    }
    const id = newId("mrvi");
    const at = now();
    db.prepare(
      "INSERT INTO mrv_indicators (id, org_id, code, name, unit, method, source, measurement_period, limits, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'defined', ?, ?, ?)",
    ).run(id, scope.orgId, code, name, unit, method, source, measurementPeriod, limits, ctx.user.id, at, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.indicator.create", entity: "mrv_indicators", entityId: id, detail: { code, source, unit } });
    return json(res, 201, { id, code, name, unit, method, source, measurementPeriod, limits, status: "defined" });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/indicators$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const status = url.searchParams.get("status");
    const source = url.searchParams.get("source");
    let rows;
    if (status && source) {
      rows = db.prepare("SELECT * FROM mrv_indicators WHERE org_id = ? AND status = ? AND source = ? ORDER BY code").all(scope.orgId, status, source);
    } else if (status) {
      rows = db.prepare("SELECT * FROM mrv_indicators WHERE org_id = ? AND status = ? ORDER BY code").all(scope.orgId, status);
    } else if (source) {
      rows = db.prepare("SELECT * FROM mrv_indicators WHERE org_id = ? AND source = ? ORDER BY code").all(scope.orgId, source);
    } else {
      rows = db.prepare("SELECT * FROM mrv_indicators WHERE org_id = ? ORDER BY code").all(scope.orgId);
    }
    return json(res, 200, { items: rows.map(mrvIndicatorView), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/indicators\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM mrv_indicators WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Indicator not found.");
    return json(res, 200, mrvIndicatorView(row));
  }, { auth: true });

  route("PATCH", /^\/v1\/mrv\/indicators\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update indicators.");
    const row = db.prepare("SELECT * FROM mrv_indicators WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Indicator not found.");
    const body = await readJson(req);
    const merged = mrvIndicatorView(row);
    if (body.name !== undefined) merged.name = str(body.name, 160) || merged.name;
    if (body.method !== undefined) merged.method = str(body.method, 300) || merged.method;
    if (body.measurementPeriod !== undefined) merged.measurementPeriod = str(body.measurementPeriod, 40) || merged.measurementPeriod;
    if (body.limits !== undefined) merged.limits = str(body.limits, 600) || null;
    if (body.status !== undefined) {
      if (!["defined", "archived"].includes(body.status)) return fail(res, 422, "invalid_status", "Indicator status must be defined or archived.");
      merged.status = body.status;
    }
    // The unit is intentionally immutable: silently changing the unit of an
    // indicator would invalidate every value already reported against it.
    db.prepare("UPDATE mrv_indicators SET name = ?, method = ?, measurement_period = ?, limits = ?, status = ?, updated_at = ? WHERE id = ?").run(
      merged.name, merged.method, merged.measurementPeriod, merged.limits, merged.status, now(), row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.indicator.update", entity: "mrv_indicators", entityId: row.id, detail: { status: merged.status } });
    return json(res, 200, merged);
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/baselines$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot register baselines.");
    const body = await readJson(req);
    const title = str(body.title, 200);
    const asOf = str(body.asOf, 10);
    const projectId = str(body.projectId, 80) || null;
    const territoryId = str(body.territoryId, 80) || null;
    const notes = str(body.notes, 2000) || null;
    if (!title) return fail(res, 422, "invalid_title", "A baseline needs a title.");
    if (!isoDate(asOf)) return fail(res, 422, "invalid_date", "A baseline needs an asOf date in YYYY-MM-DD format.");
    if (projectId && !db.prepare("SELECT id FROM resources WHERE id = ? AND org_id = ? AND type = 'projects'").get(projectId, scope.orgId)) {
      return fail(res, 422, "unknown_project", "The baseline references a project that does not exist in this organization.");
    }
    if (territoryId && !db.prepare("SELECT id FROM territories WHERE id = ? AND org_id = ?").get(territoryId, scope.orgId)) {
      return fail(res, 422, "unknown_territory", "The baseline references a territory that does not exist in this organization.");
    }
    let items = [];
    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length > 100) return fail(res, 422, "invalid_items", "Baseline items must be an array of at most 100 entries.");
      for (const item of body.items) {
        if (!item || typeof item !== "object" || Array.isArray(item)) return fail(res, 422, "invalid_items", "Each baseline item must be an object.");
        const topic = str(item.topic, 80);
        const value = Number(item.value);
        const unit = str(item.unit, 20);
        if (!topic || !Number.isFinite(value) || !unit) {
          return fail(res, 422, "invalid_items", "Each baseline item needs a topic, a finite value and a unit.");
        }
        items.push({
          topic,
          value,
          unit,
          source: str(item.source, 40) || "user_entry",
          method: str(item.method, 120) || null,
          quality: str(item.quality, 120) || null,
        });
      }
    }
    const id = newId("mrvb");
    const at = now();
    db.prepare(
      "INSERT INTO mrv_baselines (id, org_id, project_id, territory_id, title, as_of, items, notes, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'registered', ?, ?, ?)",
    ).run(id, scope.orgId, projectId, territoryId, title, asOf, JSON.stringify(items), notes, ctx.user.id, at, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.baseline.create", entity: "mrv_baselines", entityId: id, detail: { projectId, territoryId, items: items.length } });
    return json(res, 201, { id, projectId, territoryId, title, asOf, items, notes, status: "registered" });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/baselines$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const projectId = url.searchParams.get("projectId");
    const territoryId = url.searchParams.get("territoryId");
    let rows;
    if (projectId) {
      rows = db.prepare("SELECT * FROM mrv_baselines WHERE org_id = ? AND project_id = ? ORDER BY created_at DESC").all(scope.orgId, projectId);
    } else if (territoryId) {
      rows = db.prepare("SELECT * FROM mrv_baselines WHERE org_id = ? AND territory_id = ? ORDER BY created_at DESC").all(scope.orgId, territoryId);
    } else {
      rows = db.prepare("SELECT * FROM mrv_baselines WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    }
    return json(res, 200, { items: rows.map(mrvBaselineView), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/baselines\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM mrv_baselines WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Baseline not found.");
    return json(res, 200, mrvBaselineView(row));
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/plans$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create monitoring plans.");
    const body = await readJson(req);
    const indicatorId = str(body.indicatorId, 80);
    const baselineId = str(body.baselineId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const frequency = str(body.frequency, 40);
    const startDate = str(body.startDate, 10);
    const endDate = str(body.endDate, 10) || null;
    if (!indicatorId || !db.prepare("SELECT id FROM mrv_indicators WHERE id = ? AND org_id = ?").get(indicatorId, scope.orgId)) {
      return fail(res, 422, "unknown_indicator", "A monitoring plan must reference an indicator of this organization.");
    }
    if (baselineId && !db.prepare("SELECT id FROM mrv_baselines WHERE id = ? AND org_id = ?").get(baselineId, scope.orgId)) {
      return fail(res, 422, "unknown_baseline", "The plan references a baseline that does not exist in this organization.");
    }
    if (projectId && !db.prepare("SELECT id FROM resources WHERE id = ? AND org_id = ? AND type = 'projects'").get(projectId, scope.orgId)) {
      return fail(res, 422, "unknown_project", "The plan references a project that does not exist in this organization.");
    }
    if (!frequency) return fail(res, 422, "invalid_frequency", "A monitoring plan needs a measurement frequency.");
    if (!isoDate(startDate)) return fail(res, 422, "invalid_date", "A monitoring plan needs a startDate in YYYY-MM-DD format.");
    if (endDate && (!isoDate(endDate) || endDate < startDate)) {
      return fail(res, 422, "invalid_date", "The plan endDate must be a valid date on or after startDate.");
    }
    const id = newId("mrvp");
    const at = now();
    db.prepare(
      "INSERT INTO mrv_monitoring_plans (id, org_id, indicator_id, baseline_id, project_id, frequency, start_date, end_date, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)",
    ).run(id, scope.orgId, indicatorId, baselineId, projectId, frequency, startDate, endDate, ctx.user.id, at, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.plan.create", entity: "mrv_monitoring_plans", entityId: id, detail: { indicatorId, frequency } });
    return json(res, 201, { id, indicatorId, baselineId, projectId, frequency, startDate, endDate, status: "draft" });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/plans$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const projectId = url.searchParams.get("projectId");
    const indicatorId = url.searchParams.get("indicatorId");
    let rows;
    if (projectId) {
      rows = db.prepare("SELECT * FROM mrv_monitoring_plans WHERE org_id = ? AND project_id = ? ORDER BY created_at DESC").all(scope.orgId, projectId);
    } else if (indicatorId) {
      rows = db.prepare("SELECT * FROM mrv_monitoring_plans WHERE org_id = ? AND indicator_id = ? ORDER BY created_at DESC").all(scope.orgId, indicatorId);
    } else {
      rows = db.prepare("SELECT * FROM mrv_monitoring_plans WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    }
    return json(res, 200, { items: rows.map(mrvPlanView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/plans\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change monitoring plans.");
    const row = db.prepare("SELECT * FROM mrv_monitoring_plans WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Monitoring plan not found.");
    const body = await readJson(req);
    const to = str(body.to, 20);
    const from = row.status;
    if (!MRV_PLAN_STATUS.includes(to)) return fail(res, 422, "invalid_status", "Unknown monitoring plan status.");
    if (to === from) return json(res, 200, mrvPlanView(row));
    if (!(MRV_PLAN_TRANSITIONS[from] ?? []).includes(to)) {
      return fail(res, 409, "invalid_transition", `Cannot move a monitoring plan from ${from} to ${to}.`, { from, to, allowed: MRV_PLAN_TRANSITIONS[from] ?? [] });
    }
    db.prepare("UPDATE mrv_monitoring_plans SET status = ?, updated_at = ? WHERE id = ?").run(to, now(), row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.plan.transition", entity: "mrv_monitoring_plans", entityId: row.id, detail: { from, to } });
    return json(res, 200, { ...mrvPlanView(row), status: to });
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/evidence$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot record evidence.");
    const body = await readJson(req);
    const indicatorId = str(body.indicatorId, 80);
    const planId = str(body.planId, 80) || null;
    const kind = str(body.kind, 24);
    const sourceRef = str(body.sourceRef, 200) || null;
    const collectedAt = str(body.collectedAt, 10);
    const location = str(body.location, 200) || null;
    const quality = str(body.quality, 400) || null;
    if (!indicatorId || !db.prepare("SELECT id FROM mrv_indicators WHERE id = ? AND org_id = ?").get(indicatorId, scope.orgId)) {
      return fail(res, 422, "unknown_indicator", "Evidence must reference an indicator of this organization.");
    }
    if (planId && !db.prepare("SELECT id FROM mrv_monitoring_plans WHERE id = ? AND org_id = ?").get(planId, scope.orgId)) {
      return fail(res, 422, "unknown_plan", "Evidence references a monitoring plan that does not exist in this organization.");
    }
    if (!MRV_EVIDENCE_KINDS.has(kind)) {
      return fail(res, 422, "invalid_kind", "Evidence kind must be one of measurement, photo, document, report, satellite_data, sensor_data, field_observation, scientific_run or operations_log.");
    }
    if (!isoDate(collectedAt)) return fail(res, 422, "invalid_date", "Evidence needs a collectedAt date in YYYY-MM-DD format.");
    let provenance = {};
    if (body.provenance !== undefined) {
      if (!body.provenance || typeof body.provenance !== "object" || Array.isArray(body.provenance)) {
        return fail(res, 422, "invalid_provenance", "Evidence provenance must be an object (who, what, where, how).");
      }
      provenance = body.provenance;
    }
    const id = newId("mrve");
    const at = now();
    db.prepare(
      "INSERT INTO mrv_evidence (id, org_id, indicator_id, plan_id, kind, source_ref, collected_at, location, quality, provenance, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, scope.orgId, indicatorId, planId, kind, sourceRef, collectedAt, location, quality, JSON.stringify(provenance), ctx.user.id, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.evidence.create", entity: "mrv_evidence", entityId: id, detail: { indicatorId, kind, planId } });
    return json(res, 201, { id, indicatorId, planId, kind, sourceRef, collectedAt, location, quality, provenance });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/evidence$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const indicatorId = url.searchParams.get("indicatorId");
    const planId = url.searchParams.get("planId");
    const kind = url.searchParams.get("kind");
    let rows;
    if (indicatorId && planId) {
      rows = db.prepare("SELECT * FROM mrv_evidence WHERE org_id = ? AND indicator_id = ? AND plan_id = ? ORDER BY collected_at DESC").all(scope.orgId, indicatorId, planId);
    } else if (indicatorId) {
      rows = db.prepare("SELECT * FROM mrv_evidence WHERE org_id = ? AND indicator_id = ? ORDER BY collected_at DESC").all(scope.orgId, indicatorId);
    } else if (planId) {
      rows = db.prepare("SELECT * FROM mrv_evidence WHERE org_id = ? AND plan_id = ? ORDER BY collected_at DESC").all(scope.orgId, planId);
    } else {
      rows = db.prepare("SELECT * FROM mrv_evidence WHERE org_id = ? ORDER BY collected_at DESC").all(scope.orgId);
    }
    if (kind) rows = rows.filter((row) => row.kind === kind);
    return json(res, 200, { items: rows.map(mrvEvidenceView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/reports$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create MRV reports.");
    const body = await readJson(req);
    const title = str(body.title, 200);
    const periodStart = str(body.periodStart, 10);
    const periodEnd = str(body.periodEnd, 10);
    const projectId = str(body.projectId, 80) || null;
    const summary = str(body.summary, 4000) || null;
    if (!title) return fail(res, 422, "invalid_title", "A report needs a title.");
    if (!isoDate(periodStart) || !isoDate(periodEnd) || periodEnd < periodStart) {
      return fail(res, 422, "invalid_period", "A report needs a valid reporting period (periodEnd on or after periodStart).");
    }
    if (projectId && !db.prepare("SELECT id FROM resources WHERE id = ? AND org_id = ? AND type = 'projects'").get(projectId, scope.orgId)) {
      return fail(res, 422, "unknown_project", "The report references a project that does not exist in this organization.");
    }
    let values = [];
    if (body.values !== undefined) {
      if (!Array.isArray(body.values)) return fail(res, 422, "invalid_values", "Report values must be an array.");
      const problem = mrvReportValuesProblem(scope.orgId, body.values);
      if (problem) return fail(res, ...problem);
      values = body.values.map((entry) => ({
        indicatorId: str(entry.indicatorId, 80),
        value: Number(entry.value),
        unit: str(entry.unit, 20),
        note: str(entry.note, 200) || null,
        evidenceIds: (Array.isArray(entry.evidenceIds) ? entry.evidenceIds : []).map((evidenceId) => str(evidenceId, 80)),
      }));
    }
    const id = newId("mrvr");
    const at = now();
    db.prepare(
      "INSERT INTO mrv_reports (id, org_id, project_id, title, period_start, period_end, summary, entries, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)",
    ).run(id, scope.orgId, projectId, title, periodStart, periodEnd, summary, JSON.stringify(values), ctx.user.id, at, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.report.create", entity: "mrv_reports", entityId: id, detail: { projectId } });
    return json(res, 201, { id, projectId, title, periodStart, periodEnd, summary, values, status: "draft" });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/reports$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const projectId = url.searchParams.get("projectId");
    const status = url.searchParams.get("status");
    let rows;
    if (projectId && status) {
      rows = db.prepare("SELECT * FROM mrv_reports WHERE org_id = ? AND project_id = ? AND status = ? ORDER BY created_at DESC").all(scope.orgId, projectId, status);
    } else if (projectId) {
      rows = db.prepare("SELECT * FROM mrv_reports WHERE org_id = ? AND project_id = ? ORDER BY created_at DESC").all(scope.orgId, projectId);
    } else if (status) {
      rows = db.prepare("SELECT * FROM mrv_reports WHERE org_id = ? AND status = ? ORDER BY created_at DESC").all(scope.orgId, status);
    } else {
      rows = db.prepare("SELECT * FROM mrv_reports WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    }
    return json(res, 200, { items: rows.map(mrvReportView), total: rows.length });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/reports\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM mrv_reports WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Report not found.");
    return json(res, 200, mrvReportView(row));
  }, { auth: true });

  route("PATCH", /^\/v1\/mrv\/reports\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update MRV reports.");
    const row = db.prepare("SELECT * FROM mrv_reports WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Report not found.");
    if (row.status !== "draft") return fail(res, 409, "not_editable", "Only a draft report can be edited.");
    const body = await readJson(req);
    const merged = mrvReportView(row);
    if (body.title !== undefined) merged.title = str(body.title, 200) || merged.title;
    if (body.summary !== undefined) merged.summary = str(body.summary, 4000) || null;
    if (body.periodStart !== undefined || body.periodEnd !== undefined) {
      const periodStart = body.periodStart !== undefined ? str(body.periodStart, 10) : merged.periodStart;
      const periodEnd = body.periodEnd !== undefined ? str(body.periodEnd, 10) : merged.periodEnd;
      if (!isoDate(periodStart) || !isoDate(periodEnd) || periodEnd < periodStart) {
        return fail(res, 422, "invalid_period", "A report needs a valid reporting period (periodEnd on or after periodStart).");
      }
      merged.periodStart = periodStart;
      merged.periodEnd = periodEnd;
    }
    if (body.values !== undefined) {
      const problem = mrvReportValuesProblem(scope.orgId, body.values);
      if (problem) return fail(res, ...problem);
      merged.values = body.values.map((entry) => ({
        indicatorId: str(entry.indicatorId, 80),
        value: Number(entry.value),
        unit: str(entry.unit, 20),
        note: str(entry.note, 200) || null,
        evidenceIds: (Array.isArray(entry.evidenceIds) ? entry.evidenceIds : []).map((evidenceId) => str(evidenceId, 80)),
      }));
    }
    db.prepare("UPDATE mrv_reports SET title = ?, period_start = ?, period_end = ?, summary = ?, entries = ?, updated_at = ? WHERE id = ?").run(
      merged.title, merged.periodStart, merged.periodEnd, merged.summary, JSON.stringify(merged.values), now(), row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.report.update", entity: "mrv_reports", entityId: row.id, detail: { status: merged.status } });
    return json(res, 200, merged);
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/reports\/(?<id>[\w-]+)\/issue$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot issue MRV reports.");
    const row = db.prepare("SELECT * FROM mrv_reports WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Report not found.");
    if (row.status !== "draft") return fail(res, 409, "invalid_transition", `Only a draft report can be issued (current status: ${row.status}).`);
    const values = JSON.parse(row.entries ?? "[]");
    const problem = mrvReportValuesProblem(scope.orgId, values, { final: true });
    if (problem) return fail(res, ...problem);
    const at = now();
    db.prepare("UPDATE mrv_reports SET status = 'issued', issued_at = ?, issued_by = ?, updated_at = ? WHERE id = ?").run(at, ctx.user.id, at, row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.report.issue", entity: "mrv_reports", entityId: row.id, detail: { values: values.length } });
    return json(res, 200, { ...mrvReportView(db.prepare("SELECT * FROM mrv_reports WHERE id = ?").get(row.id)), status: "issued", issuedAt: at, issuedBy: ctx.user.id });
  }, { auth: true });

  route("POST", /^\/v1\/mrv\/reports\/(?<id>[\w-]+)\/verification$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot verify MRV reports.");
    const row = db.prepare("SELECT * FROM mrv_reports WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Report not found.");
    if (row.status !== "issued") {
      return fail(res, 409, "invalid_transition", "Only an issued report can be verified (blueprint §21.4: verification is separate from reporting).", { status: row.status });
    }
    // Independence gate (blueprint §21.4): the reviewer must be neither the
    // report author nor the user who issued it, so MRV cannot become a
    // self-declaration tool.
    if (ctx.user.id === row.created_by || ctx.user.id === row.issued_by) {
      return fail(res, 422, "independent_reviewer_required", "Verification must be performed by a reviewer who did not create or issue the report.");
    }
    const body = await readJson(req);
    const verdict = str(body.verdict, 24);
    const notes = str(body.notes, 2000) || null;
    if (!MRV_VERDICTS.has(verdict)) return fail(res, 422, "invalid_verdict", "Verdict must be verified, rejected or needs_more_evidence.");
    const nextStatus = verdict === "verified" ? "verified" : verdict === "rejected" ? "rejected" : "draft";
    const at = now();
    const verificationId = newId("mrvv");
    db.prepare("INSERT INTO mrv_verifications (id, org_id, report_id, verdict, notes, reviewer_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      verificationId, scope.orgId, row.id, verdict, notes, ctx.user.id, at,
    );
    db.prepare("UPDATE mrv_reports SET status = ?, updated_at = ? WHERE id = ?").run(nextStatus, at, row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "mrv.report.verification", entity: "mrv_reports", entityId: row.id, detail: { verdict, verificationId, reviewerId: ctx.user.id } });
    return json(res, 200, { verificationId, reportId: row.id, verdict, status: nextStatus });
  }, { auth: true });

  route("GET", /^\/v1\/mrv\/reports\/(?<id>[\w-]+)\/verifications$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT id FROM mrv_reports WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Report not found.");
    const rows = db.prepare("SELECT * FROM mrv_verifications WHERE org_id = ? AND report_id = ? ORDER BY created_at").all(scope.orgId, row.id);
    return json(res, 200, {
      items: rows.map((entry) => ({ id: entry.id, verdict: entry.verdict, notes: entry.notes, reviewerId: entry.reviewer_id, createdAt: entry.created_at })),
      total: rows.length,
    });
  }, { auth: true });
}
