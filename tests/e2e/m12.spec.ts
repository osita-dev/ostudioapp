/**
 * M12 (Stage 13 done-when for the final milestone): the four tool drawers
 * FR-27/FR-24/FR-13 name — Text, Canvas, Effects, Speed — do what their
 * labels promise, and each change is one undo step (FR-25). Photos only,
 * like editor.spec.ts: no analysis wait, the editor is up in seconds.
 *
 * The animation/range math the text layer runs on is unit-proven in
 * tests/textEffects.test.ts (Stage 15); these flows prove the UI→store→
 * engine wiring and the surfaces themselves.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
const batch = photos.slice(0, 4);

/** Photos only: no analysis wait, the editor is up in seconds. */
async function openEditor(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(batch);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page); // M6: Build on the length sheet continues the batch
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

test("Text drawer: add, edit, animate and delete a title — one undo step each", async ({
  page,
}) => {
  await openEditor(page);
  await page.getByTestId("tool-text").click();
  await expect(page.getByTestId("text-drawer")).toBeVisible();
  await expect(page.getByTestId("text-item")).toHaveCount(0);

  // Add → the new title's editor opens straight away.
  await page.getByTestId("text-add").click();
  const input = page.getByTestId("text-input");
  await expect(input).toBeVisible();
  await input.fill("Weekend reel");
  await input.blur(); // typing commits on blur (one history entry)

  // The four animation presets, colours, fonts and the position grid are up.
  for (const id of ["fade-up", "pop", "slide", "typewriter"]) {
    await expect(page.getByTestId(`text-anim-${id}`)).toBeVisible();
  }
  await page.getByTestId("text-anim-pop").click(); // discrete picks commit now
  await expect(page.getByTestId("text-anim-pop")).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("text-back").click();
  await expect(page.getByTestId("text-item")).toHaveCount(1);
  await expect(page.getByTestId("text-item")).toContainText("Weekend reel");

  // Delete → gone; undo (from the editor, drawer closed) brings it back.
  await page.getByTestId("text-item").click();
  await page.getByTestId("text-delete").click();
  await expect(page.getByTestId("text-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Close text" }).click();
  await page.getByTestId("undo").click();
  await page.getByTestId("tool-text").click();
  await expect(page.getByTestId("text-item")).toHaveCount(1);
  await expect(page.getByTestId("text-item")).toContainText("Weekend reel");
});

test("the slot panel's Effect row offers the registered presets (FR-13)", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("timeline-slot-1").click();
  await expect(page.getByTestId("slot-panel")).toBeVisible();

  await page.getByTestId("slot-effect").click();
  for (const id of ["none", "shake", "glitch", "grain", "vignette"]) {
    await expect(page.getByTestId(`slot-effect-${id}`)).toBeVisible();
  }
  const before = (await page.getByTestId("slot-effect-value").textContent()) ?? "";
  const pick = before === "Glitch" ? "shake" : "glitch"; // always changes this slot
  await page.getByTestId(`slot-effect-${pick}`).click();
  await expect(page.getByTestId("slot-effect-value")).toHaveText(
    pick === "glitch" ? "Glitch" : "Camera shake",
  );
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("slot-effect-value")).toHaveText(before);
});

test("the Canvas drawer switches the preview to another canvas shape (FR-24)", async ({
  page,
}) => {
  await openEditor(page);
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  const ratio = async () => {
    const box = await canvas.boundingBox();
    return box ? box.width / box.height : 0;
  };

  // Default 9:16: tall and narrow.
  await expect.poll(ratio).toBeCloseTo(1080 / 1920, 1);

  await page.getByTestId("tool-canvas").click();
  await expect(page.getByTestId("canvas-drawer")).toBeVisible();
  await page.getByTestId("canvas-1:1").click();
  await expect(page.getByTestId("canvas-drawer")).toHaveCount(0); // one tap, closes

  // The preview re-attaches at the new shape.
  await expect.poll(ratio, { timeout: 15_000 }).toBeCloseTo(1, 1);
});

test("Effects and Speed drawers apply across the whole timeline (FR-13)", async ({ page }) => {
  await openEditor(page);

  // Effects: pick one → the drawer closes and every clip carries it.
  await page.getByTestId("tool-effects").click();
  await expect(page.getByTestId("effects-drawer")).toBeVisible();
  await page.getByTestId("effect-shake").click();
  await expect(page.getByTestId("effects-drawer")).toHaveCount(0);
  await page.getByTestId("timeline-slot-0").click();
  await expect(page.getByTestId("slot-effect-value")).toHaveText("Camera shake");
  await page.getByTestId("timeline-slot-3").click();
  await expect(page.getByTestId("slot-effect-value")).toHaveText("Camera shake");

  // Speed: pick ≠ this clip's current speed so the set refits for sure —
  // every clip shows it, and one undo step reverts the whole set.
  const speedBefore = (await page.getByTestId("slot-speed-value").textContent()) ?? "";
  const speedPick = speedBefore === "Fast" ? "slow" : "fast";
  await page.getByTestId("tool-speed").click();
  await expect(page.getByTestId("speed-drawer")).toBeVisible();
  await page.getByTestId(`speed-${speedPick}`).click();
  await expect(page.getByTestId("speed-drawer")).toHaveCount(0);

  const speedAfter = speedPick === "fast" ? "Fast" : "Slow";
  await expect(page.getByTestId("slot-speed-value")).toHaveText(speedAfter);
  await page.getByTestId("timeline-slot-0").click();
  await expect(page.getByTestId("slot-speed-value")).toHaveText(speedAfter);
  await page.getByTestId("timeline-slot-3").click();
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("slot-speed-value")).toHaveText(speedBefore);
});
