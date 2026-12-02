# API Inventory — public surface and route census

**Generated** by `scripts/security/check-api-surface.mjs --write` — do not edit by hand;
the allowlist of record lives in that script. Guardrail rule: a route is public exactly
when its registration does not declare `{ auth: true }`; any public route outside the
allowlist FAILS the check (NS-P03 deny by default).

- Total registered routes: **153**
- Public routes: **10** (all listed below, all justified)

## Public surface (allowlist)

| Method | Path | Justification |
|---|---|---|
| GET | `/health` | liveness probe; no data |
| GET | `/v1/models` | model registry metadata; static, payload-bounded |
| GET | `/v1/stac/search` | fixture-backed catalogue search; compute-bucket limited |
| GET | `/v1/stac/collections/:id` | fixture-backed catalogue read |
| POST | `/v1/science/gdd` | deterministic local calculator; compute-bucket limited, 64 KB body cap |
| POST | `/v1/science/et0` | deterministic local calculator; compute-bucket limited, 64 KB body cap |
| POST | `/v1/auth/register` | public registration; per-IP limiter, weak-password rejection |
| POST | `/v1/auth/login` | public login; per-IP limiter counts failures |
| POST | `/v1/auth/logout` | stateless cookie clear |
| POST | `/v1/auth/accept-invite` | public invite redemption; one-time hashed token + limiter |

## All routes

