import { createContext, useContext, useSyncExternalStore } from "react";
import type { WppMessage } from "../../src/lib/sdk-local";
import WhatsappClient from "../../src/lib/sdk-local/whatsapp.client";
import { WppChatPriority } from "../../src/lib/sdk-local/types/whatsapp.types";
import chatsFilterReducer, {
  type ChangeFiltersAction,
  type ChatsFiltersState,
} from "../../src/lib/reducers/chats-filter.reducer";
import { UnconfirmedMessageSendError } from "../../src/lib/utils/reliable-message-send";
import { EMPTY_MENTION_DIRECTORY } from "../../src/lib/utils/message-mentions";
import { harness as phoneHarness } from "../telephony/doubles";

const date = new Date("2026-10-19T12:00:00.000Z");
const fixtureOptions = new URLSearchParams(location.search);
const integratedFixture = fixtureOptions.has("integrated-fixture");
const actionHistoryFixture = fixtureOptions.has("action-history");
const appointmentOverflowFixture = fixtureOptions.has("appointment-overflow");
const exclusiveAttendanceFixture = fixtureOptions.has("exclusive-attendance");
const recordingRole = fixtureOptions.get("recording-role");
const longAppearanceFixture = fixtureOptions.has("long-appearance");
const formattedPreviewFixture = fixtureOptions.has("formatted-preview");
const conversationFeedbackFixture = fixtureOptions.has("conversation-feedback") || formattedPreviewFixture;
const walletFilterFixture = fixtureOptions.has("wallet-filter");
const conversationActionsFixture = fixtureOptions.has("conversation-actions");
const callAvailabilityFixture = fixtureOptions.has("call-availability");
const contactAvatarFixture = fixtureOptions.has("contact-avatar");
const originalOnlyAvatarFixture = fixtureOptions.has("original-only-avatar");
const fixtureAvatar = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
export const user = {
  CODIGO: fixtureOptions.has("other-operator") ? 31 : 1,
  NOME: "Operadora demonstrativa",
  NIVEL: recordingRole ? "ATIVO" : "ADMIN",
  SETOR: 1,
  ATIVO: "SIM",
  ...(formattedPreviewFixture ? { WHATSAPP: "5511900000001" } : {}),
};
export const auth = { instance: "tenant-a", token: "fixture-only", user, status: "authenticated" };
const avatarApi = new WhatsappClient(location.origin);
avatarApi.setAuth(auth.token);
export const channels = [{ id: 23, name: "Canal de demonstração", type: "REMOTE" }];
export const parameters = {
  feature_telephony_dialer_enabled: "true",
  feature_conversation_recording_playback_enabled: recordingRole === "enabled" ? "true" : "false",
  enable_internal_chats: "true",
  feature_chat_export_enabled: conversationActionsFixture ? "true" : "false",
};
const callSnapshotApi = {
  get: async (path: string) => {
    if (!/^\/api\/whatsapp\/chats\/\d+\/calls$/.test(path)) throw new Error(`Unexpected calls path: ${path}`);
    const available = conversationActionsFixture && (path !== "/api/whatsapp/chats/2/calls" ||
      sessionStorage.getItem("fixture-whatsapp-call-available") === "true");
    return { data: { available, ready: true, calls: [], media: [], cursor: 0 } };
  },
};
export const initialMessage = {
  id: 77,
  instance: "tenant-a",
  body: "Olá! Preciso acompanhar meu atendimento.",
  from: "5511900000001",
  to: "me:23",
  status: "RECEIVED",
  type: "chat",
  timestamp: String(date.getTime()),
  sentAt: date,
  chatId: 1,
  contactId: 101,
  clientId: 23,
  quotedId: null,
  fileId: null,
  fileName: null,
  fileType: null,
  fileSize: null,
  isForwarded: false,
  isEdited: false,
  userId: null,
  agentId: null,
} as WppMessage;
const makeChat = (id: number, name: string) => ({
  id,
  instance: auth.instance,
  chatType: "wpp",
  contactId: 100 + id,
  contact: {
    id: 100 + id,
    instance: auth.instance,
    name,
    phone: `551190000000${id}`,
    ...(callAvailabilityFixture && id === 3 ? { whatsappId: "123456@g.us" } : {}),
    customerId: id,
    isBlocked: false,
    isOnlyAdmin: false,
  },
  customer: {
    CODIGO: id,
    RAZAO: `Empresa demonstrativa ${id}`,
    ...(conversationFeedbackFixture && id === 1 ? { FANTASIA: "Loja Aurora" } : {}),
    ...(conversationFeedbackFixture && id === 2 ? { FANTASIA: "   " } : {}),
    COD_ERP: `DEMO-${id}`,
    CPF_CNPJ: "00000000000000",
  },
  startedAt: new Date(date.getTime() - id * 60_000).toISOString(),
  sectorId: user.SETOR,
  isFinished: false,
  priority: WppChatPriority.NORMAL,
  // Imported conversations can be active and still carry the migration's scheduling flag.
  isSchedule: id === 1,
  ...(conversationFeedbackFixture && id === 1 ? { schedule: { scheduleDate: date } } : {}),
  isUnread: id === 2,
  ...(contactAvatarFixture && id < 3 ? {
    avatarEligible: true,
    avatarUrl: id === 1 ? fixtureAvatar : "data:image/gif;base64,invalid",
  } : {}),
  ...(originalOnlyAvatarFixture && id === 3 ? {
    avatarEligible: true,
    avatarUrl: null,
    avatarOriginalAvailable: true,
  } : {}),
  isPinned: false,
  userId: id,
  ...(conversationFeedbackFixture && id === 2 ? { userId: undefined, walletId: 18 } : {}),
  ...(conversationFeedbackFixture && id === 3 ? { userId: undefined, walletId: 19 } : {}),
  ...((conversationFeedbackFixture || callAvailabilityFixture) && id === 4 ? { userId: -1 } : {}),
  ...(walletFilterFixture && id === 4 ? { userId: user.CODIGO, walletId: 20 } : {}),
  lastMessage: {
    ...initialMessage,
    id: 70 + id,
    timestamp: String(date.getTime() - id * 60_000),
    body: formattedPreviewFixture && id === 2
      ? "*Pedido* _novo_ ~pendente~ @5511900000001 https://example.com/arquivo"
      : formattedPreviewFixture && id === 3
        ? ""
        : `Última mensagem de ${name}`,
    ...(formattedPreviewFixture && id === 2 ? { mentionEntities: [] } : {}),
    ...(formattedPreviewFixture && id === 3 ? { type: "image" } : {}),
  },
});
const initialChats = [
  makeChat(1, "Ana Souza"),
  makeChat(2, "Bruno Lima"),
  makeChat(3, "Carla Santos"),
  makeChat(4, "Diego Alves"),
  ...(walletFilterFixture ? [{ ...makeChat(6, "Conversa em supervisão"), userId: -1 }] : []),
  ...(longAppearanceFixture
    ? Array.from({ length: 80 }, (_, index) => makeChat(10 + index, `Contato ${10 + index}`))
    : []),
];
type Chat = (typeof initialChats)[number];
const phoneContactChat = { ...makeChat(5, "Paula Ferreira"), userId: user.CODIGO };
const fixtureChats = [...initialChats, phoneContactChat];
const phoneContactHistory = {
  ...initialMessage,
  id: 83,
  chatId: phoneContactChat.id,
  contactId: phoneContactChat.contactId,
  from: phoneContactChat.contact.phone,
  body: "Mensagem anterior do contato do atendimento telefônico.",
};
type Send = {
  to: string;
  data: Record<string, any>;
  resolve: (value: WppMessage) => void;
  reject: (error: Error) => void;
};
export const state = {
  sends: [] as Send[],
  lookups: [] as unknown[][],
  toasts: [] as string[],
  scheduleRequests: [] as { chatId: number; contactId: number; date: string }[],
  walletReads: 0,
};
export const walletsService = {
  async getMyWallets() {
    state.walletReads++;
    return [{ id: 18, name: "Retenção" }, ...(walletFilterFixture ? [{ id: 20, name: "Pós-venda" }] : [])];
  },
};
let completePhoneChat: (() => void) | null = null;
export function resolvePhoneChat() {
  if (!completePhoneChat) throw new Error("No WhatsApp chat creation is pending.");
  completePhoneChat();
  completePhoneChat = null;
}
let snapshot = {
  currentChat: null as Chat | null,
  chats: initialChats,
  filters: {
    showingType: "all",
    search: "",
    sortBy: "lastMessage",
    sortOrder: "desc",
  } as ChatsFiltersState,
  selectedChannel: channels[0],
  messages: Object.fromEntries(
    initialChats.map((chat) => [
      chat.contactId,
      [
        ...(actionHistoryFixture && chat.id === 1 ? [{
          ...initialMessage,
          id: 1081,
          body: "Atendimento iniciado por Ana.",
          from: "system",
          to: "system",
          timestamp: String(date.getTime() - 60_000),
        }, {
          ...initialMessage,
          id: 1082,
          body: "Atendimento transferido por Paula.\nAna (Comercial) → Bruno (Financeiro)",
          from: "system",
          to: "system",
          timestamp: String(date.getTime() - 30_000),
        }, {
          ...initialMessage,
          id: 1083,
          body: "Atendimento transferido por Operador anterior.",
          from: "system",
          to: "system",
          timestamp: String(date.getTime() - 15_000),
        }] : []),
        ...(longAppearanceFixture && chat.id === 1
          ? Array.from({ length: 27 }, (_, index) => ({
              ...initialMessage,
              id: 1000 + index,
              body: `Mensagem de demonstração ${index + 1}.`,
              timestamp: String(date.getTime() - (27 - index) * 60_000),
            }))
          : []),
        { ...initialMessage, contactId: chat.contactId, chatId: chat.id, from: chat.contact.phone },
        {
          ...initialMessage,
          id: 78,
          body: "Bom dia! Vou conferir a sua solicitação e já retorno.",
          from: "me:23",
          status: "READ",
          contactId: chat.contactId,
          chatId: chat.id,
        },
        {
          ...initialMessage,
          id: 79,
          body: "Combinado. Obrigada pelo retorno!",
          contactId: chat.contactId,
          chatId: chat.id,
          from: chat.contact.phone,
        },
      ],
    ]),
  ) as Record<number, WppMessage[]>,
};
const listeners = new Set<() => void>();
const update = (patch: Partial<typeof snapshot>) => {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
};
const currentChatRef = { current: null as Chat | null };
export const setCurrentChat = (chat: Chat | null) => {
  currentChatRef.current = chat;
  update({ currentChat: chat });
};
export const openChat = (chat: Chat, messages?: WppMessage[]) => {
  currentChatRef.current = chat;
  update({
    currentChat: chat,
    ...(messages && { messages: { ...snapshot.messages, [chat.contactId]: messages } }),
  });
};
export const changeChatFilters = (action: ChangeFiltersAction) =>
  update({ filters: chatsFilterReducer(snapshot.filters, action) });
