import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

const FIXTURES = join(process.cwd(), "tests", "fixtures");

/** The 20 locally generated fixtures (14 PNG + 6 WebM), sorted by name. */
export function fixtureFiles(): { all: string[]; photos: number; videos: number } {
  const names = readdirSync(FIXTURES)
    .filter((name) => name.endsWith(".png") || name.endsWith(".webm"))
    .sort();
  return {
    all: names.map((name) => join(FIXTURES, name)),
    photos: names.filter((name) => name.endsWith(".png")).length,
    videos: names.filter((name) => name.endsWith(".webm")).length,
  };
}

/**
 * M6 Flow A step 4: after Add the length sheet opens while analysis runs
 * behind it — pressing Build continues the batch, so every import flow in
 * the specs passes through here before the toast or the editor appear.
 */
export async function confirmLength(page: Page, timeout = 60_000): Promise<void> {
  await expect(page.getByTestId("length-sheet")).toBeVisible({ timeout });
  await page.getByTestId("length-build").click();
}
