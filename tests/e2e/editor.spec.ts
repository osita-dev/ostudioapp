/**
 * M9 (Stage 05 Flow E, Stage 13 done-when): "every action in Flow E works and
 * is undoable." Tap a slot to open its panel and change Effect, Transition,
 * Speed and Camera from the dropdowns (the four registered effect presets
 * landed with M12), drag the trim handles, reorder by drag,
 * delete, add media with the red +, replace a clip and toggle locks — each
 * action spending exactly one undo step (FR-25/FR-26, Stage 09 step 7).
 *
 * Photos only: no analysis wait, the editor is up in seconds. The pure trim
 * and reflow math that these gestures run on is unit-proven in
 * tests/slotEdit.test.ts (Stage 15).
 *
 * Two more tests cover the indicator itself: it travels along the ruler
 * while the preview plays, and it can be dragged back and forth to scrub —
 * a view position that (correctly) spends no undo step.
 */
import { basename } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
const batch = photos.slice(0, 4); // photo-01..04 go into the build
const extra = photos.slice(4, 6); // photo-05..06 for the add test
const swap = photos[6] as string; // photo-07 for the replace test

const name = (file: string) => basename(file);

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

/** The filmstrip's slots, in timeline order. */
const slots = (page: Page) => page.locator('[data-testid^="timeline-slot-"]');

test("the timeline shows every clip, a playhead, a ruler and the red +", async ({ page }) => {
  await openEditor(page);
  await expect(page.getByTestId("timeline")).toBeVisible();
  await expect(slots(page)).toHaveCount(4); // capture order; Auto's Slideshow sections the photos
  await expect(page.getByTestId("playhead")).toBeVisible();
  await expect(page.getByTestId("timeline-add")).toBeVisible();

  // Each slot names its file and its seconds (FR-26's visible surface).
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    /photo-01\.png/,
  );
  await expect(page.getByTestId("timeline-slot-3")).toHaveAttribute(
    "aria-label",
    /photo-04\.png, 2\.4 seconds/,
  );

  // The ruler under the strip labels its seconds (reference 023140).
  await expect(page.getByTestId("timeline").getByText("0:00")).toBeVisible();
  await expect(page.getByTestId("timeline").getByText("0:12")).toBeVisible();
});

test("Flow E: each preset dropdown change is one undo step", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("timeline-slot-1").click();
  await expect(page.getByTestId("slot-panel")).toBeVisible();

  // The Effect row is live from M12: only registered ids appear in its menu,
  // and the builder may already have placed one of them on this slot.
  await expect(page.getByTestId("slot-effect")).toBeVisible();
  expect(["None", "Camera shake", "Glitch", "Film grain", "Vignette"]).toContain(
    (await page.getByTestId("slot-effect-value").textContent()) ?? "",
  );

  // Transition: change → the row shows it → undo restores → redo re-applies.
  const transition = page.getByTestId("slot-transition-value");
  const beforeTransition = (await transition.textContent()) ?? "";
  const transitionPick = beforeTransition === "Fade" ? "cut" : "fade";
  const afterTransition = transitionPick === "cut" ? "Cut" : "Fade";
  await page.getByTestId("slot-transition").click();
  await page.getByTestId(`slot-transition-${transitionPick}`).click();
  await expect(transition).toHaveText(afterTransition);
  await page.getByTestId("undo").click();
  await expect(transition).toHaveText(beforeTransition);
  await page.getByTestId("redo").click();
  await expect(transition).toHaveText(afterTransition);

  // Speed: same story (the row unlocks once the source's length is known).
  const speed = page.getByTestId("slot-speed-value");
  const beforeSpeed = (await speed.textContent()) ?? "";
  const speedPick = beforeSpeed === "Fast" ? "normal" : "fast";
  const afterSpeed = speedPick === "fast" ? "Fast" : "Normal";
  await page.getByTestId("slot-speed").click();
  await page.getByTestId(`slot-speed-${speedPick}`).click();
  await expect(speed).toHaveText(afterSpeed);
  await page.getByTestId("undo").click();
  await expect(speed).toHaveText(beforeSpeed);
  await page.getByTestId("redo").click();
  await expect(speed).toHaveText(afterSpeed);

  // Camera: the photo's own movement in the look.
  const camera = page.getByTestId("slot-camera-value");
  const beforeCamera = (await camera.textContent()) ?? "";
  const cameraPick = beforeCamera === "Push in" ? "none" : "push-in";
  const afterCamera = cameraPick === "none" ? "None" : "Push in";
  await page.getByTestId("slot-camera").click();
  await page.getByTestId(`slot-camera-${cameraPick}`).click();
  await expect(camera).toHaveText(afterCamera);
  await page.getByTestId("undo").click();
  await expect(camera).toHaveText(beforeCamera);
  await page.getByTestId("redo").click();
  await expect(camera).toHaveText(afterCamera);
});

