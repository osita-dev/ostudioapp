# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: drafts.spec.ts >> Flow H: reload restores the project exactly; Home lists the draft
- Location: tests\e2e\drafts.spec.ts:36:1

# Error details

```
Error: locator.click: Error: strict mode violation: getByTestId('draft-delete') resolved to 2 elements:
    1) <div tabindex="-1" role="menuitem" data-testid="draft-delete" data-orientation="vertical" data-radix-collection-item="" class="relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0">Delete</div> aka locator('#radix-_r_3_').getByTestId('draft-delete')
    2) <div tabindex="-1" role="menuitem" data-testid="draft-delete" data-orientation="vertical" data-radix-collection-item="" class="relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0">Delete</div> aka getByRole('menuitem', { name: 'Delete' })

Call log:
  - waiting for getByTestId('draft-delete')

```

# Page snapshot

```yaml
- generic [ref=f1e1]:
  - generic [aria-hidden] [ref=f1e2]:
    - generic [ref=f1e3]:
      - banner [ref=f1e4]:
        - heading [level=1] [ref=f1e5]: O Studio
        - button [ref=f1e6]
      - main [ref=f1e10]:
        - paragraph [ref=f1e11]: Create new
        - generic [ref=f1e13]:
          - button [ref=f1e14]:
            - generic [ref=f1e21]: Video
          - button [ref=f1e22]:
            - generic [ref=f1e28]: Photo
        - region [ref=f1e30]:
          - generic [ref=f1e31]:
            - button [ref=f1e32] [cursor=pointer]:
              - generic [ref=f1e34]:
                - paragraph [ref=f1e35]: Edit
                - paragraph [ref=f1e36]:
                  - generic [ref=f1e37]: Dec 4
                  - generic [aria-hidden] [ref=f1e38]: ·
                  - generic [ref=f1e39]: 0:12
              - button [expanded] [ref=f1e40]
            - button [ref=f1e45] [cursor=pointer]:
              - generic [ref=f1e47]:
                - paragraph [ref=f1e48]: Edit
                - paragraph [ref=f1e49]:
                  - generic [ref=f1e50]: Dec 4
                  - generic [aria-hidden] [ref=f1e51]: ·
                  - generic [ref=f1e52]: 0:12
              - button [ref=f1e53]
          - paragraph [ref=f1e58]: 2 drafts
    - list
    - generic [aria-hidden]:
      - paragraph: O Studio
  - menu "Options for Edit" [active] [ref=f1e60]:
    - menuitem "Duplicate" [ref=f1e61]
    - menuitem "Delete" [ref=f1e62]
```

# Test source

