# P2 — Local DevSecOps gates (S16 slice, delivered 2026-12-02)

**Priority:** P2 in the S1 ranking (`03-threat-models/S1-threat-model.md` §4) ·
**Finding:** F-02 (no SAST/SCA/secret-scanning/SBOM) · **Mission:** NS-M-002.

## What exists now (all stdlib-only, all tested)

| Gate | Command | What it does | Tests |
|---|---|---|---|
| Secret scanning | `pnpm run security:secrets` | Scans every git-tracked file for high-confidence token signatures (AWS/GitHub/OpenAI-style/Slack), private-key blocks, credentials-in-URL, and entropy-gated secret-named literals. Exit 1 on findings. | `scripts/security/scan-secrets.test.mjs` (5) |
| SBOM | `pnpm run security:sbom` | Emits CycloneDX 1.5 JSON to `artifacts/sbom.json` from `pnpm-lock.yaml` (frozen), workspace manifests and `engines/*/pyproject.toml`. Current repo → 285 components. | `scripts/security/generate-sbom.test.mjs` (5) |
| API-surface guardrail | `pnpm run security:api-surface` | Classifies every `route(` registration; FAILS if a public route exists outside the 10-entry reviewed allowlist (NS-P03). `--write` regenerates the committed inventory. | `scripts/security/check-api-surface.test.mjs` (5) |

All three test files are wired into `pnpm run test:arch`, so they run inside the
local verify chain today and inside CI the moment `docs/workflows/verify.yml.proposed`
is applied to `.github/workflows/verify.yml` (the P1 one-step, pending owner action).

## Scope honesty

- v1 secret scanning prefers **false negatives over a noisy gate**: entropy-only
  detection without a name hint is registered as future work; lockfiles are excluded
  (pnpm integrity hashes are hex digests by design).
- The SBOM is a **flat inventory** (no transitive Python resolution); Python deps are
  currently declared unpinned in the engines — that residual SCA finding stays open in
  the S0 register until pinning/SCA tooling lands (S16 later waves).
- SCA (OSV-Scanner/Trivy), DAST (OWASP ZAP) and gitleaks remain the program §۱۱ tool
  selections for later S16 waves; nothing was installed in this wave.

## Self-scan evidence (2026-12-02)

`node scripts/security/scan-secrets.mjs` → **1634 files scanned, 0 findings** (PASS).
The scanner's false-positive tuning is documented in the script header: the OpenAI
`sk-` signature requires a word boundary (so `task-execution-scheduling` never fires)
and secret-named literals require ≥ 3.8 bits/char entropy (machine-generated tokens
measure ≥ ~4.0; human-readable fixture passwords ~3.3–3.7). Test fixtures for the
scanner itself are assembled from split parts so no complete token literal is ever
committed.
