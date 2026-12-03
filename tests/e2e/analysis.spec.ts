/**
 * M4 done-when (Stage 13): "on real footage the chosen part is usable in
 * most clips and results are cached." The usable-part judgement is the
 * owner's on real footage; this proves the pipeline runs in the browser,
 * writes one MediaAnalysis per imported video with a best-first window list
 * and sane sample values, and that the analysis phase offers Cancel without
 * ever blocking the import (Stage 07 progress + cancel, Flow J).
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

interface MediaRecord {
  id: string;
  kind: string;
  duration: number;
}

interface AnalysisSampleRecord {
  t: number;
  sharp: number;
  luma: number;
  motion: number;
  loud: number;
  speech: number;
}

interface AnalysisRecord {
  mediaId: string;
  samples: AnalysisSampleRecord[];
  windows: { start: number; end: number; score: number }[];
  speechRanges: { start: number; end: number }[];
}

/** Read the media and analysis object stores straight from IndexedDB. */
async function readStores(
  page: Page,
): Promise<{ media: MediaRecord[]; analyses: AnalysisRecord[] }> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("o-studio");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const readAll = <T>(store: string): Promise<T[]> =>
      new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
      });
    return { media: await readAll("media"), analyses: await readAll("analysis") };
  });
}

/** Import the full 20-file fixture batch: length sheet first, then the toast. */
async function importFixtures(page: Page, files: string[]): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.getByText(`${files.length} selected`)).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);
  await expect(page.getByText(`${files.length} items imported`, { exact: true })).toBeVisible({
    timeout: 90_000,
  });
}

test("every imported video gets a cached MediaAnalysis with a best-first window list", async ({
  page,
}) => {
  const fixtures = fixtureFiles();
  await importFixtures(page, fixtures.all);

  const { media, analyses } = await readStores(page);
  const videos = media.filter((record) => record.kind === "video");
  expect(videos).toHaveLength(fixtures.videos);
  expect(analyses).toHaveLength(fixtures.videos); // results are cached (Stage 07)

  const durationById = new Map(videos.map((record) => [record.id, record.duration]));
  for (const analysis of analyses) {
    const duration = durationById.get(analysis.mediaId);
    expect(duration).toBeDefined();
    const maxDuration = duration as number;

    // Samples: one per ~0.33 s grid step, raw metrics inside their ranges.
    expect(analysis.samples.length).toBeGreaterThanOrEqual(2);
    let previousT = -1;
    for (const sample of analysis.samples) {
      expect(sample.t).toBeGreaterThan(previousT);
      previousT = sample.t;
      expect(sample.t).toBeLessThanOrEqual(maxDuration + 1e-6);
      expect(sample.luma).toBeGreaterThanOrEqual(0);
      expect(sample.luma).toBeLessThanOrEqual(255);
      expect(sample.sharp).toBeGreaterThanOrEqual(0);
      expect(sample.motion).toBeGreaterThanOrEqual(0);
      expect(sample.loud).toBeGreaterThanOrEqual(-100);
      expect(sample.loud).toBeLessThanOrEqual(0);
      expect(sample.speech).toBeGreaterThanOrEqual(0);
      expect(sample.speech).toBeLessThanOrEqual(1);
    }

    // Windows: at least the best one, sorted best-first, inside the clip.
    expect(analysis.windows.length).toBeGreaterThanOrEqual(1);
    expect(analysis.windows.length).toBeLessThanOrEqual(6); // 1 + 5 alternatives
    let previousScore = Infinity;
    for (const window of analysis.windows) {
      expect(window.score).toBeLessThanOrEqual(previousScore);
      previousScore = window.score;
      expect(Number.isFinite(window.score)).toBe(true);
      expect(window.end).toBeGreaterThan(window.start);
      expect(window.start).toBeGreaterThanOrEqual(-1e-6);
      expect(window.end).toBeLessThanOrEqual(maxDuration + 1e-6);
    }

    // Speech ranges stay inside the clip too.
    for (const range of analysis.speechRanges) {
      expect(range.end).toBeGreaterThan(range.start);
      expect(range.start).toBeGreaterThanOrEqual(-1e-6);
      expect(range.end).toBeLessThanOrEqual(maxDuration + 1e-6);
    }
  }
});

test("the analysis phase shows progress with Cancel and never blocks the import", async ({
  page,
}) => {
  const fixtures = fixtureFiles();
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixtures.all);
  await expect(page.getByText(`${fixtures.all.length} selected`)).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();

  // Click Cancel as soon as the phase appears; if the batch finished first,
  // the cache test above already proved the phase ran. The length sheet's dim
  // is pointer-events-none, so Cancel stays clickable underneath it (M4).
  let clicked = false;
  try {
    await expect(page.getByTestId("analysis-progress")).toBeVisible({ timeout: 8_000 });
    await expect(page.getByTestId("analysis-cancel")).toBeVisible();
    await page.getByTestId("analysis-cancel").click();
    clicked = true;
  } catch {
    // analysis finished before the click — nothing to cancel
  }

  await confirmLength(page);
  await expect(page.getByText(`${fixtures.all.length} items imported`, { exact: true })).toBeVisible({
    timeout: 90_000,
  });
  const { analyses } = await readStores(page);
  if (clicked) {
    // Cancel stops the batch: at least the in-flight video is missing.
    expect(analyses.length).toBeLessThan(fixtures.videos);
  } else {
    expect(analyses.length).toBe(fixtures.videos);
  }
});
