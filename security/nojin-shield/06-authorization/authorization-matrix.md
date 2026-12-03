# Authorization Matrix — per-endpoint authZ inventory (S6 first slice)

**Generated** by `scripts/security/check-authz-matrix.mjs --write` — do not edit by hand.
Total routes: **153** · public: **10** · write-role-gated: **59**.

Access classes: **public** (no `{ auth: true }` — guarded by the S8 allowlist,
`security/nojin-shield/08-api-security/api-inventory.md`) and **session**
(fail-closed session check in the dispatch loop). The `write` column marks routes
whose handler additionally enforces `requireWrite` (owner/admin/manager,
`WRITE_ROLES` in `server.mjs`). `org` marks routes whose handler scopes every
query by organization (`orgFrom`). `audit` is the trail action emitted on
mutation (S14 detection input).

## Guardrail rules (fail closed)

| Rule | Meaning |
|---|---|
| G1 | A public WRITE-method route must be on the reviewed public-write allowlist |
| G2 | A `requireWrite` route must be authenticated |
| G3 | A public route needs a rate bucket, limiter usage or a reviewed exception |

Public-write allowlist (the only sanctioned public mutations):

| Method | Path | Justification |
|---|---|---|
| POST | `/v1/auth/register` | public registration; per-IP limiter counts every attempt |
| POST | `/v1/auth/login` | public login; per-IP limiter counts failures |
| POST | `/v1/auth/logout` | stateless cookie clear; no data mutation |
| POST | `/v1/auth/accept-invite` | public invite redemption; one-time hashed token + limiter |
| POST | `/v1/science/gdd` | POST-as-compute: deterministic local calculator, no data mutation; compute-bucket limited |
| POST | `/v1/science/et0` | POST-as-compute: deterministic local calculator, no data mutation; compute-bucket limited |

## All routes

