# S1 — Threat Model (Mission NS-M-001, first pass)

**Date:** 2026-12-02 · **Basis:** S0 baseline (`01-discovery/S0-security-discovery-baseline.md`); program §۶. Unknowns U-01…U-07 are carried forward. This model must be re-issued whenever the architecture changes.

## 1. Trust boundaries (observed)

```text
[BROWSER] --cookie session/CSRF--> [API (AS-05)] --spawn+manifest--> [EXEC WORKER (AS-07)]
    |                                  |                                     |
    |                          [SQLite DB (AS-06)]                    [python3, stdlib only]
[ANYONE] --public read--> [GitHub repo (AS-13)] --Actions--> [CI runners (AS-12)]
                                     ^                            |
[DEV AGENT (AS-16)] --contents write, no workflows--> main ---+   +-- npm/PyPI (T07)
[CONNECT (AS-10)] --egress w/ SSRF guard--> [CHIRPS/ERA5/Sentinel-2]
[PRODUCTION INTERNET EDGE]  = UNKNOWN (U-01)
```

Boundary 1 browser↔API: session cookie (HttpOnly/SameSite/Secure) + Origin-based CSRF rejection + CORS allowlist. Boundary 2 API↔worker: fail-closed model registry, payload caps, fingerprints, NOT_VALIDATED banner. Boundary 3 repo↔CI: Actions run on push; supply chain enters here. Boundary 4 agent↔repo: GitHub App contents-write on main, workflows denied (verified). Boundary 5 connect↔internet: SSRF-guarded egress. Boundary 6 production edge: UNKNOWN — the model assumes the worst case (direct internet exposure) until U-01 resolves.

## 2. Adversary model applied to Eco Nojin

| Code | Adversary | Realistic path against today's ecosystem | Primary defenses |
|---|---|---|---|
| T01 | Opportunistic | scans any future public endpoint; credential stuffing against `/v1/auth/*`; abuse of public science endpoints | rate limiter, fail-closed authz, payload caps; F-04 (no MFA) and F-05 raise exposure once deployed |
| T02 | Automated scanner | mass scans, known-CVE probing of npm/PyPI dependencies, header fingerprinting | SCA/patching (missing — F-02/R-02); no confirmed public web host yet (U-01) |
| T03 | AI-assisted attacker | uses LLMs to map the public repo (this very documentation corpus), craft payloads, enumerate `/v1/*` semantics | documentation is honest by design; authorization does not rely on obscurity; tenant isolation tested |
| T04 | Agentic attacker | operates an autonomous agent against endpoints/repo | no agentic surface exists toward production today; agent-side controls (§۲۱–۲۹) are PLANNED (S13) |
| T05 | Targeted attacker | targets Eco Nojin specifically once it gains visibility; spear-phishing the owner, harvesting public repo intel | owner account hardening (F-04), branch protection (F-03), monitoring (F-08) |
| T06 | Insider | misuses org membership roles (manager/admin) inside a tenant; deletes/archives records | RBAC write-gate, audit trail, role separation; no dual-control on admin actions yet (NS-P05 gap → S6/S13) |
| T07 | Supply-chain attacker | malicious npm/PyPI update, compromised Action, typosquatting | frozen lockfile; missing SCA/SBOM/signature verification (F-02/R-02) — highest-leverage open gap |
| T08 | Compromised agent | the development agent integration is subverted (prompt injection via repo/issue content, credential misuse) | scoped App permissions (no workflows); honest-recording convention; no secrets access; S13 controls (agent identity, kill switch) are the structural fix |

## 3. Scenario analysis (program §۶.۲ mapped to reality)

**A — Account theft (T01/T03/T05).** Path: credential stuffing or phishing → session theft. Existing: scrypt storage, per-IP rate limiting, HttpOnly/SameSite/Secure cookie, 7-day expiry, revocation on logout. Gaps: no MFA (F-04), no login-anomaly detection (F-08), no risk-based rotation. Priority: HIGH before any public deployment.

