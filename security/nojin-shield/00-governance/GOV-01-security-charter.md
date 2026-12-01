# GOV-01 — Nojin Shield Security Charter

**Document code:** GOV-01 · **Status:** `IMPLEMENTED` (adopted 2026-12-02) · **Owner:** Eco Nojin project owner (mahak1988) · **Review cycle:** with every S-phase wave or at least quarterly

## 1. Mandate

Nojin Shield is an independent security program inside Eco Nojin. Its mandate is to design, implement, test, validate and progressively deploy a multi-layer security architecture protecting the whole ecosystem — identities, accounts, data, applications, APIs, the HyDroMA scientific engine, the Naroon marketplace, infrastructure, files, services, AI agents, the development/release chain and operations — against human, automated, AI-assisted and agentic threats.

It is not a toolbox: it is a security architecture, a policy set, defensive tooling, a threat-detection system, a response system, a recovery system and a validation framework.

## 2. Non-negotiable principles

NS-P01 Zero Trust · NS-P02 Least Privilege · NS-P03 Deny by Default · NS-P04 Defense in Depth · NS-P05 Separation of Duties · NS-P06 Human Oversight · NS-P07 Secure by Design · NS-P08 Fail Secure · NS-P09 Privacy by Design · NS-P10 Agent Neutrality · NS-P11 Evidence-Based Security · NS-P12 Recoverability.

Any control, tool or design that conflicts with these principles is rejected regardless of convenience.

## 3. Governance structure

Security Strategy → Security Architecture → Security Policy → Risk Management → Threat Management → Security Engineering → Security Operations → Incident Response → Business Continuity → Security Validation → Security Improvement.

Until dedicated roles exist, the platform owner (mahak1988) holds the decision authority for every A3/A4-class operation (program §۲۸); agents hold no security decision authority (NS-P10).

## 4. Baseline documents

GOV-01 (this charter), GOV-02 Security Policy, GOV-03 Security Architecture (pending S3), GOV-04 Risk Register (initial copy inside the S0 baseline), GOV-05 Asset Inventory (initial copy inside the S0 baseline), GOV-06 Security Classification (defined in GOV-02), GOV-07 Threat Model (S1 baseline), GOV-08–GOV-15 (defined inside GOV-02 until they earn standalone documents).

## 5. Mission standard (program §۵۰)

Every Nojin Shield mission carries: MISSION ID, MISSION NAME, OBJECTIVE, SCOPE, NON-SCOPE, PRECONDITIONS, PERMISSIONS, TASKS, SECURITY CONSTRAINTS, EVIDENCE REQUIREMENTS, TEST REQUIREMENTS, ACCEPTANCE CRITERIA, EXPECTED OUTPUT, RISKS, STATUS.

Mission states: `NOT_STARTED / IN_PROGRESS / BLOCKED / COMPLETED / REVIEWED / VALIDATED`. Result states: `PASS / PASS_WITH_LIMITATIONS / FAIL / NOT_VERIFIED`.

## 6. Maturity model (program §۴۳)

`PLANNED → DESIGNED → IMPLEMENTED → TESTED → VERIFIED → VALIDATED → PRODUCTION_APPROVED`. No capability may be marked `VALIDATED` from code inspection alone. Evidence is mandatory at every promotion.

## 7. Acceptance criteria (program §۴۲)

AC-01…AC-25 are the program-level acceptance criteria (asset inventory, attack surface, threat model, architecture approval, protected sensitive accounts, tested authentication/authorization/API/frontend/data security, secret management, infrastructure hardening, HyDroMA security, agent security and kill switch, monitoring, incident response, backup restore, DevSecOps, vulnerability management, critical/high finding disposition, penetration test, retest, final report). None of them is closed yet; closure requires evidence, not claims.

## 8. Agent roles (program §۴۹)

- **Executor agent:** audit, evidence extraction, documentation, implementation inside permitted phases, test runs, reporting.
- **Independent reviewer agent:** independent review of the report and the evidence, contradiction checks, independent findings. The reviewer's approval is never itself a permission for sensitive operations.
- Rules: no agent has unrestricted access to the repository, infrastructure or secrets; missions carry an explicit scope; the reviewer role for NS-M-001 is **pending** (recorded honestly).

## 9. Change management

This charter, GOV-02 and every security document change through Conventional-Commits on `main` with the change recorded in `CHANGELOG.md`. Sensitive changes (A3/A4) additionally require explicit owner approval recorded in the mission report.
