# NOJIN SHIELD — Program Index

**Eco Nojin Cybersecurity, AI Security & Cyber Resilience Program**

Adopted into the repository on **2026-12-02** by owner directive ("این برنامه را اجرا کنید").
The authoritative source is the owner's program document v1.0 (provided 2026-12-02);
`PROGRAM.md` in this folder is the structured rendition registered per the
ADR-0012 documentation convention. Normative identifiers (NS-OBJ-*, NS-P*, GOV-*,
T*, IR-*, S*, AC-*) are reproduced verbatim from the owner's program.

## Repository layout (program §۴۸)

```text
security/nojin-shield/
├── README.md                  (this file — index + status board)
├── PROGRAM.md                 (structured rendition of the adopted program)
├── 00-governance/             (S2 outputs — GOV-01…GOV-15)
├── 01-discovery/              (S0 outputs — baseline, asset registry, findings)
├── 02-architecture/           (S3 outputs — GOV-03 security architecture)
├── 03-threat-models/          (S1 outputs — threat model)
├── 08-api-security/           (S8 outputs — generated API inventory)
├── 12-hydroma-security/       (S12 outputs — engine security test plan, AC-13)
├── 13-agent-security/         (S13 outputs — agent identity records, kill switch)
├── 16-devsecops/              (S16 outputs — local gates, branch-protection runbook)
└── 20-reports/                (mission reports per program §۵۰)
```

## Mission register

| Mission ID | Phase(s) | Title | Status | Result | Report |
|---|---|---|---|---|---|
| NS-M-001 | S0 + S1 + S2 | Program adoption, read-only discovery, threat model, governance package | COMPLETED (review pending) | PASS_WITH_LIMITATIONS | [2026-12-02-nojin-shield-mission-ns-m-001-report.md](20-reports/2026-12-02-nojin-shield-mission-ns-m-001-report.md) |
| NS-M-002 | S3 + S5 + S8 + S13 + S16 (slices) | Priority waves P2/P4/P5 implemented+tested; S3 architecture (GOV-03, ADR-0015); P3 branch-protection runbook; P7 agent registry AIR-001 | COMPLETED (review pending) | PASS_WITH_LIMITATIONS | [2026-12-02-nojin-shield-mission-ns-m-002-report.md](20-reports/2026-12-02-nojin-shield-mission-ns-m-002-report.md) |
| NS-M-003 | S7 + S12 (first slices) + P1 apply attempt | S7 response security headers (API + unified host, F-09) implemented+tested; S12 engine security test plan (AC-13); P1 verify.yml apply attempted per owner directive | COMPLETED (review pending) | PASS_WITH_LIMITATIONS | [2026-12-02-nojin-shield-mission-ns-m-003-report.md](20-reports/2026-12-02-nojin-shield-mission-ns-m-003-report.md) |
| NS-M-004 | S5 (second slice) + S10 (first slice) + integration-gap closure | MFA session gate usable end-to-end (client `auth.mfa` namespace, challenge view on gated login/reload, real `/platform/security` enrol/confirm/disable flow, 16 i18n keys × 13 locales); S10 verified SQLite backup gate (`VACUUM INTO` + `integrity_check` + retention, wired into `test:arch`); STAC port wired to the real routes; `resources.transition` contract narrowed. Owner actions (P1/P3/P6) deferred to the final stage per owner directive. Delivery: S10 gate + docs in this push; S5 UI/STAC/i18n code slices verified locally and landed by the immediate follow-up push | COMPLETED (review pending) | PASS_WITH_LIMITATIONS | [../../../docs/reports/2026-12-02-integration-and-security-wave-report.md](../../../docs/reports/2026-12-02-integration-and-security-wave-report.md) |

Status values follow program §۵۰ (`NOT_STARTED / IN_PROGRESS / BLOCKED / COMPLETED /
REVIEWED / VALIDATED`); result values follow §۵۰ (`PASS / PASS_WITH_LIMITATIONS /
FAIL / NOT_VERIFIED`). The independent-reviewer step of §۴۹ is **pending** and is
recorded honestly — `COMPLETED` here does not mean `VALIDATED`.

## Phase status board (maturity states per program §۴۳)

