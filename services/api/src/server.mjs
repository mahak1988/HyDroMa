import { createServer as createHttpServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { database, newId, now, audit, openDatabase } from "./db.mjs";
import { stacContract } from "./stac-contract.mjs";
import { runGdd, runHargreavesEt0 } from "./science.mjs";
import { executeModel } from "./engine-execution.mjs";
import {
  executeIrrigation,
  validateIrrigationInput,
  assertSafeGatewayUrl,
  tryAcquireExecutionSlot,
  releaseExecutionSlot,
  GatewayError,
  IRRIGATION_MODEL,
} from "./engine-gateway.mjs";
import {
  clearedCookie,
  createSession,
  destroySession,
  hashPassword,
  hashToken,
  parseCookies,
  readSession,
  sessionCookie,
  verifyPassword,
  SESSION_COOKIE,
} from "./auth.mjs";
import { setDomainContext } from "./domains/context.mjs";
import { registerIdentityRoutes } from "./domains/identity.mjs";
import { registerMfaRoutes } from "./domains/mfa.mjs";
import { registerCatalogRoutes } from "./domains/catalog.mjs";
import { registerResourcesRoutes } from "./domains/resources.mjs";
import { registerNotificationsRoutes } from "./domains/notifications.mjs";
import { registerEconomyRoutes } from "./domains/economy.mjs";
import { registerAgriRoutes } from "./domains/agri.mjs";
import { registerCommunityRoutes } from "./domains/community.mjs";
import { registerIntelligenceRoutes } from "./domains/intelligence.mjs";
import { registerReadinessEnvRoutes } from "./domains/readiness-env.mjs";
import { registerRunsRoutes } from "./domains/runs.mjs";
import { registerSoilRoutes } from "./domains/soil.mjs";
import { registerEnvDataRoutes } from "./domains/env-data.mjs";
import { registerDatasetsRoutes } from "./domains/datasets.mjs";
import { registerIrrigationRoutes } from "./domains/irrigation.mjs";
import { registerRunsExecRoutes } from "./domains/runs-exec.mjs";
import { registerHicRoutes } from "./domains/hic.mjs";
import { registerPlatformRoutes } from "./domains/platform.mjs";
import { registerMrvRoutes } from "./domains/mrv.mjs";
import { registerTerritoriesRoutes } from "./domains/territories.mjs";
import { registerEdiRoutes } from "./domains/edi.mjs";
import { generateTotpSecret, otpauthUri, verifyTotp } from "./totp.mjs";

const PORT = Number(process.env.PORT ?? 8000);
const VERSION = "0.1.0";

const ROLE_RANK = { viewer: 1, member: 2, manager: 3, admin: 4, owner: 5 };
const WRITE_ROLES = new Set(["owner", "admin", "manager"]);

const MODEL_REGISTRY = [
  {
    id: "eco-nojin.hydroma.water-balance",
    version: "1.1.0",
    domain: "water",
    title: "Root-zone water balance",
    maturity: "implemented",
    scientific_status: "not_validated",
    units: ["mm", "ha", "m3"],
    inputs: ["precipitation", "irrigation", "runoff", "evapotranspiration", "deepPercolation", "capillaryRise"],
    outputs: ["storageChangeMm", "status", "warnings"],
  },
];

/* ------------------------------- utilities ------------------------------- */

// Baseline response security headers (S7/P-wave slice, finding F-09). Every JSON
// response is un-sniffable, unframed, referrer-free and carries a restrictive CSP.
// Callers may still override via the per-response `headers` argument (last spread).
// HSTS is deliberately NOT set here: it belongs to the TLS-terminating deployment
// layer, which is undocumented today (S0 unknowns U-01/U-06) — registered, not
// silently skipped.
const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

const json = (res, status, body, headers = {}) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    ...SECURITY_HEADERS,
    ...headers,
  });
  res.end(payload);
};

const fail = (res, status, code, message, details, headers) =>
  json(res, status, {
    error: {
      code,
      message,
      message_key: `errors.${code}`,
      status,
      retryable: status === 429 || status >= 500,
      correlation_id: null,
      ...(details ? { details } : {}),
    },
  }, headers);

async function readJson(req, limit = 1_000_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("payload_too_large");
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("invalid_json");
  }
}

const str = (value, max = 300) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);

const DEFAULT_ORIGINS =
  "http://localhost:5180,http://localhost:5181,http://localhost:5175,http://localhost:5176,http://localhost:5177,http://localhost:5178,http://localhost:5179,http://127.0.0.1:5180";
const allowedOrigins = () =>
  (process.env.NOJIN_ORIGINS ?? DEFAULT_ORIGINS).split(",").map((item) => item.trim()).filter(Boolean);
const isAllowedOrigin = (origin) => {
  const allowed = allowedOrigins();
  return allowed.includes("*") || allowed.includes(origin);
};

function cors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return;
  if (isAllowedOrigin(origin) && allowedOrigins().includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-credentials", "true");
    res.setHeader("vary", "Origin");
  } else if (allowedOrigins().includes("*")) {
    // A wildcard origin must never be combined with credentials, otherwise any
    // site could issue credentialed cross-origin requests. Reflect the wildcard
    // without credentials instead of echoing an arbitrary Origin.
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("vary", "Origin");
  }
}

