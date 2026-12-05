/**
 * M11 (Stage 05 Flow H, Stage 13 done-when, Stage 15 "Flow H save/open"):
 * "closing and reopening restores any project exactly" and Home lists the
 * drafts (thumbnail, date, length, ⋮ menu for delete or duplicate).
 *
 * Photos only (no analysis wait): build → one edit → reload lands in the
 * editor with every slot, label and lock as it was → Back shows the card
 * with its length → the ⋮ menu duplicates and deletes → a corrupt draft
 * never crashes the boot: Home stays, the good draft survives (Flow H
 * "never crashes"). The save/load/migrate contract itself is unit-proven
 * in tests/storage.test.ts (Stage 15).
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

const slots = (page: Page) => page.locator('[data-testid^="timeline-slot-"]');

/** The card list (Home) — count line reads "N drafts"/"1 draft". */
const cards = (page: Page) => page.getByTestId("draft-card");

test("Flow H: reload restores the project exactly; Home lists the draft", async ({ page }) => {
  await openEditor(page);

  // One edit the reload must carry: lock clip 2 from its slot panel.
  await page.getByTestId("timeline-slot-1").click();
  await expect(page.getByTestId("slot-panel")).toBeVisible();
  await page.getByTestId("slot-lock").click();
  await expect(page.getByTestId("slot-lock")).toHaveAttribute("aria-pressed", "true");

  // Let the autosave debounce (config.storage.autosaveMs) land the draft.
  await page.waitForTimeout(1_500);
  await page.reload();

  // Boot reopens the last active draft straight into the editor (flagged
  // M11 call): same slots, same order, same labels — the lock included.
  await expect(page.getByTestId("tool-row")).toBeVisible({ timeout: 30_000 });
  await expect(slots(page)).toHaveCount(4);
  await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
    "aria-label",
    /photo-01\.png/,
  );
  await expect(page.getByTestId("timeline-slot-3")).toHaveAttribute(
    "aria-label",
    /photo-04\.png, 3\.0 seconds/,
  );
  await expect(page.getByTestId("slot-lock-1")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("preview-time")).toHaveText(/^0:00\./);

  // Back → Home lists the draft with its length (Flow H step 2).
  await page.getByRole("button", { name: "Back" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first().getByText("Edit")).toBeVisible();
  await expect(cards(page).first().getByText("0:12")).toBeVisible(); // 4 × 3 s
  await expect(cards(page).first().locator("img")).toBeVisible(); // thumbnail
  await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");

  // ⋮ menu: duplicate doubles the list…
  await page.getByTestId("draft-menu").click();
  await page.getByTestId("draft-duplicate").click();
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByTestId("drafts-count")).toHaveText("2 drafts");
  // The first menu unmounts after its close animation (Radix presence) —
  // wait it out, or its Delete item lingers alongside the next menu's.
  await expect(page.getByTestId("draft-duplicate")).toHaveCount(0);

  // …and delete returns it to one (the newest card first).
  await page.getByTestId("draft-menu").first().click();
  await page.getByTestId("draft-delete").click();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");

  // Opening the card lands back in the editor with the same content.
  await cards(page).first().click();
  await expect(page.getByTestId("tool-row")).toBeVisible({ timeout: 15_000 });
  await expect(slots(page)).toHaveCount(4);
  await expect(page.getByTestId("slot-lock-1")).toHaveAttribute("aria-pressed", "true");
});

test("a corrupt draft never crashes the boot — Home stays (Flow H)", async ({ page }) => {
  await openEditor(page);
  await page.waitForTimeout(1_500); // the real draft is written by now

  // Write a row no schema can read and mark it as the one to reopen.
  await page.evaluate(async () => {
    const open = indexedDB.open("o-studio", 1);
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["projects", "settings"], "readwrite");
      tx.objectStore("projects").put({ id: "corrupt-draft", version: "∞", slots: "nope" });
      tx.objectStore("settings").put("corrupt-draft", "activeDraftId");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });

  await page.reload();

  // Home stays up, nothing throws, and the good draft still lists.
  await expect(page.getByText("Create new")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("tool-row")).toHaveCount(0);
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");
});