export function useEnvironment() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => snapshot,
  );
}
export function sendMessage(to: string, data: Record<string, any>) {
  return new Promise<WppMessage>((resolve, reject) =>
    state.sends.push({ to, data, resolve, reject }),
  );
}
export function resolveSend(index = 0) {
  const send = state.sends[index],
    contactId = Number(send.data.contactId),
    chatId = Number(send.data.chatId);
  const message = {
    ...initialMessage,
    id: 800 + index,
    contactId,
    chatId,
    from: "me:23",
    body: String(send.data.text ?? ""),
    status: "SENT",
    quotedId: send.data.quotedId ?? null,
  } as WppMessage;
  update({
    messages: {
      ...snapshot.messages,
      [contactId]: [...(snapshot.messages[contactId] ?? []), message],
    },
  });
  send.resolve(message);
}
export function rejectUnknown(index = 0) {
  const send = state.sends[index];
  send.reject(
    new UnconfirmedMessageSendError(
      String(send.data.idempotencyKey),
      new Error("Fixture response timed out"),
    ),
  );
}
const preferences = async (_kind: string, id: number, action: string) =>
  update({
    chats: snapshot.chats.map((chat) =>
      chat.id === id
        ? {
            ...chat,
            ...(action === "pin" || action === "unpin"
              ? { isPinned: action === "pin" }
              : { isUnread: action === "unread" }),
          }
        : chat,
    ),
  });
