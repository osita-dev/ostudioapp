/**
 * M11 (Stage 06 "Responsive behavior", FR-31 / Stage 13 done-when): "the
 * layout adapts at the three sizes" — same components, same state.
 *
 *   Phone (390): exactly the vertical stack — preview, controls, time,
 *   then timeline / panel / tool row, with tool panels as bottom drawers.
 *   Tablet (834) and desktop (1280): preview on the left, the editing
 *   strip along the bottom of the right column with more room, and the
 *   tool panels docked as a right-side panel instead of bottom drawers.
 *
 * The geometry assertions pin the split (time row left of the divider,
 * tool row right of it) and the drawer's edge on each side.
 */
import { expect, test, type Page } from "@playwright/test";
import { confirmLength, fixtureFiles } from "./fixtures";

const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
const batch = photos.slice(0, 4);

async function openEditor(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(batch);
  await expect(page.getByText("4 selected")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await confirmLength(page);
  await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("tool-row")).toBeVisible();
}

test("phone: the vertical stack with a bottom drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);

  // The editing strip sits under the preview, full width (phone layout).
  const tool = await page.getByTestId("tool-row").boundingBox();
  expect(tool).not.toBeNull();
  expect(tool!.x).toBeLessThan(20);
  expect(tool!.width).toBeGreaterThan(350);

  // A tool panel opens as a bottom sheet, flush with the bottom edge.
  await page.getByTestId("tool-sound").click();
  const panel = await page.getByTestId("sound-drawer-panel").boundingBox();
  expect(panel).not.toBeNull();
  expect(panel!.x).toBeLessThan(2);
  expect(panel!.width).toBeGreaterThan(350);
  expect(panel!.y + panel!.height).toBeGreaterThan(842);
});

/** Shared tablet/desktop assertions (Stage 06:42, FR-31). */
async function expectSideLayout(page: Page, width: number, height: number): Promise<void> {
  // Preview block docked left: the time row lives in the left column…
  const time = await page.getByTestId("preview-time").boundingBox();
  expect(time).not.toBeNull();
  expect(time!.x).toBeLessThan(width * 0.46);

  // …and the editing strip (tool row) in the right column.
  const tool = await page.getByTestId("tool-row").boundingBox();
  expect(tool).not.toBeNull();
  expect(tool!.x).toBeGreaterThan(width * 0.4);
  expect(tool!.x + tool!.width).toBeGreaterThan(width - 40);

  // The tool panel docks as a full-height side panel on the right edge.
  await page.getByTestId("tool-sound").click();
  const panel = await page.getByTestId("sound-drawer-panel").boundingBox();
  expect(panel).not.toBeNull();
  expect(panel!.x + panel!.width).toBeGreaterThan(width - 5);
  expect(panel!.height).toBeGreaterThan(height - 5);
  expect(panel!.x).toBeGreaterThan(width * 0.4); // a side panel, not full-screen
}

test("tablet (834×1112): preview left, strip right, panels docked", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await openEditor(page);
  await expectSideLayout(page, 834, 1112);
});

test("desktop (1280×828): the same layout, larger", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 828 });
  await openEditor(page);
  await expectSideLayout(page, 1280, 828);
});
