import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Phase 2 sound rule (owner-approved): sound files live in public/sfx/ and
 * every one of them carries an entry in manifest.json —
 * { id, file, type, duration, license, sourceUrl, author, date } — and no
 * file ships without an entry. The scaffold ships with an empty `sounds`
 * list (the core set is synthesised in src/audio/synth.ts, not shipped as
 * files), so the two guards below hold from day one and become load-bearing
 * the moment a real royalty-free sample is added with owner approval.
 *
 * Also (P8): /sfx/** is the single same-origin fetch exception, enforced in
 * tests/no-network.test.ts.
 */

const ROOT = join(__dirname, "..");
const SFX_DIR = join(ROOT, "public", "sfx");
const MANIFEST = join(SFX_DIR, "manifest.json");
const AUDIO_EXT = /\.(wav|mp3|ogg|m4a|flac)$/i;

interface ManifestEntry {
  id?: unknown;
  file?: unknown;
  type?: unknown;
  duration?: unknown;
  license?: unknown;
  sourceUrl?: unknown;
  author?: unknown;
  date?: unknown;
}

interface Manifest {
  version?: unknown;
  sounds?: unknown;
}

function loadManifest(): Manifest {
  return JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest;
}

function entries(): ManifestEntry[] {
  const sounds = loadManifest().sounds;
  return Array.isArray(sounds) ? (sounds as ManifestEntry[]) : [];
}

describe("public/sfx manifest (Phase 2 sound rule)", () => {
  it("exists with the { version, sounds } shape", () => {
    expect(existsSync(MANIFEST)).toBe(true);
    const manifest = loadManifest();
    expect(typeof manifest.version).toBe("number");
    expect(Array.isArray(manifest.sounds)).toBe(true);
  });

  it("every entry carries id, file, type, duration, license, sourceUrl, author, date", () => {
    for (const entry of entries()) {
      expect(typeof entry.id).toBe("string");
      expect((entry.id as string).length).toBeGreaterThan(0);
      expect(typeof entry.file).toBe("string");
      expect(typeof entry.type).toBe("string");
      expect(typeof entry.duration).toBe("number");
      expect(typeof entry.license).toBe("string");
      expect(typeof entry.sourceUrl).toBe("string");
      expect(typeof entry.author).toBe("string");
      expect(typeof entry.date).toBe("string");
      // IDs are the override key: the synthesized sound they may replace
      // must be spelled the same way (src/audio/synth.ts SFX_FILES).
      expect(AUDIO_EXT.test(entry.file as string)).toBe(true);
    }
  });

  it("every sound file has a manifest entry (never a file without an entry)", () => {
    const files = existsSync(SFX_DIR)
      ? readdirSync(SFX_DIR).filter((name) => AUDIO_EXT.test(name))
      : [];
    const declared = new Set(entries().map((entry) => entry.file));
    for (const file of files) {
      expect(declared.has(file), `${file} has no manifest entry`).toBe(true);
    }
  });

  it("every entry points at a file that exists (no phantom entries)", () => {
    for (const entry of entries()) {
      const file = entry.file as string;
      expect(
        existsSync(join(SFX_DIR, file)),
        `manifest lists ${file} but public/sfx/${file} is missing`,
      ).toBe(true);
    }
  });
});