// In-process fixed-window rate limiter (no external service). Keyed by client IP
// so it resists trivial input variation (changing the email does not help) and
// cannot be used to lock out a specific victim account (no per-account lock).
// Multi-instance deployments need a shared store; this is documented as a limit.
// Exported for the hardening witness suite (rate-limit-hardening.test.mjs);
// production code keeps constructing the limiter through createApp options.
export function createRateLimiter({ max = 20, windowMs = 15 * 60_000, disabled = false } = {}) {
  // Sanitise config so an invalid/partial value fails SAFE (never NaN → never
  // blocks). A non-numeric or <1 max/window falls back to the secure default.
  const limit = Number.isFinite(max) && max >= 1 ? Math.floor(max) : 20;
  const window = Number.isFinite(windowMs) && windowMs >= 1 ? Math.floor(windowMs) : 15 * 60_000;
  const hits = new Map();
  const fresh = (t) => ({ count: 0, resetAt: t + window });
  // Memory bound (external review 2026-12-04): entries were only reclaimed
  // lazily (when the same key is hit again after its window), so an attacker
  // controlling many keys could grow the map unboundedly. When the map
  // saturates, expired entries are swept first; if it is still saturated, the
  // OLDEST entries are evicted (Map preserves insertion order). Eviction can
  // only relax a stale counter under extreme key churn — it never blocks a
  // legitimate client and never fails open for a hot key.
  const sweep = (t) => {
    if (hits.size < RATE_LIMITER_MAX_KEYS) return;
    for (const [key, entry] of hits) {
      if (t >= entry.resetAt) hits.delete(key);
    }
    while (hits.size >= RATE_LIMITER_MAX_KEYS) {
      hits.delete(hits.keys().next().value);
    }
  };
  return {
    disabled,
    retryAfter(key) {
      if (disabled) return null;
      const t = Date.now();
      const entry = hits.get(key);
      if (!entry || t >= entry.resetAt) return null;
      if (entry.count >= limit) return Math.max(1, Math.ceil((entry.resetAt - t) / 1000));
      return null;
    },
    hit(key) {
      if (disabled) return;
      const t = Date.now();
      sweep(t);
      let entry = hits.get(key);
      if (!entry || t >= entry.resetAt) { entry = fresh(t); hits.set(key, entry); }
      entry.count += 1;
    },
    reset(key) { hits.delete(key); },
  };
}

// Exported for the hardening witness suite (rate-limit-hardening.test.mjs);
// production code keeps constructing the limiter through createApp options.
export const RATE_LIMITER_MAX_KEYS = 10_000;

// Only trust X-Forwarded-For when a reverse proxy is explicitly configured.
// When trusted, the RIGHTMOST entry keys the limiter: it is the hop appended
// by the trusted proxy itself, while the leftmost is client-controlled and
// could otherwise be rotated per request to bypass the per-IP limit.
function clientIp(req) {
  if (String(process.env.NOJIN_TRUST_PROXY).toLowerCase() === "true") {
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string" && xff.length) {
      const hops = xff.split(",").map((item) => item.trim()).filter(Boolean);
      if (hops.length) return hops[hops.length - 1];
    }
  }
  return req.socket?.remoteAddress ?? "unknown";
}

const userView = (row) => ({
  id: row.id,
  email: row.email,
  name: row.name,
  phone: null,
  status: row.status,
  locale: row.locale ?? null,
  createdAt: row.created_at,
  lastActiveAt: row.last_active_at ?? null,
});

const orgView = (row) => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  country: row.country,
  kind: row.kind,
  status: row.status,
  createdAt: row.created_at,
});

const membershipView = (row) => ({
  id: row.id,
  organizationId: row.org_id,
  userId: row.user_id,
  role: row.role,
  status: row.status,
  joinedAt: row.joined_at,
});

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$|/gu, "")
    .slice(0, 60) || newId("org");

/* --------------------------- run persistence ---------------------------- */

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
    return out;
  }
  return value;
}

const canonicalJson = (value) => JSON.stringify(canonicalize(value));
const hashJson = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");

// Phase 3.84 — payload protection and server-controlled maturity metadata.
const MAX_INPUT_BYTES = 256 * 1024;
const MAX_OUTPUT_BYTES = 256 * 1024;
const MAX_PROVENANCE_BYTES = 64 * 1024;
const MAX_UNITS_BYTES = 16 * 1024;
// Public unauthenticated compute routes accept far smaller bodies than the
// authenticated default: deterministic local calculators need no megabytes
// (S8/P5 wave, finding F-05 — abuse surface shrink).
const PUBLIC_COMPUTE_BODY_LIMIT = 64 * 1024;
const SENSITIVE_KEY = /(pass(word|phrase)?|secret|token|api[-_]?key|private[-_]?key|credential)/iu;

const byteLength = (value) => Buffer.byteLength(typeof value === "string" ? value : JSON.stringify(value), "utf8");

/** Return the first sensitive key found (recursively), or null. Values are never logged. */
function findSensitiveKey(value) {
  if (Array.isArray(value)) {
    for (const item of value) { const hit = findSensitiveKey(item); if (hit) return hit; }
    return null;
  }
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (SENSITIVE_KEY.test(key)) return key;
      const hit = findSensitiveKey(value[key]);
      if (hit) return hit;
    }
  }
  return null;
}

