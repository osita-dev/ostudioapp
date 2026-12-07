/**
 * P2-M10 (addendum Stage 06 completion) done-when: "every Stage 06 control
 * works in e2e at the three sizes, each action is one undo step, and the
 * Phase 1 suite stays green."
 *
 * One sweep per viewport (the responsive spec's three sizes), each running
 * the full Stage 06 surface against the same deterministic fixture build —
 * 4 photos → Auto → Slideshow (12 s, sections Hook/Body/Outro):
 *
 *   - the length sheet's Energy slider (Calm → Hype) whose dragged value
 *     rides into the build;
 *   - the eleven-button tool row (two rows under lg, one row above it);
 *   - the Type drawer: Auto note, all eight recipes with their flavors; a
 *     type pick and a flavor pick that each re-plan the unlocked slots as
 *     ONE undo step (Breathe / Peak joining the markers proves the rebuild);
 *   - the Energy drawer: one drag = one undo step, sheet stays open (the
 *     Sound drawer's A/B rule);
 *   - the Sound drawer's effects switch and volume — one step each, with
 *     the disabled volume proving a blocked click spends no step;
 *   - the timeline section markers, the Shuffle style note and the music
 *     microcopy.
 *
 * Sliders are driven by a click on the track (the sound spec's pattern);
 * every drawer is modal, so each undo follows the real user's path: close,
 * undo, reopen. The arc planner is unit-proven (tests/arc.test.ts) — here
 * we only prove the wiring: store → project → markers.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
const batch = photos.slice(0, 4);

/** The Stage 06 tool row: Type and Energy lead the nine M8/M9 tools. */
const TOOL_IDS = [
  "type",
  "energy",
  "style",
  "shuffle",
  "music",
  "sound",
  "details",
  "text",
  "canvas",
  "effects",
  "speed",
] as const;

/** Click a fraction along a slider's track (sound.spec's interaction). */
async function clickTrack(page: Page, testid: string, fraction: number): Promise<void> {
  const slider = page.getByTestId(testid);
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw new Error(`${testid} has no box`);
  await page.mouse.click(box.x + box.width * fraction, box.y + box.height / 2);
}

async function openTool(page: Page, id: string, drawer: string): Promise<void> {
  await page.getByTestId(`tool-${id}`).click();
  await expect(page.getByTestId(drawer)).toBeVisible();
}

/** Drawers are modal over the undo pair: close before undoing (M10 rule). */
async function closeDrawer(page: Page, label: string, drawer: string): Promise<void> {
  await page.getByRole("button", { name: label }).click();
  await expect(page.getByTestId(drawer)).toHaveCount(0);
}

