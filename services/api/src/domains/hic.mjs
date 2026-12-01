/**
 * hic domain routes — extracted verbatim from server.mjs (behavior-preserving
 * modular-monolith refactor, roadmap priority 1). Registration order is owned by
 * server.mjs and matches the original file order exactly.
 */
import { domainContext as D } from "./context.mjs";

export function registerHicRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword } = D;

  /* ------------------------------- HIC ---------------------------------- */

  // HIC is a SEPARATE, controlled ecosystem concept associated with Eco Nojin
  // and HyDroMA. It is NOT EcoCoin, NOT a financial asset, NOT transferable,
  // NOT convertible, and NOT issuable. This endpoint is read-only and exists
  // solely to surface the controlled HIC foundation: its definition, current
  // status, governance status, restrictions and audit-relevant metadata.
  // No issuance, transfer, conversion or financial operation is possible.
  const HIC = {
    id: "eco-nojin.hic",
    version: "0.1.0",
    definition:
      "HIC is a controlled, non-financial ecosystem concept associated with " +
      "Eco Nojin and HyDroMA. It is a separate instrument from EcoCoin and has " +
      "no monetary value, no blockchain representation, no external transfer, " +
      "and no redeemability. Any future relationship with HyDroMA model outputs " +
      "or agricultural activity must be explicit, documented, governed, " +
      "authorized and independently reviewable.",
    status: "INACTIVE",
    issuable: false,
    transferable: false,
    convertible: false,
    financial: false,
    governanceStatus: "OWNER_DECISION_REQUIRED",
    eligibilityPolicy: null,
    approvedActivity: null,
    relatedEntities: ["eco-nojin", "hydroma"],
    futureActivationRequirements: [
      "Owner decision on HIC definition and semantics (D-15)",
      "Commercial model and budget approval (D-24, D-25)",
      "Legal/jurisdiction review (D-14)",
      "Explicit governance activation separate from this mission",
    ],
    auditNote:
      "HIC remains inactive. No issuance, transfer, conversion or financial " +
      "operation has occurred or is possible through this endpoint.",
  };

  // Activation gate surface (owner directive 2026-12-03): the platform-level
  // capability gate records whether the platform owner has explicitly approved
  // HIC activation. An approved decision satisfies ONLY the governance
  // requirement — the definitional (D-15), commercial (D-24/D-25) and legal
  // (D-14) requirements stay open, so HIC remains INACTIVE regardless.
  const GOVERNANCE_REQUIREMENT = "Explicit governance activation separate from this mission";
  const activationGateFor = () => {
    const row = db
      .prepare("SELECT * FROM platform_capability_requests WHERE capability = 'hic' ORDER BY requested_at DESC, rowid DESC LIMIT 1")
      .get();
    if (!row) return { gateStatus: "locked", request: null };
    const gate = {
      gateStatus: row.status,
      request: {
        id: row.id,
        requestedByUserId: row.requested_by,
        requestedAt: row.requested_at,
        requestedNote: row.requested_note || null,
        decidedByUserId: row.decided_by ?? null,
        decidedAt: row.decided_at ?? null,
        decisionNote: row.decision_note || null,
      },
    };
    if (row.status === "approved") {
      gate.governanceStatus = "OWNER_APPROVAL_RECORDED";
      gate.remainingActivationRequirements = HIC.futureActivationRequirements.filter((item) => item !== GOVERNANCE_REQUIREMENT);
    }
    return gate;
  };

  route(
    "GET",
    /^\/v1\/hic\/status$/u,
    async (req, res, ctx) => {
      const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
      if (scope.error) return fail(res, ...scope.error);
      const activationGate = activationGateFor();
      audit(db, {
        orgId: scope.orgId,
        actorId: ctx.user.id,
        action: "hic.status.read",
        entity: "hic",
        entityId: HIC.id,
        detail: { status: HIC.status, gateStatus: activationGate.gateStatus },
      });
      return json(res, 200, {
        ...HIC,
        governanceStatus: activationGate.governanceStatus ?? HIC.governanceStatus,
        activationGate,
        organizationId: scope.orgId,
        readAt: now(),
      });
    },
    { auth: true }
  );
}
