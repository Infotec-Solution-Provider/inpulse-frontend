import axios from "axios";
import ApiClient from "../sdk-local/api-client";
import { USERS_URL } from "../user-monitor-config";
import type { MonitorHistoryPage } from "@/app/(private)/[instance]/monitor/history";

const users = new ApiClient(USERS_URL);
const whatsapp = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
const customers = new ApiClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");

export type Coverage = "available" | "complete" | "partial" | "unavailable";
export type Source = "whatsapp" | "phone" | "crm";
export interface Period { from: string; to: string }
export interface Operator {
  id: number;
  name: string;
  sectorId: number | null;
  sectorName: string | null;
}
export interface Presence {
  id: number;
  status: "connected" | "closed" | "unknown" | "unavailable";
  loginAt: string | null;
  lastSeenAt: string | null;
  logoutAt: string | null;
}
export interface WhatsAppOverview {
  userId: number;
  openChats: number | null;
  waitingChats: number | null;
  longestWaitSeconds: number | null;
  sentMessages: number | null;
  finishedChats: number | null;
  manualTransfers: number | null;
}
export interface CustomerOverview {
  userId: number;
  telephony: {
    status: "in_call" | "paused" | "available" | "unknown";
    since: string | null;
    outbound: number | null;
    outboundUnanswered: number | null;
    inbound: number | null;
  };
  crm: { actions: number | null; lastActivityAt: string | null; lastActivityKind?: string | null; overdueReturns: number | null };
}
interface Overview<T> {
  asOf: string;
  coverage: {
    load?: Coverage;
    displayedActivity?: Record<string, Coverage> | null;
    telephonyStatus?: Coverage;
    telephony?: Coverage;
    crm?: Coverage;
    returns?: Coverage;
  };
  operators: T[];
}
export interface Activity {
  id: string;
  source: Source;
  userId: number;
  kind: string;
  occurredAt: string;
  chatId?: number | null;
  direction?: "outbound" | "inbound";
  outcome?: "answered" | "unanswered" | "ongoing" | "unknown";
}
interface ActivityPage { asOf: string; items: Activity[]; nextCursor: string | null; coverage: Record<string, Coverage> }

export class MonitorAccessDenied extends Error {}

async function get<T>(instance: string, client: ApiClient, path: string, signal: AbortSignal, params?: object): Promise<T> {
  try {
    const result = await client.ax.get<{ data: T }>(path, {
      signal, params, timeout: 15_000, headers: { "X-CRM-Instance": instance },
    });
    if (!result.data?.data || typeof result.data.data !== "object") throw new Error("Resposta incompleta");
    return result.data.data;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    const response = axios.isAxiosError(error) ? error.response : axios.isAxiosError(cause) ? cause.response : undefined;
    if (response?.status === 401 || response?.status === 403 || response?.status === 409) throw new MonitorAccessDenied();
    throw error;
  }
}

export const userMonitor = {
  scope: (instance: string, signal: AbortSignal) =>
    get<{ scope: "tenant" | "sector"; sectorId: number | null; users: Operator[] }>(instance, users, "/api/monitor/users/scope", signal),
  presence: (instance: string, signal: AbortSignal) =>
    get<{ users: Presence[]; observedAt: string; coverage?: Coverage }>(instance, users, "/api/monitor/users/presence", signal),
  whatsApp: (instance: string, period: Period | undefined, signal: AbortSignal) =>
    get<Overview<WhatsAppOverview>>(instance, whatsapp, "/api/whatsapp/monitor/users/overview", signal, period),
  customers: (instance: string, period: Period, signal: AbortSignal) =>
    get<Overview<CustomerOverview>>(instance, customers, "/api/customers/monitor/users/overview", signal, period),
  conversation: (instance: string, chatId: number, beforeId: number | null, signal: AbortSignal) =>
    get<MonitorHistoryPage>(instance, whatsapp, `/api/whatsapp/monitor/users/chats/${chatId}/messages`, signal,
      { limit: 30, ...(beforeId ? { beforeId } : {}) }),
  activity: async (instance: string, source: Source, period: Period, userId: number | null, cursor: string | null, signal: AbortSignal) => {
    const whatsApp = source === "whatsapp";
    const prefix = whatsApp ? "/api/whatsapp/monitor/users" : "/api/customers/monitor/users";
    const result = await get<ActivityPage>(
      instance,
      whatsApp ? whatsapp : customers,
      prefix + (userId === null ? "" : "/" + userId) + "/activity",
      signal,
      { ...period, limit: 25, cursor: cursor || undefined, source: whatsApp ? undefined : source },
    );
    return { ...result, items: result.items.filter((item) => whatsApp || item.source === source).map((item) => ({ ...item, source })) };
  },
};
