/**
 * Storage (M11, Stage 15: "Storage: save, load, migrate an old project
 * version"). fake-indexeddb stands in for the browser so the real db.ts +
 * drafts.ts run unmodified: the exact save/load round trip (FR-28 restores
 * exactly), the newest-first list with its corrupt-row filter, the active
 * draft id boot reopens, delete/duplicate (Flow H's ⋮ menu), and the
 * version ladder an old record climbs (Stage 08 migrate stepwise).
 */
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { buildSampleProject } from "@/engine/sampleProject";
import type { Project } from "@/engine/types";
import { getDb } from "@/storage/db";
import {
  DRAFT_VERSION,
  deleteDraft,
  duplicateDraft,
  getActiveDraftId,
  getDraft,
  listDrafts,
  migrateDraft,
  parseDraft,
  saveDraft,
  setActiveDraftId,
} from "@/storage/drafts";

const MEDIA = [
  { id: "media-a", kind: "photo", duration: 0 },
  { id: "media-b", kind: "video", duration: 4.5 },
  { id: "media-c", kind: "photo", duration: 0 },
];

/** A distinct project per call; ids namespace each test's rows. */
function makeProject(id: string): Project {
  return { ...buildSampleProject(MEDIA, { now: 1_700_000_000_000 }), id };
}

describe("save / load", () => {
  it("round-trips a project exactly (FR-28 restores exactly)", async () => {
    const project = makeProject("rt-project");
    const stored = await saveDraft(project);

    const loaded = await getDraft(stored.id);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    // Every field survives, including the slots' trims and the mix.
    expect(loaded.project).toEqual(stored);
    expect(loaded.project).toEqual({ ...project, updatedAt: stored.updatedAt });
    expect(stored.updatedAt).toBeGreaterThan(0);
  });

  it("lists drafts newest first and skips unreadable rows", async () => {
    const older = await saveDraft(makeProject("list-older"));
    const newer = await saveDraft(makeProject("list-newer"));
    const db = await getDb();
    // Distinct stamps: the two saves above may share a millisecond.
    await db.put("projects", { ...older, updatedAt: older.updatedAt - 60_000 });
    await db.put("projects", { ...newer, updatedAt: newer.updatedAt + 60_000 });
    // A row nothing can read: skipped by the list, never deleted.
    await db.put("projects", { id: "list-corrupt", version: "one" });

    const ids = (await listDrafts()).map((draft) => draft.id);
    expect(ids).toContain("list-older");
    expect(ids).toContain("list-newer");
    expect(ids).not.toContain("list-corrupt");
    expect(ids.indexOf("list-newer")).toBeLessThan(ids.indexOf("list-older"));
    expect((await db.get("projects", "list-corrupt"))).toBeDefined();
  });

  it("remembers the active draft id (boot reopens it) and forgets it on delete", async () => {
    expect(await getActiveDraftId()).toBeNull();

    const project = makeProject("active-project");
    await saveDraft(project);
    await setActiveDraftId(project.id);
    expect(await getActiveDraftId()).toBe(project.id);

    await deleteDraft(project.id);
    expect((await getDraft(project.id)).ok).toBe(false);
    expect(await getActiveDraftId()).toBeNull();
  });

  it("duplicates a draft under a new id, keeping the content (⋮ menu)", async () => {
    const original = await saveDraft(makeProject("dup-original"));

    const copy = await duplicateDraft(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.name).toBe(original.name); // flagged M11 call: name is kept

    const loaded = await getDraft(copy.id);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.project.slots).toEqual(original.slots);
  });
});

describe("migrate", () => {
  it("climbs an old version stepwise to DRAFT_VERSION (Stage 08)", () => {
    const base = buildSampleProject(MEDIA, { now: 1_700_000_000_000 });
    // The pre-release shape: no version stamp, no mix block, slots without
    // the per-slot sfx field the M9/M10 shapes carry.
    const old = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    delete old.version;
    delete old.mix;
    for (const slot of old.slots as Record<string, unknown>[]) delete slot.sfx;

    const migrated = migrateDraft(old);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.data.version).toBe(DRAFT_VERSION);
    expect(migrated.data.mix).toEqual(config.sound.defaults);
    // v2 (P2-M2): the Phase 2 fields arrive planner-ready.
    expect(migrated.data.recipeId).toBe("auto");
    expect(migrated.data.resolved).toBeNull();
    expect(migrated.data.flavorId).toBe("");
    expect(migrated.data.energy).toBe(config.recipes.defaultEnergy);
    expect(migrated.data.sections).toEqual([]);
    expect(migrated.data.hits).toEqual([]);
    expect(migrated.data.sfx).toEqual([]);
    expect(migrated.data.details).toEqual({});
    expect(
      (migrated.data.slots as Record<string, unknown>[]).every(
        (slot) =>
          slot.sfx === null && slot.sectionRole === null && slot.beatRole === null,
      ),
    ).toBe(true);

    // …and the migrated record validates as a Project.
    const parsed = parseDraft(old);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.project.slots[0]!.sfx).toBeNull();
  });

  it("upgrades an exact v1 draft one step to the Phase 2 shape (P2-M2)", () => {
    const v1 = JSON.parse(JSON.stringify(buildSampleProject(MEDIA))) as Record<string, unknown>;
    v1.version = 1;
    for (const key of [
      "recipeId",
      "resolved",
      "flavorId",
      "energy",
      "sections",
      "hits",
      "sfx",
      "details",
    ]) {
      delete v1[key];
    }
    for (const slot of v1.slots as Record<string, unknown>[]) {
      delete slot.sectionRole;
      delete slot.beatRole;
    }

    const migrated = migrateDraft(v1);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.data.version).toBe(2);
    expect(migrated.data.recipeId).toBe("auto");
    expect(migrated.data.energy).toBe(config.recipes.defaultEnergy);

    const parsed = parseDraft(v1);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.hits).toEqual([]);
      expect(parsed.project.details).toEqual({});
      expect(parsed.project.slots[0]!.sectionRole).toBeNull();
      expect(parsed.project.slots[0]!.beatRole).toBeNull();
    }
  });

  it("refuses a record from a newer version instead of guessing", () => {
    const future = { ...buildSampleProject(MEDIA), version: DRAFT_VERSION + 1 };
    const result = migrateDraft(future);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/newer/);
    expect(parseDraft(future).ok).toBe(false);
  });

  it("never throws on garbage (a corrupt draft stays unreadable, not fatal)", () => {
    expect(migrateDraft(null).ok).toBe(false);
    expect(migrateDraft([1, 2, 3]).ok).toBe(false);
    expect(migrateDraft({ version: "one" }).ok).toBe(false);
    // {} migrates its mix up but still fails Zod's required fields.
    expect(parseDraft("not a project").ok).toBe(false);
    expect(parseDraft({}).ok).toBe(false);
    expect(parseDraft({ version: DRAFT_VERSION }).ok).toBe(false);
  });
});
