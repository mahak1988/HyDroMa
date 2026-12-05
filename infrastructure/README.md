# infrastructure/ — runtime and operations

**Status:** DEPLOYMENT BASELINE IMPLEMENTED (ADR-0016, 2026-12-03) — monitoring, backup and
staging remain boundaries, not capabilities.
**Authority:** root `README.md`, `ARCHITECTURE-DECISIONS-OPEN.md`, `docs/adr/ADR-0016-deployment-baseline.md`.

| Area | State | Content |
|---|---|---|
| `deployment/` | **Implemented (baseline)** | `Dockerfile` (unified image), `entrypoint.mjs`, `vps/` (compose + Caddy), `fly.toml` at repo root |
| `environments/` | **Started** | `example.env` — documented variables, no real values |
| `configuration/` | Not implemented | typed config loading |
| `security/` | Not implemented | key handling/rotation procedure |
| `monitoring/` | Not implemented | metrics/SLO/alert routing |
| `backup/` | Not implemented | backup scope + restore drill |

Hard rules (unchanged): no secret in Git; no environment-specific value in code; every
deployment must be reproducible from a commit.

---

## Deployment paths (ADR-0016)

The platform is **one container**: the API (`127.0.0.1:8000`) plus the unified host
(`0.0.0.0:5180`) behind a single origin (ADR-0002). Data lives in SQLite at `/data/nojin.db`
on a persistent volume.

| Path | Cost class | Who runs it | Notes |
|---|---|---|---|
| **Fly.io** (primary) | ≈ $2–4/month; ~$0 when auto-stopped | GitHub Actions → Fly remote builder | TLS + domain built in; volume for SQLite |
| **VPS + compose** | ≈ $5/month | one-time `docker compose up -d` | Caddy auto-TLS; builds the committed Dockerfile on first run (no GHCR image exists — EN-RELEASE-002 baseline, 2026-12-05) |
| **Local run** | $0 | `pnpm run build:all && pnpm start` + `node services/api/src/server.mjs` | verified end-to-end on 2026-12-03 |

### A — Fly.io (recommended baseline; no server, no local Docker)

1. `fly apps create eco-nojin`
2. `fly volumes create eco_nojin_data --size 1 --region fra`
3. `fly secrets set NOJIN_PLATFORM_OWNER_EMAILS=... NOJIN_ORIGINS=https://eco-nojin.fly.dev`
4. Deploy: `fly deploy --remote-only` (remote builder — no local Docker) **or** enable the
   `deploy` workflow: repository variable `FLY_DEPLOY=true` + secret `FLY_API_TOKEN`.

Machine cost follows the published Fly pricing (checked 2026-12-03): a `shared-cpu-1x`
256 MB machine is ≈ $2.19/month running continuously; `auto_stop_machines = true` with
`min_machines_running = 0` bills compute only while serving. The engine executes via the
engine gateway (`NOJIN_HYDROMA_URL`), not inside this image.

### B — Single VPS (when more resources are needed)

```bash
# on the VPS, after DNS A-record — repository checkout required (this repo has
# no published GHCR image; the first `up` builds the committed Dockerfile and
# tags it locally, later runs reuse it)
echo 'DOMAIN=app.example.com' > .env
echo 'NOJIN_ORIGINS=https://app.example.com' >> .env
echo 'NOJIN_PLATFORM_OWNER_EMAILS=owner@example.com' >> .env
docker compose -f infrastructure/deployment/vps/docker-compose.yml up -d
```

### C — Reproduce locally (what was verified)

```bash
pnpm install --frozen-lockfile
pnpm run build:all
NOJIN_DB=./databases/api/nojin.db node services/api/src/server.mjs &   # API on :8000
pnpm start                                                             # host on :5180
```

### Environment variables (see `environments/example.env`)

`NOJIN_DB`, `NOJIN_ORIGINS`, `NOJIN_COOKIE_SECURE`, `NOJIN_TRUST_PROXY`,
`NOJIN_PLATFORM_OWNER_EMAILS`, rate-limit and MFA knobs, `NOJIN_HYDROMA_URL`/`NOJIN_HYDROMA_TOKEN`
for the engine gateway. HSTS is set by the TLS-terminating layer (Caddyfile / Fly), matching
the contract noted in `scripts/unified-serve.mjs`.
