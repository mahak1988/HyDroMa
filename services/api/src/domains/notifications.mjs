/**
 * notifications domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerNotificationsRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* --------------------------- notifications ---------------------------- */

  route("GET", /^\/v1\/notifications$/u, async (req, res, ctx) => {
    const orgIds = membershipsOf(ctx.user.id).map((row) => row.org_id);
    if (orgIds.length === 0) return json(res, 200, { items: [], unread: 0 });
    const placeholders = orgIds.map(() => "?").join(",");
    const rows = db
      .prepare(
        `SELECT id, org_id, actor_id, action, entity, entity_id, at FROM audit
         WHERE org_id IN (${placeholders}) ORDER BY id DESC LIMIT 50`,
      )
      .all(...orgIds);
    const seen = db.prepare("SELECT last_seen_id FROM notification_state WHERE user_id = ?").get(ctx.user.id);
    const lastSeen = seen?.last_seen_id ?? 0;
    const items = rows.map((row) => ({
      id: row.id,
      organizationId: row.org_id,
      actorId: row.actor_id,
      action: row.action,
      entity: row.entity,
      entityId: row.entity_id,
      at: row.at,
      unread: row.id > lastSeen,
    }));
    return json(res, 200, { items, unread: items.filter((item) => item.unread).length });
  }, { auth: true });

  route("POST", /^\/v1\/notifications\/seen$/u, async (req, res, ctx) => {
    const orgIds = membershipsOf(ctx.user.id).map((row) => row.org_id);
    if (orgIds.length === 0) return json(res, 200, { ok: true, unread: 0 });
    const placeholders = orgIds.map(() => "?").join(",");
    const max = db.prepare(`SELECT COALESCE(MAX(id), 0) AS n FROM audit WHERE org_id IN (${placeholders})`).get(...orgIds);
    db.prepare(
      "INSERT INTO notification_state (user_id, last_seen_id, updated_at) VALUES (?, ?, ?)\n" +
        "ON CONFLICT(user_id) DO UPDATE SET last_seen_id = excluded.last_seen_id, updated_at = excluded.updated_at",
    ).run(ctx.user.id, max.n, now());
    return json(res, 200, { ok: true, unread: 0 });
  }, { auth: true });
}
