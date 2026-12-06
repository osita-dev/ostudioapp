/**
 * M8 (Stage 05 Flow D + Flow F, Stage 13 done-when): the Shuffle drawer
 * offers Shuffle, the Keep order / Random order toggle and Lock all / Unlock
 * all; with everything locked, shuffle says so instead of doing nothing
 * (FR-19); one shuffle spends exactly one undo step (the M8 done-when line);
 * and the Style drawer's pick lands on the project, so one undo visibly
 * restores what was there (Flow F). P2-M5: 4 photos resolve Auto to
 * Slideshow whose Warm flavour starts on Cinematic, so the test picks
 * Energetic and undoes back to Cinematic.
 *
 * The other half of the done-when — "locked slots never change their clip or
 * trim" — is unit-proven in tests/shuffle.test.ts (Stage 15: 100 shuffles),
 * because the timeline that would show it does not exist until M9.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

/** Photos only: no analysis wait, the editor is up in seconds. */
async function openEditor(page: Page): Promise<void> {
  const photos = fixtureFiles().all.filter((file) => file.endsWith(".png")).slice(0, 4);
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(photos);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

test("Flow D: the drawer offers shuffle, the order toggle and Lock all", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("tool-shuffle").click();
  const drawer = page.getByTestId("shuffle-drawer");
  await expect(drawer).toBeVisible();
  await expect(page.getByTestId("shuffle-run")).toBeVisible();
  await expect(page.getByTestId("shuffle-lock-all")).toBeVisible();
  await expect(page.getByTestId("shuffle-unlock-all")).toBeVisible();

  // FR-18: the toggle defaults to capture order and flips on tap.
  const keep = page.getByTestId("shuffle-order-keep");
  const random = page.getByTestId("shuffle-order-random");
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await expect(random).toHaveAttribute("aria-pressed", "false");
  await random.click();
  await expect(random).toHaveAttribute("aria-pressed", "true");
  await expect(keep).toHaveAttribute("aria-pressed", "false");

  // Lock all: the count line reports it and the all-locked note appears.
  const line = page.getByTestId("shuffle-locked");
  await expect(line).toHaveText(/^0 of \d+ clips locked$/);
  await page.getByTestId("shuffle-lock-all").click();
  const text = (await line.textContent()) ?? "";
  const total = text.match(/^(\d+) of \d+ clips locked$/)?.[1];
  expect(total).toBeTruthy();
  await expect(line).toHaveText(`${total} of ${total} clips locked`);
  const note = page.getByTestId("shuffle-all-locked");
  await expect(note).toBeVisible();

  // FR-19: shuffle says so instead of doing nothing — the sentence is now on
  // screen twice: the drawer's note plus the toast the tap produced.
  await expect(page.getByText("Everything is locked. Unlock a clip to shuffle")).toHaveCount(1);
  await page.getByTestId("shuffle-run").click();
  await expect(page.getByText("Everything is locked. Unlock a clip to shuffle")).toHaveCount(2);
  await expect(drawer).toBeVisible(); // nothing was shuffled, nothing closed

  // Unlock all clears the note and the count.
  await page.getByTestId("shuffle-unlock-all").click();
  await expect(note).toHaveCount(0);
  await expect(line).toHaveText(/^0 of \d+ clips locked$/);
});

test("one shuffle is one undo step; redo steps forward again", async ({ page }) => {
  await openEditor(page);
  const undo = page.getByTestId("undo");
  const redo = page.getByTestId("redo");
  await expect(undo).toBeDisabled(); // a fresh build has no history
  await expect(redo).toBeDisabled();

  // Flow D: watch, tap shuffle — the drawer closes so the new version shows.
  await page.getByTestId("tool-shuffle").click();
  await page.getByTestId("shuffle-run").click();
  await expect(page.getByTestId("shuffle-drawer")).toBeHidden();

  // Stage 13: exactly one entry — one undo consumes the whole shuffle.
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();
  await undo.click();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();

  // Redo brings the shuffled version back, one step again.
  await redo.click();
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();
});

test("Flow F: picking a style lands on the project, one undo restores it", async ({ page }) => {
  await openEditor(page);

  await page.getByTestId("tool-style").click();
  await expect(page.getByTestId("style-drawer")).toBeVisible();
  // Auto resolved these photos to Slideshow; its Warm flavour starts on
  // Cinematic, so that is the selected style the rebuild must start from.
  await expect(page.getByTestId("style-cinematic")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("style-energetic")).toHaveAttribute("aria-pressed", "false");

  // The drawer closes on the pick so the rebuilt edit is watched (Flow F)…
  await page.getByTestId("style-energetic").click();
  await expect(page.getByTestId("style-drawer")).toBeHidden();

  // …and reopening shows the selection on Project.style itself (Stage 10).
  await page.getByTestId("tool-style").click();
  await expect(page.getByTestId("style-energetic")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("style-cinematic")).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Close style" }).click();

  // One undo brings the whole project back: the drawer reads Cinematic again.
  await page.getByTestId("undo").click();
  await page.getByTestId("tool-style").click();
  await expect(page.getByTestId("style-cinematic")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("style-energetic")).toHaveAttribute("aria-pressed", "false");
});
