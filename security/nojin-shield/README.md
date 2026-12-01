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
├── 03-threat-models/          (S1 outputs — threat model)
└── 20-reports/                (mission reports per program §۵۰)
```

## Mission register

| Mission ID | Phase(s) | Title | Status | Result | Report |
|---|---|---|---|---|---|
| NS-M-001 | S0 + S1 + S2 | Program adoption, read-only discovery, threat model, governance package | COMPLETED (review pending) | PASS_WITH_LIMITATIONS | [2026-12-02-nojin-shield-mission-ns-m-001-report.md](20-reports/2026-12-02-nojin-shield-mission-ns-m-001-report.md) |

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
| S3 | Security Architecture | `PLANNED` | — |
| S4 | Security Foundation | `PLANNED` | — |
| S5 | Identity & Authentication | `PLANNED` (base controls exist, see S0 baseline) | — |
| S6 | Authorization | `PLANNED` (base controls exist, see S0 baseline) | — |
| S7 | Frontend Security | `PLANNED` | — |
| S8 | API Security | `PLANNED` | — |
| S9 | Application Security | `PLANNED` | — |
| S10 | Data Security | `PLANNED` | — |
| S11 | Infrastructure Security | `PLANNED` (infrastructure itself is UNKNOWN — see S0 baseline) | — |
| S12 | HyDroMA Security | `PLANNED` (engine boundary controls exist, see S0 baseline) | — |
| S13 | Agent Security | `PLANNED` | — |
| S14 | Monitoring & Detection | `PLANNED` | — |
| S15 | Incident Response & Recovery | `PLANNED` | — |
| S16 | DevSecOps | `PLANNED` | — |
| S17 | Security Validation | `PLANNED` | — |

No security capability is claimed `TESTED`, `VERIFIED`, `VALIDATED` or
`PRODUCTION_APPROVED` by this wave. The S0 baseline records the existing controls
with their witnesses; acceptance criteria AC-01…AC-25 remain open.
