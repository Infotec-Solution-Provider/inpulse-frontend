import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4246";

export default defineConfig({
  testDir: "./qr-notices",
  testMatch: "*.pw.ts",
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL },
  webServer: {
    command: "node qr-notices/server.mjs",
    url: `${baseURL}/tests/qr-notices/`,
    reuseExistingServer: false,
  },
});
