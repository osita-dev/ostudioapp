/**
 * Drafts (M11, Flow H / FR-28 + Stage 06 screen 1): every project autosaves
 * as a draft on this device — no account, no server (Stage 08 storage).
 * Stage 08: "on load, Zod validates the project, and a migrate(project)
 * function upgrades older versions step by step" — every saved project
 * carries a version number, so old drafts never silently break.
 *
 * The pure encode/decode/migrate contract is kept separate from the
 * IndexedDB calls: `migrateDraft` and `parseDraft` are synchronous and
 * browser-free, so Stage 15's storage tests (save, load, migrate) prove the
 * contract directly; the CRUD wrappers below add persistence over db.ts.
 */
import { z } from "zod";
import { nanoid } from "nanoid";
import { config } from "@/config";
import { getDb } from "@/storage/db";
import type { Project } from "@/engine/types";

/** Draft record version. Tracks PROJECT_VERSION in engine/build.ts (2). */
export const DRAFT_VERSION = 2;

/* ------------------------------------------------------------------ *
 * The schema: mirrors engine/types.ts Project exactly (M11 note at
 * types.ts:3), so `result.data` assigns to Project without a cast.
 * ------------------------------------------------------------------ */

const presetRefSchema = z.object({
  id: z.string(),
  params: z.record(z.string(), z.number()).optional(),
});

const slotSchema = z.object({
  id: z.string(),
  mediaId: z.string(),
  start: z.number(),
  duration: z.number(),
  sourceIn: z.number(),
  sourceOut: z.number(),
  locked: z.boolean(),
  speed: presetRefSchema,
  camera: presetRefSchema,
  effect: presetRefSchema.nullable(),
  transitionOut: presetRefSchema.nullable(),
  sfx: z.string().nullable(),
  fill: z.enum(["none", "blur"]),
  // Phase 2 (P2-M2): planner-owned roles — null until the arc/hit planners
  // fill them at build (P2-M4), exactly as engine/types.ts declares them.
  sectionRole: z
    .enum(["hook", "build", "peak", "breathe", "body", "outro"])
    .nullable(),
  beatRole: z.enum(["accent", "hit", "drop", "fill"]).nullable(),
});

/** Phase 2 (P2-M2): the planner output and Details sheet on the project. */
const sectionSchema = z.object({
  role: z.enum(["hook", "build", "peak", "breathe", "body", "outro"]),
  start: z.number(),
  end: z.number(),
});

const hitSchema = z.object({
  id: z.string(),
  type: z.enum(["flash", "snap-zoom", "zoom-punch", "shake", "glitch", "freeze"]),
  time: z.number(),
  duration: z.number(),
  slotId: z.string().optional(),
  intensity: z.number(),
  sfxId: z.string().optional(),
});

const sfxEventSchema = z.object({
  id: z.string(),
  sfxId: z.string(),
  time: z.number(),
  gain: z.number(),
});

const detailsSchema = z.object({
  title: z.string().optional(),
  subtitle: z.string().optional(),
  cta: z.string().optional(),
  logoMediaId: z.string().optional(),
});

const mixSchema = z.object({
  ducking: z.boolean(),
  balance: z.number(),
  muteOriginal: z.boolean(),
  // P2-M10: drafts saved before the effects switch predate these keys —
  // the defaults keep their sound exactly as it was (on, shipped level).
  sfxEnabled: z.boolean().default(true),
  sfxVolume: z.number().default(1),
});

const textItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  start: z.number(),
  duration: z.number(),
  animation: presetRefSchema,
  position: z.object({ x: z.number(), y: z.number() }),
  fontId: z.string(),
  color: z.string(),
  // P2-M9: the planner's own items are tagged; absent = the user's title
  // (old drafts predate the tag and read as manual — no migration needed).
  origin: z.literal("plan").optional(),
});

const projectSchema = z.object({
  version: z.number().int(),
  id: z.string(),
  name: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  canvas: z.object({ width: z.number(), height: z.number(), fps: z.number() }),
  seed: z.number(),
  style: z.string(),
  targetLength: z.union([z.number(), z.literal("auto")]),
  fitMode: z.enum(["fit", "reuse", "stretch", "best", "all"]),
  keepOrder: z.boolean(),
  mediaIds: z.array(z.string()),
  slots: z.array(slotSchema),
  skippedMediaIds: z.array(z.string()),
  music: z.object({ mediaId: z.string(), offset: z.number() }).optional(),
  mix: mixSchema,
  text: z.array(textItemSchema),
  // Phase 2 fields (P2-M2), mirroring engine/types.ts Project.
  recipeId: z.string(),
  resolved: z.object({ recipeId: z.string(), reason: z.string() }).nullable(),
  flavorId: z.string(),
  energy: z.number(),
  sections: z.array(sectionSchema),
  hits: z.array(hitSchema),
  sfx: z.array(sfxEventSchema),
  details: detailsSchema,
});

/* ------------------------------------------------------------------ *
 * Migration ladder (Stage 08: "upgrades older versions step by step").
 * ------------------------------------------------------------------ */

type MigrationStep = (data: Record<string, unknown>) => Record<string, unknown>;

/**
 * v0 → v1: the pre-release shape a draft could carry before M10's mix
 * defaults and M9's per-slot SFX — `mix` may be missing (fill it from the
 * config defaults) and slots may lack `sfx` (null = the current default).
 * A record with no `version` at all reads as v0.
 */
