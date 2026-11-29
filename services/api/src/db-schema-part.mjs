/**
 * Eco Nojin API — database.
 *
 * Uses the SQLite engine built into Node (`node:sqlite`), so the service has no
 * runtime dependency at all. Every table that holds tenant data carries
 * `org_id`; the API layer always filters by the caller's membership.
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DEFAULT_DB = resolve(process.cwd(), "databases", "api", "nojin.db");

// Authoritative DDL for scientific runs (Phase 3.83). Used by both SCHEMA (new
// databases) and MIGRATIONS (existing databases) so the two cannot drift.
const HYDROMA_RUNS_SCHEMA = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hydroma_runs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  run_key TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED'
    CHECK (status IN ('QUEUED','RUNNING','COMPLETED','FAILED','CANCELLED')),
  farm_id TEXT,
  crop_cycle_id TEXT,
  project_id TEXT,
  soil_profile_id TEXT,
  soil_profile_version INTEGER,
  dataset_id TEXT,
  dataset_revision INTEGER,
  snapshot_json TEXT,
  snapshot_fingerprint TEXT,
  input_json TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  parameter_hash TEXT NOT NULL,
  output_json TEXT,
  result_summary TEXT,
  provenance_json TEXT,
  units_json TEXT,
  software_maturity TEXT,
  scientific_status TEXT,
  error TEXT,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  correlation_id TEXT,
  engine_run_id TEXT,
  reconciliation_required INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  UNIQUE (org_id, run_key)
);

CREATE INDEX IF NOT EXISTS idx_hydroma_runs_org_status ON hydroma_runs(org_id, status);
CREATE INDEX IF NOT EXISTS idx_hydroma_runs_org_farm ON hydroma_runs(org_id, farm_id, created_at);
CREATE INDEX IF NOT EXISTS idx_hydroma_runs_org_model ON hydroma_runs(org_id, model_id, model_version);

CREATE TABLE IF NOT EXISTS soil_profiles (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id TEXT,
  project_id TEXT,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  layers_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user_entered'
    CHECK (source IN ('measured','user_entered','estimated','imported','derived')),
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, name)
);

CREATE INDEX IF NOT EXISTS idx_soil_profiles_org_farm ON soil_profiles(org_id, farm_id);

CREATE TABLE IF NOT EXISTS soil_profile_versions (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES soil_profiles(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  layers_json TEXT NOT NULL,
  source TEXT NOT NULL,
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (profile_id, version)
);

CREATE TABLE IF NOT EXISTS soil_observations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id TEXT,
  project_id TEXT,
  profile_id TEXT,
  observed_at TEXT NOT NULL,
  depth_mm REAL,
  parameter TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  source TEXT NOT NULL
    CHECK (source IN ('field_measurement','lab_measurement','user_entered','imported','estimated','derived')),
  method TEXT,
  instrument TEXT,
  quality TEXT,
  notes TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_soil_observations_org_farm ON soil_observations(org_id, farm_id, observed_at);
CREATE INDEX IF NOT EXISTS idx_soil_observations_profile ON soil_observations(profile_id, parameter);

-- Phase 3.95 — environmental data foundation (parameter catalogue, observations, imports).
CREATE TABLE IF NOT EXISTS env_parameters (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  dimension TEXT NOT NULL,
  canonical_unit TEXT NOT NULL,
  data_type TEXT NOT NULL DEFAULT 'number',
  allowed_units_json TEXT NOT NULL DEFAULT '[]',
  min_value REAL,
  max_value REAL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS env_imports (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id TEXT,
  project_id TEXT,
  filename TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  total INTEGER NOT NULL,
  imported_count INTEGER NOT NULL,
  rejected_count INTEGER NOT NULL,
  duplicate_count INTEGER NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS env_observations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id TEXT,
  project_id TEXT,
  import_id TEXT REFERENCES env_imports(id) ON DELETE SET NULL,
  parameter TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  canonical_value REAL NOT NULL,
  canonical_unit TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  depth_mm REAL,
  source TEXT NOT NULL,
  method TEXT,
  instrument TEXT,
  quality TEXT NOT NULL DEFAULT 'UNREVIEWED',
  quality_reasons_json TEXT NOT NULL DEFAULT '[]',
  dedupe_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (org_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_env_observations_org_farm ON env_observations(org_id, farm_id, observed_at);
CREATE INDEX IF NOT EXISTS idx_env_observations_param ON env_observations(org_id, parameter, observed_at);

CREATE TABLE IF NOT EXISTS scientific_datasets (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id TEXT,
  project_id TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  parameters_json TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  readiness TEXT NOT NULL,
  coverage REAL NOT NULL,
  current_revision INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scientific_datasets_org ON scientific_datasets(org_id, created_at);

CREATE TABLE IF NOT EXISTS dataset_revisions (
  id TEXT PRIMARY KEY,
  dataset_id TEXT NOT NULL REFERENCES scientific_datasets(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  readiness TEXT NOT NULL,
  coverage REAL NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (dataset_id, revision)
);

CREATE INDEX IF NOT EXISTS idx_dataset_revisions_dataset ON dataset_revisions(dataset_id, revision);

CREATE TRIGGER IF NOT EXISTS trg_dataset_revisions_no_update
BEFORE UPDATE ON dataset_revisions
BEGIN
  SELECT RAISE(ABORT, 'dataset_revisions are immutable');
END;

CREATE TRIGGER IF NOT EXISTS trg_dataset_revisions_no_delete
BEFORE DELETE ON dataset_revisions
BEGIN
  SELECT RAISE(ABORT, 'dataset_revisions cannot be deleted');
END;

CREATE TABLE IF NOT EXISTS hydroma_execution_attempts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES hydroma_runs(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attempt INTEGER NOT NULL,
  status TEXT NOT NULL,
  model_id TEXT,
  model_version TEXT,
  input_json TEXT,
  input_fingerprint TEXT,
  input_source TEXT,
  manifest_json TEXT,
  manifest_fingerprint TEXT,
  output_json TEXT,
  output_fingerprint TEXT,
  error TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  UNIQUE (run_id, attempt)
);

CREATE INDEX IF NOT EXISTS idx_hydroma_attempts_run ON hydroma_execution_attempts(run_id, attempt);

CREATE TRIGGER IF NOT EXISTS trg_hydroma_attempts_terminal_immutable
BEFORE UPDATE ON hydroma_execution_attempts
WHEN OLD.status IN ('SUCCEEDED','FAILED')
BEGIN
  SELECT RAISE(ABORT, 'terminal execution attempts are immutable');
END;

INSERT OR IGNORE INTO env_parameters (code, name, category, dimension, canonical_unit, allowed_units_json, min_value, max_value) VALUES
  ('soil_moisture', 'Soil moisture', 'soil', 'fraction', 'm3_per_m3', '["m3_per_m3","percent"]', 0, 1),
  ('soil_temperature', 'Soil temperature', 'soil', 'temperature', 'degC', '["degC","degF","K"]', -50, 80),
  ('precipitation', 'Precipitation', 'meteorology', 'length', 'mm', '["mm","in"]', 0, 500),
  ('air_temperature', 'Air temperature', 'meteorology', 'temperature', 'degC', '["degC","degF","K"]', -80, 60),
  ('relative_humidity', 'Relative humidity', 'meteorology', 'fraction', 'percent', '["percent","fraction"]', 0, 100),
  ('wind_speed', 'Wind speed', 'meteorology', 'speed', 'm_per_s', '["m_per_s","km_per_h"]', 0, 120),
  ('solar_radiation', 'Solar radiation', 'meteorology', 'energy_per_area', 'MJ_per_m2_day', '["MJ_per_m2_day"]', 0, 50);
`;