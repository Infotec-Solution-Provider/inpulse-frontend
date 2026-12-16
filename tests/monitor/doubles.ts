import { resolveFeatureParameters } from "@/lib/feature-flags";
import { AttendanceTransferNoticeText, type AttendanceTransferNotice } from "@/lib/components/attendance-transfer-notice";
import { createContext, createElement, useContext, useState } from "react";
import {
  Button,
  IconButton,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
} from "@mui/material";
import { Bell } from "lucide-react";
import type { ReactNode } from "react";
import type { StartChatDestination, User } from "../../src/lib/sdk-local";
import type { DetailedChat } from "../../src/app/(private)/[instance]/whatsapp-context";
import WhatsappClient from "../../src/lib/sdk-local/whatsapp.client";

declare global {
  interface Window {
    monitorHarness: {
      switchUser: (id: number) => void;
      switchTenant: (instance: string) => void;
      refreshToken: () => void;
      setRole: (role: string) => void;
      setReportSales: (enabled: boolean) => void;
      setReportsReady: (ready: boolean) => void;
      setImpersonating: (value: boolean) => void;
      emit: () => void;
      listeners: () => number;
      actions: () => { type: string; chatId: number; reason?: string }[];
      complete: () => void;
      fail: () => void;
      opened: () => boolean[];
      dark: () => void;
      navigate: (path: string) => void;
    };
  }
}

export const AuthContext = createContext({
  instance: "tenant-a",
  token: "test-token",
  impersonating: false,
  user: { CODIGO: 1, NOME: "Supervisor", NIVEL: "ADMIN" } as User,
  signOut: () => undefined,
});
export const useAuthContext = () => useContext(AuthContext);
export const state = {
  actions: [] as { type: string; chatId: number; reason?: string; resolve: () => void; reject: () => void }[],
  opened: [] as boolean[],
};
const pendingAction = (type: string, chatId: number, reason?: string) =>
  new Promise<void>((resolve, reject) => {
    state.actions.push({
      type,
      chatId,
      reason,
      resolve,
      reject: () => reject(new Error("Falha simulada")),
    });
  });
