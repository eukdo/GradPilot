import { defineConfig } from "@playwright/test";

// The browser build must match the pinned @playwright/test version.
// Install it with `pnpm e2e:install`. PW_CHANNEL selects an installed
// branded browser (msedge, chrome); PW_EXECUTABLE_PATH points at a
// specific binary when the bundled build cannot be downloaded.
const executablePath = process.env.PW_EXECUTABLE_PATH || undefined;
const channel = executablePath
  ? undefined
  : process.env.PW_CHANNEL ||
    (process.platform === "win32" ? "msedge" : undefined);

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 60000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    channel,
    launchOptions: executablePath ? { executablePath } : undefined,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev -H 127.0.0.1 -p 3000",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
