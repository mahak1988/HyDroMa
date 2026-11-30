/**
 * Owner real-data bootstrap for the Eco Nojin API (owner directive 2026-12-01).
 *
 * Registers the REAL tenant of this deployment — کشت و صنعت دشت امید نارون
 * (Dasht-e Omid Naroon Agro-Industry) — as a first-class organization with its
 * real territory record, so Territory Registry and MRV rows created from here
 * belong to the real owner instead of demo/test data. This closes the
 * "owner action" left open by ADR-0014 (§Non-goals: "registering the first
 * real territory/indicator for کشت و صنعت دشت امید نارون remains an owner
 * action") under the owner's explicit instruction.
 *
 * Honesty rules preserved (master blueprint §3.2, §53 principles 6–7):
 * - ONLY owner-supplied facts are written: the organization identity and the
 *   estate territory identity. Geometry, resources, climate and activity
 *   values that the owner has not supplied yet are recorded as explicit
 *   "unknown" / "awaiting_owner_survey_data" — never invented.
 * - NO MRV indicator, baseline, evidence, plan or report is fabricated here:
 *   measured values must come from the owner (register them through the MRV
 *   workspace at /platform/mrv or POST /v1/mrv/*). Nothing in this script
 *   claims scientific validation or any carbon/financial value.
 * - Demo/user data is untouched; the script is additive and idempotent:
 *   re-running it is a no-op, and an already-edited territory is never
 *   overwritten (create-if-missing only).
 *
 * Credentials are read from the environment only and are never printed,
 * logged or stored in code:
 *   NOJIN_OWNER_EMAIL      owner account email (required)
 *   NOJIN_OWNER_PASSWORD   owner account password (required, >= 10 chars,
 *                          used only when the account does not exist yet)
 *   NOJIN_OWNER_NAME       display name (optional; defaults to the email
 *                          local part, same convention as member invites)
 *   NOJIN_DB               database file (optional; default databases/api/nojin.db)
 *
 * Run: npm run seed:owner -w @eco-nojin/api   (or node services/api/scripts/seed-owner.mjs)
 */
import { pathToFileURL } from "node:url";
import { audit, database, newId, now } from "../src/db.mjs";
import { hashPassword } from "../src/auth.mjs";

/** The real owner organization (master blueprint §36 organization profile). */
export const OWNER_ORG = Object.freeze({
  name: "کشت و صنعت دشت امید نارون",
  slug: "dasht-omid-naroon",
  country: "IR",
  kind: "business",
});

/** The real estate territory registered for the owner (blueprint §8.2/§8.3). */
export const OWNER_TERRITORY = Object.freeze({
  code: "DON-ESTATE",
  name: "املاک کشت و صنعت دشت امید نارون",
  type: "farm",
});

