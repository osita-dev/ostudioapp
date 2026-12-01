import { defineConfig, devices } from "@playwright/test";

/**
 * M1 flow test: import 20 mixed files, verify IndexedDB + OPFS, reload and
 * verify persistence (Stage 13 M1 done-when, Stage 15 flow tests).
 * `bun run e2e` builds first, then runs this against the preview server.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "bun run preview",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
