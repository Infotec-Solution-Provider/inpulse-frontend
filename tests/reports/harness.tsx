import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import { PilotDesignProvider } from "../../src/lib/ui-system/provider";
import { AuthContext } from "./auth-stub";
import type { AuthContextProps } from "../../src/lib/types/auth-context.types";
import { UserRole } from "../../src/lib/sdk-local";
import { availableReports } from "../../src/lib/reports/catalog";
import { useDelphiOperatorHistoryEnabled } from "../../src/lib/reports/operator-history-access";
import { ReportCatalogView } from "../../src/components/reports/ReportCatalog";
import { MessagesPerOperatorReport } from "../../src/components/reports/MessagesPerOperatorReport";
import { AttendanceReport } from "../../src/components/reports/AttendanceReport";
import ChatsReportProvider from "../../src/app/(private)/[instance]/reports/chats/chats-reports-context";
import ChatReportForm from "../../src/app/(private)/[instance]/reports/chats/form";
import ChatsReportList from "../../src/app/(private)/[instance]/reports/chats/list";
import MailingAnalysisPage from "../../src/app/(private)/[instance]/reports/mailing-analysis/page";
import ReguaCarteiraPage from "../../src/app/(private)/[instance]/reports/regua-carteira-sintetico-whatsapp/page";
import PerformanceReport from "../../src/app/(private)/[instance]/reports/_components/performance-report";
import DashboardViewPage from "../../src/app/(private)/[instance]/reports/dashboards/[id]/page";
import GeneratedReportsList from "../../src/app/(private)/[instance]/reports/generated/page";
import GeneratedReportPage from "../../src/app/(private)/[instance]/reports/generated/[reportId]/page";
import CallAbcPage from "../../src/app/(private)/[instance]/reports/call-abc/page";
import ActiveUsersPage from "../../src/app/(private)/[instance]/reports/active-users/page";
import OperatorPausesPage from "../../src/app/(private)/[instance]/reports/operator-pauses/page";
import OperatorLoginsPage from "../../src/app/(private)/[instance]/reports/operator-logins/page";
import MonthlyRulerPage from "../../src/app/(private)/[instance]/reports/monthly-ruler/page";
import CallOrderPage from "../../src/app/(private)/[instance]/reports/call-order/page";
import OperatorConnectionsPage from "../../src/app/(private)/[instance]/reports/operator-connections/page";
import TeamGoalsReport from "../../src/app/(private)/[instance]/reports/team-goals/team-goals-report";
import GoalsDashboardReport from "../../src/app/(private)/[instance]/reports/goals-dashboard/goals-dashboard-report";
import LeadOriginQualityReport from "../../src/app/(private)/[instance]/reports/lead-origin-quality/lead-origin-quality-report";
import LostReasonsPage from "../../src/app/(private)/[instance]/reports/lost-reasons/page";
import FinancialProvider from "../../src/app/(private)/[instance]/reports/sales/financial-context";
import FinancialReport from "../../src/app/(private)/[instance]/reports/sales/financial-report";
import "./styles.css";

const sectors = [
  { id: 8, name: "Pós-vendas" },
  { id: 19, name: "Suporte" },
];