export const chatsChannels = { current: new Map<number, number>() };
export const internal = {
  internalChats: conversationFeedbackFixture ? [
    {
      id: 90, chatType: "internal", users: [user, { CODIGO: 20, NOME: "Colega de demonstração" }],
      isGroup: false,
      lastMessage: formattedPreviewFixture ? { ...initialMessage, body: "*Texto interno*" } : null,
    },
    {
      id: 91, chatType: "internal", users: [user], groupName: "Equipe de demonstração",
      isGroup: true,
      lastMessage: formattedPreviewFixture ? { ...initialMessage, body: "*Grupo vinculado*" } : null,
      ...(formattedPreviewFixture ? { wppGroupId: "demo@g.us" } : {}),
    },
  ] : [],
  users: [user, { CODIGO: 2, NOME: "Bruno" }],
  mentionDirectory: EMPTY_MENTION_DIRECTORY,
  messages: {},
  currentInternalChatMessages: [],
  phoneNameMap: new Map(),
  whatsappSenderNameMap: new Map(),
  sendInternalMessage: () => Promise.reject(new Error("No internal send configured")),
  updateChatPreference: preferences,
  reactToInternalMessage: async () => {},
  openInternalChat: () => {},
};
export const AuthContext = createContext<any>(auth);
export const WhatsappContext = createContext<any>({});
export const SocketContext = createContext<any>({ connectionStatus: "connected", lastWebSocketAt: null });
export const InternalChatContext = createContext<any>(internal);
export const AppContext = createContext<any>({ openModal: () => {}, closeModal: () => {} });
export const ContactsContext = createContext<any>({ state: { contacts: [] } });
export const useAuthContext = () => useContext(AuthContext);
export const useWhatsappContext = () => useContext(WhatsappContext);
export const useWhatsappChatList = useWhatsappContext;
export const useWhatsappSession = useWhatsappContext;
export const useInternalChatContext = () => useContext(InternalChatContext);
export const useAppContext = () => useContext(AppContext);
export const useContactsContext = () => useContext(ContactsContext);
const globalChannel = { current: channels[0] };
const setSelectedChannel = (input: (typeof channels)[number] | ((previous: (typeof channels)[number]) => (typeof channels)[number])) => {
  const selectedChannel = typeof input === "function" ? input(snapshot.selectedChannel) : input;
  if (snapshot.selectedChannel !== selectedChannel) update({ selectedChannel });
};
export function makeWhatsapp(env: ReturnType<typeof useEnvironment>) {
  return {
    ...env,
    chatFilters: env.filters,
    currentChatMessages: (env.currentChat && env.messages[env.currentChat.contactId]) || [],
    parameters,
    channels,
    loaded: true,
    messageSync: { isRefreshing: false, error: false, lastSuccessAt: null },
    pullNewMessages: () => {},
    globalChannel,
    chatsChannels,
    changeChatFilters,
    currentChatRef,
    openChat,
    setCurrentChat,
    sendMessage,
    createSchedule: async (chat: Chat, selectedDate: Date) => {
      state.scheduleRequests.push({
        chatId: chat.id,
        contactId: chat.contactId,
        date: selectedDate.toISOString(),
      });
    },
    isReadOnlyMode: false,
    prepareReadOnlyOpen: () => {},
    setSelectedChannel,
    updateChatPreference: preferences,
    updateChatPriority: async (id: number, priority: WppChatPriority) => {
      const chats = snapshot.chats.map((chat) => chat.id === id ? { ...chat, priority } : chat);
      const currentChat = chats.find((chat) => chat.id === currentChatRef.current?.id) ?? null;
      currentChatRef.current = currentChat;
      update({ chats, currentChat });
    },
    lookupMessageAttempt: async (...args: unknown[]) => {
      state.lookups.push(args);
      return null;
    },
    editMessage: async () => {},
    reactToMessage: async () => {},
    forwardMessages: async () => {},
    wppApi: {
      current: {
        ax: callSnapshotApi,
        setAuth() {},
        getSectors: async () => [],
        getResults: async () => [],
        getChannels: async () => channels,
        getSchedules: async () => ({ data: [] }),
        getMySchedules: async () => ({
          data: personalSchedules.map((item) => ({
            id: `TELEFONIA:${item.CODIGO}`, scheduleId: item.CODIGO, channel: "TELEFONIA", customerId: item.CLIENTE,
            customerName: item.CLIENTE_FANTASIA, contactPhone: item.FONE1,
            scheduleAt: item.DT_AGENDAMENTO, meta: {},
          })).concat(fixtureOptions.has("agenda-whatsapp-dial") ? [{
            id: "WHATSAPP:1043", scheduleId: 1043, channel: "WHATSAPP", customerId: 1,
            customerName: "Cliente de retorno WhatsApp", contactPhone: "5511900000007",
            scheduleAt: date.toISOString(), meta: {},
          }] : []),
          pagination: { page: 1, perPage: 10, totalPages: 1,
            totalRows: personalSchedules.length + Number(fixtureOptions.has("agenda-whatsapp-dial")) },
          capabilities: { channels: ["TELEFONIA", "WHATSAPP"], commercial: false },
          filters: { customerCampaigns: [] },
          warnings: [],
          referenceAt: date.toISOString(),
        }),
        getCustomerContacts: async (customerId: number) => {
          const chat = fixtureChats.find((item) => item.customer.CODIGO === customerId);
          return chat ? [chat.contact] : [];
        },
        getContactsWithCustomer: async () => ({ data: [initialChats[0].contact, { ...initialChats[1].contact, phone: initialChats[0].contact.phone }] }),
        startChatByContactId: async (contactId: number) => {
          if (!exclusiveAttendanceFixture || contactId !== phoneContactChat.contactId) {
            throw new Error(`Unexpected contact ID: ${contactId}`);
          }
          if (fixtureOptions.has("defer-phone-chat")) {
            await new Promise<void>((resolve) => { completePhoneChat = resolve; });
          }
          update({ chats: [...snapshot.chats, phoneContactChat] });
          return { id: phoneContactChat.id };
        },
        getChatById: async (chatId: number) => {
          const chat = snapshot.chats.find((item) => item.id === chatId);
          if (!chat) throw new Error(`Unexpected chat ID: ${chatId}`);
          const messages = chatId === phoneContactChat.id
            ? [phoneContactHistory]
            : snapshot.messages[chat.contactId];
          return { ...chat, messages };
        },
        getChatAvatarOriginal: (chatId: number, signal: AbortSignal) => avatarApi.getChatAvatarOriginal(chatId, signal),
      },
    },
  };
}
export const filesService = {
  setAuth() {},
  getFileDownloadUrl: () => "data:text/plain,dados-ficticios",
};
const anaAppointment = {
  CODIGO: 1042,
  CLIENTE: 1,
  CLIENTE_FANTASIA: appointmentOverflowFixture ? "SUPERMERCADO DEMONSTRATIVO FILIAL CENTRAL" : "Ana da fila",
  CAMPANHA_NOME: appointmentOverflowFixture ? "Campanha demonstrativa para retornos do departamento de compras" : "Retorno de pós-venda",
  FONE1: fixtureOptions.has("no-snapshot-phones") ? "543" : "(11) 90000-0001",
  FONE2: fixtureOptions.has("no-snapshot-phones") ? "" : "11900000008",
  DESC_FONE2: "Comercial",
  CLIENTE_FONE1: "11900000001",
  CLIENTE_FONE2: "11900000008",
  CLIENTE_DESC_FONE2: "Comercial",
  CLIENTE_FONE4: "11900000097",
  CONCLUIDO: "NAO",
  DT_AGENDAMENTO: date.toISOString(),
};
const phoneAppointment = {
  ...anaAppointment,
  CODIGO: 1043,
  CLIENTE: phoneContactChat.customer.CODIGO,
  CLIENTE_FANTASIA: "Paula da fila",
  CAMPANHA_NOME: "Retorno da central de pedidos",
  FONE1: "11900000005",
  FONE2: "",
  DESC_FONE2: null,
  CLIENTE_FONE1: "11900000005",
  CLIENTE_FONE2: null,
  CLIENTE_DESC_FONE2: null,
};
const schedules = exclusiveAttendanceFixture
  ? [phoneAppointment, { ...anaAppointment, DT_AGENDAMENTO: "2099-10-19T12:00:00.000Z" }]
  : integratedFixture ? [anaAppointment] : [];