| Phase | Name | State | Witness |
|---|---|---|---|
| S0 | Security Discovery | `IMPLEMENTED` (first pass) | [01-discovery/S0-security-discovery-baseline.md](01-discovery/S0-security-discovery-baseline.md) |
| S1 | Threat Modeling | `IMPLEMENTED` (first pass) | [03-threat-models/S1-threat-model.md](03-threat-models/S1-threat-model.md) |
| S2 | Security Governance | `IMPLEMENTED` (GOV-01, GOV-02) | [00-governance/GOV-01-security-charter.md](00-governance/GOV-01-security-charter.md), [GOV-02-security-policy.md](00-governance/GOV-02-security-policy.md) |
| S3 | Security Architecture | `IMPLEMENTED` (first pass — GOV-03 + ADR-0015) | [02-architecture/GOV-03-security-architecture.md](02-architecture/GOV-03-security-architecture.md), [../../../docs/adr/ADR-0015-security-architecture.md](../../../docs/adr/ADR-0015-security-architecture.md) |
| S4 | Security Foundation | `PLANNED` | — |
| S5 | Identity & Authentication | `IN_PROGRESS` (MFA TOTP + session gate + **full product loop**: client namespace, login-challenge view, security-page enrol/confirm/disable UI — second slice; `required` enforcement is the owner's pre-deployment switch) | [../../../services/api/src/domains/mfa.mjs](../../../services/api/src/domains/mfa.mjs), [../../../services/api/tests/mfa.test.mjs](../../../services/api/tests/mfa.test.mjs), [../../../packages/auth-client/src/real-session.tsx](../../../packages/auth-client/src/real-session.tsx) |
| S6 | Authorization | `PLANNED` (base controls exist, see S0 baseline) | — |
| S7 | Frontend Security | `IN_PROGRESS` (baseline response security headers on every API JSON response and the unified host's HTML/static/error paths — first slice; full frontend review open) | [../../../services/api/src/server.mjs](../../../services/api/src/server.mjs), [../../../scripts/unified-serve.test.mjs](../../../scripts/unified-serve.test.mjs) |
| S8 | API Security | `IN_PROGRESS` (public-endpoint buckets + body caps + allowlist guardrail — first slice) | [../../../services/api/tests/public-endpoint-abuse.test.mjs](../../../services/api/tests/public-endpoint-abuse.test.mjs), [08-api-security/api-inventory.md](08-api-security/api-inventory.md) |
| S9 | Application Security | `PLANNED` | — |
| S10 | Data Security | `IN_PROGRESS` (first slice: verified SQLite backup gate — `VACUUM INTO` snapshot, `integrity_check` on the copy, retention; at-rest encryption stays open — F-07 second half, owner-gated) | [../../../scripts/security/db-backup.mjs](../../../scripts/security/db-backup.mjs), [../../../scripts/security/db-backup.test.mjs](../../../scripts/security/db-backup.test.mjs) |
| S11 | Infrastructure Security | `PLANNED` (infrastructure itself is UNKNOWN — see S0 baseline; P6 owner-blocked) | — |
| S12 | HyDroMA Security | `IN_PROGRESS` (engine security test plan issued — AC-13 first pass: 10 control→witness rows, negative matrix, 4 registered gaps) | [12-hydroma-security/engine-security-test-plan.md](12-hydroma-security/engine-security-test-plan.md) |
| S13 | Agent Security | `IN_PROGRESS` (identity record AIR-001 + kill-switch runbook registered — first slice) | [13-agent-security/agent-registry.md](13-agent-security/agent-registry.md) |
| S14 | Monitoring & Detection | `PLANNED` | — |
| S15 | Incident Response & Recovery | `PLANNED` | — |
| S16 | DevSecOps | `IN_PROGRESS` (local gates secrets/SBOM/api-surface wired into test:arch; CI mirror pending F-01; branch-protection runbook delivered) | [16-devsecops/P2-devsecops-local-gates.md](16-devsecops/P2-devsecops-local-gates.md), [16-devsecops/P3-branch-protection-runbook.md](16-devsecops/P3-branch-protection-runbook.md) |
| S17 | Security Validation | `PLANNED` | — |

No security capability is claimed `VERIFIED`, `VALIDATED` or
`PRODUCTION_APPROVED` by these waves. The S0 baseline records the existing controls
with their witnesses; the MFA/public-endpoint/local-gate controls are `TESTED` via
their committed suites; acceptance criteria AC-01…AC-25 remain open until validation
per §۴۳.
