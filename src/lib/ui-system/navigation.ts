import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { canAccessInternalGroups, isExternalOperator } from "@/lib/permissions/operator-access";
import { UserRole } from "@/lib/sdk-local";
import { canAccessFeaturePath } from "@/lib/module-feature-access";

export interface NavigationRoute {
  title: string;
  href: string;
}
export type NavigationIcon =
  | "headset"
  | "monitor"
  | "channels"
  | "records"
  | "customers"
  | "users"
  | "communication"
  | "settings"
  | "dispatch"
  | "pipelines"
  | "ai"
  | "campaign"
  | "reports"
  | "news";
interface NavigationBase {
  id: string;
  title: string;
  icon?: NavigationIcon;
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
) => {
  const isExternal = isExternalOperator(role);
  const arr: { title: string; href: string }[] = [];

  if (!isExternal) {
    arr.push({ title: "Clientes", href: "/customers" });
  }

  if (isAdmin) {
    arr.push({ title: "Clientes · Cadastros auxiliares", href: "/crm-catalogs" });
    arr.push({ title: "Clientes · Segmentos", href: "/customer-segments" });
    arr.push({ title: "Clientes · Administração", href: "/crm-administration" });
    arr.push({ title: "Parâmetros", href: "/parameters" });
    arr.push({ title: "Usuários", href: "/users" });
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

  return arr.filter(route => canAccessFeaturePath(params, route.href));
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

export function canSeeReportRoute(href: string, instance: string, login?: string) {
  return href !== "/reports/active-users" ||
    (instance === "nunes" && login?.toLowerCase() === "infotec");
}

export const reportsRoutes = (params: Record<string, string>, instance: string) => {
  const routes = [
    { title: "Relatórios", href: "/reports/dashboard" },
    { title: "Usuários ativos", href: "/reports/active-users" },
  ];
  if (isFeatureEnabled(params, FEATURE_FLAGS.chatExport)) {
    routes.push({ title: "Conversas", href: "/reports/chats" });
  }

  if (isFeatureEnabled(params, FEATURE_FLAGS.reportsAdvanced)) {
    routes.push(
      { title: "Dashboard de Operadores", href: "/reports/operators" },
      { title: "Metas e Indicadores", href: "/reports/goals-dashboard" },
      { title: "Equipe x Metas", href: "/reports/team-goals" },
      { title: "Origem x Qualidade", href: "/reports/lead-origin-quality" },
      { title: "Motivos de Perda", href: "/reports/lost-reasons" },
      { title: "Performance Operadores", href: "/reports/operator-performance" },

      //{ title: "Análise de Mailing", href: "/reports/mailing-analysis" },
      //{ title: "Régua por Carteira (Sintético) + WhatsApp", href: "/reports/regua-carteira-sintetico-whatsapp" },
    );
  }

  if (instance === "exatron") {
    routes.push({
      title: "Pesquisa de Satisfação",
      href: "/reports/dashboard?report=satisfactionSurvey",
    });
  }

  if (isFeatureEnabled(params, FEATURE_FLAGS.salesReports)) {
    routes.push(
      { title: "Dashboard: Vendas", href: "/reports/sales" },
      { title: "Dashboard: WhatsApp", href: "/reports/operator-performance" },
    );
  }

  /*   if (isFeatureEnabled(params, FEATURE_FLAGS.reportsDashboards)) {
    routes.push(
      //{ title: "Gerador de Relatório", href: "/reports/report-generator" },
      //{ title: "Dashboards", href: "/reports/dashboards" },
      //{ title: "Métricas", href: "/reports/metrics" },
    );
  } */

  return routes;
};

/** One permission-aware catalog used by the pilot and legacy navigation. */
export function getNavigationItems(
  parameters: Record<string, string>,
  role: UserRole | null | undefined,
  instance: string,
  login?: string,
): NavigationItem[] {
  const isAdmin = role === UserRole.ADMIN;
  const ai = aiRoutes(parameters);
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
  if (isAdmin) items.push({ ...link("monitor", "Monitoria", "/monitor"), icon: "monitor" });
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
      group("imports", "Importar", [link("crm-imports", "Mail List", "/crm-imports")]),
    );
    items.push(
      group(
        "users",
        "Usuários",
        [
          link("users-register", "Cadastro", "/users"),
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
        link("cities", "Cidades", "/crm-catalogs/cities"),
        link("phone-areas", "Áreas telefônicas e DDD", "/crm-catalogs/phone-areas"),
        link("states", "Estados", "/crm-catalogs/states"),
        link("medias", "Mídias", "/crm-catalogs/medias"),
        link("satisfaction", "Pesquisa da ligação", "/crm-satisfaction"),
      ]),
    );
  }
  const communication: NavigationItem[] = [];
  if (!isExternalOperator(role))
    communication.push(
      group("crm-email", "Email", [
        link("crm-email-send", "Enviar", "/crm-email"),
        link("crm-email-tracking", "Acompanhar", "/crm-email?tab=tracking"),
        link("crm-email-accounts", "Contas", "/crm-email?tab=accounts"),
        ...(isAdmin ? [link("crm-email-importer", "Importador", "/crm-email?tab=importer")] : []),
      ]),
    );
  const contacts: NavigationItem[] = [];
  if (!isExternalOperator(role) && parameters.disable_contacts_crud !== "true")
    contacts.push(link("contacts", "Cadastro", "/contacts"));
  if (isAdmin) contacts.push(link("contact-requests", "Desativações", "/contact-requests"));
  if (contacts.length)
    communication.push(group("communication-contacts", "Contatos", contacts));
  const internalGroups: NavigationItem[] = [];
  if (canAccessInternalGroups(parameters, role))
    internalGroups.push(link("internal-groups", "Cadastro", "/internal-groups"));
  if (isAdmin)
    internalGroups.push(link("senders", "Identificar Remetentes", "/whatsapp-senders"));
  if (internalGroups.length)
    communication.push(group("communication-internal-groups", "Grupos Internos", internalGroups));
  if (isAdmin)
    communication.push(
      link("ready-messages", "Mensagens prontas", "/ready-messages"),
      link("auto-response", "Resposta automática", "/auto-response"),
    );
  if (communication.length)
    items.push(group("communication", "Comunicação", communication, "communication"));
  if (isAdmin)
    items.push(
      group(
        "settings",
        "Configurações",
        [
          link("parameters", "Parâmetros", "/parameters"),
          ...(isFeatureEnabled(parameters, FEATURE_FLAGS.sipConfig)
            ? [link("sip-config", "Configuração SIP", "/sip-config")]
            : []),
        ],
        "settings",
      ),
    );
  if (isAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.whatsappSessionMonitoring)) {
    items.push({ ...link("channels", "Canais WhatsApp", "/channels"), icon: "channels" });
  }
  if (isAdmin && !isExternalOperator(role) && isFeatureEnabled(parameters, FEATURE_FLAGS.funnels)) {
    items.push({ ...link("pipelines", "Pipelines", "/funnel"), icon: "pipelines" });
  }
  if (isAdmin && ai.length)
    items.push(
      group(
        "ai",
        "IA",
        ai.map((route) => link(route.href.slice(1), route.title, route.href)),
        "ai",
      ),
    );
  if (isAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.massMessages)) {
    items.push({ ...link("mass-messages", "Disparos", "/tools/mass-messages"), icon: "dispatch" });
  }
  if (isAdmin) {
    items.push(
      group(
        "reports",
        "Relatórios",
        reportsRoutes(parameters, instance).map((route, index) =>
          link(`report-${index}`, route.title, route.href),
        ),
        "reports",
      ),
    );
    items.push({ ...link("news", "Novidades", "/changelog"), icon: "news" });
  }
  const visible = (nodes: NavigationItem[]): NavigationItem[] => nodes.flatMap<NavigationItem>(item => {
    if (item.kind === "link") {
      return canSeeReportRoute(item.href, instance, login) && canAccessFeaturePath(parameters, item.href)
        ? [item] : [];
    }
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
  if (
    route === "reports" &&
    ["metrics", "dashboards", "report-generator", "generated"].includes(
      pathname.split("/").filter(Boolean)[2],
    )
  )
    return true;
  return [
    "monitor",
    "customers",
    "users",
    "crm-customers",
    "crm-imports",
    "crm-administration",
    "changelog",
    "crm-satisfaction",
    "customer-segments",
    "crm-catalogs",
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
    "parameters",
    "sip-config",
    "wallets",
    "ai-agents",
    "ai-settings",
    "ai-supervisor",
    "channels",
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
