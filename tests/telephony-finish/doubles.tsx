import { createContext, useContext } from "react";
export const AuthContext = createContext({
  token: "fixture-token",
  instance: "fixture",
  user: { CODIGO: 7, NIVEL: location.search.includes("whatsapp") ? "ADMIN" : "ATIVO" },
});
export const AppContext = createContext({
  closeModal() {
    document.body.dataset.closed = "true";
  },
});
export const useAuthContext = () => useContext(AuthContext);
export const useAppContext = () => useContext(AppContext);
const whatsapp = { parameters: {}, wppApi: { current: { getResults: async () => [] } } };
export const useWhatsappContext = () => whatsapp;
export const WhatsappContext = createContext({
  currentChat: { chatType: "wpp", id: 42, userId: 8, contact: { customerId: 3 } },
  wppApi: { current: { getResults: async () => [
    { id: 2, name: "Agendar retorno", COD_ACAO: 2, FIDELIZARCOTACAO: "SIM" },
  ] } },
  finishChat: async (_id: number, _resultId: number, value: Date) => {
    document.body.dataset.instant = value.toISOString();
    if (location.search.includes("lost"))
      throw { response: { status: 409, data: { code: "CHAT_FINISHED_SCHEDULE_UNCONFIRMED" } } };
  },
});
export const customersService = {
  setAuth() {},
  scheduleWindow: async (input: { scheduledAt: string; customerId: number; operatorId: number; scheduleId: number }) => {
    const blocked = input.scheduledAt.endsWith("T09:00:00") && input.customerId === 3 &&
      input.operatorId === 8 && (input.scheduleId === 41 || input.scheduleId === undefined);
    return { enabled: true, allowed: !blocked, reason: blocked ? "CUSTOMER_HOURS" : null,
      customerAt: blocked ? "2026-11-14T08:00:00" : "2026-11-16T09:30:00",
      nextAt: blocked ? "2026-11-16T10:30:00" : null, nextCustomerAt: "2026-11-16T09:30:00" };
  },
  scheduleAvailability: async () => ({
    periods: [{ start: "08:00", end: "18:00" }],
    appointments: [],
    dailyLimit: 0,
    blockDailyLimit: false,
  }),
  getCallSatisfaction: async () => ({ required: false, questions: [] }),
};
