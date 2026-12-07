/**
 * Offline audio mix for export (M3, Stage 10 layer 5: "offline mix for
 * export"). Renders the whole sound mix onto one stereo buffer at the
 * export sample rate — the original audio of every video slot, the music
 * bed with its auto-ducking ramps, and each transition's sound effect.
 *
 * M10: every gain and every schedule comes from audio/mix.ts, the same
 * pure module the preview graph runs on (balanceGains / duckSpansFor /
 * scheduleDuck / compileSfx), so preview and export sound the same
 * (Stage 13 M10 done-when). The preview's active-clip rule — only the slot
 * on screen carries original sound, the outgoing half of a fade is muted —
 * is mirrored here (an outgoing clip stops at the next slot's start), so
 * the two paths stay identical. Returns null when there is nothing to
 * hear (empty project, muted originals fully balanced away, no music, no
 * sound effects, or no source with a sound track).
 */
import { config } from "@/config";
import { balanceGains, duckSpansFor, sfxMasterGain, scheduleDuck } from "@/audio/mix";
import { synthSfx } from "@/audio/synth";
import { compileSfx, sfxVariant } from "@/engine/sfx";
import type { MediaAnalysis, Project, Slot } from "@/engine/types";
import { resolveSpeed } from "@/presets/registry";
import { integrateRate } from "@/presets/speed";
import type { PoolItem } from "@/render/mediaPool";
import { projectDuration } from "@/render/timeline";
import { readOpfsFile } from "@/storage/opfs";

/** What the store hands the mixer beyond the Project (appStore.loadSoundExtras). */
export interface OfflineMixExtras {
  /** Ducking reads each clip's speechRanges from these. */
  analyses?: ReadonlyMap<string, MediaAnalysis> | undefined;
  /** OPFS path of the attached track's stored copy. */
  musicPath?: string | null;
}

/**
 * The slot's AVERAGE playback rate (P2-M8): clip audio consumes the same
 * source span the picture shows across the slot. Flat presets are unchanged
 * (their rate at t=0 IS their average), and a velocity ramp plays its mean,
 * so a slow → snap sweep stretches the sound with the frames.
 */
function speedRate(slot: Slot): number {
  if (slot.duration <= 0) return 1;
  const span = integrateRate(resolveSpeed(slot.speed.id), slot.speed.params ?? {}, slot.duration);
  return span / slot.duration;
}

export async function mixOffline(
  project: Project,
  media: PoolItem[],
  extras?: OfflineMixExtras,
): Promise<AudioBuffer | null> {
  const duration = projectDuration(project);
  if (project.slots.length === 0 || duration <= 0) return null;

  const { original, music } = balanceGains(project.mix);
  const spans = duckSpansFor(project, extras?.analyses);
  // P2-M3 (P5): the one compiled timeline — transitions and hit accents —
  // through the same compileSfx + sfxVariant the preview schedules.
  const effects = compileSfx(project);
  const wantsMusic = project.music !== undefined && (extras?.musicPath ?? null) !== null;
  const sampleRate = config.export.audioSampleRate;

  const context = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const byId = new Map(media.map((item) => [item.id, item]));
  const slots = project.slots;
  let scheduled = 0;

  // ---- Original clip sound (balance + double tick ride this gain) -------
  if (original > 0) {
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index];
      const item = byId.get(slot.mediaId);
      if (!item || item.kind !== "video" || slot.sourceOut <= slot.sourceIn) continue;

      // Same rule as the preview: only the slot on screen carries sound —
      // an outgoing clip goes silent the moment the next slot starts, so
      // there are no overlapping sources and fades stay click-free.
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
        gain.gain.value = original;
        source.connect(gain).connect(context.destination);
        source.start(slot.start, offset, Math.min(playFor, availableSec));
        scheduled += 1;
      } catch (error) {
        // No decodable sound in this file (silent clip): the slot simply
        // exports without audio instead of failing the whole export.
        console.warn(`No exportable audio for media ${slot.mediaId}`, error);
      }
    }
  }

  // ---- Music bed with the shared ducking automation (FR-20/21) ----------
  if (wantsMusic && project.music && extras?.musicPath && music > 0) {
    try {
      const bytes = await readOpfsFile(extras.musicPath);
      const buffer = await context.decodeAudioData(await bytes.arrayBuffer());
      const inTrack = project.music.offset; // track position at project time 0
      if (inTrack < buffer.duration) {
        const gain = context.createGain();
        gain.connect(context.destination);
        // ctx time 0 == project time 0 — the same scheduler the preview
        // anchors at its play position (audio/mix.ts).
        scheduleDuck(gain.gain, spans, music, 0, 0, duration);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(0, inTrack, buffer.duration - inTrack);
        scheduled += 1;
      }
    } catch (error) {
      console.warn("No exportable music track", error);
    }
  }

  // ---- The compiled sfx timeline (FR-23 + hit accents, P2-M3) ----------
  // P2-M10: the Sound drawer's switch and volume gate the export exactly
  // as they gate the preview — the same audio/mix.ts master for both paths.
  const sfxMaster = sfxMasterGain(project.mix);
  if (sfxMaster > 0) {
    for (const event of effects) {
      if (event.time >= duration) continue; // past the cut: nothing to play into
      if (event.gain <= 0) continue;
      const variant = sfxVariant(event);
      const pcm = synthSfx(event.sfxId, sampleRate, variant);
      if (!pcm) continue;
      const buffer = context.createBuffer(1, pcm.length, sampleRate);
      buffer.copyToChannel(pcm, 0);
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = sfxMaster * event.gain;
      source.buffer = buffer;
      source.connect(gain).connect(context.destination);
      source.start(event.time);
      scheduled += 1;
    }
  }

  if (scheduled === 0) return null;
  return context.startRendering();
}
