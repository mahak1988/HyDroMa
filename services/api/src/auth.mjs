/**
 * Password hashing, sessions and cookies.
 *
 * Passwords use scrypt with a per-user salt. Sessions are opaque random tokens;
 * only their SHA-256 hash is stored, so a database leak cannot be replayed.
 *
 * NS-M-006 hardening (owner-trustee wave, 2026-12-04):
 * - scrypt cost parameters are now versioned by scheme prefix. New hashes are
 *   written as `scrypt2$<salt>$<hash>` with N=2^17 (OWASP interactive floor);
 *   the legacy `scrypt$<salt>$<hash>` format (Node defaults, N=2^14) is still
 *   verified for every existing account and transparently re-hashed on the
 *   next successful login (see passwordNeedsRehash + the identity login route).
 * - `purgeExpiredSessions` lets the server sweep expired session rows instead
 *   of relying solely on the lazy per-token delete in `readSession`.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEYLEN = 64;
// Legacy cost factors: Node defaults when scryptSync is called without N/r/p
// (N=16384, r=8, p=1). Kept verbatim so pre-existing password rows verify.
const SCRYPT_LEGACY = { N: 16384, r: 8, p: 1, maxmem: 67_108_864 };
// scrypt2: OWASP 2025 interactive floor for scrypt (N=2^17, r=8, p=1).
// Node's default maxmem (32 MB) is far below the 128*N*r working set this
// profile needs (~134 MB), so an explicit maxmem is part of the profile —
// omitting it would make every hash throw. NOJIN_SCRYPT_N lets a deployment
// pin a different cost floor (minimum 16384) without code changes; the
// memory cap scales with it.
const SCRYPT_V2_N = Math.max(16384, Number(process.env.NOJIN_SCRYPT_N ?? 131072));
const SCRYPT_V2 = { N: SCRYPT_V2_N, r: 8, p: 1, maxmem: Math.max(268_435_456, 128 * SCRYPT_V2_N * 8) };
export const SESSION_COOKIE = "nojin_session";
const SESSION_DAYS = 7;

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEYLEN, SCRYPT_V2).toString("hex");
  return `scrypt2$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split("$");
  const params = scheme === "scrypt2" ? SCRYPT_V2 : scheme === "scrypt" ? SCRYPT_LEGACY : null;
  if (!params || !salt || !hash) return false;
  const candidate = scryptSync(password, salt, KEYLEN, params);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

/**
 * True when the stored hash was produced by a weaker/legacy scheme and should
 * be transparently re-hashed after the next successful password verification.
 * Fail-closed: anything unparseable also reports "needs rehash" so a corrupt
 * row is never treated as already-strong.
 */
export function passwordNeedsRehash(stored) {
  return !String(stored).startsWith("scrypt2$");
}

/**
 * Sweep expired session rows (NS-M-006). `readSession` deletes a session only
 * when its own token is presented again, so tokens that are never replayed
 * would otherwise stay in the table forever. Called by the server on an
 * unref'd interval; also safe to call manually (tests, maintenance scripts).
 * Returns the number of rows deleted.
 */
export function purgeExpiredSessions(db, nowIso = new Date().toISOString()) {
  return db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(nowIso).changes;
}

export function createSession(db, userId, nowIso = new Date().toISOString()) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
    hashToken(token),
    userId,
    nowIso,
    expires,
  );
  return { token, expires };
}

export const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export function readSession(db, token) {
  if (!token) return null;
  const row = db
    .prepare(
      // mfa_passed carries the per-session TOTP challenge state (S5/P4 wave):
      // 0 = created before the challenge was solved, 1 = challenge passed.
      "SELECT s.user_id AS userId, s.expires_at AS expiresAt, s.mfa_passed AS mfaPassed FROM sessions s WHERE s.token_hash = ?",
    )
    .get(hashToken(token));
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }
  return { userId: row.userId, expiresAt: row.expiresAt, mfaPassed: row.mfaPassed === 1 };
}

export function destroySession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

export function sessionCookie(token, expires, secure = false) {
  const maxAge = Math.max(0, Math.floor((new Date(expires).getTime() - Date.now()) / 1000));
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export const clearedCookie = (secure = false) =>
  `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
