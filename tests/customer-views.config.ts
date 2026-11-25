import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./customer-views",
  testMatch: "*.pw.ts",
  workers: 1,
  outputDir: "../test-results/customer-views",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4199" },
  webServer: {
    command: "node customer-views/server.mjs",
    url: "http://127.0.0.1:4199/tests/customer-views/index.html",
    reuseExistingServer: false,
  },
});
