# Mission Report — NS-M-003

**MISSION ID:** NS-M-003 · **NAME:** Next wave: S7 response security headers (first
slice) + S12 engine security test plan (AC-13) + P1 verify.yml apply attempt ·
**PHASES:** S7 (first slice), S12 (first pass) · **DATE:** 2026-12-02 · **BASE:**
main `8620d2dc` · **STATUS:** COMPLETED (independent review pending per §۴۹) ·
**RESULT:** PASS_WITH_LIMITATIONS

## OBJECTIVE

Execute the owner's directive «موج بعدی را اجرا کنید» as the next wave of the S1
priority ranking P1–P7. NS-M-002 closed the first slices of P2/P3/P4/P5/P7 and S3;
the remaining agent-executable items this wave are the second half of P5 — the
engine security test plan (AC-13, S12), the first slice of frontend/response
security (F-09, S7) — and the standing P1 one-step (apply
`docs/workflows/verify.yml.proposed` verbatim to `.github/workflows/verify.yml`),
attempted again after the sixth recorded 403 in case the owner has since granted
the App the `workflows` scope.

## SCOPE

`services/api/src/server.mjs` (SECURITY_HEADERS in the shared JSON writer + 204
preflight); `scripts/unified-serve.mjs` (behavior-preserving factory refactor +
header set); `services/api/tests/security-headers.test.mjs` (new);
`scripts/unified-serve.test.mjs` (new, wired into `test:arch`);
`package.json` (test:arch wiring only);
`security/nojin-shield/12-hydroma-security/engine-security-test-plan.md` (new);
`security/nojin-shield/README.md` (index update); `CHANGELOG.md`.

## NON-SCOPE

No payment runtime (AGENTS.md §3 unchanged); no HIC activation; no new branches
(owner directive: `main` only); no tool installs (fuzzing/SCA tooling stays behind
program §۱۱ selection — plan gaps G2/G4 registered, not silently implemented);
no infrastructure/DNS/TLS changes (HSTS deliberately not set by the app —
TLS-terminating layer is undocumented, U-01/U-06); no route changes (API surface
inventory unchanged: 153 routes, 10 public).

## TASKS DELIVERED

1. **S7 first slice — response security headers (F-09).** Every API JSON response
   (success, error, rate-limited, preflight 204) now carries
   `x-content-type-options: nosniff`, `x-frame-options: DENY`,
   `referrer-policy: no-referrer` and
   `content-security-policy: default-src 'none'; frame-ancestors 'none'`; callers
   may override per response (headers spread last). The unified production host
   pins `referrer-policy: strict-origin-when-cross-origin` on every static, 404,
   500, 301 and proxy-failure response, adds `nosniff` to the text/JSON error
   paths, and gives HTML responses `x-frame-options: DENY` plus the inline-safe
   CSP subset `frame-ancestors 'none'; object-src 'none'; base-uri 'self'` —
   `script-src 'self'` is deliberately NOT registered because the platform entry
   page uses an inline bootstrap script and a strict value would break the build;
   recorded as a conscious limitation.
2. **S12 first pass — engine security test plan (AC-13, P5 second half).**
   `12-hydroma-security/engine-security-test-plan.md`: ten control→witness rows
   citing only committed suites, an adversary-action coverage matrix, four
   registered gaps (OS-level per-run quotas G1, fuzzing G2, dataset-poisoning
   adversarial tests G3, uncapped worker log volume G4) and extension rules.
3. **P1 — the one-step apply** attempted after this wave's push, per the owner's
   standing directive; outcome recorded honestly in the CHANGELOG addendum and
   below (APPLY OUTCOME section).

## SECURITY CONSTRAINTS RESPECTED

NS-P03 (no new public route; allowlist unchanged — `check-api-surface` PASS 153/10);
NS-P04/P05 (no auth-surface change; headers only); NS-P08 (fail-secure paths
untouched); NS-P11 (every claim cites a committed test or script); §۳۳
developer-agent rules (no secrets access; workflow write attempted only where the
owner directed, refusal recorded honestly if it recurs).

## EVIDENCE REQUIREMENTS — MET

- API headers: `services/api/tests/security-headers.test.mjs` — 5 passing (200
  route, error paths, preflight, 429 keeping `retry-after`, HSTS deliberately
  absent).
- Host headers: `scripts/unified-serve.test.mjs` — 5 passing (HTML CSP subset,
  asset scoping, 404 + 502, raw-wire path traversal rejected, 301 policy).
- Regressions: full API suite 210 passing / 0 failing (4 pre-existing skips,
  Node 24); `test:arch` 34 passing (incl. the 5 new host tests);
  `architecture-guardrails` OK (44 files); `check-boundaries` OK (609 files /
  21 units); `scan-secrets` 1651 files / 0 findings; `check-api-surface` PASS.

## TEST REQUIREMENTS

Local verification before push (Node 24, in-memory SQLite): full API suite,
`test:arch` (incl. the new file), guardrails, boundaries, api-surface, secrets.
CI observation of this wave's push is appended to `CHANGELOG.md` (the old
workflow still runs until the P1 one-step lands, if it lands).

## ACCEPTANCE CRITERIA

AC-08 extended (hardening headers on the sensitive API surface), AC-09 advanced
(S7 first slice with witnesses), AC-13 advanced (test plan issued; the criterion
itself remains OPEN until validation per §۴۳). Nothing claimed VALIDATED.

## APPLY OUTCOME (P1)

Recorded in the CHANGELOG addendum after the attempt — either the workflow file
was replaced verbatim (then the full verify chain runs in CI and this wave's
gates become observable), or the write was refused again and the refusal is the
record, with the owner-side one-step fix (Settings → Applications → grant the
`workflows` permission to the `mahak1988/HyDroMa` integration, or apply the
proposal file manually).

## RISKS ACCEPTED / REGISTERED

- The inline-safe CSP subset (no `script-src`) is weaker than a full strict CSP;
  closing that needs a build-time nonce/hash pipeline — registered, not silently
  attempted.
- `unified-serve.mjs` was refactored into an exported factory for testability;
  production behaviour (defaults, routes, responses) is unchanged and covered by
  the committed tests.

## LIMITATIONS (honest)

1. Independent reviewer (§۴۹) has not run — COMPLETED, not REVIEWED/VALIDATED.
2. HSTS and a strict `script-src` CSP depend on deployment facts the owner has
   not provided (U-01/U-06) — open by record.
3. S12 gaps G1–G4 are registered, not fixed.
4. CI mirror of every gate above remains dark if the P1 apply is refused again.
