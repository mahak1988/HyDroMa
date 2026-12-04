/**
 * identity domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerIdentityRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  // Role-assignment rank guard (external review 2026-12-04). Fail-closed rule
  // for BOTH role-assignment routes (PATCH /v1/users/:id and PATCH
  // /v1/organizations/:id/members/:mid):
  //   (1) a caller cannot GRANT a role ranked above the caller's own role;
  //   (2) a caller cannot MODIFY a membership ranked above the caller's own role.
  // Only an owner can therefore create another owner; an admin can grant up to
  // admin; a manager up to manager. Granting the caller's own rank stays
  // allowed (owner→owner, admin→admin, manager→manager) so the sanctioned
  // promotion flows (tenant-isolation suite) keep working unchanged.
  const canAssignRole = (callerRole, targetCurrentRole, newRole) => {
    const callerRank = ROLE_RANK[callerRole] ?? 0;
    const targetRank = ROLE_RANK[targetCurrentRole] ?? 0;
    const newRank = ROLE_RANK[newRole] ?? 0;
    return newRank <= callerRank && targetRank <= callerRank;
  };

  /* ------------------------------- auth -------------------------------- */

  route("POST", /^\/v1\/auth\/register$/u, async (req, res) => {
    const ip = clientIp(req);
    const retry = rate.retryAfter(ip);
    if (retry) return limited(res, retry);
    rate.hit(ip); // every registration attempt counts (anti-spam); not reset on success
    const body = await readJson(req);
    const email = str(body.email).toLowerCase();
    const name = str(body.name, 120);
    const password = str(body.password, 200);
    const orgName = str(body.organizationName, 160);
    if (!isEmail(email)) return fail(res, 422, "invalid_email", "A valid email is required.");
    if (name.length < 2) return fail(res, 422, "invalid_name", "A name is required.");
    if (password.length < 10) return fail(res, 422, "weak_password", "Use at least 10 characters.");
    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
      return fail(res, 409, "email_taken", "An account with this email already exists.");
    }

    const userId = newId("usr");
    const at = now();
    db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)").run(
      userId,
      email,
      name,
      hashPassword(password),
      at,
    );
    // Registration optionally creates a new organization owned by this user.
    const organizations = [];
    if (orgName) {
      const orgId = newId("org");
      db.prepare("INSERT INTO organizations (id, name, slug, country, kind, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)").run(
        orgId,
        orgName,
        slugify(orgName),
        str(body.country) || "IR",
        "community",
        at,
      );
      db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'owner', 'active', ?)").run(
        newId("mem"),
        orgId,
        userId,
        at,
      );
      organizations.push(orgView(db.prepare("SELECT * FROM organizations WHERE id = ?").get(orgId)));
    }
    audit(db, { actorId: userId, action: "auth.register", entity: "user", entityId: userId });

    const session = createSession(db, userId);
    return json(res, 201, { user: userView(db.prepare("SELECT * FROM users WHERE id = ?").get(userId)), organizations }, {
      "set-cookie": sessionCookie(session.token, session.expires, cookieSecure(req)),
    });
  });

  route("POST", /^\/v1\/auth\/login$/u, async (req, res) => {
    const ip = clientIp(req);
    const retry = rate.retryAfter(ip);
    if (retry) return limited(res, retry);
    const body = await readJson(req);
    const email = str(body.email).toLowerCase();
    const password = str(body.password, 200);
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!row || row.status !== "active" || !verifyPassword(password, row.password_hash)) {
      rate.hit(ip); // count only failed attempts; success below resets the window
      // S14 first slice (finding F-08): failed logins are security events.
      // The audit row never carries the attempted password or the email text;
      // the account id is recorded only when the account exists, and the
      // response stays the generic 401 (no user enumeration).
      const reason = !row ? "unknown_account" : row.status !== "active" ? "inactive_account" : "invalid_password";
      audit(db, { actorId: row?.id ?? null, action: "auth.login.failed", entity: "user", entityId: row?.id ?? null, detail: { reason, ip } });
      return fail(res, 401, "invalid_credentials", "Email or password is incorrect.");
    }
    rate.reset(ip);
    // NS-M-006 (owner-trustee wave): a successful login on a legacy `scrypt$`
    // row transparently upgrades it to the scrypt2 cost floor (N=2^17). The
    // check is inline on the stored scheme prefix (passwordNeedsRehash lives in
    // auth.mjs for the maintenance scripts/tests); the plaintext is used only
    // to re-derive the hash and is never stored.
    if (!String(row.password_hash).startsWith("scrypt2$")) {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), row.id);
    }
    db.prepare("UPDATE users SET last_active_at = ? WHERE id = ?").run(now(), row.id);
    const session = createSession(db, row.id);
    audit(db, { actorId: row.id, action: "auth.login", entity: "user", entityId: row.id });
    // S5/P4 wave: tell the client whether this account must complete the MFA
    // challenge before other routes open (server.mjs dispatch gate).
    const mfaRequired = Boolean(db.prepare("SELECT enabled FROM user_mfa WHERE user_id = ?").get(row.id)?.enabled);
    return json(res, 200, { user: userView(row), mfaRequired }, { "set-cookie": sessionCookie(session.token, session.expires, cookieSecure(req)) });
  });

  route("POST", /^\/v1\/auth\/logout$/u, async (req, res) => {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    destroySession(db, token);
    return json(res, 200, { ok: true }, { "set-cookie": clearedCookie(cookieSecure(req)) });
  });

  route("GET", /^\/v1\/auth\/me$/u, async (req, res, ctx) => {
    const memberships = membershipsOf(ctx.user.id);
    return json(res, 200, {
      user: userView(ctx.user),
      memberships: memberships.map((row) => ({
        ...membershipView(row),
        organization: { id: row.org_id, name: row.org_name, slug: row.org_slug },
      })),
      activeOrganizationId: memberships[0]?.org_id ?? null,
    });
  }, { auth: true });

  /* --------------------------- organizations ---------------------------- */

  route("GET", /^\/v1\/organizations$/u, async (req, res, ctx) => {
    const rows = membershipsOf(ctx.user.id).map((row) => db.prepare("SELECT * FROM organizations WHERE id = ?").get(row.org_id));
    return json(res, 200, { items: rows.map(orgView), nextCursor: null, total: rows.length });
  }, { auth: true });

  route("POST", /^\/v1\/organizations$/u, async (req, res, ctx) => {
    const body = await readJson(req);
    const name = str(body.name, 160);
    if (name.length < 2) return fail(res, 422, "invalid_name", "An organization name is required.");
    const id = newId("org");
    const at = now();
    db.prepare("INSERT INTO organizations (id, name, slug, country, kind, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)").run(
      id,
      name,
      slugify(name),
      str(body.country) || "IR",
      str(body.kind) || "community",
      at,
    );
    db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'owner', 'active', ?)").run(newId("mem"), id, ctx.user.id, at);
    audit(db, { orgId: id, actorId: ctx.user.id, action: "organization.create", entity: "organization", entityId: id });
    return json(res, 201, orgView(db.prepare("SELECT * FROM organizations WHERE id = ?").get(id)));
  }, { auth: true });

  route("GET", /^\/v1\/organizations\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    return json(res, 200, orgView(db.prepare("SELECT * FROM organizations WHERE id = ?").get(ctx.params.id)));
  }, { auth: true });

  route("PATCH", /^\/v1\/organizations\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot update this organization.");
    const body = await readJson(req);
    const name = str(body.name, 160);
    if (name) db.prepare("UPDATE organizations SET name = ? WHERE id = ?").run(name, ctx.params.id);
    audit(db, { orgId: ctx.params.id, actorId: ctx.user.id, action: "organization.update", entity: "organization", entityId: ctx.params.id });
    return json(res, 200, orgView(db.prepare("SELECT * FROM organizations WHERE id = ?").get(ctx.params.id)));
  }, { auth: true });

  route("GET", /^\/v1\/organizations\/(?<id>[\w-]+)\/members$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    const rows = db
      .prepare(
        "SELECT m.*, u.name, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY m.joined_at",
      )
      .all(ctx.params.id);
    return json(res, 200, {
      items: rows.map((row) => ({ ...membershipView(row), user: { id: row.user_id, name: row.name, email: row.email } })),
      nextCursor: null,
      total: rows.length,
    });
  }, { auth: true });

  route("POST", /^\/v1\/organizations\/(?<id>[\w-]+)\/members$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot invite members.");

    const body = await readJson(req);
    const email = str(body.email).toLowerCase();
    const role = str(body.role) || "member";
    if (!isEmail(email)) return fail(res, 422, "invalid_email", "A valid email is required.");
    if (!ROLE_RANK[role]) return fail(res, 422, "invalid_role", "Unknown role.");

    let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      const id = newId("usr");
      db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(
        id,
        email,
        email.split("@")[0],
        hashPassword(newId("tmp")),
        now(),
      );
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    }
    const existing = membershipOf(user.id, ctx.params.id);
    if (existing) return fail(res, 409, "already_member", "This user is already a member.");

    const id = newId("mem");
    db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(
      id,
      ctx.params.id,
      user.id,
      role,
      now(),
    );

    // One-time invite token. Without an email service in the core, the API
    // hands the token to the admin, who delivers it out of band.
    const inviteToken = randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO invites (token_hash, membership_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      hashToken(inviteToken),
      id,
      now(),
      new Date(Date.now() + 7 * 86_400_000).toISOString(),
    );
    audit(db, { orgId: ctx.params.id, actorId: ctx.user.id, action: "member.invite", entity: "membership", entityId: id, detail: { role } });
    return json(res, 201, { ...membershipView(db.prepare("SELECT * FROM memberships WHERE id = ?").get(id)), user: userView(user), inviteToken });
  }, { auth: true });

  route("POST", /^\/v1\/auth\/accept-invite$/u, async (req, res) => {
    const ip = clientIp(req);
    const retry = rate.retryAfter(ip);
    if (retry) return limited(res, retry);
    rate.hit(ip); // count every attempt (token brute-force defence); reset on success
    const body = await readJson(req);
    const token = str(body.token, 200);
    const password = str(body.password, 200);
    if (!token) return fail(res, 422, "invalid_token", "An invite token is required.");
    if (password.length < 10) return fail(res, 422, "weak_password", "Use at least 10 characters.");

    const invite = db.prepare("SELECT * FROM invites WHERE token_hash = ?").get(hashToken(token));
    if (!invite || invite.accepted_at) return fail(res, 404, "invalid_token", "This invite is unknown or already used.");
    if (new Date(invite.expires_at).getTime() < Date.now()) return fail(res, 410, "expired_token", "This invite has expired.");

    const membership = db.prepare("SELECT * FROM memberships WHERE id = ?").get(invite.membership_id);
    if (!membership) return fail(res, 404, "invalid_token", "This invite no longer exists.");

    db.prepare("UPDATE users SET password_hash = ?, status = 'active' WHERE id = ?").run(hashPassword(password), membership.user_id);
    db.prepare("UPDATE memberships SET status = 'active' WHERE id = ?").run(membership.id);
    db.prepare("UPDATE invites SET accepted_at = ? WHERE token_hash = ?").run(now(), invite.token_hash);
    audit(db, { orgId: membership.org_id, actorId: membership.user_id, action: "member.accept", entity: "membership", entityId: membership.id });

    const session = createSession(db, membership.user_id);
    rate.reset(ip);
    return json(res, 200, { user: userView(db.prepare("SELECT * FROM users WHERE id = ?").get(membership.user_id)) }, {
      "set-cookie": sessionCookie(session.token, session.expires, cookieSecure(req)),
    });
  });

  route("PATCH", /^\/v1\/organizations\/(?<id>[\w-]+)\/members\/(?<mid>[\w-]+)$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!["owner", "admin"].includes(membership.role)) return fail(res, 403, "forbidden", "Only owner or admin can change roles.");
    const body = await readJson(req);
    const role = str(body.role);
    if (!ROLE_RANK[role]) return fail(res, 422, "invalid_role", "Unknown role.");
    const target = db.prepare("SELECT * FROM memberships WHERE id = ? AND org_id = ?").get(ctx.params.mid, ctx.params.id);
    if (!target) return fail(res, 404, "not_found", "Membership not found.");
    // Role-assignment rank guard (external review 2026-12-04): ROLE_RANK existed
    // but was never enforced here, so an admin could promote a member to owner
    // — silent privilege escalation. Fail-closed: a caller can neither grant a
    // role ranked above its own nor modify a membership ranked above its own.
    if (!canAssignRole(membership.role, target.role, role)) {
      return fail(res, 403, "forbidden", "Your role cannot assign this role.");
    }
    db.prepare("UPDATE memberships SET role = ? WHERE id = ?").run(role, ctx.params.mid);
    audit(db, { orgId: ctx.params.id, actorId: ctx.user.id, action: "member.role", entity: "membership", entityId: ctx.params.mid, detail: { from: target.role, to: role } });
    return json(res, 200, membershipView(db.prepare("SELECT * FROM memberships WHERE id = ?").get(ctx.params.mid)));
  }, { auth: true });

  /* ------------------------------- users -------------------------------- */

  route("POST", /^\/v1\/users$/u, async (req, res, ctx) => {
    const orgId = membershipsOf(ctx.user.id)[0]?.org_id;
    const membership = orgId ? membershipOf(ctx.user.id, orgId) : null;
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot create users.");

    const body = await readJson(req);
    const email = str(body.email).toLowerCase();
    const name = str(body.name, 80);
    const role = str(body.role) || "member";
    if (!isEmail(email)) return fail(res, 422, "invalid_email", "A valid email is required.");
    if (name.length < 2) return fail(res, 422, "invalid_name", "A name is required.");
    if (!ROLE_RANK[role]) return fail(res, 422, "invalid_role", "Unknown role.");
    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
      return fail(res, 409, "email_taken", "An account with this email already exists.");
    }

    const userId = newId("usr");
    db.prepare("INSERT INTO users (id, email, name, password_hash, status, locale, created_at) VALUES (?, ?, ?, ?, 'invited', ?, ?)").run(
      userId, email, name, hashPassword(newId("tmp")), str(body.locale) || null, now(),
    );
    db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(
      newId("mem"), orgId, userId, role, now(),
    );
    const memRow = db.prepare("SELECT id FROM memberships WHERE org_id = ? AND user_id = ?").get(orgId, userId);
    const inviteToken = randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO invites (token_hash, membership_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      hashToken(inviteToken), memRow.id, now(), new Date(Date.now() + 7 * 86_400_000).toISOString(),
    );
    audit(db, { orgId, actorId: ctx.user.id, action: "user.create", entity: "user", entityId: userId, detail: { role } });
    return json(res, 201, { ...userView(db.prepare("SELECT * FROM users WHERE id = ?").get(userId)), inviteToken });
  }, { auth: true });

  route("GET", /^\/v1\/users$/u, async (req, res, ctx, url) => {
    const orgId = url.searchParams.get("organizationId") ?? membershipsOf(ctx.user.id)[0]?.org_id;
    if (!orgId || !membershipOf(ctx.user.id, orgId)) return fail(res, 404, "not_found", "Organization not found.");
    const search = str(url.searchParams.get("search") ?? "", 80).toLowerCase();
    const rows = db
      .prepare("SELECT u.*, m.role, m.status AS membership_status FROM users u JOIN memberships m ON m.user_id = u.id WHERE m.org_id = ? ORDER BY u.name")
      .all(orgId);
    const items = rows
      .filter((row) => (search ? `${row.name} ${row.email}`.toLowerCase().includes(search) : true))
      .map((row) => ({ ...userView(row), role: row.role, membershipStatus: row.membership_status }));
    return json(res, 200, { items, nextCursor: null, total: items.length });
  }, { auth: true });

  route("GET", /^\/v1\/users\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const orgs = membershipsOf(ctx.user.id).map((row) => row.org_id);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(ctx.params.id);
    if (!row) return fail(res, 404, "not_found", "User not found.");
    const shared = db.prepare("SELECT org_id FROM memberships WHERE user_id = ?").all(row.id).some((item) => orgs.includes(item.org_id));
    if (!shared) return fail(res, 404, "not_found", "User not found.");
    return json(res, 200, userView(row));
  }, { auth: true });

  route("PATCH", /^\/v1\/users\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(ctx.params.id);
    if (!row) return fail(res, 404, "not_found", "User not found.");
    // Tenant isolation: the caller may only manage a user who shares one of the
    // caller's organizations, and must hold a write role in that shared org.
    // Without this a manager/admin of any tenant could mutate (e.g. suspend)
    // users belonging to other tenants, since `users` is a global table.
    const callerMemberships = membershipsOf(ctx.user.id);
    const sharesOrg = (orgId) =>
      Boolean(db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND org_id = ?").get(row.id, orgId));
    const writable = callerMemberships.find((m) => requireWrite(m) && sharesOrg(m.org_id));
    if (!writable) {
      const anyShared = callerMemberships.some((m) => sharesOrg(m.org_id));
      return anyShared
        ? fail(res, 403, "forbidden", "Your role cannot update users.")
        : fail(res, 404, "not_found", "User not found.");
    }
    const orgId = writable.org_id;
    const body = await readJson(req);
    const name = str(body.name, 80);
    const status = str(body.status);
    const locale = str(body.locale, 12);
    const role = str(body.role);
    if (name) db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, ctx.params.id);
    if (locale) db.prepare("UPDATE users SET locale = ? WHERE id = ?").run(locale, ctx.params.id);
    if (status && ["invited", "active", "suspended"].includes(status)) db.prepare("UPDATE users SET status = ? WHERE id = ?").run(status, ctx.params.id);
    if (role) {
      if (!ROLE_RANK[role]) return fail(res, 422, "invalid_role", "Unknown role.");
      const targetMembership = db.prepare("SELECT * FROM memberships WHERE user_id = ? AND org_id = ?").get(ctx.params.id, orgId);
      if (targetMembership) {
        // Same rank guard as PATCH /members/:mid (external review 2026-12-04):
        // without it a manager could self-escalate to owner/admin on the shared
        // org, because the only prior check was `requireWrite`.
        if (!canAssignRole(writable.role, targetMembership.role, role)) {
          return fail(res, 403, "forbidden", "Your role cannot assign this role.");
        }
        db.prepare("UPDATE memberships SET role = ? WHERE id = ?").run(role, targetMembership.id);
      }
    }
    audit(db, { orgId, actorId: ctx.user.id, action: "user.update", entity: "user", entityId: ctx.params.id });
    return json(res, 200, userView(db.prepare("SELECT * FROM users WHERE id = ?").get(ctx.params.id)));
  }, { auth: true });

  /* ---------------------------- invitations ----------------------------- */

  route("POST", /^\/v1\/organizations\/(?<id>[\w-]+)\/invitations$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    if (!requireWrite(membership)) return fail(res, 403, "forbidden", "Your role cannot invite members.");

    const body = await readJson(req);
    const email = str(body.email).toLowerCase();
    const role = str(body.role) || "member";
    if (!isEmail(email)) return fail(res, 422, "invalid_email", "A valid email is required.");
    if (!ROLE_RANK[role]) return fail(res, 422, "invalid_role", "Unknown role.");

    let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      const userId = newId("usr");
      db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(
        userId,
        email,
        email.split("@")[0],
        hashPassword(newId("tmp")),
        now(),
      );
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    }
    const existing = membershipOf(user.id, ctx.params.id);
    if (existing) return fail(res, 409, "already_member", "This user is already an active member.");

    const memId = newId("mem");
    db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(
      memId, ctx.params.id, user.id, role, now(),
    );
    const inviteToken = randomBytes(32).toString("base64url");
    const createdAt = now();
    const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    db.prepare("INSERT INTO invites (token_hash, membership_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      hashToken(inviteToken), memId, createdAt, expiresAt,
    );
    audit(db, { orgId: ctx.params.id, actorId: ctx.user.id, action: "member.invite", entity: "invitation", entityId: memId, detail: { role } });
    return json(res, 201, {
      id: memId,
      organizationId: ctx.params.id,
      email: user.email,
      role,
      status: "pending",
      createdAt,
      expiresAt,
      inviteToken,
    });
  }, { auth: true });

  route("GET", /^\/v1\/organizations\/(?<id>[\w-]+)\/invitations$/u, async (req, res, ctx) => {
    const membership = membershipOf(ctx.user.id, ctx.params.id);
    if (!membership) return fail(res, 404, "not_found", "Organization not found.");
    const rows = db
      .prepare(
        `SELECT i.*, m.role, u.email FROM invites i
         JOIN memberships m ON m.id = i.membership_id
         JOIN users u ON u.id = m.user_id
         WHERE m.org_id = ? ORDER BY i.created_at DESC`,
      )
      .all(ctx.params.id);
    const items = rows.map((row) => ({
      id: row.membership_id,
      organizationId: ctx.params.id,
      email: row.email,
      role: row.role,
      status: row.accepted_at ? "accepted" : new Date(row.expires_at).getTime() < Date.now() ? "expired" : "pending",
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }));
    return json(res, 200, { items, nextCursor: null, total: items.length });
  }, { auth: true });
}
