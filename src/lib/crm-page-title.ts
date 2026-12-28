import { CRM_CATALOGS, isCrmCatalog } from "@/lib/crm-catalogs-form";
import { CRM_USER_CATALOGS, isCrmUserCatalog } from "@/lib/crm-user-catalogs-form";
import { REPORT_CATALOG } from "@/lib/reports/catalog";

const crmPageTitles: ReadonlyMap<string, string> = new Map([
  ["/", "Área de Atendimento"],
  ["/ai-agents", "Agentes"],
  ["/ai-settings", "Configurações de IA"],
  ["/ai-supervisor", "Assistente"],
  ["/auto-response", "Resposta automática"],
  ["/channels", "Canais"],
  ["/triage", "Bots de atendimento"],
  ["/changelog", "Novidades"],
  ["/contact-requests", "Desativações"],
  ["/repurchase-requests", "Solicitações de recompra"],
  ["/contacts", "Contatos"],
  ["/crm-administration", "Administração"],
  ["/crm-campaigns", "Campanhas"],
  ["/crm-campaigns/new", "Nova campanha"],
  ["/crm-catalogs", "Cadastros auxiliares de clientes"],
  ["/holidays", "Feriados"],
  ["/closed-dates", "Feriados"],
  ["/crm-customers", "Cadastro do cliente"],
  ["/crm-customers/new", "Novo cadastro de cliente"],
  ["/crm-email", "E-mail"],
  ["/crm-exceptions", "Exceções"],
  ["/crm-imports", "Importar Mail List"],
  ["/crm-imports/erp-customers", "Importar clientes do ERP"],
  ["/crm-imports/erp-purchases", "Importar compras do ERP"],
  ["/crm-ordering", "Ordenação"],
  ["/crm-proposals", "Propostas"],
  ["/crm-purchases", "Lançamentos de vendas"],
  ["/crm-results", "Resultados"],
  ["/crm-satisfaction", "Pesquisa da ligação"],
  ["/crm-units", "Campanhas"],
  ["/crm-units/new", "Nova unidade"],
  ["/customer-segments", "Segmentos"],
  ["/customers", "Clientes"],
  ["/funnel", "Pipelines"],
  ["/internal-groups", "Grupos Internos"],
  ["/meta", "Meta"],
  ["/message-flows", "Fluxos de mensagens"],
  ["/monitor", "Monitoria"],
  ["/operational-log", "Log de alterações"],
  ["/parameters", "Parâmetros"],
  ["/ready-messages", "Mensagens prontas"],
  ["/reports", "Central de relatórios"],
  ["/reports/dashboard", "Demonstração do funil de vendas"],
  ["/reports/metrics", "Métricas"],
  ["/reports/metrics/new", "Nova métrica"],
  ["/reports/report-generator", "Consultas SQL"],
  ["/sip-config", "Configuração SIP"],
  ["/sip-config/phone-digit-rules", "Regras de novo dígito"],
  ["/telephony-extensions", "Ramais"],
  ["/tools/mass-messages", "Disparos"],
  ["/user-catalogs", "Cadastros auxiliares de usuários"],
  ["/users", "Usuários"],
  ["/wallets", "Carteiras"],
  ["/whatsapp-senders", "Identificar remetentes"],
  ...REPORT_CATALOG.map(({ href, title }): [string, string] => [href, title]),
]);

export function getCrmPageTitle(pathname: string): string {
  // Next's usePathname excludes the base path. The first segment is the tenant.
  const [, ...segments] = pathname.split("/").filter(Boolean);
  const [section, detail, action] = segments;
  const exactTitle = crmPageTitles.get(`/${segments.join("/")}`);
  if (exactTitle) return exactTitle;

  if (section === "crm-catalogs" && detail && isCrmCatalog(detail)) {
    return CRM_CATALOGS[detail].title;
  }
  if (section === "user-catalogs" && detail && isCrmUserCatalog(detail)) {
    return CRM_USER_CATALOGS[detail].title;
  }
  if (section === "crm-campaigns" && action === "configure") return "Configurar público";
  if (section === "crm-units" && detail) return "Unidade";
  if (section === "funnel" && action === "config") return "Configurar pipeline";
  if (section === "reports" && detail === "dashboards") return "Painel personalizado";
  if (section === "reports" && detail === "generated") return "Relatório personalizado";

  return crmPageTitles.get(`/${section}`) ?? "InPulse";
}
