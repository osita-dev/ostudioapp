# Stage 11: Tech stack and packages

Versions: use the latest stable at install time and pin them. Verify each library's current API before using it.

- **Runtime and build:** Bun (package manager and scripts), Vite, TypeScript (strict mode).
- **UI:** React, Tailwind CSS, shadcn/ui (Radix underneath, includes Drawer), lucide-react, @use-gesture/react, dnd-kit.
- **State and data:** Zustand, Immer, Zod, nanoid, idb.
- **Media:** WebCodecs (browser), Mediabunny, exifr.
- **Rendering:** PixiJS (WebGL, filters), custom GLSL fragment shaders, Canvas 2D for text.
- **Audio:** Web Audio API, OfflineAudioContext. Own beat detector (check a small BPM library only if ours is not accurate enough).
- **Workers:** Web Workers with Comlink. OffscreenCanvas where available.
- **Platform:** vite-plugin-pwa, Screen Wake Lock API, Web Share API.
- **Backup only:** @ffmpeg/ffmpeg (single-threaded, lazy-loaded).
- **Testing:** Vitest, Playwright, plus a real mid-range Android phone.
- **Hosting:** Cloudflare Pages (Vercel equally fine). HTTPS is required.

**Do not add:** Three.js, Svelte, Vue, Redux Toolkit, wavesurfer.js, WebGPU, Capacitor, AI libraries, any server framework. These are skipped or deferred on purpose.

## Owner notes (recorded during the build)

- The owner pasted this stage twice; the second paste read "Hosting: Vercel equally fine. HTTPS is required." (omitting Cloudflare Pages). At M0 the owner decided: **the owner deploys — the agent only builds** and leaves the deploy config behind (vercel.json kept).
