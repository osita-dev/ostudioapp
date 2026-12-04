/**
 * M7 (Stage 05 Flow A step 5 + Stage 06 screen 4): after Build the Building
 * screen shows the brief's four named steps ticking off, then the editor
 * opens with the built edit. Cancel returns the batch to the length sheet
 * with the selection intact, and building again completes the flow. The
 * deterministic half of M7 ("same inputs and seed → same Project") is
 * pinned in tests/build.test.ts.
 */
import { expect, test } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

const batch = (): string[] => {
  const fixtures = fixtureFiles();
  return [
    ...fixtures.all.filter((file) => file.endsWith(".png")).slice(0, 2),
    ...fixtures.all.filter((file) => file.endsWith(".webm")).slice(0, 2),
  ];
};

test("the building screen names the four steps, then the editor opens", async ({ page }) => {
  const files = batch();
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);

  // Flow A step 5: the progress view names the brief's building steps.
  const screen = page.getByTestId("building-screen");
  await expect(screen).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("building-step-reading")).toBeVisible();
  await expect(page.getByTestId("building-step-best-parts")).toBeVisible();
  await expect(page.getByTestId("building-step-beats")).toBeVisible();
  await expect(page.getByTestId("building-step-edit")).toBeVisible();
  await expect(screen).toContainText("Reading clips");
  await expect(screen).toContainText("Finding best parts");
  await expect(screen).toContainText("Finding beats");
  await expect(screen).toContainText("Building edit");
  await expect(page.getByTestId("building-cancel")).toBeVisible();

  // …and hands over to the editor with the built edit (Flow A step 6).
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 30_000 });
  await expect(screen).toHaveCount(0);
});

test("cancel returns to the length sheet; building again completes the batch", async ({
  page,
}) => {
  const files = batch().slice(0, 2); // photos only: no analysis wait
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);

  await expect(page.getByTestId("building-screen")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("building-cancel").click();

  // Back on the picker with the length sheet re-opened for the same batch.
  await expect(page.getByTestId("length-sheet")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("2 selected")).toBeVisible();

  // Building again finishes the flow (the loop re-runs the real builder).
  await confirmLength(page);
  await expect(page.getByText("2 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 30_000 });
});
