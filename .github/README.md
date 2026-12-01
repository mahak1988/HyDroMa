# `.github` — Repository Governance, Automation & Quality Assurance

**Status:** ACTIVE  
**Scope:** Repository automation, CI/CD quality gates, contribution governance, issue tracking and engineering integrity.  
**Authority:** Root `README.md`, `AGENTS.md`, Architecture Decision Records (`docs/adr/README.md`), repository policies and approved project specifications.

The `.github` directory defines the repository-level automation, contribution procedures, engineering quality gates and governance mechanisms of the Eco Nojin ecosystem.

It ensures that changes to the Eco Nojin platform, HyDroMA scientific engine, backend services, application packages and infrastructure-related components are evaluated against the project's architectural boundaries, security requirements, testing standards and evidence-based development principles.

GitHub automation is a quality-control mechanism, not an independent source of architectural or operational authority.

---

## 1. Repository Automation

Repository automation is designed to maintain consistency, detect regressions, enforce architectural boundaries and provide reproducible verification evidence.

### Continuous Integration

The CI pipeline is configured to run on:

- Pushes to `main`.
- Pull requests targeting `main`.

The primary verification workflow is:

- [`workflows/verify.yml`](workflows/verify.yml)

The workflow includes the following verification stages, subject to the actual implementation of each gate:

- TypeScript type checking.
- Linting and code-quality checks.
- Architectural boundary verification.
- Design-token consistency.
- Application manifest consistency.
- Unit and integration tests.
- Backend API test suites.
- Security and authorization tests.
- Tenant isolation verification.
- Run integrity and execution lifecycle tests.
- Engine Gateway and execution tests.
- Rewards and EcoCoin ledger tests.
- Application build verification.
- HyDroMA Python regression testing.
- Offline engine connectivity tests.
- Core engine boundary tests.

CI results must be interpreted according to actual execution evidence. A configured workflow, an executed test, a passing test and a validated scientific model are distinct states.

---

## 2. Verification and Engineering Integrity

Eco Nojin follows evidence-based engineering.

A capability must not be represented as production-ready merely because its code exists or its tests pass.

Verification must distinguish between:

- **VISION** — Proposed capability or product objective.
- **DESIGNED** — Architecture or specification has been defined.
- **IMPLEMENTED** — Implementation exists in the repository.
- **VERIFIED** — Implementation has passed the required verification criteria.

For scientific and environmental models, software verification does not constitute scientific validation.

HyDroMA scientific models must retain their scientific validation status, including `NOT_VALIDATED` where applicable, until the appropriate independent data, calibration, validation methodology and evidence are available.

Verification reports must identify:

- The component and scope tested.
- The relevant repository revision.
- Test commands executed.
- Actual test results.
- Known limitations.
- Relevant evidence.
- Remaining defects or blockers.

---

## 3. Local Verification

The local verification chain provides additional engineering checks before changes are submitted.

The following checks are part of the local verification process where configured:

- `pnpm run verify`
- `check:arch`
- `test:arch`
- `check:bundle`

The local verification chain may contain checks that are not yet integrated into the CI workflow.

Such differences must remain documented and tracked. A locally executed verification gate must not be described as a CI-enforced gate unless it is actually configured and executed within CI.

---

## 4. Architectural Governance

Repository changes must respect the authoritative project architecture and documented boundaries.

Architecture-related changes must be evaluated against:

- Root project documentation.
- `AGENTS.md`.
- Architecture Decision Records.
- Shared application architecture.
- Service and package boundaries.
- HyDroMA engine isolation.
- API and data contracts.
- Security and authorization architecture.
- Scientific engine execution boundaries.
- Multi-tenant data isolation.
- Approved infrastructure decisions.

Architecture changes must not be introduced solely through implementation without the appropriate documentation and review.

Where architectural changes require an ADR, the decision must be documented before or as part of the approved implementation process.

---

## 5. Security and Operational Restrictions

Repository automation must follow the project's security and operational controls.

The current phase does not authorize the introduction of additional secrets or unrestricted external automation.

The following activities require the appropriate documented authorization:

- Introducing new GitHub Actions workflows.
- Adding new automation agents or bots.
- Introducing new external integrations.
- Modifying security-sensitive workflows.
- Changing authentication or authorization boundaries.
- Modifying tenant-isolation mechanisms.
- Changing financial or ledger-related controls.
- Introducing deployment automation.
- Changing production infrastructure.
- Enabling automated financial, administrative or irreversible actions.

Automation must not independently authorize financial commitments, production infrastructure changes, external deployment, privileged account actions or irreversible operations.

No secrets must be exposed in logs, reports, test artifacts or repository documentation.

Security reports must follow the procedures defined in [`SECURITY.md`](../SECURITY.md).

---

## 6. Contribution Templates

The repository provides standardized contribution templates.

### Pull Request Template

[`PULL_REQUEST_TEMPLATE.md`](PULL_REQUEST_TEMPLATE.md)

The template requires:

- Change summary.
- Related work.
- Scope and affected components.
- Verification evidence.
- Architectural implications.
- Security implications.
- Multi-tenancy considerations.
- Internationalization considerations.
- Scientific model status, where applicable.
- Distinction between demonstration and production capabilities.

### Bug Report

[`ISSUE_TEMPLATE/bug_report.md`](ISSUE_TEMPLATE/bug_report.md)

Bug reports must provide reproducible evidence wherever possible.

Reports should include:

- Expected behavior.
- Actual behavior.
- Reproduction steps.
- Relevant environment information.
- Logs or evidence, where appropriate.
- Security and privacy considerations.

Secrets, credentials, personal data and sensitive production information must not be included in issue reports.

### Feature Request

[`ISSUE_TEMPLATE/feature_request.md`](ISSUE_TEMPLATE/feature_request.md)

Feature requests must be aligned with the project's documented strategic objectives, G01–G16 goals and capability maturity model.

Requests should identify:

- The problem being addressed.
- The relevant strategic objective.
- The affected component.
- Expected behavior.
- Architectural implications.
- Verification requirements.
- Dependencies.
- Risks and limitations.

### Issue Configuration

[`ISSUE_TEMPLATE/config.yml`](ISSUE_TEMPLATE/config.yml)

The configuration routes security-related submissions to the repository's security reporting procedures.

---

## 7. Project Execution Tracks

Development tracks are recorded through repository issues labeled:

`blueprint-track`

These issues provide traceability between:

- Strategic objectives.
- Architecture.
- Implementation.
- Verification.
- Dependencies.
- Engineering decisions.
- Defects.
- Release progression.

Execution tracks must not be considered complete solely on the basis of an agent-generated report.

Completion requires appropriate evidence for the relevant scope.

---

## 8. Automation Authority

GitHub automation operates within the authority granted by the repository's governance documents.

Automation may:

- Run approved tests.
- Perform verification.
- Detect defects.
- Generate reports.
- Identify architectural inconsistencies.
- Support approved development workflows.

Automation must not independently override:

- Repository governance.
- Architectural authority.
- Owner approval requirements.
- Security policies.
- Production restrictions.
- Financial controls.
- Scientific validation requirements.

New automation, workflows, Actions, bots and external integrations require the applicable ADR and owner approval before implementation.

---

## 9. Engineering Principle

Eco Nojin development follows the principle:

**Implementation is not verification.  
Verification is not scientific validation.  
Automation is not authorization.  
A report is not evidence unless it is supported by reproducible results.**

The `.github` directory supports the controlled, traceable and evidence-based development of the Eco Nojin ecosystem and its HyDroMA scientific and computational components.
