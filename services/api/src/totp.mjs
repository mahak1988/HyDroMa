/**
 * RFC 6238 TOTP (HMAC-SHA-1, 6 digits, 30-second step) — stdlib only.
 *
 * NOJIN SHIELD S5 wave (priority P4 — privileged-account hardening, finding
 * F-04; GOV-02 authentication policy: admin/owner accounts must be protected
 * with MFA before any public production deployment).
 *
 * Design notes (fail-secure, NS-P08):
 * - Secrets are 20 random bytes (160 bits, RFC 4226 minimum), generated with
 *   node:crypto randomBytes and transported as Base32 (RFC 4648, no padding)
 *   so standard authenticator apps can scan the otpauth:// URI.
 * - Verification accepts the current 30 s step and ±1 neighbour (clock drift)
 *   and NEVER accepts a step at or below the last accepted one (replay
 *   protection; the caller persists `lastUsedCounter`).
 * - Comparisons are constant-time (timingSafeEqual on padded buffers).
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1; // accept ±1 step for clock drift
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** Strict RFC 4648 Base32 decode (A–Z, 2–7; whitespace ignored; padding rejected). */
export function base32Decode(text) {
  const clean = String(text ?? "").toUpperCase().replace(/[\s-]/gu, "");
  if (clean.length === 0) throw new Error("invalid_base32");
  if (clean.includes("=")) throw new Error("invalid_base32");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx < 0) throw new Error("invalid_base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export const generateTotpSecret = () => base32Encode(randomBytes(20));

export const totpCounter = (nowMs = Date.now()) =>
  Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);

/** HOTP (RFC 4226) value for one counter — the TOTP primitive. */
export function hotpAt(secretBase32, counter, digits = TOTP_DIGITS) {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const bin =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const totpAt = (secretBase32, nowMs = Date.now()) =>
  hotpAt(secretBase32, totpCounter(nowMs));

export function otpauthUri({ email, secret, issuer = "Eco Nojin" }) {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email ?? "account")}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

/**
 * Verify a 6-digit code against the ±1-step window.
 * Returns { valid, counter } — on a valid match `counter` is the matched step;
 * the caller must reject any match with counter <= lastUsedCounter (replay)
 * and persist the new high-water mark. Invalid Base32 secrets never verify.
 */
export function verifyTotp(secretBase32, code, { nowMs = Date.now(), lastUsedCounter = 0 } = {}) {
  const trimmed = String(code ?? "").replace(/\s+/gu, "");
  if (!/^\d{6}$/u.test(trimmed)) return { valid: false, counter: null, reason: "format" };
  let secret;
  try {
    secret = base32Decode(secretBase32);
  } catch {
    return { valid: false, counter: null, reason: "secret" };
  }
  const current = totpCounter(nowMs);
  for (const counter of [current, current - 1, current + 1]) {
    if (counter < 0 || counter <= lastUsedCounter) continue;
    const expected = hotpAt(secretBase32, counter);
    if (safeEqual(trimmed, expected)) return { valid: true, counter, reason: null };
  }
  return { valid: false, counter: null, reason: "mismatch" };
}
