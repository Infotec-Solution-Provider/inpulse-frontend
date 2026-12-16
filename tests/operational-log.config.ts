import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./operational-log",
  testMatch: "*.pw.ts",
  timeout: 30_000,
  workers: 1,
  reporter: "list",
  outputDir: "../test-results/operational-log",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4197" },
  webServer: {
    command: "node operational-log/server.mjs",
    url: "http://127.0.0.1:4197/tests/operational-log/index.html",
    reuseExistingServer: false,
  },
});
