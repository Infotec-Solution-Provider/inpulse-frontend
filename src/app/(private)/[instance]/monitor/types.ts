import type { DetailedInternalChat } from "../internal-context";
import type { DetailedChat, DetailedSchedule } from "../whatsapp-context";

import type { ConversationSearchColumn, SearchMatch } from "./search-fields";

export type MonitorOperationalStatus =
  | "all"
  | "in_progress"
  | "waiting_agent"
  | "waiting_customer"
  | "unread"
  | "scheduled";

export interface MonitorOperational {
  status: "in_progress" | "waiting_agent" | "waiting_customer" | "finished" | "scheduled";
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  waitingSince: string | null;
  unreadCount: number | null;
  channel: string | null;
  lastMessageChannel?: { id: number; name: string; phone: string | null } | null;
  deliveryStatus: string | null;
  slaBreached: boolean | null;
}

export type MonitorItem = (DetailedChat | DetailedInternalChat | DetailedSchedule) & {
  operational: MonitorOperational;
  searchMatches?: SearchMatch[];
};

export interface MonitorSummary {
  inProgress: number;
  waitingAgent: number;
  waitingCustomer: number;
  unread: number;
  overdue: number;
  scheduled: number;
  slaMinutes: number | null;
}

type DateRange = { from: string | null; to: string | null };

export interface MonitorFiltersState {
  searchText: string;
  searchColumn: ConversationSearchColumn;
  categories: {
    showCustomerChats: boolean;
    showInternalChats: boolean;
    showInternalGroups: boolean;
    showSchedules: boolean;
  };
  user: number | "all";
  sectorId: number | null;
  unassignedOnly: boolean;
  criticalWaitOnly: boolean;
  lastMessageChannelId: number | "all";
  showBots: boolean;
  showOngoing: boolean;
  showFinished: boolean;
  showOnlyScheduled: boolean;
  showUnreadOnly: boolean;
  showPendingResponseOnly: boolean;
  operationalStatus: MonitorOperationalStatus;
  sortBy: "urgency" | "startedAt" | "finishedAt" | "lastMessage" | "name" | "scheduledAt";
  sortOrder: "asc" | "desc";
  startedAt: DateRange;
  finishedAt: DateRange;
  scheduledAt: DateRange;
  scheduledTo: DateRange;
  scheduledBy: number | "all";
  scheduledFor: number | "all";
}

export interface MonitorSearchResult {
  items: MonitorItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface MonitorPreferences {
  filters: MonitorFiltersState;
  pageSize: number;
  autoRefresh: boolean;
  viewMode: "cards" | "compact";
}
