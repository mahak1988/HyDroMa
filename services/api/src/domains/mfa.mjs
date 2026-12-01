/**
 * MFA domain routes — NOJIN SHIELD S5 wave (priority P4: privileged-account
 * hardening, finding F-04). Registration order is owned by server.mjs.
 *
 * Policy (GOV-02 authentication policy; program §۶ scenario A):
 * - Enrolment is per-user TOTP (RFC 6238, services/api/src/totp.mjs) with
 *   single-use recovery codes stored ONLY as SHA-256 hashes.
 * - The secret is shown exactly once at enrolment and never echoed again.
 * - `POST /v1/auth/mfa/challenge` marks the CURRENT session mfa_passed=1.
 *   The dispatch gate in server.mjs blocks every other authenticated route
 *   for MFA-enabled accounts until the challenge is solved (fail-secure,
 *   NS-P08) — exempt are only /v1/auth/mfa/*, logout and /me.
 * - Disabling MFA requires a valid TOTP or recovery code, so a stolen session
 *   cannot silently remove the second factor; disabling revokes ALL sessions
 *   of the account (defence in depth, NS-P04).
 * - Enforcement modes (createApp option mfaEnforcement / NOJIN_MFA_ENFORCEMENT):
 *   `challenge` (default — gate applies to accounts that enabled MFA),
 *   `required` (additionally blocks privileged write-role accounts WITHOUT
 *   MFA — the pre-deployment GOV-02 target state), `off` (tests only).
 * - Challenge attempts are rate-limited per IP+user via the dedicated
 *   mfaLimit bucket (brute-force resistance, T02).
 */
import { domainContext as D } from "./context.mjs";

