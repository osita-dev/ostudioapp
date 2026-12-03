/**
 * M5 done-when (Stage 13): "beats line up audibly on 5 varied tracks" — the
 * audible judgement is the owner's on their device; this proves the pipeline
 * in the browser with known-BPM tracks (Stage 15): a WAV uploads from the
 * Music drawer, its BeatMap lands in the analysis store, the drawer shows
 * BPM with beat and drop markers, and the audition playhead moves while the
 * track plays.
 */
import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { confirmLength, fixtureFiles } from "./fixtures";

const FIXTURES = join(process.cwd(), "tests", "fixtures");
const MUSIC_120 = join(FIXTURES, "music-120.wav");
const MUSIC_90 = join(FIXTURES, "music-90.wav");

interface BeatMapRecord {
  mediaId: string;
  bpm: number;
  beats: number[];
  onsets: number[];
  drops: number[];
  energyCurve: number[];
}

/** Import the photos (no analysis phase) so the sample project opens. */
async function openEditor(page: Page): Promise<void> {
  const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(photos);
  await expect(page.getByText(`${photos.length} selected`)).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText(`${photos.length} items imported`, { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

/** BeatMap records straight from the analysis object store (Stage 08). */
async function readBeatMaps(page: Page): Promise<BeatMapRecord[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("o-studio");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const records = await new Promise<BeatMapRecord[]>((resolve, reject) => {
      const request = db.transaction("analysis", "readonly").objectStore("analysis").getAll();
      request.onsuccess = () => resolve(request.result as BeatMapRecord[]);
      request.onerror = () => reject(request.error);
    });
    return records.filter((record) => typeof record.bpm === "number");
  });
}

test("a known-BPM track uploads, beats are found and markers are shown", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("tool-music").click();
  await expect(page.getByTestId("music-drawer")).toBeVisible();

  await page.getByTestId("music-file").setInputFiles(MUSIC_120);
  await expect(page.getByTestId("music-bpm")).toHaveText("120", { timeout: 30_000 });
  await expect(page.getByTestId("music-track")).toContainText("music-120.wav");

  // Beat markers on the strip: 8 s at 120 BPM is 16 beats.
  expect(await page.getByTestId("beat-marker").count()).toBeGreaterThanOrEqual(14);
  await expect(page.getByTestId("music-stats")).toContainText("0 drops");

  // The BeatMap is cached beside MediaAnalysis (Stage 07/08).
  const beatMaps = await readBeatMaps(page);
  expect(beatMaps).toHaveLength(1);
  expect(beatMaps[0].mediaId).toBeTruthy();
  expect(Math.abs(beatMaps[0].bpm - 120)).toBeLessThan(1);
  expect(beatMaps[0].beats.length).toBeGreaterThanOrEqual(14);
  expect(beatMaps[0].onsets.length).toBeGreaterThanOrEqual(14);
  expect(beatMaps[0].drops).toHaveLength(0);
  expect(beatMaps[0].energyCurve.length).toBeGreaterThan(100);
});

test("replace finds a drop, the audition plays, remove clears the music", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("tool-music").click();
  await page.getByTestId("music-file").setInputFiles(MUSIC_120);
  await expect(page.getByTestId("music-bpm")).toHaveText("120", { timeout: 30_000 });

  // Replace with the 90 BPM track whose noise bed steps up at bar 4.
  await page.getByTestId("music-file").setInputFiles(MUSIC_90);
  await expect(page.getByTestId("music-bpm")).toHaveText("90", { timeout: 30_000 });
  expect(await page.getByTestId("drop-marker").count()).toBeGreaterThanOrEqual(1);
  expect(await page.getByTestId("beat-marker").count()).toBeGreaterThanOrEqual(14);

  // Audition: the playhead time advances while the track plays (Stage 13:
  // beats line up audibly — here the transport that proves it works).
  const before = await page.getByTestId("music-time").textContent();
  await page.getByTestId("music-play").click();
  await expect(page.getByTestId("music-time")).not.toHaveText(before ?? "", { timeout: 5_000 });
  await page.getByTestId("music-play").click(); // pause again

  // Remove returns to the empty state.
  await page.getByTestId("music-remove").click();
  await expect(page.getByTestId("music-add")).toBeVisible();
  await expect(page.getByTestId("music-bpm")).toHaveCount(0);
});
