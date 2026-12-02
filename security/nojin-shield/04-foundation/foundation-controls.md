# 04 — Security Foundation Controls (S4 output, first slice — AC-11 groundwork)

**Date:** 2026-12-03 · **Mission:** NS-M-005 · **Basis:** S0 baseline (AS-14, F-02/R-02),
S1 threat model (scenario F), GOV-03 layers L04/L06/L13, program §۱۱ (tool selection is
a deliberate decision, never a silent install). This slice registers the *base controls*
that every later phase assumes, with their witnesses, and records what stays open.

## ۱. What S4 means in this repository

S4 ("کنترل‌های پایه") is the layer beneath identity, API and data security: the
credential-handling rules, the environment surface and the dependency base. The S0
baseline already recorded the strong foundations that exist (fail-closed auth, scrypt
passwords, hashed session tokens, secrets never committed — all test-covered). This
slice completes the *documented* half of that foundation and hardens the one registered
supply-chain residual that was closable in-repo.

## ۲. Control inventory (first slice, with witnesses)

| # | Control | Witness (committed, reproducible) | State |
|---|---|---|---|
| 1 | Secrets are environment-only: the API refuses to seed/run without env credentials and never prints them (`NOJIN_OWNER_EMAIL/PASSWORD`, `NOJIN_PLATFORM_OWNER_EMAILS`, …) | `services/api/scripts/seed-owner.mjs`; `owner-seed.test.mjs` | `IMPLEMENTED` / `TESTED` |
| 2 | No secret ever enters the repository: a local gate scans every git-tracked file for token signatures, private-key blocks, credentials-in-URL and entropy-gated secret-named literals (exit 1 on findings) | `scripts/security/scan-secrets.mjs` + tests, wired into `test:arch` (P2 gate) | `IMPLEMENTED` / `TESTED` (1634 files scanned, 0 findings on 2026-12-02) |
| 3 | The environment surface is enumerated and documented — every `NOJIN_*` variable the API and scripts read, with its purpose and failure mode | §۳ of this document (new — closes the "unknown injection surface" half of AS-14) | `IMPLEMENTED` (documentation) / `TESTED` by the suites that consume each variable |
| 4 | JS dependency base is frozen: `pnpm-lock.yaml` + `--frozen-lockfile` in the verify chain and the proposed CI | `pnpm-lock.yaml`; `docs/workflows/verify.yml.proposed` (P1 apply pending — owner) | `IMPLEMENTED` / CI mirror pending F-01 |
| 5 | Python test-dependency base is pinned to exact, locally-verified versions (`pytest==9.0.2`, `httpx==0.28.1`) — the unpinned-PyPI residual of F-02/R-02 is closed for the `[test]` extras | `engines/hydroma/pyproject.toml`, `engines/ai-workforce/pyproject.toml`; `pytest engines/hydroma/tests` = 1548 passed, `engines/ai-workforce/tests` = 99 passed (2026-12-03, after `pip install -e "engines/hydroma[api,test]"` resolved the pins) | `IMPLEMENTED` / `TESTED` |
| 6 | Session/cookie base controls (HttpOnly + SameSite + Secure, opaque token, SHA-256 stored, expiry sweep) | `auth.mjs`; `cookie.test.mjs`, `security.test.mjs` (S0 rows, re-listed here as S4 foundation) | `IMPLEMENTED` / `TESTED` |
| 7 | Local security gates are wired into one chain (`test:arch`) so no gate can be skipped silently: secrets scan, SBOM, API surface, **authorization matrix (S6)**, backup, **restore drill (S15)**, **security-events report (S14)**, host header tests | root `package.json` `test:arch` | `IMPLEMENTED` / `TESTED` (54 node:test cases, 2026-12-03) |

## ۳. Environment surface (the documented AS-14)

