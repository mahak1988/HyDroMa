import type {
  Invitation,
  Membership,
  Organization,
  Paginated,
  Product,
  User,
} from "@eco-nojin/domain-types";

/** Session payloads returned by the Eco Nojin auth endpoints. */
export type AuthMe = {
  user: User;
  memberships: Membership[];
  activeOrganizationId: string | null;
};
export type AuthResult = {
  user: User;
  organizations?: Organization[];
};
export type LoginInput = { email: string; password: string };
export type RegisterInput = {
  email: string;
  name: string;
  password: string;
  organizationName?: string;
  country?: string;
};
export type AcceptInviteInput = { token: string; password: string };
import type {
  InvitationCreateInput,
  MembershipRoleInput,
  OrganizationCreateInput,
  OrganizationUpdateInput,
  UserCreateInput,
  UserUpdateInput,
} from "@eco-nojin/validation";
import { toQuery, type ListQuery } from "./pagination";
import { createTransport, type TransportConfig } from "./transport";

/** Notification row derived from the audit log (GET /v1/notifications). */
export type NotificationItem = {
  id: number;
  organizationId: string;
  actorId: string;
  action: string;
  entity: string;
  entityId: string;
  at: string;
  unread: boolean;
};
export type NotificationList = { items: NotificationItem[]; unread: number };

/** HIC status (GET /v1/hic/status). Controlled, inactive, non-financial. */
export type HicActivationGateRequest = {
  id: string;
  requestedByUserId: string;
  requestedAt: string;
  requestedNote: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
};
/** Owner-approval gate surface for HIC (owner directive 2026-12-03). */
export type HicActivationGate = {
  gateStatus: "locked" | "requested" | "approved" | "rejected";
  request: HicActivationGateRequest | null;
  governanceStatus?: "OWNER_APPROVAL_RECORDED";
  remainingActivationRequirements?: string[];
};
export type HicStatus = {
  id: string;
  version: string;
  definition: string;
  status: string;
  issuable: boolean;
  transferable: boolean;
  convertible: boolean;
  financial: boolean;
  governanceStatus: string;
  eligibilityPolicy: string | null;
  approvedActivity: string | null;
  relatedEntities: string[];
  futureActivationRequirements: string[];
  auditNote: string;
  organizationId: string;
  activationGate?: HicActivationGate;
  readAt: string;
};
export type ModelSummary = {
  id: string;
  version: string;
  domain?: string;
  title?: string;
  maturity?: string;
  scientific_status?: string;
  units?: string[];
  inputs?: unknown[];
  outputs?: unknown[];
};
export type ModelList = { models: ModelSummary[]; source?: string };

/* --------------------- platform capability gate (payment/HIC) ------------- */

export type CapabilityId = "payment" | "hic";
export type CapabilityGateStatus = "locked" | "requested" | "approved" | "rejected";
export type PlatformActivationRequest = {
  id: string;
  capability: CapabilityId;
  status: "requested" | "approved" | "rejected";
  requestedByUserId: string;
  requestedAt: string;
  requestedNote: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
};
export type CapabilityGate = {
  capability: CapabilityId;
  gateStatus: CapabilityGateStatus;
  runtimeStatus: string;
  note: string;
  request: PlatformActivationRequest | null;
};
export type PlatformCapabilities = {
  ownerConfigured: boolean;
  items: CapabilityGate[];
  total: number;
  readAt: string;
};
export type CapabilityActivationRequestInput = { note?: string };
export type CapabilityDecisionInput = { decision: "approve" | "reject"; note?: string };

/**
 * Catalog seller record returned by the API (GET/POST/PATCH /v1/catalog/sellers).
 * Verification is a governed workflow: sellers start 'pending' and only an
 * owner/admin (never the registrant) can verify or reject them.
 */
export type ApiSeller = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  country: string;
  region: string | null;
  verification: "pending" | "verified" | "rejected";
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  verificationNote: string | null;
  createdById: string | null;
  summary: string | null;
};
export type SellerVerificationInput = { decision: "approve" | "reject"; note?: string };

