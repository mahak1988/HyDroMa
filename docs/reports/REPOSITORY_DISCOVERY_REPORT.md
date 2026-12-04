# REPOSITORY_DISCOVERY_REPORT.md

**Mandate:** EN-PROD-001 (Phase A deliverable)
**Author:** Autonomous engineering trustee, executing under the mahak1988 owner credential via GitHub MCP
**Baseline date:** 2026-12-05 (Asia/Tehran)
**Baseline pins:** `main` @ `2608f08c22179a376b61a1008f03c4edbc5398d2`, PR branch `pr/role-rank-guard` @ `fe8d141840393bc6296aa7c47151348d9ffb9c61`
**Method:** Live GitHub API inspection + a fresh sandbox clone of the pinned commits. Every fact below was re-verified in this session; nothing is carried over from memory. Placed in `docs/reports/` per the no-new-root-files rule.

---

## 1. Repository identity

| Item | Value |
| --- | --- |
| Repository | `mahak1988/HyDroMa` (public, single public repo of the owner) |
| Default branch | `main` @ `2608f08` — commit subject: "chore(platform): remove the leftover hooks-part2.ts placeholder — repairs the typecheck gate on main" |
| Monorepo manager | pnpm (`packageManager: pnpm@12.18.0`, `engines.node >= 22.12.0`) |
| License | MIT |
| Naming | The platform brand inside the code is **Eco Nojin** (`@eco-nojin/*` packages); HyDroMA is the water-balance scientific engine plus the repo name. |

## 2. Workspace layout (verified by directory listing)

```
apps/          brand, platform            (React 19 + Vite 8 SPA surface, unified host)
packages/      api-client, app-shell, auth-client, configuration, design-system,
               domain-types, frontend-core, hydroma-client, i18n, icons,
               scientific, spatial, ui, utilities, validation
services/api/  dependency-free Node API — imports only node:http, node:crypto,
               node:sqlite (DatabaseSync), node:fs, node:path. 51 test files in
               services/api/tests/*.test.mjs (node:test runner).
engines/       hydroma (Python, pytest; 102 files in engines/hydroma/tests),
               ai-workforce (Python, pytest)
contracts/     cross-boundary contracts (architectural rule: apps talk through
               contracts/ only — enforced by scripts/check-boundaries.mjs)
scripts/       build/dev tooling + scripts/security/ gates: scan-secrets,
               generate-sbom, check-api-surface, check-authz-matrix, db-backup,
               db-restore, security-events (each with a .test.mjs witness)
docs/          adr/ (17 files), audits/, blueprint/, reports/ (70+ wave reports),
               security/ (program board, mission records), workflows/ (incl.
               verify.yml.proposed + merge-queue-runbook.md), scientific-governance/
infrastructure/ deployment baseline (see §7)
```

Package.json script surface relevant to verification: `typecheck`, `lint` (oxlint),
`check:boundaries`, `check:arch`, `test:arch` (14 security/architecture witness files),
`check:tokens`, `check:apps`, `test` (vitest), `test:api` (`node --test
services/api/tests/*.test.mjs`), `verify` (full local chain incl. `check:bundle`),
`build:all`, `security:*` (7 commands).

## 3. Branch inventory (live, 2026-12-05)

