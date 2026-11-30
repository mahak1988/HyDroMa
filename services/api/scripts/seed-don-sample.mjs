/**
 * DON-ESTATE sample restoration project seed (owner directive 2026-12-02).
 *
 * Registers ONE sample restoration project ("ثبت پروژه احیایی نمونه روی
 * DON-ESTATE") on the real estate territory `DON-ESTATE` of the real owner
 * organization کشت و صنعت دشت امید نارون, so the ADR-0014 restoration
 * workflow (Territory → Baseline → Project → Activities → Tasks →
 * Observations → Indicators → Monitoring → Evaluation) becomes exercisable
 * on the real tenant without waiting for the owner's field survey.
 *
 * Honesty rules preserved (master blueprint §3.2, §53 principles 6–7):
 * - The project record is clearly labeled `data_kind: "sample"` — real,
 *   sample, synthetic and mock data are never mixed; the record states its
 *   owner-directive provenance and that it is a sample, not a real measured
 *   project.
 * - NO measured value is invented: `areaHa` stays null, geometry stays
 *   "awaiting_owner_survey_data", and NO MRV indicator, baseline, evidence,
 *   plan or report row is created. The ADR-0014 gates therefore stay CLOSED
 *   on purpose: `planned → active` will answer `baseline_required` until the
 *   owner registers a real baseline, and `→ completed` will answer
 *   `evaluation_report_required` until an issued MRV report exists.
 * - Demo/user data is untouched; the script is additive and idempotent:
 *   re-running is a no-op, an edited project is never overwritten.
 *
 * Prerequisite: the real tenant must exist first (run seed-owner.mjs).
 * Requires NO credentials — it only attaches a resource to rows that
 * seed-owner.mjs already created.
 *
 * Run: npm run seed:don-sample -w @eco-nojin/api  (or node services/api/scripts/seed-don-sample.mjs)
 */
import { pathToFileURL } from "node:url";
import { audit, database, newId, now } from "../src/db.mjs";
import { OWNER_ORG, OWNER_TERRITORY } from "./seed-owner.mjs";

/** The sample restoration project attached to the real estate territory. */
export const DON_SAMPLE_PROJECT = Object.freeze({
  sampleCode: "DON-RESTORE-SAMPLE-001",
  name: "پروژه نمونه احیای پوشش گیاهی و بادشکن DON-ESTATE",
  nameEn: "DON-ESTATE sample vegetation-restoration & windbreak project",
  description:
    "نمونهٔ قابل‌اجرای زنجیره احیا (ADR-0014) روی قلمرو واقعی DON-ESTATE؛ همهٔ مقادیر اندازه‌گیری ناشناخته می‌مانند تا مالک ثبت کند.",
  descriptionEn:
    "A runnable sample of the ADR-0014 restoration chain on the real DON-ESTATE territory; every measured value stays unknown until the owner registers it.",
});

/** Provenance of this import (blueprint §3.2 — every record states its source). */
export const SAMPLE_DIRECTIVE = Object.freeze({
  source: "owner_directive_2026-12-02",
  channel: "owner message to the development agent (Eco Nojin resident-agent session)",
  quote:
    "موج بعدی را (مثلاً اتصال EDI به منبع واقعی یا ثبت پروژه احیایی نمونه روی DON-ESTATE) …",
});

/**
 * Seed the sample restoration project into `db`. Throws (with `.code`) when
 * the prerequisite real tenant is missing; returns a summary of what was
 * created or already present. Create-if-missing only.
 */
