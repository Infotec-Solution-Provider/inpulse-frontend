import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// Reuse Vite from the existing Vitest installation, without starting Next or real services.
const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
// Tailwind resolves the shared application config relative to the process cwd.
process.chdir(root);
const doubles = "/tests/chat-send/doubles.ts";
const stubs = {
  "auth-context": `export { AuthContext, useAuthContext } from '${doubles}'`,
  "whatsapp-context": `export { WhatsappContext, useWhatsappContext } from '${doubles}'`,
  "internal-context": `export { InternalChatContext, useInternalChatContext as default } from '${doubles}'`,
  "contacts-context": 'export const useContactsContext = () => ({ state: { contacts: [] } })',
  "customers-context": `export { useCustomersContext } from '${doubles}'`,
  "ready-messages-context": 'export const useReadyMessagesContext = () => ({ readyMessages: [], fetchReadyMessages: () => {}, replaceVariables: ({ message }) => message })',
  "use-customer-business-filter-options": 'export default () => ({ loading: false, options: { campaigns: [], segments: [], operators: [] } })',
  "customer-crm-detail-modal": 'export default () => null',
  "files.service": 'export default { getFileDownloadUrl: (id) => "/chat-fixture-files/" + id }',
  "wallets.service": `export default {
    getMyWallets: () => Promise.resolve(location.search.includes("destinos=1") ? [{ id: 11, name: "Comercial" }] : [])
  }`,
  "react-toastify": `export { toast } from '${doubles}'`,
  "message": `export { default } from '/tests/chat-send/scroll-message.tsx'`,
  "group-message": `export { default } from '/tests/chat-send/scroll-message.tsx'`,
};

const server = await createServer({
  define: {
    "process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH": JSON.stringify(""),
    "process.env.NEXT_PUBLIC_WHATSAPP_URL": JSON.stringify("/"),
  },
  configFile: false,
  root,
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [{
    name: "isolated-chat-services",
    enforce: "pre",
    resolveId(source) {
      const normalized = source.replaceAll("\\", "/");
      const name = normalized.split("/").at(-1)?.replace(/\.tsx?$/, "");
      if (name in stubs) return `\0chat-send-test:${name}`;
    },
    load(id) {
      if (id.startsWith("\0chat-send-test:")) return stubs[id.slice("\0chat-send-test:".length)];
    },
  }],
  server: { host: "127.0.0.1", port: 4181, strictPort: true, hmr: false },
});
await server.listen();