test("dragging a trim handle is one undo step", async ({ page }) => {
  await openEditor(page);
  await page.getByTestId("timeline-slot-1").click();
  const slot = page.getByTestId("timeline-slot-1");
  const handle = page.getByTestId("trim-handle-right");
  await expect(handle).toBeVisible(); // handles ride on the selected slot

  const before = Number(await slot.getAttribute("data-duration"));
  const box = (await handle.boundingBox()) as { x: number; y: number; width: number; height: number };
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  // 40 px at 40 px/s = one wall-clock second longer (config.timeline).
  await page.mouse.move(cx + 40, cy, { steps: 5 });
  await page.mouse.up();

  const expected = Math.min(before + 1, 5); // clamped to config.holds.photo.max
  await expect(slot).toHaveAttribute("data-duration", String(expected));
  await page.getByTestId("undo").click();
  await expect(slot).toHaveAttribute("data-duration", String(before));
  await page.getByTestId("redo").click();
  await expect(slot).toHaveAttribute("data-duration", String(expected));
});

test("dragging a clip to a new position reorders and is one undo step", async ({ page }) => {
  await openEditor(page);
  const first = name(batch[0] as string);
  const second = name(batch[1] as string);
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    new RegExp(first.replace(".", "\\.")),
  );

  // Pointer drag past dragThresholdPx: slot 0 lands on slot 2.
  const src = page.getByTestId("timeline-slot-0");
  const dst = page.getByTestId("timeline-slot-2");
  await src.hover();
  await page.mouse.down();
  await dst.hover();
  await page.mouse.up();

  const esc = (value: string) => value.replace(".", "\\.");
  // moveSlot(0, 2) on [01, 02, 03, 04] gives [02, 03, 01, 04].
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    new RegExp(esc(second)),
  );
  await expect(page.getByTestId("timeline-slot-1")).toHaveAttribute(
    "aria-label",
    new RegExp(esc(name(batch[2] as string))),
  );
  await expect(page.getByTestId("timeline-slot-2")).toHaveAttribute(
    "aria-label",
    new RegExp(esc(first)),
  );
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    new RegExp(esc(first)),
  );
  await page.getByTestId("redo").click();
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    new RegExp(esc(second)),
  );
});

test("deleting a clip is one undo step and the last clip cannot go", async ({ page }) => {
  await openEditor(page);
  await expect(slots(page)).toHaveCount(4);

  await page.getByTestId("timeline-slot-1").click();
  await expect(page.getByTestId("slot-panel")).toBeVisible();
  await page.getByTestId("slot-delete").click();
  await expect(slots(page)).toHaveCount(3);
  await page.getByTestId("undo").click();
  await expect(slots(page)).toHaveCount(4);
  await page.getByTestId("redo").click();
  await expect(slots(page)).toHaveCount(3);
  await page.getByTestId("undo").click();
  await expect(slots(page)).toHaveCount(4);

  // Down to one clip: delete keeps working (the panel closes each time).
  for (let i = 0; i < 3; i += 1) {
    await page.getByTestId("timeline-slot-0").click();
    await page.getByTestId("slot-delete").click();
  }
  await expect(slots(page)).toHaveCount(1);

  // The renderer keeps at least one clip (flagged call): the last one says
  // so instead of going, and the attempt spends no history entry. (The toast
  // copy also sits in its aria-live announcer — exact match keeps to one.)
  await page.getByTestId("timeline-slot-0").click();
  await page.getByTestId("slot-delete").click();
  await expect(slots(page)).toHaveCount(1);
  await expect(page.getByText("This is the last clip.", { exact: true })).toBeVisible();
  await page.getByTestId("undo").click();
  await expect(slots(page)).toHaveCount(2); // undoes the third delete, not a no-op
});

test("the red + adds clips at the end and the whole add is one undo step", async ({ page }) => {
  await openEditor(page);
  await expect(slots(page)).toHaveCount(4);

  await page.getByTestId("add-media-input").setInputFiles(extra);
  await expect(slots(page)).toHaveCount(6);
  await expect(page.getByTestId("timeline-slot-4")).toHaveAttribute(
    "aria-label",
    new RegExp(name(extra[0] as string).replace(".", "\\.")),
  );
  await expect(page.getByTestId("timeline-slot-5")).toHaveAttribute(
    "aria-label",
    new RegExp(name(extra[1] as string).replace(".", "\\.")),
  );

  await page.getByTestId("undo").click();
  await expect(slots(page)).toHaveCount(4);
  await page.getByTestId("redo").click();
  await expect(slots(page)).toHaveCount(6);
});

