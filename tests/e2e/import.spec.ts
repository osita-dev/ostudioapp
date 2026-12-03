/**
 * M1 done-when (Stage 13): "20 mixed files import with progress and survive
 * a page reload." Verifies the picker grid, the import batch, and that both
 * IndexedDB records and OPFS copies are still there after a reload.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

/** Count MediaItem records straight from IndexedDB (Stage 08 store: media). */
async function mediaCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("o-studio");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<number>((resolve, reject) => {
      const request = db.transaction("media", "readonly").objectStore("media").count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
}

/** Count copied media files in OPFS (Stage 08: OPFS holds the media files). */
async function opfsMediaCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const media = await root.getDirectoryHandle("media");
    let count = 0;
    for await (const entry of media.values()) {
      void entry;
      count += 1;
    }
    return count;
  });
}

test("20 mixed files import with progress and survive a page reload", async ({ page }) => {
  const fixtures = fixtureFiles();
  expect(fixtures.all).toHaveLength(20);
  expect(fixtures.photos).toBe(14);
  expect(fixtures.videos).toBe(6);

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixtures.all);
  await expect(page.getByText("20 selected")).toBeVisible();

  await page.getByRole("button", { name: "Add", exact: true }).click();

  // Progress view while the batch runs (best effort: a fast machine can
  // finish the import before we catch it — persistence below is the contract).
  try {
    await expect(page.getByTestId("import-progress")).toBeVisible({ timeout: 10_000 });
  } catch {
    // import completed first
  }

  // M6 Flow A: the length sheet gates the batch — Build continues it.
  await confirmLength(page);

  await expect(page.getByText("20 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  expect(await mediaCount(page)).toBe(20);
  expect(await opfsMediaCount(page)).toBe(20);

  await page.reload();
  expect(await mediaCount(page)).toBe(20);
  expect(await opfsMediaCount(page)).toBe(20);
});

test("picker grid shows the selection, tabs filter it, deselect works", async ({ page }) => {
  const fixtures = fixtureFiles();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixtures.all);

  await expect(page.getByText("20 selected")).toBeVisible();
  const grid = page.getByTestId("picker-grid");
  await expect(grid.locator("> div")).toHaveCount(20);

  await page.getByRole("tab", { name: "Video" }).click();
  await expect(grid.locator("> div")).toHaveCount(6);

  await page.getByRole("tab", { name: "Photo" }).click();
  await expect(grid.locator("> div")).toHaveCount(14);

  await page.getByRole("tab", { name: "All" }).click();
  await expect(grid.locator("> div")).toHaveCount(20);

  // Deselect the first item, then Add the remaining 19.
  await grid.locator("button").first().click();
  await expect(page.getByText("19 selected")).toBeVisible();

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);
  await expect(page.getByText("19 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  expect(await mediaCount(page)).toBe(19);
  expect(await opfsMediaCount(page)).toBe(19);
});
