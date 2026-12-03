# ADR-0016 — Deployment baseline: one image, Fly.io target, Actions-driven releases

- **Status:** ACCEPTED
- **Date:** 2026-12-03
- **Deciders:** mahak1988 (owner — delegated technical ownership for deployment, session
  directive 2026-12-03); implemented by the resident technical-ownership agent
- **Related:** ADR-0002 (one origin, one port), D-DB-01 (still open — PostgreSQL), U-01
  (TLS at the deployment layer, now closed for the chosen paths)

## Context

The codebase is implementation-complete and test-gated (599 JS unit tests, 221 API tests,
1548 engine tests, 99 ai-workforce tests, 72 EDI tests — all green on 2026-12-03), but
`infrastructure/` was a definition-only skeleton: no CI coverage for two Python suites, no
image, no release path. The owner explicitly requires a deployment that is free or very
low-cost and needs **no server access and no local Docker**. The production topology
already exists in code: `scripts/unified-serve.mjs` serves one origin on port 5180 and
proxies `/api/*` to the real API on `127.0.0.1:8000`; the API has **zero runtime
dependencies** and persists to `node:sqlite` at a path overridable via `NOJIN_DB`.

## Options considered

| Option | Pros | Cons | Risk |
|---|---|---|---|
| A. Fly.io single machine + volume | TLS/domain included; remote builder (no local Docker); volume persists SQLite; auto-stop keeps idle cost near zero | vendor lock-in (light); engine not embedded | low |
| B. Cheap VPS + compose/Caddy | full control; reproducible from commit | needs one-time system access the owner lacks | medium |
| C. Managed split (Vercel SPA + Render API) | free static hosting | Render free tier has **no persistent disk** → SQLite data loss on redeploy; needs D-DB-01 first | high for data |
| D. Oracle Cloud Always Free VM | $0 compute | server administration burden; region availability | medium |

## Decision

1. **One container** runs the whole platform: API + unified host + built SPA, with SQLite on a
   persistent volume mounted at `/data` (`NOJIN_DB=/data/nojin.db`). The scientific engine is
   **not** embedded in the image; model execution goes through the engine gateway
   (`NOJIN_HYDROMA_URL`) — consistent with ADR-0002 single-origin and the zero-dependency API.
2. **Primary target: Fly.io** (`fly.toml` at repo root, `shared-cpu-1x/512MB`, volume
   `eco_nojin_data`, auto-stop enabled). Deploys are reproducible from a commit via the
   `deploy` GitHub workflow (remote builder) or `fly deploy --remote-only`.
3. **Every main commit and `v*` tag** publishes the image to GHCR (`docker/build-push-action`,
   buildx cache via GHA). GHCR gives any future target (VPS, other clouds) the same artifact.
4. **VPS path kept as an option** via `infrastructure/deployment/vps/` (compose + Caddy with
   automatic TLS and HSTS at the TLS layer, per the U-01 contract).
5. **CI completion:** `verify` workflow adopts the reviewed `docs/workflows/verify.yml.proposed`
   (permissions block, merge_group, fixed install flags) **plus the missing EDI suite job**,
   so all five test suites gate merges.
6. D-DB-01 (PostgreSQL) stays open; the baseline deliberately does **not** force a database
   migration. The volume approach is accepted for the low-traffic owner stage, with
   `scripts/security/db-backup.mjs`/`db-restore.mjs` as the backup mechanism going forward.

## Consequences

- Positive: deployable today without servers, Docker on the user side, or payment setups;
  all suites now gate CI; releases reproducible from any commit SHA.
- Negative: single-machine failure domain (no HA); SQLite on a single volume until D-DB-01;
  engine runs remotely or not at all in this image.
- Follow-up work: monitoring/SLO (still skeleton), backup drill schedule, staging machine,
  PostgreSQL migration (D-DB-01), engine image packaging.
