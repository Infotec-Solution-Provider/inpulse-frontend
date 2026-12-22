import { createRoot } from "react-dom/client";
import { useContext, useMemo, useState, type ReactNode } from "react";
import { Modal } from "@mui/material";
import { ThemeProvider, useThemeContext } from "../../src/app/theme-context";
import { PilotDesignProvider } from "../../src/lib/ui-system";
import MonitorShell from "../../src/lib/ui-system/monitor-shell";
import Header from "../../src/app/(private)/[instance]/header";
import { isMonitorPath } from "../../src/lib/ui-system/navigation";
import { navigate, usePathname } from "./navigation-doubles";
import MonitorPage from "../../src/app/(private)/[instance]/monitor/page";
import MonitorRoute from "../../src/app/(private)/[instance]/monitor/monitor-route";
import MonitorLayout from "../../src/app/(private)/[instance]/monitor/layout";
import MonitorCrmPage from "../../src/app/(private)/[instance]/monitor/customers/page";
import MonitorRepurchasePage from "../../src/app/(private)/[instance]/monitor/customers/repurchase/page";
import MonitorAlmostInactivePage from "../../src/app/(private)/[instance]/monitor/customers/almost-inactive/page";
import MonitorReceptivePage from "../../src/app/(private)/[instance]/monitor/telephony/receptive/page";
import CentralRecordingsPage from "../../src/app/(private)/[instance]/telephony-recordings/page";
import { CentralRecordingAccessProvider } from "../../src/lib/telephony/central-recordings-access";
import { AuthContext, AppContext, WhatsappContext, socket, state } from "./doubles";
import { authSession } from "../../src/lib/auth-session";
import "./harness.css";

function Harness() {
  const [instance, setInstance] = useState("tenant-a");
  const [token, setToken] = useState("test-token");
  const recordingsPilot = new URLSearchParams(location.search).has("recording-central");
  const [role, setRole] = useState(recordingsPilot ? "ATIVO" : "ADMIN");
  const [impersonating, setImpersonating] = useState(false);
  const [userId, setUserId] = useState(1);
  const [reportSales, setReportSales] = useState(
    new URLSearchParams(location.search).has("report-navigation"),
  );
  const whatsapp = useContext(WhatsappContext);
  const [reportsReady, setReportsReady] = useState(whatsapp.loaded);
  const reportContext = useMemo(
    () => ({
      ...whatsapp,
      loaded: reportsReady,
      parameters: {
        ...whatsapp.parameters,
        feature_telephony_recordings_center_access: String(recordingsPilot),
        feature_sales_reports_enabled: String(reportSales),
        ...(new URLSearchParams(location.search).has("monitor-crm") ? { feature_crm_customers_enabled: "true" } : {}),
        feature_reports_advanced_enabled: new URLSearchParams(location.search).has(
          "report-navigation",
        )
          ? "true"
          : "false",
      },
    }),
    [recordingsPilot, reportSales, reportsReady, whatsapp],
  );
  const [modal, setModal] = useState<ReactNode>(null);
  const { setPreference } = useThemeContext();
  const pathname = usePathname();
  authSession.setAccessToken(token);
  Object.assign(window, {
    monitorHarness: {
      switchTenant: (name: string) => {
        setInstance(name);
        setToken(`test-${name}`);
        navigate(`/${name}/monitor`);
      },
      refreshToken: () => setToken("refreshed-token"),
      switchUser: (id: number) => {
        setUserId(id);
        setToken(`test-user-${id}`);
      },
      setRole,
      setReportSales,
      setReportsReady,
      setImpersonating,
      emit: socket.emit,
      listeners: socket.listenerCount,
      actions: () => state.actions.map(({ type, chatId, reason }) => ({ type, chatId, ...(reason ? { reason } : {}) })),
      complete: () => state.actions.at(-1)?.resolve(),
      fail: () => state.actions.at(-1)?.reject(),
      opened: () => state.opened,
      dark: () => {
        setPreference("dark");
      },
      navigate,
    },
  });
  const appModal = (
    <Modal
      open={!!modal}
      onClose={(_event, reason) => {
        if (reason !== "backdropClick") setModal(null);
      }}
      style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <div>{modal}</div>
    </Modal>
  );
  const shell = (
    <MonitorShell>
      {pathname.endsWith("/telephony-recordings") ? (
        <PilotDesignProvider><CentralRecordingsPage /></PilotDesignProvider>
      ) : isMonitorPath(pathname) ? (
        <PilotDesignProvider>
          <MonitorLayout>
            {pathname.endsWith("/monitor/conversations") ? <MonitorRoute channel="conversations" /> :
              pathname.endsWith("/monitor/telephony") ? <MonitorRoute channel="telephony" /> :
              pathname.endsWith("/monitor/telephony/receptive") ? <MonitorReceptivePage /> :
              pathname.endsWith("/monitor/customers/repurchase") ? <MonitorRepurchasePage /> :
              pathname.endsWith("/monitor/customers/almost-inactive") ? <MonitorAlmostInactivePage /> :
              pathname.endsWith("/monitor/customers") ? <MonitorCrmPage /> : <MonitorPage />}
          </MonitorLayout>
          {appModal}
        </PilotDesignProvider>
      ) : (
        <div aria-label="Conteúdo legado" data-pathname={pathname} style={{ padding: 24 }}>
          Página demonstrativa no layout anterior.{appModal}
        </div>
      )}
    </MonitorShell>
  );
  return (
    <AuthContext.Provider
      value={{
        instance,
        token,
        impersonating,
        user: { CODIGO: userId, NOME: "Supervisor", NIVEL: role } as never,
        signOut: () => {
          setToken("");
          setModal(null);
        },
      }}
    >
      <WhatsappContext.Provider value={reportContext}>
        <AppContext.Provider
          value={{ modal, openModal: setModal, closeModal: () => setModal(null) }}
        >
          {recordingsPilot ? <CentralRecordingAccessProvider>{shell}</CentralRecordingAccessProvider> : shell}
        </AppContext.Provider>
      </WhatsappContext.Provider>
    </AuthContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <Harness />
  </ThemeProvider>,
);
