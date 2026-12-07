/**
 * Sound drawer (M10, Stage 06 tool row / Stage 07 "Sound behavior"): the
 * balance slider (FR-21), the auto-ducking switch (FR-20) and the double-tick
 * "No original sound" toggle (FR-22). P2-M10 adds Stage 06's Sound effects
 * switch and volume — the user's runtime gate over the compiled sfx
 * timeline (recipe events × this switch, at preview AND export through the
 * same audio/mix.ts master). Layout follows the reference's dark
 * bottom sheet with our own tokens and wording (Stage 06); every change is
 * one appStore action — one undo step (Stage 09 step 7), and picking the
 * state that is already set spends no step.
 *
 * Unlike M8's action drawers this sheet STAYS OPEN after a change (flagged
 * call): it is a settings surface the user flips while A/B-ing, and each
 * change re-attaches the preview underneath. Balance is 0..100 here and
 * stored 0..1 in Project.mix (Stage 08); the effects volume follows the
 * same percent-here / 0..1-there rule.
 */
import { useState } from "react";
import { CheckCheck, X } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Slider } from "@/ui/components/slider";
import { Switch } from "@/ui/components/switch";

const SoundDrawer = ({ onClose }: { onClose: () => void }) => {
  const mix = useAppStore((s) => s.activeProject?.mix);
  const setMix = useAppStore((s) => s.setMix);

  // The thumb follows the pointer live; the commit writes one history entry.
  const [dragging, setDragging] = useState<number | null>(null);
  const [draggingSfx, setDraggingSfx] = useState<number | null>(null);
  if (!mix) return null;
  const percent = dragging ?? Math.round(mix.balance * 100);
  const sfxPercent = draggingSfx ?? Math.round(mix.sfxVolume * 100);

  return (
    <div
      data-testid="sound-drawer"
      className="fixed inset-0 z-50 bg-black/70"
      onClick={onClose}
    >
      <div
        data-testid="sound-drawer-panel"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Sound</h2>
          <button
            aria-label="Close sound"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* FR-21: 0 = original only, 1 = music only (Stage 08 MixSettings). */}
        <div className="pt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Balance</span>
            <span data-testid="sound-balance-value" className="tabular-nums text-white/60">
              Music {percent}%
            </span>
          </div>
          <Slider
            data-testid="sound-balance"
            aria-label="Balance between original sound and music"
            className="mt-3"
            min={0}
            max={100}
            step={1}
            value={[percent]}
            onValueChange={(values) => setDragging(values[0] ?? 0)}
            onValueCommit={(values) => {
              setDragging(null);
              setMix({ balance: (values[0] ?? 0) / 100 });
            }}
          />
          <p className="mt-1.5 text-xs text-white/45">0 = original only · 100 = music only</p>
        </div>

        {/* P2-M10 (Stage 06): the Sound effects switch and volume — the
            compiled sfx timeline at preview and export (recipe events ×
            this switch × this volume). The volume dims while off; both
            writes are one action each, one undo step apiece. */}
        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Sound effects</p>
              <p className="text-xs text-white/50">Whooshes, pops and hits on the cuts.</p>
            </div>
            <Switch
              data-testid="sound-sfx"
              aria-label="Sound effects"
              checked={mix.sfxEnabled}
              onCheckedChange={(checked) => setMix({ sfxEnabled: checked })}
            />
          </div>
          <div className="mt-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-white/70">Effects volume</span>
              <span data-testid="sound-sfx-volume-value" className="tabular-nums text-white/60">
                {sfxPercent}%
              </span>
            </div>
            <Slider
              data-testid="sound-sfx-volume"
              aria-label="Sound effects volume"
              className="mt-3"
              min={0}
              max={100}
              step={1}
              disabled={!mix.sfxEnabled}
              value={[sfxPercent]}
              onValueChange={(values) => setDraggingSfx(values[0] ?? 0)}
              onValueCommit={(values) => {
                setDraggingSfx(null);
                setMix({ sfxVolume: (values[0] ?? 0) / 100 });
              }}
            />
          </div>
        </div>

        {/* FR-20: auto-ducking — the music dips while a clip has speech. */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Auto-ducking</p>
            <p className="text-xs text-white/50">Music dips while someone is speaking.</p>
          </div>
          <Switch
            data-testid="sound-ducking"
            aria-label="Auto-ducking"
            checked={mix.ducking}
            onCheckedChange={(checked) => setMix({ ducking: checked })}
          />
        </div>

        {/* FR-22: the double tick mutes every clip's own audio outright. */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4 pb-1">
          <div className="min-w-0">
            <p className="text-sm font-medium">No original sound</p>
            <p className="text-xs text-white/50">Mutes the audio recorded with your clips.</p>
          </div>
          <button
            data-testid="sound-mute"
            aria-pressed={mix.muteOriginal}
            aria-label="No original sound"
            onClick={() => setMix({ muteOriginal: !mix.muteOriginal })}
            className={
              mix.muteOriginal
                ? "rounded-full bg-white p-2.5 text-black transition active:scale-95"
                : "rounded-full bg-white/10 p-2.5 text-white/70 transition active:scale-95"
            }
          >
            <CheckCheck className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SoundDrawer;
