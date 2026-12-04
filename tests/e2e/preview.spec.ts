/**
 * M2 done-when (Stage 13): "a hand-written Project JSON plays with sound."
 * Flow: import a batch → the editor opens with a playable project (M7: the
 * real builder's; the hand-written sample proved the path in M2) → Play →
 * the audio clock advances the playhead (proof the clock, the stage and the
 * video pool run together), then Pause holds it. The audible half is proven
 * on the owner's phone (the local fixtures are silent by construction).
 */
import { expect, test } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

test("import opens the editor and the built project plays", async ({ page }) => {
  const fixtures = fixtureFiles();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixtures.all);
  await expect(page.getByText("20 selected")).toBeVisible();

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText("20 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });

  // The editor opens with the project M7's builder made for this batch.
  const play = page.getByRole("button", { name: "Play" });
  await expect(play).toBeVisible({ timeout: 30_000 });
  await expect(play).toBeEnabled({ timeout: 30_000 }); // preview loaded and ready

  const time = page.getByTestId("preview-time");
  await expect(time).toHaveText(/^0:00\.\d$/);

  await play.click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  // The audio clock drives the playhead: the displayed time must advance.
  const before = await time.textContent();
  await page.waitForTimeout(2_000);
  const after = await time.textContent();
  expect(after).not.toBe(before);
  expect(after).toMatch(/^0:0\d\.\d$/); // a couple of seconds in, nowhere near the end

  await page.getByRole("button", { name: "Pause" }).click();
  const held = await time.textContent();
  await page.waitForTimeout(600);
  expect(await time.textContent()).toBe(held); // paused: time stops with it
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
});
