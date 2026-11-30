/**
 * EDI canonical-import bridge (blueprint §16–18 / roadmap priority 3 — "connect
 * the EDI output to the Dataset Builder").
 *
 * services/edi is the Environmental Data Infrastructure service; services/api
 * never imports it. The ONLY legal coupling is the EDI Canonical Data v1
 * contract (`services/edi/edi/schemas/canonical-data-v1.schema.json`, mirrored
 * in `contracts/edi-canonical-v1.md`). This domain checks the ingest payload
 * against that contract structurally, maps only the variables the API's
 * environmental parameter catalogue actually supports, and stores honest,
 * unit-canonicalised observations that the scientific Dataset Builder
 * (`/v1/datasets/assemble`) then consumes — the EDI → Dataset Builder link.
 *
 * Honesty rules carried over from blueprint §17:
 * - provenance travels with the batch (source, product, dataset, retrieval);
 * - EDI `quality_flag` maps explicitly (valid → range-checked, suspect →
 *   WARNING, unchecked → UNREVIEWED unless range findings exist);
 *   `invalid`/`missing` records are rejected, never coerced into data;
 * - only daily records (`temporal_resolution === "P1D"`) are accepted — the
 *   Dataset Builder matches days exactly and this bridge performs no
 *   aggregation, interpolation or inference;
 * - unsupported variables and units are rejected, not invented;
 * - timestamps must already be UTC — no silent timezone conversion.
 */
import { domainContext as D } from "./context.mjs";

