/**
 * IndexedDB layer (M1, Stage 08 storage layout): projects, media, analysis,
 * thumbnails and settings. The full Project type (Stage 08) is typed when the
 * engine lands in M7; until then the projects store holds it untyped.
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/** Stage 08 MediaItem — one imported file's record. */
export interface MediaItem {
  /** nanoid */
  id: string;
  kind: "photo" | "video";
  name: string;
  /** Copy of the file in OPFS, relative to the OPFS root. */
  opfsPath: string;
  /** Seconds; 0 for photos. */
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  /** ms, from EXIF / container / lastModified (FR-2). */
  capturedAt: number;
  /** Key in the thumbnails store. */
  thumbnailKey: string;
}

interface OStudioDB extends DBSchema {
  projects: { key: string; value: unknown }; // value = Project (Stage 08), typed in M7
  media: { key: string; value: MediaItem };
  analysis: { key: string; value: unknown }; // MediaAnalysis / BeatMap (M4, M5)
  thumbnails: { key: string; value: Blob };
  settings: { key: string; value: unknown };
}

const DB_NAME = "o-studio";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<OStudioDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<OStudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<OStudioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore("projects", { keyPath: "id" });
        db.createObjectStore("media", { keyPath: "id" });
        db.createObjectStore("analysis", { keyPath: "mediaId" });
        db.createObjectStore("thumbnails");
        db.createObjectStore("settings");
      },
    });
  }
  return dbPromise;
}

export async function putMedia(item: MediaItem): Promise<void> {
  const db = await getDb();
  await db.put("media", item);
}

export async function getAllMedia(): Promise<MediaItem[]> {
  const db = await getDb();
  return db.getAll("media");
}

export async function countMedia(): Promise<number> {
  const db = await getDb();
  return db.count("media");
}

export async function putThumbnail(key: string, blob: Blob): Promise<void> {
  const db = await getDb();
  await db.put("thumbnails", blob, key);
}

export async function getThumbnail(key: string): Promise<Blob | undefined> {
  const db = await getDb();
  return db.get("thumbnails", key);
}
