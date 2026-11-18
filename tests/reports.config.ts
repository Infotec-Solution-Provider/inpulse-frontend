import { defineConfig, devices } from "@playwright/test";
const port = Number(process.env["REPORTS_FIXTURE_PORT"] ?? 4217);
export default defineConfig({
  testDir: "./reports",
  testMatch: "*.pw.ts",
  outputDir: port === 4217 ? "../test-results-reports" : `../test-results/reports-${port}`,
  timeout: 60000,
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${port}`,
    timezoneId: "America/Sao_Paulo",
  },
  webServer: {
    command: "node reports/server.mjs",
    url: `http://127.0.0.1:${port}/tests/reports/index.html`,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