| Branch | HEAD | Relationship to main |
| --- | --- | --- |
| `main` | `2608f08` | baseline |
| `exec/en-prod-001-workspace` | `2608f08` | **no unique commits** — created as the trustee workspace; EN-PROD-001 deliverables land here |
| `pr/role-rank-guard` | `fe8d141` | 5 commits on top of main — ROLE_RANK guard + rate-limiter hardening + witness suites (PR #9, open) |
| `feat/deployment-baseline` | `346eb3b` | deployment baseline (Dockerfile, entrypoint, fly.toml, VPS compose, ADR-0016) on an older main base |
| `security/role-rank-and-limiter-hardening` | `1116948` | original security hardening branch (source of the PR #9 port) |
| `security/ns-m-006-trustee-wave` | `5d7290a` | scrypt2 password profile + rehash-on-login + session purge + dependabot + auth-hardening witnesses; **base is stale (c440343)** |

## 4. Pull request inventory

| PR | State | Head → base | Content |
| --- | --- | --- | --- |
| #9 | **open** | `pr/role-rank-guard` → `main` | Role-rank guard + limiter hardening + 2 witness suites; body was an empty template at baseline, completed 2026-12-05 |
| #1–#8 | merged | various → `main` | standards blueprint, ai-workforce, MRV/territory waves, CI gates, model-id alias, EDI, territory UI |

## 5. CI/CD state (Phase J subject)

- Active workflow: `.github/workflows/verify.yml` — two jobs: `verify` (pnpm install →
  typecheck → lint → boundaries → tokens → apps → vitest → test:api → build:all) and
  `hydroma-python` (pip install engines/hydroma[api,test] → pytest).
- **Defect (P0, root cause confirmed this round):** the Install step runs
  `pnpm install --frozen-lockfile --no-audit --no-fund`, but `packageManager` pins
  pnpm 12, which removed the `--no-audit`/`--no-fund` flags. Every run fails at the
  Install step in seconds. Evidence: PR #9 check runs `verify` (failed, 12 s) and
  `hydroma-python` (failed, 19 s), runs 47400592660.
- In-repo proposal: `docs/workflows/verify.yml.proposed` — drops the removed flags and
  additionally adds `check:arch`/`test:arch` gates, the `merge_group` trigger,
  `permissions: contents: read`, and an `ai-workforce-python` job.
- Historical context recorded in CHANGELOG: workflow-file writes by the integration
  previously returned HTTP 403 (workflow scope missing) — 8 attempts recorded, no
  retry with identical parameters. This is an owner-side apply decision.

## 6. Security-relevant architecture facts

- RBAC: roles `owner > admin > manager > member` with `ROLE_RANK` in
  `services/api/src/domains/context.mjs`. **Before PR #9, `ROLE_RANK` was never
  enforced on the two role-assignment routes** (`PATCH /v1/users/:id`,
  `PATCH /v1/organizations/:id/members/:mid`) — a manager could self-escalate to
  owner and an admin could promote a member to owner. HTTP-verified PoC reproduced
  2026-12-05 (see the execution report).
- Rate limiting: per-IP limiter keyed via `clientIp`; honours
  `NOJIN_TRUST_PROXY=true` by trusting X-Forwarded-For. Hardened in PR #9 (bounded
  key map, rightmost-hop keying).
- Auth: scrypt password hashing (`services/api/src/auth.mjs`), session cookie,
  audit trail (`audit()`), failed-login security events (NS-M-005 wave, already on
  main). scrypt2 versioned profile + rehash-on-login lives on the ns-m-006 branch,
  not yet on main.
- Scientific integrity: `engines/hydroma/hydroma/maturity.py` defines
  `SCIENTIFIC_STATUS = ["UNCALIBRATED", "CALIBRATED", "VALIDATED", "NOT_VALIDATED"]`
  and `check_promotion` enforcing one-level-at-a-time promotion with recorded
  evidence; dataset assembly stamps `scientificStatus: "NOT_VALIDATED"`
  (`services/api/src/server.mjs:480`). No committed artifact asserts a model as
  VALIDATED (grep-verified this round).

## 7. Deployment baseline

- `feat/deployment-baseline` (unmerged) carries ADR-0016: unified container image
  (`infrastructure/deployment/Dockerfile` + `entrypoint.mjs`; API pinned to
  127.0.0.1:8000, unified host 0.0.0.0:5180), `fly.toml` target, VPS compose+Caddy
  alternative, `infrastructure/environments/example.env`.
- SQLite persistence via `node:sqlite`; no external database service in the baseline.

## 8. Governance documents observed

`AGENTS.md` (agent contract), `SECURITY.md`, `CHANGELOG.md` (72 KB, wave log with
honest-delivery corrections), `ROOT-STRUCTURE-MANIFEST.md`, `docs/README.md`,
`docs/BLOCKED-CAPABILITIES.md`, program board under `docs/security/` (mission
register, phase status board, S12 gap closure), ADR-0001 (documentation rule:
update docs in the narrowest right place), merge-queue runbook.

## 9. Discovery-phase conclusions feeding the A–L plan

1. The P0 authorization defect (ROLE_RANK unenforced) is real, reproducible, and the
   fix is already ported byte-exact onto `pr/role-rank-guard` — the remaining work is
   evidence completion (this round) and owner-side merge.
2. The P0 CI defect has a confirmed root cause and an in-repo proposal; the blocker is
   the workflow-write permission boundary, not engineering.
3. `security/ns-m-006-trustee-wave` contains valuable hardening but is based on a
   stale main (re-adds the `hooks-part2.ts` placeholder and the corrupted 16-byte
   `Hooks.test.tsx` that main already fixed) — must not be merged without a re-port.
4. The test surface is executable without any package installation for the API service
   (pure Node built-ins) and via pip for the engines — real execution is cheap and
   reproducible, which shaped Phase C/D evidence gathering.
