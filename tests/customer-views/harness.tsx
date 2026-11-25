import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { CrmPage, PilotDesignProvider } from "@/lib/ui-system";
import light from "@/lib/themes/light";
import NewContactsView from "@/app/(private)/[instance]/(cruds)/customers/_views/new-contacts";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={light}>
    <CssBaseline />
    <PilotDesignProvider style={{ minHeight: "100dvh" }}>
      <CrmPage title="Clientes">
        <NewContactsView instance="tenant-exemplo" active />
      </CrmPage>
    </PilotDesignProvider>
  </ThemeProvider>,
);
