/**
 * Logo cache (P2-M9, addendum "Kinetic text and end card"): the Details
 * sheet's logo is the one image that is NOT a timeline slot — it belongs to
 * the end card, so it never enters the media pool's LRU and never costs a
 * slot. This module decodes it once (OPFS bytes → HTMLImageElement) and
 * serves it synchronously to the text layer, the SAME image for preview and
 * export (Stage 15 parity). Storage modules are imported lazily, so a
 * unit run (node, no DOM) can import the layer without touching IndexedDB
 * or OPFS — `peekLogo` is a pure map read.
 *
 * Loading is fire-and-forget (`ensureLogo`, kicked by every preview frame)
 * or awaited (`loadLogo`, called by the export before its frame walk so the
 * end-card frames are never missing the logo). Failures are remembered and
 * never retried, like the media pool's rule.
 */

export interface LogoImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}

const images = new Map<string, LogoImage>();
const runs = new Map<string, Promise<void>>();
const failed = new Set<string>();

/** Publish a decoded logo (the loader writes through this; tests prime directly). */
export function primeLogo(id: string, image: LogoImage): void {
  if (!id) return;
  images.set(id, image);
  failed.delete(id);
}

/** The decoded logo, or null when it was never loaded (yet). Pure map read. */
export function peekLogo(id: string | undefined): LogoImage | null {
  if (!id) return null;
  return images.get(id) ?? null;
}

async function decode(id: string): Promise<void> {
  const [{ getMedia }, { readOpfsFile }] = await Promise.all([
    import("@/storage/db"),
    import("@/storage/opfs"),
  ]);
  const media = await getMedia(id);
  // Logos are images only — the Details sheet rejects anything else up front.
  if (!media || media.kind !== "photo") {
    failed.add(id);
    return;
  }
  const bytes = await readOpfsFile(media.opfsPath);
  const url = URL.createObjectURL(bytes);
  try {
    const image = new Image();
    image.src = url;
    await image.decode(); // rejects for unreadable files
    primeLogo(id, {
      source: image,
      width: image.naturalWidth || media.width,
      height: image.naturalHeight || media.height,
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Decode `id` at most once; concurrent callers share the same run (the
 * export's await never races a preview kick). Resolves when the logo is
 * ready to draw — or when it is known unwinnable (a remembered failure).
 */
export function loadLogo(id: string | undefined): Promise<void> {
  if (!id || images.has(id) || failed.has(id)) return Promise.resolve();
  const running = runs.get(id);
  if (running) return running;
  const run = decode(id)
    .catch(() => {
      failed.add(id); // one failure — never retried this session
    })
    .finally(() => {
      runs.delete(id);
    });
  runs.set(id, run);
  return run;
}

/** Kick a load without waiting (preview's per-frame hint). */
export function ensureLogo(id: string | undefined): void {
  void loadLogo(id);
}

/** Test seam: forget every decoded logo and pending run. */
export function resetLogoCache(): void {
  images.clear();
  runs.clear();
  failed.clear();
}
