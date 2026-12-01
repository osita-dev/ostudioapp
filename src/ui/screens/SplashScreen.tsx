/**
 * Splash (owner-approved addition, outside the 17-stage brief): the brand on
 * the warm gradient for config.splash.durationMs, then a fade over
 * config.splash.fadeMs. Shown on every launch. The overlay never takes
 * pointer events, so the app underneath stays usable the whole time.
 */
import { useEffect, useState } from "react";
import { config } from "@/config";

const SplashScreen = ({ onDone }: { onDone: () => void }) => {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), config.splash.durationMs);
    const done = setTimeout(onDone, config.splash.durationMs + config.splash.fadeMs);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [onDone]);

  return (
    <div
      aria-hidden="true"
      data-testid="splash"
      className={`gradient-warm pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 transition-opacity motion-reduce:transition-none ${
        leaving ? "opacity-0" : "opacity-100"
      }`}
      style={{ transitionDuration: `${config.splash.fadeMs}ms` }}
    >
      <img src="/icons/icon-512.png" alt="" className="h-24 w-24 drop-shadow-lg" />
      <p className="text-3xl font-bold tracking-tight text-foreground">O Studio</p>
    </div>
  );
};

export default SplashScreen;
