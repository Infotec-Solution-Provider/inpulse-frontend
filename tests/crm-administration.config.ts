import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./crm-administration",
  testMatch: "*.pw.ts",
  outputDir: "../test-results-crm-administration",
  timeout: 45000,
  workers: 1,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3000" },
});