export function registerMfaRoutes() {
  const {
    audit, clearedCookie, clientIp, cookieSecure, db, destroySession, fail, generateTotpSecret, hashToken,
    json, mfaLimit, newId, now, otpauthUri, parseCookies, randomBytes, readJson, readSession, route,
    SESSION_COOKIE, str, verifyTotp,
  } = D;

  const RECOVERY_CODE_COUNT = 10;
  const RECOVERY_CODE_BYTES = 10;

  const mfaRowFor = (userId) => db.prepare("SELECT * FROM user_mfa WHERE user_id = ?").get(userId);

  const recoveryEntries = (row) => {
    try { return JSON.parse(row.recovery_codes ?? "[]"); } catch { return []; }
  };

  const sessionTokenOf = (req) => parseCookies(req.headers.cookie)[SESSION_COOKIE];

  const markSessionPassed = (req) => {
    const token = sessionTokenOf(req);
    if (token) db.prepare("UPDATE sessions SET mfa_passed = 1 WHERE token_hash = ?").run(hashToken(token));
    return Boolean(token);
  };

  /* -------------------------------- status -------------------------------- */

  route("GET", /^\/v1\/auth\/mfa\/status$/u, async (req, res, ctx) => {
    const row = mfaRowFor(ctx.user.id);
    const token = sessionTokenOf(req);
    const session = token ? readSession(db, token) : null;
    return json(res, 200, {
      enrolled: Boolean(row),
      enabled: Boolean(row?.enabled === 1),
      confirmedAt: row?.confirmed_at ?? null,
      sessionMfaPassed: Boolean(session?.mfaPassed),
      recoveryCodesRemaining: row ? recoveryEntries(row).filter((c) => !c.usedAt).length : 0,
    });
  }, { auth: true });

  /* -------------------------------- enroll -------------------------------- */

  route("POST", /^\/v1\/auth\/mfa\/enroll$/u, async (req, res, ctx) => {
    const existing = mfaRowFor(ctx.user.id);
    if (existing?.enabled === 1) {
      return fail(res, 409, "mfa_already_enabled", "MFA is already enabled for this account; disable it first (a valid code is required).");
    }
    const secret = generateTotpSecret();
    const at = now();
    if (existing) {
      // Re-enrolment after an abandoned attempt: new secret, counters reset,
      // still disabled until a fresh confirm proves possession.
      db.prepare(
        "UPDATE user_mfa SET secret = ?, enabled = 0, confirmed_at = NULL, last_used_counter = 0, recovery_codes = '[]', updated_at = ? WHERE user_id = ?",
      ).run(secret, at, ctx.user.id);
    } else {
      db.prepare(
        "INSERT INTO user_mfa (user_id, secret, enabled, confirmed_at, last_used_counter, recovery_codes, created_at, updated_at) VALUES (?, ?, 0, NULL, 0, '[]', ?, ?)",
      ).run(ctx.user.id, secret, at, at);
    }
    audit(db, { actorId: ctx.user.id, action: "mfa.enroll", entity: "user_mfa", entityId: ctx.user.id });
    return json(res, 201, {
      secret,
      otpauthUri: otpauthUri({ email: ctx.user.email, secret }),
      note: "Store the secret in your authenticator app now; it is shown only once. Complete POST /v1/auth/mfa/confirm with a 6-digit code to enable MFA.",
    });
  }, { auth: true });

  /* -------------------------------- confirm ------------------------------- */

  route("POST", /^\/v1\/auth\/mfa\/confirm$/u, async (req, res, ctx) => {
    const row = mfaRowFor(ctx.user.id);
    if (!row) return fail(res, 404, "mfa_not_enrolled", "Enrol first via POST /v1/auth/mfa/enroll.");
    if (row.enabled === 1) return fail(res, 409, "mfa_already_enabled", "MFA is already enabled for this account.");
    const body = await readJson(req);
    const result = verifyTotp(row.secret, str(body?.code, 12), { lastUsedCounter: row.last_used_counter });
    if (!result.valid) return fail(res, 401, "mfa_invalid_code", "The code is not valid for this secret (current window).");
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      `nojin-${randomBytes(RECOVERY_CODE_BYTES).toString("base64url")}`,
    );
    // Codes are high-entropy random values; SHA-256 is sufficient (scrypt is
    // reserved for low-entropy passwords). Plaintext codes are never stored.
    const entries = codes.map((code) => ({ hash: hashToken(code), usedAt: null }));
    db.prepare(
      "UPDATE user_mfa SET enabled = 1, confirmed_at = ?, last_used_counter = ?, recovery_codes = ?, updated_at = ? WHERE user_id = ?",
    ).run(now(), result.counter, JSON.stringify(entries), now(), ctx.user.id);
    markSessionPassed(req); // the caller just proved possession for this session
    audit(db, { actorId: ctx.user.id, action: "mfa.confirm", entity: "user_mfa", entityId: ctx.user.id });
    return json(res, 200, {
      enabled: true,
      confirmedAt: now(),
      recoveryCodes: codes,
      note: "Recovery codes are shown once and stored only as hashes. Each code single-unlocks one MFA challenge.",
    });
  }, { auth: true });

  /* ------------------------------- challenge ------------------------------ */

  route("POST", /^\/v1\/auth\/mfa\/challenge$/u, async (req, res, ctx) => {
    const row = mfaRowFor(ctx.user.id);
    if (!row || row.enabled !== 1) {
      return fail(res, 400, "mfa_not_enabled", "This account has no enabled MFA to challenge.");
    }
    const ipKey = `${clientIp(req)}|${ctx.user.id}`;
    const retry = mfaLimit.retryAfter(ipKey);
    if (retry) return fail(res, 429, "rate_limited", "Too many MFA attempts. Please try again later.", undefined, { "retry-after": String(retry) });
    const body = await readJson(req);
    const code = str(body?.code, 12);
    const recoveryCode = str(body?.recoveryCode, 80);
    if (Boolean(code) === Boolean(recoveryCode)) {
      return fail(res, 422, "mfa_code_required", "Provide exactly one of `code` (6-digit TOTP) or `recoveryCode`.");
    }
    let passed = false;
    if (code) {
      const result = verifyTotp(row.secret, code, { lastUsedCounter: row.last_used_counter });
      if (result.valid) {
        // Replay guard: persist the high-water counter so the same step can
        // never be accepted twice.
        db.prepare("UPDATE user_mfa SET last_used_counter = MAX(last_used_counter, ?), updated_at = ? WHERE user_id = ?")
          .run(result.counter, now(), ctx.user.id);
        passed = true;
      }
    } else {
      const entries = recoveryEntries(row);
      const match = entries.find((entry) => !entry.usedAt && entry.hash === hashToken(recoveryCode));
      if (match) {
        match.usedAt = now();
        db.prepare("UPDATE user_mfa SET recovery_codes = ?, updated_at = ? WHERE user_id = ?")
          .run(JSON.stringify(entries), now(), ctx.user.id);
        passed = true;
      }
    }
    if (!passed) {
      mfaLimit.hit(ipKey); // count every failed attempt; successes do not reset the window
      audit(db, { actorId: ctx.user.id, action: "mfa.challenge.failed", entity: "user_mfa", entityId: ctx.user.id });
      return fail(res, 401, "mfa_invalid_code", "The code is not valid (or was already used).");
    }
    const marked = markSessionPassed(req);
    if (!marked) return fail(res, 401, "unauthenticated", "No session to mark.");
    audit(db, { actorId: ctx.user.id, action: "mfa.challenge.passed", entity: "user_mfa", entityId: ctx.user.id });
    return json(res, 200, { ok: true, mfaPassed: true });
  }, { auth: true });

  /* -------------------------------- disable ------------------------------- */

  route("POST", /^\/v1\/auth\/mfa\/disable$/u, async (req, res, ctx) => {
    const row = mfaRowFor(ctx.user.id);
    if (!row) return fail(res, 404, "mfa_not_enrolled", "This account has no MFA enrolment.");
    const body = await readJson(req);
    const code = str(body?.code, 12);
    const recoveryCode = str(body?.recoveryCode, 80);
    let valid = false;
    if (code) valid = verifyTotp(row.secret, code, { lastUsedCounter: row.last_used_counter }).valid;
    else if (recoveryCode) {
      const entries = recoveryEntries(row);
      const match = entries.find((entry) => !entry.usedAt && entry.hash === hashToken(recoveryCode));
      if (match) { match.usedAt = now(); db.prepare("UPDATE user_mfa SET recovery_codes = ?, updated_at = ? WHERE user_id = ?").run(JSON.stringify(entries), now(), ctx.user.id); valid = true; }
    } else {
      return fail(res, 422, "mfa_code_required", "Disabling MFA requires a valid TOTP `code` or `recoveryCode`.");
    }
    if (!valid) return fail(res, 401, "mfa_invalid_code", "A valid TOTP or recovery code is required to disable MFA.");
    db.prepare("DELETE FROM user_mfa WHERE user_id = ?").run(ctx.user.id);
    // Defence in depth: removing the second factor revokes every session so
    // any stolen cookie dies with the change (NS-P04).
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(ctx.user.id);
    destroySession(db, sessionTokenOf(req));
    audit(db, { actorId: ctx.user.id, action: "mfa.disable", entity: "user_mfa", entityId: ctx.user.id });
    return json(res, 200, { ok: true, enabled: false }, { "set-cookie": clearedCookie(cookieSecure(req)) });
  }, { auth: true });
}
