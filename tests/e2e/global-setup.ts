/**
 * Generates the fixtures for the M1 import test and the M5 beat test —
 * everything is produced locally, nothing is downloaded (Stage 14 rule 7):
 *   14 PNG photos (one carrying EXIF, one recorded date via eXIf)
 *   6 short WebM videos (moving picture + a 440 Hz sine) recorded by
 *   Chromium with MediaRecorder — the audio lets the M3 export test prove
 *   the produced MP4 carries a real audio track
 *   2 WAV tracks with an exact tempo (kicks on a known BPM grid) for the
 *   M5 beat detector (Stage 15)
 */
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng, pngChunk, type PixelFn } from "../../scripts/lib/png";
import { dateTimeOriginalChunk } from "../helpers/exif-png";
import { encodeWav, SAMPLE_RATE, synthesizeKicks } from "../helpers/kickTrack";

const FIXTURES = join(process.cwd(), "tests", "fixtures");
const PHOTO_COUNT = 14;
const VIDEO_COUNT = 6;

function solid(r: number, g: number, b: number): PixelFn {
  return () => [r, g, b, 255];
}

function gradient(size: number, start: [number, number, number], end: [number, number, number]): PixelFn {
  return (x, y) => {
    const t = (x + y) / (2 * (size - 1));
    return [
      Math.round(start[0] + (end[0] - start[0]) * t),
      Math.round(start[1] + (end[1] - start[1]) * t),
      Math.round(start[2] + (end[2] - start[2]) * t),
      255,
    ];
  };
}

interface PhotoSpec {
  file: string;
  width: number;
  height: number;
  pixel: PixelFn;
  exif?: boolean;
}

function photoSpecs(): PhotoSpec[] {
  const specs: PhotoSpec[] = [
    { file: "photo-01.png", width: 1080, height: 1920, pixel: gradient(1920, [255, 230, 196], [255, 154, 85]) },
    { file: "photo-02.png", width: 1920, height: 1080, pixel: gradient(1920, [120, 180, 255], [40, 90, 200]) },
    { file: "photo-03.png", width: 800, height: 800, pixel: solid(220, 80, 90) },
    { file: "photo-04.png", width: 720, height: 1280, pixel: solid(70, 180, 120) },
    { file: "photo-05.png", width: 1280, height: 720, pixel: solid(150, 90, 210) },
    { file: "photo-06.png", width: 320, height: 480, pixel: solid(120, 120, 130) },
    { file: "photo-07.png", width: 1000, height: 1000, pixel: gradient(1000, [255, 200, 120], [255, 120, 60]) },
    { file: "photo-08.png", width: 600, height: 900, pixel: solid(40, 170, 180) },
    { file: "photo-09.png", width: 900, height: 600, pixel: solid(240, 150, 60) },
    { file: "photo-10.png", width: 1080, height: 1350, pixel: solid(230, 120, 170) },
    { file: "photo-11.png", width: 720, height: 1280, pixel: gradient(1280, [90, 220, 200], [30, 90, 140]) },
    { file: "photo-12.png", width: 512, height: 512, pixel: solid(70, 80, 200) },
    { file: "photo-13.png", width: 1440, height: 2560, pixel: solid(160, 170, 90) },
    // The EXIF photo: capture time must win over lastModified (FR-2).
    { file: "photo-14.png", width: 900, height: 1200, pixel: solid(60, 110, 200), exif: true },
  ];
  return specs;
}

function writePhotos(): void {
  for (const spec of photoSpecs()) {
    const extras = spec.exif ? [pngChunk("eXIf", dateTimeOriginalChunk())] : [];
    const bytes = encodePng(spec.width, spec.height, spec.pixel, extras);
    writeFileSync(join(FIXTURES, spec.file), bytes);
  }
  console.log(`fixtures: ${PHOTO_COUNT} photos written`);
}

/** Record one short WebM inside Chromium (moving frames, ~1.5 s). */
async function recordVideo(page: import("@playwright/test").Page, hue: number): Promise<Buffer> {
  const base64 = await page.evaluate(async (hueOffset) => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 568;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");

    const stream = canvas.captureStream(30);
    // One audible sine per fixture: the M3 export test must be able to find a
    // real audio track in the produced MP4 (owner's gallery test covers real clips).
    const audio = new AudioContext();
    const oscillator = audio.createOscillator();
    const destination = audio.createMediaStreamDestination();
    oscillator.frequency.value = 440;
    oscillator.connect(destination);
    oscillator.start();
    const combined = new MediaStream([
      ...stream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ]);
    const recorder = new MediaRecorder(combined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start();
    const start = performance.now();
    while (performance.now() - start < 1500) {
      const t = (performance.now() - start) / 1000;
      ctx.fillStyle = `hsl(${Math.round((hueOffset + t * 60) % 360)} 70% 50%)`;
      ctx.fillRect(0, 0, 320, 568);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 48px sans-serif";
      ctx.fillText(t.toFixed(2), 70, 300);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    recorder.stop();
    await stopped;
    oscillator.stop();
    await audio.close();

    const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }, hue);
  return Buffer.from(base64, "base64");
}

async function writeVideos(): Promise<void> {
  const missing: number[] = [];
  for (let i = 1; i <= VIDEO_COUNT; i++) {
    const file = join(FIXTURES, `video-${String(i).padStart(2, "0")}.webm`);
    if (!existsSync(file)) missing.push(i);
  }
  if (missing.length === 0) {
    console.log(`fixtures: ${VIDEO_COUNT} videos already present`);
    return;
  }

  const browser = await chromium.launch({
    // Let the fixture oscillator run without a gesture, so the recorded
    // videos carry an audible track (M3's export test listens for it).
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  try {
    const page = await browser.newPage();
    for (const index of missing) {
      const bytes = await recordVideo(page, index * 55);
      const file = join(FIXTURES, `video-${String(index).padStart(2, "0")}.webm`);
      writeFileSync(file, bytes);
      console.log(`fixtures: video-${String(index).padStart(2, "0")} written (${bytes.length} bytes)`);
    }
  } finally {
    await browser.close();
  }
}

/**
 * Known-BPM WAV tracks for the M5 beat test: kicks on an exact grid, and
 * the 90 BPM track steps its noise bed up at bar 4 so there is a drop to
 * mark. 16-bit PCM mono — both decodeAudioData and mediabunny read it.
 */
function writeMusic(): void {
  const specs: { file: string; bpm: number; seconds: number; bed: (t: number) => number }[] = [
    { file: "music-120.wav", bpm: 120, seconds: 8, bed: () => 0.01 },
    // Bar 4 at 90 BPM starts at 4 × 4 × 60/90 = 10.667 s.
    { file: "music-90.wav", bpm: 90, seconds: 12, bed: (t) => (t < 10.6667 ? 0.005 : 0.5) },
  ];
  for (const spec of specs) {
    const file = join(FIXTURES, spec.file);
    if (existsSync(file)) continue;
    const samples = synthesizeKicks(spec);
    writeFileSync(file, encodeWav(samples, SAMPLE_RATE));
    console.log(`fixtures: ${spec.file} written`);
  }
}

export default async function globalSetup(): Promise<void> {
  mkdirSync(FIXTURES, { recursive: true });
  writePhotos();
  writeMusic();
  await writeVideos();
}