```ts
  1   | /**
  2   |  * M11 (Stage 05 Flow H, Stage 13 done-when, Stage 15 "Flow H save/open"):
  3   |  * "closing and reopening restores any project exactly" and Home lists the
  4   |  * drafts (thumbnail, date, length, ⋮ menu for delete or duplicate).
  5   |  *
  6   |  * Photos only (no analysis wait): build → one edit → reload lands in the
  7   |  * editor with every slot, label and lock as it was → Back shows the card
  8   |  * with its length → the ⋮ menu duplicates and deletes → a corrupt draft
  9   |  * never crashes the boot: Home stays, the good draft survives (Flow H
  10  |  * "never crashes"). The save/load/migrate contract itself is unit-proven
  11  |  * in tests/storage.test.ts (Stage 15).
  12  |  */
  13  | import { expect, test, type Page } from "@playwright/test";
  14  | import { confirmLength, fixtureFiles } from "./fixtures";
  15  | 
  16  | const photos = fixtureFiles().all.filter((file) => file.endsWith(".png"));
  17  | const batch = photos.slice(0, 4);
  18  | 
  19  | async function openEditor(page: Page): Promise<void> {
  20  |   await page.goto("/");
  21  |   await page.locator('input[type="file"]').setInputFiles(batch);
  22  |   await expect(page.getByText("4 selected")).toBeVisible();
  23  |   await page.getByRole("button", { name: "Add", exact: true }).click();
  24  |   await confirmLength(page);
  25  |   await expect(page.getByText("4 items imported", { exact: true })).toBeVisible({
  26  |     timeout: 60_000,
  27  |   });
  28  |   await expect(page.getByTestId("tool-row")).toBeVisible();
  29  | }
  30  | 
  31  | const slots = (page: Page) => page.locator('[data-testid^="timeline-slot-"]');
  32  | 
  33  | /** The card list (Home) — count line reads "N drafts"/"1 draft". */
  34  | const cards = (page: Page) => page.getByTestId("draft-card");
  35  | 
  36  | test("Flow H: reload restores the project exactly; Home lists the draft", async ({ page }) => {
  37  |   await openEditor(page);
  38  | 
  39  |   // One edit the reload must carry: lock clip 2 from its slot panel.
  40  |   await page.getByTestId("timeline-slot-1").click();
  41  |   await expect(page.getByTestId("slot-panel")).toBeVisible();
  42  |   await page.getByTestId("slot-lock").click();
  43  |   await expect(page.getByTestId("slot-lock")).toHaveAttribute("aria-pressed", "true");
  44  | 
  45  |   // Let the autosave debounce (config.storage.autosaveMs) land the draft.
  46  |   await page.waitForTimeout(1_500);
  47  |   await page.reload();
  48  | 
  49  |   // Boot reopens the last active draft straight into the editor (flagged
  50  |   // M11 call): same slots, same order, same labels — the lock included.
  51  |   await expect(page.getByTestId("tool-row")).toBeVisible({ timeout: 30_000 });
  52  |   await expect(slots(page)).toHaveCount(4);
  53  |   await expect(page.getByTestId("timeline-slot-0")).toHaveAttribute(
  54  |     "aria-label",
  55  |     /photo-01\.png/,
  56  |   );
  57  |   await expect(page.getByTestId("timeline-slot-3")).toHaveAttribute(
  58  |     "aria-label",
  59  |     /photo-04\.png, 3\.0 seconds/,
  60  |   );
  61  |   await expect(page.getByTestId("slot-lock-1")).toHaveAttribute("aria-pressed", "true");
  62  |   await expect(page.getByTestId("preview-time")).toHaveText(/^0:00\./);
  63  | 
  64  |   // Back → Home lists the draft with its length (Flow H step 2).
  65  |   await page.getByRole("button", { name: "Back" }).click();
  66  |   await expect(cards(page)).toHaveCount(1);
  67  |   await expect(cards(page).first().getByText("Edit")).toBeVisible();
  68  |   await expect(cards(page).first().getByText("0:12")).toBeVisible(); // 4 × 3 s
  69  |   await expect(cards(page).first().locator("img")).toBeVisible(); // thumbnail
  70  |   await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");
  71  | 
  72  |   // ⋮ menu: duplicate doubles the list…
  73  |   await page.getByTestId("draft-menu").click();
  74  |   await page.getByTestId("draft-duplicate").click();
  75  |   await expect(cards(page)).toHaveCount(2);
  76  |   await expect(page.getByTestId("drafts-count")).toHaveText("2 drafts");
  77  | 
  78  |   // …and delete returns it to one (the newest card first).
  79  |   await page.getByTestId("draft-menu").first().click();
> 80  |   await page.getByTestId("draft-delete").click();
      |                                          ^ Error: locator.click: Error: strict mode violation: getByTestId('draft-delete') resolved to 2 elements:
  81  |   await expect(cards(page)).toHaveCount(1);
  82  |   await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");
  83  | 
  84  |   // Opening the card lands back in the editor with the same content.
  85  |   await cards(page).first().click();
  86  |   await expect(page.getByTestId("tool-row")).toBeVisible({ timeout: 15_000 });
  87  |   await expect(slots(page)).toHaveCount(4);
  88  |   await expect(page.getByTestId("slot-lock-1")).toHaveAttribute("aria-pressed", "true");
  89  | });
  90  | 
  91  | test("a corrupt draft never crashes the boot — Home stays (Flow H)", async ({ page }) => {
  92  |   await openEditor(page);
  93  |   await page.waitForTimeout(1_500); // the real draft is written by now
  94  | 
  95  |   // Write a row no schema can read and mark it as the one to reopen.
  96  |   await page.evaluate(async () => {
  97  |     const open = indexedDB.open("o-studio", 1);
  98  |     const db: IDBDatabase = await new Promise((resolve, reject) => {
  99  |       open.onsuccess = () => resolve(open.result);
  100 |       open.onerror = () => reject(open.error);
  101 |     });
  102 |     await new Promise<void>((resolve, reject) => {
  103 |       const tx = db.transaction(["projects", "settings"], "readwrite");
  104 |       tx.objectStore("projects").put({ id: "corrupt-draft", version: "∞", slots: "nope" });
  105 |       tx.objectStore("settings").put("corrupt-draft", "activeDraftId");
  106 |       tx.oncomplete = () => resolve();
  107 |       tx.onerror = () => reject(tx.error);
  108 |       tx.onabort = () => reject(tx.error);
  109 |     });
  110 |     db.close();
  111 |   });
  112 | 
  113 |   await page.reload();
  114 | 
  115 |   // Home stays up, nothing throws, and the good draft still lists.
  116 |   await expect(page.getByText("Create new")).toBeVisible({ timeout: 30_000 });
  117 |   await expect(page.getByTestId("tool-row")).toHaveCount(0);
  118 |   await expect(cards(page)).toHaveCount(1);
  119 |   await expect(page.getByTestId("drafts-count")).toHaveText("1 draft");
  120 | });
  121 | 
```