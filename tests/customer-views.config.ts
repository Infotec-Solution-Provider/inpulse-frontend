import { defineConfig, devices } from "@playwright/test";
const port = Number(process.env.CUSTOMER_VIEWS_PORT || 4199);

export default defineConfig({
  testDir: "./customer-views",
  testMatch: "*.pw.ts",
  workers: 1,
  outputDir: "../test-results/customer-views",
  use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: "node customer-views/server.mjs",
    url: `http://127.0.0.1:${port}/tests/customer-views/index.html`,
    reuseExistingServer: false,
  },
});
