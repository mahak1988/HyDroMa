/**
 * economy domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerEconomyRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ------------------- rewards, challenges & EcoCoin -------------------- */
  //
  // EcoCoin is an INTERNAL, non-tradable participation/reward accounting unit.
  // No crypto issuance, no blockchain, no external transfer, no redemption.
  // The ledger is append-only and idempotent; balances are always reconstruct-
  // ible by summing entries. Users can NEVER mint arbitrary credits: credits are
  // only produced by (a) server-verified challenge completion or (b) an
  // owner/admin compensating adjustment, both audited and idempotent.

  const CHALLENGE_STATUS = ["draft", "published", "closed", "archived"];
  const CHALLENGE_TRANSITIONS = {
    draft: ["published"],
    published: ["closed"],
    closed: ["archived"],
    archived: [],
  };
  const REWARD_RULE_STATUS = ["active", "inactive"];
  const KNOWN_ROLES = ["owner", "admin", "manager", "member", "viewer"];
  const isNonNegInt = (value) => Number.isSafeInteger(value) && value >= 0;
  const isPosInt = (value) => Number.isSafeInteger(value) && value > 0;
  const isDateTime = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));
  const parseRoles = (raw) => {
    if (!raw) return [];
    try {
      const value = JSON.parse(raw);
      return Array.isArray(value) ? value.filter((role) => KNOWN_ROLES.includes(role)) : [];
    } catch {
      return [];
    }
  };

  const rewardRuleView = (row) => ({
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    ecoCoinAmount: row.eco_coin_amount,
    issuanceLimit: row.issuance_limit ?? null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

  const participationView = (row) => ({
    id: row.id,
    challengeId: row.challenge_id,
    userId: row.user_id,
    status: row.status,
    verification: row.verification ?? null,
    rewardIssued: row.reward_issued === 1,
    joinedAt: row.joined_at,
    completedAt: row.completed_at ?? null,
    verifiedAt: row.verified_at ?? null,
  });

  const ledgerView = (row) => ({
    id: row.id,
    userId: row.user_id,
    entryType: row.entry_type,
    amount: row.amount,
    reason: row.reason,
    source: row.source,
    reference: row.reference,
    challengeId: row.challenge_id ?? null,
    participationId: row.participation_id ?? null,
    rewardRuleId: row.reward_rule_id ?? null,
    at: row.created_at,
  });

  const adjustmentRequestView = (row) => ({
    id: row.id,
    orgId: row.org_id,
    requestedBy: row.requested_by,
    targetUserId: row.target_user_id,
    entryType: row.entry_type,
    amount: row.amount,
    reason: row.reason,
    status: row.status,
    approverId: row.approver_id ?? null,
    decisionNote: row.decision_note ?? null,
    decidedAt: row.decided_at ?? null,
    executedAt: row.executed_at ?? null,
    executionReference: row.execution_reference ?? null,
    createdAt: row.created_at,
  });

  const challengeView = (row, extra = {}) => ({
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    status: row.status,
    eligibility: row.eligibility,
    eligibleRoles: parseRoles(row.eligible_roles),
    completionCriteria: row.completion_criteria,
    verificationMethod: row.verification_method,
    rewardRuleId: row.reward_rule_id ?? null,
    startAt: row.start_at ?? null,
    endAt: row.end_at ?? null,
    maxParticipants: row.max_participants ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extra,
  });

  // Idempotent credit. The UNIQUE(org_id, reference) constraint makes a repeated
  // call a no-op that returns the original entry (duplicate: true). Never trusts
  // a client-supplied amount for the balance: amount is validated by the caller.
  const creditEcoCoin = ({ orgId, userId, amount, reason, source, reference, actorId, challengeId, participationId, rewardRuleId }) => {
    const id = newId("eco");
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO eco_coin_ledger
           (id, org_id, user_id, entry_type, amount, reason, source, reference, challenge_id, participation_id, reward_rule_id, created_at)
         VALUES (?, ?, ?, 'credit', ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, orgId, userId, amount, reason, source, reference, challengeId ?? null, participationId ?? null, rewardRuleId ?? null, now());
    if (info.changes > 0) {
      audit(db, { orgId, actorId: actorId ?? null, action: "ecocoin.credit", entity: "eco_coin_ledger", entityId: id, detail: { amount, source, reference } });
      return { entry: db.prepare("SELECT * FROM eco_coin_ledger WHERE id = ?").get(id), duplicate: false };
    }
    return { entry: db.prepare("SELECT * FROM eco_coin_ledger WHERE org_id = ? AND reference = ?").get(orgId, reference), duplicate: true };
  };

  // Owner/admin compensating adjustment (correction path). Debits are allowed so
  // a mistaken credit can be reversed without rewriting history.
  route("POST", /^\/v1\/ecocoin\/adjustments$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) {
      return fail(res, 403, "forbidden", "Only owner or admin can post EcoCoin adjustments.");
    }
    const body = await readJson(req);
    const userId = str(body.userId, 80);
    const target = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
    if (!target) return fail(res, 404, "not_found", "User not found.");
    const amount = Number(body.amount);
    if (!isPosInt(amount)) return fail(res, 422, "invalid_amount", "amount must be a positive integer of EcoCoin units.");
    const entryType = str(body.entryType, 16);
    if (!["credit", "debit"].includes(entryType)) return fail(res, 422, "invalid_entry_type", "entryType must be 'credit' or 'debit'.");
    const reason = str(body.reason, 300);
    if (reason.length < 2) return fail(res, 422, "invalid_reason", "A reason is required for an adjustment.");

    const reference = `adjustment:${newId("adj")}`;
    if (entryType === "credit") {
      const { entry, duplicate } = creditEcoCoin({ orgId: scope.orgId, userId, amount, reason, source: "admin_adjustment", reference, actorId: ctx.user.id });
      return json(res, duplicate ? 200 : 201, { entry: ledgerView(entry), duplicate });
    }
    const id = newId("eco");
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO eco_coin_ledger
           (id, org_id, user_id, entry_type, amount, reason, source, reference, created_at)
         VALUES (?, ?, ?, 'debit', ?, ?, 'admin_adjustment', ?, ?)`,
      )
      .run(id, scope.orgId, userId, amount, reason, reference, now());
    if (info.changes > 0) audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "ecocoin.debit", entity: "eco_coin_ledger", entityId: id, detail: { amount, source: "admin_adjustment", reference } });
    const entry = db.prepare("SELECT * FROM eco_coin_ledger WHERE org_id = ? AND reference = ?").get(scope.orgId, reference);
    return json(res, info.changes > 0 ? 201 : 200, { entry: ledgerView(entry), duplicate: info.changes === 0 });
  }, { auth: true });

  // Reward-rule management (admin config). Amounts/limits are configuration, not
  // an economic decision: they are inert until a challenge references them.
  route("GET", /^\/v1\/rewards\/rules$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM reward_rules WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    return json(res, 200, { items: rows.map(rewardRuleView), nextCursor: null, total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/rewards\/rules$/u, async (req, res, ctx) => {
    const body = await readJson(req);
    const orgId = str(body.organizationId) || membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot create reward rules.");

    const code = str(body.code, 80);
    const title = str(body.title, 160);
    if (code.length < 2) return fail(res, 422, "invalid_code", "A reward-rule code is required.");
    if (title.length < 2) return fail(res, 422, "invalid_title", "A reward-rule title is required.");
    const amount = body.ecoCoinAmount == null ? 0 : Number(body.ecoCoinAmount);
    if (!isNonNegInt(amount)) return fail(res, 422, "invalid_amount", "ecoCoinAmount must be a non-negative integer.");
    let limit = null;
    if (body.issuanceLimit != null && body.issuanceLimit !== "") {
      limit = Number(body.issuanceLimit);
      if (!isNonNegInt(limit)) return fail(res, 422, "invalid_limit", "issuanceLimit must be a non-negative integer.");
    }
    if (db.prepare("SELECT id FROM reward_rules WHERE org_id = ? AND code = ?").get(orgId, code)) {
      return fail(res, 409, "code_taken", "A reward rule with this code already exists.");
    }
    const id = newId("rule");
    const at = now();
    db.prepare(
      "INSERT INTO reward_rules (id, org_id, code, title, description, eco_coin_amount, issuance_limit, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)",
    ).run(id, orgId, code, title, str(body.description, 1000), amount, limit, at, at);
    audit(db, { orgId, actorId: ctx.user.id, action: "rewardRule.create", entity: "reward_rules", entityId: id });
    return json(res, 201, rewardRuleView(db.prepare("SELECT * FROM reward_rules WHERE id = ?").get(id)));
  }, { auth: true });

  route("PATCH", /^\/v1\/rewards\/rules\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update reward rules.");
    const row = db.prepare("SELECT * FROM reward_rules WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Reward rule not found.");
    const body = await readJson(req);
    const patch = {};
    if (body.title != null) {
      const title = str(body.title, 160);
      if (title.length < 2) return fail(res, 422, "invalid_title", "A title is required.");
      patch.title = title;
    }
    if (body.description != null) patch.description = str(body.description, 1000);
    if (body.ecoCoinAmount != null) {
      const amount = Number(body.ecoCoinAmount);
      if (!isNonNegInt(amount)) return fail(res, 422, "invalid_amount", "ecoCoinAmount must be a non-negative integer.");
      patch.ecoCoinAmount = amount;
    }
    if (body.issuanceLimit !== undefined) {
      const limit = body.issuanceLimit == null || body.issuanceLimit === "" ? null : Number(body.issuanceLimit);
      if (limit !== null && !isNonNegInt(limit)) return fail(res, 422, "invalid_limit", "issuanceLimit must be a non-negative integer.");
      patch.issuanceLimit = limit;
    }
    if (body.status != null) {
      if (!REWARD_RULE_STATUS.includes(str(body.status, 16))) return fail(res, 422, "invalid_status", "Unknown reward-rule status.");
      patch.status = str(body.status, 16);
    }
    db.prepare("UPDATE reward_rules SET title = ?, description = ?, eco_coin_amount = ?, issuance_limit = ?, status = ?, updated_at = ? WHERE id = ?").run(
      patch.title ?? row.title,
      patch.description ?? row.description,
      patch.ecoCoinAmount ?? row.eco_coin_amount,
      patch.issuanceLimit !== undefined ? patch.issuanceLimit : row.issuance_limit,
      patch.status ?? row.status,
      now(),
      row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "rewardRule.update", entity: "reward_rules", entityId: row.id });
    return json(res, 200, rewardRuleView(db.prepare("SELECT * FROM reward_rules WHERE id = ?").get(row.id)));
  }, { auth: true });

  // EcoCoin ledger + balances. The ledger is read-only over the API; corrections
  // go through POST /v1/ecocoin/adjustments (compensating entries).
  route("GET", /^\/v1\/ecocoin\/ledger$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot read the organization ledger.");
    const where = ["org_id = ?"];
    const params = [scope.orgId];
    const entryType = str(url.searchParams.get("entryType") ?? "", 20);
    if (entryType) { where.push("entry_type = ?"); params.push(entryType); }
    const challengeId = str(url.searchParams.get("challengeId") ?? "", 80);
    if (challengeId) { where.push("challenge_id = ?"); params.push(challengeId); }
    const source = str(url.searchParams.get("source") ?? "", 80);
    if (source) { where.push("source = ?"); params.push(source); }
    const userId = str(url.searchParams.get("userId") ?? "", 80);
    if (userId) { where.push("user_id = ?"); params.push(userId); }
    const from = str(url.searchParams.get("from") ?? "", 40);
    if (from) { where.push("created_at >= ?"); params.push(/^\d{4}-\d{2}-\d{2}$/u.test(from) ? `${from}T00:00:00.000Z` : from); }
    const to = str(url.searchParams.get("to") ?? "", 40);
    if (to) { where.push("created_at <= ?"); params.push(/^\d{4}-\d{2}-\d{2}$/u.test(to) ? `${to}T23:59:59.999Z` : to); }
    const sort = url.searchParams.get("sort") === "asc" ? "ASC" : "DESC";
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const total = db.prepare(`SELECT COUNT(*) AS n FROM eco_coin_ledger WHERE ${where.join(" AND ")}`).get(...params).n;
    let offset = 0;
    const cursor = url.searchParams.get("cursor");
    if (cursor) { try { offset = Math.max(0, Number(Buffer.from(cursor, "base64").toString("utf8")) || 0); } catch { offset = 0; } }
    const rows = db.prepare(`SELECT * FROM eco_coin_ledger WHERE ${where.join(" AND ")} ORDER BY created_at ${sort}, id ${sort} LIMIT ? OFFSET ?`).all(...params, limit, offset);
    const nextOffset = offset + rows.length;
    const nextCursor = nextOffset < total ? Buffer.from(String(nextOffset)).toString("base64") : null;
    return json(res, 200, { items: rows.map(ledgerView), total, nextCursor, limit });
  }, { auth: true });

  route("GET", /^\/v1\/ecocoin\/summary$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT entry_type, amount, source FROM eco_coin_ledger WHERE org_id = ? AND user_id = ?").all(scope.orgId, ctx.user.id);
    let balance = 0;
    let credits = 0;
    let debits = 0;
    const bySource = {};
    for (const row of rows) {
      if (row.entry_type === "credit") {
        balance += row.amount;
        credits += row.amount;
      } else {
        balance -= row.amount;
        debits += row.amount;
      }
      bySource[row.source] = (bySource[row.source] ?? 0) + (row.entry_type === "credit" ? row.amount : -row.amount);
    }
    return json(res, 200, { balance, totalCredits: credits, totalDebits: debits, entryCount: rows.length, bySource });
  }, { auth: true });

  route("GET", /^\/v1\/ecocoin\/balance$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const requested = str(url.searchParams.get("userId") ?? "", 80) || ctx.user.id;
    if (requested !== ctx.user.id && !requireWrite(scope.membership)) {
      return fail(res, 403, "forbidden", "Your role cannot read another member's balance.");
    }
    const row = db
      .prepare("SELECT COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END), 0) AS balance FROM eco_coin_ledger WHERE org_id = ? AND user_id = ?")
      .get(scope.orgId, requested);
    return json(res, 200, { userId: requested, balance: row.balance });
  }, { auth: true });

  // Reconciliation: recompute every member's balance from the immutable ledger
  // and report totals + any anomaly (e.g. a negative balance). Read-only.
  route("GET", /^\/v1\/ecocoin\/reconcile$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) return fail(res, 403, "forbidden", "Only owner or admin can reconcile the ledger.");
    const rows = db
      .prepare("SELECT user_id, SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END) AS balance, COUNT(*) AS entries FROM eco_coin_ledger WHERE org_id = ? GROUP BY user_id")
      .all(scope.orgId);
    const balances = rows.map((row) => ({ userId: row.user_id, balance: row.balance, entries: row.entries }));
    const anomalies = balances.filter((item) => item.balance < 0).map((item) => item.userId);
    const total = balances.reduce((sum, item) => sum + item.balance, 0);
    const entryCount = balances.reduce((sum, item) => sum + item.entries, 0);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "ecocoin.reconcile", entity: "eco_coin_ledger", entityId: scope.orgId, detail: { members: balances.length, entries: entryCount, anomalies: anomalies.length } });
    return json(res, 200, { totalBalance: total, entryCount, memberCount: balances.length, balances, anomalies });
  }, { auth: true });

  // Challenge catalogue + lifecycle + participation.
  route("GET", /^\/v1\/challenges$/u, async (req, res, ctx, url) => {
    const scope = orgFrom(ctx, url);
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM challenges WHERE org_id = ? ORDER BY created_at DESC").all(scope.orgId);
    const mine = db
      .prepare("SELECT challenge_id, status FROM challenge_participations WHERE org_id = ? AND user_id = ?")
      .all(scope.orgId, ctx.user.id);
    const mineByChallenge = new Map(mine.map((row) => [row.challenge_id, row.status]));
    const counts = db
      .prepare("SELECT challenge_id, COUNT(*) AS n FROM challenge_participations WHERE org_id = ? AND status != 'cancelled' GROUP BY challenge_id")
      .all(scope.orgId);
    const countByChallenge = new Map(counts.map((row) => [row.challenge_id, row.n]));
    const items = rows.map((row) =>
      challengeView(row, {
        participantCount: countByChallenge.get(row.id) ?? 0,
        myParticipation: mineByChallenge.get(row.id) ?? null,
      }),
    );
    return json(res, 200, { items, nextCursor: null, total: items.length });
  }, { auth: true });

  route("POST", /^\/v1\/challenges$/u, async (req, res, ctx) => {
    const body = await readJson(req);
    const orgId = str(body.organizationId) || membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot create challenges.");

    const code = str(body.code, 80);
    const title = str(body.title, 180);
    if (code.length < 2) return fail(res, 422, "invalid_code", "A challenge code is required.");
    if (title.length < 2) return fail(res, 422, "invalid_title", "A challenge title is required.");
    let rewardRuleId = str(body.rewardRuleId, 80) || null;
    if (rewardRuleId) {
      const rule = db.prepare("SELECT id FROM reward_rules WHERE id = ? AND org_id = ?").get(rewardRuleId, orgId);
      if (!rule) return fail(res, 404, "not_found", "Reward rule not found.");
    }
    const startAt = str(body.startAt, 40) || null;
    const endAt = str(body.endAt, 40) || null;
    if (startAt && !isDateTime(startAt)) return fail(res, 422, "invalid_start", "startAt must be a valid date/time.");
    if (endAt && !isDateTime(endAt)) return fail(res, 422, "invalid_end", "endAt must be a valid date/time.");
    if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) return fail(res, 422, "invalid_window", "endAt must be after startAt.");
    let maxParticipants = null;
    if (body.maxParticipants != null && body.maxParticipants !== "") {
      maxParticipants = Number(body.maxParticipants);
      if (!isPosInt(maxParticipants)) return fail(res, 422, "invalid_max", "maxParticipants must be a positive integer.");
    }
    if (db.prepare("SELECT id FROM challenges WHERE org_id = ? AND code = ?").get(orgId, code)) {
      return fail(res, 409, "code_taken", "A challenge with this code already exists.");
    }
    let eligibleRoles = [];
    if (body.eligibleRoles != null) {
      if (!Array.isArray(body.eligibleRoles)) return fail(res, 422, "invalid_eligible_roles", "eligibleRoles must be an array of roles.");
      eligibleRoles = body.eligibleRoles.map((role) => str(role, 16)).filter(Boolean);
      if (eligibleRoles.some((role) => !KNOWN_ROLES.includes(role))) {
        return fail(res, 422, "invalid_eligible_roles", "eligibleRoles contains an unknown role.");
      }
    }
    const id = newId("chl");
    const at = now();
    db.prepare(
      `INSERT INTO challenges
         (id, org_id, code, title, description, status, eligibility, eligible_roles, completion_criteria, verification_method, reward_rule_id, start_at, end_at, max_participants, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      orgId,
      code,
      title,
      str(body.description, 2000),
      str(body.eligibility, 500),
      eligibleRoles.length > 0 ? JSON.stringify(eligibleRoles) : null,
      str(body.completionCriteria, 1000),
      str(body.verificationMethod, 40) || "admin_attestation",
      rewardRuleId,
      startAt,
      endAt,
      maxParticipants,
      at,
      at,
    );
    audit(db, { orgId, actorId: ctx.user.id, action: "challenge.create", entity: "challenges", entityId: id });
    return json(res, 201, challengeView(db.prepare("SELECT * FROM challenges WHERE id = ?").get(id), { participantCount: 0, myParticipation: null }));
  }, { auth: true });

  route("GET", /^\/v1\/challenges\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Challenge not found.");
    const mine = db.prepare("SELECT status FROM challenge_participations WHERE org_id = ? AND challenge_id = ? AND user_id = ?").get(scope.orgId, row.id, ctx.user.id);
    const count = db.prepare("SELECT COUNT(*) AS n FROM challenge_participations WHERE org_id = ? AND challenge_id = ? AND status != 'cancelled'").get(scope.orgId, row.id);
    return json(res, 200, challengeView(row, { participantCount: count.n, myParticipation: mine?.status ?? null }));
  }, { auth: true });

  route("PATCH", /^\/v1\/challenges\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot update challenges.");
    const row = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Challenge not found.");
    const body = await readJson(req);
    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      return fail(res, 409, "status_is_workflow_owned", "Challenge status changes must use the transition endpoint.");
    }
    const patch = {};
    if (body.title != null) {
      const title = str(body.title, 180);
      if (title.length < 2) return fail(res, 422, "invalid_title", "A title is required.");
      patch.title = title;
    }
    if (body.description != null) patch.description = str(body.description, 2000);
    if (body.eligibility != null) patch.eligibility = str(body.eligibility, 500);
    if (body.completionCriteria != null) patch.completionCriteria = str(body.completionCriteria, 1000);
    if (body.eligibleRoles !== undefined) {
      if (!Array.isArray(body.eligibleRoles)) return fail(res, 422, "invalid_eligible_roles", "eligibleRoles must be an array of roles.");
      const roles = body.eligibleRoles.map((role) => str(role, 16)).filter(Boolean);
      if (roles.some((role) => !KNOWN_ROLES.includes(role))) {
        return fail(res, 422, "invalid_eligible_roles", "eligibleRoles contains an unknown role.");
      }
      patch.eligibleRoles = roles.length > 0 ? JSON.stringify(roles) : null;
    }
    if (body.rewardRuleId !== undefined) {
      const rewardRuleId = str(body.rewardRuleId, 80) || null;
      if (rewardRuleId && !db.prepare("SELECT id FROM reward_rules WHERE id = ? AND org_id = ?").get(rewardRuleId, scope.orgId)) {
        return fail(res, 404, "not_found", "Reward rule not found.");
      }
      patch.rewardRuleId = rewardRuleId;
    }
    db.prepare("UPDATE challenges SET title = ?, description = ?, eligibility = ?, eligible_roles = ?, completion_criteria = ?, reward_rule_id = ?, updated_at = ? WHERE id = ?").run(
      patch.title ?? row.title,
      patch.description ?? row.description,
      patch.eligibility ?? row.eligibility,
      patch.eligibleRoles !== undefined ? patch.eligibleRoles : row.eligible_roles,
      patch.completionCriteria ?? row.completion_criteria,
      patch.rewardRuleId !== undefined ? patch.rewardRuleId : row.reward_rule_id,
      now(),
      row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.update", entity: "challenges", entityId: row.id });
    return json(res, 200, challengeView(db.prepare("SELECT * FROM challenges WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("POST", /^\/v1\/challenges\/(?<id>[\w-]+)\/transition$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot change challenge status.");
    const row = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Challenge not found.");
    const body = await readJson(req);
    const to = str(body.to, 40);
    const from = String(row.status ?? "draft");
    if (!CHALLENGE_STATUS.includes(to)) return fail(res, 422, "invalid_status", "Unknown challenge status.");
    if (to === from) return json(res, 200, challengeView(row));
    if (!(CHALLENGE_TRANSITIONS[from] ?? []).includes(to)) {
      return fail(res, 409, "invalid_transition", `Cannot move a challenge from ${from} to ${to}.`, { from, to, allowed: CHALLENGE_TRANSITIONS[from] ?? [] });
    }
    // Publishing requires a positive reward rule only if one is attached; a
    // challenge may be published with no reward (participation-only).
    db.prepare("UPDATE challenges SET status = ?, updated_at = ? WHERE id = ?").run(to, now(), row.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.transition", entity: "challenges", entityId: row.id, detail: { from, to } });
    return json(res, 200, challengeView(db.prepare("SELECT * FROM challenges WHERE id = ?").get(row.id)));
  }, { auth: true });

  route("GET", /^\/v1\/challenges\/(?<id>[\w-]+)\/participations$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const challenge = db.prepare("SELECT id FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!challenge) return fail(res, 404, "not_found", "Challenge not found.");
    const rows = db
      .prepare("SELECT * FROM challenge_participations WHERE org_id = ? AND challenge_id = ? ORDER BY joined_at DESC")
      .all(scope.orgId, ctx.params.id);
    return json(res, 200, { items: rows.map(participationView), nextCursor: null, total: rows.length });
  }, { auth: true });

  // Join a published challenge. Duplicate participation is refused; capacity and
  // the participation window are enforced server-side.
  route("POST", /^\/v1\/challenges\/(?<id>[\w-]+)\/participate$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Challenge not found.");
    if (row.status !== "published") return fail(res, 409, "not_open", "This challenge is not open for participation.");
    const eligibleRoles = parseRoles(row.eligible_roles);
    if (eligibleRoles.length > 0 && !eligibleRoles.includes(scope.membership.role)) {
      return fail(res, 403, "not_eligible", "Your role is not eligible for this challenge.");
    }
    const nowMs = Date.now();
    if (row.start_at && Date.parse(row.start_at) > nowMs) return fail(res, 409, "not_started", "This challenge has not started yet.");
    if (row.end_at && Date.parse(row.end_at) < nowMs) return fail(res, 409, "ended", "This challenge has ended.");
    const existing = db.prepare("SELECT id FROM challenge_participations WHERE org_id = ? AND challenge_id = ? AND user_id = ?").get(scope.orgId, row.id, ctx.user.id);
    if (existing) return fail(res, 409, "already_participating", "You are already participating in this challenge.");
    if (row.max_participants != null) {
      const active = db.prepare("SELECT COUNT(*) AS n FROM challenge_participations WHERE org_id = ? AND challenge_id = ? AND status != 'cancelled'").get(scope.orgId, row.id);
      if (active.n >= row.max_participants) return fail(res, 409, "at_capacity", "This challenge has reached its participant limit.");
    }
    const id = newId("ptp");
    db.prepare("INSERT INTO challenge_participations (id, org_id, challenge_id, user_id, status, joined_at) VALUES (?, ?, ?, ?, 'joined', ?)").run(
      id,
      scope.orgId,
      row.id,
      ctx.user.id,
      now(),
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.participate", entity: "challenge_participations", entityId: id, detail: { challengeId: row.id } });
    return json(res, 201, participationView(db.prepare("SELECT * FROM challenge_participations WHERE id = ?").get(id)));
  }, { auth: true });

  // Verify a participation (server-enforced attestation by owner/admin). Only a
  // verified participation issues a reward, idempotently, and only within the
  // reward rule's issuance limit. Re-verifying is a safe no-op.
  route("POST", /^\/v1\/challenges\/(?<id>[\w-]+)\/participations\/(?<pid>[\w-]+)\/verify$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) {
      return fail(res, 403, "forbidden", "Only owner or admin can verify participation.");
    }
    const challenge = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!challenge) return fail(res, 404, "not_found", "Challenge not found.");
    const participation = db
      .prepare("SELECT * FROM challenge_participations WHERE id = ? AND challenge_id = ? AND org_id = ?")
      .get(ctx.params.pid, challenge.id, scope.orgId);
    if (!participation) return fail(res, 404, "not_found", "Participation not found.");
    if (participation.status === "verified") {
      return json(res, 200, { participation: participationView(participation), reward: null, duplicate: true });
    }
    if (participation.status === "cancelled") return fail(res, 409, "cancelled", "A cancelled participation cannot be verified.");

    const body = await readJson(req);
    const verification = str(body.verification, 300) || "admin_attestation";
    const at = now();
    db.prepare("UPDATE challenge_participations SET status = 'verified', verification = ?, completed_at = COALESCE(completed_at, ?), verified_at = ? WHERE id = ?").run(
      verification,
      at,
      at,
      participation.id,
    );

    let reward = null;
    if (challenge.reward_rule_id) {
      const rule = db.prepare("SELECT * FROM reward_rules WHERE id = ? AND org_id = ?").get(challenge.reward_rule_id, scope.orgId);
      if (rule && rule.status === "active" && rule.eco_coin_amount > 0) {
        let withinLimit = true;
        if (rule.issuance_limit != null) {
          const issued = db
            .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM eco_coin_ledger WHERE org_id = ? AND user_id = ? AND reward_rule_id = ? AND source = 'challenge_reward'")
            .get(scope.orgId, participation.user_id, rule.id);
          if (issued.total + rule.eco_coin_amount > rule.issuance_limit) withinLimit = false;
        }
        if (withinLimit) {
          const reference = `challenge-reward:${participation.id}`;
          const { entry, duplicate } = creditEcoCoin({
            orgId: scope.orgId,
            userId: participation.user_id,
            amount: rule.eco_coin_amount,
            reason: `Challenge reward: ${challenge.title}`,
            source: "challenge_reward",
            reference,
            actorId: ctx.user.id,
            challengeId: challenge.id,
            participationId: participation.id,
            rewardRuleId: rule.id,
          });
          if (!duplicate) {
            db.prepare("UPDATE challenge_participations SET reward_issued = 1 WHERE id = ?").run(participation.id);
          }
          reward = { entry: ledgerView(entry), duplicate };
        } else {
          reward = { entry: null, duplicate: false, limitReached: true };
        }
      }
    }
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.verify", entity: "challenge_participations", entityId: participation.id, detail: { challengeId: challenge.id, rewardIssued: reward?.entry ? true : false } });
    return json(res, 200, { participation: participationView(db.prepare("SELECT * FROM challenge_participations WHERE id = ?").get(participation.id)), reward });
  }, { auth: true });
  // Phase 3.66 — evidence submission + reviewer decision (approve/reject).
  // Approve issues the configured reward idempotently; reject issues nothing.
  const evidenceView = (row) => ({
    id: row.id,
    challengeId: row.challenge_id,
    participationId: row.participation_id,
    userId: row.user_id,
    evidenceType: row.evidence_type,
    sourceType: row.source_type,
    sourceId: row.source_id,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
  });

  route("POST", /^\/v1\/challenges\/(?<id>[\w-]+)\/participations\/(?<pid>[\w-]+)\/evidence$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const challenge = db.prepare("SELECT id FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!challenge) return fail(res, 404, "not_found", "Challenge not found.");
    const participation = db
      .prepare("SELECT * FROM challenge_participations WHERE id = ? AND challenge_id = ? AND org_id = ?")
      .get(ctx.params.pid, challenge.id, scope.orgId);
    if (!participation) return fail(res, 404, "not_found", "Participation not found.");
    if (participation.user_id !== ctx.user.id) return fail(res, 403, "forbidden", "You can only submit evidence for your own participation.");
    if (["approved", "rejected", "verified"].includes(participation.status)) return fail(res, 409, "already_reviewed", "This participation has already been reviewed.");
    const body = await readJson(req);
    const evidenceType = str(body.evidenceType, 40);
    if (evidenceType.length < 2) return fail(res, 422, "invalid_evidence_type", "evidenceType is required.");
    const description = str(body.description, 500);
    if (description.length < 2) return fail(res, 422, "invalid_description", "A description is required.");
    const sourceType = str(body.sourceType, 40) || null;
    const sourceId = str(body.sourceId, 80) || null;
    if (sourceType && !RESOURCE_TYPES.has(sourceType)) return fail(res, 422, "invalid_source_type", "Unknown source resource type.");
    if (sourceType && sourceId) {
      const src = db.prepare("SELECT id FROM resources WHERE org_id = ? AND type = ? AND id = ?").get(scope.orgId, sourceType, sourceId);
      if (!src) return fail(res, 404, "source_not_found", "Source resource not found in this organization.");
    }
    const id = newId("evd");
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO challenge_evidence
           (id, org_id, challenge_id, participation_id, user_id, evidence_type, source_type, source_id, description, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?)`,
      )
      .run(id, scope.orgId, challenge.id, participation.id, ctx.user.id, evidenceType, sourceType, sourceId, description, now());
    if (info.changes === 0) return fail(res, 409, "already_submitted", "Evidence has already been submitted for this participation.");
    db.prepare("UPDATE challenge_participations SET status = 'submitted' WHERE id = ? AND status = 'joined'").run(participation.id);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.evidence.submit", entity: "challenge_evidence", entityId: id, detail: { challengeId: challenge.id, participationId: participation.id, sourceType, sourceId } });
    return json(res, 201, evidenceView(db.prepare("SELECT * FROM challenge_evidence WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/challenges\/(?<id>[\w-]+)\/participations\/(?<pid>[\w-]+)\/evidence$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const row = db.prepare("SELECT * FROM challenge_evidence WHERE org_id = ? AND challenge_id = ? AND participation_id = ?").get(scope.orgId, ctx.params.id, ctx.params.pid);
    if (!row) return fail(res, 404, "not_found", "Evidence not found.");
    return json(res, 200, evidenceView(row));
  }, { auth: true });

  route("POST", /^\/v1\/challenges\/(?<id>[\w-]+)\/participations\/(?<pid>[\w-]+)\/review$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!["owner", "admin"].includes(scope.membership.role)) return fail(res, 403, "forbidden", "Only owner or admin can review submissions.");
    const challenge = db.prepare("SELECT * FROM challenges WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!challenge) return fail(res, 404, "not_found", "Challenge not found.");
    const participation = db
      .prepare("SELECT * FROM challenge_participations WHERE id = ? AND challenge_id = ? AND org_id = ?")
      .get(ctx.params.pid, challenge.id, scope.orgId);
    if (!participation) return fail(res, 404, "not_found", "Participation not found.");
    const body = await readJson(req);
    const decision = str(body.decision, 16);
    if (!["approve", "reject"].includes(decision)) return fail(res, 422, "invalid_decision", "decision must be 'approve' or 'reject'.");
    // Idempotent: a reviewed participation returns its current state, no new reward.
    if (["approved", "rejected"].includes(participation.status)) {
      return json(res, 200, { participation: participationView(participation), reward: null, duplicate: true });
    }
    if (participation.status === "cancelled") return fail(res, 409, "cancelled", "A cancelled participation cannot be reviewed.");
    const at = now();
    if (decision === "reject") {
      db.prepare("UPDATE challenge_participations SET status = 'rejected', verification = ?, verified_at = ? WHERE id = ?").run("rejected", at, participation.id);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.review.reject", entity: "challenge_participations", entityId: participation.id, detail: { challengeId: challenge.id } });
      return json(res, 200, { participation: participationView(db.prepare("SELECT * FROM challenge_participations WHERE id = ?").get(participation.id)), reward: null });
    }
    // Approve requires submitted evidence.
    const evidence = db.prepare("SELECT id FROM challenge_evidence WHERE org_id = ? AND participation_id = ?").get(scope.orgId, participation.id);
    if (!evidence) return fail(res, 409, "no_evidence", "Evidence must be submitted before approval.");
    db.prepare("UPDATE challenge_participations SET status = 'approved', verification = ?, completed_at = COALESCE(completed_at, ?), verified_at = ? WHERE id = ?").run("approved", at, at, participation.id);
    let reward = null;
    if (challenge.reward_rule_id) {
      const rule = db.prepare("SELECT * FROM reward_rules WHERE id = ? AND org_id = ?").get(challenge.reward_rule_id, scope.orgId);
      if (rule && rule.status === "active" && rule.eco_coin_amount > 0) {
        let withinLimit = true;
        if (rule.issuance_limit != null) {
          const issued = db
            .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM eco_coin_ledger WHERE org_id = ? AND user_id = ? AND reward_rule_id = ? AND source = 'challenge_reward'")
            .get(scope.orgId, participation.user_id, rule.id);
          if (issued.total + rule.eco_coin_amount > rule.issuance_limit) withinLimit = false;
        }
        if (withinLimit) {
          const { entry, duplicate } = creditEcoCoin({
            orgId: scope.orgId,
            userId: participation.user_id,
            amount: rule.eco_coin_amount,
            reason: `Challenge reward: ${challenge.title}`,
            source: "challenge_reward",
            reference: `challenge-reward:${participation.id}`,
            actorId: ctx.user.id,
            challengeId: challenge.id,
            participationId: participation.id,
            rewardRuleId: rule.id,
          });
          if (!duplicate) db.prepare("UPDATE challenge_participations SET reward_issued = 1 WHERE id = ?").run(participation.id);
          reward = { entry: ledgerView(entry), duplicate };
        } else {
          reward = { entry: null, duplicate: false, limitReached: true };
        }
      }
    }
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "challenge.review.approve", entity: "challenge_participations", entityId: participation.id, detail: { challengeId: challenge.id, rewardIssued: reward?.entry ? true : false } });
    return json(res, 200, { participation: participationView(db.prepare("SELECT * FROM challenge_participations WHERE id = ?").get(participation.id)), reward });
  }, { auth: true });

  /* ------------------ four-eyes EcoCoin adjustments (3.65) ------------------ */
  //
  // Sensitive manual corrections go through REQUEST → APPROVE/REJECT → EXECUTE.
  // A write role requests; a DIFFERENT owner/admin decides and executes. The
  // amount, target user, entry type and reason are frozen at request time and
  // never mutated. Execution writes a deterministically referenced ledger entry
  // (adjustment-exec:<id>) so replay is a no-op. This closes the gap between
  // the published api-client contract (ecocoin.requestAdjustment / approve /
  // reject / execute) and the server: these routes were designed and the table
  // existed, but the endpoints had never been registered.
  const isAdminRole = (membership) => ["owner", "admin"].includes(membership.role);

  route("POST", /^\/v1\/ecocoin\/adjustment-requests$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot request EcoCoin adjustments.");
    const body = await readJson(req);
    const targetUserId = str(body.targetUserId, 80);
    const target = db.prepare("SELECT id FROM users WHERE id = ?").get(targetUserId);
    if (!target) return fail(res, 404, "not_found", "Target user not found.");
    const amount = Number(body.amount);
    if (!isPosInt(amount)) return fail(res, 422, "invalid_amount", "amount must be a positive integer of EcoCoin units.");
    const entryType = str(body.entryType, 16);
    if (!["credit", "debit"].includes(entryType)) return fail(res, 422, "invalid_entry_type", "entryType must be 'credit' or 'debit'.");
    const reason = str(body.reason, 300);
    if (reason.length < 2) return fail(res, 422, "invalid_reason", "A reason is required for an adjustment request.");
    const id = newId("adj");
    const at = now();
    db.prepare(
      "INSERT INTO eco_coin_adjustment_requests (id, org_id, requested_by, target_user_id, entry_type, amount, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?)",
    ).run(id, scope.orgId, ctx.user.id, targetUserId, entryType, amount, reason, at);
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "ecocoin.adjustment.request", entity: "eco_coin_adjustment_requests", entityId: id, detail: { targetUserId, entryType, amount } });
    return json(res, 201, adjustmentRequestView(db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/ecocoin\/adjustment-requests$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE org_id = ? ORDER BY created_at DESC LIMIT 200").all(scope.orgId);
    return json(res, 200, { items: rows.map(adjustmentRequestView), nextCursor: null, total: rows.length });
  }, { auth: true });

  const decideAdjustmentRequest = async (req, res, ctx, decision) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!isAdminRole(scope.membership)) return fail(res, 403, "forbidden", "Only owner or admin can decide adjustment requests.");
    const row = db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Adjustment request not found.");
    // Four-eyes: the requester can never decide their own request.
    if (row.requested_by === ctx.user.id) {
      return fail(res, 403, "self_approval", "The requester cannot approve or reject their own adjustment request.");
    }
    if (row.status !== "requested") {
      return fail(res, 409, "not_decidable", `Only a requested adjustment can be ${decision}d; this one is ${row.status}.`);
    }
    const body = await readJson(req);
    const note = str(body?.note, 300) || null;
    const status = decision === "approve" ? "approved" : "rejected";
    const at = now();
    db.prepare("UPDATE eco_coin_adjustment_requests SET status = ?, approver_id = ?, decision_note = ?, decided_at = ? WHERE id = ?").run(
      status, ctx.user.id, note, at, row.id,
    );
    audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: `ecocoin.adjustment.${decision}`, entity: "eco_coin_adjustment_requests", entityId: row.id, detail: { requesterId: row.requested_by, targetUserId: row.target_user_id, entryType: row.entry_type, amount: row.amount } });
    return json(res, 200, adjustmentRequestView(db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ?").get(row.id)));
  };

  route("POST", /^\/v1\/ecocoin\/adjustment-requests\/(?<id>[\w-]+)\/approve$/u, (req, res, ctx) => decideAdjustmentRequest(req, res, ctx, "approve"), { auth: true });
  route("POST", /^\/v1\/ecocoin\/adjustment-requests\/(?<id>[\w-]+)\/reject$/u, (req, res, ctx) => decideAdjustmentRequest(req, res, ctx, "reject"), { auth: true });

  route("POST", /^\/v1\/ecocoin\/adjustment-requests\/(?<id>[\w-]+)\/execute$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!isAdminRole(scope.membership)) return fail(res, 403, "forbidden", "Only owner or admin can execute adjustment requests.");
    const row = db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ? AND org_id = ?").get(ctx.params.id, scope.orgId);
    if (!row) return fail(res, 404, "not_found", "Adjustment request not found.");
    if (row.status === "executed") {
      const entry = db.prepare("SELECT * FROM eco_coin_ledger WHERE org_id = ? AND reference = ?").get(scope.orgId, `adjustment-exec:${row.id}`);
      return json(res, 200, { request: adjustmentRequestView(row), entry: entry ? ledgerView(entry) : null, duplicate: true });
    }
    if (row.status !== "approved") return fail(res, 409, "not_approved", "Only an approved adjustment can be executed.");
    const reference = `adjustment-exec:${row.id}`;
    let entry;
    if (row.entry_type === "credit") {
      const { entry: ledgerEntry, duplicate } = creditEcoCoin({
        orgId: scope.orgId,
        userId: row.target_user_id,
        amount: row.amount,
        reason: row.reason,
        source: "admin_adjustment",
        reference,
        actorId: ctx.user.id,
      });
      entry = ledgerEntry;
      if (!duplicate) {
        db.prepare("UPDATE eco_coin_adjustment_requests SET status = 'executed', executed_at = ?, execution_reference = ? WHERE id = ?").run(now(), reference, row.id);
        audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "ecocoin.adjustment.execute", entity: "eco_coin_adjustment_requests", entityId: row.id, detail: { reference, entryType: row.entry_type, amount: row.amount } });
      }
      const fresh = db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ?").get(row.id);
      return json(res, duplicate ? 200 : 201, { request: adjustmentRequestView(fresh), entry: ledgerView(entry), duplicate });
    }
    const id = newId("eco");
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO eco_coin_ledger
           (id, org_id, user_id, entry_type, amount, reason, source, reference, created_at)
         VALUES (?, ?, ?, 'debit', ?, ?, 'admin_adjustment', ?, ?)`,
      )
      .run(id, scope.orgId, row.target_user_id, row.amount, row.reason, reference, now());
    entry = db.prepare("SELECT * FROM eco_coin_ledger WHERE org_id = ? AND reference = ?").get(scope.orgId, reference);
    if (info.changes > 0) {
      db.prepare("UPDATE eco_coin_adjustment_requests SET status = 'executed', executed_at = ?, execution_reference = ? WHERE id = ?").run(now(), reference, row.id);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "ecocoin.adjustment.execute", entity: "eco_coin_adjustment_requests", entityId: row.id, detail: { reference, entryType: row.entry_type, amount: row.amount } });
    }
    const fresh = db.prepare("SELECT * FROM eco_coin_adjustment_requests WHERE id = ?").get(row.id);
    return json(res, info.changes > 0 ? 201 : 200, { request: adjustmentRequestView(fresh), entry: ledgerView(entry), duplicate: info.changes === 0 });
  }, { auth: true });
}
