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
