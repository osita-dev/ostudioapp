# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: export.spec.ts >> export sheet → 720p → Save downloads a real MP4 with audio
- Location: tests\e2e\export.spec.ts:31:1

# Error details

```
TimeoutError: page.waitForEvent: Timeout 180000ms exceeded while waiting for event "download"
=========================== logs ===========================
waiting for event "download"
============================================================
```

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('export-save')
Expected: visible
Timeout: 180000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('export-save') with timeout 180000ms
  - waiting for getByTestId('export-save')

```

```yaml
- banner:
  - button "Back"
  - button "Help"
  - button "Export"
- button "Undo" [disabled]
- button "Redo" [disabled]
- button "Play"
- button "Fullscreen"
- text: 0:00.0 0:15.8
- button "Add more media"
- button "Lock clip 1"
- button "Lock clip 2"
- button "Lock clip 3"
- button "Lock clip 4"
- button "Lock clip 5"
- button "Lock clip 6"
- text: 0:00 0:02 0:04 0:06 0:08 0:10 0:12 0:14
- button "Style"
- button "Shuffle"
- button "Music"
- button "Sound"
- button "Text"
- button "Canvas"
- button "Effects"
- button "Speed"
- paragraph: Export failed
- paragraph: Cannot read properties of null (reading 'alphaMode')
- button "Close"
- region "Notifications (F8)":
  - list
```

# Test source

```ts
  1  | /**
  2  |  * M3 done-when (Stage 13): "Export produces a real MP4 at 720p or 1080p
  3  |  * that plays in the phone gallery with its audio." The local half: open the
  4  |  * sheet (reference rows from screenshot 223755), switch to 720p, export,
  5  |  * Save — then read the downloaded bytes back: an MP4 container (`ftyp`)
  6  |  * carrying an AVC video track (`avc1`) and an AAC audio track (`mp4a`).
  7  |  * Gallery playback on a real phone runs on the owner's device.
  8  |  */
  9  | import { expect, test } from "@playwright/test";
  10 | import { readFileSync } from "node:fs";
  11 | import { confirmLength, fixtureFiles } from "./fixtures";
  12 | 
  13 | async function openEditor(page: import("@playwright/test").Page): Promise<void> {
  14 |   const fixtures = fixtureFiles();
  15 |   // M7: 6 files build a ~18 s auto edit — the export renders a full-length
  16 |   // timeline, so a 20-file batch (60 s) would triple the test for no gain.
  17 |   const photos = fixtures.all.filter((file) => file.endsWith(".png")).slice(0, 2);
  18 |   const videos = fixtures.all.filter((file) => file.endsWith(".webm")).slice(0, 4);
  19 |   const files = [...photos, ...videos];
  20 |   await page.goto("/");
  21 |   await page.locator('input[type="file"]').setInputFiles(files);
  22 |   await expect(page.getByText("6 selected")).toBeVisible();
  23 |   await page.getByRole("button", { name: "Add", exact: true }).click();
  24 |   await confirmLength(page); // M6: Build on the length sheet continues the batch
  25 |   await expect(page.getByText("6 items imported", { exact: true })).toBeVisible({
  26 |     timeout: 60_000,
  27 |   });
  28 |   await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  29 | }
  30 | 
  31 | test("export sheet → 720p → Save downloads a real MP4 with audio", async ({ page }) => {
  32 |   test.setTimeout(240_000);
  33 |   await openEditor(page);
  34 | 
  35 |   // The sheet: white EXPORT card over the dimmed editor, reference rows.
  36 |   await page.getByRole("button", { name: "Export", exact: true }).click();
  37 |   const sheet = page.getByTestId("export-sheet");
  38 |   await expect(sheet).toBeVisible();
  39 |   await expect(sheet.getByText("Resolution")).toBeVisible();
  40 |   await expect(sheet.getByText("1080p")).toBeVisible();
  41 |   await expect(sheet.getByText("Frame Rate")).toBeVisible();
  42 |   await expect(sheet.getByText("30fps")).toBeVisible();
  43 |   await expect(sheet.getByText("Format")).toBeVisible();
  44 |   await expect(sheet.getByText("MP4", { exact: true })).toBeVisible();
  45 |   await expect(sheet.getByText("Estimated size")).toBeVisible();
  46 | 
  47 |   // Owner decision 1: 720p is offered; pick it and watch the size follow.
  48 |   const start = page.getByTestId("export-start");
  49 |   await expect(start).toBeEnabled({ timeout: 30_000 });
  50 |   await sheet.getByText("1080p").click();
  51 |   await page.getByRole("menuitem", { name: "720p" }).click();
  52 |   await expect(sheet.getByText("720p")).toBeVisible();
  53 |   await expect(start).toBeEnabled({ timeout: 30_000 });
  54 | 
  55 |   const downloadPromise = page.waitForEvent("download", { timeout: 180_000 });
  56 |   await start.click();
  57 |   await expect(page.getByText("Exporting…")).toBeVisible();
> 58 |   await expect(page.getByTestId("export-save")).toBeVisible({ timeout: 180_000 });
     |                                                 ^ Error: expect(locator).toBeVisible() failed
  59 |   await page.getByTestId("export-save").click();
  60 |   const download = await downloadPromise;
  61 | 
  62 |   const bytes = readFileSync(await download.path());
  63 |   expect(download.suggestedFilename()).toMatch(/^O Studio \d{8}-\d{4}\.mp4$/);
  64 |   expect(bytes.length).toBeGreaterThan(10_000);
  65 |   // MP4 container: [size]"ftyp" at offset 4, then the codec entries.
  66 |   expect(bytes.subarray(4, 8).toString("latin1")).toBe("ftyp");
  67 |   expect(bytes.includes(Buffer.from("avc1"))).toBe(true);
  68 |   expect(bytes.includes(Buffer.from("mp4a"))).toBe(true);
  69 | });
  70 | 
  71 | test("cancel stops a running export and returns to the sheet", async ({ page }) => {
  72 |   test.setTimeout(180_000);
  73 |   await openEditor(page);
  74 | 
  75 |   await page.getByRole("button", { name: "Export", exact: true }).click();
  76 |   const start = page.getByTestId("export-start");
  77 |   await expect(start).toBeEnabled({ timeout: 30_000 });
  78 | 
  79 |   // 60 fps = the longest walk, so Cancel is pressed while it still runs.
  80 |   await page.getByText("30fps").click();
  81 |   await page.getByRole("menuitem", { name: "60fps" }).click();
  82 |   await expect(start).toBeEnabled({ timeout: 30_000 });
  83 | 
  84 |   await start.click();
  85 |   await expect(page.getByText("Exporting…")).toBeVisible();
  86 |   await page.getByTestId("export-cancel").click();
  87 | 
  88 |   // Back on the settings sheet with the card enabled again; no Done panel.
  89 |   await expect(start).toBeVisible();
  90 |   await expect(page.getByText("Exporting…")).toBeHidden();
  91 |   await expect(page.getByTestId("export-save")).toBeHidden();
  92 | });
  93 | 
```