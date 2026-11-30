import { expect, test } from "@playwright/test";
import { ensureSignedIn } from "./admin-auth.helper";

/**
 * M01 Territory Registry — real end-to-end slice against the live API
 * (blueprint §8, ADR-0014). No route mocks: real services/api + SQLite
 * persist the registry rows.
 */
test("territories: register, list, edit, archive and restore persist through the real API", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/territories");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const code = `E2E-T-${Date.now()}`;
  const name = `E2E Territory ${Date.now()}`;

  await page.getByRole("button", { name: /افزودن قلمرو|add territory/i }).click();
  await page.getByLabel(/کد یکتا|unique code/i).fill(code);
  await page.getByLabel(/نام|name/i).fill(name);
  await page.getByLabel(/نوع|type/i).selectOption("watershed");
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(page.getByText(name)).toBeVisible();
  await expect(page.getByText(code)).toBeVisible();

  // Edit the name; the code is immutable after creation (disabled input).
  await page.getByRole("button", { name: /ویرایش|edit/i }).first().click();
  await page.getByLabel(/نام|name/i).fill(`${name} v2`);
  await page.getByRole("button", { name: /ذخیره|save/i }).click();
  await expect(page.getByText(`${name} v2`)).toBeVisible();
  await expect(page.getByText(code)).toBeVisible();

  // Archive (not delete): the registry keeps provenance, status flips.
  const row = page.getByRole("row", { name: new RegExp(code) });
  await row.getByRole("button", { name: /آرشیو|archive/i }).click();
  await expect(row).toContainText("archived");

  // Restore.
  await row.getByRole("button", { name: /بازگردانی|restore/i }).click();
  await expect(row).toContainText("active");
});

test("territories: the registry disclosure names ADR-0014 and no GIS claim", async ({ page, context }) => {
  await ensureSignedIn(context);
  await page.goto("/platform/territories");
  await expect(page.getByText(/ADR-0014/)).toBeVisible();
  await expect(page.getByText(/تحلیل مکانی|spatial analysis/i)).toBeVisible();
});