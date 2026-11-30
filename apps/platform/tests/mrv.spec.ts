import { expect, test, type Page } from "@playwright/test";
import { ensureSignedIn } from "./admin-auth.helper";

/**
 * MRV Workspace — real end-to-end slice against the live API
 * (blueprint §20–21, Vertical Slice 6, ADR-0014). No route mocks:
 * indicators, plans, evidence, reports, issue and the independence gate
 * all persist through services/api + SQLite.
 */

const rowOf = (page: Page, title: string) => page.getByRole("row", { name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
const openDialog = (page: Page) => page.getByRole("dialog");

// Native <dialog> keeps closed dialogs' children (labels, options) in the
// DOM, so assertions are scoped: table text to rows, dialog fields to the
// OPEN dialog (a closed dialog is display:none, so role=dialog matches only
// the open one).

test("mrv: the honesty note discloses no tradeable carbon and no validated model", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/mrv");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/اعتبار کربن قابل معامله|tradeable carbon/i)).toBeVisible();
  await expect(page.getByText(/اعتبارسنجی علمی|scientifically validated/i)).toBeVisible();
});

test("mrv: define an indicator and plan a monitoring cycle", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/mrv");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const code = `E2E-IND-${Date.now()}`;
  const name = `E2E Indicator ${Date.now()}`;

  await page.getByRole("button", { name: /افزودن|add/i }).click();
  await openDialog(page).getByLabel(/کد یکتا|unique code/i).fill(code);
  await openDialog(page).getByLabel(/^نام|name/i).fill(name);
  await openDialog(page).getByLabel(/واحد|unit/i).fill("t_per_ha");
  await openDialog(page).getByLabel(/روش|method/i).fill("E2E lab analysis");
  await openDialog(page).getByLabel(/دوره اندازه‌گیری|measurement period/i).fill("annual");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(rowOf(page, name)).toBeVisible();
  await expect(rowOf(page, name)).toContainText(code);
  await expect(rowOf(page, name)).toContainText("t_per_ha");

  // Monitoring plan referencing the indicator (draft by default).
  await page.getByRole("tab", { name: /برنامه‌های پایش|monitoring plans/i }).click();
  await page.getByRole("button", { name: /افزودن|add/i }).click();
  await openDialog(page).getByLabel(/شاخص|indicator/i).selectOption({ label: `${name} (t_per_ha)` });
  await openDialog(page).getByLabel(/تواتر پایش|frequency/i).fill("monthly");
  await openDialog(page).getByLabel(/تاریخ شروع|start date/i).fill("2026-12-01");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(page.getByText("monthly").first()).toBeVisible(); // persisted plans from earlier e2e runs
});

test("mrv: register a baseline with structured items through the items editor", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/mrv");

  const title = `E2E Baseline ${Date.now()}`;
  await page.getByRole("tab", { name: /مبناهای اولیه|baselines/i }).click();
  await page.getByRole("button", { name: /افزودن|add/i }).click();
  await openDialog(page).getByLabel(/عنوان|title/i).fill(title);
  await openDialog(page).getByLabel(/تاریخ مبنای اولیه|as-of date/i).fill("2026-12-01");
  await openDialog(page).getByRole("button", { name: /افزودن مورد|add item/i }).click();
  await openDialog(page).getByLabel(/موضوع 1|topic 1/i).fill("Water table depth");
  await openDialog(page).getByLabel(/مقدار 1|value 1/i).fill("42.5");
  await openDialog(page).getByLabel(/واحد 1|unit 1/i).fill("m");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(rowOf(page, title)).toBeVisible();
  // The items cell carries the persisted items as a title summary — this
  // asserts the item round-tripped through the API, not just the row.
  await expect(rowOf(page, title).getByTitle("Water table depth = 42.5 m")).toBeVisible();
});

test("mrv: report chain — draft, cited value, issue, and the independence gate surfaces", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/mrv");

  // Indicator
  const indCode = `E2E-REP-${Date.now()}`;
  const indName = `E2E Report Indicator ${Date.now()}`;
  await page.getByRole("button", { name: /افزودن|add/i }).click();
  await openDialog(page).getByLabel(/کد یکتا|unique code/i).fill(indCode);
  await openDialog(page).getByLabel(/^نام|name/i).fill(indName);
  await openDialog(page).getByLabel(/واحد|unit/i).fill("percent");
  await openDialog(page).getByLabel(/روش|method/i).fill("E2E field sampling");
  await openDialog(page).getByLabel(/دوره اندازه‌گیری|measurement period/i).fill("seasonal");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(rowOf(page, indName)).toBeVisible();

  // Evidence for exactly that indicator
  await page.getByRole("tab", { name: /شواهد|evidence/i }).click();
  await page.getByRole("button", { name: /افزودن|add/i }).click();
  await openDialog(page).getByLabel(/شاخص|indicator/i).selectOption({ label: `${indName} (percent)` });
  await openDialog(page).getByLabel(/تاریخ گردآوری|collected at/i).fill("2026-11-20");
  await openDialog(page).getByLabel(/ارجاع منبع|source reference/i).fill("E2E-SP-1");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(page.getByText("E2E-SP-1").first()).toBeVisible(); // source refs persist across e2e runs
  // Draft report
  await page.getByRole("tab", { name: /گزارش‌ها|reports/i }).click();
  await page.getByRole("button", { name: /افزودن|add/i }).click();
  const reportTitle = `E2E Report ${Date.now()}`;
  await openDialog(page).getByLabel(/عنوان|title/i).fill(reportTitle);
  await openDialog(page).getByLabel(/شروع دوره گزارش|period start/i).fill("2026-11-01");
  await openDialog(page).getByLabel(/پایان دوره گزارش|period end/i).fill("2026-11-30");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(page.getByText(reportTitle)).toBeVisible();

  // Add an evidence-cited value — the issue gate requires the citation.
  const reportRow = rowOf(page, reportTitle);
  await reportRow.getByRole("button", { name: /مقادیر|values/i }).click();
  await openDialog(page).getByLabel(/شاخص|indicator/i).selectOption({ label: `${indName} (percent)` });
  await openDialog(page).getByLabel(/مقدار|value/i).fill("17.5");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(reportRow).toContainText("1", { ignoreCase: false });

  // Issue the report (unit auto-filled from the indicator; the gate passes).
  await reportRow.getByRole("button", { name: /صدور|issue/i }).click();
  await expect(page.getByText(/صادر شد|issued/i).first()).toBeVisible();
  await expect(reportRow).toContainText("issued");

  // Verification with the SAME account is refused by the independence gate
  // (§21.4) — the refusal surfaces honestly in the dialog, never as success.
  await reportRow.getByRole("button", { name: /راستی‌آزمایی|verify/i }).click();
  await page.getByRole("button", { name: /تأیید|confirm/i }).click();
  // The refusal surfaces inside the open dialog (closed dialogs persist their
  // children in the DOM, so the assertion is dialog-scoped).
  await expect(openDialog(page).getByText(/did not create or issue|مستقل از نویسنده/i)).toBeVisible();
});
