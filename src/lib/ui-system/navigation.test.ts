import { describe, expect, it, vi } from "vitest";
import { availableReports } from "@/lib/reports/catalog";
import { UserRole } from "@/lib/sdk-local";
import {
  getNavigationItems,
  navigationLeaves,
  activeNavigationPath,
  isModernCrmPath,
  isMonitorPath,
  isNavigationRouteActive,
  sidebarExpandedPreference,
  sidebarStorageKey,
} from "./navigation";

const CRM_PARAMETERS: Record<string, string> = Object.fromEntries(
  [
    "crm_customers",
    "crm_users",
    "crm_units_campaigns",
    "crm_sales",
    "crm_imports",
    "crm_email",
    "crm_satisfaction",
    "crm_administration",
    "telephony_monitoring",
    "contact_requests",
    "parameter_settings",
  ].map((name) => [`feature_${name}_enabled`, "true"]),
);

const routes = (role: UserRole, parameters: Record<string, string> = {}, instance = "homolog") => [
  ...navigationLeaves(getNavigationItems(parameters, role, instance)).map((item) => item.href),
  ...availableReports(parameters, role, instance).map((item) => item.href),
];

describe("shared navigation authorization", () => {
  it("retires the state catalog even for administrators with both CRM modules enabled", () => {
    for (const tenant of ["infotec", "suprimaxxi", "new-tenant"]) {
      const admin = routes(UserRole.ADMIN, CRM_PARAMETERS, tenant);
      expect(admin).not.toContain("/crm-catalogs/states");
      expect(admin).toContain("/crm-catalogs/medias");
      expect(admin).toContain("/crm-exceptions?kind=states");
    }
  });
  it("shows the repurchase queue under Monitoria for internal roles and preserves pending requests", () => {
    for (const role of [UserRole.ADMIN, UserRole.ACTIVE, UserRole.BOTH, UserRole.RECEPTIONIST]) {
      expect(routes(role, CRM_PARAMETERS)).not.toContain("/repurchase-requests");
      for (const pending of [false, true]) {
        const items = getNavigationItems(CRM_PARAMETERS, role, "homolog", false, false, { pending });
        expect(navigationLeaves(items).filter(({ href }) => href === "/repurchase-requests")).toHaveLength(1);
        expect(activeNavigationPath(items, "/homolog/repurchase-requests", "homolog"))
          .toEqual([
            expect.objectContaining({ id: "monitor", title: "Monitoria" }),
            expect.objectContaining({ id: "repurchase-requests", title: "Solicitações de recompra", pending }),
          ]);
        if (role !== UserRole.ADMIN) {
          expect(items.find(({ id }) => id === "monitor")).toMatchObject({
            routes: [{ href: "/repurchase-requests" }],
          });
        }
      }
    }
    const external = getNavigationItems(CRM_PARAMETERS, UserRole.EXTERNAL, "homolog", false, false, { pending: true });
    expect(navigationLeaves(external).map(item => item.href)).not.toContain("/repurchase-requests");
    expect(isModernCrmPath("/homolog/repurchase-requests")).toBe(true);
  });
  it("separates agenda and receptive calls with the existing telephony access rules", () => {
    const items = getNavigationItems(CRM_PARAMETERS, UserRole.ADMIN, "homolog");
    expect(activeNavigationPath(items, "/homolog/monitor/telephony", "homolog").map(item => item.title))
      .toEqual(["Monitoria", "Agenda telefônica"]);
    expect(activeNavigationPath(items, "/homolog/monitor/telephony/receptive", "homolog").map(item => item.title))
      .toEqual(["Monitoria", "Chamadas Receptivas"]);
    expect(routes(UserRole.ACTIVE, CRM_PARAMETERS)).not.toContain("/monitor/telephony/receptive");
    expect(routes(UserRole.ADMIN)).not.toContain("/monitor/telephony/receptive");
  });
  it("integrates enabled user goals with the new menus and respects the role and tenant", () => {
    vi.stubEnv("NEXT_PUBLIC_USER_GOALS_TENANTS", "demo");
    try {
      const supervisor = routes(UserRole.ADMIN, CRM_PARAMETERS, "demo");
      expect(supervisor).toEqual(expect.arrayContaining(["/my-goals", "/users/goals"]));
      const operator = routes(UserRole.ACTIVE, CRM_PARAMETERS, "demo");
      expect(operator).toContain("/my-goals");
      expect(operator).not.toContain("/users/goals");
      expect(routes(UserRole.ADMIN, CRM_PARAMETERS, "other")).not.toContain("/my-goals");
      expect(isModernCrmPath("/demo/my-goals")).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("opens only the recording central to a delegated operator inside Monitoria", () => {
    const delegated = getNavigationItems(CRM_PARAMETERS, UserRole.ACTIVE, "infotec", false, true);
    const monitor = delegated.find((item) => item.id === "monitor");
    expect(monitor).toMatchObject({ kind: "group", routes: [{ href: "/telephony-recordings" }] });
    expect(activeNavigationPath(delegated, "/infotec/telephony-recordings", "infotec").map((item) => item.title))
      .toEqual(["Monitoria", "Gravações telefônicas"]);
    expect(routes(UserRole.ACTIVE, CRM_PARAMETERS, "infotec")).not.toContain("/telephony-recordings");
    expect(isModernCrmPath("/infotec/telephony-recordings")).toBe(true);
  });
  it("shows triage in Comunicação only for an enabled administrator or delegated supervisor", () => {
    const flag = { enable_whatsapp_triage: "true" };
    const delegated = getNavigationItems(flag, UserRole.ACTIVE, "homolog", true);
    expect(activeNavigationPath(delegated, "/homolog/triage", "homolog").map(i=>i.title)).toEqual(["Comunicação", "Bots de atendimento"]);
    expect(isModernCrmPath("/homolog/triage")).toBe(true);
    expect(routes(UserRole.ADMIN, flag)).toContain("/triage");
    expect(routes(UserRole.ACTIVE, flag)).not.toContain("/triage");
    expect(routes(UserRole.ADMIN)).not.toContain("/triage");
  });
  it("uses the CRM design shell for the administrator-only changelog", () => {
    expect(isModernCrmPath("/homolog/changelog")).toBe(true);
    expect(routes(UserRole.ADMIN)).toContain("/changelog");
    expect(routes(UserRole.ACTIVE)).not.toContain("/changelog");
  });
  it("offers the operational log to administrators", () => {
    expect(routes(UserRole.ADMIN)).toContain("/operational-log");
    expect(routes(UserRole.EXTERNAL)).not.toContain("/operational-log");
    expect(isModernCrmPath("/homolog/operational-log")).toBe(true);
  });
  it.each([
    ["meta", "feature_meta_management_enabled"],
    ["message-flows", "feature_message_flow_editor_enabled"],
  ])("places %s under Comunicação for administrators when enabled", (id, flag) => {
    const parameters = { ...CRM_PARAMETERS, [flag]: "true" };
    const items = getNavigationItems(parameters, UserRole.ADMIN, "suprimaxxi");
    const target = "/" + id;
    expect(items.some((item) => item.id === id)).toBe(false);
    expect(navigationLeaves(items).filter(({ href }) => href === target)).toHaveLength(1);
    expect(activeNavigationPath(items, "/suprimaxxi" + target, "suprimaxxi").map((item) => item.id))
      .toEqual(["communication", id]);
    expect(routes(UserRole.ACTIVE, parameters, "suprimaxxi")).not.toContain(target);
    expect(routes(UserRole.ADMIN, CRM_PARAMETERS, "suprimaxxi")).not.toContain(target);
    expect(isModernCrmPath("/suprimaxxi" + target)).toBe(true);
  });
  it("does not expose administration or internal groups to external operators", () => {
    expect(
      routes(UserRole.EXTERNAL, {
        feature_ai_enabled: "true",
        feature_ai_agents_enabled: "true",
        feature_funnels_enabled: "true",
      }),
    ).toEqual(["/"]);
  });
  it("preserves administrator destinations and gates optional functionality", () => {
    const base = routes(UserRole.ADMIN);
    expect(base).toEqual(
      expect.arrayContaining(["/monitor/conversations", "/customers", "/users", "/reports", "/changelog"]),
    );
    for (const path of [
      "/parameters",
      "/crm-purchases",
      "/crm-proposals",
      "/crm-imports",
      "/crm-email",
      "/user-catalogs/user-groups",
    ])
      expect(base).not.toContain(path);
    expect(base).not.toContain("/channels");
    expect(base).not.toContain("/sip-config");
    expect(base).not.toContain("/ai-agents");
    const enabled = routes(UserRole.ADMIN, {
      feature_whatsapp_session_monitoring_enabled: "true",
      feature_sip_config_enabled: "true",
      feature_ai_enabled: "true",
      feature_ai_agents_enabled: "true",
    });
    expect(enabled).toEqual(expect.arrayContaining(["/channels", "/sip-config", "/ai-agents"]));
  });
  it("preserves tenant-specific reports and parameter restrictions", () => {
    const visible = routes(
      UserRole.ADMIN,
      { disable_contacts_crud: "true", disable_internal_groups: "true" },
      "exatron",
    );
    expect(visible).toContain("/reports/satisfaction");
    expect(visible).not.toContain("/contacts");
    expect(visible).not.toContain("/internal-groups");
  });
  it("preserves existing goals destinations and their feature and role gates alongside CRM", () => {
    const enabled = routes(UserRole.ADMIN, {
      ...CRM_PARAMETERS,
      feature_reports_advanced_enabled: "true",
    });
    expect(enabled).toEqual(
      expect.arrayContaining([
        "/reports/goals-dashboard",
        "/reports/team-goals",
        "/user-catalogs/user-groups",
        "/crm-units",
      ]),
    );
    expect(routes(UserRole.ADMIN)).not.toContain("/reports/goals-dashboard");
    expect(routes(UserRole.ACTIVE, { feature_reports_advanced_enabled: "true" })).not.toContain(
      "/reports/team-goals",
    );
    expect(enabled.some((path) => /operadores_meta|crm-goals/.test(path))).toBe(false);
  });
});

describe("pilot route and scoped navigation preferences", () => {
  it("matches the monitor route segment without changing similar legacy paths", () => {
    expect(isMonitorPath("/homolog/monitor")).toBe(true);
    expect(isMonitorPath("/homolog/monitor/internal-chats")).toBe(true);
    expect(isMonitorPath("/homolog/monitoring")).toBe(false);
    expect(isMonitorPath("/homolog/customers?next=/monitor")).toBe(false);
  });
  it("marks root links only at tenant root and respects route boundaries", () => {
    expect(isNavigationRouteActive("/homolog/monitor", "homolog", "/")).toBe(false);
    expect(isNavigationRouteActive("/homolog/monitor/details", "homolog", "/monitor")).toBe(true);
    expect(isNavigationRouteActive("/homolog/monitoring", "homolog", "/monitor")).toBe(false);
  });
  it("keeps preferences isolated by user and tenant and honors explicit compact mode", () => {
    expect(sidebarStorageKey("tenant:a", 12)).not.toBe(sidebarStorageKey("tenant", "a:12"));
    expect(sidebarStorageKey("a", 12)).not.toBe(sidebarStorageKey("b", 12));
    expect(sidebarStorageKey("a", 12)).not.toBe(sidebarStorageKey("a", 13));
    expect(sidebarExpandedPreference(null, 1279)).toBe(false);
    expect(sidebarExpandedPreference(null, 1280)).toBe(true);
    expect(sidebarExpandedPreference("compact", 1440)).toBe(false);
    expect(sidebarExpandedPreference("expanded", 1024)).toBe(true);
  });
});

describe("hierarchical application navigation", () => {
  const tree = getNavigationItems(CRM_PARAMETERS, UserRole.ADMIN, "homolog");
  it("groups tools, channels and AI settings under their new sections", () => {
    const parameters = {
      ...CRM_PARAMETERS,
      feature_mass_messages_enabled: "true",
      feature_whatsapp_session_monitoring_enabled: "true",
      feature_ai_enabled: "true",
      feature_ai_settings_enabled: "true",
      feature_ai_agents_enabled: "true",
    };
    const items = getNavigationItems(parameters, UserRole.ADMIN, "homolog");
    for (const [href, trail] of [
      ["/crm-imports", ["Ferramentas", "Importar", "Mail List"]],
      ["/crm-imports/erp-customers", ["Ferramentas", "Importar", "Clientes do ERP"]],
      ["/crm-imports/erp-purchases", ["Ferramentas", "Importar", "Compras do ERP"]],
      ["/tools/mass-messages", ["Ferramentas", "Disparos"]],
      ["/channels", ["Comunicação", "Canais"]],
      ["/ai-settings", ["Configurações", "Configurações IA"]],
      ["/ai-agents", ["IA", "Agentes"]],
    ] as const) {
      expect(
        activeNavigationPath(items, "/homolog" + href, "homolog").map(({ title }) => title),
      ).toEqual(trail);
      expect(navigationLeaves(items).filter((item) => item.href === href)).toHaveLength(1);
      expect(routes(UserRole.ACTIVE, parameters)).not.toContain(href);
    }
  });
  it("omits empty sections when optional destinations are disabled", () => {
    const admin = (parameters: Record<string, string>) =>
      getNavigationItems(parameters, UserRole.ADMIN, "homolog");
    const dispatchOnly = admin({ feature_mass_messages_enabled: "true" });
    expect(dispatchOnly.find(({ id }) => id === "tools")?.routes?.map(({ id }) => id)).toEqual([
      "mass-messages",
    ]);
    expect(admin({}).some(({ id }) => id === "tools")).toBe(false);
    const settingsOnly = admin({ feature_ai_enabled: "true", feature_ai_settings_enabled: "true" });
    expect(settingsOnly.find(({ id }) => id === "settings")?.routes?.map(({ id }) => id)).toEqual([
      "ai-settings",
    ]);
    expect(settingsOnly.some(({ id }) => id === "ai")).toBe(false);
    expect(routes(UserRole.ADMIN, { feature_ai_settings_enabled: "true" })).not.toContain(
      "/ai-settings",
    );
  });
  it("uses unique stable identities, expandable groups and direct catalog destinations", () => {
    const ids: string[] = [];
    const inspect = (nodes: typeof tree) =>
      nodes.forEach((node) => {
        ids.push(node.id);
        if (node.kind === "group") {
          expect(node.href).toBeUndefined();
          expect(node.routes.length).toBeGreaterThan(0);
          inspect(node.routes);
        }
      });
    inspect(tree);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["customers", "users"]) {
      const group = tree.find((item) => item.id === id)!;
      expect(group.routes?.[0].title).toBe("Cadastro");
    }
    expect(navigationLeaves(tree).map((item) => item.href)).not.toContain("/crm-catalogs");
    expect(navigationLeaves(tree).map((item) => item.href)).not.toContain("/user-catalogs");
  });
  it("opens the exact ancestor chain for sales and customer detail aliases", () => {
    expect(
      activeNavigationPath(tree, "/homolog/user-catalogs/sales-types", "homolog").map(
        (item) => item.id,
      ),
    ).toEqual(["users", "sales", "sales-types"]);
    expect(
      activeNavigationPath(tree, "/homolog/crm-customers/42", "homolog").map((item) => item.id),
    ).toEqual(["customers", "customers-register"]);
  });
  it("selects one exception, including missing and invalid kind, without selecting all tabs", () => {
    for (const [query, leaf] of [
      ["kind=states", "exception-states"],
      ["kind=customers", "exception-customers"],
      ["", "exception-cities"],
      ["kind=invalid", "exception-cities"],
    ]) {
      expect(
        activeNavigationPath(tree, "/homolog/crm-exceptions", "homolog", query).map(
          (item) => item.id,
        ),
      ).toEqual(["campaigns", "exceptions", leaf]);
    }
  });
  it("keeps report deep links in the central navigation entry and respects visual scope", () => {
    expect(
      activeNavigationPath(
        getNavigationItems({}, UserRole.ADMIN, "exatron"),
        "/exatron/reports/dashboard",
        "exatron",
        "report=satisfactionSurvey",
      ).at(-1)?.title,
    ).toBe("Relatórios");
    expect(isModernCrmPath("/homolog/reports")).toBe(true);
    expect(isModernCrmPath("/homolog/reports/messages-per-operator")).toBe(true);
    expect(isModernCrmPath("/homolog/reports/sales")).toBe(true);
    expect(isModernCrmPath("/homolog/crm-customers/12")).toBe(true);
    expect(isModernCrmPath("/homolog/customers-old")).toBe(false);
    expect(isModernCrmPath("/homolog/reports/dashboard")).toBe(true);
  });
  it("selects the email section and keeps importer restricted to administrators", () => {
    for (const [query, title] of [
      ["", "Enviar"],
      ["tab=tracking", "Acompanhar"],
      ["tab=templates", "Modelos"],
      ["tab=accounts", "Contas"],
      ["tab=importer", "Importador"],
      ["tab=invalid", "Enviar"],
    ]) {
      expect(
        activeNavigationPath(tree, "/homolog/crm-email", "homolog", query).map(
          (item) => item.title,
        ),
      ).toEqual(["Comunicação", "Email", title]);
    }
    expect(routes(UserRole.ACTIVE, CRM_PARAMETERS)).toContain("/crm-email?tab=accounts");
    expect(routes(UserRole.ACTIVE, CRM_PARAMETERS)).toContain("/crm-email?tab=templates");
    expect(routes(UserRole.ACTIVE)).not.toContain("/crm-email?tab=importer");
  });
});

describe("integrated CRM lanes", () => {
  it("uses one management entry for both campaign views and their details", () => {
    const tree = getNavigationItems(CRM_PARAMETERS, UserRole.ADMIN, "homolog");
    const leaves = navigationLeaves(tree);
    const management = leaves.filter(
      (item) => item.href === "/crm-units" || item.href === "/crm-campaigns",
    );
    expect(management).toHaveLength(1);
    expect(management[0]).toMatchObject({
      id: "units",
      title: "Gerenciar",
      href: "/crm-units",
      aliases: ["/crm-campaigns"],
    });
    for (const path of [
      "/crm-units",
      "/crm-units/2",
      "/crm-units/new",
      "/crm-campaigns",
      "/crm-campaigns/9",
      "/crm-campaigns/9/configure",
      "/crm-campaigns/new",
    ]) {
      expect(
        activeNavigationPath(tree, "/homolog" + path, "homolog").map((item) => item.id),
      ).toEqual(["campaigns", "units"]);
    }
    expect(activeNavigationPath(tree, "/homolog/crm-campaigns-old", "homolog")).toEqual([]);
    expect(activeNavigationPath(tree, "/homolog/crm-ordering", "homolog").at(-1)?.id).not.toBe(
      "units",
    );
  });
  const paths = [
    "/crm-units",
    "/crm-catalogs/phone-areas",
    "/crm-email",
    "/crm-imports",
    "/crm-imports/erp-customers",
    "/crm-imports/erp-purchases",
    "/crm-proposals",
    "/crm-satisfaction",
    "/crm-administration",
    "/reports/sales",
  ];
  it("retains every administrative destination and modern layout after all merges", () => {
    const admin = routes(UserRole.ADMIN, {
      ...CRM_PARAMETERS,
      feature_sales_reports_enabled: "true",
    });
    for (const path of paths) {
      expect(admin).toContain(path);
      if (!path.startsWith("/reports/")) expect(isModernCrmPath(`/homolog${path}`)).toBe(true);
    }
    expect(new Set(admin).size).toBe(admin.length);
  });
  it("does not expose administrative mutations to common or external operators", () => {
    for (const role of [UserRole.ACTIVE, UserRole.EXTERNAL]) {
      const available = routes(role, CRM_PARAMETERS);
      for (const path of paths.filter((p) => p !== "/crm-email" && !p.startsWith("/reports/")))
        expect(available).not.toContain(path);
    }
  });
});
