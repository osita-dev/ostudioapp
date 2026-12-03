import { describe, expect, it } from "vitest";
import {
  EXIF_DATE_TAGS,
  filterByTab,
  kindFromFile,
  opfsFileName,
  progressPercent,
  resolveCapturedAt,
} from "../src/media/metadata";

describe("kindFromFile (FR-1: photos and videos are valid)", () => {
  it("classifies by MIME first", () => {
    expect(kindFromFile("clip.avi", "video/mp4")).toBe("video");
    expect(kindFromFile("shot.gif", "image/gif")).toBe("photo");
  });

  it("falls back to the file extension when MIME is empty", () => {
    expect(kindFromFile("photo.JPEG", "")).toBe("photo");
    expect(kindFromFile("video.webm", "")).toBe("video");
    expect(kindFromFile("video.MOV", "")).toBe("video");
  });

  it("classifies music uploads as audio (M5, Stage 08 kind 'audio')", () => {
    expect(kindFromFile("track.mp3", "audio/mpeg")).toBe("audio");
    expect(kindFromFile("track.wav", "")).toBe("audio");
    expect(kindFromFile("track.M4A", "")).toBe("audio");
    expect(kindFromFile("track.ogg", "audio/ogg")).toBe("audio");
    // The picker never sees audio: its accept list is image/*,video/*.
    expect(kindFromFile("track.mp3", "application/octet-stream")).toBe("audio");
  });

  it("rejects unsupported files", () => {
    expect(kindFromFile("notes.txt", "")).toBeNull();
    expect(kindFromFile("archive.zip", "application/zip")).toBeNull();
  });
});

describe("resolveCapturedAt (FR-2: EXIF → container → lastModified)", () => {
  const exif = new Date("2024-05-06T07:08:09Z");
  const container = new Date("2023-01-02T03:04:05Z");
  const lastModified = 1_700_000_000_000;

  it("prefers the EXIF date", () => {
    expect(
      resolveCapturedAt({ exifDate: exif, containerDate: container, lastModified }),
    ).toBe(exif.getTime());
  });

  it("falls back to the container date when EXIF is absent", () => {
    expect(
      resolveCapturedAt({ exifDate: null, containerDate: container, lastModified }),
    ).toBe(container.getTime());
    expect(resolveCapturedAt({ containerDate: container, lastModified })).toBe(
      container.getTime(),
    );
  });

  it("falls back to lastModified as the last resort", () => {
    expect(resolveCapturedAt({ exifDate: null, containerDate: null, lastModified })).toBe(
      lastModified,
    );
    expect(resolveCapturedAt({ lastModified })).toBe(lastModified);
  });
});

describe("filterByTab (Stage 06: All / Video / Photo)", () => {
  const items = [
    { kind: "photo" as const, id: "1" },
    { kind: "video" as const, id: "2" },
    { kind: "photo" as const, id: "3" },
    { kind: "video" as const, id: "4" },
  ];

  it("returns everything on All", () => {
    expect(filterByTab(items, "all")).toEqual(items);
  });

  it("filters by kind and keeps order", () => {
    expect(filterByTab(items, "photo").map((i) => i.id)).toEqual(["1", "3"]);
    expect(filterByTab(items, "video").map((i) => i.id)).toEqual(["2", "4"]);
  });
});

describe("progressPercent", () => {
  it("is 0 for an empty batch", () => {
    expect(progressPercent(0, 0)).toBe(0);
  });

  it("computes and clamps", () => {
    expect(progressPercent(5, 20)).toBe(25);
    expect(progressPercent(20, 20)).toBe(100);
    expect(progressPercent(25, 20)).toBe(100);
    expect(progressPercent(-1, 20)).toBe(0);
  });
});

describe("opfsFileName (Stage 08: safe per-item OPFS names)", () => {
  it("prefixes the id so names never collide", () => {
    expect(opfsFileName("abc123", "clip.mp4")).toContain("abc123-");
    expect(opfsFileName("abc123", "clip.mp4")).toMatch(/\.mp4$/);
  });

  it("strips path separators", () => {
    const name = opfsFileName("id", "a/b\\c.mp4");
    expect(name).not.toMatch(/[/\\]/);
  });

  it("keeps a readable tail of very long names", () => {
    const name = opfsFileName("id", `${"x".repeat(300)}.png`);
    expect(name.length).toBeLessThan(90);
    expect(name.endsWith(".png")).toBe(true);
  });

  it("never produces an empty base name", () => {
    expect(opfsFileName("id", "...")).toContain("id-");
  });
});

describe("EXIF_DATE_TAGS", () => {
  it("asks exifr for the capture-time tags", () => {
    expect(EXIF_DATE_TAGS).toContain("DateTimeOriginal");
  });
});
