import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url),
  vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(root);
const doubles = "/tests/crm-registration/doubles.ts";
const stubs = {
  "customers-context": `export { useCustomersContext } from '${doubles}'`,
  "customers-table": "export default function CustomersTable(){return null;}",
  "new-contacts": "export default function NewContactsView(){return null;}",
  "@/app/auth-context": `export { AuthContext, useAuthContext } from '${doubles}'`,
  "@/app/(private)/[instance]/whatsapp-context": `
    import WhatsappClient from '@/lib/sdk-local/whatsapp.client';
    const wppApi = { current: new WhatsappClient(location.origin) };
    const updateChatContact = () => {};
    const query = new URLSearchParams(location.search);
    const parameters = query.has('modal')
      ? { feature_crm_customers_enabled: String(!query.has('basic')) }
      : query.has('whatsapp-contacts') ? {} : undefined;
    export const useWhatsappContext = () => ({ wppApi, parameters, updateChatContact });
  `,
  "@/lib/sdk-local/customer-crm.client": `export { FakeCrmClient as default } from '${doubles}'`,
  "@/lib/cache/hybrid-cache": "export const hybridCache={invalidateResource:async()=>{}}",
  "next/navigation": `export { useRouter } from '${doubles}'`,
  "next/link": "import React from 'react'; export default function Link({href,children,...props}) { return React.createElement('a',{...props,href},children); }",
};
const server = await createServer({
  configFile: false,
  define: {
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify("http://fixture.invalid"),
    "process.env.NEXT_PUBLIC_INSTANCES_URL": JSON.stringify("http://127.0.0.1:4194"),
  },
  root,
  cacheDir: "node_modules/.vite-crm-registration",
  resolve: { dedupe: ["react", "react-dom"], alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  optimizeDeps: { entries: ["tests/crm-registration/index.html"] },
  plugins: [
    {
      name: "isolated-registration",
      enforce: "pre",
      resolveId(source) {
        for (const key of ["customers-context", "new-contacts"]) {
          if (source.endsWith("/" + key)) return `\0registration:${key}`;
        }
        if (source.endsWith("/(table)/table")) return "\0registration:customers-table";
        if (source in stubs) return `\0registration:${source}`;
        if (source.endsWith("/auth-context")) return "\0registration:@/app/auth-context";
        if (source.endsWith("/whatsapp-context")) return "\0registration:@/app/(private)/[instance]/whatsapp-context";
        if (source.endsWith("/customer-crm.client"))
          return "\0registration:@/lib/sdk-local/customer-crm.client";
        if (source.endsWith("/hybrid-cache")) return "\0registration:@/lib/cache/hybrid-cache";
      },
      load(id) {
        if (id.startsWith("\0registration:")) return stubs[id.slice("\0registration:".length)];
      },
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          if (request.method !== "GET" || !/^\/api\/whatsapp\/customer\/\d+\/contacts\?profile=true$/.test(request.url)) {
            next();
            return;
          }
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify({ data: [], canManage: false }));
        });
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 4194,
    strictPort: true,
    hmr: false,
    fs: { allow: [
      fileURLToPath(new URL("../../", import.meta.url)),
      realpathSync(fileURLToPath(new URL("../../node_modules", import.meta.url))),
    ] },
  },
});
await server.listen();
