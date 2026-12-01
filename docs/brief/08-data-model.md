# Stage 08: Data model

The whole app is built around the Project (the timeline JSON). Types below are the contract between engine, render, store and storage. Use TypeScript with Zod schemas generated to match, and a version number on every saved project.

```ts
// Media the user imported
interface MediaItem {
  id: string;                    // nanoid
  kind: 'video' | 'photo' | 'audio';
  name: string;
  opfsPath: string;              // copy of the file in OPFS
  duration: number;              // seconds (0 for photos)
  width: number;
  height: number;
  hasAudio: boolean;
  capturedAt: number;            // ms, from EXIF / container / lastModified
  thumbnailKey: string;          // key in IndexedDB
}

// Result of rule-based analysis, cached per media id
interface MediaAnalysis {
  mediaId: string;
  samples: { t: number; sharp: number; luma: number; motion: number; loud: number; speech: number }[];
  windows: { start: number; end: number; score: number }[];   // best windows, sorted by score
  speechRanges: { start: number; end: number }[];             // used for ducking
  peaks?: number[];                                           // waveform peaks
}

interface BeatMap {
  mediaId: string;
  bpm: number;
  beats: number[];
  onsets: number[];
  drops: number[];
  energyCurve: number[];
}

// A preset is data: a name plus the pure function key that renders it
interface PresetRef { id: string; params?: Record<string, number> }

interface StylePreset {
  id: string;                    // 'energetic', 'cinematic'
  label: string;
  defaultBpm: number;            // used when there is no music
  beatsPerSlot: { normal: number; onDrop: number };
  allowed: {
    camera: PresetRef[];
    effects: PresetRef[];
    transitions: PresetRef[];
    speed: PresetRef[];
    sfx: Record<string, string>; // transition id -> sound file
  };
  look: PresetRef[];             // colour grade, grain, vignette and so on
  maxHeavyEffectRatio: number;   // cap on how many slots may use heavy effects
}

interface Slot {
  id: string;
  mediaId: string;
  start: number;                 // timeline position (s)
  duration: number;
  sourceIn: number;              // trimmed part of source (s)
  sourceOut: number;
  locked: boolean;               // freezes clip, trim and duration only
  speed: PresetRef;
  camera: PresetRef;
  effect: PresetRef | null;
  transitionOut: PresetRef | null;
  sfx: string | null;
  fill: 'none' | 'blur';         // blurred background for non-9:16 media
}

interface MixSettings {
  ducking: boolean;
  balance: number;               // 0 = original only, 1 = music only
  muteOriginal: boolean;         // the double-tick
}

interface TextItem {
  id: string; text: string; start: number; duration: number;
  animation: PresetRef;          // fade up, pop, slide, typewriter
  position: { x: number; y: number }; fontId: string; color: string;
}

interface Project {
  version: number;
  id: string;
  name: string;
  createdAt: number; updatedAt: number;
  canvas: { width: 1080; height: 1920; fps: 30 };
  seed: number;
  style: string;
  targetLength: number | 'auto';
  fitMode: 'fit' | 'reuse' | 'stretch' | 'best' | 'all';
  keepOrder: boolean;
  mediaIds: string[];
  slots: Slot[];
  skippedMediaIds: string[];     // 'pick the best' leftovers
  music?: { mediaId: string; offset: number };
  mix: MixSettings;
  text: TextItem[];
}

interface ExportSettings {
  width: number; height: number; fps: 30 | 60;
  format: 'mp4';
}
```

## Storage layout

- IndexedDB stores: projects (Project JSON), media (MediaItem records), analysis (MediaAnalysis and BeatMap), thumbnails (small blobs), settings.
- OPFS stores: the copied media files, and temporary export output.
- Migrations: on load, Zod validates the project, and a migrate(project) function upgrades older versions step by step.
