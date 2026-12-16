import { createContext, useContext, type ReactNode } from "react";
import axios from "axios";

export const AuthContext = createContext({ token: "test-token", user: { NIVEL: new URLSearchParams(location.search).has("operator") ? "ATENDENTE" : "ADMIN" } });
export const AppContext = createContext({
  openModal: (_node: ReactNode) => {},
  closeModal: () => {},
});
export const SocketContext = createContext({ socket: { subscribe: () => () => {} } });
export const WhatsappContext = createContext({
  wppApi: { current: { setAuth: () => {}, ax: axios.create() } },
  parameters: { feature_whatsapp_session_monitoring_enabled: "true" },
});
export const useWhatsappContext = () => useContext(WhatsappContext);
