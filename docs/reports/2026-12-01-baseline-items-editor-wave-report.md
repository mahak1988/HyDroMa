# Report — baseline items editor wave: the §21.1 items entry UI in the MRV workspace

**Date:** 2026-12-01 (UTC)
**Prepared on:** `main` over `112695d9` (direct main work — no feature branch)
**Authorization:** owner directive — continue from where the previous session was
cut off and fully implement the program on the `main` branch only.

## 1. What this wave delivers

The 2026-11-30 territory-mrv-ui wave report (§4) recorded exactly one
immediately actionable engineering follow-up: the **baseline `items` entry UI**
— the ADR-0014 API supports up to 100 structured baseline items
(`topic`/`value`/`unit`/`source`/`method`/`quality`), but the MRV workspace
created baselines without any item surface. This wave closes that gap.

### 1.1 The items editor (baseline dialog, `/platform/mrv` → Baselines)

- **Add / remove item rows** inside the baseline dialog; each row carries:
  - `topic` (required, ≤80, trimmed);
  - `value` (required, numeric, `inputMode="decimal"`, parsed with the same
    plain `Number()` convention the report-values dialog establishes);
  - `unit` (required, ≤20);
  - `source` — a select over the module's existing measurement-source
    vocabulary (`measurement`/`estimate`/`model`/`satellite`/`sensor`/
    `user_entry`), defaulting to `user_entry` like the backend default;
  - `method` (optional, ≤120) and `quality` (optional, ≤120).
- **Client-side validation mirrors the backend gate verbatim** (§21.1):
  - a row that is completely empty is dropped on save (it never reaches the
    API);
  - an incomplete or over-limit row (missing topic/value/unit, a non-finite
    value, or a string over its cap) blocks the submit and surfaces the gate
    message ("هر مورد باید موضوع، مقدار عددی و واحد داشته باشد. / Every item
    needs a topic, a numeric value and a unit.");
  - the add-item button disappears at the 100-item API limit.
- **Inspectability without a backend change:** the baselines table's items cell
  now carries the persisted items as a `title` summary
  (`topic = value unit · …`) — a registered baseline's items are visible in the
  same view that already showed the count.
- All new strings ship in fa/en/ar; the aria-labels are numbered per row
  (`موضوع 1`, `مقدار 1`, …) so screen readers and tests can address each field.

### 1.2 Contract layer — deliberately untouched

`packages/api-client` already carried the typed `items` payload on
`MrvBaselineCreateInput` and `MrvBaseline`, and `services/hooks.ts` already
forwarded it. **Zero changes** in `packages/`, `services/` and `engines/` —
the wave is purely the recorded UI follow-up, keeping the legal coupling chain
(UI → api-client → `/v1/mrv/baselines` → SQLite) exactly as merged.

## 2. Files changed

| File | Change |
|---|---|
| `apps/platform/src/sections/science/MrvModule.tsx` | the items editor (form state, §21.1-mirroring validation, submit payload, items `title` summary on the table cell, 12 new fa/en/ar strings) |
| `apps/platform/tests/unit/services/MrvModule.test.tsx` | +3 unit tests (complete-item payload asserted verbatim; incomplete row blocked client-side; empty rows → `items: []`) |
| `apps/platform/tests/mrv.spec.ts` | +1 real e2e test (baseline with one structured item, round-trip asserted on the row's items summary) |
| `CHANGELOG.md`, `docs/blueprint/GOALS-STATUS-MATRIX.md` | this wave's records (matrix → v7, G10 evidence) |
| `docs/reports/2026-12-01-baseline-items-editor-wave-report.md` | this report |

## 3. Evidence (local run, 2026-12-01, main `112695d9`, Node 24.22.3)

| Command | Result |
|---|---|
| `pnpm run typecheck` | green |
| `pnpm run lint` | 0 warnings / 0 errors (440 files) |
| `pnpm run check:boundaries` | OK — 608 files / 21 units |
| `pnpm run check:arch` | OK — 39 files |
| `pnpm run test:arch` | 14/14 |
| `pnpm run check:tokens` | OK — 736 files |
| `pnpm run test` | unit **592/592** (+3) |
| `pnpm run test:api` | **173 pass / 0 fail / 4 skipped** |
| `pnpm run build:all` + `pnpm run check:bundle` | all apps built; bundle budget OK |
| `pnpm exec playwright test mrv.spec.ts` (real API :8000 + dev server :5181, bundled Chromium v1255) | **4 passed / 0 failed** — including the new baseline-items round-trip |

The e2e run exercised the real chain: the item entered in the dialog is
persisted through `/v1/mrv/baselines` into SQLite and returns in the row's
items summary — not a mocked flow.

## 4. What remains (owner-gated or later waves)

- Apply `docs/workflows/verify.yml.proposed` to `.github/workflows/verify.yml`
  (owner action). **Attempted on 2026-12-01 with the owner's GitHub
  integration and refused again** — `403 Resource not accessible by
  integration` on `PUT /contents/.github/workflows/verify.yml` (the
  integration lacks the `workflows` permission even under the owner
  identity; the fourth recorded refusal after 2026-11-28 and the two on
  2026-11-29). The sync therefore remains a manual owner step: either copy
  the proposed file over `.github/workflows/verify.yml` in the GitHub UI, or
  grant the GitHub App the `workflows` permission for this repository and
  re-run the sync.
- Mapping shape vs worker contract reconciliation (witness report §3 — owner
  decision for `contracts/` stabilization).
- Real owner data (کشت و صنعت دشت امید نارون) to make MRV/territory rows real.
- EDI opt-in source integration; ai-workforce execution-plane activation
  (requires an owner decision and a new ADR).