const currentChat = { id: 999, chatType: "wpp" } as DetailedChat;
const contactApi = new WhatsappClient(location.origin);
contactApi.setAuth("test-token");
const monitorQuery = new URLSearchParams(location.search);
const whatsapp = {
  loaded: true,
  parameters: {
    ...(monitorQuery.has("homolog-no-flags")
      ? resolveFeatureParameters("homolog", {})
      : { feature_telephony_monitoring_enabled: monitorQuery.has("telephony-off") ? "false" : "true" }),
    ...(monitorQuery.has("meta-navigation") ? { feature_meta_management_enabled: "true" } : {}),
    ...(monitorQuery.has("transfer-reason") ? { whatsapp_transfer_reason: monitorQuery.get("transfer-reason")! } : {}),
    ...(monitorQuery.has("bot-transfer") ? { enable_whatsapp_triage: "true" } : {}),
    ...(monitorQuery.has("assistant-navigation")
      ? { feature_ai_enabled: "true", feature_ai_supervisor_enabled: "true" }
      : {}),
    ...(monitorQuery.has("assistant-actions") ? { feature_ai_supervisor_actions_enabled: "true" } : {}),
    ...(monitorQuery.has("menu-sections")
      ? {
          feature_mass_messages_enabled: "true",
          feature_whatsapp_session_monitoring_enabled: "true",
          feature_ai_enabled: "true",
          feature_ai_settings_enabled: "true",
          feature_ai_agents_enabled: "true",
        }
      : {}),
    ...(monitorQuery.has("wait-warning") ? { "monitor:wait_warning_minutes": monitorQuery.get("wait-warning")! } : {}),
    ...(monitorQuery.has("wait-critical") ? { "monitor:wait_critical_minutes": monitorQuery.get("wait-critical")! } : {}),
  } as Record<string, string>,
  sectors: [{ id: 1, name: "Atendimento" }],
  currentChat,
  setCurrentChat: () => undefined,
  openChat: (_chat: unknown, _messages: unknown, markAsRead = true) => {
    state.opened.push(markAsRead);
  },
  isReadOnlyMode: false,
  updateChatPriority: contactApi.updateChatPriority.bind(contactApi),
  finishChat: (id: number) => pendingAction("finish", id),
  transferAttendance: (id: number) => pendingAction("transfer", id),
  transferToSector: (id: number, sectorId: number, reason?: string) => pendingAction("transfer-sector/" + sectorId, id, reason),
  startChatByContactId: (id: number, template?: unknown, destination?: StartChatDestination, _open?: boolean, monitor?: boolean) =>
    contactApi.startChatByContactId(id, template, destination, monitor),
  updateChatContact: () => undefined,
  wppApi: { current: {
    getResults: async () => [
      { id: 1, name: "Concluído" },
      ...(monitorQuery.has("batch-results") ? [{ id: 2, name: "Agendar retorno", COD_ACAO: 2 }] : []),
    ],
    transferSectors: async () => [{ id: 8, name: "Suporte" }],
    getContactsWithCustomer: contactApi.getContactsWithCustomer.bind(contactApi),
    getCustomerProfileContacts: contactApi.getCustomerProfileContacts.bind(contactApi),
    createCustomerContact: contactApi.createCustomerContact.bind(contactApi),
  } },
};
export const WhatsappContext = createContext(whatsapp);
export const useWhatsappContext = () => useContext(WhatsappContext);
export const InternalChatContext = createContext({
  users: [
    { CODIGO: 1, NOME: "Supervisor", SETOR: 1, ATIVO: null },
    { CODIGO: 2, NOME: "Ana", SETOR: 1, ATIVO: "SIM" },
    { CODIGO: 3, NOME: "Usuário desativado", SETOR: 1, ATIVO: "NAO" },
    { CODIGO: 4, NOME: "Oculto booleano", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: true },
    { CODIGO: 5, NOME: "Oculto número", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: 1 },
    { CODIGO: 6, NOME: "Oculto texto", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: "1" },
    { CODIGO: 7, NOME: "Oculto true texto", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: "true" },
    { CODIGO: 8, NOME: "Visível false", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: false },
    { CODIGO: 9, NOME: "Visível zero", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: 0 },
    { CODIGO: 10, NOME: "Visível zero texto", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: "0" },
    { CODIGO: 11, NOME: "Visível null", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: null },
    { CODIGO: 12, NOME: "Oculto não zero", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: "2" },
    { CODIGO: 13, NOME: "Visível false texto", SETOR: 1, ATIVO: "SIM", DESATIVAR_EXIBICAO_WHATS: "false" },
  ] as User[],
  openInternalChat: (_chat: unknown, markAsRead = true) => {
    state.opened.push(markAsRead);
  },
});
export const useInternalChatContext = () => useContext(InternalChatContext);
const listeners = new Map<string, Set<() => void>>();
function subscribe(event: string, fn: () => void) {
  const set = listeners.get(event) ?? new Set();
  set.add(fn);
  listeners.set(event, set);
  return () => {
    set.delete(fn);
  };
}
export const socket = {
  subscribe,
  subscribeConnection: (fn: () => void) => subscribe("connect", fn),
  emit: () => {
    for (const set of listeners.values()) for (const fn of set) fn();
  },
  listenerCount: () => [...listeners.values()].reduce((count, set) => count + set.size, 0),
};
export const SocketContext = createContext({ socket });
export const AppContext = createContext({
  modal: null as ReactNode,
  openModal: (_node: ReactNode) => {},
  closeModal: () => {},
});
export const useAppContext = () => useContext(AppContext);
export const TestMessage = ({ text, attendanceTransfer }: { text: string; attendanceTransfer?: AttendanceTransferNotice | null }) =>
  attendanceTransfer
    ? createElement("li", { "data-testid": "transfer-notice" }, createElement(AttendanceTransferNoticeText, attendanceTransfer))
    : createElement("li", {}, text);
export const TestMessages = () => createElement("p", {}, "Histórico da intervenção");
export const TestComposer = () => createElement("textarea", { "aria-label": "Mensagem" });
export const TestCustomerDetail = ({
  customerId,
  canEdit,
  presentation,
}: {
  customerId: number;
  canEdit: boolean;
  presentation?: "modal" | "panel";
}) =>
  createElement(
    "div",
    presentation === "panel" ? {} : { role: "dialog", "aria-label": "Detalhes do cliente" },
    `Cliente ${customerId} · ${canEdit ? "Edição habilitada" : "Somente leitura"}`,
  );

// Notification backends are outside this harness; real shell/theme/portal behavior is exercised.
export function TestNotifications() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return createElement(
    "div",
    {},
    createElement(
      IconButton,
      { "aria-label": "notificações", onClick: (event) => setAnchor(event.currentTarget) },
      createElement(Bell, { size: 18 }),
    ),
    createElement(
      Menu,
      { open: Boolean(anchor), anchorEl: anchor, onClose: () => setAnchor(null) },
      createElement(MenuItem, { onClick: () => setAnchor(null) }, "Nenhuma notificação"),
    ),
  );
}
export function TestNotificationPreferences({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return createElement(
    Dialog,
    { open, onClose },
    createElement(DialogTitle, {}, "Preferências de notificação"),
    createElement(
      DialogContent,
      {},
      createElement(Button, { onClick: onClose }, "Fechar preferências"),
    ),
  );
}