| Method | Path | Access | Rate | Write | Org | Audit action | File |
|---|---|---|---|---|---|---|---|
| GET | `/v1/agri/farms/:id/timeline` | session | authed | — | org | — | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks` | session | authed | — | org | — | services/api/src/domains/agri.mjs |
| POST | `/v1/agri/tasks` | session | authed | write | org | — | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks/:id` | session | authed | — | org | — | services/api/src/domains/agri.mjs |
| PATCH | `/v1/agri/tasks/:id` | session | authed | write | org | — | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks/:id/events` | session | authed | — | org | — | services/api/src/domains/agri.mjs |
| POST | `/v1/agri/tasks/:id/transition` | session | authed | write | org | — | services/api/src/domains/agri.mjs |
| GET | `/v1/catalog/categories` | session | authed | — | — | — | services/api/src/domains/catalog.mjs |
| GET | `/v1/catalog/products` | session | authed | — | org | — | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/products` | session | authed | write | — | `product.create` | services/api/src/domains/catalog.mjs |
| PATCH | `/v1/catalog/products/:id` | session | authed | write | org | `product.update` | services/api/src/domains/catalog.mjs |
| GET | `/v1/catalog/sellers` | session | authed | — | org | — | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/sellers` | session | authed | write | — | `seller.create` | services/api/src/domains/catalog.mjs |
| PATCH | `/v1/catalog/sellers/:id` | session | authed | write | org | `seller.update` | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/sellers/:id/verification` | session | authed | — | org | — | services/api/src/domains/catalog.mjs |
| GET | `/v1/runs` | session | authed | — | — | — | services/api/src/domains/catalog.mjs |
| GET | `/v1/community/activities` | session | authed | — | org | — | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities` | session | authed | write | org | — | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id` | session | authed | — | org | — | services/api/src/domains/community.mjs |
| PATCH | `/v1/community/activities/:id` | session | authed | write | org | — | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id/events` | session | authed | — | org | — | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id/participants` | session | authed | — | org | — | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/participants` | session | authed | write | org | — | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/participants/:uid/:op` | session | authed | write | org | — | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/transition` | session | authed | write | org | — | services/api/src/domains/community.mjs |
| GET | `/v1/datasets` | session | authed | — | org | — | services/api/src/domains/datasets.mjs |
| GET | `/v1/datasets/:id` | session | authed | — | org | — | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/:id/model-input` | session | authed | write | org | — | services/api/src/domains/datasets.mjs |
| GET | `/v1/datasets/:id/revisions` | session | authed | — | org | — | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/:id/revisions` | session | authed | write | org | `dataset.revision` | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/assemble` | session | authed | write | org | `dataset.assemble` | services/api/src/domains/datasets.mjs |
| GET | `/v1/challenges` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges` | session | authed | write | — | `challenge.create` | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| PATCH | `/v1/challenges/:id` | session | authed | write | org | `challenge.update` | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participate` | session | authed | — | org | `challenge.participate` | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id/participations` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/evidence` | session | authed | — | org | `challenge.evidence.submit` | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id/participations/:pid/evidence` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/review` | session | authed | — | org | `challenge.review.reject` | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/verify` | session | authed | — | org | `challenge.verify` | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/transition` | session | authed | write | org | `challenge.transition` | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests` | session | authed | write | org | `ecocoin.adjustment.request` | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/adjustment-requests` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/approve` | session | authed | — | — | — | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/execute` | session | authed | — | org | `ecocoin.adjustment.execute` | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/reject` | session | authed | — | — | — | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustments` | session | authed | — | org | `ecocoin.debit` | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/balance` | session | authed | write | org | — | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/ledger` | session | authed | write | org | — | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/reconcile` | session | authed | — | org | `ecocoin.reconcile` | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/summary` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| GET | `/v1/rewards/rules` | session | authed | — | org | — | services/api/src/domains/economy.mjs |
| POST | `/v1/rewards/rules` | session | authed | write | — | `rewardRule.create` | services/api/src/domains/economy.mjs |
| PATCH | `/v1/rewards/rules/:id` | session | authed | write | org | `rewardRule.update` | services/api/src/domains/economy.mjs |
| POST | `/v1/edi/imports` | session | authed | write | org | `edi.import` | services/api/src/domains/edi.mjs |
| GET | `/v1/edi/imports` | session | authed | — | org | — | services/api/src/domains/edi.mjs |
| GET | `/v1/env/imports` | session | authed | — | org | — | services/api/src/domains/env-data.mjs |
| POST | `/v1/env/imports` | session | authed | write | org | `env.import` | services/api/src/domains/env-data.mjs |
| GET | `/v1/env/observations` | session | authed | — | org | — | services/api/src/domains/env-data.mjs |
| POST | `/v1/env/observations` | session | authed | write | org | `env.observation.create` | services/api/src/domains/env-data.mjs |
| GET | `/v1/env/parameters` | session | authed | — | — | — | services/api/src/domains/env-data.mjs |
| GET | `/v1/hic/status` | session | authed | — | org | `hic.status.read` | services/api/src/domains/hic.mjs |
| POST | `/v1/auth/accept-invite` | public | per-IP limiter | — | — | `member.accept` | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/login` | public | per-IP limiter | — | — | `auth.login.failed` | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/logout` | public | exception | — | — | — | services/api/src/domains/identity.mjs |
| GET | `/v1/auth/me` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/register` | public | per-IP limiter | — | — | `auth.register` | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations` | session | authed | — | — | `organization.create` | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| PATCH | `/v1/organizations/:id` | session | authed | write | — | `organization.update` | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations/:id/invitations` | session | authed | write | — | `member.invite` | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id/invitations` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id/members` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations/:id/members` | session | authed | write | — | `member.invite` | services/api/src/domains/identity.mjs |
| PATCH | `/v1/organizations/:id/members/:mid` | session | authed | — | — | `member.role` | services/api/src/domains/identity.mjs |
| POST | `/v1/users` | session | authed | write | — | `user.create` | services/api/src/domains/identity.mjs |
| GET | `/v1/users` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| GET | `/v1/users/:id` | session | authed | — | — | — | services/api/src/domains/identity.mjs |
| PATCH | `/v1/users/:id` | session | authed | write | — | `user.update` | services/api/src/domains/identity.mjs |
| GET | `/v1/agri/intelligence` | session | authed | — | org | — | services/api/src/domains/intelligence.mjs |
| POST | `/v1/hydroma/irrigation/runs` | session | authed | write | org | `hydroma.run.create` | services/api/src/domains/irrigation.mjs |
| POST | `/v1/auth/mfa/challenge` | session | authed | — | — | `mfa.challenge.failed` | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/confirm` | session | authed | — | — | `mfa.confirm` | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/disable` | session | authed | — | — | `mfa.disable` | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/enroll` | session | authed | — | — | `mfa.enroll` | services/api/src/domains/mfa.mjs |
| GET | `/v1/auth/mfa/status` | session | authed | — | — | — | services/api/src/domains/mfa.mjs |
| POST | `/v1/mrv/baselines` | session | authed | write | org | `mrv.baseline.create` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/baselines` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/baselines/:id` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/evidence` | session | authed | write | org | `mrv.evidence.create` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/evidence` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/indicators` | session | authed | write | org | `mrv.indicator.create` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/indicators` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/indicators/:id` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| PATCH | `/v1/mrv/indicators/:id` | session | authed | write | org | `mrv.indicator.update` | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/plans` | session | authed | write | org | `mrv.plan.create` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/plans` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/plans/:id/transition` | session | authed | write | org | `mrv.plan.transition` | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports` | session | authed | write | org | `mrv.report.create` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports/:id` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| PATCH | `/v1/mrv/reports/:id` | session | authed | write | org | `mrv.report.update` | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports/:id/issue` | session | authed | write | org | `mrv.report.issue` | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports/:id/verification` | session | authed | write | org | `mrv.report.verification` | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports/:id/verifications` | session | authed | — | org | — | services/api/src/domains/mrv.mjs |
| GET | `/v1/notifications` | session | authed | — | — | — | services/api/src/domains/notifications.mjs |
| POST | `/v1/notifications/seen` | session | authed | — | — | — | services/api/src/domains/notifications.mjs |
| GET | `/v1/platform/capabilities` | session | authed | — | — | — | services/api/src/domains/platform.mjs |
| POST | `/v1/platform/capabilities/:capability/activation-requests` | session | authed | write | org | `platform.capability.request` | services/api/src/domains/platform.mjs |
| POST | `/v1/platform/capabilities/requests/:id/decision` | session | authed | — | — | — | services/api/src/domains/platform.mjs |
| GET | `/v1/env/sources` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/env/sources` | session | authed | write | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/env/sources/:id` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| PATCH | `/v1/env/sources/:id` | session | authed | write | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/hydroma/readiness/assessments` | session | authed | write | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments/:id` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/hydroma/readiness/assessments/:id/review` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments/:id/reviews` | session | authed | — | org | — | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/resources/:type` | session | authed | — | org | — | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/:type` | session | authed | write | — | — | services/api/src/domains/resources.mjs |
| GET | `/v1/resources/:type/:id` | session | authed | — | org | — | services/api/src/domains/resources.mjs |
| PATCH | `/v1/resources/:type/:id` | session | authed | write | org | — | services/api/src/domains/resources.mjs |
| DELETE | `/v1/resources/:type/:id` | session | authed | — | org | — | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/cropCycles/:id/transition` | session | authed | write | org | `cropCycle.transition` | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/projects/:id/transition` | session | authed | write | org | `project.transition` | services/api/src/domains/resources.mjs |
| POST | `/v1/hydroma/runs/:id/execute` | session | authed | write | org | `hydroma.execute` | services/api/src/domains/runs-exec.mjs |
| POST | `/v1/hydroma/runs/reconcile` | session | authed | write | org | `hydroma.run.reconcile` | services/api/src/domains/runs-exec.mjs |
| POST | `/v1/hydroma/runs` | session | authed | write | org | `hydroma.run.create` | services/api/src/domains/runs.mjs |
| GET | `/v1/hydroma/runs` | session | authed | — | org | — | services/api/src/domains/runs.mjs |
| GET | `/v1/hydroma/runs/:id` | session | authed | — | org | — | services/api/src/domains/runs.mjs |
| POST | `/v1/hydroma/runs/:id/status` | session | authed | write | org | `hydroma.run.status` | services/api/src/domains/runs.mjs |
| GET | `/v1/soil/observations` | session | authed | — | org | — | services/api/src/domains/soil.mjs |
| POST | `/v1/soil/observations` | session | authed | write | org | `soil.observation.create` | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles` | session | authed | — | org | — | services/api/src/domains/soil.mjs |
| POST | `/v1/soil/profiles` | session | authed | write | org | `soil.profile.create` | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id` | session | authed | — | org | — | services/api/src/domains/soil.mjs |
| PATCH | `/v1/soil/profiles/:id` | session | authed | write | org | `soil.profile.update` | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id/versions` | session | authed | — | org | — | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id/versions/:version` | session | authed | — | org | — | services/api/src/domains/soil.mjs |
| POST | `/v1/territories` | session | authed | write | org | `territory.create` | services/api/src/domains/territories.mjs |
| GET | `/v1/territories` | session | authed | — | org | — | services/api/src/domains/territories.mjs |
| GET | `/v1/territories/:id` | session | authed | — | org | — | services/api/src/domains/territories.mjs |
| PATCH | `/v1/territories/:id` | session | authed | write | org | `territory.update` | services/api/src/domains/territories.mjs |
| GET | `/health` | public | exception | — | — | — | services/api/src/server.mjs |
| GET | `/v1/models` | public | metadata | — | — | — | services/api/src/server.mjs |
| POST | `/v1/science/et0` | public | compute | — | — | — | services/api/src/server.mjs |
| POST | `/v1/science/gdd` | public | compute | — | — | — | services/api/src/server.mjs |
| GET | `/v1/stac/collections/:id` | public | metadata | — | — | — | services/api/src/server.mjs |
| GET | `/v1/stac/search` | public | compute | — | — | — | services/api/src/server.mjs |

## Role model (evidence pointers)

- Role gate: `requireWrite(membership)` → `WRITE_ROLES` = owner/admin/manager
  (`services/api/src/server.mjs`; witnesses `security.test.mjs`,
  `tenant-isolation.test.mjs`, `seller-verification.test.mjs`).
- Platform-owner capability gate: payments/HIC decisions require the explicit
  `NOJIN_PLATFORM_OWNER_EMAILS` allowlist; empty list disables decisions
  (fail-closed; `platform-capability-gate.test.mjs`).
- Negative authZ coverage: `tenant-isolation.test.mjs` (cross-org read/write),
  `security.test.mjs` (role gates), `exec-worker-security.test.mjs`
  (execution boundary). This matrix is the *inventory*; the listed suites are
  the behavioural witnesses (S17 validation stays open).
