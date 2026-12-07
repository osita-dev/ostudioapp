/**
 * Music drawer (M5, Stage 06 tool row / Stage 05 Flow G): the user taps
 * Music and uploads a track, beats are found with progress and Cancel
 * (Stage 07), and the drawer shows BPM, beat markers and drops with an
 * audition playhead so the beats can be heard lining up. Layout follows the
 * reference music screen (dark sheet, track row) with our own tokens and
 * wording (Stage 06); every state lives in appStore (Stage 10: UI → store).
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Music, Pause, Play, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { config } from "@/config";
import { readOpfsFile } from "@/storage/opfs";
import { useAppStore } from "@/store/appStore";
import { Progress } from "@/ui/components/progress";

/** "1:46" — track length in the reference list. */
function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

const MusicDrawer = ({ onClose }: { onClose: () => void }) => {
  const { toast } = useToast();
  const track = useAppStore((s) => s.musicTrack);
  const beatMap = useAppStore((s) => s.beatMap);
  const phase = useAppStore((s) => s.musicPhase);
  const fraction = useAppStore((s) => s.musicFraction);
  const uploadMusic = useAppStore((s) => s.uploadMusic);
  const cancelMusic = useAppStore((s) => s.cancelMusic);
  const removeMusic = useAppStore((s) => s.removeMusic);

  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef(0);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  // A replaced or removed track starts a fresh audition: reset during
  // render (the React-recommended adjustment for prop changes).
  const trackId = track?.id ?? null;
  const [seenTrackId, setSeenTrackId] = useState(trackId);
  if (seenTrackId !== trackId) {
    setSeenTrackId(trackId);
    setPlaying(false);
    setTime(0);
    setUrl(null);
  }

  // The stored copy becomes an audition URL while the drawer is open.
  useEffect(() => {
    if (!track) return;
    let objectUrl: string | null = null;
    let stale = false;
    void readOpfsFile(track.opfsPath).then(
      (blob) => {
        if (stale) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      },
      () => {
        if (!stale) toast({ title: "The music file could not be opened." });
      },
    );
    return () => {
      stale = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [track, toast]);

  // Stop the rAF loop and the audio when the drawer goes away.
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      cancelAnimationFrame(rafRef.current);
      audio?.pause();
    };
  }, []);

  const duration = track && track.duration > 0 ? track.duration : 0;

  const tick = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setPlaying(false);
      return;
    }
    setTime(audio.currentTime);
    rafRef.current = requestAnimationFrame(tick);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (audio.paused) {
      void audio.play().then(
        () => {
          setPlaying(true);
          cancelAnimationFrame(rafRef.current);
          rafRef.current = requestAnimationFrame(tick);
        },
        () => toast({ title: "The music could not play here." }),
      );
    } else {
      audio.pause();
      setPlaying(false);
      cancelAnimationFrame(rafRef.current);
    }
  };

  const seek = (event: MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setTime(audio.currentTime);
  };

  const pickFile = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    void uploadMusic(file).catch((error: unknown) => {
      toast({
        title: `Could not add music: ${error instanceof Error ? error.message : String(error)}`,
      });
    });
  };

  // One bar of waveform per display bucket, max-pooled from the curve.
  const bars = useMemo(() => {
    if (!beatMap) return [];
    const curve = beatMap.energyCurve;
    const count = config.beats.displayBars;
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const from = Math.floor((i / count) * curve.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / count) * curve.length));
      let max = 0;
      for (let j = from; j < to && j < curve.length; j++) {
        if (curve[j] > max) max = curve[j];
      }
      out.push(max);
    }
    return out;
  }, [beatMap]);

  const percent = (t: number) => `${duration > 0 ? (t / duration) * 100 : 0}%`;
  const busy = phase !== "idle";

  return (
    <div data-testid="music-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Music</h2>
          <button
            aria-label="Close music"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          data-testid="music-file"
          className="hidden"
          onChange={(event) => {
            pickFile(event.target.files);
            event.target.value = ""; // the same file may be picked again
          }}
        />

        {busy && (
          <div className="py-6" data-testid="music-progress">
            <p className="text-sm text-white/70">
              {phase === "importing" ? "Reading music…" : "Finding beats…"}
            </p>
            {phase === "analyzing" && (
              <>
                <Progress value={Math.round(fraction * 100)} className="mt-3" />
                <button
                  data-testid="music-cancel"
                  onClick={cancelMusic}
                  className="mt-4 w-full rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        )}

        {!busy && !track && (
          <div className="flex flex-col items-center gap-3 py-7">
            {/* P2-M10 (Stage 06): the music microcopy — the reason to add
                a track is beat-synced cuts (always shown when no track). */}
            <p data-testid="music-microcopy" className="text-center text-xs text-primary">
              Add music for beat-synced cuts
            </p>
            <button
              data-testid="music-add"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition active:scale-[0.98]"
            >
              <Music className="h-4 w-4" />
              Add music
            </button>
            <p className="text-center text-xs text-white/50">
              An audio file — O Studio finds its beats automatically.
            </p>
          </div>
        )}

        {!busy && track && (
          <div className="pb-2 pt-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Music className="h-5 w-5 text-white/70" />
              </div>
              <div className="min-w-0 flex-1">
                <p data-testid="music-track" className="truncate text-sm font-medium">
                  {track.name}
                </p>
                <p className="text-xs tabular-nums text-white/50">{formatTime(track.duration)}</p>
              </div>
            </div>

            {beatMap ? (
              <>
                <div className="mt-4 flex items-baseline gap-2">
                  <span
                    data-testid="music-bpm"
                    className="text-3xl font-bold tabular-nums leading-none"
                  >
                    {Math.round(beatMap.bpm)}
                  </span>
                  <span className="text-sm text-white/60">BPM</span>
                </div>
                <p data-testid="music-stats" className="mt-1 text-xs text-white/50">
                  {beatMap.beats.length} beats · {beatMap.drops.length} drops
                </p>

                {/* The beat strip: waveform, beat markers, drops, playhead. */}
                <div
                  data-testid="music-strip"
                  onClick={seek}
                  className="relative mt-3 h-16 cursor-pointer select-none overflow-hidden rounded-lg bg-white/5"
                >
                  <div className="absolute inset-0 flex items-end gap-px px-px">
                    {bars.map((value, index) => (
                      <div
                        key={index}
                        className="flex-1 rounded-t-[1px] bg-white/25"
                        style={{ height: `${Math.max(4, value * 100)}%` }}
                      />
                    ))}
                  </div>
                  <div data-testid="music-beat-markers" className="absolute inset-0">
                    {beatMap.beats.map((beat, index) => (
                      <div
                        key={index}
                        data-testid="beat-marker"
                        className="absolute top-0 h-full w-px bg-sky-400/80"
                        style={{ left: percent(beat) }}
                      />
                    ))}
                  </div>
                  <div data-testid="music-drop-markers" className="absolute inset-0">
                    {beatMap.drops.map((drop, index) => (
                      <div
                        key={index}
                        data-testid="drop-marker"
                        className="absolute top-0 h-full w-0.5 bg-amber-400"
                        style={{ left: percent(drop) }}
                      />
                    ))}
                  </div>
                  <div
                    data-testid="music-playhead"
                    className="absolute top-0 h-full w-0.5 bg-white"
                    style={{ left: percent(time) }}
                  />
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <button
                    data-testid="music-play"
                    aria-label={playing ? "Pause music" : "Play music"}
                    onClick={togglePlay}
                    disabled={!url}
                    className="rounded-full bg-white/10 p-3 transition active:scale-95 disabled:opacity-40"
                  >
                    {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                  </button>
                  <span
                    data-testid="music-time"
                    className="text-sm tabular-nums text-white/70"
                  >
                    {formatTime(time)} / {formatTime(duration)}
                  </span>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-white/60">
                Beats could not be found in this track. Try another file.
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                data-testid="music-replace"
                onClick={() => fileRef.current?.click()}
                className="flex-1 rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
              >
                Replace
              </button>
              <button
                data-testid="music-remove"
                onClick={removeMusic}
                className="flex-1 rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
              >
                Remove
              </button>
            </div>
          </div>
        )}

        <audio ref={audioRef} src={url ?? undefined} preload="auto" onEnded={() => setPlaying(false)} />
      </div>
    </div>
  );
};

export default MusicDrawer;
