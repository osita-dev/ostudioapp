/**
 * M6 done-when (Stage 13): the length sheet behaves per the rules — 2 photos
 * get the short options at the top with greyed notes and the FR-7 suggestions
 * (first pre-selected); 10 mixed files get plain FR-4 options with 30s/60s
 * enabled and 1:30/2:00 greyed. Flow A: the sheet appears after Add, and
 * Build continues the batch into the editor (FR-10). P2-M5 (ER-1): the
 * Video Type row — Auto first and selected, one chip per v1 recipe with a
 * one-line description of the pick.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

/** Open the dropdown and return the first line of every option row in order. */
async function openList(page: Page): Promise<string[]> {
  await page.getByTestId("length-trigger").click();
  const rows = await page.getByTestId(/^length-option-/).allInnerTexts();
  return rows.map((row) => row.split("\n")[0].trim());
}

test("2 photos: short options at the top, greyed notes, FR-7 suggestions", async ({
  page,
}) => {
  const photos = fixtureFiles()
    .all.filter((file) => file.endsWith(".png"))
    .slice(0, 2);

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(photos);
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();

  // Flow A step 4: the sheet opens after the batch, Auto pre-selected.
  const sheet = page.getByTestId("length-sheet");
  await expect(sheet).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("length-trigger")).toHaveText("Auto");
  await expect(page.getByTestId("length-suggestions")).toHaveCount(0);

  // FR-6: very little footage adds 10s and 15s at the top of the FR-4 list.
  expect(await openList(page)).toEqual(["Auto", "10s", "15s", "30s", "60s", "1:30", "2:00"]);

  // FR-5: the range is 4–10s — 10s fits, everything else is greyed with a note.
  await expect(page.getByTestId("length-option-auto")).toHaveAttribute("data-enabled", "true");
  await expect(page.getByTestId("length-option-10")).toHaveAttribute("data-enabled", "true");
  await expect(page.getByTestId("length-option-30")).toHaveAttribute("data-enabled", "false");
  await expect(page.getByTestId("length-option-30")).toContainText(
    "Add more clips for this length.",
  );

  // Flow B: tapping a greyed length shows the three FR-7 suggestions,
  // the first pre-selected.
  await page.getByTestId("length-option-30").click();
  await expect(page.getByTestId("length-trigger")).toHaveText("30s");
  const suggestions = page.getByTestId("length-suggestions");
  await expect(suggestions).toBeVisible();
  await expect(page.getByTestId("length-suggestion-fit")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("length-suggestion-reuse")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByTestId("length-suggestion-stretch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByTestId("length-suggestion-fit")).toContainText(
    "Fit to what you have",
  );
  await expect(page.getByTestId("length-suggestion-reuse")).toContainText(
    "Reuse clips with different parts",
  );
  await expect(page.getByTestId("length-suggestion-stretch")).toContainText(
    "Stretch with slower speed",
  );

  // Confirming a suggestion and building opens the editor (Flow A step 5).
  await page.getByTestId("length-suggestion-stretch").click();
  await expect(page.getByTestId("length-suggestion-stretch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByTestId("length-build").click();
  await expect(page.getByText("2 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 30_000 });
});

test("10 mixed files: plain FR-4 list with 30s/60s enabled and 1:30/2:00 greyed", async ({
  page,
}) => {
  const fixtures = fixtureFiles();
  const photos = fixtures.all.filter((file) => file.endsWith(".png")).slice(0, 5);
  const videos = fixtures.all.filter((file) => file.endsWith(".webm")).slice(0, 5);

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles([...photos, ...videos]);
  await expect(page.getByText("10 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();

  await expect(page.getByTestId("length-sheet")).toBeVisible({ timeout: 60_000 });

  // FR-6 is for very little footage: 10 files get no short options, and the
  // range (15–65s) enables 30s/60s while 1:30/2:00 need more footage.
  expect(await openList(page)).toEqual(["Auto", "30s", "60s", "1:30", "2:00"]);
  await expect(page.getByTestId("length-option-10")).toHaveCount(0);
  await expect(page.getByTestId("length-option-15")).toHaveCount(0);
  await expect(page.getByTestId("length-option-30")).toHaveAttribute("data-enabled", "true");
  await expect(page.getByTestId("length-option-60")).toHaveAttribute("data-enabled", "true");
  await expect(page.getByTestId("length-option-90")).toHaveAttribute("data-enabled", "false");
  await expect(page.getByTestId("length-option-120")).toHaveAttribute("data-enabled", "false");
  await expect(page.getByTestId("length-option-120")).toContainText(
    "Add more clips for this length.",
  );

  // A plain enabled pick needs no suggestions — just Build (Flow A).
  await page.getByTestId("length-option-60").click();
  await expect(page.getByTestId("length-trigger")).toHaveText("60s");
  await expect(page.getByTestId("length-suggestions")).toHaveCount(0);
  await confirmLength(page);

  // 5 videos analyse behind the sheet, so the toast waits for both (FR-10).
  await expect(page.getByText("10 items imported", { exact: true })).toBeVisible({
    timeout: 90_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 30_000 });
});

test("P2-M5 Video Type row: Auto first and selected, recipe chips pickable", async ({
  page,
}) => {
  const photos = fixtureFiles()
    .all.filter((file) => file.endsWith(".png"))
    .slice(0, 2);

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(photos);
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const sheet = page.getByTestId("length-sheet");
  await expect(sheet).toBeVisible({ timeout: 60_000 });

  // ER-1: Auto first, then the v1 recipes in the brief's order as chips.
  const chips = page.locator('[data-testid^="video-type-"]:not([data-testid="video-type-row"]):not([data-testid="video-type-description"])');
  expect(await chips.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-testid")))).toEqual([
    "video-type-auto",
    "video-type-hype",
    "video-type-promo",
    "video-type-event-highlight",
    "video-type-party",
    "video-type-fashion",
    "video-type-showcase",
    "video-type-cinematic",
    "video-type-slideshow",
  ]);
  await expect(page.getByTestId("video-type-auto")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("video-type-hype")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("video-type-description")).toHaveText(
    "Auto picks a type from your footage and music.",
  );

  // Picking a chip shows its one-line description and flips the selection.
  await page.getByTestId("video-type-hype").click();
  await expect(page.getByTestId("video-type-hype")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("video-type-auto")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("video-type-description")).toHaveText(
    "Beat-synced mad edit that hits hard",
  );

  // The pick rides through Build into the editor (Flow A).
  await confirmLength(page);
  await expect(page.getByText("2 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 30_000 });
});
