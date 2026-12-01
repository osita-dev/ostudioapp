import { readdirSync } from "node:fs";
import { join } from "node:path";

const FIXTURES = join(process.cwd(), "tests", "fixtures");

/** The 20 locally generated fixtures (14 PNG + 6 WebM), sorted by name. */
export function fixtureFiles(): { all: string[]; photos: number; videos: number } {
  const names = readdirSync(FIXTURES)
    .filter((name) => name.endsWith(".png") || name.endsWith(".webm"))
    .sort();
  return {
    all: names.map((name) => join(FIXTURES, name)),
    photos: names.filter((name) => name.endsWith(".png")).length,
    videos: names.filter((name) => name.endsWith(".webm")).length,
  };
}
