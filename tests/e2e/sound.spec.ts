/**
 * M10 done-when inputs (Stage 13/15): the Sound drawer's three controls —
 * auto-ducking (FR-20), the balance slider (FR-21) and the double-tick
 * "No original sound" (FR-22) — each drive one store action, so each one
 * undoes and redoes as a single step. The timeline gains its music waveform
 * row (Stage 06 screen 5: "a music waveform row when music exists"), drawn
 * from the track's own peaks.
 */
import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { confirmLength, fixtureFiles } from "./fixtures";

const FIXTURES = join(process.cwd(), "tests", "fixtures");
const MUSIC_120 = join(FIXTURES, "music-120.wav");

/** Import the photos (no analysis phase) so the sample project opens. */
async function openEditor(page: Page): Promise<void> {
  const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(photos);
  await expect(page.getByText(`${photos.length} selected`)).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);
  await expect(page.getByText(`${photos.length} items imported`, { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

/**
 * The drawer is modal (its backdrop covers the undo pair, like every
 * drawer), so each undo/reopen cycle follows the real user's path.
 */
async function openSound(page: Page): Promise<void> {
  await page.getByTestId("tool-sound").click();
  await expect(page.getByTestId("sound-drawer")).toBeVisible();
}

async function closeSound(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Close sound" }).click();
  await expect(page.getByTestId("sound-drawer")).toHaveCount(0);
}

test("the Sound drawer's switch, slider and double tick each undo as one step", async ({
  page,
}) => {
  await openEditor(page);
  // No music yet → no waveform row (Stage 06: "when music exists").
  await expect(page.getByTestId("waveform-row")).toHaveCount(0);

  await openSound(page);

  // FR-20: the auto-ducking switch starts off, toggles on, one undo reverts.
  const ducking = page.getByTestId("sound-ducking");
  await expect(ducking).toHaveAttribute("aria-checked", "false");
  await ducking.click();
  await expect(ducking).toHaveAttribute("aria-checked", "true");
  await closeSound(page);
  await page.getByTestId("undo").click();
  await openSound(page);
  await expect(ducking).toHaveAttribute("aria-checked", "false");

  // FR-22: the double tick flips aria-pressed, one undo reverts it.
  const mute = page.getByTestId("sound-mute");
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await closeSound(page);
  await page.getByTestId("undo").click();
  await openSound(page);
  await expect(mute).toHaveAttribute("aria-pressed", "false");

  // FR-21: a click near the track's end commits the balance — one entry.
  const slider = page.getByTestId("sound-balance");
  const box = await slider.boundingBox();
  if (!box) throw new Error("the balance slider has no box");
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(page.getByTestId("sound-balance-value")).not.toHaveText("Music 0%");
  await closeSound(page);
  await page.getByTestId("undo").click();
  await openSound(page);
  await expect(page.getByTestId("sound-balance-value")).toHaveText("Music 0%");
  await closeSound(page);

  // Redo restores the committed balance (history moves forward, not sideways).
  await page.getByTestId("redo").click();
  await openSound(page);
  await expect(page.getByTestId("sound-balance-value")).not.toHaveText("Music 0%");
  await closeSound(page);
});

test("the timeline shows the music waveform row once a track exists", async ({ page }) => {
  await openEditor(page);
  await expect(page.getByTestId("waveform-row")).toHaveCount(0);

  await page.getByTestId("tool-music").click();
  await expect(page.getByTestId("music-drawer")).toBeVisible();
  await page.getByTestId("music-file").setInputFiles(MUSIC_120);
  // The BeatMap (and with it the track's peaks) lands with the BPM readout.
  await expect(page.getByTestId("music-bpm")).toHaveText("120", { timeout: 30_000 });
  await page.getByRole("button", { name: "Close music" }).click();

  const row = page.getByTestId("waveform-row");
  await expect(row).toBeVisible();
  // One memoised SVG path, drawn long enough to span more than a stub.
  const d = await row.locator("path").getAttribute("d");
  expect((d ?? "").length).toBeGreaterThan(100);
});
