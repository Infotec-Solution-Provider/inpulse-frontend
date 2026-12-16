import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);

const root = fileURLToPath(new URL("../../", import.meta.url));
const fixture = "/tests/operational-log/doubles.ts";
const stubs = new Map([
  ["@/app/auth-context", `export { AuthContext, useAuthContext } from "${fixture}";`],
  ["@/app/theme-context", 'export const useThemeContext = () => ({ profile: "current" });'],
  [
    "@/app/(private)/[instance]/(cruds)/customers/customers-context",
    `export { useCustomersContext } from "${fixture}";`,
  ],
  ["next/link", 'import { createElement } from "react"; export default function Link(props) { return createElement("a", props); }'],
]);
const origin = "http://127.0.0.1:4197";

const server = await createServer({
  configFile: false,
  root,
  cacheDir: "node_modules/.vite-operational-log",
  define: {
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify(origin),
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [{
    name: "operational-log-fixtures",
    enforce: "pre",
    resolveId(source) {
      if (stubs.has(source)) return `\0operational-log:${source}`;
      const alias = [...stubs.keys()].find((key) => key.startsWith("@/") && source.endsWith(key.slice(1)));
      if (alias) return `\0operational-log:${alias}`;
    },
    load(id) {
      if (id.startsWith("\0operational-log:")) return stubs.get(id.slice("\0operational-log:".length));
    },
  }],
  server: { host: "127.0.0.1", port: 4197, strictPort: true, hmr: false },
});
await server.listen();
