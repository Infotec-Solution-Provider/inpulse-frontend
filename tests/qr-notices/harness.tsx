import { createTheme, Modal, ThemeProvider } from "@mui/material";
import { useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ToastContainer } from "react-toastify";
import AppProvider from "@/app/(private)/[instance]/app-context";
import SocketProvider from "@/app/(private)/[instance]/socket-context";
import LazyNotificationsDropdown from "@/lib/components/lazy-notifications-dropdown";
import { AuthContext } from "./doubles";

const theme = createTheme();

function Harness() {
  const [modal, setModal] = useState<ReactNode>(null);
  const role = new URLSearchParams(window.location.search).has("operator") ? "ATIVO" : "ADMIN";

  return (
    <ThemeProvider theme={theme}>
      <AuthContext.Provider value={{ instance: "fixture", token: "qr-test-token", user: { CODIGO: 1, SETOR: 4, NIVEL: role } }}>
        <AppProvider modal={modal} setModal={setModal}>
          <SocketProvider>
            <LazyNotificationsDropdown />
            <Modal open={!!modal} onClose={() => setModal(null)}>
              <div>{modal}</div>
            </Modal>
            <ToastContainer />
          </SocketProvider>
        </AppProvider>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(<Harness />);
