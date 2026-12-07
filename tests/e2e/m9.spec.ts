/**
 * P2-M9 (addendum "Kinetic text and end card", ER-12/13) done-when: words
 * pop on beats from the user's Details, the end card renders in preview and
 * export, and nothing is invented when Details are empty.
 *
 * The planner's timing math is unit-proven (tests/textPlan.test.ts) and the
 * draw code is unit-proven against a recording context
 * (tests/textLayer.test.ts) — the layer is ONE function fed to preview and
 * export by the stage, so these flows prove the sheet → store → planner →
 * project wiring, the single-undo-step rule, and the export walking the
 * frames with the card on them. Photos only + Promo (kinetic + card): no
 * analysis.
 */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { confirmLength, fixtureFiles } from "./fixtures";

const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
const batch = photos.slice(0, 4);

/** Photos only: no analysis wait. Promo carries kinetic text + the end card. */
async function openEditor(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(batch);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("length-sheet")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("video-type-promo").click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

const openDetails = async (page: Page) => {
  await page.getByTestId("tool-details").click();
  await expect(page.getByTestId("details-drawer")).toBeVisible();
};

const closeDetails = async (page: Page) => {
  await page.getByRole("button", { name: "Close details" }).click();
  await expect(page.getByTestId("details-drawer")).toHaveCount(0);
};

test("Details place words and an end card; one undo reverts them", async ({ page }) => {
  await openEditor(page);

  // A fresh build with empty Details places NOTHING (nothing is invented).
  await page.getByTestId("tool-text").click();
  await expect(page.getByTestId("text-drawer")).toBeVisible();
  await expect(page.getByTestId("text-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Close text" }).click();

  // Fill the Title — the planner's words AND the end card appear together.
  await openDetails(page);
  const title = page.getByTestId("details-title");
  await title.fill("Big Summer Sale");
  await title.blur(); // one committed field = one undo step (Text-drawer rule)
  await closeDetails(page);

  await page.getByTestId("tool-text").click();
  const items = page.getByTestId("text-item");
  await expect(items.first()).toBeVisible();
  const count = await items.count();
  expect(count).toBeGreaterThan(3); // kinetic words + the card's title row
  // The card holds the whole title; the words popped pieces of it earlier.
  await expect(items.filter({ hasText: "Big Summer Sale" })).toHaveCount(1);

  // One undo (from the editor) reverts the single committed field: words
  // and card both vanish because the planner had nothing to plan.
  await page.getByRole("button", { name: "Close text" }).click();
  await page.getByTestId("undo").click();
  await page.getByTestId("tool-text").click();
  await expect(page.getByTestId("text-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Close text" }).click();
  await page.getByTestId("tool-details").click();
  await expect(page.getByTestId("details-title")).toHaveValue("");
});

test("cleared Details place no text again — nothing is invented", async ({ page }) => {
  await openEditor(page);

  await openDetails(page);
  const cta = page.getByTestId("details-cta");
  await cta.fill("Follow for more");
  await cta.blur();
  await cta.fill("");
  await cta.blur(); // emptied field plans back to nothing
  await closeDetails(page);

  await page.getByTestId("tool-text").click();
  await expect(page.getByTestId("text-item")).toHaveCount(0);
});

test("export walks the end card: a real MP4 downloads with details set", async ({ page }) => {
  test.setTimeout(240_000);
  await openEditor(page);

  await openDetails(page);
  const title = page.getByTestId("details-title");
  await title.fill("Big Summer Sale");
  await title.blur();
  // The optional logo imports as media and is NOT batch footage.
  await page.getByTestId("details-logo-input").setInputFiles(photos[0]);
  await expect(page.getByTestId("details-logo-remove")).toBeVisible();
  await closeDetails(page);

  // Export the frame walk the stage renders — same render function as the
  // preview, now with words + card + logo on the timeline (Stage 10).
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const sheet = page.getByTestId("export-sheet");
  await expect(sheet).toBeVisible();
  const start = page.getByTestId("export-start");
  await expect(start).toBeEnabled({ timeout: 30_000 });
  await sheet.getByText("1080p").click();
  await page.getByRole("menuitem", { name: "720p" }).click();
  await expect(sheet.getByText("720p")).toBeVisible();
  await expect(start).toBeEnabled({ timeout: 30_000 });

  const downloadPromise = page.waitForEvent("download", { timeout: 180_000 });
  await start.click();
  await expect(page.getByText("Exporting…")).toBeVisible();
  await expect(page.getByTestId("export-save")).toBeVisible({ timeout: 180_000 });
  await page.getByTestId("export-save").click();
  const download = await downloadPromise;

  const bytes = readFileSync(await download.path());
  expect(bytes.length).toBeGreaterThan(10_000);
  expect(bytes.subarray(4, 8).toString("latin1")).toBe("ftyp");
  expect(bytes.includes(Buffer.from("avc1"))).toBe(true);
});