| Method | Path | Auth | File |
|---|---|---|---|
| GET | `/v1/agri/farms/:id/timeline` | session | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks` | session | services/api/src/domains/agri.mjs |
| POST | `/v1/agri/tasks` | session | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks/:id` | session | services/api/src/domains/agri.mjs |
| PATCH | `/v1/agri/tasks/:id` | session | services/api/src/domains/agri.mjs |
| GET | `/v1/agri/tasks/:id/events` | session | services/api/src/domains/agri.mjs |
| POST | `/v1/agri/tasks/:id/transition` | session | services/api/src/domains/agri.mjs |
| GET | `/v1/catalog/categories` | session | services/api/src/domains/catalog.mjs |
| GET | `/v1/catalog/products` | session | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/products` | session | services/api/src/domains/catalog.mjs |
| PATCH | `/v1/catalog/products/:id` | session | services/api/src/domains/catalog.mjs |
| GET | `/v1/catalog/sellers` | session | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/sellers` | session | services/api/src/domains/catalog.mjs |
| PATCH | `/v1/catalog/sellers/:id` | session | services/api/src/domains/catalog.mjs |
| POST | `/v1/catalog/sellers/:id/verification` | session | services/api/src/domains/catalog.mjs |
| GET | `/v1/runs` | session | services/api/src/domains/catalog.mjs |
| GET | `/v1/community/activities` | session | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities` | session | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id` | session | services/api/src/domains/community.mjs |
| PATCH | `/v1/community/activities/:id` | session | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id/events` | session | services/api/src/domains/community.mjs |
| GET | `/v1/community/activities/:id/participants` | session | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/participants` | session | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/participants/:uid/:op` | session | services/api/src/domains/community.mjs |
| POST | `/v1/community/activities/:id/transition` | session | services/api/src/domains/community.mjs |
| GET | `/v1/datasets` | session | services/api/src/domains/datasets.mjs |
| GET | `/v1/datasets/:id` | session | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/:id/model-input` | session | services/api/src/domains/datasets.mjs |
| GET | `/v1/datasets/:id/revisions` | session | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/:id/revisions` | session | services/api/src/domains/datasets.mjs |
| POST | `/v1/datasets/assemble` | session | services/api/src/domains/datasets.mjs |
| GET | `/v1/challenges` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id` | session | services/api/src/domains/economy.mjs |
| PATCH | `/v1/challenges/:id` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participate` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id/participations` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/evidence` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/challenges/:id/participations/:pid/evidence` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/review` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/participations/:pid/verify` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/challenges/:id/transition` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/adjustment-requests` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/approve` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/execute` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustment-requests/:id/reject` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/ecocoin/adjustments` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/balance` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/ledger` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/reconcile` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/ecocoin/summary` | session | services/api/src/domains/economy.mjs |
| GET | `/v1/rewards/rules` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/rewards/rules` | session | services/api/src/domains/economy.mjs |
| PATCH | `/v1/rewards/rules/:id` | session | services/api/src/domains/economy.mjs |
| POST | `/v1/edi/imports` | session | services/api/src/domains/edi.mjs |
| GET | `/v1/edi/imports` | session | services/api/src/domains/edi.mjs |
| GET | `/v1/env/imports` | session | services/api/src/domains/env-data.mjs |
| POST | `/v1/env/imports` | session | services/api/src/domains/env-data.mjs |
| GET | `/v1/env/observations` | session | services/api/src/domains/env-data.mjs |
| POST | `/v1/env/observations` | session | services/api/src/domains/env-data.mjs |
| GET | `/v1/env/parameters` | session | services/api/src/domains/env-data.mjs |
| GET | `/v1/hic/status` | session | services/api/src/domains/hic.mjs |
| POST | `/v1/auth/accept-invite` | public | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/login` | public | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/logout` | public | services/api/src/domains/identity.mjs |
| GET | `/v1/auth/me` | session | services/api/src/domains/identity.mjs |
| POST | `/v1/auth/register` | public | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations` | session | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id` | session | services/api/src/domains/identity.mjs |
| PATCH | `/v1/organizations/:id` | session | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations/:id/invitations` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id/invitations` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/organizations/:id/members` | session | services/api/src/domains/identity.mjs |
| POST | `/v1/organizations/:id/members` | session | services/api/src/domains/identity.mjs |
| PATCH | `/v1/organizations/:id/members/:mid` | session | services/api/src/domains/identity.mjs |
| POST | `/v1/users` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/users` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/users/:id` | session | services/api/src/domains/identity.mjs |
| PATCH | `/v1/users/:id` | session | services/api/src/domains/identity.mjs |
| GET | `/v1/agri/intelligence` | session | services/api/src/domains/intelligence.mjs |
| POST | `/v1/hydroma/irrigation/runs` | session | services/api/src/domains/irrigation.mjs |
| POST | `/v1/auth/mfa/challenge` | session | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/confirm` | session | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/disable` | session | services/api/src/domains/mfa.mjs |
| POST | `/v1/auth/mfa/enroll` | session | services/api/src/domains/mfa.mjs |
| GET | `/v1/auth/mfa/status` | session | services/api/src/domains/mfa.mjs |
| POST | `/v1/mrv/baselines` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/baselines` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/baselines/:id` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/evidence` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/evidence` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/indicators` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/indicators` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/indicators/:id` | session | services/api/src/domains/mrv.mjs |
| PATCH | `/v1/mrv/indicators/:id` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/plans` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/plans` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/plans/:id/transition` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports/:id` | session | services/api/src/domains/mrv.mjs |
| PATCH | `/v1/mrv/reports/:id` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports/:id/issue` | session | services/api/src/domains/mrv.mjs |
| POST | `/v1/mrv/reports/:id/verification` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/mrv/reports/:id/verifications` | session | services/api/src/domains/mrv.mjs |
| GET | `/v1/notifications` | session | services/api/src/domains/notifications.mjs |
| POST | `/v1/notifications/seen` | session | services/api/src/domains/notifications.mjs |
| GET | `/v1/platform/capabilities` | session | services/api/src/domains/platform.mjs |
| POST | `/v1/platform/capabilities/:capability/activation-requests` | session | services/api/src/domains/platform.mjs |
| POST | `/v1/platform/capabilities/requests/:id/decision` | session | services/api/src/domains/platform.mjs |
| GET | `/v1/env/sources` | session | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/env/sources` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/env/sources/:id` | session | services/api/src/domains/readiness-env.mjs |
| PATCH | `/v1/env/sources/:id` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness` | session | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/hydroma/readiness/assessments` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments/:id` | session | services/api/src/domains/readiness-env.mjs |
| POST | `/v1/hydroma/readiness/assessments/:id/review` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/hydroma/readiness/assessments/:id/reviews` | session | services/api/src/domains/readiness-env.mjs |
| GET | `/v1/resources/:type` | session | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/:type` | session | services/api/src/domains/resources.mjs |
| GET | `/v1/resources/:type/:id` | session | services/api/src/domains/resources.mjs |
| PATCH | `/v1/resources/:type/:id` | session | services/api/src/domains/resources.mjs |
| DELETE | `/v1/resources/:type/:id` | session | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/cropCycles/:id/transition` | session | services/api/src/domains/resources.mjs |
| POST | `/v1/resources/projects/:id/transition` | session | services/api/src/domains/resources.mjs |
| POST | `/v1/hydroma/runs/:id/execute` | session | services/api/src/domains/runs-exec.mjs |
| POST | `/v1/hydroma/runs/reconcile` | session | services/api/src/domains/runs-exec.mjs |
| POST | `/v1/hydroma/runs` | session | services/api/src/domains/runs.mjs |
| GET | `/v1/hydroma/runs` | session | services/api/src/domains/runs.mjs |
| GET | `/v1/hydroma/runs/:id` | session | services/api/src/domains/runs.mjs |
| POST | `/v1/hydroma/runs/:id/status` | session | services/api/src/domains/runs.mjs |
| GET | `/v1/soil/observations` | session | services/api/src/domains/soil.mjs |
| POST | `/v1/soil/observations` | session | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles` | session | services/api/src/domains/soil.mjs |
| POST | `/v1/soil/profiles` | session | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id` | session | services/api/src/domains/soil.mjs |
| PATCH | `/v1/soil/profiles/:id` | session | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id/versions` | session | services/api/src/domains/soil.mjs |
| GET | `/v1/soil/profiles/:id/versions/:version` | session | services/api/src/domains/soil.mjs |
| POST | `/v1/territories` | session | services/api/src/domains/territories.mjs |
| GET | `/v1/territories` | session | services/api/src/domains/territories.mjs |
| GET | `/v1/territories/:id` | session | services/api/src/domains/territories.mjs |
| PATCH | `/v1/territories/:id` | session | services/api/src/domains/territories.mjs |
| GET | `/health` | public | services/api/src/server.mjs |
| GET | `/v1/models` | public | services/api/src/server.mjs |
| POST | `/v1/science/et0` | public | services/api/src/server.mjs |
| POST | `/v1/science/gdd` | public | services/api/src/server.mjs |
| GET | `/v1/stac/collections/:id` | public | services/api/src/server.mjs |
| GET | `/v1/stac/search` | public | services/api/src/server.mjs |
