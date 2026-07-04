import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// The sandbox ships Chromium at a fixed path that may not match the
// version @playwright/test expects. If present, launch it directly so
// tests work offline without re-downloading browsers.
const SANDBOX_CHROME = "/chromium-1194/chrome-linux/chrome";
const executablePath = existsSync(SANDBOX_CHROME) ? SANDBOX_CHROME : undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8080",
    viewport: { width: 1280, height: 900 },
    trace: "off",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});