**B — API abuse (T01/T02).** Path: unauthenticated compute abuse (`/v1/science/*`, STAC), BOLA attempts against org-scoped routes, resource exhaustion via 1 MB bodies. Existing: fail-closed auth, tenant-isolation tests, payload caps, fingerprints. Gaps: rate-limit coverage on public routes unverified (F-05), no API inventory document, no per-endpoint authz test matrix. Priority: HIGH.

**C — Prompt injection (T03/T08).** Realistic vector today: injected instructions inside repository content (issues/PRs/README) steering the development agent; later, injected content in user data read by any future agentic feature. Existing: the agent holds no secrets access and cannot modify workflows (verified five times); sensitive ops require the owner. Gaps: no formal agent identity/policy layer, no output/tool-call validation spec (S13). Priority: HIGH (structural), MITIGATED-BY-SCOPE today.

**D — Agent misuse (T04/T08).** Path: an agent with tools escalates beyond scope. Today only the dev agent exists: repo write on main, no workflows, no secrets, no infra. The exec worker is not an agent (no tools, deterministic models). Gaps: no agent registry, no kill switch, no approval workflow (§۲۸) — all S13. Priority: MEDIUM today, HIGH before any privileged agent is connected (mirrors the owner's §۵۳ strategic decision).

**E — Database attack (T06/T07).** Path: SQLite file theft/compromise; no network listener exists. Existing: hashed passwords (scrypt), hashed session tokens, fingerprinted run records, audit trail. Gaps: no at-rest encryption, no backups (F-07/R-07). Priority: MEDIUM (dev-phase) → HIGH at deployment.

**F — Supply-chain attack (T07).** Path: malicious dependency update or compromised GitHub Action reaches CI and then any artifact. Existing: `pnpm-lock.yaml` frozen install; four first-party actions; PyPI installs unpinned (`engines/*[api,test]`, `pytest`). Gaps: no SCA, no SBOM, no action pinning by SHA, no secret scanning (F-02). Priority: **HIGHEST open gap together with F-01** (CI darkness hides any such event).

**G — HyDroMA attack (T01–T05).** Path: crafted model inputs, dataset poisoning, manifest/provenance tampering, resource exhaustion in the worker. Existing: schema/unit/bounds validation, 256 KB caps, fail-closed registry, isolated worker process, SHA-256 input/parameter/manifest/output fingerprints, immutable run transitions, `assertSafeGatewayUrl`, execution slots; `exec-worker-security.test.mjs`. Gaps: no formal engine-security test plan (AC-13), no per-run resource quota documentation. Priority: MEDIUM-HIGH (scientific-integrity asset).

**H — Infrastructure attack (T01/T02/T05).** Everything depends on U-01: with no documented deployment, this scenario is registered UNKNOWN and the model assumes direct exposure is possible the day something is deployed without S11. Priority: blocked on owner facts.

## 4. Priority ranking (drives the S-phase order)

1. **P1 — restore CI visibility** (F-01: owner one-step proposal application). Without it, no other gate is observable.
2. **P2 — DevSecOps gates** (F-02: SAST/SCA/secret-scanning/SBOM locally first, then CI).
3. **P3 — branch protection** (F-03, depends on P1).
4. **P4 — privileged-account hardening** (F-04: MFA plan, session policy — S5).
5. **P5 — public-endpoint abuse controls** (F-05 — S8) and engine security test plan (AC-13 — S12).
6. **P6 — deployment fact-gathering** (U-01/U-06) then S11/S12/S15.
7. **P7 — agent security control plane** (S13) before any privileged agent connects (§۵۳).

## 5. Honesty note

No scenario above is marked defended; states are quoted from the S0 control table. AC-03 exists with this document; AC-06…AC-15 remain open until the corresponding S-phases run with evidence.
