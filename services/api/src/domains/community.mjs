/**
 * community domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerCommunityRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  route("GET", /^\/v1\/community\/activities$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const where = ["org_id = ?"]; const params = [scope.orgId];
    const communityId = url.searchParams.get("communityId"); if (communityId) { where.push("community_id = ?"); params.push(communityId); }
    const status = url.searchParams.get("status"); if (status) { where.push("status = ?"); params.push(status); }
    const category = url.searchParams.get("category"); if (category) { where.push("category = ?"); params.push(category); }
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const total = db.prepare(`SELECT COUNT(*) AS n FROM community_activities WHERE ${where.join(" AND ")}`).get(...params).n;
    let offset = 0; const cur = url.searchParams.get("cursor");
    if (cur) { try { offset = Math.max(0, Number(Buffer.from(cur, "base64").toString("utf8")) || 0); } catch { offset = 0; } }
    const rows = db.prepare(`SELECT * FROM community_activities WHERE ${where.join(" AND ")} ORDER BY (planned_start IS NULL), planned_start ASC, created_at DESC, id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    const next = offset + rows.length; const nextCursor = next < total ? Buffer.from(String(next)).toString("base64") : null;
    return json(res, 200, { items: rows.map(actView), total, nextCursor, limit });
  }, { auth: true });

  route("POST", /^\/v1\/community\/activities$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot create activities.");
    const body = await readJson(req);
    const title = str(body.title, 200); if (title.length < 2) return fail(res, 422, "invalid_title", "A title is required.");
    const communityId = str(body.communityId, 80);
    const comm = db.prepare("SELECT id FROM resources WHERE org_id = ? AND type = 'villages' AND id = ?").get(scope.orgId, communityId);
    if (!comm) return fail(res, 404, "community_not_found", "Community not found.");
    const category = str(body.category, 40) || "other"; if (!ACT_CATEGORIES.includes(category)) return fail(res, 422, "invalid_category", "Unknown category.");
    const priority = str(body.priority, 16) || "normal";
    const capacity = body.capacity == null ? null : Number(body.capacity); if (capacity != null && (!Number.isInteger(capacity) || capacity < 0)) return fail(res, 422, "invalid_capacity", "Capacity must be a non-negative integer.");
    const id = newId("act"); const at = now();
    db.prepare(`INSERT INTO community_activities (id, org_id, community_id, title, description, category, status, priority, planned_start, planned_end, location, organizer_id, created_by, created_at, updated_at, capacity)
      VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, scope.orgId, communityId, title, str(body.description, 500), category, priority, str(body.plannedStart, 40) || null, str(body.plannedEnd, 40) || null, str(body.location, 200) || null, str(body.organizerId, 80) || ctx.user.id, ctx.user.id, at, at, capacity);
    actEvent(scope.orgId, id, "created", ctx.user.id, null);
    return json(res, 201, actView(db.prepare("SELECT * FROM community_activities WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/community\/activities\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM community_activities WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Activity not found.");
    return json(res, 200, actView(row));
  }, { auth: true });

  route("PATCH", /^\/v1\/community\/activities\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot edit activities.");
    const row = db.prepare("SELECT * FROM community_activities WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Activity not found.");
    if (!["draft", "published"].includes(row.status)) return fail(res, 409, "not_editable", "Only draft/published activities can be edited.");
    const body = await readJson(req);
    const patch = { title: row.title, description: row.description, category: row.category, priority: row.priority, planned_start: row.planned_start, planned_end: row.planned_end, location: row.location, capacity: row.capacity };
    if (body.title != null) { const t = str(body.title, 200); if (t.length < 2) return fail(res, 422, "invalid_title", "A title is required."); patch.title = t; }
    if (body.description != null) patch.description = str(body.description, 500);
    if (body.category != null) { if (!ACT_CATEGORIES.includes(str(body.category, 40))) return fail(res, 422, "invalid_category", "Unknown category."); patch.category = str(body.category, 40); }
    if (body.priority != null) patch.priority = str(body.priority, 16);
    if (body.plannedStart != null) patch.planned_start = str(body.plannedStart, 40) || null;
    if (body.plannedEnd != null) patch.planned_end = str(body.plannedEnd, 40) || null;
    if (body.location != null) patch.location = str(body.location, 200) || null;
    if (body.capacity !== undefined) patch.capacity = body.capacity == null ? null : Number(body.capacity);
    if (patch.planned_start && patch.planned_end && Date.parse(patch.planned_start) > Date.parse(patch.planned_end)) return fail(res, 422, "invalid_dates", "Planned start is after planned end.");
    db.prepare("UPDATE community_activities SET title = ?, description = ?, category = ?, priority = ?, planned_start = ?, planned_end = ?, location = ?, capacity = ?, updated_at = ? WHERE id = ?")
      .run(patch.title, patch.description, patch.category, patch.priority, patch.planned_start, patch.planned_end, patch.location, patch.capacity, now(), row.id);
    actEvent(scope.orgId, row.id, "updated", ctx.user.id, null);
    return json(res, 200, actView(db.prepare("SELECT * FROM community_activities WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("POST", /^\/v1\/community\/activities\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change activity status.");
    const row = db.prepare("SELECT * FROM community_activities WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Activity not found.");
    const body = await readJson(req); const to = str(body.to, 24);
    if (to === row.status) return json(res, 200, actView(row));
    if (!(ACT_TRANSITIONS[row.status] ?? []).includes(to)) return fail(res, 409, "invalid_transition", `Cannot move an activity from ${row.status} to ${to}.`);
    const at = now();
    if (to === "published") db.prepare("UPDATE community_activities SET status='published', updated_at=? WHERE id=?").run(at, row.id);
    else if (to === "in_progress") db.prepare("UPDATE community_activities SET status='in_progress', actual_start=?, updated_at=? WHERE id=?").run(at, at, row.id);
    else if (to === "completed") db.prepare("UPDATE community_activities SET status='completed', completed_at=?, updated_at=? WHERE id=?").run(at, at, row.id);
    else if (to === "cancelled") db.prepare("UPDATE community_activities SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=?").run(at, at, row.id);
    actEvent(scope.orgId, row.id, to, ctx.user.id, { from: row.status });
    return json(res, 200, actView(db.prepare("SELECT * FROM community_activities WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("GET", /^\/v1\/community\/activities\/(?<id>[\w-]+)\/participants$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const act = db.prepare("SELECT id FROM community_activities WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!act) return fail(res, 404, "not_found", "Activity not found.");
    const rows = db.prepare("SELECT * FROM activity_participants WHERE org_id = ? AND activity_id = ? ORDER BY registered_at").all(scope.orgId, act.id);
    return json(res, 200, { items: rows.map(partView), total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/community\/activities\/(?<id>[\w-]+)\/participants$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const act = db.prepare("SELECT * FROM community_activities WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!act) return fail(res, 404, "not_found", "Activity not found.");
    if (!["published"].includes(act.status)) return fail(res, 409, "not_open", "Registration is only open for published activities.");
    const body = await readJson(req);
    const isSelf = !body.userId || str(body.userId, 80) === ctx.user.id;
    if (!isSelf && !requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot register others.");
    const userId = isSelf ? ctx.user.id : str(body.userId, 80);
    if (!membershipOf(userId, scope.orgId)) return fail(res, 422, "invalid_participant", "Participant is not a member of this organization.");
    const dup = db.prepare("SELECT id FROM activity_participants WHERE org_id = ? AND activity_id = ? AND user_id = ?").get(scope.orgId, act.id, userId);
    if (dup) return json(res, 200, { ...partView(dup), duplicate: true });
    if (act.capacity != null) {
      const active = db.prepare("SELECT COUNT(*) AS n FROM activity_participants WHERE org_id = ? AND activity_id = ? AND status != 'cancelled'").get(scope.orgId, act.id).n;
      if (active >= act.capacity) return fail(res, 409, "at_capacity", "This activity has reached its capacity.");
    }
    const id = newId("ptp"); const at = now();
    db.prepare("INSERT INTO activity_participants (id, org_id, activity_id, user_id, status, registered_at) VALUES (?, ?, ?, ?, 'registered', ?)").run(id, scope.orgId, act.id, userId, at);
    actEvent(scope.orgId, act.id, "participant.registered", ctx.user.id, { userId });
    return json(res, 201, partView(db.prepare("SELECT * FROM activity_participants WHERE id = ?").get(id)));
  }, { auth: true });

  route("POST", /^\/v1\/community\/activities\/(?<id>[\w-]+)\/participants\/(?<uid>[\w-]+)\/(?<op>confirm|attend|cancel)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change participation.");
    const p = db.prepare("SELECT * FROM activity_participants WHERE org_id = ? AND activity_id = ? AND user_id = ?").get(scope.orgId, ctx.params.id, ctx.params.uid);
    if (!p) return fail(res, 404, "not_found", "Participation not found.");
    const op = ctx.params.op;
    const target = op === "confirm" ? "confirmed" : op === "attend" ? "attended" : "cancelled";
    if (p.status === target) return json(res, 200, partView(p));
    if (!(PART_TRANSITIONS[p.status] ?? []).includes(target)) return fail(res, 409, "invalid_transition", `Cannot move participation from ${p.status} to ${target}.`);
    const at = now();
    const col = op === "confirm" ? "confirmed_at" : op === "attend" ? "attended_at" : null;
    if (col) db.prepare(`UPDATE activity_participants SET status=?, ${col}=? WHERE id=?`).run(target, at, p.id);
    else db.prepare("UPDATE activity_participants SET status=? WHERE id=?").run(target, p.id);
    actEvent(scope.orgId, ctx.params.id, `participant.${target}`, ctx.user.id, { userId: p.user_id });
    return json(res, 200, partView(db.prepare("SELECT * FROM activity_participants WHERE id = ?").get(p.id)));
  }, { auth: true });

  route("GET", /^\/v1\/community\/activities\/(?<id>[\w-]+)\/events$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM activity_events WHERE org_id = ? AND activity_id = ? ORDER BY at ASC").all(scope.orgId, ctx.params.id);
    return json(res, 200, { items: rows.map((e) => ({ id: e.id, type: e.type, actorId: e.actor_id, at: e.at, detail: e.detail ? JSON.parse(e.detail) : null })) });
  }, { auth: true });

  // Phase 3.73 — agricultural operations intelligence (read-only aggregation).
}
