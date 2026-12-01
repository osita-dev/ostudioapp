/**
 * Builds a real PNG carrying an EXIF eXIf chunk — used by unit tests and by
 * the e2e fixture generator. The TIFF structure below is the spec layout:
 * IFD0 → ExifIFD pointer (0x8769) → DateTimeOriginal (0x9003, ASCII, 20 bytes).
 */
import { encodePng, pngChunk } from "../../scripts/lib/png";

/** Little-endian TIFF block with one DateTimeOriginal tag. */
export function dateTimeOriginalChunk(dateTime = "2024:05:06 07:08:09"): Buffer {
  const value = Buffer.from(`${dateTime}\0`, "ascii"); // 19 chars + NUL = 20
  if (value.length !== 20) throw new Error("EXIF date must be 19 characters");

  const buf = Buffer.alloc(64);
  buf.write("II", 0, "ascii"); // little-endian byte order
  buf.writeUInt16LE(42, 2); // TIFF magic
  buf.writeUInt32LE(8, 4); // IFD0 offset

  buf.writeUInt16LE(1, 8); // IFD0: one entry
  buf.writeUInt16LE(0x8769, 10); // ExifIFD pointer
  buf.writeUInt16LE(4, 12); // type LONG
  buf.writeUInt32LE(1, 14); // count
  buf.writeUInt32LE(26, 18); // value: ExifIFD offset (8+2+12+4)
  buf.writeUInt32LE(0, 22); // no next IFD

  buf.writeUInt16LE(1, 26); // ExifIFD: one entry
  buf.writeUInt16LE(0x9003, 28); // DateTimeOriginal
  buf.writeUInt16LE(2, 30); // type ASCII
  buf.writeUInt32LE(20, 32); // count (incl. NUL)
  buf.writeUInt32LE(44, 36); // value: string offset (26+2+12+4)
  buf.writeUInt32LE(0, 40); // no next IFD

  value.copy(buf, 44); // the 20-byte date string
  return buf;
}

/** An 8x8 PNG, optionally carrying the EXIF chunk. */
export function makeExifPng(options: { exif?: boolean } = {}): Buffer {
  const extras = options.exif ? [pngChunk("eXIf", dateTimeOriginalChunk())] : [];
  return encodePng(8, 8, () => [120, 180, 220, 255], extras);
}