phoneHarness.queueCandidate = schedules[0] ?? null;
const personalSchedules = fixtureOptions.has("agenda-dial") ? [anaAppointment, phoneAppointment] : [];
phoneHarness.personalSchedules = personalSchedules;
if (integratedFixture && fixtureOptions.has("interrupted-attempt")) {
  phoneHarness.queueReservation = {
    reservationId: "attendance-recovery", schedule: anaAppointment, resumed: true, branch: "recovery",
    number: "11900000001", dialedNumber: "11900000001",
  };
  const call = { callId: "durable-call-fixture", scheduleId: anaAppointment.CODIGO };
  if (phoneHarness.runtimeEnabled) {
    phoneHarness.runtimeCalls.push({ ...call, state: "sent", endedAt: null });
    phoneHarness.runtimeState.activeCallId = call.callId;
  } else phoneHarness.legacyCall = { ...call, state: "dialing" };
}
export const customersService = {
  setAuth() {},
  ax: {
    get: async (path: string) => ({ data: { data: {
      customer: appointmentOverflowFixture ? {
        ...initialChats[0].customer,
        RAZAO: "DISTRIBUIDORA DEMONSTRATIVA DE ALIMENTOS E PRODUTOS PARA SUPERMERCADOS LTDA",
        FANTASIA: "SUPERMERCADOEXEMPLOCOMNOMECOMERCIALMUITOLONGO",
        CPF_CNPJ: "00841236000145",
        OBS_OPERADOR: "Empresa fictícia com observação longa para conferir a leitura no painel. O retorno foi agendado para o departamento de compras.",
      } : fixtureChats.find((chat) =>
        path.includes(`/customers/${chat.customer.CODIGO}/full`),
      )?.customer ?? initialChats[0].customer,
      schedules: schedules.filter((item) => path.includes(`/customers/${item.CLIENTE}/full`)),
      purchases: appointmentOverflowFixture ? [{
        CODIGO: 105,
        DESCRICAO: "Pedido demonstrativo com uma descrição longa para o setor de compras",
        DATA: date.toISOString(),
        FORMA_PGTO: "Transferência bancária",
        VALOR: 119840.20,
      }] : [],
      callHistory: path.includes("/customers/1/full") ? [
        { CODIGO: 420, TIPO_ACAO: "RECEP", LIGACAO_RECEBIDA: new Date(date.getTime() + 1000).toISOString(), LIGACAO_FINALIZADA: new Date(date.getTime() + 62000).toISOString(), RESULTADO_NOME: "Contato realizado" },
        { CODIGO: 421, CANAL_ATENDIMENTO: "WhatsApp", LIGACAO_RECEBIDA: date.toISOString() },
      ] : [],
    } } }),
  },
  getTelephonySchedules: async () => ({ data: schedules }),
  finishTelephonySchedule: async () => {
    phoneHarness.queueReservation = null;
    phoneHarness.queueCandidate = phoneAppointment;
  },
  getTelephonyFinishResults: async () => ({ data: [] }),
  getCallSatisfaction: async () => ({ required: false, questions: [] }),
  startTelephonyScheduleCall: async () => ({ callId: "fixture" }),
  reportTelephonyCall: async () => {},
};
export const toast = Object.fromEntries(
  ["error", "info", "success", "warning"].map((level) => [
    level,
    (message: string) => state.toasts.push(message),
  ]),
);
export function Empty() {
  return null;
}
