/**
 * Length fitting (M6, Stage 07 "Length fitting" + FR-4…FR-8): the pure rules
 * behind the length sheet — which of the dropdown's options the footage can
 * fill well, which are greyed (and why, with their note), what Auto picks,
 * and the three Flow B (too little footage) / Flow C (too much footage)
 * suggestions with the first pre-selected. No DOM, no state: items in,
 * options out — every number comes from config (Stage 16 tuning).
 */
import { config } from "@/config";
import type { Project } from "./types";

export type FitMode = Project["fitMode"];

/** The imported items the ranges are summed over (audio never fits). */
export interface FittingItem {
  kind: string;
  duration: number;
}

export type LengthDirection = "tooLittle" | "tooMuch";

export interface LengthOption {
  id: string; // "auto" | "10" | "30" … (also the dropdown's test key)
  seconds: number | "auto";
  /** "Auto", "30s", "1:30", "2:00" (FR-4 wording). */
  label: string;
  enabled: boolean;
  /** Shown with greyed options (FR-5); null for enabled ones. */
  note: string | null;
  /** Why it is greyed — drives which suggestion set appears. */
  direction: LengthDirection | null;
  /** FR-7 / FR-8 rows; first is the default. Empty for enabled options. */
  suggestions: LengthSuggestion[];
}

export interface LengthSuggestion {
  id: FitMode | "longer";
  title: string;
  detail: string;
  /** The Project.fitMode this row applies, or null when only length changes. */
  fitMode: FitMode | null;
  /** "Try a longer length" (FR-8 3): the next enabled length, if any. */
  targetLength: number | null;
}

export interface LengthRange {
  minSec: number;
  maxSec: number;
  defaultSec: number;
}

/** The choice the length sheet hands to the builder (Flow A step 4). */
export interface LengthChoice {
  targetLength: number | "auto";
  fitMode: FitMode;
}

