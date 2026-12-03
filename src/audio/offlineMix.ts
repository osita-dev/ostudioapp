/**
 * Offline audio mix for export (M3, Stage 10 layer 5: "offline mix for
 * export"). Renders the original sound of every video slot onto one stereo
 * buffer at the export sample rate — the same slots and trims the preview
 * plays, so picture and sound match (Stage 07). M10 replaces this simple
 * mix with ducking, balance and music. Returns null when there is nothing to
 * hear (empty project, muted originals, fully balanced to music, or no
 * source has a sound track).
 */
import { config } from "@/config";
import type { Project, Slot } from "@/engine/types";
import { resolveSpeed } from "@/presets/registry";
import type { PoolItem } from "@/render/mediaPool";
import { projectDuration } from "@/render/timeline";
import { readOpfsFile } from "@/storage/opfs";

/** Constant playback rate for a slot (M2 registers only constant-rate presets). */
function speedRate(slot: Slot): number {
  return resolveSpeed(slot.speed.id)?.(0, slot.speed.params ?? {}).rate ?? 1;
}

export async function mixOffline(project: Project, media: PoolItem[]): Promise<AudioBuffer | null> {
  if (project.mix.muteOriginal) return null;
  const duration = projectDuration(project);
  if (project.slots.length === 0 || duration <= 0) return null;

  // balance: 0 = original only, 1 = music only (MixSettings). Without music
  // (M5) the original simply fades out as the slider moves right.
  const gainLevel = Math.min(1, Math.max(0, 1 - project.mix.balance));
  if (gainLevel <= 0) return null;

  const sampleRate = config.export.audioSampleRate;
  const context = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const byId = new Map(media.map((item) => [item.id, item]));
  const slots = project.slots;
  let scheduled = 0;

  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index];
    const item = byId.get(slot.mediaId);
    if (!item || item.kind !== "video" || slot.sourceOut <= slot.sourceIn) continue;

    // Preview lets only the slot on screen carry sound: an outgoing clip
    // goes silent the moment the next slot starts (M2 rule; M10's real mix
    // replaces this). No overlapping sources, so fades stay click-free.
    const next = slots[index + 1];
    const audibleUntil = next ? next.start : slot.start + slot.duration;
    const playFor = Math.min(slot.duration, Math.max(0, audibleUntil - slot.start));
    if (playFor <= 0) continue;

    try {
      const bytes = await readOpfsFile(item.opfsPath);
      const buffer = await context.decodeAudioData(await bytes.arrayBuffer());
      const rate = speedRate(slot);
      const offset = Math.min(slot.sourceIn, buffer.duration);
      const sourceEnd = Math.min(slot.sourceOut, buffer.duration);
      const availableSec = sourceEnd > offset ? (sourceEnd - offset) / rate : 0;
      if (availableSec <= 0) continue;

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const gain = context.createGain();
      gain.gain.value = gainLevel;
      source.connect(gain).connect(context.destination);
      source.start(slot.start, offset, Math.min(playFor, availableSec));
      scheduled += 1;
    } catch (error) {
      // No decodable sound in this file (still image, silent clip): the slot
      // simply exports without audio instead of failing the whole export.
      console.warn(`No exportable audio for media ${slot.mediaId}`, error);
    }
  }

  if (scheduled === 0) return null;
  return context.startRendering();
}
