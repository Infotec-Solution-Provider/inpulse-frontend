import { CssBaseline, ThemeProvider } from "@mui/material";
import { createRoot } from "react-dom/client";
import OperationalLogPage from "../../src/app/(private)/[instance]/(cruds)/operational-log/page";
import light from "../../src/lib/themes/light";
import dark from "../../src/lib/themes/dark";
import { PilotDesignProvider } from "../../src/lib/ui-system";
import { switchTenant } from "./doubles";

const params = new URLSearchParams(location.search);
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={params.has("dark") ? dark : light}>
    <CssBaseline />
    <PilotDesignProvider style={{ minHeight: "100dvh" }}>
      <button hidden={!params.has("switch")} type="button" onClick={switchTenant}>Trocar empresa de teste</button>
      <OperationalLogPage />
    </PilotDesignProvider>
  </ThemeProvider>,
);
