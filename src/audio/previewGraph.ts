/**
 * Preview audio graph (M2, Stage 10 layer 5 + M10). Every preview video
 * element is routed through one AudioContext, and that context's clock is
 * the master playback clock (Stage 07: "preview runs from an audio clock so
 * picture and sound stay in sync"). The context is created early but only
 * *resumed* from a user gesture (the Play button), as browsers require.
 *
 * M10: the music bed and the transition sound effects live on this graph
 * too, and every gain decision — balance, the double-tick mute and the
 * auto-ducking ramps — comes from audio/mix.ts, the same pure module the
 * export's offline mix uses (Stage 13 done-when: "preview and export sound
 * the same").
 */
import { config } from "@/config";
import { balanceGains, sfxMasterGain, scheduleDuck, type DuckSpan } from "@/audio/mix";
import { sfxVariant } from "@/engine/sfx";
import { synthSfx } from "@/audio/synth";
import type { MixSettings, SfxEvent } from "@/engine/types";

export class PreviewAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Gains are iterable here so setMix can re-value attached elements. */
  private gains = new Map<HTMLVideoElement, GainNode>();
  private mix: MixSettings = { ...config.sound.defaults };
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private sfxSources: AudioBufferSourceNode[] = [];

  private ensureContext(): AudioContext {
    if (!this.context) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("This browser has no Web Audio support.");
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
    return this.context;
  }

  /** Create/resume the context. Call from a user gesture (Stage 09: Play). */
  async resume(): Promise<AudioContext> {
    const context = this.ensureContext();
    if (context.state === "suspended") await context.resume();
    if (context.state !== "running") throw new Error("Audio could not start in this browser.");
    return context;
  }

  /** Master clock position in seconds (0 before the first play). */
  now(): number {
    return this.context?.currentTime ?? 0;
  }

  /**
   * M10 (FR-21/FR-22): the mix every clip gain and the music bed follow.
   * Called once per attach — a mix edit changes the project, which
   * re-attaches the preview (the established store → player flow).
   */
  setMix(mix: MixSettings): void {
    this.mix = mix;
    const value = balanceGains(mix).original;
    for (const gain of this.gains.values()) gain.gain.value = value;
  }

  /** Route one video element through the graph; returns its gain (once per element). */
  attach(video: HTMLVideoElement): GainNode {
    const existing = this.gains.get(video);
    if (existing) return existing;
    const context = this.ensureContext();
    const source = context.createMediaElementSource(video);
    const gain = context.createGain();
    gain.gain.value = balanceGains(this.mix).original;
    source.connect(gain);
    gain.connect(this.master ?? context.destination);
    this.gains.set(video, gain);
    return gain;
  }

  /** Decode the attached track's bytes once per attach (null clears it). */
  async setMusic(bytes: ArrayBuffer | null): Promise<void> {
    this.musicBuffer = null;
    if (!bytes) return;
    const context = this.ensureContext();
    // decodeAudioData consumes its input — decode a copy so callers keep theirs.
    this.musicBuffer = await context.decodeAudioData(bytes.slice(0));
  }

  /**
   * Start the music bed so track time `projectTime + offset` lands at the
   * context time `when`, with the ducking automation anchored there
   * (audio/mix.ts — identical maths to the export's scheduleDuck call).
   * No music buffer, or the balance at original-only, means silence here.
   */
  startMusic(
    when: number,
    projectTime: number,
    musicOffset: number,
    spans: readonly DuckSpan[],
    projectDuration: number,
  ): void {
    const buffer = this.musicBuffer;
    this.stopMusic();
    if (!buffer) return;
    const base = balanceGains(this.mix).music;
    if (base <= 0) return;
    const inTrack = projectTime + musicOffset;
    if (inTrack >= buffer.duration) return; // the track already ran out here

    const context = this.ensureContext();
    const gain = context.createGain();
    gain.connect(this.master ?? context.destination);
    scheduleDuck(gain.gain, spans, base, when, projectTime, projectDuration);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start(when, inTrack, buffer.duration - inTrack);
    this.musicSource = source;
    this.musicGain = gain;
  }

  /** Stop the bed (pause / seek restart / teardown). */
  stopMusic(): void {
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // already stopped
      }
      this.musicSource.disconnect();
      this.musicSource = null;
    }
    if (this.musicGain) {
      this.musicGain.disconnect();
      this.musicGain = null;
    }
  }

  /**
   * P2-M3 / FR-23: schedule the project's compiled `sfx[]` timeline (one
   * `compileSfx` output for transitions AND hit accents — P5) on the
   * context — the same events, times, gains and seeded variants the
   * export's mixer renders (engine/sfx.ts). Called from play()/seek() so
   * nothing fires while the preview is paused; `origin` is the project time
   * at `when`.
   */
  startSfx(
    events: readonly SfxEvent[],
    when: number,
    origin: number,
    projectDuration: number,
  ): void {
    this.stopSfx();
    // P2-M10: the Sound drawer's effects switch and volume gate the whole
    // timeline here — off (or zero) schedules nothing, like the export's
    // offline mix reads the same master (Stage 13: one mix decision).
    const master = sfxMasterGain(this.mix);
    if (master <= 0) return;
    const context = this.ensureContext();
    for (const event of events) {
      if (event.time <= origin || event.time >= projectDuration) continue;
      if (event.gain <= 0) continue;
      const variant = sfxVariant(event);
      const key = `${event.sfxId}#${variant}`;
      let buffer = this.sfxBuffers.get(key) ?? null;
      if (!buffer) {
        const pcm = synthSfx(event.sfxId, context.sampleRate, variant);
        if (!pcm) continue; // unknown sound: place nothing rather than fail
        buffer = context.createBuffer(1, pcm.length, context.sampleRate);
        buffer.copyToChannel(pcm, 0);
        this.sfxBuffers.set(key, buffer);
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = master * event.gain;
      source.buffer = buffer;
      source.connect(gain).connect(this.master ?? context.destination);
      source.start(when + (event.time - origin));
      this.sfxSources.push(source);
    }
  }

  /** Silence pending effects (pause / seek restart / teardown). */
  stopSfx(): void {
    for (const source of this.sfxSources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
      source.disconnect();
    }
    this.sfxSources = [];
  }

  /** Drop every handle and close the context (screen is going away). */
  destroy(): void {
    this.stopMusic();
    this.stopSfx();
    this.gains = new Map();
    this.musicBuffer = null;
    this.sfxBuffers.clear();
    this.master = null;
    void this.context?.close().catch(() => {
      // already closed or closing — nothing to do
    });
    this.context = null;
  }
}
