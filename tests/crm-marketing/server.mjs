import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url),
  vitestRequire = createRequire(require.resolve("vitest/package.json")),
  { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href),
  root = fileURLToPath(new URL("../../", import.meta.url)),
  doubles = "/tests/crm-marketing/doubles.ts";
process.chdir(root);
const stubs = {
  navigation: `export {usePathname,useSearchParams} from '/tests/monitor/navigation-doubles.tsx';import {navigate} from '/tests/monitor/navigation-doubles.tsx';export function useRouter(){return {push:navigate,replace:navigate}};`,
  auth: `export { AuthContext, useAuthContext } from '${doubles}'`,
  whatsapp: "const state = { parameters: {} }; export const useWhatsappContext = () => state;",
  client: `export { MarketingClient as default } from '${doubles}'`,
  administration: `export { AdministrationClient as default } from '${doubles}'`,
  generation: `export { GenerationClient as default } from '${doubles}'`,
  instances: `export { geoClient as default } from '${doubles}'`,
  link: "export {TestLink as default} from '/tests/monitor/navigation-doubles.tsx';",
};
const server = await createServer({
  configFile: false,
  root,
  cacheDir: "node_modules/.vite-crm-marketing",
  define: { "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_MARKETING_URL": JSON.stringify("http://fixture-marketing"),
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify("http://fixture-customers"),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "isolated-crm-marketing",
      enforce: "pre",
      resolveId(source) {
        if (source.endsWith("/auth-context")) return "\0crm:auth";
        if (source.endsWith("/whatsapp-context")) return "\0crm:whatsapp";
        if (source.endsWith("/crm-marketing.client")) return "\0crm:client";
        if (source.endsWith("/crm-administration.client")) return "\0crm:administration";
        if (source.endsWith("/crm-campaign-generation.client")) return "\0crm:generation";
        if (source.endsWith("/services/instances.service")) return "\0crm:instances";
        if (source === "next/navigation") return "\0crm:navigation";
        if (source === "next/link") return "\0crm:link";
      },
      load(id) {
        if (id.startsWith("\0crm:")) return stubs[id.slice(5)];
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 4197,
    strictPort: true,
    hmr: false,
    fs: { allow: [fileURLToPath(new URL("../../../", import.meta.url))] },
  },
});
await server.listen();
