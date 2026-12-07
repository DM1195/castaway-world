import { defineConfig, devices } from "@playwright/test";

// The browser run (npm run e2e): the island on a demo world at phone and desktop size; npm run screenshots makes
// the README's pictures. Demo mode keeps its world in
// memory, so the run never reaches live data. Not part of npm test.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  use: { baseURL: "http://127.0.0.1:3006" },
  projects: [
    { name: "phone", testIgnore: "screenshots.spec.ts", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "desktop", testIgnore: "screenshots.spec.ts", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
    { name: "screenshots", testMatch: "screenshots.spec.ts", use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: "npx next build && npx next start -p 3006",
    url: "http://127.0.0.1:3006/manifest.webmanifest",
    env: { DEMO_MODE: "1" },
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
