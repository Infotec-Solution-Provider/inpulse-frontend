import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { PilotDesignProvider } from "../../src/lib/ui-system";
import theme from "../../src/lib/themes/light";
import darkTheme from "../../src/lib/themes/dark";
import AdministrationPage from "../../src/lib/components/crm-administration";
import { switchAuth } from "./doubles";
import { navigate } from "../monitor/navigation-doubles";
const instance = new URLSearchParams(window.location.search).get("g24") ?? "tenant-a";
switchAuth(instance, "token-a");
navigate(`/${instance}/crm-administration${window.location.search}`);
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={location.search.includes("dark") ? darkTheme : theme}>
    <CssBaseline />
    <PilotDesignProvider>
      <Box />
      <AdministrationPage />
    </PilotDesignProvider>
  </ThemeProvider>,
);
function Box() {
  return (
    <div>
      <button onClick={() => switchAuth("tenant-b", "token-b")}>Trocar tenant</button>
      <button onClick={() => switchAuth(instance, "token-a", "ATIVO")}>Operador comum</button>
    </div>
  );
}
