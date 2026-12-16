import { createRoot } from "react-dom/client";
import { useState, type ReactNode } from "react";
import { CssBaseline, Modal, ThemeProvider } from "@mui/material";
import { ToastContainer } from "react-toastify";
import { CrmPage, PilotDesignProvider } from "@/lib/ui-system";
import light from "@/lib/themes/light";
import NewContactsView from "@/app/(private)/[instance]/(cruds)/customers/_views/new-contacts";
import CustomersTable from "@/app/(private)/[instance]/(cruds)/customers/(table)/table";
import CustomersManagementPage from "@/app/(private)/[instance]/(cruds)/customers/page";
import CustomersProvider from "@/app/(private)/[instance]/(cruds)/customers/customers-context";
import AppProvider from "@/app/(private)/[instance]/app-context";

function CustomerList({ customizable }: { customizable: boolean }) {
  const [modal, setModal] = useState<ReactNode>(null);
  return (
    <AppProvider modal={modal} setModal={setModal}>
      <CustomersProvider>
        {new URLSearchParams(location.search).has("createPage") ? <CustomersManagementPage /> : <CustomersTable customizable={customizable} />}
        {modal && (
          <Modal open className="flex items-center justify-center">
            <div className="ip-crud-modal-host">{modal}</div>
          </Modal>
        )}
        <ToastContainer />
      </CustomersProvider>
    </AppProvider>
  );
}

const customerMode = new URLSearchParams(location.search).get("customers");

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={light}>
    <CssBaseline />
    <PilotDesignProvider style={{ minHeight: "100dvh" }}>
      <CrmPage title="Clientes">
        {customerMode
          ? <CustomerList customizable={customerMode === "pilot"} />
          : <NewContactsView instance="tenant-exemplo" active />}
      </CrmPage>
    </PilotDesignProvider>
  </ThemeProvider>,
);