async function sweep(page: Page, width: number): Promise<void> {
  // ── Build: photos → Auto → Slideshow, with the sheet's Energy dragged ──
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(batch);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("length-sheet")).toBeVisible({ timeout: 60_000 });

  // Stage 06 microcopy at the sheet's slider ends (Calm → Hype).
  await expect(page.getByTestId("energy-low")).toHaveText("Calm");
  await expect(page.getByTestId("energy-high")).toHaveText("Hype");
  await clickTrack(page, "energy-slider", 0.8);

  await confirmLength(page);
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();

  // ── Tool row: eleven buttons — two rows under lg, one row at lg+ ──
  await expect(page.getByTestId("tool-row").getByRole("button")).toHaveCount(11);
  for (const id of TOOL_IDS) await expect(page.getByTestId(`tool-${id}`)).toBeVisible();
  const row = await page.getByTestId("tool-row").boundingBox();
  if (!row) throw new Error("tool-row has no box");
  if (width >= 1024) expect(row.height).toBeLessThan(75); // one row of ~54 px
  else expect(row.height).toBeGreaterThan(90); // two rows of ~54 px + gaps

  // ── Section markers: Slideshow plans exactly Hook, Body, Outro ──
  const markers = page.locator('[data-testid^="section-marker-"]');
  await expect(page.getByTestId("section-markers")).toBeVisible();
  await expect(markers).toHaveCount(3);
  await expect(page.getByTestId("section-marker-hook")).toHaveText("Hook");
  await expect(page.getByTestId("section-marker-body")).toHaveText("Body");
  await expect(page.getByTestId("section-marker-outro")).toHaveText("Outro");

  // ── Type drawer: Auto note + every recipe with its flavors ──
  await openTool(page, "type", "type-drawer");
  await expect(page.getByTestId("type-auto")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("type-auto-note")).toHaveText(
    "Auto picked Slideshow for this video. Change it anytime",
  );
  await expect(page.locator('[data-testid^="type-pick-"]')).toHaveCount(8);
  await expect(page.getByTestId("type-pick-hype")).toBeVisible();
  await expect(page.getByTestId("type-flavor-hype-forte")).toBeVisible();
  await expect(page.getByTestId("type-flavor-slideshow-warm")).toBeVisible();
  await expect(page.getByTestId("type-music-note")).toHaveCount(0); // slideshow needs none

  // Picking Hype re-plans the slots: Breathe joins the markers (5 sections).
  await page.getByTestId("type-pick-hype").click(); // the sheet closes (Flow F)
  await expect(page.getByTestId("type-drawer")).toHaveCount(0);
  await expect(page.getByTestId("section-marker-breathe")).toHaveText("Breathe");
  await expect(markers).toHaveCount(5);

  // Reopen: Hype is checked and its music-required note shows (no track yet).
  await openTool(page, "type", "type-drawer");
  await expect(page.getByTestId("type-auto-note")).toHaveCount(0);
  await expect(page.getByTestId("type-pick-hype")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("type-music-note")).toHaveText("Add music for beat-synced cuts");
  await closeDrawer(page, "Close type", "type-drawer");

  // ONE undo reverts the pick: Auto is back, Breathe is gone.
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("section-marker-breathe")).toHaveCount(0);
  await expect(markers).toHaveCount(3);
  await openTool(page, "type", "type-drawer");
  await expect(page.getByTestId("type-auto")).toHaveAttribute("aria-pressed", "true");
  await closeDrawer(page, "Close type", "type-drawer");

  // ── A flavor pick = recipe + flavor in one action, one undo step ──
  await openTool(page, "type", "type-drawer");
  await page.getByTestId("type-flavor-party-sweet").click(); // the sheet closes
  await expect(page.getByTestId("type-drawer")).toHaveCount(0);
  await expect(markers).toHaveCount(4); // Party: Hook, Body, Peak, Outro
  await expect(page.getByTestId("section-marker-peak")).toBeVisible();
  await openTool(page, "type", "type-drawer");
  await expect(page.getByTestId("type-pick-party")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("type-flavor-party-sweet")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await closeDrawer(page, "Close type", "type-drawer");
  await page.getByTestId("undo").click(); // one step back to Auto/Slideshow
  await expect(markers).toHaveCount(3);
  await expect(page.getByTestId("section-marker-peak")).toHaveCount(0);

  // ── Energy drawer: the sheet's value rode in; one drag = one undo step ──
  await openTool(page, "energy", "energy-drawer");
  await expect(page.getByTestId("energy-drawer-low")).toHaveText("Calm");
  await expect(page.getByTestId("energy-drawer-high")).toHaveText("Hype");
  const initialEnergy =
    (await page.getByTestId("energy-value").textContent())?.trim() ?? "";
  expect(Number(initialEnergy)).toBeGreaterThan(60); // the sheet's drag, not the 40 default
  await clickTrack(page, "energy-drawer-slider", 0.2);
  await expect(page.getByTestId("energy-value")).not.toHaveText(initialEnergy);
  // The sheet stays open after the commit (the Sound drawer's A/B rule)…
  await expect(page.getByTestId("energy-drawer")).toBeVisible();
  await closeDrawer(page, "Close energy", "energy-drawer");
  await page.getByTestId("undo").click();
  await openTool(page, "energy", "energy-drawer");
  await expect(page.getByTestId("energy-value")).toHaveText(initialEnergy);
  await closeDrawer(page, "Close energy", "energy-drawer");

  // ── Sound drawer: effects switch + volume, one undo step each ──
  await openTool(page, "sound", "sound-drawer");
  await expect(page.getByTestId("sound-sfx")).toHaveAttribute("aria-checked", "true"); // DEFAULT on
  await expect(page.getByTestId("sound-sfx-volume-value")).toHaveText("100%");

  // The volume: one click = one history entry.
  await clickTrack(page, "sound-sfx-volume", 0.5);
  await expect(page.getByTestId("sound-sfx-volume-value")).not.toHaveText("100%");
  await closeDrawer(page, "Close sound", "sound-drawer");
  await page.getByTestId("undo").click();
  await openTool(page, "sound", "sound-drawer");
  await expect(page.getByTestId("sound-sfx-volume-value")).toHaveText("100%");

  // The switch: one entry — while a click on the disabled volume adds
  // NONE, so the single undo below must land back on "on".
  await page.getByTestId("sound-sfx").click();
  await expect(page.getByTestId("sound-sfx")).toHaveAttribute("aria-checked", "false");
  await clickTrack(page, "sound-sfx-volume", 0.3); // disabled → no commit
  await expect(page.getByTestId("sound-sfx-volume-value")).toHaveText("100%");
  await closeDrawer(page, "Close sound", "sound-drawer");
  await page.getByTestId("undo").click();
  await openTool(page, "sound", "sound-drawer");
  await expect(page.getByTestId("sound-sfx")).toHaveAttribute("aria-checked", "true");
  await closeDrawer(page, "Close sound", "sound-drawer");

  // ── The Shuffle note names the style the edit keeps ──
  await openTool(page, "shuffle", "shuffle-drawer");
  await expect(page.getByTestId("shuffle-note")).toHaveText("Shuffle keeps the Slideshow style");
  await closeDrawer(page, "Close shuffle", "shuffle-drawer");

  // ── The music microcopy in the empty state ──
  await openTool(page, "music", "music-drawer");
  await expect(page.getByTestId("music-microcopy")).toHaveText("Add music for beat-synced cuts");
  await closeDrawer(page, "Close music", "music-drawer");
}

test("phone (390×844): every Stage 06 control, one undo step each", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await sweep(page, 390);
});

test("tablet (834×1112): every Stage 06 control, one undo step each", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 834, height: 1112 });
  await sweep(page, 834);
});

test("desktop (1280×828): every Stage 06 control, one undo step each", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 828 });
  await sweep(page, 1280);
});
