import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { PilotDesignProvider } from "../../src/lib/ui-system";
import light from "../../src/lib/themes/light";
import dark from "../../src/lib/themes/dark";
import CrmImportManagement from "../../src/lib/components/crm-import-management";
import CrmErpImportManagement from "../../src/lib/components/crm-erp-import-management";
import { switchTenant } from "./auth";
const query = new URLSearchParams(location.search);

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={query.has("dark") ? dark : light}>
    <CssBaseline />
    <PilotDesignProvider style={{ minHeight: "100dvh" }}>
      <button onClick={switchTenant}>Trocar tenant</button>
      {query.has("erp") ? (
        <CrmErpImportManagement kind={query.has("purchases") ? "purchases" : "customers"} />
      ) : (
        <CrmImportManagement />
      )}
    </PilotDesignProvider>
  </ThemeProvider>,
);