export type SoilProfile = {
  id: string;
  organizationId: string;
  farmId: string | null;
  projectId: string | null;
  name: string;
  version: number;
  layers: Array<Record<string, unknown>>;
  source: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EnvParameter = { code: string; name: string; category: string; dimension: string; canonicalUnit: string; dataType: string; allowedUnits: string[]; minValue: number | null; maxValue: number | null; notes: string | null };
export type EnvObservation = { id: string; organizationId: string; farmId: string | null; projectId: string | null; importId: string | null; parameter: string; value: number; unit: string; canonicalValue: number; canonicalUnit: string; observedAt: string; depthMm: number | null; source: string; method: string | null; instrument: string | null; quality: string; qualityReasons: string[]; createdAt: string };
export type EdiImportSummary = {
  id: string;
  envImportId: string;
  contractVersion: string;
  datasetId: string;
  datasetVersion: string;
  sourceId: string;
  sourceProduct: string;
  sourceType: string;
  total: number;
  imported: number;
  rejected: number;
  duplicates: number;
  rejectedReasons: Record<string, number>;
  provenance: Record<string, unknown>;
  createdAt: string;
};

export type SoilObservation = {
  id: string;
  organizationId: string;
  farmId: string | null;
  projectId: string | null;
  profileId: string | null;
  observedAt: string;
  depthMm: number | null;
  parameter: string;
  value: number;
  unit: string;
  source: string;
  method: string | null;
  instrument: string | null;
  quality: string | null;
  notes: string | null;
  createdAt: string;
};

export type HydromaRun = {
  id: string;
  organizationId: string;
  runKey: string;
  modelId: string;
  modelVersion: string;
  status: string;
  farmId: string | null;
  cropCycleId: string | null;
  projectId: string | null;
  soilProfileId: string | null;
  soilProfileVersion: number | null;
  datasetId: string | null;
  datasetRevision: number | null;
  snapshot: Record<string, unknown> | null;
  snapshotFingerprint: string | null;
  input: Record<string, unknown>;
  inputHash: string;
  parameterHash: string;
  output: Record<string, unknown> | null;
  resultSummary: string | null;
  provenance: Record<string, unknown> | null;
  units: Record<string, unknown> | null;
  softwareMaturity: string | null;
  scientificStatus: string | null;
  error: string | null;
  requestedBy: string | null;
  correlationId: string | null;
  engineRunId: string | null;
  reconciliationRequired: boolean;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

/** Reward rule (Phase 3.64): configurable EcoCoin reward definition. */
export type RewardRule = {
  id: string;
  code: string;
  title: string;
  description: string;
  ecoCoinAmount: number;
  issuanceLimit: number | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
export type RewardRuleCreateInput = {
  organizationId?: string;
  code: string;
  title: string;
  description?: string;
  ecoCoinAmount?: number;
  issuanceLimit?: number | null;
};
export type RewardRuleUpdateInput = {
  title?: string;
  description?: string;
  ecoCoinAmount?: number;
  issuanceLimit?: number | null;
  status?: string;
};

/** Challenge (Phase 3.64): catalogue entry with a server-owned lifecycle. */
export type Challenge = {
  id: string;
  code: string;
  title: string;
  description: string;
  status: string;
  eligibility: string;
  completionCriteria: string;
  verificationMethod: string;
  rewardRuleId: string | null;
  startAt: string | null;
  endAt: string | null;
  maxParticipants: number | null;
  createdAt: string;
  updatedAt: string;
  participantCount?: number;
  myParticipation?: string | null;
};
export type ChallengeCreateInput = {
  organizationId?: string;
  code: string;
  title: string;
  description?: string;
  eligibility?: string;
  completionCriteria?: string;
  verificationMethod?: string;
  rewardRuleId?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  maxParticipants?: number | null;
};
export type ChallengeUpdateInput = {
  title?: string;
  description?: string;
  eligibility?: string;
  completionCriteria?: string;
  verificationMethod?: string;
  rewardRuleId?: string | null;
};

/** Challenge participation record. */
export type Participation = {
  id: string;
  challengeId: string;
  userId: string;
  status: string;
  verification: string | null;
  rewardIssued: boolean;
  joinedAt: string;
  completedAt: string | null;
  verifiedAt: string | null;
};
export type VerifyResult = {
  participation: Participation;
  reward: { entry: LedgerEntry | null; duplicate: boolean; limitReached?: boolean } | null;
  duplicate?: boolean;
};

/** Structured challenge evidence (source reference, no file storage). */
export type Evidence = {
  id: string;
  challengeId: string;
  participationId: string;
  userId: string;
  evidenceType: string;
  sourceType: string | null;
  sourceId: string | null;
  description: string;
  status: string;
  createdAt: string;
};

/** Agricultural task (operational work record). */
export type AgriTask = {
  id: string;
  orgId: string;
  farmId: string;
  cropCycleId: string | null;
  projectId: string | null;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assigneeId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  plannedStart: string | null;
  dueAt: string | null;
  completedAt: string | null;
  completedBy: string | null;
  completionNote: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  cancelledAt: string | null;
};
export type AgriTaskEvent = { id: string; type: string; actorId: string | null; at: string; detail: Record<string, unknown> | null };
export type AgriTaskCreateInput = {
  farmId: string;
  cropCycleId?: string | null;
  projectId?: string | null;
  title: string;
  description?: string;
  category: string;
  priority?: string;
  assigneeId?: string | null;
  plannedStart?: string | null;
  dueAt?: string | null;
};

/**
 * Territory Registry record (blueprint §8, ADR-0014) — `GET/POST/PATCH /v1/territories`.
 * A first-class digital identity per territory: typed, hierarchical,
 * code-addressable, optional GeoJSON geometry and the §8.2 identity payload in `data`.
 */
export type Territory = {
  id: string;
  code: string;
  name: string;
  type: string;
  parentId: string | null;
  geom: { type: "Point" | "Polygon" | "MultiPolygon"; coordinates: unknown } | null;
  /** Coordinates provenance — every geometry is user-provided; the platform never supplies coordinates. */
  geomProvenance?: {
    source: "none" | "user_provided";
    providedByUserId: string | null;
    providedAt: string | null;
  };
  status: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  children?: Array<{ id: string; code: string; name: string; type: string; status: string }>;
};
export type TerritoryCreateInput = {
  code: string;
  name: string;
  type: string;
  parentId?: string | null;
  geom?: Record<string, unknown> | null;
  data?: Record<string, unknown>;
};
export type TerritoryUpdateInput = {
  name?: string;
  parentId?: string | null;
  geom?: Record<string, unknown> | null;
  status?: "active" | "archived";
  data?: Record<string, unknown>;
};

/** MRV indicator (blueprint §21.2) — `POST/GET/PATCH /v1/mrv/indicators`. */
export type MrvIndicator = {
  id: string;
  code: string;
  name: string;
  unit: string;
  method: string;
  source: string;
  measurementPeriod: string;
  limits: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
export type MrvIndicatorCreateInput = {
  code: string;
  name: string;
  unit: string;
  method: string;
  source: string;
  measurementPeriod: string;
  limits?: string | null;
};
export type MrvIndicatorUpdateInput = {
  name?: string;
  method?: string;
  measurementPeriod?: string;
  limits?: string | null;
  status?: "defined" | "archived";
};

/** MRV baseline (blueprint §21.1) — `POST/GET /v1/mrv/baselines`. */
export type MrvBaseline = {
  id: string;
  projectId: string | null;
  territoryId: string | null;
  title: string;
  asOf: string;
  items: Array<{ topic: string; value: number; unit: string; source: string; method: string | null; quality: string | null }>;
  notes: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
export type MrvBaselineCreateInput = {
  title: string;
  asOf: string;
  projectId?: string | null;
  territoryId?: string | null;
  notes?: string | null;
  items?: Array<{ topic: string; value: number; unit: string; source?: string; method?: string | null; quality?: string | null }>;
};

/** MRV monitoring plan — `POST/GET /v1/mrv/plans` + `/transition` (draft→active→closed). */
export type MrvPlan = {
  id: string;
  indicatorId: string;
  baselineId: string | null;
  projectId: string | null;
  frequency: string;
  startDate: string;
  endDate: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
export type MrvPlanCreateInput = {
  indicatorId: string;
  baselineId?: string | null;
  projectId?: string | null;
  frequency: string;
  startDate: string;
  endDate?: string | null;
};

/** MRV evidence record (blueprint §21.3) — `POST/GET /v1/mrv/evidence`. */
export type MrvEvidence = {
  id: string;
  indicatorId: string;
  planId: string | null;
  kind: string;
  sourceRef: string | null;
  collectedAt: string;
  location: string | null;
  quality: string | null;
  provenance: Record<string, unknown>;
  createdAt: string;
};
export type MrvEvidenceCreateInput = {
  indicatorId: string;
  planId?: string | null;
  kind: string;
  sourceRef?: string | null;
  collectedAt: string;
  location?: string | null;
  quality?: string | null;
  provenance?: Record<string, unknown>;
};

/** MRV report (blueprint §21) — draft → issue → independent verification. */
export type MrvReport = {
  id: string;
  projectId: string | null;
  title: string;
  periodStart: string;
  periodEnd: string;
  summary: string | null;
  values: Array<{ indicatorId: string; value: number; unit: string; note: string | null; evidenceIds: string[] }>;
  status: string;
  issuedAt: string | null;
  issuedBy: string | null;
  createdAt: string;
  updatedAt: string;
};
export type MrvReportCreateInput = {
  title: string;
  periodStart: string;
  periodEnd: string;
  projectId?: string | null;
  summary?: string | null;
  values?: Array<{ indicatorId: string; value: number; unit?: string; note?: string | null; evidenceIds?: string[] }>;
};
export type MrvReportUpdateInput = {
  title?: string;
  periodStart?: string;
  periodEnd?: string;
  summary?: string | null;
  values?: Array<{ indicatorId: string; value: number; unit?: string; note?: string | null; evidenceIds?: string[] }>;
};
export type MrvVerification = { id: string; verdict: string; notes: string | null; reviewerId: string | null; createdAt: string };

/** Community activity (operational community event). */
export type Activity = {
  id: string; orgId: string; communityId: string; title: string; description: string;
  category: string; status: string; priority: string; plannedStart: string | null; plannedEnd: string | null;
  actualStart: string | null; completedAt: string | null; cancelledAt: string | null; location: string | null;
  organizerId: string | null; createdBy: string; createdAt: string; updatedAt: string; capacity: number | null;
};
export type Participant = { id: string; activityId: string; userId: string; status: string; registeredAt: string; confirmedAt: string | null; attendedAt: string | null };
export type ActivityEvent = { id: string; type: string; actorId: string | null; at: string; detail: Record<string, unknown> | null };

/** Immutable EcoCoin ledger entry. */
export type LedgerEntry = {
  id: string;
  userId: string;
  entryType: string;
  amount: number;
  reason: string;
  source: string;
  reference: string;
  challengeId: string | null;
  participationId: string | null;
  rewardRuleId: string | null;
  at: string;
};
/** Server-side ledger query (real pagination, sorting and filtering). */
export type LedgerQuery = {
  organizationId?: string;
  userId?: string;
  entryType?: string;
  challengeId?: string;
  source?: string;
  from?: string;
  to?: string;
  sort?: "asc" | "desc";
  limit?: number;
  cursor?: string;
};
export type EcoCoinSummary = {
  balance: number;
  totalCredits: number;
  totalDebits: number;
  entryCount: number;
  bySource: Record<string, number>;
};
export type EcoCoinReconcile = {
  totalBalance: number;
  entryCount: number;
  memberCount: number;
  balances: Array<{ userId: string; balance: number; entries: number }>;
  anomalies: string[];
};
export type EcoCoinAdjustmentInput = {
  userId: string;
  amount: number;
  entryType: "credit" | "debit";
  reason: string;
};

export type AdjustmentRequest = {
  id: string;
  orgId: string;
  requestedBy: string;
  targetUserId: string;
  entryType: string;
  amount: number;
  reason: string;
  status: string;
  approverId: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  executedAt: string | null;
  executionReference: string | null;
  createdAt: string;
};

/**
 * Dataset revision row (GET /v1/datasets/:id/revisions). Revisions are the
 * immutable history of an assembled scientific dataset: the server orders them
 * by descending revision and scopes every read to the caller's organization.
 */
export type DatasetRevision = {
  id: string;
  revision: number;
  readiness: string;
  coverage: number;
  createdAt: string;
};
export type DatasetRevisionList = { items: DatasetRevision[]; total: number };
/** Created-revision reference (POST /v1/datasets/:id/revisions → 201). */
export type DatasetRevisionRef = { id: string; revision: number };
/** Optional replacement payload for a new dataset revision. */
export type DatasetRevisionCreateInput = { payload?: Record<string, unknown> };

export type ApiClientConfig = TransportConfig;

/**
 * Single typed client for the Eco Nojin contract surface.
 * Endpoints follow `contracts/api`; no component may call `fetch` directly.
 */
export function createApiClient(config: ApiClientConfig) {
  const transport = createTransport(config);

  return {
    auth: {
      me: (options?: { signal?: AbortSignal }) =>
        transport.request<AuthMe>({ path: "v1/auth/me", signal: options?.signal }),
      login: (payload: LoginInput) =>
        transport.request<AuthResult>({ method: "POST", path: "v1/auth/login", body: payload }),
      register: (payload: RegisterInput) =>
        transport.request<AuthResult>({ method: "POST", path: "v1/auth/register", body: payload }),
      logout: () => transport.request<{ ok: boolean }>({ method: "POST", path: "v1/auth/logout" }),
      acceptInvite: (payload: AcceptInviteInput) =>
        transport.request<AuthResult>({ method: "POST", path: "v1/auth/accept-invite", body: payload }),
    },
    users: {
      list: (query: ListQuery = {}, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<User>>({ path: "v1/users", query: toQuery(query), signal: options?.signal }),
      get: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<User>({ path: `v1/users/${encodeURIComponent(id)}`, signal: options?.signal }),
      create: (payload: UserCreateInput) =>
        transport.request<User>({ method: "POST", path: "v1/users", body: payload }),
      update: (id: string, payload: UserUpdateInput) =>
        transport.request<User>({
          method: "PATCH",
          path: `v1/users/${encodeURIComponent(id)}`,
          body: payload,
        }),
      deactivate: (id: string) =>
        transport.request<User>({
          method: "PATCH",
          path: `v1/users/${encodeURIComponent(id)}`,
          body: { status: "suspended" },
        }),
    },
    organizations: {
      list: (options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Organization>>({ path: "v1/organizations", signal: options?.signal }),
      get: (id: string) =>
        transport.request<Organization>({ path: `v1/organizations/${encodeURIComponent(id)}` }),
      create: (payload: OrganizationCreateInput) =>
        transport.request<Organization>({ method: "POST", path: "v1/organizations", body: payload }),
      update: (id: string, payload: OrganizationUpdateInput) =>
        transport.request<Organization>({
          method: "PATCH",
          path: `v1/organizations/${encodeURIComponent(id)}`,
          body: payload,
        }),
    },
    members: {
      list: (organizationId: string, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Membership>>({
          path: `v1/organizations/${encodeURIComponent(organizationId)}/members`,
          signal: options?.signal,
        }),
      invite: (organizationId: string, payload: InvitationCreateInput) =>
        transport.request<Invitation>({
          method: "POST",
          path: `v1/organizations/${encodeURIComponent(organizationId)}/invitations`,
          body: payload,
        }),
      updateRole: (organizationId: string, membershipId: string, payload: MembershipRoleInput) =>
        transport.request<Membership>({
          method: "PATCH",
          path: `v1/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(membershipId)}`,
          body: payload,
        }),
    },
    catalog: {
      categories: (options?: { signal?: AbortSignal }) =>
        transport.request<unknown>({ path: "v1/catalog/categories", signal: options?.signal }),
      sellers: (organizationId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<ApiSeller>>({
          path: "v1/catalog/sellers",
          query: organizationId ? { organizationId } as Record<string, string> : undefined,
          signal: options?.signal,
        }),
      products: (query?: ListQuery, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Product>>({
          path: "v1/catalog/products",
          query: toQuery(query ?? {}),
          signal: options?.signal,
        }),
      createProduct: (payload: unknown) =>
        transport.request<Product>({ method: "POST", path: "v1/catalog/products", body: payload }),
      updateProduct: (id: string, payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "PATCH", path: `v1/catalog/products/${encodeURIComponent(id)}`, body: payload }),
      createSeller: (payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "POST", path: "v1/catalog/sellers", body: payload }),
      updateSeller: (id: string, payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "PATCH", path: `v1/catalog/sellers/${encodeURIComponent(id)}`, body: payload }),
      /** Seller verification decision (owner/admin, four-eyes vs the registrant). */
      verifySeller: (id: string, payload: SellerVerificationInput) =>
        transport.request<ApiSeller>({ method: "POST", path: `v1/catalog/sellers/${encodeURIComponent(id)}/verification`, body: payload }),
    },
    resources: {
      list: (type: string, query: ListQuery = {}, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Record<string, unknown>>>({ path: `v1/resources/${encodeURIComponent(type)}`, query: toQuery(query), signal: options?.signal }),
      get: (type: string, id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Record<string, unknown>>({ path: `v1/resources/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, signal: options?.signal }),
      create: (type: string, payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "POST", path: `v1/resources/${encodeURIComponent(type)}`, body: payload }),
      update: (type: string, id: string, payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "PATCH", path: `v1/resources/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, body: payload }),
      remove: (type: string, id: string) =>
        transport.request<{ ok: boolean }>({ method: "DELETE", path: `v1/resources/${encodeURIComponent(type)}/${encodeURIComponent(id)}` }),
      transition: (type: "cropCycles" | "projects", id: string, to: string, extra?: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "POST", path: `v1/resources/${encodeURIComponent(type)}/${encodeURIComponent(id)}/transition`, body: extra ? { to, ...extra } : { to } }),
    },
    notifications: {
      list: (options?: { signal?: AbortSignal }) =>
        transport.request<NotificationList>({ path: "v1/notifications", signal: options?.signal }),
      markSeen: () =>
        transport.request<{ ok: boolean; unread: number }>({ method: "POST", path: "v1/notifications/seen" }),
    },
    hic: {
      status: (options?: { signal?: AbortSignal }) =>
        transport.request<HicStatus>({ path: "v1/hic/status", signal: options?.signal }),
    },
    platform: {
      capabilities: (options?: { signal?: AbortSignal }) =>
        transport.request<PlatformCapabilities>({ path: "v1/platform/capabilities", signal: options?.signal }),
      requestActivation: (capability: CapabilityId, payload: CapabilityActivationRequestInput = {}) =>
        transport.request<PlatformCapabilities>({
          method: "POST",
          path: `v1/platform/capabilities/${encodeURIComponent(capability)}/activation-requests`,
          body: payload,
        }),
      decideRequest: (id: string, payload: CapabilityDecisionInput) =>
        transport.request<PlatformCapabilities>({
          method: "POST",
          path: `v1/platform/capabilities/requests/${encodeURIComponent(id)}/decision`,
          body: payload,
        }),
    },
    models: {
      list: (options?: { signal?: AbortSignal }) =>
        transport.request<ModelList>({ path: "v1/models", signal: options?.signal }),
    },
    stac: {
      /** Public STAC search (GET /v1/stac/search, public compute bucket). Scalar params verbatim; array values must be pre-joined with the STAC comma convention (the HttpStacSearchPort adapter does this joining for spatial consumers). */
      search: (query: Record<string, string | number | boolean | undefined | null> = {}, options?: { signal?: AbortSignal }) =>
        transport.request<Record<string, unknown>>({ path: "v1/stac/search", query, signal: options?.signal }),
      /** Public STAC collection by id (GET /v1/stac/collections/:id, public metadata bucket; 404 envelope when missing). */
      collection: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Record<string, unknown>>({ path: `v1/stac/collections/${encodeURIComponent(id)}`, signal: options?.signal }),
    },
    rewards: {
      listRules: (organizationId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<RewardRule>>({
          path: "v1/rewards/rules",
          query: organizationId ? ({ organizationId } as Record<string, string>) : undefined,
          signal: options?.signal,
        }),
      createRule: (payload: RewardRuleCreateInput) =>
        transport.request<RewardRule>({ method: "POST", path: "v1/rewards/rules", body: payload }),
      updateRule: (id: string, payload: RewardRuleUpdateInput) =>
        transport.request<RewardRule>({
          method: "PATCH",
          path: `v1/rewards/rules/${encodeURIComponent(id)}`,
          body: payload,
        }),
    },
    challenges: {
      list: (organizationId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Challenge>>({
          path: "v1/challenges",
          query: organizationId ? ({ organizationId } as Record<string, string>) : undefined,
          signal: options?.signal,
        }),
      get: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Challenge>({ path: `v1/challenges/${encodeURIComponent(id)}`, signal: options?.signal }),
      create: (payload: ChallengeCreateInput) =>
        transport.request<Challenge>({ method: "POST", path: "v1/challenges", body: payload }),
      update: (id: string, payload: ChallengeUpdateInput) =>
        transport.request<Challenge>({
          method: "PATCH",
          path: `v1/challenges/${encodeURIComponent(id)}`,
          body: payload,
        }),
      transition: (id: string, to: string) =>
        transport.request<Challenge>({
          method: "POST",
          path: `v1/challenges/${encodeURIComponent(id)}/transition`,
          body: { to },
        }),
      participate: (id: string) =>
        transport.request<Participation>({
          method: "POST",
          path: `v1/challenges/${encodeURIComponent(id)}/participate`,
        }),
      listParticipations: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Participation>>({
          path: `v1/challenges/${encodeURIComponent(id)}/participations`,
          signal: options?.signal,
        }),
      verify: (id: string, participationId: string, payload: { verification?: string } = {}) =>
        transport.request<VerifyResult>({
          method: "POST",
          path: `v1/challenges/${encodeURIComponent(id)}/participations/${encodeURIComponent(participationId)}/verify`,
          body: payload,
        }),
      submitEvidence: (id: string, participationId: string, payload: { evidenceType: string; sourceType?: string; sourceId?: string; description: string }) =>
        transport.request<Evidence>({
          method: "POST",
          path: `v1/challenges/${encodeURIComponent(id)}/participations/${encodeURIComponent(participationId)}/evidence`,
          body: payload,
        }),
      getEvidence: (id: string, participationId: string, options?: { signal?: AbortSignal }) =>
        transport.request<Evidence>({
          path: `v1/challenges/${encodeURIComponent(id)}/participations/${encodeURIComponent(participationId)}/evidence`,
          signal: options?.signal,
        }),
      review: (id: string, participationId: string, payload: { decision: "approve" | "reject" }) =>
        transport.request<VerifyResult>({
          method: "POST",
          path: `v1/challenges/${encodeURIComponent(id)}/participations/${encodeURIComponent(participationId)}/review`,
          body: payload,
        }),
    },
    env: {
      sources: (category?: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<Record<string, unknown>>; total: number }>({ path: "v1/env/sources", query: category ? { category } : undefined, signal: options?.signal }),
      createSource: (payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "POST", path: "v1/env/sources", body: payload }),
      updateSource: (id: string, payload: Record<string, unknown>) =>
        transport.request<Record<string, unknown>>({ method: "PATCH", path: `v1/env/sources/${encodeURIComponent(id)}`, body: payload }),
    },
    datasets: {
      assemble: (payload: { farmId?: string; projectId?: string; startDate: string; endDate: string; parameters: string[] }) =>
        transport.request<{ dataset: Record<string, unknown> & { id: string; readiness: string; coverage: number } }>({ method: "POST", path: "v1/datasets/assemble", body: payload }),
      list: (options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ id: string; farmId: string | null; projectId: string | null; startDate: string; endDate: string; readiness: string; coverage: number; createdAt: string }>; total: number }>({ path: "v1/datasets", signal: options?.signal }),
      get: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ dataset: Record<string, unknown> }>({ path: `v1/datasets/${encodeURIComponent(id)}`, signal: options?.signal }),
      /** Immutable revision history (GET /v1/datasets/:id/revisions, descending revision order). */
      listRevisions: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<DatasetRevisionList>({
          path: `v1/datasets/${encodeURIComponent(id)}/revisions`,
          signal: options?.signal,
        }),
      /** Append a revision (POST /v1/datasets/:id/revisions; write-role gated, audited as `dataset.revision`). */
      createRevision: (id: string, payload: DatasetRevisionCreateInput = {}) =>
        transport.request<DatasetRevisionRef>({
          method: "POST",
          path: `v1/datasets/${encodeURIComponent(id)}/revisions`,
          body: payload,
        }),
      modelInput: (id: string, payload: { modelId: string; modelVersion: string }) =>
        transport.request<{ modelInput: Record<string, unknown> }>({ method: "POST", path: `v1/datasets/${encodeURIComponent(id)}/model-input`, body: payload }),
    },
    envData: {
      listParameters: (options?: { signal?: AbortSignal }) =>
        transport.request<{ items: EnvParameter[]; total: number }>({ path: "v1/env/parameters", signal: options?.signal }),
      listObservations: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: EnvObservation[]; total: number }>({ path: "v1/env/observations", query, signal: options?.signal }),
      createObservation: (payload: Record<string, unknown>) =>
        transport.request<{ observation: EnvObservation }>({ method: "POST", path: "v1/env/observations", body: payload }),
      importCsv: (payload: { csv: string; filename?: string; source?: string; farmId?: string; projectId?: string }) =>
        transport.request<{ import: { id: string; total: number; imported: number; rejected: number; duplicates: number } }>({ method: "POST", path: "v1/env/imports", body: payload }),
      listImports: (options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ id: string; filename: string; source: string; status: string; total: number; imported: number; rejected: number; duplicates: number; createdAt: string }>; total: number }>({ path: "v1/env/imports", signal: options?.signal }),
    },
    edi: {
      listImports: (options?: { signal?: AbortSignal }) =>
        transport.request<{ items: EdiImportSummary[]; total: number }>({ path: "v1/edi/imports", signal: options?.signal }),
    },
    soil: {
      listProfiles: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: SoilProfile[]; total: number }>({ path: "v1/soil/profiles", query, signal: options?.signal }),
      createProfile: (payload: { name: string; layers: Array<Record<string, unknown>>; source?: string; farmId?: string; projectId?: string; notes?: string }) =>
        transport.request<{ profile: SoilProfile }>({ method: "POST", path: "v1/soil/profiles", body: payload }),
      getProfile: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ profile: SoilProfile }>({ path: `v1/soil/profiles/${encodeURIComponent(id)}`, signal: options?.signal }),
      updateProfile: (id: string, payload: { layers?: Array<Record<string, unknown>>; source?: string; notes?: string }) =>
        transport.request<{ profile: SoilProfile }>({ method: "PATCH", path: `v1/soil/profiles/${encodeURIComponent(id)}`, body: payload }),
      listVersions: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ id: string; profileId: string; version: number; layers: Array<Record<string, unknown>>; source: string; notes: string | null; createdAt: string }>; total: number }>({ path: `v1/soil/profiles/${encodeURIComponent(id)}/versions`, signal: options?.signal }),
      listObservations: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: SoilObservation[]; total: number }>({ path: "v1/soil/observations", query, signal: options?.signal }),
      createObservation: (payload: { farmId?: string; projectId?: string; profileId?: string; observedAt: string; depthMm?: number; parameter: string; value: number; unit: string; source?: string; method?: string; instrument?: string; quality?: string; notes?: string }) =>
        transport.request<{ observation: SoilObservation }>({ method: "POST", path: "v1/soil/observations", body: payload }),
    },
    hydroma: {
      createRun: (payload: { runKey: string; modelId: string; modelVersion: string; input: Record<string, unknown>; datasetId?: string; datasetRevision?: number; farmId?: string; projectId?: string }, options?: { signal?: AbortSignal }) =>
        transport.request<{ run: HydromaRun; duplicate?: boolean }>({ method: "POST", path: "v1/hydroma/runs", body: payload, signal: options?.signal }),
      executeRun: (id: string, modelInput: Record<string, unknown>) =>
        transport.request<{ attempt: Record<string, unknown>; duplicate?: boolean }>({ method: "POST", path: `v1/hydroma/runs/${encodeURIComponent(id)}/execute`, body: { modelInput } }),
      createIrrigationRun: (payload: { runKey: string; input: Record<string, unknown>; farmId?: string; cropCycleId?: string; projectId?: string; soilProfileId?: string; soilProfileVersion?: number; correlationId?: string }, options?: { signal?: AbortSignal }) =>
        transport.request<{ run: HydromaRun; duplicate?: boolean }>({ method: "POST", path: "v1/hydroma/irrigation/runs", body: payload, signal: options?.signal }),
      listRuns: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<HydromaRun>>({ path: "v1/hydroma/runs", query, signal: options?.signal }),
      getRun: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ run: HydromaRun }>({ path: `v1/hydroma/runs/${encodeURIComponent(id)}`, signal: options?.signal }),
      readiness: (farmId: string, cropCycleId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ contractId: string; contractVersion: string; model: string; state: string; required: string[]; available: string[]; missing: string[]; invalid: string[]; unitMismatches: unknown[]; temporalIssues: unknown[]; spatialIssues: unknown[]; provenanceDeficiencies: unknown[]; sources: Array<{ type: string; id: string; created_at: string }>; assessedAt: string; provenance?: string; spatial?: string; findings?: Array<{ id: string; category: string; severity: string; source: string; field: string; reason: string; expected: string; actual: string; rulesVersion: string }> }>({ path: "v1/hydroma/readiness", query: { farmId, ...(cropCycleId ? { cropCycleId } : {}) }, signal: options?.signal }),
      createAssessment: (payload: { farmId: string; cropCycleId?: string }) =>
        transport.request<{ id: string; state: string; reviewState: string; fingerprint: string }>({ method: "POST", path: "v1/hydroma/readiness/assessments", body: payload }),
      listAssessments: (farmId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ id: string; farmId: string; state: string; reviewState: string; createdAt: string; fingerprint: string }>; total: number }>({ path: "v1/hydroma/readiness/assessments", query: farmId ? { farmId } : undefined, signal: options?.signal }),
      getAssessment: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ id: string; state: string; reviewState: string; currentness: string; fingerprint: string }>({ path: `v1/hydroma/readiness/assessments/${encodeURIComponent(id)}`, signal: options?.signal }),
      reviewAssessment: (id: string, payload: { decision: "acceptable" | "findings"; note?: string }) =>
        transport.request<{ id: string; reviewState: string; state: string }>({ method: "POST", path: `v1/hydroma/readiness/assessments/${encodeURIComponent(id)}/review`, body: payload }),
      reviews: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ id: string; decision: string; note: string | null; actorId: string | null; at: string }> }>({ path: `v1/hydroma/readiness/assessments/${encodeURIComponent(id)}/reviews`, signal: options?.signal }),
    },
    territories: {
      list: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Territory[]; total: number }>({ path: "v1/territories", query, signal: options?.signal }),
      get: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Territory>({ path: `v1/territories/${encodeURIComponent(id)}`, signal: options?.signal }),
      create: (payload: TerritoryCreateInput) =>
        transport.request<Territory>({ method: "POST", path: "v1/territories", body: payload }),
      update: (id: string, payload: TerritoryUpdateInput) =>
        transport.request<Territory>({ method: "PATCH", path: `v1/territories/${encodeURIComponent(id)}`, body: payload }),
    },
    mrv: {
      listIndicators: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvIndicator[]; total: number }>({ path: "v1/mrv/indicators", query, signal: options?.signal }),
      createIndicator: (payload: MrvIndicatorCreateInput) =>
        transport.request<MrvIndicator>({ method: "POST", path: "v1/mrv/indicators", body: payload }),
      updateIndicator: (id: string, payload: MrvIndicatorUpdateInput) =>
        transport.request<MrvIndicator>({ method: "PATCH", path: `v1/mrv/indicators/${encodeURIComponent(id)}`, body: payload }),
      listBaselines: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvBaseline[]; total: number }>({ path: "v1/mrv/baselines", query, signal: options?.signal }),
      createBaseline: (payload: MrvBaselineCreateInput) =>
        transport.request<MrvBaseline>({ method: "POST", path: "v1/mrv/baselines", body: payload }),
      listPlans: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvPlan[]; total: number }>({ path: "v1/mrv/plans", query, signal: options?.signal }),
      createPlan: (payload: MrvPlanCreateInput) =>
        transport.request<MrvPlan>({ method: "POST", path: "v1/mrv/plans", body: payload }),
      transitionPlan: (id: string, to: "active" | "closed") =>
        transport.request<MrvPlan>({ method: "POST", path: `v1/mrv/plans/${encodeURIComponent(id)}/transition`, body: { to } }),
      listEvidence: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvEvidence[]; total: number }>({ path: "v1/mrv/evidence", query, signal: options?.signal }),
      createEvidence: (payload: MrvEvidenceCreateInput) =>
        transport.request<MrvEvidence>({ method: "POST", path: "v1/mrv/evidence", body: payload }),
      listReports: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvReport[]; total: number }>({ path: "v1/mrv/reports", query, signal: options?.signal }),
      getReport: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<MrvReport>({ path: `v1/mrv/reports/${encodeURIComponent(id)}`, signal: options?.signal }),
      createReport: (payload: MrvReportCreateInput) =>
        transport.request<MrvReport>({ method: "POST", path: "v1/mrv/reports", body: payload }),
      updateReport: (id: string, payload: MrvReportUpdateInput) =>
        transport.request<MrvReport>({ method: "PATCH", path: `v1/mrv/reports/${encodeURIComponent(id)}`, body: payload }),
      issueReport: (id: string) =>
        transport.request<MrvReport>({ method: "POST", path: `v1/mrv/reports/${encodeURIComponent(id)}/issue` }),
      verifyReport: (id: string, payload: { verdict: "verified" | "rejected" | "needs_more_evidence"; notes?: string | null }) =>
        transport.request<{ verificationId: string; reportId: string; verdict: string; status: string }>({ method: "POST", path: `v1/mrv/reports/${encodeURIComponent(id)}/verification`, body: payload }),
      reportVerifications: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: MrvVerification[]; total: number }>({ path: `v1/mrv/reports/${encodeURIComponent(id)}/verifications`, signal: options?.signal }),
    },
    science: {
      gdd: (payload: { tMax: number; tMin: number; tBase: number; tCap?: number }) =>
        transport.request<{ modelId: string; modelVersion: string; status: string; outputs: { gdd: number; dailyMean: number; capped: boolean } | null; scientificStatus: string }>({ method: "POST", path: "v1/science/gdd", body: payload }),
      et0: (payload: { tMax: number; tMin: number; ra: number }) =>
        transport.request<{ modelId: string; modelVersion: string; status: string; outputs: { et0: number; tMean: number } | null; scientificStatus: string }>({ method: "POST", path: "v1/science/et0", body: payload }),
    },
    community: {
      activities: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<Activity>>({ path: "v1/community/activities", query, signal: options?.signal }),
      getActivity: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<Activity>({ path: `v1/community/activities/${encodeURIComponent(id)}`, signal: options?.signal }),
      createActivity: (payload: Record<string, unknown>) =>
        transport.request<Activity>({ method: "POST", path: "v1/community/activities", body: payload }),
      updateActivity: (id: string, payload: Record<string, unknown>) =>
        transport.request<Activity>({ method: "PATCH", path: `v1/community/activities/${encodeURIComponent(id)}`, body: payload }),
      transition: (id: string, to: string) =>
        transport.request<Activity>({ method: "POST", path: `v1/community/activities/${encodeURIComponent(id)}/transition`, body: { to } }),
      participants: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Participant[]; total: number }>({ path: `v1/community/activities/${encodeURIComponent(id)}/participants`, signal: options?.signal }),
      register: (id: string, userId?: string) =>
        transport.request<Participant>({ method: "POST", path: `v1/community/activities/${encodeURIComponent(id)}/participants`, body: userId ? { userId } : {} }),
      participantOp: (id: string, userId: string, op: "confirm" | "attend" | "cancel") =>
        transport.request<Participant>({ method: "POST", path: `v1/community/activities/${encodeURIComponent(id)}/participants/${encodeURIComponent(userId)}/${op}` }),
      events: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: ActivityEvent[] }>({ path: `v1/community/activities/${encodeURIComponent(id)}/events`, signal: options?.signal }),
    },
    agri: {
      tasks: (query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<AgriTask>>({ path: "v1/agri/tasks", query, signal: options?.signal }),
      getTask: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<AgriTask>({ path: `v1/agri/tasks/${encodeURIComponent(id)}`, signal: options?.signal }),
      createTask: (payload: AgriTaskCreateInput) =>
        transport.request<AgriTask>({ method: "POST", path: "v1/agri/tasks", body: payload }),
      updateTask: (id: string, payload: Record<string, unknown>) =>
        transport.request<AgriTask>({ method: "PATCH", path: `v1/agri/tasks/${encodeURIComponent(id)}`, body: payload }),
      transition: (id: string, payload: { to: string; completionNote?: string }) =>
        transport.request<AgriTask>({ method: "POST", path: `v1/agri/tasks/${encodeURIComponent(id)}/transition`, body: payload }),
      events: (id: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: AgriTaskEvent[] }>({ path: `v1/agri/tasks/${encodeURIComponent(id)}/events`, signal: options?.signal }),
      timeline: (farmId: string, query?: Record<string, string>, options?: { signal?: AbortSignal }) =>
        transport.request<{ items: Array<{ date: string; type: string; label: string; to: string; recordCreated: boolean }>; total: number; nextCursor: string | null }>({ path: `v1/agri/farms/${encodeURIComponent(farmId)}/timeline`, query, signal: options?.signal }),
      intelligence: (options?: { signal?: AbortSignal }) =>
        transport.request<{ metrics: Record<string, number>; priorities: Array<{ reason: string; severity: string; label: string; date: string | null; to: string }>; recent: Array<{ date: string; type: string; label: string; to: string; recordCreated: boolean }> }>({ path: "v1/agri/intelligence", signal: options?.signal }),
    },
    ecocoin: {
      ledger: (query: LedgerQuery = {}, options?: { signal?: AbortSignal }) => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries(query)) {
          if (value !== undefined && value !== null && value !== "") params[key] = String(value);
        }
        return transport.request<Paginated<LedgerEntry>>({
          path: "v1/ecocoin/ledger",
          query: params,
          signal: options?.signal,
        });
      },
      summary: (options?: { signal?: AbortSignal }) =>
        transport.request<EcoCoinSummary>({ path: "v1/ecocoin/summary", signal: options?.signal }),
      balance: (userId?: string, options?: { signal?: AbortSignal }) =>
        transport.request<{ userId: string; balance: number }>({
          path: "v1/ecocoin/balance",
          query: userId ? ({ userId } as Record<string, string>) : undefined,
          signal: options?.signal,
        }),
      reconcile: (options?: { signal?: AbortSignal }) =>
        transport.request<EcoCoinReconcile>({ path: "v1/ecocoin/reconcile", signal: options?.signal }),
      adjust: (payload: EcoCoinAdjustmentInput) =>
        transport.request<{ entry: LedgerEntry; duplicate: boolean }>({
          method: "POST",
          path: "v1/ecocoin/adjustments",
          body: payload,
        }),
      requestAdjustment: (payload: { targetUserId: string; amount: number; entryType: "credit" | "debit"; reason: string }) =>
        transport.request<AdjustmentRequest>({
          method: "POST",
          path: "v1/ecocoin/adjustment-requests",
          body: payload,
        }),
      listAdjustmentRequests: (options?: { signal?: AbortSignal }) =>
        transport.request<Paginated<AdjustmentRequest>>({
          path: "v1/ecocoin/adjustment-requests",
          signal: options?.signal,
        }),
      approveAdjustmentRequest: (id: string, note?: string) =>
        transport.request<AdjustmentRequest>({
          method: "POST",
          path: `v1/ecocoin/adjustment-requests/${encodeURIComponent(id)}/approve`,
          body: { note },
        }),
      rejectAdjustmentRequest: (id: string, note?: string) =>
        transport.request<AdjustmentRequest>({
          method: "POST",
          path: `v1/ecocoin/adjustment-requests/${encodeURIComponent(id)}/reject`,
          body: { note },
        }),
      executeAdjustmentRequest: (id: string) =>
        transport.request<{ request: AdjustmentRequest; entry: LedgerEntry; duplicate: boolean }>({
          method: "POST",
          path: `v1/ecocoin/adjustment-requests/${encodeURIComponent(id)}/execute`,
        }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
