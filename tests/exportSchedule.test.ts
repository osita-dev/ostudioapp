import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import {
  estimateExportBytes,
  exportFrameCount,
  exportFrameTime,
  formatBytes,
  resolutionLabel,
  videoBitrateFor,
} from "../src/render/exportSchedule";

/**
 * M3 (Stage 15): the frame walk and the estimated-size row are pure maths —
 * pin them so the sheet's number and the encoder's config cannot drift (FR-29).
 */
describe("export schedule (M3)", () => {
  it("frames the whole duration: ceil(duration × fps) (FR-29)", () => {
    expect(exportFrameCount(13.3, 30)).toBe(399);
    expect(exportFrameCount(1, 30)).toBe(30);
    expect(exportFrameCount(1.5, 60)).toBe(90);
    expect(exportFrameCount(0, 30)).toBe(0);
    expect(exportFrameCount(-2, 30)).toBe(0);
    expect(exportFrameCount(10, 0)).toBe(0);
  });

  it("frame i starts at i / fps", () => {
    expect(exportFrameTime(0, 30)).toBe(0);
    expect(exportFrameTime(15, 30)).toBeCloseTo(0.5, 10);
    expect(exportFrameTime(799, 60)).toBeCloseTo(799 / 60, 10);
  });

  it("every offered setting resolves to a bitrate; defaults included (FR-29)", () => {
    for (const resolution of config.export.resolutions) {
      for (const fps of config.export.fpsOptions) {
        expect(videoBitrateFor(resolution.width, fps)).toBeGreaterThan(0);
      }
    }
    expect(videoBitrateFor(1080, 30)).toBe(12_000_000);
    expect(videoBitrateFor(720, 30)).toBe(8_000_000);
    expect(videoBitrateFor(720, 60)).toBe(10_000_000);
    expect(videoBitrateFor(1080, 60)).toBe(16_000_000);
    // Unknown width falls back to the default row instead of NaN.
    expect(videoBitrateFor(1440, 30)).toBe(12_000_000);
    expect(resolutionLabel(1080)).toBe("1080p");
    expect(resolutionLabel(720)).toBe("720p");
    expect(resolutionLabel(1440)).toBe("1440p");
  });

  it("estimated size = (video + audio) bitrate × duration, shown as the reference does (FR-29)", () => {
    const bytes = estimateExportBytes(13.3, 1080, 30);
    expect(bytes).toBe(Math.round(((12_000_000 + 128_000) * 13.3) / 8));
    expect(formatBytes(bytes)).toBe("20.2M");
    expect(formatBytes(48_200_000)).toBe("48.2M");
    expect(estimateExportBytes(0, 1080, 30)).toBe(0);
    expect(formatBytes(0)).toBe("1K");
    // Sub-megabyte sizes round up instead of ever showing "1000K".
    expect(formatBytes(999_499)).toBe("999K");
    expect(formatBytes(999_999)).toBe("1.0M");
  });
});
