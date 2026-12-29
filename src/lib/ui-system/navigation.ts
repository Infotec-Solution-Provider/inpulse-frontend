import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { isUserMonitorEnabled } from "@/lib/user-monitor-config";
import { canAccessInternalGroups, isExternalOperator } from "@/lib/permissions/operator-access";
import { canAccessCallOrder } from "@/lib/reports/call-order-access";
import { UserRole } from "@/lib/sdk-local";
import { canAccessFeaturePath } from "@/lib/module-feature-access";
import { centralRecordingPath } from "@/lib/telephony/central-recordings-api";

export interface NavigationRoute {
  title: string;
  href: string;
}
export type NavigationIcon =
  | "headset"
  | "monitor"
  | "records"
  | "customers"
  | "users"
  | "communication"
  | "settings"
  | "tools"
  | "pipelines"
  | "ai"
  | "campaign"
  | "reports"
  | "news";
interface NavigationBase {
  id: string;
  title: string;
  icon?: NavigationIcon;
  pending?: boolean;
}
export type NavigationItem = NavigationBase &
  (
    | { kind: "link"; href: string; aliases?: string[]; routes?: never }
    | { kind: "group"; routes: NavigationItem[]; href?: never }
  );

export const crudsRoutes = (
  params: Record<string, string>,
  isAdmin: boolean,
  role: UserRole | null | undefined,
  instance?: string,
  triageDelegated = false,
) => {
  const isExternal = isExternalOperator(role);
  const arr: { title: string; href: string }[] = [];
  if ((isAdmin || triageDelegated) && isFeatureEnabled(params, FEATURE_FLAGS.triage)) {
    arr.push({ title: "Bots de atendimento", href: "/triage" });
  }

  if (!isExternal) {
    arr.push({ title: "Clientes", href: "/customers" });
  }

  if (isAdmin) {
    arr.push({ title: "Clientes · Cadastros auxiliares", href: "/crm-catalogs" });
    arr.push({ title: "Clientes · Segmentos", href: "/customer-segments" });
    arr.push({ title: "Clientes · Administração", href: "/crm-administration" });
    arr.push({ title: "Parâmetros", href: "/parameters" });
    arr.push({ title: "Feriados", href: "/holidays" });
    arr.push({ title: "Usuários", href: "/users" });
    if (instance && userGoalsEnabled(instance)) arr.push({ title: "Usuários · Metas", href: "/users/goals" });
    arr.push({ title: "Carteiras", href: "/wallets" });
    arr.push({ title: "Usuários · Cadastros auxiliares", href: "/user-catalogs" });
    arr.push({ title: "Usuários · Lançamentos de vendas", href: "/crm-purchases" });
    if (isFeatureEnabled(params, FEATURE_FLAGS.sipConfig)) {
      arr.push({ title: "Configuração SIP", href: "/sip-config" });
    }
    arr.push({ title: "Mensagens prontas", href: "/ready-messages" });
    arr.push({ title: "Resposta automática", href: "/auto-response" });
    arr.push({ title: "Identificar remetentes", href: "/whatsapp-senders" });
    arr.push({ title: "Desativações", href: "/contact-requests" });
  }

  if (canAccessInternalGroups(params, role)) {
    arr.push({ title: "Grupos Internos", href: "/internal-groups" });
  }

  if (!isExternal && params["disable_contacts_crud"] !== "true") {
    arr.push({ title: "Contatos", href: "/contacts" });
  }

  return arr.filter((route) => canAccessFeaturePath(params, route.href, instance));
};

export const aiRoutes = (params: Record<string, string>) => {
  if (!isFeatureEnabled(params, FEATURE_FLAGS.ai)) {
    return [];
  }

  return [
    ...(isFeatureEnabled(params, FEATURE_FLAGS.aiSupervisor)
      ? [{ title: "Assistente", href: "/ai-supervisor" }]
      : []),
    ...(isFeatureEnabled(params, FEATURE_FLAGS.aiAgents)
      ? [{ title: "Agentes", href: "/ai-agents" }]
      : []),
    ...(isFeatureEnabled(params, FEATURE_FLAGS.aiSettings)
      ? [{ title: "Configurações IA", href: "/ai-settings" }]
      : []),
  ];
};

export const reportsRoutes = (_params: Record<string, string>, _instance: string) => [
  { title: "Central de relatórios", href: "/reports" },
];

