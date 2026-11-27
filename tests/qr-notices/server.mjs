import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const doubles = "/tests/qr-notices/doubles.tsx";
const stubs = {
  "auth-context": `export { AuthContext } from '${doubles}';`,
  "whatsapp-context": `export { WhatsappContext } from '${doubles}';`,
  "contact-modal-detail": "export default function ContactModal() { return null; }",
  "next/navigation": `export { useParams, useRouter } from '${doubles}';`,
  "next/dynamic": `export { dynamic as default } from '${doubles}';`,
};

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL("../../", import.meta.url)),
  cacheDir: "node_modules/.vite-qr-notices",
  define: { "process.env.NEXT_PUBLIC_SOCKET_URL": JSON.stringify("http://127.0.0.1:4246") },
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [{
    name: "qr-notices-fixtures",
    enforce: "pre",
    resolveId(source) {
      const name = source in stubs ? source : source.split("/").at(-1)?.replace(/\.tsx?$/, "");
      if (name in stubs) return `\0qr-notices:${name}`;
    },
    load(id) {
      if (id.startsWith("\0qr-notices:")) return stubs[id.slice("\0qr-notices:".length)];
    },
  }],
  server: { host: "127.0.0.1", port: 4246, strictPort: true, hmr: false },
});
await server.listen();
