import { defineConfig, devices } from "@playwright/test";
const baseURL = "http://127.0.0.1:" + (process.env.MONITOR_TEST_PORT || 4185);
export default defineConfig({
  testDir: "./monitor",
  testMatch: "*.pw.ts",
  workers: 1,
  reporter: "list",
  outputDir: "../test-results/monitor",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    timezoneId: "America/Sao_Paulo",
  },
  webServer: {
    command: "node monitor/server.mjs",
    url: baseURL + "/tests/monitor/index.html",
    reuseExistingServer: false,
  },
});
