# ADR-0014 — MRV subsystem, Territory Registry and restoration-project gates

- **Status:** ACCEPTED
- **Date:** 2026-11-29
- **Deciders:** project owner (کشت و صنعت دشت امید نارون) via the 2026-11-29 directive
  to study the whole repository and fully implement the master-blueprint program in it,
  creating and updating code files with utmost care ("کل مخزن را مطالعه کنید باید این
  برنامه کاملا با در مخزن پیاده سازی شود. با نهایت دقت. باید فایل های کدنویسی ایجاد شوند
  و یا فایل های حاوی کدها بروز شوند."); executed by the development agent on branch
  `program/mrv-territory-r1` over main `caf3330`.
- **Related:** ADR-0012 (master blueprint adoption; G01 partial, G03 DESIGNED,
  G10 DESIGNED), `docs/blueprint/GOALS-STATUS-MATRIX.md`,
  `docs/blueprint/ROADMAP-ALIGNMENT.md` (phase 10, priorities 1/5/6),
  `services/api/src/db.mjs`, `services/api/src/server.mjs`,
  `docs/workflows/verify.yml.proposed` (CI update delivered as a proposal),
  `AGENTS.md` (no real financial operations in this phase).

## Context

The master blueprint (sections §8, §20–21, §45–46 and Vertical Slices 3 and 6) defines
three capability areas that, until this decision, existed only as design text:

- **Territory Registry (§8.3):** every territory should have a typed, code-addressable
  digital identity (§8.2 fields: identity, geography, ownership, resources, climate,
  activity, projects, community, economy, status, data, monitoring). The platform only
  had generic JSON records (`resources.landscapes`/`sites`) and the goals matrix marked
  G01 "IMPLEMENTED (بخشی)" precisely because the registry was missing.
- **MRV (§20–21, Vertical Slice 6):** Project → Baseline → Indicators → Monitoring Plan →
  Observations/Evidence → Analysis → Report → Verification. The goals matrix marked
  G10 "نظام کامل MRV … هنوز پیاده‌سازی نشده — DESIGNED": only the cryptographic
  transparency layer (`transparency.mjs`, `execution_manifest`) existed; no baseline,
  indicator, evidence or independent-verification entities existed.
- **Restoration workflow (G03, Vertical Slice 3):** Territory → Baseline → Project →
  Activities → Tasks → Observations → Indicators → Monitoring → Evaluation. Nothing in
  the platform enforced any part of this chain.

The blueprint's honesty principles bind the implementation: data, measurement,
estimation, model output and user entry must be distinguishable (§3.2); indicators must
carry unit, method, source, limits and measurement period (§21.2); evidence carries
provenance and quality (§21.3); verification is separate from reporting and MRV must not
become a self-declaration tool (§21.4); and the existence of a report or an indicator is
never scientific validation or a tradeable carbon credit (§21.5).

## Options considered

| Option | Pros | Cons | Risk |
|---|---|---|---|
| Keep MRV / Territory as documentation until the owner supplies real project data | No new surface | G10/G03 stay DESIGNED forever; the workflow gates the blueprint calls the "spine" (چرخه یکپارچه) of the ecosystem remain prose; the same would repeat the documentation/reality drift ADR-0013 fixed | The ecosystem cannot run a real restoration project end-to-end even internally |
| Implement the MRV chain, Territory Registry and restoration gates as tested backend domains in `services/api` (adopted) | The blueprint chain becomes executable and auditable: indicators enforce unit/method/source/period, issue enforces evidence-backed values with matching units, verification enforces reviewer independence, restoration projects enforce baseline-before-execution and issued-report-before-completion; everything lands in the audit log and is covered by new test suites | Still no real-world data until the owner registers actual territories/projects | Mitigated: the subsystem is honest by construction — a report is `NOT_VERIFIED` until an independent reviewer verifies it, and nothing in the code issues carbon or monetary claims |
| Push MRV into the HyDroMA engine or into `services/edi` | Keeps `services/api` smaller | Wrong layer: MRV is an organizational workflow over evidence, not scientific computation (engine) or ingestion (EDI); it would couple the engine to tenant/RBAC concerns | Violates the engine-independence guardrails (`scripts/architecture-guardrails.mjs`) |

## Decision

1. **Add an MRV subsystem to `services/api`** (migration `12_mrv_and_territories`,
   routes under `/v1/mrv/*`, tenant-scoped, RBAC-gated, audit-logged):
   `mrv_indicators` (immutable unit; `source ∈ measurement | estimate | model |
   satellite | sensor | user_entry`), `mrv_baselines`, `mrv_monitoring_plans`
   (`draft → active → closed`), `mrv_evidence` (kinds per §21.3 with provenance and
   quality), `mrv_reports` (`draft → issued → verified | rejected`; `needs_more_evidence`
   returns a report to draft) and `mrv_verifications`.
2. **Enforce the blueprint chain in code:** a report can be issued only when every value
   cites at least one evidence record of the same indicator with a unit matching the
   indicator's declaration; verification is refused to the report author and issuer
   (independent review, §21.4); verdicts and all mutations land in `audit`.
3. **Add a Territory Registry** (`territories` table, `/v1/territories` routes): typed
   (`farm | pasture | watershed | village_area | protected_area | restoration_area |
   community | other`), org-scoped unique codes, parent hierarchy with cycle guard,
   optional GeoJSON Point/Polygon/MultiPolygon geometry with structural validation, and
   the §8.2 identity payload in `data`. This is a registry, not a GIS engine — no
   spatial analysis is claimed.
4. **Add restoration-project gates** (Vertical Slice 3) to the existing project
   lifecycle: a project may declare `kind: "restoration"`; restoration projects require
   a linked territory (registry entry first, legacy `landscapes`/`sites` link still
   accepted for backward compatibility with the existing platform relationships), a
   registered baseline before `planned → active`, and an issued (or verified) MRV report
   before `active → completed`. Standard projects pass through unchanged.
5. **Deliver the missing CI gates** (`check:arch`, `test:arch`) and a dedicated
   `ai-workforce-python` job as `docs/workflows/verify.yml.proposed` — editing workflow
   files requires the `workflows` permission this integration does not hold (the same
   limitation the 2026-11-28 standardization wave recorded), so moving the proposal
   into `.github/workflows/verify.yml` is an owner action that closes the
   corresponding `blueprint-track` follow-ups.

## Consequences

- **Positive:** G03 and G10 move from DESIGNED to an implemented (but unproven with real
  data) state with reproducible test evidence; the goals matrix can cite concrete
  witnesses; the restoration workflow can be exercised end-to-end inside one
  organization before any external review is attempted.
- **Also in this wave (priority 1 of `ROADMAP-ALIGNMENT.md`):** the route surface of
  `services/api` was extracted into domain modules (`services/api/src/domains/*.mjs`
  with a shared context bag) in the same behavior-preserving refactor the roadmap had
  deferred — `server.mjs` is now a thin core, and the MRV / Territory code lands as
  domain modules instead of growing the monolith.
- **Neutral:** existing resources-based territory records and the platform
  territory↔project relationships are untouched and keep passing their tests.

## Non-goals

- No real restoration project, indicator or evidence is seeded here; registering the
  first real territory/indicator for کشت و صنعت دشت امید نارون remains an owner action.
- No carbon accounting, credit issuance or monetary claim: the MRV subsystem records
  monitoring evidence and reports only, and no payment/wallet/token capability is
  introduced (AGENTS.md).
- No scientific validation: every MRV output inherits the repository rule that model
  results are `NOT_VALIDATED` until an owner-approved scientific governance process
  says otherwise.
- No activation of the ai-workforce execution plane (ADR-0013 non-goal still holds).
