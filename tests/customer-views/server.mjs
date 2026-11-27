import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const stubs = {
  "@/app/(private)/[instance]/whatsapp-context":
    `import { createContext, useContext } from "react";
    export const WhatsappContext = createContext({
      channels:[{id:3,name:"Comercial"}],sectors:[{id:2,name:"Vendas"}],parameters:{},
      wppApi: { current: { getCustomerContacts: async () => [] } },
    });
    export const useWhatsappContext = () => useContext(WhatsappContext);`,
  "@/app/auth-context":
    `import { createContext, useContext } from "react";
    const pilot = new URLSearchParams(location.search).get("customers") === "pilot";
    export const AuthContext = createContext({
      instance: pilot ? "suprimaxxi" : "tenant-exemplo",
      user: { CODIGO: 12, NIVEL: pilot ? "ADMIN" : "OPERADOR" }, token: "fixture-token",
    });
    export const useAuthContext = () => useContext(AuthContext);`,
  "next/navigation": 'export const useRouter = () => ({ push() {} });',
  "customer-crm-detail-modal":
    'import React from "react"; export default function Detail({ customerId }) { return React.createElement("h2", null, "Ficha do cliente " + customerId); }',
  "@/lib/hooks/use-customer-business-filter-options":
    'export default function useOptions(){return {options:{operators:[{CODIGO:7,NOME:"Ana"}]},error:false};}',
  "next/link":
    'import React from "react"; export default function Link(props) { return React.createElement("a",props); }',
};
const base = "http://127.0.0.1:4199";
const server = await createServer({
  configFile: false,
  define: {
    "process.env.NEXT_PUBLIC_REPORTS_API_URL": JSON.stringify(base),
    "process.env.NEXT_PUBLIC_WHATSAPP_URL": JSON.stringify(base),
    "process.env.NEXT_PUBLIC_CUSTOMERS_URL": JSON.stringify(base),
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
  },
  root: fileURLToPath(new URL("../../", import.meta.url)),
  cacheDir: "node_modules/.vite-customer-views",
  resolve: { dedupe: ["react", "react-dom"], alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  optimizeDeps: { entries: ["tests/customer-views/index.html"] },
  plugins: [{
    name: "customer-views-fixture",
    enforce: "pre",
    resolveId(source) {
      if (Object.hasOwn(stubs, source)) return "\0customer-views:" + source;
      if (source.endsWith("/whatsapp-context")) return "\0customer-views:@/app/(private)/[instance]/whatsapp-context";
      if (source.endsWith("/auth-context")) return "\0customer-views:@/app/auth-context";
      if (source.endsWith("/customer-crm-detail-modal")) return "\0customer-views:customer-crm-detail-modal";
      if (source.endsWith("/use-customer-business-filter-options")) {
        return "\0customer-views:@/lib/hooks/use-customer-business-filter-options";
      }
    },
    load(id) {
      if (id.startsWith("\0customer-views:")) return stubs[id.slice("\0customer-views:".length)];
    },
  }],
  server: {
    host: "127.0.0.1",
    port: 4199,
    strictPort: true,
    hmr: false,
    fs: { allow: [fileURLToPath(new URL("../../../", import.meta.url))] },
  },
});
await server.listen();