/** FR-4 wording: "30s", "60s" — minutes only above 60 ("1:30", "2:00"). */
export function formatLength(seconds: number): string {
  if (seconds <= 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/**
 * Stage 07: add each item's comfortable minimum and maximum to get the range
 * the footage can fill well. Photo: min 2 s, default 3 s, max 5 s. Video
 * slice: min 1 s, max 8 s (a video's default hold is not stated in the
 * brief, so config holds one — DEFAULT 3 s, same as a photo).
 */
export function fittingRange(items: FittingItem[]): LengthRange {
  let minSec = 0;
  let maxSec = 0;
  let defaultSec = 0;
  for (const item of items) {
    if (item.kind === "photo") {
      minSec += config.holds.photo.min;
      maxSec += config.holds.photo.max;
      defaultSec += config.holds.photo.default;
    } else if (item.kind === "video") {
      minSec += config.holds.video.min;
      maxSec += config.holds.video.max;
      defaultSec += config.holds.video.default;
    }
  }
  return { minSec, maxSec, defaultSec };
}

/**
 * Auto (FR-4/Stage 07): the best enabled pick near the sum of default
 * holds, never past the 2:00 maximum — and always valid ("Auto always
 * works"), even when every fixed option is greyed.
 */
export function autoSeconds(items: FittingItem[]): number {
  return Math.min(fittingRange(items).defaultSec, config.length.maxSeconds);
}

/** FR-7 — too little footage: fit / reuse / stretch (first is the default). */
function tooLittleRows(): LengthSuggestion[] {
  return [
    {
      id: "fit",
      title: "Fit to what you have",
      detail: "Use your footage as it is.",
      fitMode: "fit",
      targetLength: null,
    },
    {
      id: "reuse",
      title: "Reuse clips with different parts",
      detail: "Show a different part of each clip.",
      fitMode: "reuse",
      targetLength: null,
    },
    {
      id: "stretch",
      title: "Stretch with slower speed",
      detail: "Longer holds within comfortable limits.",
      fitMode: "stretch",
      targetLength: null,
    },
  ];
}

/**
 * FR-5 note for a too-short pick, in the brief's example wording (Stage 06):
 * "That's a lot of clips for 30 seconds. Try 60s or remove some" — the middle
 * sentence names the next enabled length; with none left past it, only the
 * warning stands (2:00 is the maximum, so nothing longer exists to try).
 */
function tooMuchNote(tapped: number, enabled: number[]): string {
  const longer = enabled.find((seconds) => seconds > tapped);
  const base = `That's a lot of clips for ${tapped} seconds.`;
  return longer === undefined ? base : `${base} Try ${formatLength(longer)} or remove some.`;
}

/** FR-8 — too much footage: best / all / a longer length (first default). */
function tooMuchRows(tapped: number, enabled: number[]): LengthSuggestion[] {
  const rows: LengthSuggestion[] = [
    {
      id: "best",
      title: "Pick the best clips",
      detail: "Skipped clips can be added back later.",
      fitMode: "best",
      targetLength: null,
    },
    {
      id: "all",
      title: "Use everything in a fast montage",
      detail: "Every clip, cut fast.",
      fitMode: "all",
      targetLength: null,
    },
  ];
  const longer = enabled.find((seconds) => seconds > tapped);
  if (longer !== undefined) {
    rows.push({
      id: "longer",
      title: "Try a longer length",
      detail: `Build at ${formatLength(longer)} instead.`,
      fitMode: null,
      targetLength: longer,
    });
  }
  return rows;
}

/**
 * The dropdown (FR-4): Auto first, then 30s / 60s / 1:30 / 2:00 — with
 * 10s and 15s added at the top for very little footage (FR-6). An option
 * is enabled when it falls inside the footage's range (Stage 07); greyed
 * ones keep their note and carry the suggestion rows (FR-5, Flow B/C).
 */
export function lengthOptions(items: FittingItem[]): LengthOption[] {
  const range = fittingRange(items);
  const veryLittle = range.defaultSec <= config.length.shortDefaultMaxSeconds;
  const secondsList = [
    ...(veryLittle ? config.length.shortOptionsSeconds : []),
    ...config.length.optionsSeconds,
  ];
  const enabledSeconds = secondsList.filter(
    (seconds) => seconds >= range.minSec && seconds <= range.maxSec,
  );

  const numbered: LengthOption[] = secondsList.map((seconds) => {
    const tooLittle = seconds > range.maxSec;
    const tooMuch = seconds < range.minSec;
    const direction: LengthDirection | null = tooMuch ? "tooMuch" : tooLittle ? "tooLittle" : null;
    const enabled = direction === null;
    return {
      id: String(seconds),
      seconds,
      label: formatLength(seconds),
      enabled,
      note: enabled
        ? null
        : tooMuch
          ? tooMuchNote(seconds, enabledSeconds)
          : "Add more clips for this length.",
      direction,
      suggestions: enabled
        ? []
        : tooMuch
          ? tooMuchRows(seconds, enabledSeconds)
          : tooLittleRows(),
    };
  });

  return [
    {
      id: "auto",
      seconds: "auto",
      label: "Auto",
      enabled: true,
      note: null,
      direction: null,
      suggestions: [],
    },
    ...numbered,
  ];
}

/**
 * Flow B / Flow C: what "Build" applies. An enabled pick (or no rows)
 * builds at that length with the default fit mode; a greyed pick applies
 * the selected suggestion — a fitMode row keeps the tapped length, and
 * "Try a longer length" switches to the next enabled length instead.
 */
export function applyChoice(option: LengthOption, suggestionIndex: number): LengthChoice {
  if (option.suggestions.length === 0) {
    return { targetLength: option.seconds, fitMode: config.length.defaultFitMode };
  }
  const index = Math.min(suggestionIndex, option.suggestions.length - 1);
  const row = option.suggestions[index] ?? option.suggestions[0];
  if (row.targetLength !== null) {
    return { targetLength: row.targetLength, fitMode: config.length.defaultFitMode };
  }
  return { targetLength: option.seconds, fitMode: row.fitMode ?? config.length.defaultFitMode };
}