test("replacing a clip keeps its place and is one undo step", async ({ page }) => {
  await openEditor(page);
  const original = name(batch[0] as string);
  const incoming = name(swap);
  const esc = (value: string) => value.replace(".", "\\.");
  const slot = page.getByTestId("timeline-slot-0");
  await expect(slot).toHaveAttribute("aria-label", new RegExp(esc(original)));

  await page.getByTestId("timeline-slot-0").click();
  await page.getByTestId("slot-replace-input").setInputFiles(swap);
  await expect(slot).toHaveAttribute("aria-label", new RegExp(esc(incoming)));
  await expect(slots(page)).toHaveCount(4); // same position, same count

  await page.getByTestId("undo").click();
  await expect(slot).toHaveAttribute("aria-label", new RegExp(esc(original)));
  await page.getByTestId("redo").click();
  await expect(slot).toHaveAttribute("aria-label", new RegExp(esc(incoming)));
});

test("locking from the strip and from the panel is one undo step each", async ({ page }) => {
  await openEditor(page);

  // Flow D's per-slot lock icon, right on the filmstrip.
  const stripLock = page.getByTestId("slot-lock-1");
  await expect(stripLock).toHaveAttribute("aria-pressed", "false");
  await stripLock.click();
  await expect(stripLock).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("undo").click();
  await expect(stripLock).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("redo").click();
  await expect(stripLock).toHaveAttribute("aria-pressed", "true");

  // The slot panel's Lock does the same for the selected clip.
  await page.getByTestId("timeline-slot-0").click();
  const panelLock = page.getByTestId("slot-lock");
  await expect(panelLock).toHaveAttribute("aria-pressed", "false");
  await panelLock.click();
  await expect(panelLock).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("undo").click();
  await expect(panelLock).toHaveAttribute("aria-pressed", "false");
});

test("the playhead moves along the ruler while the preview plays", async ({ page }) => {
  await openEditor(page);
  const playhead = page.getByTestId("playhead");
  const before = ((await playhead.boundingBox())?.x) ?? 0;

  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  // At 40 px/s the line walks right along the ruler within a moment.
  await expect
    .poll(async () => ((await playhead.boundingBox())?.x) ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(before + 16);

  // Pause parks it exactly where the preview stopped (read the position).
  await page.getByRole("button", { name: "Pause" }).click();
  await page.waitForTimeout(300); // let the 100 ms glide settle
  const held = ((await playhead.boundingBox())?.x) ?? 0;
  await page.waitForTimeout(500);
  expect(((await playhead.boundingBox())?.x) ?? 0).toBe(held);
});

test("the playhead can be dragged back and forth to scrub the preview", async ({ page }) => {
  await openEditor(page);
  await expect(page.getByRole("button", { name: "Play" })).toBeEnabled({ timeout: 30_000 });
  const time = page.getByTestId("preview-time");
  await expect(time).toHaveText(/^0:00\.\d$/);
  const playhead = page.getByTestId("playhead");

  // Grab the indicator and slide 120 px right — 3 s at 40 px/s.
  const box = (await playhead.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(time).toHaveText(/^0:0[2-3]\.\d$/); // forward, as the finger took it

  // Slide it back the same distance — the preview returns to the start.
  const there = (await playhead.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(there.x + there.width / 2, there.y + there.height / 2);
  await page.mouse.down();
  await page.mouse.move(there.x + there.width / 2 - 120, there.y + there.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(time).toHaveText(/^0:00\.\d$/); // back where it began

  // Scrubbing spent no history: undo is still disabled (it is not an edit).
  await expect(page.getByTestId("undo")).toBeDisabled();
});

/**
 * Mobile tap-through regression (found on a phone): the panel used to open
 * during the slot's `pointerup`, so the touch's compatibility `click` was
 * dispatched against the freshly rendered panel and landed on Delete —
 * "tap a clip, Clip deleted." Selection now happens on the click itself,
 * which is the last event of the tap, so the panel cannot appear under the
 * finger in time. Real touch events at a phone viewport.
 */
test.describe("touch: a tap opens the panel, it never deletes", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("tapping clips (first and neighbour) selects them without deleting", async ({ page }) => {
    await openEditor(page);
    const count = () => page.locator('[data-testid^="timeline-slot-"]').count();

    // Tap the first clip: the panel opens and all four clips survive.
    const first = page.getByTestId("timeline-slot-0");
    let box = (await first.boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId("slot-panel")).toBeVisible();
    await expect(page.getByTestId("slot-panel")).toContainText("Clip 1");
    await page.waitForTimeout(250); // give any trailing click time to land
    await expect(page.getByText("Clip deleted.", { exact: true })).toHaveCount(0);
    expect(await count()).toBe(4);

    // Tap a neighbour: it becomes the selection — still nothing deleted.
    const third = page.getByTestId("timeline-slot-2");
    box = (await third.boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId("slot-panel")).toContainText("Clip 3");
    await page.waitForTimeout(250);
    await expect(page.getByText("Clip deleted.", { exact: true })).toHaveCount(0);
    expect(await count()).toBe(4);

    // The panel's own controls still work: Lock toggles under a real tap.
    await page.getByTestId("slot-lock").tap();
    await expect(page.getByTestId("slot-lock")).toHaveAttribute("aria-pressed", "true");
    expect(await count()).toBe(4);
  });
});