function Harness() {
  const [page, setPage] = useState("central");
  const [instance, setInstance] = useState(() => new URLSearchParams(location.search).has("monthly") ? "suprimaxxi" : "tenant-a");
  const [dark, setDark] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const role = new URLSearchParams(location.search).has("operator") ? UserRole.ACTIVE : UserRole.ADMIN;
  const delphiHistoryEnabled = useDelphiOperatorHistoryEnabled();
  const auth = {
    instance,
    token: instance,
    user: { CODIGO: 1, NIVEL: role, NOME: "Ana" },
  } as AuthContextProps;
  const reports = availableReports(
    {
      feature_reports_advanced_enabled: "true",
      feature_sales_reports_enabled: "true",
      feature_chat_export_enabled: "true",
      feature_reports_dashboards_enabled: "true",
    },
    role,
    instance,
    delphiHistoryEnabled,
  );
  const theme = useMemo(() => createTheme({ palette: { mode: dark ? "dark" : "light" } }), [dark]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthContext.Provider value={auth}>
        <div
          className={dark ? "dark" : ""}
          style={{ height: "100%", display: "flex", flexDirection: "column" }}
        >
          <nav
            aria-label="Controles da validação"
            className="flex flex-wrap gap-3 border-b bg-slate-100 p-3 text-sm text-slate-900"
          >
            <button onClick={() => setPage("central")}>Central</button>
            <button onClick={() => setPage("messages")}>Mensagens</button>
            <button onClick={() => setPage("sales")}>Vendas</button>
            <button onClick={() => setPage("messagesPerContact")}>Por contato</button>
            <button onClick={() => setPage("messagesPerHourDay")}>Por horário</button>
            <button onClick={() => setPage("contactsAwaitingReturn")}>Aguardando retorno</button>
            <button onClick={() => setPage("call-abc")}>Curva ABC</button>
            <button onClick={() => setPage("call-order")}>Ordem de ligações</button>
            {location.search.includes("expanded") && (
              <>
                <button onClick={() => setPage("operator-pauses")}>Ver pausas</button>
                <button onClick={() => setPage("operator-logins")}>Ver histórico Delphi</button>
                <button onClick={() => setPage("monthly-ruler")}>Ver régua mensal</button>
                <button onClick={() => setPage("operator-connections")}>Ver conexões</button>
                <button onClick={() => setPage("active-users")}>Ver usuários ativos</button>
                <button onClick={() => setPage("team-goals")}>Equipe</button>
                <button onClick={() => setPage("goals-dashboard")}>Metas</button>
                <button onClick={() => setPage("lead-origin")}>Origens</button>
                <button onClick={() => setPage("losses")}>Perdas</button>
                <button onClick={() => setPage("mailing")}>Mailing</button>
                <button onClick={() => setPage("chat-export")}>Exportação</button>
                <button onClick={() => setPage("regua")}>Régua</button>
                <button onClick={() => setPage("performance")}>Performance</button>
                <button onClick={() => setPage("dashboard")}>Painel</button>
                <button onClick={() => setPage("custom")}>Personalizado</button>
                <button onClick={() => setPage("custom-list")}>Lista personalizada</button>
              </>
            )}
            <button
              onClick={() =>
                setInstance((current) => (current === "tenant-a" ? "tenant-b" : "tenant-a"))
              }
            >
              Trocar tenant
            </button>
            <button onClick={() => setDark(!dark)}>Alternar tema</button>
          </nav>
          <main style={{ minHeight: 0, flex: 1 }}>
            <PilotDesignProvider style={{ height: "100%", minWidth: 0 }}>
              {page === "central" ? (
                <ReportCatalogView
                  instance={instance}
                  reports={reports}
                  query={query}
                  category={category}
                  onChange={(q, c) => {
                    setQuery(q);
                    setCategory(c);
                  }}
                />
              ) : page === "messages" ? (
                <MessagesPerOperatorReport
                  key={instance}
                  instance={instance}
                  token={instance}
                  scope={`${instance}:1`}
                />
              ) : page === "call-abc" ? (
                <CallAbcPage />
              ) : page === "monthly-ruler" ? (
                <MonthlyRulerPage />
              ) : page === "operator-pauses" ? (
                <OperatorPausesPage />
              ) : page === "operator-logins" ? (
                <OperatorLoginsPage />
              ) : page === "call-order" ? (
                <CallOrderPage />
              ) : page === "operator-connections" ? (
                <OperatorConnectionsPage />
              ) : page === "active-users" ? (
                <ActiveUsersPage />
              ) : page === "chat-export" ? (
                <ChatsReportProvider key={instance}>
                  <ChatReportForm instance={instance} />
                  <ChatsReportList />
                </ChatsReportProvider>
              ) : page === "team-goals" ? (
                <TeamGoalsReport />
              ) : page === "goals-dashboard" ? (
                <GoalsDashboardReport />
              ) : page === "lead-origin" ? (
                <LeadOriginQualityReport />
              ) : page === "losses" ? (
                <LostReasonsPage />
              ) : page === "mailing" ? (
                <MailingAnalysisPage />
              ) : page === "regua" ? (
                <ReguaCarteiraPage />
              ) : page === "performance" ? (
                <PerformanceReport individual />
              ) : page === "dashboard" ? (
                <DashboardViewPage />
              ) : page === "custom" ? (
                <GeneratedReportPage />
              ) : page === "custom-list" ? (
                <GeneratedReportsList />
              ) : page === "messagesPerContact" ||
                page === "messagesPerHourDay" ||
                page === "contactsAwaitingReturn" ? (
                <AttendanceReport
                  key={`${instance}:${page}`}
                  report={page}
                  instance={instance}
                  token={instance}
                  scope={`${instance}:1:${page}`}
                  sectors={sectors}
                />
              ) : (
                <FinancialProvider>
                  <FinancialReport />
                </FinancialProvider>
              )}
            </PilotDesignProvider>
          </main>
        </div>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
