/**
 * OPFS file storage (M1, Stage 08: "OPFS stores the copied media files").
 * Paths are relative to the OPFS root, e.g. "media/<id>-<name>".
 */

async function rootDirectory(): Promise<FileSystemDirectoryHandle> {
  return navigator.storage.getDirectory();
}

async function resolveDirectory(
  parts: string[],
  create: boolean,
): Promise<FileSystemDirectoryHandle> {
  let dir = await rootDirectory();
  for (const part of parts) {
    dir = await dir.getDirectoryHandle(part, { create });
  }
  return dir;
}

function splitPath(relativePath: string): { dirs: string[]; fileName: string } {
  const parts = relativePath.split("/").filter(Boolean);
  if (parts.length === 0) throw new Error("empty OPFS path");
  return { dirs: parts.slice(0, -1), fileName: parts[parts.length - 1] };
}

/** Write a blob to a relative OPFS path, creating directories as needed. */
export async function writeOpfsFile(relativePath: string, data: Blob): Promise<void> {
  const { dirs, fileName } = splitPath(relativePath);
  const dir = await resolveDirectory(dirs, true);
  const handle = await dir.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(data);
  } finally {
    await writable.close();
  }
}

/** Remove a relative OPFS path. Missing files are not an error. */
export async function removeOpfsFile(relativePath: string): Promise<void> {
  try {
    const { dirs, fileName } = splitPath(relativePath);
    const dir = await resolveDirectory(dirs, false);
    await dir.removeEntry(fileName);
  } catch {
    // already gone — cleanup is best effort
  }
}

/** OPFS path for one imported item (Stage 08: MediaItem.opfsPath). */
export function mediaRelativePath(fileName: string): string {
  return `media/${fileName}`;
}

/** Read a relative OPFS path back as a Blob (M2: preview plays from OPFS). */
export async function readOpfsFile(relativePath: string): Promise<Blob> {
  const { dirs, fileName } = splitPath(relativePath);
  const dir = await resolveDirectory(dirs, false);
  const handle = await dir.getFileHandle(fileName);
  return handle.getFile();
}

/**
 * Open a streaming writer at a relative OPFS path (M3 export). createWritable()
 * starts from an empty file, so every export overwrites the previous one. The
 * file itself lives on disk while the encoder streams into it — export memory
 * stays flat however long the video is (Stage 10 memory safety).
 */
export async function openOpfsWritable(relativePath: string): Promise<FileSystemWritableFileStream> {
  const { dirs, fileName } = splitPath(relativePath);
  const dir = await resolveDirectory(dirs, true);
  const handle = await dir.getFileHandle(fileName, { create: true });
  return handle.createWritable();
}

/** OPFS path of the finished export (M3): one slot, overwritten each run. */
export function exportRelativePath(): string {
  return "exports/latest.mp4";
}
