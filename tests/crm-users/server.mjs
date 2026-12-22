import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);
const root = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(root);
const doubles = "/tests/crm-users/doubles.ts";
const stubs = {
  "@/app/auth-context": `export { AuthContext, useAuthContext } from '${doubles}'`,
  "app-context": `export { AppContext, useAppContext } from '${doubles}'`,
  "whatsapp-context": `export { WhatsappContext, useWhatsappContext } from '${doubles}'`,
  "@/lib/sdk-local":
    "export const UserRole = { ADMIN: 'ADMIN' }; export const FileDirType = { PUBLIC: 'PUBLIC' }; export class UsersClient {}",
  "@/lib/services/customers.service": `export { customersService as default } from '${doubles}'`,
  "@/lib/sdk-local/telephony-finish.client":
    "export default class { async options() { return { enabled: false }; } }",
  "@/lib/sdk-local/crm-proposals.client":
    `import { finishResults } from '${doubles}'; export default class { async results() { return finishResults; } }`,
  "@/lib/services/crm-users.service": `export { crmUsersService as default } from '${doubles}'`,
  "@/lib/services/users.service": "export default { getUserSipConfig: async () => null };",
  "@/lib/services/crm-user-settings.service": `export { operatorSettings as default } from '${doubles}'`,
  "@/lib/services/parameter-settings.service": "export default {};",
  "@/lib/services/files.service": `export { filesService as default } from '${doubles}'`,
  "users-context": `export { useUsersContext } from '${doubles}'`,
  "next/link":
    "import React from 'react'; export default function Link(props) { return React.createElement('a', props); }",
};
const server = await createServer({
  define: { "process.env": JSON.stringify({ NEXT_PUBLIC_FRONTEND_BASE_PATH: "" }) },
  configFile: false,
  root,
  cacheDir: "node_modules/.vite-crm-users",
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  plugins: [
    {
      name: "isolated-crm-users",
      enforce: "pre",
      resolveId(source) {
        if (source in stubs) return `\0catalogs:${source}`;
        if (source.endsWith("/auth-context")) return "\0catalogs:@/app/auth-context";
        if (source.endsWith("/app-context")) return "\0catalogs:app-context";
        if (source.endsWith("/whatsapp-context")) return "\0catalogs:whatsapp-context";
        if (source.endsWith("/users-context")) return "\0catalogs:users-context";
        if (source.endsWith("/sdk-local")) return "\0catalogs:@/lib/sdk-local";
        if (source.endsWith("/customers.service"))
          return "\0catalogs:@/lib/services/customers.service";
        if (source.endsWith("/telephony-finish.client"))
          return "\0catalogs:@/lib/sdk-local/telephony-finish.client";
        if (source.endsWith("/crm-proposals.client"))
          return "\0catalogs:@/lib/sdk-local/crm-proposals.client";
        if (source.endsWith("/crm-user-settings.service"))
          return "\0catalogs:@/lib/services/crm-user-settings.service";
        if (source.endsWith("/users.service"))
          return "\0catalogs:@/lib/services/users.service";
        if (source.endsWith("/parameter-settings.service"))
          return "\0catalogs:@/lib/services/parameter-settings.service";
        if (source.endsWith("/crm-users.service"))
          return "\0catalogs:@/lib/services/crm-users.service";
        if (source.endsWith("/files.service")) return "\0catalogs:@/lib/services/files.service";
      },
      load(id) {
        if (id.startsWith("\0catalogs:")) return stubs[id.slice("\0catalogs:".length)];
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 4195,
    strictPort: true,
    hmr: false,
    fs: { allow: [fileURLToPath(new URL("../../../", import.meta.url))] },
  },
});
await server.listen();
