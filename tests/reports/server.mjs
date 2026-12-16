import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url),
  vr = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vr.resolve("vite")).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(root);
const port = Number(process.env.REPORTS_FIXTURE_PORT ?? 4217);
const server = await createServer({
  configFile: false,
  root,
  cacheDir: `node_modules/.vite-reports-20261117-${port}`,
  resolve: {
    alias: [
      { find: "@/app/auth-context", replacement: `${root}/tests/reports/auth-stub.tsx` },
      {
        find: "@/app/(private)/[instance]/internal-context",
        replacement: `${root}/tests/reports/internal-stub.tsx`,
      },
      {
        find: "@/app/(private)/[instance]/whatsapp-context",
        replacement: `${root}/tests/reports/whatsapp-stub.ts`,
      },
      {
        find: "@/app/(private)/[instance]/socket-context",
        replacement: `${root}/tests/reports/socket-stub.ts`,
      },
      { find: "next/link", replacement: `${root}/tests/reports/link-stub.tsx` },
      { find: "next/navigation", replacement: `${root}/tests/reports/navigation-stub.ts` },
      { find: "@", replacement: `${root}/src` },
    ],
  },
  optimizeDeps: { entries: ["tests/reports/index.html"] },
  define: {
    "process.env": JSON.stringify({
      NEXT_PUBLIC_WHATSAPP_URL: "http://fixture-whatsapp",
      NEXT_PUBLIC_USERS_URL: "http://fixture-users",
      NEXT_PUBLIC_CUSTOMERS_URL: "http://fixture-customers",
      NEXT_PUBLIC_MARKETING_URL: "http://fixture-marketing",
      NEXT_PUBLIC_REPORTS_URL: "http://fixture-reports",
      NEXT_PUBLIC_G32_DELPHI_ENABLED: "true",
      NEXT_PUBLIC_MONTHLY_RULER_ENABLED_INSTANCES: "suprimaxxi",
      NEXT_PUBLIC_FILES_URL: "http://fixture-files",
      NEXT_PUBLIC_REPORTS_API_URL: "http://fixture-reports",
      NEXT_PUBLIC_FRONTEND_BASE_PATH: "",
    }),
  },
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
});
await server.listen();
