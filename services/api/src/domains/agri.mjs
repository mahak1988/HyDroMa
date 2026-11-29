/**
 * agri domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerAgriRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  route("GET", /^\/v1\/agri\/tasks$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    for (const [k, col] of [["farmId", "farm_id"], ["cropCycleId", "crop_cycle_id"], ["status", "status"], ["category", "category"], ["priority", "priority"], ["assigneeId", "assignee_id"]]) {
      const v = url.searchParams.get(k);
      if (v === "__none__" && col === "assignee_id") { where.push("assignee_id IS NULL"); continue; }
      if (v === "__me__" && col === "assignee_id") { where.push("assignee_id = ?"); params.push(ctx.user.id); continue; }
      if (v) { where.push(`${col} = ?`); params.push(v); }
    }
    const q = str(url.searchParams.get("q") ?? "", 120);
    if (q) { where.push("(title LIKE ? OR description LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
    const dueFrom = str(url.searchParams.get("dueFrom") ?? "", 40);
    const dueTo = str(url.searchParams.get("dueTo") ?? "", 40);
    if (dueFrom) { where.push("due_at >= ?"); params.push(dueFrom); }
    if (dueTo) { where.push("due_at <= ?"); params.push(dueTo); }
    const startFrom = str(url.searchParams.get("startFrom") ?? "", 40);
    const startTo = str(url.searchParams.get("startTo") ?? "", 40);
    if (startFrom) { where.push("planned_start >= ?"); params.push(startFrom); }
    if (startTo) { where.push("planned_start <= ?"); params.push(startTo); }
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    // Stable order with id tiebreak; offset cursor (base64 of offset) for simple bounded paging.
    const total = db.prepare(`SELECT COUNT(*) AS n FROM agri_tasks WHERE ${where.join(" AND ")}`).get(...params).n;
    let offset = 0;
    const cursor = url.searchParams.get("cursor");
    if (cursor) { try { offset = Math.max(0, Number(Buffer.from(cursor, "base64").toString("utf8")) || 0); } catch { offset = 0; } }
    const rows = db.prepare(`SELECT * FROM agri_tasks WHERE ${where.join(" AND ")} ORDER BY (due_at IS NULL), due_at ASC, created_at DESC, id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    const nextOffset = offset + rows.length;
    const nextCursor = nextOffset < total ? Buffer.from(String(nextOffset)).toString("base64") : null;
    return json(res, 200, { items: rows.map(taskView), total, nextCursor, limit });
  }, { auth: true });

  route("POST", /^\/v1\/agri\/tasks$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create tasks.");
    const body = await readJson(req);
    const title = str(body.title, 200);
    if (title.length < 2) return fail(res, 422, "invalid_title", "A title is required.");
    const category = str(body.category, 40);
    if (!AGRI_CATEGORIES.includes(category)) return fail(res, 422, "invalid_category", "Unknown task category.");
    const priority = str(body.priority, 16) || "normal";
    if (!AGRI_PRIORITIES.includes(priority)) return fail(res, 422, "invalid_priority", "Unknown priority.");
    const refs = validateTaskRefs(scope.orgId, body);
    if (refs.error) return fail(res, 422, refs.error[0], refs.error[1]);
    const plannedStart = str(body.plannedStart, 40) || null;
    const dueAt = str(body.dueAt, 40) || null;
    if (plannedStart && dueAt && Date.parse(plannedStart) > Date.parse(dueAt)) return fail(res, 422, "invalid_dates", "Planned start is after the due date.");
    const id = newId("task");
    const at = now();
    const status = refs.assigneeId ? "assigned" : "planned";
    db.prepare(
      `INSERT INTO agri_tasks (id, org_id, farm_id, crop_cycle_id, project_id, title, description, category, priority, status, assignee_id, created_by, created_at, updated_at, planned_start, due_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, scope.orgId, refs.farmId, refs.cropCycleId, refs.projectId, title, str(body.description, 500), category, priority, status, refs.assigneeId, ctx.user.id, at, at, plannedStart, dueAt);
    taskEvent(scope.orgId, id, "created", ctx.user.id, { status });
    if (refs.assigneeId) taskEvent(scope.orgId, id, "assigned", ctx.user.id, { assigneeId: refs.assigneeId });
    return json(res, 201, taskView(db.prepare("SELECT * FROM agri_tasks WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/agri\/tasks\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM agri_tasks WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Task not found.");
    return json(res, 200, taskView(row));
  }, { auth: true });

  route("GET", /^\/v1\/agri\/tasks\/(?<id>[\w-]+)\/events$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM agri_task_events WHERE org_id = ? AND task_id = ? ORDER BY at ASC").all(scope.orgId, ctx.params.id);
    return json(res, 200, { items: rows.map((e) => ({ id: e.id, type: e.type, actorId: e.actor_id, at: e.at, detail: e.detail ? JSON.parse(e.detail) : null })) });
  }, { auth: true });

  route("PATCH", /^\/v1\/agri\/tasks\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot edit tasks.");
    const row = db.prepare("SELECT * FROM agri_tasks WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Task not found.");
    if (!["draft", "planned", "assigned"].includes(row.status)) return fail(res, 409, "not_editable", "Only draft/planned/assigned tasks can be edited.");
    const body = await readJson(req);
    const patch = { title: row.title, description: row.description, category: row.category, priority: row.priority, planned_start: row.planned_start, due_at: row.due_at };
    if (body.title != null) { const t = str(body.title, 200); if (t.length < 2) return fail(res, 422, "invalid_title", "A title is required."); patch.title = t; }
    if (body.description != null) patch.description = str(body.description, 500);
    if (body.category != null) { if (!AGRI_CATEGORIES.includes(str(body.category, 40))) return fail(res, 422, "invalid_category", "Unknown category."); patch.category = str(body.category, 40); }
    if (body.priority != null) { if (!AGRI_PRIORITIES.includes(str(body.priority, 16))) return fail(res, 422, "invalid_priority", "Unknown priority."); patch.priority = str(body.priority, 16); }
    if (body.plannedStart != null) patch.planned_start = str(body.plannedStart, 40) || null;
    if (body.dueAt != null) patch.due_at = str(body.dueAt, 40) || null;
    if (patch.planned_start && patch.due_at && Date.parse(patch.planned_start) > Date.parse(patch.due_at)) return fail(res, 422, "invalid_dates", "Planned start is after the due date.");
    let assigneeId = row.assignee_id;
    let status = row.status;
    if (body.assigneeId !== undefined) {
      const next = str(body.assigneeId, 80) || null;
      if (next && !membershipOf(next, scope.orgId)) return fail(res, 422, "invalid_assignee", "Assignee is not a member of this organization.");
      assigneeId = next;
      if (next && ["draft", "planned"].includes(status)) status = "assigned";
      if (!next && status === "assigned") status = "planned";
    }
    db.prepare("UPDATE agri_tasks SET title = ?, description = ?, category = ?, priority = ?, planned_start = ?, due_at = ?, assignee_id = ?, status = ?, updated_at = ? WHERE id = ?")
      .run(patch.title, patch.description, patch.category, patch.priority, patch.planned_start, patch.due_at, assigneeId, status, now(), row.id);
    taskEvent(scope.orgId, row.id, "updated", ctx.user.id, null);
    if (assigneeId !== row.assignee_id) taskEvent(scope.orgId, row.id, assigneeId ? "assigned" : "unassigned", ctx.user.id, { assigneeId });
    return json(res, 200, taskView(db.prepare("SELECT * FROM agri_tasks WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("POST", /^\/v1\/agri\/tasks\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change task status.");
    const row = db.prepare("SELECT * FROM agri_tasks WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Task not found.");
    const body = await readJson(req);
    const to = str(body.to, 24);
    if (to === row.status) return json(res, 200, taskView(row));
    if (!(TASK_TRANSITIONS[row.status] ?? []).includes(to)) return fail(res, 409, "invalid_transition", `Cannot move a task from ${row.status} to ${to}.`, { from: row.status, allowed: TASK_TRANSITIONS[row.status] ?? [] });
    const at = now();
    if (to === "assigned") {
      if (!row.assignee_id) return fail(res, 409, "no_assignee", "Assign the task before moving it to assigned.");
    }
    if (to === "completed") {
      const note = str(body.completionNote, 500);
      db.prepare("UPDATE agri_tasks SET status = 'completed', completed_at = ?, completed_by = ?, completion_note = ?, updated_at = ? WHERE id = ?").run(at, ctx.user.id, note || null, at, row.id);
    } else if (to === "verified") {
      if (!["owner", "admin"].includes(scope.membership.role)) return fail(res, 403, "forbidden", "Only owner or admin can verify a task.");
      if (row.completed_by && row.completed_by === ctx.user.id) return fail(res, 403, "separation_of_duties", "The executor cannot verify their own task.");
      db.prepare("UPDATE agri_tasks SET status = 'verified', verified_at = ?, verified_by = ?, updated_at = ? WHERE id = ?").run(at, ctx.user.id, at, row.id);
    } else if (to === "cancelled") {
      db.prepare("UPDATE agri_tasks SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ?").run(at, at, row.id);
    } else {
      db.prepare("UPDATE agri_tasks SET status = ?, updated_at = ? WHERE id = ?").run(to, at, row.id);
    }
    taskEvent(scope.orgId, row.id, to, ctx.user.id, { from: row.status });
    return json(res, 200, taskView(db.prepare("SELECT * FROM agri_tasks WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("GET", /^\/v1\/agri\/farms\/(?<id>[\w-]+)\/timeline$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const farmId = ctx.params.id;
    const farm = db.prepare("SELECT id FROM resources WHERE org_id = ? AND type = 'farms' AND id = ?").get(scope.orgId, farmId);
    if (!farm) return fail(res, 404, "not_found", "Farm not found.");
    const type = str(url.searchParams.get("type") ?? "", 24);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    let offset = 0;
    const cursor = url.searchParams.get("cursor");
    if (cursor) { try { offset = Math.max(0, Number(Buffer.from(cursor, "base64").toString("utf8")) || 0); } catch { offset = 0; } }
    const events = [];
    const own = (data, field) => { try { const d = JSON.parse(data); return d[field] != null && String(d[field]) === String(farmId); } catch { return false; } };
    const push = (date, t, label, to, recordCreated) => { if (!type || type === t) events.push({ date: date || "", type: t, label, to, recordCreated }); };
    for (const r of db.prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = 'cropCycles'").all(scope.orgId)) if (own(r.data, "farmId")) push(JSON.parse(r.data).startDate, "cropCycle", JSON.parse(r.data).name ?? r.id, "/platform/agriculture/cycles", !JSON.parse(r.data).startDate);
    for (const r of db.prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = 'irrigationEvents'").all(scope.orgId)) if (own(r.data, "farmId")) push(JSON.parse(r.data).occurredAt, "irrigation", JSON.parse(r.data).name ?? r.id, "/platform/irrigation", !JSON.parse(r.data).occurredAt);
    for (const r of db.prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = 'fieldObservations'").all(scope.orgId)) if (own(r.data, "farmId")) push(JSON.parse(r.data).observedAt, "observation", JSON.parse(r.data).name ?? r.id, "/platform/field", !JSON.parse(r.data).observedAt);
    for (const r of db.prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = 'projects'").all(scope.orgId)) if (own(r.data, "farmId")) push(JSON.parse(r.data).startDate, "project", JSON.parse(r.data).name ?? r.id, `/platform/projects/${r.id}`, !JSON.parse(r.data).startDate);
    for (const tk of db.prepare("SELECT * FROM agri_tasks WHERE org_id = ? AND farm_id = ?").all(scope.orgId, farmId)) push(tk.due_at, "task", tk.title, `/platform/tasks/${tk.id}`, !tk.due_at);
    events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const total = events.length;
    const items = events.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    const nextCursor = nextOffset < total ? Buffer.from(String(nextOffset)).toString("base64") : null;
    return json(res, 200, { items, total, nextCursor, limit });
  }, { auth: true });
}
