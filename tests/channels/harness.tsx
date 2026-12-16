import { PilotDesignProvider } from "../../src/lib/ui-system/provider";
import { createRoot } from "react-dom/client";
import { useState, type ReactNode } from "react";
import { createTheme, ThemeProvider, Modal } from "@mui/material";
import axios from "axios";
import ChannelSessionPanel from "../../src/app/(private)/[instance]/(cruds)/channels/session-panel";
import WhatsAppCallPanel from "../../src/app/(private)/[instance]/(main)/(chat)/whatsapp-call-panel";
import { WhatsAppIncomingCallsProvider } from "../../src/lib/whatsapp-calling/incoming-calls";
import { AppContext } from "./doubles";
import "../monitor/harness.css";

const api = axios.create();

function Harness() {
  const [modal, setModal] = useState<ReactNode>(null);
  return (
    <ThemeProvider theme={createTheme()}>
      <PilotDesignProvider>
        <AppContext.Provider value={{ openModal: setModal, closeModal: () => setModal(null) }}>
          {new URLSearchParams(location.search).has("global-calls") ? (
            <WhatsAppIncomingCallsProvider><h1>Outra tela do CRM</h1></WhatsAppIncomingCallsProvider>
          ) : new URLSearchParams(location.search).has("calls")
            ? <WhatsAppCallPanel api={api} token="test-token" chatId={4} name="Contato de teste" />
            : <ChannelSessionPanel />}
          <Modal
            open={!!modal}
            onClose={() => setModal(null)}
            style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <div>{modal}</div>
          </Modal>
        </AppContext.Provider>
      </PilotDesignProvider>
    </ThemeProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
