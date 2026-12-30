import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
const port = Number(process.env.MONITOR_TEST_PORT || 4185);
const baseUrl = "http://127.0.0.1:" + port;
process.chdir(root);
const doubles = "/tests/monitor/doubles.ts";
const stubs = {
  "auth-context": `export { AuthContext, useAuthContext } from '${doubles}'`,
  "whatsapp-context": `export { WhatsappContext, useWhatsappContext } from '${doubles}'`,
  "internal-context": `export { InternalChatContext, useInternalChatContext as default } from '${doubles}'`,
  "socket-context": `export { SocketContext } from '${doubles}'`,
  "app-context": `export { AppContext, useAppContext } from '${doubles}'`,
  "files.service": "export default {getFileDownloadUrl: () => ''}",
  message: `export { TestMessage as default } from '${doubles}'`,
  "group-message": `export { TestMessage as default } from '${doubles}'`,
  "chat-messages-list": `export { TestMessages as default } from '${doubles}'`,
  "chat-send-message-area": `export { TestComposer as default } from '${doubles}'`,
  "customer-crm-detail-modal": `export { TestCustomerDetail as default } from '${doubles}'`,
  "lazy-notifications-dropdown": `export { TestNotifications as default } from '${doubles}'`,
  "notification-preferences-modal": `export { TestNotificationPreferences as default } from '${doubles}'`,
};
const server = await createServer({
  configFile: false,
  root,
  cacheDir: "node_modules/.vite-monitor",
  define: { "process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS": JSON.stringify("true"), "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_WHATSAPP_URL": JSON.stringify(baseUrl),
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify(baseUrl),
    "process.env.NEXT_PUBLIC_INSTANCES_URL": JSON.stringify(baseUrl),
    "process.env.NEXT_PUBLIC_USERS_URL": JSON.stringify(baseUrl),
    "process.env.NEXT_PUBLIC_SCHEDULE_WINDOW_ENABLED_INSTANCES": JSON.stringify("tenant-geo"),
    "process.env.NEXT_PUBLIC_USER_MONITOR_ENABLED": JSON.stringify("true"),
    "process.env.NEXT_PUBLIC_USER_MONITOR_TENANTS": JSON.stringify("tenant-operators"),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "isolated-monitor",
      enforce: "pre",
      resolveId(source) {
        if (source === "next/navigation") return "\0monitor:navigation";
        if (source === "next/link") return "\0monitor:next-link";
        if (source === "next/image") return "\0monitor:next-image";
        const name = source
          .replaceAll("\\", "/")
          .split("/")
          .at(-1)
          ?.replace(/\.tsx?$/, "");
        if (name in stubs) return `\0monitor:${name}`;
      },
      load(id) {
        if (id === "\0monitor:navigation")
          return "export { usePathname, useSearchParams, useRouter } from '/tests/monitor/navigation-doubles.tsx'";
        if (id === "\0monitor:next-link")
          return "export { TestLink as default } from '/tests/monitor/navigation-doubles.tsx'";
        if (id === "\0monitor:next-image")
          return "export { TestImage as default } from '/tests/monitor/navigation-doubles.tsx'";
        if (id.startsWith("\0monitor:")) return stubs[id.slice("\0monitor:".length)];
      },
    },
  ],
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
});
await server.listen();