| Variable | Consumer | Purpose | Misconfiguration behaviour |
|---|---|---|---|
| `NOJIN_DB` | `services/api/src/db.mjs`, security scripts | SQLite file path | falls back to `databases/api/nojin.db` |
| `NOJIN_OWNER_EMAIL` / `NOJIN_OWNER_PASSWORD` | seed script | owner bootstrap | seed refuses to run without them; values never printed |
| `NOJIN_PLATFORM_OWNER_EMAILS` | capability gate | payments/HIC allowlist | empty list disables decisions (fail-closed) |
| `NOJIN_ORIGINS` | CORS | browser origin allowlist | falls back to localhost defaults |
| `NOJIN_RATE_LIMIT_MAX` / `NOJIN_RATE_LIMIT_WINDOW_MS` / `NOJIN_RATE_LIMIT_DISABLED` | `createRateLimiter` | per-IP limiter | invalid config fails safe (limiter enabled) |
| `NOJIN_PUBLIC_COMPUTE_RATE_MAX` / `NOJIN_PUBLIC_METADATA_RATE_MAX` (+ `_WINDOW_MS`) | public buckets | abuse limits on open routes | env-tunable, documented defaults |
| `NOJIN_MFA_ENFORCEMENT` (`optional`/`required`), `NOJIN_MFA_RATE_*` | dispatch loop, MFA routes | S5 gate | `required` additionally blocks privileged write-role accounts without MFA (owner pre-deployment switch) |
| `NOJIN_TRUST_PROXY` / `NOJIN_COOKIE_SECURE` | client ip / cookie flags | proxy-aware Secure | secure auto-default, proxy-aware |
| `NOJIN_HYDROMA_URL` / `NOJIN_HYDROMA_TIMEOUT_MS` / `NOJIN_HYDROMA_POLL_MS` / `NOJIN_HYDROMA_TOKEN` | engine gateway | engine HTTP contract | URL validated by `assertSafeGatewayUrl` (fail-closed) |
| `NOJIN_HYDROMA_PYTHON` | exec adapter | worker interpreter | falls back to engine venv |
| `NOJIN_HYDROMA_EXEC_TIMEOUT_MS` / `NOJIN_HYDROMA_MAX_CONCURRENT` / `NOJIN_HYDROMA_STALE_MS` / `NOJIN_HYDROMA_STDERR_CAP_BYTES` (new, S12 G4) | exec adapter / reconcile | worker bounds | minimum caps enforced in code |
| `PORT` | server | bind port | binds `127.0.0.1` by default |

No secret manager exists and the production injection method is still UNKNOWN (U-06)
— that stays an owner decision (P6) and is not claimed here.

## ۴. Dependency base — decision and residual

- **JS:** frozen lockfile only; no floating ranges at install time. Adding/upgrading a
  dependency is a deliberate review act (AGENTS.md §۴), never a silent refresh.
- **Python `[test]` extras:** pinned exact (`pytest==9.0.2`, `httpx==0.28.1`) in this
  slice — an unpinned test runner is a silent floating supply-chain dependency and the
  registered SCA residual (P2 doc, NS-M-002) is closed for the exercised extras.
- **Residual (registered, not silently fixed):** the `[api]` (`fastapi`,
  `uvicorn[standard]`, `httpx`), `[connect]` (`pystac`) and `[raster]` (`rasterio`)
  extras stay unpinned by recorded decision — they are optional runtime extras not
  exercised by any in-repo suite, and version selection there is a program §۱۱
  tool decision (owner-gated). SCA tooling itself (OSV-Scanner/Trivy) remains the
  §۱۱ selection for a later S16 wave; nothing was installed in this wave.

## ۵. Honesty note

S4 is `IMPLEMENTED` (first pass) — nothing here is claimed `VALIDATED` (program §۴۳;
the §۴۹ independent review is still pending for every mission). AC-11 (secret
management review) is *groundworked* by rows 1–3 and stays open until the production
injection method (U-06) exists. AC-19/AC-20 remain open until CI visibility (F-01/P1,
owner one-step) and the §۱۱ tool selections land.