export function monitorRoutes(params: Record<string, string>, isAdmin: boolean, recordingsAllowed: boolean, instance: string) {
  return [
    ...(isAdmin ? [
      { id: "monitor-conversations", title: "Conversas", href: "/monitor/conversations" },
      ...(isUserMonitorEnabled(instance) ? [{ id: "monitor-users", title: "Usuários", href: "/monitor/users" }] : []),
      ...(isFeatureEnabled(params, FEATURE_FLAGS.telephonyMonitoring)
        ? [
            { id: "monitor-telephony", title: "Agenda telefônica", href: "/monitor/telephony" },
            { id: "monitor-receptive", title: "Chamadas Receptivas", href: "/monitor/telephony/receptive" },
          ] : []),
      ...(isFeatureEnabled(params, FEATURE_FLAGS.crmCustomers)
        ? [{ id: "monitor-customers", title: "Clientes", href: "/monitor/customers" }] : []),
    ] : []),
    ...(recordingsAllowed ? [{ id: "telephony-recordings", title: "Gravações telefônicas", href: centralRecordingPath }] : []),
  ];
}

/** One permission-aware catalog used by the pilot and legacy navigation. */
export function getNavigationItems(
  parameters: Record<string, string>,
  role: UserRole | null | undefined,
  instance: string,
  triageDelegated = false,
  recordingsAllowed = false,
  repurchase?: { pending: boolean } | null,
): NavigationItem[] {
  const isAdmin = role === UserRole.ADMIN;
  const ai = aiRoutes(parameters);
  const aiSettings = ai.find((route) => route.href === "/ai-settings");
  const aiMenu = ai.filter((route) => route !== aiSettings);
  const link = (id: string, title: string, href: string, aliases?: string[]): NavigationItem => ({
    id,
    title,
    href,
    aliases,
    kind: "link",
  });
  const group = (
    id: string,
    title: string,
    routes: NavigationItem[],
    icon: NavigationIcon = "records",
  ): NavigationItem => ({ id, title, routes, icon, kind: "group" });
  const items: NavigationItem[] = [
    { ...link("attendance", "Área de Atendimento", "/"), icon: "headset" },
  ];
  const goals = userGoalsEnabled(instance);
  if (role && !isExternalOperator(role) && goals)
    items.push({ ...link("my-goals", "Minhas metas", "/my-goals"), icon: "reports" });
  const monitor = monitorRoutes(parameters, isAdmin, recordingsAllowed, instance)
    .map(({ id, title, href }) => link(id, title, href));
  if (repurchase && role && !isExternalOperator(role)) {
    monitor.push({
      ...link("repurchase-requests", "Solicitações de recompra", "/repurchase-requests"),
      pending: repurchase.pending,
    });
  }
  if (monitor.length) items.push(group("monitor", "Monitoria", monitor, "monitor"));
  if (!isExternalOperator(role)) {
    items.push(
      group(
        "customers",
        "Clientes",
        [
          link("customers-register", "Cadastro", "/customers", ["/crm-customers"]),
          ...(isAdmin
            ? [
                link("customer-groups", "Grupos", "/crm-catalogs/customer-groups"),
                link("crm-administration", "Administração", "/crm-administration"),
                link("operational-log", "Log de alterações", "/operational-log"),
                link("segments", "Segmentos", "/customer-segments"),
                link("positions", "Cargos", "/crm-catalogs/positions"),
                link("origins", "Origens", "/crm-catalogs/origins"),
                link("brands", "Marcas", "/crm-catalogs/brands"),
              ]
            : []),
        ],
        "customers",
      ),
    );
  }
  if (isAdmin) {
    items.push(
      group(
        "users",
        "Usuários",
        [
          link("users-register", "Cadastro", "/users"),
          ...(goals ? [link("user-goals", "Metas", "/users/goals")] : []),
          link("wallets", "Carteiras", "/wallets"),
          link("user-groups", "Grupos", "/user-catalogs/user-groups"),
          link("shifts", "Expedientes", "/user-catalogs/shifts"),
          link("pauses", "Motivos de pausa", "/user-catalogs/pause-reasons"),
          group("sales", "Vendas", [
            link("purchases", "Lançamentos", "/crm-purchases"),
            link("proposals", "Propostas", "/crm-proposals"),
            link("sales-types", "Catálogo de vendas", "/user-catalogs/sales-types"),
          ]),
        ],
        "users",
      ),
    );
    items.push(
      group(
        "campaigns",
        "Campanhas",
        [
          link("units", "Gerenciar", "/crm-units", ["/crm-campaigns"]),
          link("results", "Resultados", "/crm-results"),
          link("ordering", "Ordenação", "/crm-ordering"),
          group("exceptions", "Exceções", [
            link("exception-cities", "Cidades", "/crm-exceptions?kind=cities"),
            link("exception-customers", "Clientes", "/crm-exceptions?kind=customers"),
            link("exception-states", "Estados", "/crm-exceptions?kind=states"),
            link("exception-segments", "Segmentos", "/crm-exceptions?kind=segments"),
          ]),
        ],
        "campaign",
      ),
    );
    items.push(
      group("general", "Outros", [
        link("holidays", "Feriados", "/holidays", ["/closed-dates"]),
        link("states", "Estados", "/crm-catalogs/states"),
        link("phone-areas", "Áreas telefônicas e DDD", "/crm-catalogs/phone-areas"),
        link("medias", "Mídias", "/crm-catalogs/medias"),
        link("satisfaction", "Pesquisa da ligação", "/crm-satisfaction"),
      ]),
    );
  }
  const communication: NavigationItem[] = [];
  if ((isAdmin || triageDelegated) && isFeatureEnabled(parameters, FEATURE_FLAGS.triage)) {
    communication.push(link("triage", "Bots de atendimento", "/triage"));
  }
  if (!isExternalOperator(role))
    communication.push(
      group("crm-email", "Email", [
        link("crm-email-send", "Enviar", "/crm-email"),
        link("crm-email-tracking", "Acompanhar", "/crm-email?tab=tracking"),
        link("crm-email-templates", "Modelos", "/crm-email?tab=templates"),
        link("crm-email-accounts", "Contas", "/crm-email?tab=accounts"),
        ...(isAdmin ? [link("crm-email-importer", "Importador", "/crm-email?tab=importer")] : []),
      ]),
    );
  const contacts: NavigationItem[] = [];
  if (!isExternalOperator(role) && parameters.disable_contacts_crud !== "true")
    contacts.push(link("contacts", "Cadastro", "/contacts"));
  if (isAdmin) contacts.push(link("contact-requests", "Desativações", "/contact-requests"));
  if (contacts.length) communication.push(group("communication-contacts", "Contatos", contacts));
  const internalGroups: NavigationItem[] = [];
  if (canAccessInternalGroups(parameters, role))
    internalGroups.push(link("internal-groups", "Cadastro", "/internal-groups"));
  if (isAdmin) internalGroups.push(link("senders", "Identificar Remetentes", "/whatsapp-senders"));
  if (internalGroups.length)
    communication.push(group("communication-internal-groups", "Grupos Internos", internalGroups));
  if (isAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.whatsappSessionMonitoring)) {
    communication.push(link("channels", "Canais", "/channels"));
  }
  if (isAdmin)
    communication.push(
      link("ready-messages", "Mensagens prontas", "/ready-messages"),
      link("auto-response", "Resposta automática", "/auto-response"),
    );
  if (isAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.metaManagement)) {
    communication.push(link("meta", "Meta", "/meta"));
  }
  if (isAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.messageFlowEditor)) {
    communication.push(link("message-flows", "Fluxos de mensagens", "/message-flows"));
  }
  if (communication.length)
    items.push(group("communication", "Comunicação", communication, "communication"));
  if (isAdmin)
    items.push(
      group(
        "settings",
        "Configurações",
        [
          link("parameters", "Parâmetros", "/parameters"),
          ...(aiSettings ? [link("ai-settings", aiSettings.title, aiSettings.href)] : []),
          ...(isFeatureEnabled(parameters, FEATURE_FLAGS.sipConfig)
            ? [link("sip-config", "Configuração SIP", "/sip-config")]
            : []),
        ],
        "settings",
      ),
    );
  if (isAdmin && !isExternalOperator(role) && isFeatureEnabled(parameters, FEATURE_FLAGS.funnels)) {
    items.push({ ...link("pipelines", "Pipelines", "/funnel"), icon: "pipelines" });
  }
  if (isAdmin && aiMenu.length)
    items.push(
      group(
        "ai",
        "IA",
        aiMenu.map((route) => link(route.href.slice(1), route.title, route.href)),
        "ai",
      ),
    );
  if (isAdmin) {
    items.push(
      group(
        "tools",
        "Ferramentas",
        [
          group("imports", "Importar", [
            link("crm-imports", "Mail List", "/crm-imports"),
            link("crm-erp-customers", "Clientes do ERP", "/crm-imports/erp-customers"),
            link("crm-erp-purchases", "Compras do ERP", "/crm-imports/erp-purchases"),
          ]),
          ...(isFeatureEnabled(parameters, FEATURE_FLAGS.massMessages)
            ? [link("mass-messages", "Disparos", "/tools/mass-messages")]
            : []),
        ],
        "tools",
      ),
    );
  }
  if (isAdmin || (role && !isExternalOperator(role) && canAccessCallOrder(instance))) {
    items.push({ ...link("reports", "Relatórios", "/reports"), icon: "reports" });
  }
  if (isAdmin) {
    items.push({ ...link("news", "Novidades", "/changelog"), icon: "news" });
  }
  const visible = (nodes: NavigationItem[]): NavigationItem[] =>
    nodes.flatMap<NavigationItem>((item) => {
      if (item.kind === "link")
        return canAccessFeaturePath(parameters, item.href, instance) ? [item] : [];
      const routes = visible(item.routes);
      return routes.length ? [{ ...item, routes }] : [];
    });
  return visible(items);
}

