/**
 * EXIF capture-time path (FR-2): parse a real PNG carrying an eXIf chunk with
 * exifr exactly the way src/media/probe.ts does, then confirm resolveCapturedAt
 * prefers it. Also covers the no-EXIF fallback.
 */
import { describe, expect, it } from "vitest";
import exifr from "exifr";
import { EXIF_DATE_TAGS, resolveCapturedAt } from "../src/media/metadata";
import { makeExifPng } from "./helpers/exif-png";

async function readCaptureDate(png: Buffer): Promise<Date | null> {
  const tags = await exifr.parse(png, { pick: [...EXIF_DATE_TAGS] });
  const value = tags?.DateTimeOriginal ?? tags?.CreateDate ?? null;
  return value instanceof Date ? value : null;
}

describe("exifr on our PNGs (FR-2 photo capture time)", () => {
  it("reads DateTimeOriginal from an eXIf chunk", async () => {
    const date = await readCaptureDate(makeExifPng({ exif: true }));
    expect(date).toBeInstanceOf(Date);
    expect(date?.getFullYear()).toBe(2024);
    expect(date?.getMonth()).toBe(4); // May (0-based)
    expect(date?.getDate()).toBe(6);
    expect(date?.getHours()).toBe(7);
    expect(date?.getMinutes()).toBe(8);
  });

  it("returns null for a PNG without EXIF", async () => {
    expect(await readCaptureDate(makeExifPng())).toBeNull();
  });

  it("resolveCapturedAt prefers EXIF over lastModified", async () => {
    const exifDate = await readCaptureDate(makeExifPng({ exif: true }));
    const lastModified = 1_700_000_000_000;
    const capturedAt = resolveCapturedAt({ exifDate, lastModified });
    expect(capturedAt).toBe(exifDate?.getTime());
    expect(capturedAt).not.toBe(lastModified);
  });

  it("resolveCapturedAt uses lastModified when there is no EXIF", async () => {
    const exifDate = await readCaptureDate(makeExifPng());
    const lastModified = 1_700_000_000_000;
    expect(resolveCapturedAt({ exifDate, lastModified })).toBe(lastModified);
  });
});
