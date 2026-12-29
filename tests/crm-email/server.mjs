import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url),
  vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL("../../", import.meta.url)),
  cacheDir: "node_modules/.vite-crm-email",
  optimizeDeps: { entries: ["tests/crm-email/index.html"] },
  define: {
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_MARKETING_URL": JSON.stringify("http://email.fixture"),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "email-isolated-auth",
      enforce: "pre",
      resolveId(source) {
        if (source.endsWith("/auth-context")) return "\0email:auth";
        if (source.endsWith("/services/customers.service")) return "\0email:customers";
        if (source === "next/navigation") return "\0email:navigation";
      },
      load(id) {
        if (id === "\0email:customers")
          return `const customer={CODIGO:16,RAZAO:'Loja Solar',EMAIL:'solar@example.test',CONTATO_MAIL:'Marina'};
            export default {getCustomers:async()=>({data:[customer]}),
              ax:{get:async()=>({data:{data:{customer,contacts:[]}}})}};`;
        if (id === "\0email:navigation")
          return `export {usePathname,useSearchParams} from '/tests/monitor/navigation-doubles.tsx';import {navigate} from '/tests/monitor/navigation-doubles.tsx';export function useRouter(){return {push:navigate,replace:navigate}};`;
        if (id === "\0email:auth")
          return "export function useAuthContext(){return {token:'test-token',instance:'tenant-a',user:{NIVEL:'ADMIN'}}}";
      },
    },
  ],
  server: { host: "127.0.0.1", port: 4213, strictPort: true, hmr: false },
});
await server.listen();
