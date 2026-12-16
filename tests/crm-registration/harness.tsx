import CustomersPage from "../../src/app/(private)/[instance]/(cruds)/customers/page";
import { PilotDesignProvider } from "../../src/lib/ui-system";
import { createRoot } from "react-dom/client";
import { useState, type ReactNode } from "react";
import AppProvider from "../../src/app/(private)/[instance]/app-context";
import { CssBaseline, Modal, ThemeProvider } from "@mui/material";
import light from "../../src/lib/themes/light";
import dark from "../../src/lib/themes/dark";
import CustomerCrmManagement from "../../src/lib/components/crm-customer-management";
import { AuthContext, switchAuth, useAuthContext } from "./doubles";
const params = new URLSearchParams(location.search);

function Registration() {
  const auth = useAuthContext();
  const [modal, setModal] = useState<ReactNode>(null);
  return (
    <AuthContext.Provider value={auth}>
      {params.has("modal") ? (
        <AppProvider modal={modal} setModal={setModal}>
          <CustomersPage />
          {modal && (
            <Modal open onClose={(_, reason) => { if (reason === "escapeKeyDown") setModal(null); }}>
              <div className="ip-crud-modal-host">{modal}</div>
            </Modal>
          )}
        </AppProvider>
      ) : <CustomerCrmManagement customerId={params.has("new") ? undefined : 41} />}
    </AuthContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={params.has("dark") ? dark : light}>
    <CssBaseline />
    <PilotDesignProvider style={{ height: "100dvh" }}>
      <div style={{ position: "fixed", top: 0, right: 0, zIndex: 9999 }}>
        <button onClick={() => switchAuth("tenant-b", "token-b")}>Trocar tenant</button>
        <button onClick={() => switchAuth("tenant-a", "token-refreshed")}>Renovar sessão</button>
      </div>
      <div style={{ paddingTop: 30 }}>
        <Registration />
      </div>
    </PilotDesignProvider>
  </ThemeProvider>,
);
