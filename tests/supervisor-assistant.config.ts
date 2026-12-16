import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const origin = "http://127.0.0.1:4232";
const fixture = `${origin}/_fixture`;

export default defineConfig({
  testDir: "./supervisor-assistant",
  testMatch: "*.pw.ts",
  workers: 1,
  timeout: 75_000,
  outputDir: "../test-results/supervisor-assistant",
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: origin,
    serviceWorkers: "block",
    timezoneId: "America/Sao_Paulo",
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 4232",
    cwd: resolve(__dirname, ".."),
    url: origin,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      FRONTEND_BASE_PATH: "",
      NEW_FRONTEND_ORIGIN: "",
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: resolve(__dirname, "supervisor-assistant/font.cjs"),
      NEXT_PUBLIC_AI_URL: fixture,
      NEXT_PUBLIC_CUSTOMERS_URL: fixture,
      NEXT_PUBLIC_FILES_URL: fixture,
      NEXT_PUBLIC_INSTANCES_URL: fixture,
      NEXT_PUBLIC_MARKETING_URL: fixture,
      NEXT_PUBLIC_REPORTS_URL: fixture,
      NEXT_PUBLIC_SOCKET_URL: fixture,
      NEXT_PUBLIC_USERS_URL: fixture,
      NEXT_PUBLIC_WHATSAPP_URL: fixture,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