export function seedDonSampleDatabase(db) {
  const at = now();

  /* 1 — the real owner organization must exist (prerequisite, never created here). */
  const org = db.prepare("SELECT * FROM organizations WHERE slug = ?").get(OWNER_ORG.slug);
  if (!org) {
    const error = new Error(
      `don-sample seed refused: the real organization "${OWNER_ORG.name}" (slug "${OWNER_ORG.slug}") does not exist yet — run services/api/scripts/seed-owner.mjs first`,
    );
    error.code = "DON_SAMPLE_MISSING_TENANT";
    throw error;
  }

  /* 2 — the real estate territory must exist in the registry. */
  const territory = db.prepare("SELECT * FROM territories WHERE org_id = ? AND code = ?").get(org.id, OWNER_TERRITORY.code);
  if (!territory) {
    const error = new Error(
      `don-sample seed refused: the estate territory "${OWNER_TERRITORY.code}" does not exist for this organization — run services/api/scripts/seed-owner.mjs first`,
    );
    error.code = "DON_SAMPLE_MISSING_TERRITORY";
    throw error;
  }

  /* 3 — attribute the seed to the organization's owner account (audit trail). */
  const ownerMembership = db.prepare("SELECT * FROM memberships WHERE org_id = ? AND role = 'owner' AND status = 'active' ORDER BY joined_at LIMIT 1").get(org.id);
  if (!ownerMembership) {
    const error = new Error("don-sample seed refused: the organization has no active owner membership");
    error.code = "DON_SAMPLE_MISSING_OWNER";
    throw error;
  }

  /* 4 — idempotency: a sample project with this sampleCode already exists? */
  const existing = db
    .prepare("SELECT * FROM resources WHERE org_id = ? AND type = 'projects' AND json_extract(data, '$.sampleCode') = ?")
    .get(org.id, DON_SAMPLE_PROJECT.sampleCode);
  if (existing) {
    audit(db, { orgId: org.id, actorId: ownerMembership.user_id, action: "don_sample.seed.run", entity: "projects", entityId: existing.id, detail: { created: false, sampleCode: DON_SAMPLE_PROJECT.sampleCode } });
    return {
      project: { id: existing.id, name: DON_SAMPLE_PROJECT.name, sampleCode: DON_SAMPLE_PROJECT.sampleCode, created: false, status: JSON.parse(existing.data).status ?? "planned" },
      territory: { id: territory.id, code: territory.code },
      org: { id: org.id, slug: org.slug },
      audited: ["don_sample.seed.run"],
    };
  }

  /* 5 — the sample restoration project. Status starts at the workflow's own
     initial state `planned`; the ADR-0014 gates stay closed by design. */
  const projectId = newId("res");
  const data = {
    name: DON_SAMPLE_PROJECT.name,
    description: DON_SAMPLE_PROJECT.description,
    kind: "restoration",
    territoryId: territory.id,
    territoryKind: "registry",
    status: "planned",
    data_kind: "sample",
    sampleCode: DON_SAMPLE_PROJECT.sampleCode,
    areaHa: null,
    geometry_status: "awaiting_owner_survey_data",
    restoration_targets: {
      vegetation_cover: "unknown",
      windbreak_length_km: "unknown",
      species: "unknown",
    },
    provenance: {
      source: SAMPLE_DIRECTIVE.source,
      channel: SAMPLE_DIRECTIVE.channel,
      directive_quote: SAMPLE_DIRECTIVE.quote,
      recorded_at: at,
      sample: true,
      note: "sample project — no measured value is claimed; ADR-0014 gates (baseline before activation, issued MRV report before completion) remain enforced",
      blueprint_refs: ["§44 projects", "Vertical Slice 3", "ADR-0014"],
    },
  };
  db.prepare("INSERT INTO resources (id, org_id, type, data, created_at, updated_at) VALUES (?, ?, 'projects', ?, ?, ?)").run(
    projectId, org.id, JSON.stringify(data), at, at,
  );
  audit(db, {
    orgId: org.id, actorId: ownerMembership.user_id, action: "don_sample.seed.project", entity: "projects", entityId: projectId,
    detail: { sampleCode: DON_SAMPLE_PROJECT.sampleCode, kind: "restoration", territoryCode: OWNER_TERRITORY.code, data_kind: "sample" },
  });
  audit(db, {
    orgId: org.id, actorId: ownerMembership.user_id, action: "don_sample.seed.run", entity: "projects", entityId: projectId,
    detail: { created: true, sampleCode: DON_SAMPLE_PROJECT.sampleCode },
  });

  return {
    project: { id: projectId, name: DON_SAMPLE_PROJECT.name, sampleCode: DON_SAMPLE_PROJECT.sampleCode, created: true, status: "planned" },
    territory: { id: territory.id, code: territory.code },
    org: { id: org.id, slug: org.slug },
    audited: ["don_sample.seed.project", "don_sample.seed.run"],
  };
}

/** CLI entry point — requires no credentials; prints a secret-free summary. */
function main() {
  let summary;
  try {
    summary = seedDonSampleDatabase(database());
  } catch (error) {
    console.error(`seed-don-sample failed: ${error.message}`);
    console.error("Run the owner real-data seed first: node services/api/scripts/seed-owner.mjs");
    process.exit(1);
  }
  console.log("DON-ESTATE sample restoration seed complete (data_kind: sample)");
  console.log(`  project  : "${summary.project.name}" (${summary.project.sampleCode}) — ${summary.project.created ? "created (status planned)" : "already present (untouched)"}`);
  console.log(`  territory: ${summary.territory.code} (${summary.territory.id})`);
  console.log(`  org      : ${summary.org.slug}`);
  console.log("");
  console.log("ADR-0014 gates stay closed on purpose — the honest next steps for the owner:");
  console.log("  1. /platform/mrv → register the real baseline for this project (§21.1 items editor)");
  console.log("  2. then transition the project planned → active (the baseline gate opens it)");
  console.log("  3. record evidence → issue the MRV evaluation report → independent verification");
  console.log("  4. only then can the project transition active → completed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
