import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./triage",
  testMatch: "*.pw.ts",
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4277", timezoneId: "America/Sao_Paulo" },
  webServer: {
    command: "node triage/server.mjs",
    url: "http://127.0.0.1:4277/tests/triage/index.html",
    reuseExistingServer: false,
  },
});