/** Provenance of this import (blueprint §3.2 — every record states its source). */
export const OWNER_DIRECTIVE = Object.freeze({
  source: "owner_directive_2026-12-01",
  channel: "owner message to the development agent (Eco Nojin resident-agent session)",
  quote:
    "وارد کردن داده‌های واقعی مالک (کشت و صنعت دشت امید نارون) تا رکوردهای MRV/سرزمین واقعی شوند.",
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function ownerTerritoryData(recordedAt) {
  return {
    data_kind: "owner_real",
    ownership: {
      owner: OWNER_ORG.name,
      record: OWNER_TERRITORY.name,
    },
    geography: {
      geometry_status: "awaiting_owner_survey_data",
      note_fa: "هندسه و مختصات تا تأمین نقشه یا مدارک مالک عمداً ثبت نشده است؛ هیچ مختصاتی حدس زده نمی‌شود.",
      note_en: "Geometry/coordinates are intentionally unset until the owner supplies survey data; nothing is guessed.",
    },
    resources: { water: "unknown", soil: "unknown", vegetation: "unknown" },
    climate: "unknown",
    activity: { kind: "agro_industry", detail: "unknown" },
    economy: "unknown",
    monitoring: {
      mrv:
        "ready — real indicators/evidence are registered by the owner via /platform/mrv or POST /v1/mrv/* (ADR-0014 chain)",
    },
    provenance: {
      source: OWNER_DIRECTIVE.source,
      channel: OWNER_DIRECTIVE.channel,
      directive_quote: OWNER_DIRECTIVE.quote,
      recorded_at: recordedAt,
      blueprint_refs: ["§8 Territory Registry", "§3.2 data/measurement separation", "§53 principles 6-7"],
    },
  };
}

/**
 * Seed the real owner organization + estate territory into `db`.
 * Throws (with `.code`) on invalid input or an identity conflict; returns a
 * secret-free summary of what was created or already present.
 */
export function seedOwnerDatabase(db, { email, password, ownerName } = {}) {
  const problems = [];
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) problems.push("NOJIN_OWNER_EMAIL must be a valid email address");
  const cleanPassword = String(password ?? "");
  if (cleanPassword.length < 10) problems.push("NOJIN_OWNER_PASSWORD must be at least 10 characters");
  if (problems.length > 0) {
    const error = new Error(`owner seed refused: ${problems.join("; ")}`);
    error.code = "OWNER_SEED_INVALID_INPUT";
    throw error;
  }

  const at = now();
  const created = { org: false, owner: false, membership: false, territory: false };
  const audited = [];

  /* 1 — owner account. Password is used only for initial creation; an
     existing account is never overwritten (re-running with a different
     password cannot lock the owner out of their account). */
  let user = db.prepare("SELECT * FROM users WHERE email = ?").get(cleanEmail);
  if (!user) {
    const userId = newId("usr");
    const displayName = String(ownerName ?? "").trim() || cleanEmail.split("@")[0];
    db.prepare("INSERT INTO users (id, email, name, password_hash, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)").run(
      userId, cleanEmail, displayName, hashPassword(cleanPassword), at,
    );
    user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    created.owner = true;
    audit(db, { actorId: userId, action: "owner.seed.owner_account", entity: "user", entityId: userId });
    audited.push("owner.seed.owner_account");
  }

  /* 2 — the real organization. A slug collision with a different name is a
     conflict, not something to silently rename. */
  let org = db.prepare("SELECT * FROM organizations WHERE slug = ?").get(OWNER_ORG.slug);
  if (!org) {
    const orgId = newId("org");
    db.prepare("INSERT INTO organizations (id, name, slug, country, kind, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)").run(
      orgId, OWNER_ORG.name, OWNER_ORG.slug, OWNER_ORG.country, OWNER_ORG.kind, at,
    );
    org = db.prepare("SELECT * FROM organizations WHERE id = ?").get(orgId);
    created.org = true;
    audit(db, {
      orgId, actorId: user.id, action: "owner.seed.organization", entity: "organization", entityId: orgId,
      detail: { slug: OWNER_ORG.slug, kind: OWNER_ORG.kind, data_kind: "owner_real", source: OWNER_DIRECTIVE.source },
    });
    audited.push("owner.seed.organization");
  } else if (org.name !== OWNER_ORG.name) {
    const error = new Error(
      `owner seed refused: an organization with slug "${OWNER_ORG.slug}" already exists with a different name ("${org.name}")`,
    );
    error.code = "OWNER_SEED_ORG_CONFLICT";
    throw error;
  }

  /* 3 — ownership membership (role owner). */
  let membership = db.prepare("SELECT * FROM memberships WHERE org_id = ? AND user_id = ?").get(org.id, user.id);
  if (!membership) {
    const memId = newId("mem");
    db.prepare("INSERT INTO memberships (id, org_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'owner', 'active', ?)").run(
      memId, org.id, user.id, at,
    );
    membership = db.prepare("SELECT * FROM memberships WHERE id = ?").get(memId);
    created.membership = true;
    audit(db, { orgId: org.id, actorId: user.id, action: "owner.seed.membership", entity: "membership", entityId: memId, detail: { role: "owner" } });
    audited.push("owner.seed.membership");
  } else if (membership.role !== "owner" || membership.status !== "active") {
    db.prepare("UPDATE memberships SET role = 'owner', status = 'active' WHERE id = ?").run(membership.id);
    audit(db, {
      orgId: org.id, actorId: user.id, action: "owner.seed.membership", entity: "membership", entityId: membership.id,
      detail: { from: membership.role, to: "owner" },
    });
    audited.push("owner.seed.membership");
  }

  /* 4 — the real estate territory. Create-if-missing only: edits made by the
     owner through the platform are never clobbered by a re-run. */
  let territory = db.prepare("SELECT * FROM territories WHERE org_id = ? AND code = ?").get(org.id, OWNER_TERRITORY.code);
  if (!territory) {
    const terId = newId("ter");
    const data = ownerTerritoryData(at);
    db.prepare(
      "INSERT INTO territories (id, org_id, code, name, type, parent_id, geom, status, data, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'active', ?, ?, ?, ?)",
    ).run(terId, org.id, OWNER_TERRITORY.code, OWNER_TERRITORY.name, OWNER_TERRITORY.type, JSON.stringify(data), user.id, at, at);
    territory = db.prepare("SELECT * FROM territories WHERE id = ?").get(terId);
    created.territory = true;
    audit(db, {
      orgId: org.id, actorId: user.id, action: "owner.seed.territory", entity: "territories", entityId: terId,
      detail: { code: OWNER_TERRITORY.code, type: OWNER_TERRITORY.type, data_kind: "owner_real", geometry: "awaiting_owner_survey_data" },
    });
    audited.push("owner.seed.territory");
  }

  audit(db, {
    orgId: org.id, actorId: user.id, action: "owner.seed.run", entity: "organization", entityId: org.id,
    detail: { created, source: OWNER_DIRECTIVE.source },
  });

  return {
    org: { id: org.id, name: org.name, slug: org.slug, kind: org.kind, created: created.org },
    owner: { id: user.id, email: cleanEmail, name: user.name, created: created.owner, passwordSet: created.owner },
    membership: { id: membership.id, role: membership.role, created: created.membership },
    territory: { id: territory.id, code: territory.code, name: territory.name, type: territory.type, created: created.territory },
    audited,
  };
}

/** CLI entry point — never prints credentials. */
function main() {
  const email = process.env.NOJIN_OWNER_EMAIL;
  const password = process.env.NOJIN_OWNER_PASSWORD;
  const ownerName = process.env.NOJIN_OWNER_NAME;
  let summary;
  try {
    summary = seedOwnerDatabase(database(), { email, password, ownerName });
  } catch (error) {
    console.error(`seed-owner failed: ${error.message}`);
    console.error("Set NOJIN_OWNER_EMAIL and NOJIN_OWNER_PASSWORD (min 10 chars) and re-run.");
    process.exit(1);
  }
  console.log("owner real-data seed complete (data_kind: owner_real)");
  console.log(`  organization : ${summary.org.name} (${summary.org.slug}) — ${summary.org.created ? "created" : "already present"}`);
  console.log(`  owner account: ${summary.owner.email} — ${summary.owner.created ? "created (password set from NOJIN_OWNER_PASSWORD)" : "already present (password untouched)"}`);
  console.log(`  membership   : role ${summary.membership.role} — ${summary.membership.created ? "created" : "already present"}`);
  console.log(`  territory    : ${summary.territory.code} "${summary.territory.name}" (${summary.territory.type}) — ${summary.territory.created ? "created; geometry awaiting owner survey data" : "already present (untouched)"}`);
  console.log("");
  console.log("next steps for the owner (MRV records become real when measured values are registered):");
  console.log("  1. log in at the platform and open /platform/mrv");
  console.log("  2. register real indicators (unit, method, source, measurement period)");
  console.log("  3. register the baseline for DON-ESTATE and collect evidence");
  console.log("  4. supply the estate geometry (PATCH /v1/territories/" + summary.territory.id + ") when survey data is available");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
