/**
 * Media info for the editor (M9, Stage 06 timeline + slot panel): each slot
 * shows its file's name and thumbnail, and the trim/preset math needs the
 * source duration and shape (EditMedia). One IndexedDB read of the records
 * plus a best-effort thumbnail per slot; thumbnail URLs are cached for the
 * session (they are keyed by MediaItem.thumbnailKey and tiny). The effect
 * re-runs when slots or the pool change, so add/replace pick the new names
 * up automatically.
 */
import { useEffect, useMemo, useState } from "react";
import { getAllMedia, getThumbnail, type MediaItem } from "@/storage/db";
import { useAppStore } from "@/store/appStore";

/** What the timeline and the slot panel need to know about one clip. */
export interface SlotMediaInfo {
  name: string;
  kind: string; // "video" | "photo"
  duration: number; // source seconds (0 for photos)
  width: number;
  height: number;
  thumb: string | null;
}

/** thumbnailKey → object URL, kept for the session (bounded by the batch). */
const thumbUrls = new Map<string, string>();

async function thumbFor(item: MediaItem): Promise<string | null> {
  if (!item.thumbnailKey) return null;
  const cached = thumbUrls.get(item.thumbnailKey);
  if (cached) return cached;
  try {
    const blob = await getThumbnail(item.thumbnailKey);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    thumbUrls.set(item.thumbnailKey, url);
    return url;
  } catch {
    return null; // best effort: the slot falls back to its placeholder
  }
}

export function useMediaInfo(): Map<string, SlotMediaInfo> {
  const slots = useAppStore((s) => s.activeProject?.slots);
  const previewMedia = useAppStore((s) => s.previewMedia);
  const [info, setInfo] = useState<Map<string, SlotMediaInfo>>(() => new Map());

  const wantedKey = useMemo(
    () => (slots ?? []).map((slot) => slot.mediaId).sort().join("|"),
    [slots],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      const wanted = new Set(wantedKey.split("|").filter(Boolean));
      let items: MediaItem[] = [];
      try {
        items = await getAllMedia();
      } catch {
        // IndexedDB unavailable — the slots keep their placeholders.
      }
      const next = new Map<string, SlotMediaInfo>();
      for (const item of items) {
        if (!wanted.has(item.id)) continue;
        next.set(item.id, {
          name: item.name,
          kind: item.kind,
          duration: item.duration,
          width: item.width,
          height: item.height,
          thumb: await thumbFor(item),
        });
      }
      if (alive) setInfo(next);
    })();
    return () => {
      alive = false;
    };
  }, [wantedKey, previewMedia]);

  return info;
}