const MIGRATIONS: Record<number, MigrationStep> = {
  0: (data) => {
    const mix = { ...config.sound.defaults, ...((data.mix ?? {}) as object) };
    const slots = Array.isArray(data.slots)
      ? data.slots.map((slot) =>
          typeof slot === "object" && slot !== null && "sfx" in slot
            ? slot
            : { ...(slot as Record<string, unknown>), sfx: null },
        )
      : data.slots;
    return { ...data, version: 1, mix, slots };
  },
  /**
   * v1 → v2 (P2-M2, Stage 08): the Phase 2 fields a pre-Phase-2 draft never
   * carried — Auto recipe with no resolution yet, empty planner outputs the
   * next build fills (arc/hit planners, P2-M4), Energy at the P3 default,
   * empty Details, and the two nullable planner roles on every slot.
   */
  1: (data) => {
    const slots = Array.isArray(data.slots)
      ? data.slots.map((slot) =>
          typeof slot === "object" && slot !== null
            ? { ...(slot as Record<string, unknown>), sectionRole: null, beatRole: null }
            : slot,
        )
      : data.slots;
    return {
      ...data,
      version: 2,
      recipeId: "auto",
      resolved: null,
      flavorId: "",
      energy: config.recipes.defaultEnergy,
      sections: [],
      hits: [],
      sfx: [],
      details: {},
      slots,
    };
  },
};

export type MigrateResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; reason: string };

/** Run the ladder up to DRAFT_VERSION. Never throws. */
export function migrateDraft(raw: unknown): MigrateResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "not a draft record" };
  }
  let data = raw as Record<string, unknown>;
  const rawVersion = data.version;
  if (
    rawVersion !== undefined &&
    (typeof rawVersion !== "number" || !Number.isInteger(rawVersion) || rawVersion < 0)
  ) {
    return { ok: false, reason: "bad version field" };
  }
  // A record with no version predates the versioning — read it as v0.
  let version = typeof rawVersion === "number" ? rawVersion : 0;
  if (version > DRAFT_VERSION) {
    return { ok: false, reason: "saved by a newer version of O Studio" };
  }
  while (version < DRAFT_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: `no migration from v${version}` };
    data = step(data);
    const next = data.version;
    if (typeof next !== "number" || next <= version || next > DRAFT_VERSION) {
      return { ok: false, reason: `migration v${version} did not advance` };
    }
    version = next;
  }
  return { ok: true, data };
}

export type ParseResult = { ok: true; project: Project } | { ok: false; reason: string };

/** Migrate, then validate with Zod (Stage 08 order). Never throws. */
export function parseDraft(raw: unknown): ParseResult {
  const migrated = migrateDraft(raw);
  if (!migrated.ok) return migrated;
  const result = projectSchema.safeParse(migrated.data);
  if (!result.success) {
    const reason = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    return { ok: false, reason };
  }
  return { ok: true, project: result.data };
}

/* ------------------------------------------------------------------ *
 * Persistence over db.ts (projects store, keyPath "id").
 * ------------------------------------------------------------------ */

/** Settings key for "reopen this draft on boot" (Flow H). */
const ACTIVE_DRAFT_KEY = "activeDraftId";

export async function getActiveDraftId(): Promise<string | null> {
  const db = await getDb();
  const value = await db.get("settings", ACTIVE_DRAFT_KEY);
  return typeof value === "string" ? value : null;
}

export async function setActiveDraftId(id: string | null): Promise<void> {
  const db = await getDb();
  if (id === null) await db.delete("settings", ACTIVE_DRAFT_KEY);
  else await db.put("settings", id, ACTIVE_DRAFT_KEY);
}

/**
 * Write one draft. The stored copy carries `updatedAt = now` (the card's
 * date); the in-memory project keeps whatever timestamp the engine wrote.
 * Returns the stored record so callers can refresh lists with it.
 */
export async function saveDraft(project: Project): Promise<Project> {
  const db = await getDb();
  const stored = { ...project, updatedAt: Date.now() };
  await db.put("projects", stored);
  return stored;
}

export async function getDraft(id: string): Promise<ParseResult> {
  const db = await getDb();
  const raw = await db.get("projects", id);
  if (raw === undefined) return { ok: false, reason: "not found" };
  return parseDraft(raw);
}

/**
 * Every valid draft, newest first (the card list). A corrupt row is
 * skipped but never deleted — the bytes stay until the user acts.
 */
export async function listDrafts(): Promise<Project[]> {
  const db = await getDb();
  const rows = await db.getAll("projects");
  const drafts: Project[] = [];
  for (const row of rows) {
    const parsed = parseDraft(row);
    if (parsed.ok) drafts.push(parsed.project);
  }
  return drafts.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Delete one draft (the card's ⋮ menu) and forget it as the reopen target. */
export async function deleteDraft(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("projects", id);
  if ((await getActiveDraftId()) === id) await setActiveDraftId(null);
}

/**
 * Duplicate a draft: same content under a new id. The name is kept — the
 * newer card's date is what tells the two apart (flagged M11 call).
 */
export async function duplicateDraft(project: Project): Promise<Project> {
  return saveDraft({ ...project, id: nanoid() });
}
