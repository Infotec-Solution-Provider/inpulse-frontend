import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url),
  vitestRequire = createRequire(require.resolve("vitest/package.json")),
  { build } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const stubs = {
  auth: "export {useAuthContext} from '/tests/crm-administration/doubles.ts'",
  navigation:
    "export {usePathname,useSearchParams} from '/tests/monitor/navigation-doubles.tsx';import {navigate} from '/tests/monitor/navigation-doubles.tsx';export function useRouter(){return {push:navigate,replace:navigate}}",
  link: "import React from 'react';export default function Link(props){return React.createElement('a',props)}",
};
const { output } = await build({
  configFile: false,
  root: fileURLToPath(new URL("../../", import.meta.url)),
  cacheDir: ".cache/crm-administration-vite",
  define: {
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify("http://127.0.0.1:3000"),
    "process.env.NEXT_PUBLIC_INSTANCES_URL": JSON.stringify("http://127.0.0.1:3000"),
    "process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS": JSON.stringify("true"),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "isolated-administration",
      enforce: "pre",
      resolveId(source) {
        if (source.endsWith("/auth-context")) return "\0admin:auth";
        if (source === "next/navigation") return "\0admin:navigation";
        if (source === "next/link") return "\0admin:link";
      },
      load(id) {
        if (id.startsWith("\0admin:")) return stubs[id.slice(7)];
      },
    },
  ],
  logLevel: "error",
  build: {
    write: false,
    rollupOptions: { input: fileURLToPath(new URL("./index.html", import.meta.url)) },
  },
});
export const assets = new Map(
  output.map((file) => [
    "/" + file.fileName,
    Buffer.from(file.type === "chunk" ? file.code : file.source),
  ]),
);
