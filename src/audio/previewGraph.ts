/**
 * Preview audio graph (M2, Stage 10 layer 5). Every preview video element is
 * routed through one AudioContext, and that context's clock is the master
 * playback clock (Stage 07: "preview runs from an audio clock so picture and
 * sound stay in sync"). The context is created early but only *resumed* from
 * a user gesture (the Play button), as browsers require. Per-element gains
 * are what M10's balance slider and ducking will drive.
 */
export class PreviewAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private gains = new WeakMap<HTMLVideoElement, GainNode>();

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

  /** Route one video element through the graph; returns its gain (once per element). */
  attach(video: HTMLVideoElement): GainNode {
    const existing = this.gains.get(video);
    if (existing) return existing;
    const context = this.ensureContext();
    const source = context.createMediaElementSource(video);
    const gain = context.createGain();
    source.connect(gain);
    gain.connect(this.master ?? context.destination);
    this.gains.set(video, gain);
    return gain;
  }

  /** Drop every handle and close the context (screen is going away). */
  destroy(): void {
    this.gains = new WeakMap();
    this.master = null;
    void this.context?.close().catch(() => {
      // already closed or closing — nothing to do
    });
    this.context = null;
  }
}
