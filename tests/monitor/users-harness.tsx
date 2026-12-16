import { createRoot } from "react-dom/client";
import { AuthContext } from "./doubles";
import { authSession } from "../../src/lib/auth-session";
import MonitorLayout from "../../src/app/(private)/[instance]/monitor/layout";
import UserMonitorPage from "../../src/app/(private)/[instance]/monitor/users/page";
import "./harness.css";

authSession.setAccessToken("test-token");
const root = document.getElementById("root");
if (root) createRoot(root).render(
  <AuthContext.Provider value={{
    instance: "tenant-operators", token: "test-token", impersonating: false,
    user: { CODIGO: 1, NOME: "Supervisor", NIVEL: "ADMIN" } as never,
    signOut: () => undefined,
  }}>
    <MonitorLayout><UserMonitorPage /></MonitorLayout>
  </AuthContext.Provider>,
);