export function navigationLeaves(
  items: NavigationItem[],
): Extract<NavigationItem, { kind: "link" }>[] {
  return items.flatMap((item) => (item.kind === "link" ? [item] : navigationLeaves(item.routes)));
}

export function navigationGroupTrail(items: NavigationItem[], ids: string[]) {
  type Group = Extract<NavigationItem, { kind: "group" }>;
  const groups: Group[] = [];
  let level = items;
  for (const id of ids) {
    const group = level.find((item): item is Group => item.id === id && item.kind === "group");
    if (!group) break;
    groups.push(group);
    level = group.routes;
  }
  return groups;
}

/** Most specific matching leaf wins; query-specific destinations remain distinct. */
export function activeNavigationPath(
  items: NavigationItem[],
  pathname: string,
  instance: string,
  search = "",
): NavigationItem[] {
  let best: NavigationItem[] = [],
    bestScore = -1;
  const actualQuery = new URLSearchParams(search);
  const visit = (nodes: NavigationItem[], parents: NavigationItem[]) => {
    for (const item of nodes) {
      if (item.kind === "group") {
        visit(item.routes, [...parents, item]);
        continue;
      }
      const [href, query] = item.href.split("?");
      const wanted = new URLSearchParams(query);
      let matchesQuery = true;
      wanted.forEach((value, key) => {
        let actual = actualQuery.get(key);
        if (
          href === "/crm-exceptions" &&
          key === "kind" &&
          !["cities", "customers", "states", "segments"].includes(actual ?? "")
        )
          actual = "cities";
        if (actual !== value) matchesQuery = false;
      });
      if (!matchesQuery) continue;
      for (const candidate of [href, ...(item.aliases ?? [])]) {
        if (!isNavigationRouteActive(pathname, instance, candidate)) continue;
        const score = candidate.length + wanted.size * 1000;
        if (score > bestScore) {
          bestScore = score;
          best = [...parents, item];
        }
      }
    }
  };
  visit(items, []);
  return best;
}

