# 15 — Incident Response & Recovery (S15 output, first slice — R-07 second half)

**Date:** 2026-12-03 · **Mission:** NS-M-005 · **Basis:** S0 risk R-07 ("data loss / DB
compromise without recovery — backup + restore test"), program §۱۴ (severity ladder),
GOV-03 layers L11/L12, S10 backup gate (NS-M-004). The S10 wave shipped the *backup*
half; this slice ships the *restore* half and the response plan that ties them
together. Nothing here claims a live incident drill with real traffic — the rehearsal
is a local, evidence-producing round trip.

## ۱. Severity ladder (program §۱۴, verbatim anchors)

| Severity | Response target | Examples in this ecosystem |
|---|---|---|
| Critical | containment ≤ 24 h | DB file theft/compromise; a public write surface outside the allowlist; platform-owner account takeover; payment/HIC capability abuse (once activated) |
| High | ≤ 72 h | credential-stuffing burst (DR-01/02); engine integrity anomalies; CI supply-chain event; `main` rewritten unreviewed |
| Medium | ≤ 30 days | rate-limit abuse patterns; data mass-mutation (DR-09); backup drill parity failure |
| Low | ≤ 90 days | header drift, documentation gaps, non-critical dependency findings |

With an active exploit against a critical public asset, containment is immediate
(program §۱۴) — the kill-switch and capability-gate controls are the in-repo levers.

## ۲. Roles (program §۲۰ — the agent is never the incident owner)

- **Incident commander:** the repository owner (or their delegate). Every sensitive
  action — firewall, data deletion, architecture/role/DB/infrastructure change,
  production release, backup deletion, security-policy change — requires the owner's
  human approval; no agent may take it.
- **Executor (this agent):** audit, evidence, documentation, in-repo code fixes within
  mission scope; prepares the incident report; never holds secrets or infrastructure
  access (verified repeatedly — the integration has no `workflows` scope, 403 × 7).
- **Independent reviewer:** per program §۴۹, reviews evidence after the fact.

## ۳. Playbooks (registered)

| Playbook | Trigger | Steps (summary) | Witness |
|---|---|---|---|
| PB-01 Data recovery | DB lost/corrupt/compromised | 1. stop writes; 2. `pnpm run security:restore --verify <snapshot>`; 3. restore to a staging path, NOT over the live file; 4. parity-check vs expectations; 5. owner approves; 6. swap in; 7. record in §۵ drill log | `scripts/security/db-restore.mjs`; `db-restore.test.mjs` |
| PB-02 Recovery rehearsal (scheduled) | monthly | `pnpm run security:restore --drill` on the live path — backup → restore into temp → parity vs live; drill never writes the live DB | wired into `test:arch` (2026-12-03: PASS, tables parity-equal on fixture DBs; real-data drill recorded in §۵ when a deployed DB exists) |
| PB-03 Backup retention | weekly | `pnpm run security:backup --keep 7` (S10 gate: verified snapshots only, corrupt copy deleted, never counted) | `scripts/security/db-backup.mjs`; `db-backup.test.mjs` |
| PB-04 `main` integrity incident | force-push/unreviewed write suspected | 1. freeze pushes (owner); 2. diff `git log` vs the authorization-matrix/audit evidence; 3. revert via explicit commit (no history rewrite); 4. close with branch-protection runbook (P3, owner) | `16-devsecops/P3-branch-protection-runbook.md` |
| PB-05 Agent misbehaviour | agent acts beyond mission scope | agent registry AIR-001 kill-switch runbook: revoke the integration's scopes, review commits, re-run the verify chain | `13-agent-security/agent-registry.md` |
| PB-06 Authentication incident | DR-01/02/03/04 fires | 1. owner review of `pnpm run security:events --since 24h` JSON; 2. enforce MFA switch (owner pre-deployment decision); 3. revoke sessions via the admin surface; 4. post-mortem with detection-rule tuning | `14-monitoring/detection-rules.md`; `auth-security-events.test.mjs` |

## ۴. The restore gate (what PB-01/PB-02 actually prove)

`db-restore.mjs` is fail-closed end to end:

1. `PRAGMA integrity_check` must return exactly `ok` on the source snapshot — anything
   else aborts the restore;
2. the copy is staged (`*.restoring`) and re-verified before an atomic rename — a
   partial restore can never appear at the target path;
3. an existing target is never clobbered without an explicit `--force`;
4. parity counts every table source-vs-restored — a snapshot that lost rows FAILS,
   and the drill's decisive witness is parity between the **live** database and the
   restored copy (backup↔restored equality alone would be a byte-copy tautology);
5. rehearsal artifacts are deleted after evidence capture; the snapshot itself stays.

## ۵. Drill log (evidence, per program §۳۹ "Backup Restore Testing")

| Date | Command | Result |
|---|---|---|
| 2026-12-03 | `node --test scripts/security/db-restore.test.mjs` (5 tests incl. full drill round trip on a fixture DB) | PASS — restore identical, parity equal, live file untouched |
| 2026-12-03 | `pnpm run test:arch` (includes the restore suite) | PASS — 54/54 |
| 2026-12-03 | `pnpm run security:restore --drill --db <scratch 5-row DB> --out <tmp>` | PASS — 1 table restored, parity equal, exit 0 (CLI smoke evidence; timestamps UTC) |

No real-data drill exists yet (no deployed database — U-01). The first real-data drill
is the owner's post-deployment act and will be recorded here.

## ۶. Honesty note

S15 is `IN_PROGRESS` (first slice): the restore path and the response plan exist and
are test-covered locally; drills are fixture-scale. AC-17 (incident response tested)
and AC-18 (backup restore tested) remain open until a real deployment exercises them
(P6/U-01 — owner-gated). No incident has occurred; none is simulated as having
occurred.
