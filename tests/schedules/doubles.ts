import { createContext, useContext } from "react";
import WhatsappClient from "../../src/lib/sdk-local/whatsapp.client";
export const AuthContext = createContext({
  instance: "suprimaxxi",
  token: "test-token",
  user: { CODIGO: 1, NIVEL: "AMBOS", VISUALIZA_COMPRAS: "SIM" },
});
export const useAuthContext = () => useContext(AuthContext);
const api = new WhatsappClient("http://127.0.0.1:4193");
export const WhatsappContext = createContext({
  wppApi: { current: api },
  parameters: {},
  chats: new URLSearchParams(location.search).has("active-chat") ? [{
    id: 57, contactId: 71, instance: "suprimaxxi", isFinished: false, userId: 1, sectorId: 1,
  }] : [],
  openChat: ({ id }: { id: number }) => { window.schedulesHarness.openedChat = id; },
  startChatByContactId: api.startChatByContactId.bind(api),
});
export const useWhatsappContext = () => useContext(WhatsappContext);
