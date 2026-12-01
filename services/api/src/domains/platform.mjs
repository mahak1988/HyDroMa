/**
 * platform domain routes — the owner-approval capability gate (owner directive
 * 2026-12-03: تأیید مالک برای فعال‌سازی پرداخت/HCI). Registration order is
 * owned by server.mjs.
 *
 * Design honesty rules (AGENTS.md §3, blueprint §3.2):
 * - The gate RECORDS governance decisions only. It never implements payment:
 *   a payment/wallet/token runtime stays forbidden until a separate owner
 *   decision (AGENTS.md §3). HIC stays INACTIVE with its stated requirements.
 * - Capability states are PLATFORM-level rows (no org_id): the gate belongs to
 *   the platform (Naroon), never to a tenant.
 * - Lifecycle: a write-role user REQUESTS activation for a capability → the
 *   PLATFORM OWNER decides approve|reject (email allowlist configured via
 *   NOJIN_PLATFORM_OWNER_EMAILS / createApp option platformOwnerEmails).
 *   Without a configured platform owner no decision is possible (503) — the
 *   gate fails closed, never open.
 * - Every request and decision is audit-logged. Decisions are immutable:
 *   approval locks the capability until a future owner decision introduces a
 *   revocation flow (intentionally out of scope here).
 */
import { domainContext as D } from "./context.mjs";

export function registerPlatformRoutes() {
  const { PLATFORM_OWNER_EMAILS, audit, db, fail, json, newId, now, orgFrom, readJson, requireWrite, route, str } = D;

  /* ------------------------- capability gate state ------------------------- */

  const CAPABILITIES = Object.freeze({
    payment: {
      runtimeStatus: "NOT_IMPLEMENTED",
      note:
        "Payment/wallet/token runtimes are forbidden at this stage (AGENTS.md §3). " +
        "This gate only records the platform-owner approval that any future " +
        "activation must reference; no payment endpoint exists and none is simulated.",
    },
    hic: {
      runtimeStatus: "INACTIVE",
      note:
        "HIC remains INACTIVE (GET /v1/hic/status). An approved gate decision " +
        "records the explicit governance approval; the definitional (D-15), " +
        "commercial (D-24/D-25) and legal (D-14) requirements still apply before " +
        "any activation.",
    },
  });

  const latestRequest = (capability) =>
    db
      .prepare("SELECT * FROM platform_capability_requests WHERE capability = ? ORDER BY requested_at DESC, rowid DESC LIMIT 1")
      .get(capability) ?? null;

  const requestView = (row) =>
    row
      ? {
          id: row.id,
          capability: row.capability,
          status: row.status,
          requestedByUserId: row.requested_by,
          requestedAt: row.requested_at,
          requestedNote: row.requested_note || null,
          decidedByUserId: row.decided_by ?? null,
          decidedAt: row.decided_at ?? null,
          decisionNote: row.decision_note || null,
        }
      : null;

  // gateStatus: locked (no decision recorded) | requested | approved | rejected.
  // A rejected request unlocks nothing — a new request may be opened.
  const gateStatus = (row) => row?.status ?? "locked";

  const capabilityView = (capability) => {
    const row = latestRequest(capability);
    const spec = CAPABILITIES[capability];
    return {
      capability,
      gateStatus: gateStatus(row),
      runtimeStatus: spec.runtimeStatus,
      note: spec.note,
      request: requestView(row),
    };
  };

  const isPlatformOwner = (user) => {
    if (!PLATFORM_OWNER_EMAILS || PLATFORM_OWNER_EMAILS.length === 0) return false;
    const email = String(user.email ?? "").toLowerCase();
    return PLATFORM_OWNER_EMAILS.includes(email);
  };

  /* ------------------------------- routes --------------------------------- */

  route("GET", /^\/v1\/platform\/capabilities$/u, async (req, res) => {
    return json(res, 200, {
      ownerConfigured: PLATFORM_OWNER_EMAILS.length > 0,
      items: Object.keys(CAPABILITIES).map(capabilityView),
      total: Object.keys(CAPABILITIES).length,
      readAt: now(),
    });
  }, { auth: true });

  route(
    "POST",
    /^\/v1\/platform\/capabilities\/(?<capability>payment|hic)\/activation-requests$/u,
    async (req, res, ctx) => {
      const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
      if (scope.error) return fail(res, ...scope.error);
      if (!requireWrite(scope.membership)) {
        return fail(res, 403, "forbidden", "Your role cannot request capability activation.");
      }
      const capability = ctx.params.capability;
      const current = latestRequest(capability);
      if (current?.status === "requested") {
        return fail(res, 409, "already_requested", `An activation request for ${capability} is already awaiting the platform owner's decision.`);
      }
      if (current?.status === "approved") {
        return fail(res, 409, "already_approved", `${capability} is already owner-approved; no further request is possible.`);
      }
      const body = await readJson(req);
      const note = str(body?.note, 600);
      const id = newId("pcr");
      const at = now();
      db.prepare(
        "INSERT INTO platform_capability_requests (id, capability, status, requested_by, requested_at, requested_note) VALUES (?, ?, 'requested', ?, ?, ?)",
      ).run(id, capability, ctx.user.id, at, note);
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "platform.capability.request", entity: "platform_capability_requests", entityId: id, detail: { capability, note: note || null } });
      return json(res, 201, capabilityView(capability));
    },
    { auth: true },
  );

  route(
    "POST",
    /^\/v1\/platform\/capabilities\/requests\/(?<id>[\w-]+)\/decision$/u,
    async (req, res, ctx) => {
      if (!PLATFORM_OWNER_EMAILS || PLATFORM_OWNER_EMAILS.length === 0) {
        return fail(res, 503, "platform_owner_not_configured", "No platform owner is configured (NOJIN_PLATFORM_OWNER_EMAILS); activation decisions are disabled.");
      }
      if (!isPlatformOwner(ctx.user)) {
        return fail(res, 403, "forbidden", "Only the platform owner can decide capability activation requests.");
      }
      const row = db.prepare("SELECT * FROM platform_capability_requests WHERE id = ?").get(ctx.params.id);
      if (!row) return fail(res, 404, "not_found", "Activation request not found.");
      if (row.status !== "requested") {
        return fail(res, 409, "not_decidable", `This request is already ${row.status}.`);
      }
      const body = await readJson(req);
      const decision = str(body?.decision, 10);
      if (!["approve", "reject"].includes(decision)) {
        return fail(res, 422, "invalid_decision", "decision must be 'approve' or 'reject'.");
      }
      const note = str(body?.note, 600);
      const status = decision === "approve" ? "approved" : "rejected";
      db.prepare(
        "UPDATE platform_capability_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ?",
      ).run(status, ctx.user.id, now(), note, row.id);
      // Platform-level decision: the audit row carries org_id NULL so no tenant
      // can claim (or hide) the owner's decision inside its own audit stream.
      audit(db, { orgId: null, actorId: ctx.user.id, action: `platform.capability.${decision}`, entity: "platform_capability_requests", entityId: row.id, detail: { capability: row.capability, requesterId: row.requested_by, note: note || null } });
      return json(res, 200, capabilityView(row.capability));
    },
    { auth: true },
  );
}
