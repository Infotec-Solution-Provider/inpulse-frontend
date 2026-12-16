import { createContext } from "react";

const scenario = new URLSearchParams(location.search).get("scenario");
export const state = { posts: [] as unknown[], searches: [] as unknown[], customerCreations: [] as unknown[], closed: 0, refreshed: 0, availabilityReads: 0 };
Object.assign(window, { contactFixture: state });
const candidates = [
  { id: 12, name: "Empresa de teste A", cpfCnpj: "12345678000190", erpCode: "A12" },
  { id: 13, name: "Empresa de teste B com nome longo para conferir a apresentação no celular", cpfCnpj: "98765432000190", erpCode: "B13" },
];
const api = { current: { ax: {
  get: async (url: string, config?: { headers?: Record<string, string> }) => {
    if (url === "/api/whatsapp/contacts/merge/availability") {
      state.availabilityReads++;
      if (config?.headers?.["x-crm-instance"] !== "fixture" || config.headers.Authorization !== "Bearer fixture-token") {
        throw new Error("Missing session scope");
      }
      return { data: { data: { enabled: scenario !== "merge-unavailable" } } };
    }
    return { data: { data: { status: scenario === "unavailable" ? "unavailable" : "ready", candidates: scenario === "unavailable" ? [] : candidates, truncated: false } } };
  },
  post: async (url: string, body: unknown, config?: { headers?: Record<string, string> }) => {
    state.posts.push({ url, body });
    await new Promise(resolve => setTimeout(resolve, 100));
    if (url.startsWith("/api/whatsapp/contacts/merge")) {
      if (config?.headers?.["x-crm-instance"] !== "fixture" || config.headers.Authorization !== "Bearer fixture-token") {
        throw new Error("Missing session scope");
      }
      const pair = body as { sourceId: number; targetId: number };
      if (url.endsWith("/preview")) {
        return { data: { data: {
          source: { id: pair.sourceId, name: "Duplicado", phone: "5531999999999", customerId: 12, isDeleted: true },
          target: { id: pair.targetId, name: "Cadastro a manter", phone: "553199999999", customerId: 12, isDeleted: false },
          counts: { chats: 4, messages: 70, activeChats: 0 },
          blockers: scenario === "merge-blocked" ? ["Atendimentos em conflito"] : [],
          fingerprint: "fixture-preview",
        } } };
      }
      if (scenario === "merge-stale") throw new Error("Conflicting preview", { cause: { response: { status: 409 } } });
      return { data: { data: { id: "merge-fixture", ...pair, chats: 4, messages: 70, mirrorStatus: "PENDING" } } };
    }
    if (scenario === "conflict") throw { response: { status: 409 } };
    if (scenario === "sync-pending" && state.posts.length === 1) throw { response: { status: 500, data: { message: "CONTACT_CUSTOMER_SYNC_PENDING" } } };
    return { data: {} };
  },
} } };
const searchCustomers = async (text: string, field: string) => {
  state.searches.push({ text, field });
  const matches = field === "CPF_CNPJ" ? candidates.filter(c => c.cpfCnpj === text.replace(/\D/g, "")) : candidates;
  return text ? matches.map(c => ({ CODIGO: c.id, RAZAO: c.name, CPF_CNPJ: c.cpfCnpj, COD_ERP: c.erpCode })) : [];
};
export const useAppContext = () => ({ closeModal: () => { state.closed++; } });
export const useWhatsappContext = () => ({ wppApi: api });
const createCustomerForContact = async (data: { RAZAO: string; FANTASIA?: string; CPF_CNPJ?: string; AREA1: number; FONE1: string }) => {
  state.customerCreations.push(data);
  if (!/^[1-9]\d$/.test(String(data.AREA1 ?? "")) || !/^\d{8,9}$/.test(data.FONE1 ?? "")) {
    throw new Error("Mantenha pelo menos um telefone completo com DDD.");
  }
  if (scenario === "duplicate-customer") {
    throw new Error("Cliente encontrado com o mesmo documento.", {
      cause: { isAxiosError: true, response: { status: 409 } },
    });
  }
  return { CODIGO: 71, ...data };
};
export const useCustomersContext = () => ({
  searchCustomers,
  searchContactCustomers: searchCustomers,
  canCreateCustomer: scenario !== "read-only",
  createCustomerForContact,
});

const registrations: unknown[][] = [];
const edits: unknown[][] = [];
const customerObjectMap = new Map();
Object.assign(window, { contactRegistrations: registrations, contactEdits: edits });
export const WhatsappContext = createContext({ sectors: [{ id: 2, name: "Comercial" }, { id: 3, name: "Suporte" }] });
export const useContactsContext = () => ({
  customerObjectMap,
  updateContact: async (...args: unknown[]) => { edits.push(args); },
  createContact: async (...args: unknown[]) => {
    registrations.push(args);
    await new Promise(resolve => setTimeout(resolve, 100));
  },
});
