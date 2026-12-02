/**
 * MFA client surface (NOJIN SHIELD S5/P4 — the /v1/auth/mfa/* contract).
 *
 * Ships as a focused module on its own transport so the product loop (login
 * challenge, enrol, confirm, disable) can reach the real session gate without
 * widening every ApiClient consumer. The dispatch gate on the server blocks
 * every authenticated route for MFA-enabled accounts until the challenge is
 * solved; these wrappers expose that flow end-to-end and are consumed by
 * `packages/auth-client` (RealSessionProvider).
 */
import { createTransport, type TransportConfig } from "./transport";

/** GET /v1/auth/mfa/status — the session-gate state of the current account. */
export type MfaStatus = {
  enrolled: boolean;
  enabled: boolean;
  confirmedAt: string | null;
  sessionMfaPassed: boolean;
  recoveryCodesRemaining: number;
};
/** POST /v1/auth/mfa/enroll — the secret and otpauth URI are shown exactly once. */
export type MfaEnrollResult = { secret: string; otpauthUri: string; note: string };
/** POST /v1/auth/mfa/confirm — recovery codes are shown once, stored only as hashes server-side. */
export type MfaConfirmResult = { enabled: boolean; confirmedAt: string; recoveryCodes: string[]; note: string };
/** Exactly one of `code` (TOTP) or `recoveryCode` must be provided. */
export type MfaChallengeInput = { code?: string; recoveryCode?: string };

export function createMfaClient(config: TransportConfig) {
  const transport = createTransport(config);
  return {
    status: (options?: { signal?: AbortSignal }) =>
      transport.request<MfaStatus>({ path: "v1/auth/mfa/status", signal: options?.signal }),
    enroll: (options?: { signal?: AbortSignal }) =>
      transport.request<MfaEnrollResult>({ method: "POST", path: "v1/auth/mfa/enroll", signal: options?.signal }),
    confirm: (payload: { code: string }) =>
      transport.request<MfaConfirmResult>({ method: "POST", path: "v1/auth/mfa/confirm", body: payload }),
    challenge: (payload: MfaChallengeInput) =>
      transport.request<{ ok: boolean; mfaPassed: boolean }>({ method: "POST", path: "v1/auth/mfa/challenge", body: payload }),
    disable: (payload: MfaChallengeInput) =>
      transport.request<{ ok: boolean; enabled: boolean }>({ method: "POST", path: "v1/auth/mfa/disable", body: payload }),
  };
}

export type MfaApi = ReturnType<typeof createMfaClient>;