export function isModernCrmPath(pathname: string): boolean {
  const route = pathname.split("?")[0].split("/").filter(Boolean)[1];
  if (!route) return true;
  if (route === "tools" && pathname.split("/").filter(Boolean)[2] === "mass-messages") return true;
  if (route === "reports") return true;
  return [
    "monitor",
    "telephony-recordings",
    "customers",
    "users",
    "crm-customers",
    "crm-imports",
    "crm-administration",
    "operational-log",
    "changelog",
    "crm-satisfaction",
    "customer-segments",
    "crm-catalogs",
    "holidays",
    "closed-dates",
    "user-catalogs",
    "crm-purchases",
    "crm-proposals",
    "crm-campaigns",
    "crm-units",
    "crm-email",
    "crm-results",
    "crm-exceptions",
    "crm-ordering",
    "contacts",
    "internal-groups",
    "ready-messages",
    "auto-response",
    "whatsapp-senders",
    "contact-requests",
    "repurchase-requests",
    "parameters",
    "sip-config",
    "wallets",
    "my-goals",
    "ai-agents",
    "ai-settings",
    "ai-supervisor",
    "channels",
    "triage",
    "meta",
    "message-flows",
    "funnel",
  ].includes(route);
}

export function isMonitorPath(pathname: string): boolean {
  return pathname.split("?")[0].split("/").filter(Boolean)[1] === "monitor";
}

export function isNavigationRouteActive(pathname: string, instance: string, href: string): boolean {
  const current = pathname.split("?")[0].replace(/\/$/, "");
  const route = `/${instance}${href.split("?")[0]}`.replace(/\/$/, "");
  return current === route || (href !== "/" && current.startsWith(`${route}/`));
}

export function sidebarStorageKey(instance: string, userId: number | string): string {
  return `@inpulse/ui/sidebar:v1:${encodeURIComponent(instance)}:${encodeURIComponent(String(userId))}`;
}

export function sidebarExpandedPreference(saved: string | null, viewportWidth: number): boolean {
  if (saved === "expanded") return true;
  if (saved === "compact") return false;
  return viewportWidth >= 1280;
}
