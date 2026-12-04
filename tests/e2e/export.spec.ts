/**
 * M3 done-when (Stage 13): "Export produces a real MP4 at 720p or 1080p
 * that plays in the phone gallery with its audio." The local half: open the
 * sheet (reference rows from screenshot 223755), switch to 720p, export,
 * Save — then read the downloaded bytes back: an MP4 container (`ftyp`)
 * carrying an AVC video track (`avc1`) and an AAC audio track (`mp4a`).
 * Gallery playback on a real phone runs on the owner's device.
 */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { confirmLength, fixtureFiles } from "./fixtures";

async function openEditor(page: import("@playwright/test").Page): Promise<void> {
  const fixtures = fixtureFiles();
  // M7: 6 files build a ~18 s auto edit — the export renders a full-length
  // timeline, so a 20-file batch (60 s) would triple the test for no gain.
  const photos = fixtures.all.filter((file) => file.endsWith(".png")).slice(0, 2);
  const videos = fixtures.all.filter((file) => file.endsWith(".webm")).slice(0, 4);
  const files = [...photos, ...videos];
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.getByText("6 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText("6 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
}

test("export sheet → 720p → Save downloads a real MP4 with audio", async ({ page }) => {
  test.setTimeout(240_000);
  await openEditor(page);

  // The sheet: white EXPORT card over the dimmed editor, reference rows.
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const sheet = page.getByTestId("export-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Resolution")).toBeVisible();
  await expect(sheet.getByText("1080p")).toBeVisible();
  await expect(sheet.getByText("Frame Rate")).toBeVisible();
  await expect(sheet.getByText("30fps")).toBeVisible();
  await expect(sheet.getByText("Format")).toBeVisible();
  await expect(sheet.getByText("MP4", { exact: true })).toBeVisible();
  await expect(sheet.getByText("Estimated size")).toBeVisible();

  // Owner decision 1: 720p is offered; pick it and watch the size follow.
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
  expect(download.suggestedFilename()).toMatch(/^O Studio \d{8}-\d{4}\.mp4$/);
  expect(bytes.length).toBeGreaterThan(10_000);
  // MP4 container: [size]"ftyp" at offset 4, then the codec entries.
  expect(bytes.subarray(4, 8).toString("latin1")).toBe("ftyp");
  expect(bytes.includes(Buffer.from("avc1"))).toBe(true);
  expect(bytes.includes(Buffer.from("mp4a"))).toBe(true);
});

test("cancel stops a running export and returns to the sheet", async ({ page }) => {
  test.setTimeout(180_000);
  await openEditor(page);

  await page.getByRole("button", { name: "Export", exact: true }).click();
  const start = page.getByTestId("export-start");
  await expect(start).toBeEnabled({ timeout: 30_000 });

  // 60 fps = the longest walk, so Cancel is pressed while it still runs.
  await page.getByText("30fps").click();
  await page.getByRole("menuitem", { name: "60fps" }).click();
  await expect(start).toBeEnabled({ timeout: 30_000 });

  await start.click();
  await expect(page.getByText("Exporting…")).toBeVisible();
  await page.getByTestId("export-cancel").click();

  // Back on the settings sheet with the card enabled again; no Done panel.
  await expect(start).toBeVisible();
  await expect(page.getByText("Exporting…")).toBeHidden();
  await expect(page.getByTestId("export-save")).toBeHidden();
});
