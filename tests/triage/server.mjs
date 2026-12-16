import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve("vitest/package.json")).resolve("vite");
const { createServer } = await import(pathToFileURL(vite).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
const stubs = {
  "@/app/auth-context":
    'export const useAuthContext=()=>({user:{CODIGO:9},instance:"teste",token:"test-token"})',
  "@/app/(private)/[instance]/whatsapp-context":
    'export const useWhatsappContext=()=>({loaded:true,parameters:{enable_whatsapp_triage:"true"}})',
  "@/lib/ui-system": "export const CrmPage=({children})=>children",
};
const server = await createServer({
  configFile: false,
  root,
  cacheDir: "node_modules/.vite-triage",
  define: { "process.env.NEXT_PUBLIC_WHATSAPP_URL": JSON.stringify("http://127.0.0.1:4277") },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "triage-shell",
      enforce: "pre",
      resolveId(source) {
        const path = source.replaceAll("\\", "/").replace(/\.tsx?$/, "");
        const key = Object.keys(stubs).find(
          (k) => path === k || path.endsWith(k.replace("@/", "/src/")),
        );
        if (key) return "\0triage:" + key;
      },
      load(id) {
        if (id.startsWith("\0triage:")) return stubs[id.slice(8)];
      },
    },
  ],
  server: { host: "127.0.0.1", port: 4277, strictPort: true, hmr: false },
});
await server.listen();