export function registerEdiRoutes() {
  const { ACT_CATEGORIES, ACT_TRANSITIONS, AGRI_CATEGORIES, AGRI_PRIORITIES, DEFAULT_ORIGINS, GatewayError, HYDROMA_READINESS_CONTRACT, IRRIGATION_MODEL, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PROVENANCE_BYTES, MAX_UNITS_BYTES, MODEL_MAPPINGS, MODEL_REGISTRY, PART_TRANSITIONS, PORT, RESOURCE_TYPES, ROLE_RANK, RUN_TRANSITIONS, SENSITIVE_KEY, SESSION_COOKIE, TASK_TRANSITIONS, VERSION, WRITE_ROLES, actEvent, actView, allowedOrigins, assembleDataset, assertSafeGatewayUrl, assessView, attemptView, audit, byteLength, canonicalJson, canonicalize, clearedCookie, clientIp, computeReadiness, convertUnit, cookieSecure, cors, createHash, createHttpServer, createRateLimiter, createSession, database, db, destroySession, envObservationView, executeIrrigation, executeModel, fail, findSensitiveKey, hashJson, hashPassword, hashToken, isAllowedOrigin, isEmail, isoDate, json, limited, mapModelInput, membershipOf, membershipView, membershipsOf, newId, now, openDatabase, orgFrom, orgView, parseCookies, parseJson, partView, randomBytes, rate, readJson, readSession, releaseExecutionSlot, requireWrite, route, runGdd, runHargreavesEt0, runView, sessionCookie, slugify, soilObservationView, soilProfileView, stacContract, str, taskEvent, taskView, tryAcquireExecutionSlot, userView, validateEnvRecord, validateIrrigationInput, validateRunContext, verifyPassword } = D;

  /* ---------------------------------------------------------------------------
   * EDI Canonical Data v1 — the structural subset this bridge enforces.
   * Mirrors the JSON schema; the full contract lives in services/edi and is
   * documented for humans in contracts/edi-canonical-v1.md.
   * ------------------------------------------------------------------------- */
  const EDI_CONTRACT_VERSION = "1.0.0";
  const EDI_RECORD_KINDS = new Set(["point_observation", "time_series_record", "gridded_record", "raster_asset", "asset_backed_observation"]);
  const EDI_SOURCE_TYPES = new Set(["ground_station", "satellite", "reanalysis", "model", "derived"]);
  const EDI_HOUR_LABELING = new Set(["hour_beginning", "hour_ending", "unknown"]);
  const EDI_HOUR_STATUS = new Set(["PROVIDER_CONFIRMED", "ASSUMPTION", "NOT_APPLICABLE"]);
  const EDI_TEMPORAL_BASIS = new Set(["instant", "period_mean", "period_sum", "daily_mean", "daily_min", "daily_max", "daily_sum"]);
  const EDI_QUALITY_FLAGS = new Set(["unchecked", "valid", "suspect", "invalid", "missing"]);
  const EDI_CONFIDENCE = new Set(["low", "medium", "high"]);
  const EDI_DURATION = /^P(?!$)(?=\d|T\d)(?:\d+Y)?(?:\d+M)?(?:\d+W)?(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$/u;
  const EDI_SHA32 = /^sha256:[0-9a-f]{32}$/u;
  const EDI_SHA64 = /^sha256:[0-9a-f]{64}$/u;
  const EDI_UTC = /(?:Z|\+00:00)$/u;
  const isDateTime = (value) => typeof value === "string" && value.length > 0 && !Number.isNaN(Date.parse(value));

  // Variables the API environmental catalogue supports today. Blueprint §17:
  // no catalogue parameter, no import — unsupported variables are rejected
  // with an explicit reason, never invented as new parameters.
  const EDI_VARIABLES = new Set([
    "air_temperature",
    "precipitation",
    "relative_humidity",
    "wind_speed",
    "solar_radiation",
    "soil_moisture",
    "soil_temperature",
  ]);
  const MAX_EDI_RECORDS = 500;

  /**
   * Explicit, deterministic unit-alias map: EDI canonical v1 units → the
   * environmental catalogue's unit vocabulary (`env_parameters.allowed_units_json`).
   * The EDI contract and the catalogue spell some units differently — the EDI
   * bridge imports the value unchanged and translates only the UNIT NAME, so
   * EDI-sourced observations become first-class catalogue rows instead of
   * being rejected over spelling. Every alias is value-preserving (1:1 scale:
   * % and percent are both 0–100; m/s and m_per_s are both SI; mm/day ≡ mm
   * because this bridge accepts P1D daily rows only). A unit without an
   * explicit alias keeps the previous behaviour: rejected with
   * `unsupported_unit` — never inferred, never invented.
   */
  const EDI_UNIT_ALIASES = Object.freeze({
    "%": "percent",              // relative_humidity 0–100 scale, value-preserving
    "degC": "degC",
    "K": "K",
    "mm": "mm",
    "mm/day": "mm",              // daily_sum P1D rows only — 1 mm/day ≡ 1 mm
    "m/s": "m_per_s",
    "km/h": "km_per_h",
    "MJ/m2/day": "MJ_per_m2_day",
    "m3/m3": "m3_per_m3",
    "%vol": "percent",           // volume percent 0–100, value-preserving
    "kPa": "kPa",
    "hPa": "hPa",
    "mb": "mb",
  });

  /** Structural contract check; returns [reasonCode, detail] or null. */
  const ediRecordProblem = (record) => {
    if (!record || typeof record !== "object" || Array.isArray(record)) return ["invalid_record", "not an object"];
    for (const key of ["source_id", "source_product", "dataset_id", "dataset_version", "processing_version", "spatial_resolution", "geometry_crs", "timezone", "hour_labeling_evidence"]) {
      if (typeof record[key] !== "string" || record[key].length === 0) return ["missing_field", key];
    }
    if (record.contract_version !== EDI_CONTRACT_VERSION) return ["contract_version", String(record.contract_version ?? "(missing)")];
    if (!EDI_RECORD_KINDS.has(record.record_kind)) return ["record_kind", String(record.record_kind ?? "")];
    if (!EDI_SOURCE_TYPES.has(record.source_type)) return ["source_type", String(record.source_type ?? "")];
    if (!EDI_VARIABLES.has(record.variable)) return ["unsupported_variable", String(record.variable ?? "")];
    if (!EDI_HOUR_LABELING.has(record.hour_labeling)) return ["hour_labeling", String(record.hour_labeling ?? "")];
    if (!EDI_HOUR_STATUS.has(record.hour_labeling_status)) return ["hour_labeling", String(record.hour_labeling_status ?? "")];
    if (!EDI_TEMPORAL_BASIS.has(record.temporal_basis)) return ["temporal_basis", String(record.temporal_basis ?? "")];
    if (!EDI_QUALITY_FLAGS.has(record.quality_flag)) return ["quality_flag", String(record.quality_flag ?? "")];
    if (record.value_encoding === "scalar") {
      if (typeof record.value !== "number" || !Number.isFinite(record.value)) return ["missing_value", "value_encoding=scalar needs a finite number"];
    } else if (record.value_encoding === "missing") {
      return ["missing_value", "value_encoding=missing carries no data"];
    } else if (record.value_encoding === "asset") {
      return ["asset_record", "asset-backed records are served by EDI query, not imported as scalar observations"];
    } else {
      return ["value_encoding", String(record.value_encoding ?? "")];
    }
    if (typeof record.unit !== "string" || record.unit.length === 0) return ["missing_field", "unit"];
    if (!isDateTime(record.timestamp)) return ["timestamp", String(record.timestamp ?? "")];
    if (!EDI_UTC.test(record.timestamp)) return ["non_utc_timestamp", "timestamps must already be UTC (Z or +00:00) — this bridge converts no timezone"];
    if (!isDateTime(record.retrieved_at)) return ["timestamp", "retrieved_at"];
    if (!isDateTime(record.valid_from)) return ["timestamp", "valid_from"];
    if (record.valid_to !== null && record.valid_to !== undefined && !isDateTime(record.valid_to)) return ["timestamp", "valid_to"];
    if (record.stale_since !== null && record.stale_since !== undefined && !isDateTime(record.stale_since)) return ["timestamp", "stale_since"];
    if (typeof record.stale !== "boolean") return ["stale", String(record.stale ?? "")];
    if (record.temporal_resolution !== "P1D") {
      if (typeof record.temporal_resolution !== "string" || !EDI_DURATION.test(record.temporal_resolution)) return ["temporal_resolution", String(record.temporal_resolution ?? "")];
      return ["non_daily_resolution", `${record.temporal_resolution} — the Dataset Builder matches days exactly; no aggregation happens here`];
    }
    if (record.geometry !== null && record.geometry !== undefined) {
      const g = record.geometry;
      if (!g || typeof g !== "object" || Array.isArray(g)) return ["geometry", "not an object"];
      if (g.type === "Point") {
        if (!Array.isArray(g.coordinates) || g.coordinates.length !== 2 || !g.coordinates.every((n) => Number.isFinite(n))) return ["geometry", "Point coordinates"];
      } else if (g.type === "Polygon") {
        if (!Array.isArray(g.coordinates) || g.coordinates.length < 1 || !g.coordinates.every((ring) => Array.isArray(ring) && ring.length >= 4 && ring.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n))))) return ["geometry", "Polygon rings"];
      } else return ["geometry", String(g.type ?? "")];
    }
    for (const key of ["measurement_height_m", "measurement_depth_m", "sensor_elevation_m"]) {
      const value = record[key];
      if (value !== null && value !== undefined && (typeof value !== "number" || !Number.isFinite(value))) return ["invalid_number", key];
      if (key === "measurement_depth_m" && typeof value === "number" && value < 0) return ["invalid_number", "measurement_depth_m must be non-negative"];
    }
    if (record.elevation_datum !== null && record.elevation_datum !== undefined && typeof record.elevation_datum !== "string") return ["elevation_datum", "must be a string or null"];
    if (record.alternate_of !== null && record.alternate_of !== undefined && typeof record.alternate_of !== "string") return ["alternate_of", "must be a string or null"];
    if (record.selection_id !== null && record.selection_id !== undefined && typeof record.selection_id !== "string") return ["selection_id", "must be a string or null"];
    if (!EDI_SHA32.test(String(record.observation_id ?? ""))) return ["observation_id", String(record.observation_id ?? "")];
    const uncertainty = record.uncertainty;
    if (uncertainty !== null && uncertainty !== undefined) {
      if (!uncertainty || typeof uncertainty !== "object" || Array.isArray(uncertainty)) return ["uncertainty", "not an object"];
      if (typeof uncertainty.value !== "number" || !Number.isFinite(uncertainty.value) || uncertainty.value < 0) return ["uncertainty", "value"];
      if (typeof uncertainty.unit !== "string" || uncertainty.unit.length === 0) return ["uncertainty", "unit"];
      if (typeof uncertainty.method !== "string" || uncertainty.method.length === 0) return ["uncertainty", "method"];
      if (!EDI_CONFIDENCE.has(uncertainty.confidence)) return ["uncertainty", "confidence"];
    }
    const provenance = record.provenance;
    if (!provenance || typeof provenance !== "object" || Array.isArray(provenance)) return ["provenance", "missing"];
    for (const key of ["source_url", "raw_file", "adapter_version", "transform_version", "dataset_version"]) {
      if (typeof provenance[key] !== "string" || provenance[key].length === 0) return ["provenance", key];
    }
    if (!EDI_SHA64.test(String(provenance.raw_sha256 ?? ""))) return ["provenance", "raw_sha256"];
    if (!isDateTime(provenance.retrieved_at)) return ["provenance", "retrieved_at"];
    if (!Array.isArray(provenance.processing_history) || provenance.processing_history.some((step) => typeof step !== "string")) return ["provenance", "processing_history"];
    if (!Array.isArray(provenance.upstream_sources) || provenance.upstream_sources.some((step) => typeof step !== "string")) return ["provenance", "upstream_sources"];
    if (record.quality_flag === "invalid" || record.quality_flag === "missing") {
      return ["quality_flag", `${record.quality_flag} records are never imported as data`];
    }
    return null;
  };

  /** Map a validateEnvRecord failure to a stable per-record reason code. */
  const envRecordReason = (message) => {
    const text = String(message);
    if (text.startsWith("unsupported parameter")) return "unsupported_variable";
    if (text.startsWith("unsupported unit") || text.startsWith("cannot convert")) return "unsupported_unit";
    if (text.startsWith("non-finite value")) return "non_finite_value";
    if (text === "observed_at is required") return "timestamp";
    if (text === "depth_mm must be numeric") return "invalid_number";
    return "invalid_record";
  };

  const bump = (map, code) => { map[code] = (map[code] ?? 0) + 1; };

  /* --------------------------- EDI ingest routes --------------------------- */

  route("POST", /^\/v1\/edi\/imports$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    if (!requireWrite(scope.membership)) return fail(res, 403, "forbidden", "Your role cannot import EDI data.");
    const body = await readJson(req);
    if (!Array.isArray(body.records) || body.records.length === 0) {
      return fail(res, 422, "invalid_request", "records is required and must be a non-empty array of EDI canonical records.");
    }
    if (body.records.length > MAX_EDI_RECORDS) {
      return fail(res, 413, "too_many_records", `An EDI import accepts at most ${MAX_EDI_RECORDS} records per call.`);
    }
    const farmId = str(body.farmId, 80) || null;
    const projectId = str(body.projectId, 80) || null;
    const contextError = validateRunContext(db, scope.orgId, farmId, projectId);
    if (contextError) return fail(res, 422, "invalid_context", contextError);

    // Contract check pass. Rejections are explicit and counted per reason; a
    // batch with zero contract-valid records fails outright.
    const reasons = {};
    const valid = [];
    for (const record of body.records) {
      const problem = ediRecordProblem(record);
      if (problem) bump(reasons, problem[0]);
      else valid.push(record);
    }
    if (valid.length === 0) {
      return fail(res, 422, "invalid_payload", "No record in this batch satisfies the EDI canonical contract v1.", { rejectedReasons: reasons });
    }

    // One batch = one dataset snapshot: the dataset-level provenance would lie
    // if records came from different datasets or sources.
    const head = valid[0];
    for (const record of valid) {
      if (record.dataset_id !== head.dataset_id || record.dataset_version !== head.dataset_version || record.source_id !== head.source_id) {
        return fail(res, 422, "mixed_batch", "All records in one EDI import must share the same dataset_id, dataset_version and source_id.");
      }
    }

    const importId = newId("ediimp");
    const envImportId = newId("envimp");
    let imported = 0;
    let duplicates = 0;
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO env_imports (id, org_id, farm_id, project_id, filename, source, status, total, imported_count, rejected_count, duplicate_count, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'edi', 'COMPLETED', 0, 0, 0, 0, ?, ?)")
        .run(envImportId, scope.orgId, farmId, projectId, `${head.dataset_id}@${head.dataset_version}`.slice(0, 200), ctx.user.id, now());
      for (const record of valid) {
        // Unit/range/canonicalisation semantics are shared with every other
        // environmental import path (single source of truth). The EDI unit
        // name is first mapped through the explicit alias table (spelling
        // only — the value passes through unchanged), then validated like
        // every other import path.
        const catalogueUnit = EDI_UNIT_ALIASES[record.unit] ?? record.unit;
        const result = validateEnvRecord(db, scope.orgId, {
          parameter: record.variable,
          unit: catalogueUnit,
          value: record.value,
          observedAt: record.timestamp,
          farmId,
          projectId,
          // validateEnvRecord reads the raw `depth_mm` field (CSV naming);
          // EDI depth is metres, so the deterministic m→mm conversion happens
          // here — no inference, exact ×1000.
          depth_mm: record.measurement_depth_m === null || record.measurement_depth_m === undefined ? undefined : record.measurement_depth_m * 1000,
        }, envImportId);
        if (result.error) {
          bump(reasons, envRecordReason(result.error));
          continue;
        }
        // Explicit EDI quality-flag mapping — never stronger than the record.
        let quality = result.quality;
        const qualityReasons = [...result.reasons];
        if (record.quality_flag === "suspect") {
          quality = "WARNING";
          qualityReasons.unshift("edi quality_flag=suspect");
        } else if (record.quality_flag === "unchecked" && qualityReasons.length === 0) {
          quality = "UNREVIEWED";
        }
        const info = db.prepare("INSERT OR IGNORE INTO env_observations (id, org_id, farm_id, project_id, import_id, parameter, value, unit, canonical_value, canonical_unit, observed_at, depth_mm, source, method, instrument, quality, quality_reasons_json, dedupe_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(newId("env"), scope.orgId, farmId, projectId, envImportId, result.parameter, result.value, result.unit, result.canonicalValue, result.canonicalUnit, result.observedAt, result.depthMm, `edi:${head.source_id}`.slice(0, 40), `edi:${record.source_type}`.slice(0, 40), str(record.source_product, 160), quality, canonicalJson(qualityReasons), result.dedupeKey, now());
        if (info.changes > 0) imported += 1;
        else duplicates += 1;
      }
      // Rejected = everything that did not land as an observation row.
      const rejectedTotal = body.records.length - imported - duplicates;
      db.prepare("UPDATE env_imports SET total = ?, imported_count = ?, rejected_count = ?, duplicate_count = ? WHERE id = ?")
        .run(body.records.length, imported, rejectedTotal, duplicates, envImportId);
      db.prepare("INSERT INTO edi_imports (id, org_id, env_import_id, contract_version, dataset_id, dataset_version, source_id, source_product, source_type, total, imported_count, rejected_count, duplicate_count, rejected_reasons, provenance, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(importId, scope.orgId, envImportId, EDI_CONTRACT_VERSION, head.dataset_id, head.dataset_version, head.source_id, head.source_product, head.source_type, body.records.length, imported, rejectedTotal, duplicates, canonicalJson(reasons), canonicalJson({ ...head.provenance, uncertaintyExample: head.uncertainty ?? null }), ctx.user.id, now());
      audit(db, { orgId: scope.orgId, actorId: ctx.user.id, action: "edi.import", entity: "edi_imports", entityId: importId, detail: { dataset: `${head.dataset_id}@${head.dataset_version}`, source: head.source_id, imported, rejected: rejectedTotal, duplicates } });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 201, {
      import: { id: importId, envImportId, contractVersion: EDI_CONTRACT_VERSION, datasetId: head.dataset_id, datasetVersion: head.dataset_version, sourceId: head.source_id, total: body.records.length, imported, rejected: body.records.length - imported - duplicates, duplicates, rejectedReasons: reasons },
    });
  }, { auth: true });

  route("GET", /^\/v1\/edi\/imports$/u, async (req, res, ctx) => {
    const scope = orgFrom(ctx, new URL(req.url, "http://localhost"));
    if (scope.error) return fail(res, ...scope.error);
    const rows = db.prepare("SELECT * FROM edi_imports WHERE org_id = ? ORDER BY created_at DESC LIMIT 100").all(scope.orgId);
    return json(res, 200, {
      items: rows.map((r) => ({
        id: r.id,
        envImportId: r.env_import_id,
        contractVersion: r.contract_version,
        datasetId: r.dataset_id,
        datasetVersion: r.dataset_version,
        sourceId: r.source_id,
        sourceProduct: r.source_product,
        sourceType: r.source_type,
        total: r.total,
        imported: r.imported_count,
        rejected: r.rejected_count,
        duplicates: r.duplicate_count,
        rejectedReasons: JSON.parse(r.rejected_reasons ?? "{}"),
        provenance: JSON.parse(r.provenance ?? "{}"),
        createdAt: r.created_at,
      })),
      total: rows.length,
    });
  }, { auth: true });
}
