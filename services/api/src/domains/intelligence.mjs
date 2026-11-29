/**
 * intelligence domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerIntelligenceRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  route("GET", /^\/v1\/agri\/intelligence$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const orgId = scope.orgId;
    const nowMs = Date.now();
    const day = 86400000;
    const parse = (v) => (v ? Date.parse(v) : NaN);
    const resByType = (type) => db.prepare("SELECT id, data, created_at FROM resources WHERE org_id = ? AND type = ?").all(orgId, type).map((r) => { let d = {}; try { d = JSON.parse(r.data); } catch { d = {}; } return { id: r.id, data: d, created_at: r.created_at }; });

    const farms = resByType("farms");
    const cycles = resByType("cropCycles");
    const irrigation = resByType("irrigationEvents");
    const observations = resByType("fieldObservations");
    const projects = resByType("projects");
    const tasks = db.prepare("SELECT * FROM agri_tasks WHERE org_id = ?").all(orgId);

    const openStatuses = ["draft", "planned", "assigned", "in_progress"];
    const isOpen = (t) => openStatuses.includes(t.status);
    const isOverdue = (t) => !!t.due_at && !["completed", "verified", "cancelled"].includes(t.status) && Date.parse(t.due_at) < nowMs;
    const isDueSoon = (t) => !!t.due_at && !["completed", "verified", "cancelled"].includes(t.status) && Date.parse(t.due_at) >= nowMs && Date.parse(t.due_at) <= nowMs + 7 * day;

    const metrics = {
      farms: farms.length,
      activeCropCycles: cycles.filter((c) => c.data.status === "active").length,
      plannedCropCycles: cycles.filter((c) => c.data.status === "planned").length,
      completedCropCycles: cycles.filter((c) => c.data.status === "completed").length,
      openTasks: tasks.filter(isOpen).length,
      inProgressTasks: tasks.filter((t) => t.status === "in_progress").length,
      overdueTasks: tasks.filter(isOverdue).length,
      dueSoonTasks: tasks.filter(isDueSoon).length,
      completedTasks: tasks.filter((t) => t.status === "completed" || t.status === "verified").length,
      unassignedTasks: tasks.filter((t) => isOpen(t) && !t.assignee_id).length,
      recentIrrigation: irrigation.filter((i) => parse(i.data.occurredAt) >= nowMs - 30 * day).length,
      recentObservations: observations.filter((o) => parse(o.data.observedAt) >= nowMs - 30 * day).length,
      activeProjects: projects.filter((p) => (p.data.status ?? "active") === "active").length,
    };

    // Priorities: a task may satisfy more than one predicate (e.g. overdue AND
    // unassigned). Dedupe by task, keeping the single most-severe classification
    // so a task is never listed twice while no severity information is discarded.
    const SEVERITY_RANK = { low: 1, medium: 2, high: 3 };
    const priorityByTask = new Map();
    const addPriority = (t, reason, severity) => {
      const to = `/platform/tasks/${t.id}`;
      const existing = priorityByTask.get(to);
      if (!existing || SEVERITY_RANK[severity] > SEVERITY_RANK[existing.severity]) {
        priorityByTask.set(to, { reason, severity, label: t.title, date: t.due_at, to });
      }
    };
    for (const t of tasks.filter((t) => isOpen(t) && !t.assignee_id).slice(0, 10)) addPriority(t, "unassigned", "low");
    for (const t of tasks.filter(isDueSoon).slice(0, 10)) addPriority(t, "due_soon", "medium");
    for (const t of tasks.filter(isOverdue).slice(0, 10)) addPriority(t, "overdue", "high");
    const priorities = [...priorityByTask.values()];

    const recent = [];
    for (const t of tasks) recent.push({ date: t.updated_at || t.created_at, type: "task", label: t.title, to: `/platform/tasks/${t.id}`, recordCreated: false });
    for (const i of irrigation) if (i.data.occurredAt) recent.push({ date: i.data.occurredAt, type: "irrigation", label: i.data.name ?? i.id, to: "/platform/irrigation", recordCreated: false });
    for (const o of observations) if (o.data.observedAt) recent.push({ date: o.data.observedAt, type: "observation", label: o.data.name ?? o.id, to: "/platform/field", recordCreated: false });
    recent.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    return json(res, 200, { metrics, priorities: priorities.slice(0, 25), recent: recent.slice(0, 20) });
  }, { auth: true });
}