const RUN_TRANSITIONS = {
  QUEUED: ["RUNNING", "CANCELLED"],
  RUNNING: ["COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

const parseJson = (value) => (value === null || value === undefined ? null : JSON.parse(value));

/** Server-side agricultural context validation (tenant + farm/project consistency). */
function validateRunContext(db, orgId, farmId, projectId) {
  if (farmId) {
    const farm = db.prepare("SELECT id FROM resources WHERE id = ? AND org_id = ? AND type = 'farms'").get(farmId, orgId);
    if (!farm) return "farm not found in organization";
  }
  if (projectId) {
    const project = db.prepare("SELECT data FROM resources WHERE id = ? AND org_id = ? AND type = 'projects'").get(projectId, orgId);
    if (!project) return "project not found in organization";
    if (farmId) {
      let data = {};
      try { data = JSON.parse(project.data); } catch { data = {}; }
      if (data.farmId && String(data.farmId) !== String(farmId)) return "project does not belong to the selected farm";
    }
  }
  return null;
}

const soilObservationView = (row) => ({
  id: row.id,
  organizationId: row.org_id,
  farmId: row.farm_id ?? null,
  projectId: row.project_id ?? null,
  profileId: row.profile_id ?? null,
  observedAt: row.observed_at,
  depthMm: row.depth_mm ?? null,
  parameter: row.parameter,
  value: row.value,
  unit: row.unit,
  source: row.source,
  method: row.method ?? null,
  instrument: row.instrument ?? null,
  quality: row.quality ?? null,
  notes: row.notes ?? null,
  createdAt: row.created_at,
});

/** Deterministic unit conversion to the parameter's canonical unit. No silent inference. */
function convertUnit(value, from, to) {
  if (from === to) return value;
  const groups = [
    { units: ["degC", "degF", "K"], toC: (v, u) => (u === "degF" ? ((v - 32) * 5) / 9 : u === "K" ? v - 273.15 : v), fromC: (v, u) => (u === "degF" ? (v * 9) / 5 + 32 : u === "K" ? v + 273.15 : v) },
    { units: ["mm", "in"], factor: { mm: 1, in: 25.4 } },
    { units: ["m_per_s", "km_per_h"], factor: { m_per_s: 1, km_per_h: 1 / 3.6 } },
    { units: ["m3_per_m3", "percent"], factor: { m3_per_m3: 1, percent: 0.01 } },
    { units: ["percent", "fraction"], factor: { percent: 1, fraction: 100 } },
    { units: ["MJ_per_m2_day"], factor: { MJ_per_m2_day: 1 } },
  ];
  for (const group of groups) {
    if (!group.units.includes(from) || !group.units.includes(to)) continue;
    if (group.toC) return group.fromC(group.toC(value, from), to);
    return value * (group.factor[from] / group.factor[to]);
  }
  return null;
}

function validateEnvRecord(db, orgId, row, importId) {
  const parameter = String(row.parameter ?? "").trim();
  const unit = String(row.unit ?? "").trim();
  const value = Number(row.value);
  const observedAt = String(row.observedAt ?? "").trim();
  const param = db.prepare("SELECT * FROM env_parameters WHERE code = ?").get(parameter);
  if (!param) return { error: `unsupported parameter: ${parameter || "(empty)"}` };
  let allowed = [];
  try { allowed = JSON.parse(param.allowed_units_json); } catch { allowed = []; }
  if (!allowed.includes(unit)) return { error: `unsupported unit for ${parameter}: ${unit || "(empty)"}` };
  if (!Number.isFinite(value)) return { error: `non-finite value for ${parameter}` };
  if (!observedAt) return { error: "observed_at is required" };
  const canonicalValue = convertUnit(value, unit, param.canonical_unit);
  if (canonicalValue === null) return { error: `cannot convert ${unit} to ${param.canonical_unit}` };
  const reasons = [];
  if (param.min_value !== null && canonicalValue < param.min_value) reasons.push(`below plausible minimum ${param.min_value}`);
  if (param.max_value !== null && canonicalValue > param.max_value) reasons.push(`above plausible maximum ${param.max_value}`);
  const depthRaw = row.depth_mm;
  const depthMm = depthRaw === undefined || depthRaw === null || depthRaw === "" ? null : Number(depthRaw);
  if (depthMm !== null && !Number.isFinite(depthMm)) return { error: "depth_mm must be numeric" };
  const farmId = row.farmId ? String(row.farmId) : null;
  const projectId = row.projectId ? String(row.projectId) : null;
  const source = String(row.source || "imported");
  return {
    parameter, unit, value, observedAt, canonicalValue, canonicalUnit: param.canonical_unit,
    depthMm, farmId, projectId, source,
    method: row.method ? String(row.method) : null,
    instrument: row.instrument ? String(row.instrument) : null,
    quality: reasons.length > 0 ? "WARNING" : "VALID",
    reasons,
    dedupeKey: [parameter, observedAt, farmId ?? "", projectId ?? "", value, unit].join("|"),
    importId,
  };
}

function envObservationView(row) {
  return {
    id: row.id,
    organizationId: row.org_id,
    farmId: row.farm_id ?? null,
    projectId: row.project_id ?? null,
    importId: row.import_id ?? null,
    parameter: row.parameter,
    value: row.value,
    unit: row.unit,
    canonicalValue: row.canonical_value,
    canonicalUnit: row.canonical_unit,
    observedAt: row.observed_at,
    depthMm: row.depth_mm ?? null,
    source: row.source,
    method: row.method ?? null,
    instrument: row.instrument ?? null,
    quality: row.quality,
    qualityReasons: parseJson(row.quality_reasons_json) ?? [],
    createdAt: row.created_at,
  };
}

const MODEL_MAPPINGS = {
  fao56_et0: [
    ["air_temperature", "temperature", "degC"],
    ["relative_humidity", "humidity", "percent"],
    ["wind_speed", "wind", "m_per_s"],
    ["solar_radiation", "radiation", "MJ_per_m2_day"],
  ],
  water_balance: [["precipitation", "precipitation", "mm"]],
};

// Canonical dotted model ids resolve to the same dataset mappings as the
// short exec-worker ids: `GET /v1/models` publishes
// `eco-nojin.hydroma.water-balance` (MODEL_REGISTRY), and the engine modules
// declare the dotted forms as their canonical ids — accepted by the worker
// since the 2026-11-29 witness wave (engines/hydroma/hydroma/exec_worker.py).
// Without these aliases a run created with the registry's own id could not
// bind a dataset snapshot (422 mapping_failed). This closes the prepared
// follow-up recorded in
// docs/reports/2026-11-29-slice1-witness-and-guardrails-report.md §3.
MODEL_MAPPINGS["eco-nojin.hydroma.water-balance"] = MODEL_MAPPINGS.water_balance;
MODEL_MAPPINGS["eco-nojin.hydroma.fao56-et0"] = MODEL_MAPPINGS.fao56_et0;

function assembleDataset({ organizationId, farmId, projectId, start, end, parameters, rows }) {
  const day = (ts) => String(ts).slice(0, 10);
  const selected = rows.filter((r) => parameters.includes(r.parameter) && day(r.observed_at) >= start && day(r.observed_at) <= end);
  const seen = new Set();
  const aligned = [];
  for (const row of selected) {
    const key = `${day(row.observed_at)}|${row.parameter}`;
    if (seen.has(key)) continue;
    seen.add(key);
    aligned.push(row);
  }
  const byParameter = Object.fromEntries(parameters.map((p) => [p, []]));
  const warnings = [];
  for (const row of aligned) {
    if (row.quality === "WARNING") warnings.push(`quality warning for ${row.parameter} on ${row.observed_at}`);
    byParameter[row.parameter].push({ timestamp: row.observed_at, value: row.canonical_value ?? row.value, unit: row.canonical_unit ?? row.unit, source: row.source, quality: row.quality ?? "UNREVIEWED" });
  }
  const days = [];
  for (let d = new Date(`${start}T00:00:00Z`); d <= new Date(`${end}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  const present = new Set(aligned.map((r) => day(r.observed_at)));
  const missingDates = days.filter((d) => !present.has(d));
  const missingParameters = parameters.filter((p) => byParameter[p].length === 0);
  const coverage = days.length ? Number((present.size / days.length).toFixed(4)) : 0;
  const readiness = aligned.length === 0 ? "BLOCKED" : missingParameters.length || missingDates.length ? "INCOMPLETE" : warnings.length ? "READY_WITH_WARNINGS" : "READY_FOR_MAPPING";
  return {
    organizationId, farmId, projectId, temporalRange: { start, end }, parameters, observations: aligned, byParameter,
    missingDates, missingParameters, coverage, warnings, readiness, qualityStatus: "UNREVIEWED",
    provenance: { assemblyVersion: "1.0.0", sources: [...new Set(aligned.map((r) => r.source).filter(Boolean))].sort(), transform: "exact-daily-match; no interpolation", scientificStatus: "NOT_VALIDATED" },
    assembledAt: now(),
  };
}

function mapModelInput(dataset, modelId, modelVersion) {
  const mappings = MODEL_MAPPINGS[modelId];
  if (!mappings) throw new Error(`no mapping for model ${modelId}`);
  const inputs = {};
  const missing = [];
  for (const [source, target, unit] of mappings) {
    const series = dataset.byParameter?.[source] ?? [];
    if (series.length === 0) { missing.push(source); continue; }
    inputs[target] = series.map((p) => ({ timestamp: p.timestamp, value: p.unit === unit ? p.value : convertUnit(p.value, p.unit, unit), unit }));
  }
  if (missing.length) throw new Error(`missing model inputs: ${missing.join(", ")}`);
  return { modelId, modelVersion, datasetId: dataset.datasetId ?? dataset.id, mappingVersion: "1.0.0", inputs, provenance: { ...dataset.provenance, mapping: mappings.map(([s, t, u]) => ({ source: s, target: t, unit: u })) } };
}

const attemptView = (row) => ({
  id: row.id,
  runId: row.run_id,
  attempt: row.attempt,
  status: row.status,
  modelId: row.model_id ?? null,
  modelVersion: row.model_version ?? null,
  inputFingerprint: row.input_fingerprint ?? null,
  inputSource: row.input_source ?? null,
  manifestFingerprint: row.manifest_fingerprint ?? null,
  outputFingerprint: row.output_fingerprint ?? null,
  error: row.error ?? null,
  startedAt: row.started_at,
  finishedAt: row.finished_at ?? null,
  manifest: parseJson(row.manifest_json),
  output: parseJson(row.output_json),
});

const soilProfileView = (row) => ({
  id: row.id,
  organizationId: row.org_id,
  farmId: row.farm_id ?? null,
  projectId: row.project_id ?? null,
  name: row.name,
  version: row.version ?? 1,
  layers: parseJson(row.layers_json),
  source: row.source,
  notes: row.notes ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const runView = (row) => ({
  id: row.id,
  organizationId: row.org_id,
  runKey: row.run_key,
  modelId: row.model_id,
  modelVersion: row.model_version,
  status: row.status,
  farmId: row.farm_id ?? null,
  cropCycleId: row.crop_cycle_id ?? null,
  projectId: row.project_id ?? null,
  soilProfileId: row.soil_profile_id ?? null,
  soilProfileVersion: row.soil_profile_version ?? null,
  datasetId: row.dataset_id ?? null,
  datasetRevision: row.dataset_revision ?? null,
  snapshot: parseJson(row.snapshot_json),
  snapshotFingerprint: row.snapshot_fingerprint ?? null,
  input: parseJson(row.input_json),
  inputHash: row.input_hash,
  parameterHash: row.parameter_hash,
  output: parseJson(row.output_json),
  resultSummary: row.result_summary ?? null,
  provenance: parseJson(row.provenance_json),
  units: parseJson(row.units_json),
  softwareMaturity: row.software_maturity ?? null,
  scientificStatus: row.scientific_status ?? null,
  error: row.error ?? null,
  requestedBy: row.requested_by ?? null,
  correlationId: row.correlation_id ?? null,
  engineRunId: row.engine_run_id ?? null,
  reconciliationRequired: (row.reconciliation_required ?? 0) === 1,
  attempts: row.attempts ?? 0,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  startedAt: row.started_at ?? null,
  completedAt: row.completed_at ?? null,
});

/* --------------------------------- app ---------------------------------- */

export function createApp(options = {}) {
  const db = options.db ?? database();

  // Platform-owner authority for the capability gate (owner directive: payment
  // and HIC activation require an explicit platform-owner decision). The
  // allowlist is configured by the deployment (createApp option or env); an
  // empty list disables decisions entirely — the gate fails closed.
  const PLATFORM_OWNER_EMAILS = (Array.isArray(options.platformOwnerEmails)
    ? options.platformOwnerEmails.join(",")
    : (options.platformOwnerEmails ?? String(process.env.NOJIN_PLATFORM_OWNER_EMAILS ?? ""))
  ).split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);

  // Rate limiting (SEC-03): per-IP, in-process, configurable. `options.rateLimit`
  // lets tests inject a deterministic threshold/window without any production
  // bypass; production reads env with secure defaults.
  const rate = createRateLimiter({
    max: options.rateLimit?.max ?? Number(process.env.NOJIN_RATE_LIMIT_MAX ?? 20),
    windowMs: options.rateLimit?.windowMs ?? Number(process.env.NOJIN_RATE_LIMIT_WINDOW_MS ?? 15 * 60_000),
    disabled: options.rateLimit?.disabled ?? String(process.env.NOJIN_RATE_LIMIT_DISABLED).toLowerCase() === "true",
  });
  const limited = (res, retryAfter) =>
    fail(res, 429, "rate_limited", "Too many attempts. Please try again later.", undefined, {
      "retry-after": String(retryAfter),
    });

  // MFA session gate (S5/P4 wave — finding F-04, GOV-02 authentication policy).
  // `challenge` (default): accounts that ENABLED MFA must pass the TOTP
  // challenge once per session before any other authenticated route.
  // `required`: additionally blocks privileged write-role accounts without MFA
  // — the pre-deployment GOV-02 target state, switched on by the owner.
  // `off` exists for tests only; production defaults stay fail-secure.
  const MFA_ENFORCEMENT = String(options.mfaEnforcement ?? process.env.NOJIN_MFA_ENFORCEMENT ?? "challenge");
  const MFA_EXEMPT_PATHS = [/^\/v1\/auth\/mfa\//u, /^\/v1\/auth\/logout$/u, /^\/v1\/auth\/me$/u];
  const mfaLimit = createRateLimiter({
    max: options.mfaRateLimit?.max ?? Number(process.env.NOJIN_MFA_RATE_MAX ?? 8),
    windowMs: options.mfaRateLimit?.windowMs ?? Number(process.env.NOJIN_MFA_RATE_WINDOW_MS ?? 5 * 60_000),
    disabled: options.mfaRateLimit?.disabled ?? false,
  });

  // Public-endpoint abuse control (S8/P5 wave — finding F-05): dedicated
  // fixed-window buckets for the unauthenticated routes. `compute` covers the
  // science calculators and STAC search; `metadata` covers cheap reads
  // (/v1/models, STAC collections). /health declares no bucket — liveness
  // probes must never be throttled. Same in-process limits as the main
  // limiter: multi-instance deployments need a shared store (documented limit).
  const publicBuckets = {
    compute: createRateLimiter({
      max: options.publicComputeRateLimit?.max ?? Number(process.env.NOJIN_PUBLIC_COMPUTE_RATE_MAX ?? 30),
      windowMs: options.publicComputeRateLimit?.windowMs ?? Number(process.env.NOJIN_PUBLIC_COMPUTE_RATE_WINDOW_MS ?? 60_000),
      disabled: options.publicComputeRateLimit?.disabled ?? false,
    }),
    metadata: createRateLimiter({
      max: options.publicMetadataRateLimit?.max ?? Number(process.env.NOJIN_PUBLIC_METADATA_RATE_MAX ?? 120),
      windowMs: options.publicMetadataRateLimit?.windowMs ?? Number(process.env.NOJIN_PUBLIC_METADATA_RATE_WINDOW_MS ?? 60_000),
      disabled: options.publicMetadataRateLimit?.disabled ?? false,
    }),
  };

  // Secure cookie (SEC-05): `Secure` is added on HTTPS. Local http dev keeps the
  // attribute off so sessions still work. `options.cookieSecure` overrides for tests.
  const cookieSecure = (req) => {
    if (typeof options.cookieSecure === "boolean") return options.cookieSecure;
    const v = String(process.env.NOJIN_COOKIE_SECURE ?? "").toLowerCase();
    if (v === "true") return true;
    if (v === "false") return false;
    // Auto-detect: trust x-forwarded-proto only behind an explicitly trusted proxy,
    // so a client cannot spoof it. A real TLS-terminating proxy that is not marked
    // trusted should set NOJIN_COOKIE_SECURE=true explicitly.
    const trustedProxy = String(process.env.NOJIN_TRUST_PROXY).toLowerCase() === "true";
    return Boolean(req.socket?.encrypted) || (trustedProxy && req.headers["x-forwarded-proto"] === "https");
  };

  const membershipOf = (userId, orgId) =>
    db.prepare("SELECT * FROM memberships WHERE user_id = ? AND org_id = ? AND status = 'active'").get(userId, orgId);

  const membershipsOf = (userId) =>
    db
      .prepare(
        "SELECT m.*, o.name AS org_name, o.slug AS org_slug FROM memberships m JOIN organizations o ON o.id = m.org_id WHERE m.user_id = ? AND m.status = 'active' ORDER BY m.joined_at",
      )
      .all(userId);

  const requireWrite = (membership) => WRITE_ROLES.has(membership.role);

  const routes = [];
  const route = (method, pattern, handler, opts = {}) => routes.push({ method, pattern, handler, opts });

  const orgFrom = (ctx, url) => {
    const orgId = url.searchParams.get("organizationId") ?? membershipsOf(ctx.user.id)[0]?.org_id;
    if (!orgId) return { error: [404, "not_found", "No organization is available for this account."] };
    const membership = membershipOf(ctx.user.id, orgId);
    if (!membership) return { error: [404, "not_found", "Organization not found."] };
    return { orgId, membership };
  };
  const RESOURCE_TYPES = new Set(["landscapes", "villages", "projects", "farms", "sites", "reports", "courses", "articles", "surveys", "runs", "cropCycles", "irrigationEvents", "fieldObservations"]);
  // Phase 3.69 — agricultural tasks: plan → assign → schedule → execute → complete → verify.
  const AGRI_CATEGORIES = ["land_prep", "planting", "irrigation", "fertilization", "weed", "pest", "disease", "harvest", "maintenance", "inspection", "restoration", "livestock", "general"];
  const AGRI_PRIORITIES = ["low", "normal", "high", "urgent"];
  const TASK_TRANSITIONS = {
    draft: ["planned", "cancelled"],
    planned: ["assigned", "in_progress", "cancelled"],
    assigned: ["in_progress", "cancelled"],
    in_progress: ["completed", "cancelled"],
    completed: ["verified"],
    verified: [],
    cancelled: [],
  };
  const taskView = (r) => ({
    id: r.id, orgId: r.org_id, farmId: r.farm_id, cropCycleId: r.crop_cycle_id, projectId: r.project_id,
    title: r.title, description: r.description, category: r.category, priority: r.priority, status: r.status,
    assigneeId: r.assignee_id, createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at,
    plannedStart: r.planned_start, dueAt: r.due_at, completedAt: r.completed_at, completedBy: r.completed_by,
    completionNote: r.completion_note, verifiedAt: r.verified_at, verifiedBy: r.verified_by, cancelledAt: r.cancelled_at,
  });
  const taskEvent = (orgId, taskId, type, actorId, detail) =>
    db.prepare("INSERT INTO agri_task_events (id, org_id, task_id, type, actor_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(newId("tkev"), orgId, taskId, type, actorId ?? null, now(), detail ? JSON.stringify(detail) : null);

  const validateTaskRefs = (orgId, body) => {
    const farmId = str(body.farmId, 80);
    const farm = db.prepare("SELECT id FROM resources WHERE org_id = ? AND type = 'farms' AND id = ?").get(orgId, farmId);
    if (!farm) return { error: ["farm_not_found", "Farm not found in this organization."] };
    const cropCycleId = str(body.cropCycleId, 80) || null;
    if (cropCycleId) {
      const cc = db.prepare("SELECT data FROM resources WHERE org_id = ? AND type = 'cropCycles' AND id = ?").get(orgId, cropCycleId);
      if (!cc) return { error: ["crop_cycle_not_found", "Crop cycle not found."] };
      let data = {}; try { data = JSON.parse(cc.data); } catch { data = {}; }
      if (data.farmId && String(data.farmId) !== String(farmId)) return { error: ["crop_cycle_farm_mismatch", "Crop cycle belongs to a different farm."] };
    }
    const projectId = str(body.projectId, 80) || null;
    if (projectId) {
      const pj = db.prepare("SELECT data FROM resources WHERE org_id = ? AND type = 'projects' AND id = ?").get(orgId, projectId);
      if (!pj) return { error: ["project_not_found", "Project not found."] };
      let data = {}; try { data = JSON.parse(pj.data); } catch { data = {}; }
      if (data.farmId && String(data.farmId) !== String(farmId)) return { error: ["project_farm_mismatch", "Project belongs to a different farm."] };
    }
    const assigneeId = str(body.assigneeId, 80) || null;
    if (assigneeId && !membershipOf(assigneeId, orgId)) return { error: ["invalid_assignee", "Assignee is not a member of this organization."] };
    return { farmId, cropCycleId, projectId, assigneeId };
  };

  // Phase 3.72 — community activities & participation.
  const ACT_CATEGORIES = ["restoration", "agriculture", "water", "rangeland", "community", "education", "ecotourism", "environment", "other"];
  const ACT_TRANSITIONS = { draft: ["published", "cancelled"], published: ["in_progress", "cancelled"], in_progress: ["completed", "cancelled"], completed: [], cancelled: [] };
  const PART_TRANSITIONS = { registered: ["confirmed", "cancelled"], confirmed: ["attended", "cancelled"], attended: [], cancelled: [] };
  const actView = (r) => ({
    id: r.id, orgId: r.org_id, communityId: r.community_id, title: r.title, description: r.description,
    category: r.category, status: r.status, priority: r.priority, plannedStart: r.planned_start, plannedEnd: r.planned_end,
    actualStart: r.actual_start, completedAt: r.completed_at, cancelledAt: r.cancelled_at, location: r.location,
    organizerId: r.organizer_id, createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at, capacity: r.capacity,
  });
  const actEvent = (orgId, actId, type, actorId, detail) =>
    db.prepare("INSERT INTO activity_events (id, org_id, activity_id, type, actor_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(newId("aev"), orgId, actId, type, actorId ?? null, now(), detail ? JSON.stringify(detail) : null);
  const partView = (r) => ({ id: r.id, activityId: r.activity_id, userId: r.user_id, status: r.status, registeredAt: r.registered_at, confirmedAt: r.confirmed_at, attendedAt: r.attended_at });

  // Phase 3.74 — HyDroMA integration READINESS (no scientific execution).
  // Maps operational records to a declared input contract and reports readiness
  // for human review only. Never runs a model, never changes scientific status.
  const HYDROMA_READINESS_CONTRACT = {
    id: "eco-nojin.hydroma.water-balance.readiness",
    version: "1.0.0",
    model: "eco-nojin.hydroma.water-balance",
    required: ["farmId", "cropCycleId", "areaHa", "seasonStart", "seasonEnd", "irrigationRecords"],
    units: { areaHa: "ha", irrigationQuantity: "mm" },
  };
  const computeReadiness = (orgId, farmId, cropCycleId) => {
    const contract = HYDROMA_READINESS_CONTRACT;
    const out = { contractId: contract.id, contractVersion: contract.version, model: contract.model, state: "NOT_READY", required: contract.required, available: [], missing: [...contract.required], invalid: [], unitMismatches: [], temporalIssues: [], spatialIssues: [], provenanceDeficiencies: [], sources: [], assessedAt: now() };
    const farm = db.prepare("SELECT * FROM resources WHERE org_id = ? AND type = 'farms' AND id = ?").get(orgId, farmId);
    const fpParts = { farm: null, cycle: null, irrigation: [] };
    if (!farm) { out.missing.push("farm"); return { out, fingerprint: createHash("sha256").update(JSON.stringify({ farmId })).digest("hex") }; }
    let fdata = {}; try { fdata = JSON.parse(farm.data); } catch { fdata = {}; }
    out.sources.push({ type: "farms", id: farm.id, created_at: farm.created_at });
    out.available.push("farmId");
    fpParts.farm = { areaHa: fdata.areaHa ?? null };
    if (fdata.areaHa != null && Number.isFinite(Number(fdata.areaHa)) && Number(fdata.areaHa) > 0) out.available.push("areaHa"); else out.missing.push("areaHa");
    let cycle = null;
    if (cropCycleId) {
      cycle = db.prepare("SELECT * FROM resources WHERE org_id = ? AND type = 'cropCycles' AND id = ?").get(orgId, cropCycleId);
      if (!cycle) out.missing.push("cropCycle");
      else {
        let cdata = {}; try { cdata = JSON.parse(cycle.data); } catch { cdata = {}; }
        if (cdata.farmId && String(cdata.farmId) !== String(farmId)) out.invalid.push("cropCycle.farmMismatch"); else out.available.push("cropCycleId");
        out.sources.push({ type: "cropCycles", id: cycle.id, created_at: cycle.created_at });
        fpParts.cycle = { farmId: cdata.farmId ?? null, seasonStart: cdata.seasonStart ?? null, seasonEnd: cdata.seasonEnd ?? null };
        const s = cdata.seasonStart ? Date.parse(cdata.seasonStart) : NaN; const e = cdata.seasonEnd ? Date.parse(cdata.seasonEnd) : NaN;
        if (Number.isFinite(s) && Number.isFinite(e) && s <= e) out.available.push("seasonStart", "seasonEnd"); else out.temporalIssues.push("cropCycle.season");
        if (!cdata.seasonStart || !cdata.seasonEnd) out.missing.push("seasonStart", "seasonEnd");
      }
    } else out.missing.push("cropCycleId");
    const irr = db.prepare("SELECT * FROM resources WHERE org_id = ? AND type = 'irrigationEvents'").all(orgId).map((r) => { let d = {}; try { d = JSON.parse(r.data); } catch { d = {}; } return { id: r.id, data: d, created_at: r.created_at }; }).filter((i) => !farmId || i.data.farmId == null || String(i.data.farmId) === String(farmId));
    const withQty = irr.filter((i) => i.data.quantity != null && i.data.occurredAt);
    if (withQty.length === 0) out.missing.push("irrigationRecords"); else out.available.push("irrigationRecords");
    const seasonStart = cycle ? (() => { try { return Date.parse(JSON.parse(cycle.data).seasonStart); } catch { return NaN; } })() : NaN;
    const seasonEnd = cycle ? (() => { try { return Date.parse(JSON.parse(cycle.data).seasonEnd); } catch { return NaN; } })() : NaN;
    for (const i of withQty) {
      if (i.data.unit && i.data.unit !== contract.units.irrigationQuantity) out.unitMismatches.push({ id: i.id, unit: i.data.unit });
      const t = Date.parse(i.data.occurredAt);
      if (Number.isFinite(seasonStart) && Number.isFinite(seasonEnd) && (t < seasonStart || t > seasonEnd)) out.temporalIssues.push({ id: i.id, reason: "outside_season" });
      out.sources.push({ type: "irrigationEvents", id: i.id, created_at: i.created_at });
      fpParts.irrigation.push([i.id, i.data.quantity ?? null, i.data.unit ?? null, i.data.occurredAt ?? null]);
    }
    out.missing = [...new Set(out.missing)].filter((m) => !out.available.includes(m));
    // Phase 3.76 — deterministic data-quality & provenance findings (no scientific inference).
    const rulesVersion = "1.0.0";
    const findings = [];
    const addF = (category, severity, source, field, reason, expected, actual) => findings.push({ id: `f${findings.length + 1}`, category, severity, source, field, reason, expected, actual, rulesVersion });
    for (const u of out.unitMismatches) addF("unit", "high", u.id, "unit", "unit_conflict", contract.units.irrigationQuantity, u.unit);
    for (const t of out.temporalIssues) addF("temporal", "medium", t.id ?? "cropCycle", "occurredAt", t.reason ?? "temporal", "within_season", t.reason ?? "out_of_range");
    for (const iv of out.invalid) addF("relationship", "high", "cropCycle", "farmId", iv, "same_farm", "mismatch");
    // Duplicate irrigation (same farm + occurredAt + quantity) is a deterministic anomaly.
    const seen = new Map();
    for (const i of withQty) { const k = `${i.data.occurredAt}|${i.data.quantity}`; if (seen.has(k)) addF("consistency", "low", i.id, "irrigation", "duplicate_record", "unique", `duplicate_of:${seen.get(k)}`); else seen.set(k, i.id); }
    const missingEventDate = withQty.filter((i) => !i.data.occurredAt).length;
    out.provenance = out.sources.length === 0 ? "unavailable" : missingEventDate > 0 || out.missing.length > 0 ? "incomplete" : "available";
    out.spatial = fdata.geometry || fdata.coordinates ? "available" : "unavailable";
    out.findings = findings;
    const ready = out.missing.length === 0 && out.invalid.length === 0 && out.unitMismatches.length === 0 && out.temporalIssues.length === 0;
    out.state = ready ? "READY_FOR_REVIEW" : "NOT_READY";
    fpParts.irrigation.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const fingerprint = createHash("sha256").update(JSON.stringify(fpParts)).digest("hex");
    return { out, fingerprint };
  };
  const assessView = (r) => ({ id: r.id, orgId: r.org_id, farmId: r.farm_id, cropCycleId: r.crop_cycle_id, contractId: r.contract_id, contractVersion: r.contract_version, rulesVersion: r.rules_version, state: r.state, snapshot: JSON.parse(r.snapshot), sources: JSON.parse(r.sources), fingerprint: r.fingerprint, createdBy: r.created_by, createdAt: r.created_at, reviewState: r.review_state, reviewedBy: r.reviewed_by, reviewedAt: r.reviewed_at, reviewNote: r.review_note });
  const isoDate = (value) => /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value));

  // ---- domain modules (modular-monolith extraction; order = original route order) ----
  setDomainContext({ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PLATFORM_OWNER_EMAILS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, generateTotpSecret, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, mfaLimit, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, otpauthUri, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, validateTaskRefs, verifyPassword, verifyTotp});

  registerIdentityRoutes();
  registerMfaRoutes();
  registerCatalogRoutes();
  registerResourcesRoutes();
  registerNotificationsRoutes();
  registerEconomyRoutes();
  registerAgriRoutes();
  registerCommunityRoutes();
  registerIntelligenceRoutes();
  registerReadinessEnvRoutes();
  registerRunsRoutes();
  registerSoilRoutes();
  registerEnvDataRoutes();
  registerDatasetsRoutes();
  registerIrrigationRoutes();
  registerRunsExecRoutes();
  registerHicRoutes();
  registerPlatformRoutes();
  registerMrvRoutes();
  registerTerritoriesRoutes();
  registerEdiRoutes();

  route("GET", /^\/v1\/models$/u, async (req, res) => json(res, 200, { models: MODEL_REGISTRY, source: "eco-nojin-api" }), { auth: false, publicBucket: "metadata" });
  route("GET", /^\/health$/u, async (req, res) => json(res, 200, { status: "ok", service: "eco-nojin-api", version: VERSION }));

  /* ------------------------------ dispatch ------------------------------ */

  /* -------------------------------- stac -------------------------------- */

  route("GET", /^\/v1\/stac\/search$/u, async (req, res, ctx, url) => {
    const result = await stacContract.search(Object.fromEntries(url.searchParams.entries()));
    return json(res, 200, result);
  }, { auth: false, publicBucket: "compute" });

  route("GET", /^\/v1\/stac\/collections\/(?<id>[\w-]+)$/u, async (req, res, ctx) => {
    const collection = await stacContract.getCollection(ctx.params.id);
    if (!collection) return fail(res, 404, "not_found", "Collection not found.");
    return json(res, 200, collection);
  }, { auth: false, publicBucket: "metadata" });

  /* ------------------------------- science ------------------------------ */

  route("POST", /^\/v1\/science\/gdd$/u, async (req, res, ctx) => {
    const body = await readJson(req, PUBLIC_COMPUTE_BODY_LIMIT);
    const result = runGdd(body, { runId: newId("run"), requestedBy: ctx.user?.id ?? "local" });
    return json(res, result.status === "completed" ? 200 : 422, result);
  }, { auth: false, publicBucket: "compute" });

  route("POST", /^\/v1\/science\/et0$/u, async (req, res, ctx) => {
    const body = await readJson(req, PUBLIC_COMPUTE_BODY_LIMIT);
    const result = runHargreavesEt0(body, { runId: newId("run"), requestedBy: ctx.user?.id ?? "local" });
    return json(res, result.status === "completed" ? 200 : 422, result);
  }, { auth: false, publicBucket: "compute" });
  return async function handler(req, res) {
    cors(req, res);
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "600",
        ...SECURITY_HEADERS,
      });
      return res.end();
    }

    // CSRF (SEC-06): reject state-changing requests that carry a cross-origin
    // `Origin` header. Browsers always send Origin on cross-site POST/PATCH/DELETE,
    // so this blocks CSRF while allowing same-origin browser calls and non-browser
    // clients (which send no Origin). SameSite=Lax on the session cookie is the
    // second layer.
    const origin = req.headers.origin;
    if (origin && !["GET", "HEAD", "OPTIONS"].includes(req.method) && !isAllowedOrigin(origin)) {
      return fail(res, 403, "origin_forbidden", "Cross-origin request rejected.");
    }

    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;

    for (const entry of routes) {
      if (entry.method !== req.method) continue;
      const match = entry.pattern.exec(path);
      if (!match) continue;

      const ctx = { params: match.groups ?? {}, user: null, body: undefined };

      // Public-endpoint abuse control (S8/P5 wave): every unauthenticated
      // route declares a rate-limit bucket; the check runs before any work.
      if (!entry.opts.auth && entry.opts.publicBucket) {
        const bucket = publicBuckets[entry.opts.publicBucket];
        const ip = clientIp(req);
        const retry = bucket.retryAfter(ip);
        if (retry) return limited(res, retry);
        bucket.hit(ip);
      }

      let session = null;
      if (entry.opts.auth) {
        const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
        session = readSession(db, token);
        if (!session) return fail(res, 401, "unauthenticated", "Sign in to continue.");
        ctx.user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.userId);
        if (!ctx.user || ctx.user.status !== "active") return fail(res, 401, "unauthenticated", "Account is not active.");

        // MFA session gate (S5/P4 wave — GOV-02): an MFA-enabled account must
        // pass the TOTP challenge once per session before any other route.
        // Fail-secure (NS-P08): missing state can never bypass the gate.
        // Exempt: the MFA flow itself, logout and /me (status discovery).
        if (MFA_ENFORCEMENT !== "off" && !MFA_EXEMPT_PATHS.some((re) => re.test(path))) {
          const mfaRow = db.prepare("SELECT enabled FROM user_mfa WHERE user_id = ?").get(ctx.user.id);
          if (mfaRow?.enabled === 1 && !session.mfaPassed) {
            return fail(res, 403, "mfa_challenge_required", "This account has MFA enabled; complete POST /v1/auth/mfa/challenge to continue.", { mfaPassed: false });
          }
          if (
            MFA_ENFORCEMENT === "required" &&
            (!mfaRow || mfaRow.enabled !== 1) &&
            db
              .prepare("SELECT 1 FROM memberships WHERE user_id = ? AND status = 'active' AND role IN ('owner','admin','manager') LIMIT 1")
              .get(ctx.user.id)
          ) {
            return fail(res, 403, "mfa_required", "Privileged accounts must enable MFA (POST /v1/auth/mfa/enroll) before using the API.", { mfaEnforced: true });
          }
        }
      }

      try {
        return await entry.handler(req, res, ctx, url);
      } catch (error) {
        if (String(error?.message) === "invalid_json") return fail(res, 400, "invalid_json", "Request body is not valid JSON.");
        if (String(error?.message) === "payload_too_large") return fail(res, 413, "payload_too_large", "Request body is too large.");
        console.error("api error", error);
        return fail(res, 500, "internal_error", "Unexpected server error.");
      }
    }

    return fail(res, 404, "not_found", `No route for ${req.method} ${path}`);
  };
}

export function startServer(options = {}) {
  const db = options.db ?? (options.dbFile ? openDatabase(options.dbFile) : database());
  const server = createHttpServer(createApp({ db }));
  const port = options.port ?? PORT;
  const host = options.host ?? "127.0.0.1";
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve({ server, port: server.address().port, db }));
  });
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const { port } = await startServer();
  console.log(`Eco Nojin API listening on http://127.0.0.1:${port}`);
}
