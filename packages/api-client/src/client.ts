import type {
  Invitation,
  Membership,
  Organization,
  Paginated,
  Product,
  Seller,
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
  id: string; orgId: string; userId: string; entryType: "credit" | "debit"; amount: number;
  reason: string; source: string; reference: string;
  challengeId: string | null; participationId: string | null; rewardRuleId: string | null;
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