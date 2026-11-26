import { createContext, type ReactNode } from "react";
import axios from "axios";

export const AuthContext = createContext({ token: "test-token", user: { NIVEL: "ADMIN" } });
export const AppContext = createContext({
  openModal: (_node: ReactNode) => {},
  closeModal: () => {},
});
export const SocketContext = createContext({ socket: { on: () => {}, off: () => {} } });
export const WhatsappContext = createContext({
  wppApi: { current: { setAuth: () => {}, ax: axios.create() } },
  parameters: { feature_whatsapp_session_monitoring_enabled: "true" },
});
