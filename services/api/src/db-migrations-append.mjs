
// Versioned, additive, forward-only migrations. Each migration runs once inside a
// transaction and is recorded in `schema_migrations`; already-applied versions are
// never re-applied. Statements are idempotent (IF NOT EXISTS) so a partially
// upgraded database is safe to reopen.
export const MIGRATIONS = [
  {
    version: 1,
    name: "hydroma_runs",
    statements: [HYDROMA_RUNS_SCHEMA],
  },
  {
    version: 2,
    name: "hydroma_runs_execution_integrity",
    statements: [
      "ALTER TABLE hydroma_runs ADD COLUMN engine_run_id TEXT",
      "ALTER TABLE hydroma_runs ADD COLUMN reconciliation_required INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE hydroma_runs ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0",
    ],
  },
  {
    version: 3,
    name: "hydroma_runs_project_context",
    statements: [
      "ALTER TABLE hydroma_runs ADD COLUMN project_id TEXT",
      "CREATE INDEX IF NOT EXISTS idx_hydroma_runs_org_project ON hydroma_runs(org_id, project_id, created_at)",
    ],
  },
  {
    version: 4,
    name: "soil_profiles",
    statements: [
      `CREATE TABLE IF NOT EXISTS soil_profiles (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        farm_id TEXT,
        project_id TEXT,
        name TEXT NOT NULL,
        layers_json TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'user_entered'
          CHECK (source IN ('measured','user_entered','estimated','imported','derived')),
        notes TEXT,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (org_id, name)
      )`,
      "CREATE INDEX IF NOT EXISTS idx_soil_profiles_org_farm ON soil_profiles(org_id, farm_id)",
      "ALTER TABLE hydroma_runs ADD COLUMN soil_profile_id TEXT",
    ],
  },
  {
    version: 5,
    name: "soil_versioning_observations",
    statements: [
      "ALTER TABLE soil_profiles ADD COLUMN version INTEGER NOT NULL DEFAULT 1",
      `CREATE TABLE IF NOT EXISTS soil_profile_versions (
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
      )`,
      `CREATE TABLE IF NOT EXISTS soil_observations (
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
      )`,
      "CREATE INDEX IF NOT EXISTS idx_soil_observations_org_farm ON soil_observations(org_id, farm_id, observed_at)",
      "CREATE INDEX IF NOT EXISTS idx_soil_observations_profile ON soil_observations(profile_id, parameter)",
      "ALTER TABLE hydroma_runs ADD COLUMN soil_profile_version INTEGER",
    ],
  },
  {
    version: 6,
    name: "environmental_data_foundation",
    statements: [
      `CREATE TABLE IF NOT EXISTS env_parameters (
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
      )`,
      `CREATE TABLE IF NOT EXISTS env_imports (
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
      )`,
      `CREATE TABLE IF NOT EXISTS env_observations (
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
      )`,
      "CREATE INDEX IF NOT EXISTS idx_env_observations_org_farm ON env_observations(org_id, farm_id, observed_at)",
      "CREATE INDEX IF NOT EXISTS idx_env_observations_param ON env_observations(org_id, parameter, observed_at)",
      `INSERT OR IGNORE INTO env_parameters (code, name, category, dimension, canonical_unit, allowed_units_json, min_value, max_value) VALUES
        ('soil_moisture', 'Soil moisture', 'soil', 'fraction', 'm3_per_m3', '["m3_per_m3","percent"]', 0, 1),
        ('soil_temperature', 'Soil temperature', 'soil', 'temperature', 'degC', '["degC","degF","K"]', -50, 80),
        ('precipitation', 'Precipitation', 'meteorology', 'length', 'mm', '["mm","in"]', 0, 500),
        ('air_temperature', 'Air temperature', 'meteorology', 'temperature', 'degC', '["degC","degF","K"]', -80, 60),
        ('relative_humidity', 'Relative humidity', 'meteorology', 'fraction', 'percent', '["percent","fraction"]', 0, 100),
        ('wind_speed', 'Wind speed', 'meteorology', 'speed', 'm_per_s', '["m_per_s","km_per_h"]', 0, 120),
        ('solar_radiation', 'Solar radiation', 'meteorology', 'energy_per_area', 'MJ_per_m2_day', '["MJ_per_m2_day"]', 0, 50)`,
    ],
  },
  {
    version: 7,
    name: "scientific_datasets",
    statements: [
      `CREATE TABLE IF NOT EXISTS scientific_datasets (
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
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_scientific_datasets_org ON scientific_datasets(org_id, created_at)",
      "ALTER TABLE hydroma_runs ADD COLUMN dataset_id TEXT",
    ],
  },
  {
    version: 8,
    name: "run_dataset_snapshot",
    statements: [
      "ALTER TABLE hydroma_runs ADD COLUMN snapshot_json TEXT",
      "ALTER TABLE hydroma_runs ADD COLUMN snapshot_fingerprint TEXT",
      "CREATE INDEX IF NOT EXISTS idx_hydroma_runs_dataset ON hydroma_runs(org_id, dataset_id)",
    ],
  },
  {
    version: 9,
    name: "dataset_revisions",
    statements: [
      "ALTER TABLE scientific_datasets ADD COLUMN current_revision INTEGER NOT NULL DEFAULT 1",
      "ALTER TABLE scientific_datasets ADD COLUMN updated_at TEXT",
      "ALTER TABLE hydroma_runs ADD COLUMN dataset_revision INTEGER",
      `CREATE TABLE IF NOT EXISTS dataset_revisions (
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
      )`,
      "CREATE INDEX IF NOT EXISTS idx_dataset_revisions_dataset ON dataset_revisions(dataset_id, revision)",
      `CREATE TRIGGER IF NOT EXISTS trg_dataset_revisions_no_update
       BEFORE UPDATE ON dataset_revisions
       BEGIN SELECT RAISE(ABORT, 'dataset_revisions are immutable'); END`,
      `CREATE TRIGGER IF NOT EXISTS trg_dataset_revisions_no_delete
       BEFORE DELETE ON dataset_revisions
       BEGIN SELECT RAISE(ABORT, 'dataset_revisions cannot be deleted'); END`,
      `INSERT OR IGNORE INTO dataset_revisions (id, dataset_id, org_id, revision, payload_json, readiness, coverage, created_by, created_at)
       SELECT id || ':r1', id, org_id, 1, payload_json, readiness, coverage, created_by, created_at FROM scientific_datasets`,
    ],
  },
  {
    version: 10,
    name: "hydroma_execution_attempts",
    statements: [
      `CREATE TABLE IF NOT EXISTS hydroma_execution_attempts (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL REFERENCES hydroma_runs(id) ON DELETE CASCADE,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        attempt INTEGER NOT NULL,
        status TEXT NOT NULL,
        manifest_json TEXT,
        manifest_fingerprint TEXT,
        output_json TEXT,
        output_fingerprint TEXT,
        error TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        UNIQUE (run_id, attempt)
      )`,
      "CREATE INDEX IF NOT EXISTS idx_hydroma_attempts_run ON hydroma_execution_attempts(run_id, attempt)",
    ],
  },
  {
    version: 11,
    name: "execution_input_integrity",
    statements: [
      "ALTER TABLE hydroma_execution_attempts ADD COLUMN model_id TEXT",
      "ALTER TABLE hydroma_execution_attempts ADD COLUMN model_version TEXT",
      "ALTER TABLE hydroma_execution_attempts ADD COLUMN input_json TEXT",
      "ALTER TABLE hydroma_execution_attempts ADD COLUMN input_fingerprint TEXT",
      "ALTER TABLE hydroma_execution_attempts ADD COLUMN input_source TEXT",
      `CREATE TRIGGER IF NOT EXISTS trg_hydroma_attempts_terminal_immutable
       BEFORE UPDATE ON hydroma_execution_attempts
       WHEN OLD.status IN ('SUCCEEDED','FAILED')
       BEGIN SELECT RAISE(ABORT, 'terminal execution attempts are immutable'); END`,
    ],
  },
  {
    version: 12,
    name: "mrv_and_territories",
    statements: [
      `CREATE TABLE IF NOT EXISTS mrv_baselines (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id TEXT,
  territory_id TEXT,
  title TEXT NOT NULL,
  as_of TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'registered',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
      `CREATE TABLE IF NOT EXISTS mrv_indicators (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  method TEXT NOT NULL,
  source TEXT NOT NULL,
  measurement_period TEXT NOT NULL,
  limits TEXT,
  status TEXT NOT NULL DEFAULT 'defined',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, code)
)`,
      `CREATE TABLE IF NOT EXISTS mrv_monitoring_plans (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  indicator_id TEXT NOT NULL REFERENCES mrv_indicators(id) ON DELETE CASCADE,
  baseline_id TEXT,
  project_id TEXT,
  frequency TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
      `CREATE TABLE IF NOT EXISTS mrv_evidence (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  indicator_id TEXT NOT NULL REFERENCES mrv_indicators(id) ON DELETE CASCADE,
  plan_id TEXT REFERENCES mrv_monitoring_plans(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  source_ref TEXT,
  collected_at TEXT NOT NULL,
  location TEXT,
  quality TEXT,
  provenance TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
)`,
      `CREATE TABLE IF NOT EXISTS mrv_reports (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id TEXT,
  title TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  summary TEXT,
  entries TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  issued_at TEXT,
  issued_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
      `CREATE TABLE IF NOT EXISTS mrv_verifications (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL REFERENCES mrv_reports(id) ON DELETE CASCADE,
  verdict TEXT NOT NULL,
  notes TEXT,
  reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
)`,
      `CREATE TABLE IF NOT EXISTS territories (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  parent_id TEXT REFERENCES territories(id) ON DELETE SET NULL,
  geom TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  data TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, code)
)`,
      "CREATE INDEX IF NOT EXISTS idx_mrv_baselines_org_project ON mrv_baselines(org_id, project_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_baselines_org_territory ON mrv_baselines(org_id, territory_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_indicators_org ON mrv_indicators(org_id, status)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_plans_org_indicator ON mrv_monitoring_plans(org_id, indicator_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_plans_org_project ON mrv_monitoring_plans(org_id, project_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_evidence_org_indicator ON mrv_evidence(org_id, indicator_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_evidence_org_plan ON mrv_evidence(org_id, plan_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_reports_org_project ON mrv_reports(org_id, project_id)",
      "CREATE INDEX IF NOT EXISTS idx_mrv_verifications_org_report ON mrv_verifications(org_id, report_id)",
      "CREATE INDEX IF NOT EXISTS idx_territories_org_type ON territories(org_id, type)",
      "CREATE INDEX IF NOT EXISTS idx_territories_org_parent ON territories(org_id, parent_id)",
    ],
  },
];

export function runMigrations(db, migrations = MIGRATIONS) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  // Best-effort repair for databases created before the column existed. New
  // databases already declare it in SCHEMA, so the duplicate is ignored.
  try {
    db.exec("ALTER TABLE challenges ADD COLUMN eligible_roles TEXT");
  } catch (error) {
    // Ignore "already present" and "table not created yet" (fresh/minimal DBs).
    if (!/duplicate column|no such table/i.test(String(error?.message))) throw error;
  }
  const applied = new Set(db.prepare("SELECT version FROM schema_migrations").all().map((row) => row.version));
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    db.exec("BEGIN");
    try {
      for (const statement of migration.statements) {
        try {
          db.exec(statement);
        } catch (error) {
          // Additive migrations may already be present in a fresh SCHEMA database.
          if (!/duplicate column/i.test(String(error?.message))) throw error;
        }
      }
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(migration.version, now());
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

let instance = null;

export function openDatabase(file = process.env.NOJIN_DB ?? DEFAULT_DB) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  runMigrations(db);
  return db;
}

/** Process-wide connection (the server and the seed script share it). */
export function database() {
  if (!instance) instance = openDatabase();
  return instance;
}

export const now = () => new Date().toISOString();

export function newId(prefix) {
  return `${prefix}_${globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
}

export function audit(db, entry) {
  db.prepare("INSERT INTO audit (org_id, actor_id, action, entity, entity_id, at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    entry.orgId ?? null,
    entry.actorId ?? null,
    entry.action,
    entry.entity ?? null,
    entry.entityId ?? null,
    now(),
    entry.detail ? JSON.stringify(entry.detail) : null,
  );
}
