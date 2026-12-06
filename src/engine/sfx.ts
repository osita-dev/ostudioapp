/**
 * The unified sound-effects timeline (P2-M3, addendum Stage 08/09, P5:
 * "one project.sfx[]: transition sounds (slot-derived) and hit sounds are
 * compiled into a single timeline — one mixer path for preview and
 * export"). `compileSfx` is the ONE compiler: the builder writes its output
 * into `project.sfx` at build, and both audio paths re-derive through the
 * same function at play/export start, so a post-build edit (trim, speed,
 * added clip) can never desync a sound from the cut it marks — the two ends
 * always agree because there is only one pure function between them.
 *
 * No DOM, no store, no I/O (Stage 14 rule 5/8): events come from the
 * Project's own data, and `sfxVariant` is a stable hash, so preview and
 * export always pick the same seeded variant for the same event.
 */
import { config } from "@/config";
import type { Project, SfxEvent } from "./types";

/** What compiling needs from a project (slots carry transitions, hits carry accents). */
export type SfxSource = Pick<Project, "slots" | "hits">;

/**
 * Compile the one `project.sfx[]` timeline (P5), sorted by time so both
 * audio paths trigger in the same order:
 *
 * - transition events: each slot's `sfx` (assigned from the style's
 *   transition map) at the moment its transition plays — the Phase 1
 *   FR-23 rule, unchanged;
 * - hit events: every hit with a sound, at `hit.time`, at the hit's
 *   intensity as gain; a hit with no explicit sound falls back to the
 *   default for its type (`config.hits.sfx` — M15's hit-to-sound mapping),
 *   so every audible hit always carries its accent.
 */
export function compileSfx(project: SfxSource): SfxEvent[] {
  const events: SfxEvent[] = [];

  for (const slot of project.slots) {
    if (!slot.sfx) continue;
    events.push({
      id: `trans:${slot.id}`,
      sfxId: slot.sfx,
      time: slot.start + slot.duration,
      gain: 1,
    });
  }

  for (const hit of project.hits) {
    const sfxId = hit.sfxId ?? config.hits.sfx[hit.type];
    if (!sfxId) continue; // no sound for this type: place nothing
    const gain = Math.min(1, Math.max(0, hit.intensity));
    if (gain <= 0) continue; // an intensity-0 hit is silent by design
    events.push({ id: `hit:${hit.id}`, sfxId, time: hit.time, gain });
  }

  // Time first, stable id order second — deterministic across both paths.
  return events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

/**
 * The seeded variant this event renders (P2-M3, Stage 03 "sound variants"
 * change with shuffle): hashed from the event's id AND its time, so one
 * project always sounds like itself (preview and export hash the same
 * event) while a shuffle — which moves the times — rolls new variants.
 */
export function sfxVariant(event: SfxEvent): number {
  const variants = config.sound.sfxVariants;
  if (variants <= 1) return 0;
  let h = 0;
  const key = `${event.id}@${Math.round(event.time * 1000)}`;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h) % variants;
}
