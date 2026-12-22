import type { CustomerFilters, CustomerPage } from "@/lib/components/advanced-customer-picker";

export type Person = { id: number; name: string };
export type Rule = "preserve" | "company";
export type Settings = { rule: Rule; revision: number };
export type Options = {
  sources: Person[];
  operators: Person[];
  campaigns: Person[];
  settings: Settings;
  now: string;
  automaticEnabled: boolean;
};
export type Appointment = {
  id: number;
  customerId: number;
  customerName: string;
  tradeName: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  ownerId: number | null;
  ownerName: string | null;
  campaignId: number;
  campaignName: string;
  scheduledAt: string;
  late: boolean;
};
export type Selection = {
  sourceId: number;
  operatorIds: number[];
  strategy: "balance" | "equal" | "public";
  items: { id: number; expectedCustomerId: number; destinationId?: number }[];
  returnAt: string | null;
  includeRescheduled: boolean;
};
export type Assignment = Appointment & {
  destinationId: number | null;
  destinationName: string | null;
  reason: string | null;
};
export type Preview = {
  operationId: string;
  version: string;
  settings: Settings;
  items: Assignment[];
  loads: { day: string; operatorId: number; operatorName: string; before: number; added: number }[];
};
export type Result = {
  operationId: string;
  items: {
    id: number;
    status: "transferred" | "returned" | "updated" | "conflict";
    reason: string | null;
  }[];
};
export type Transfer = {
  id: number;
  at: string;
  actorName: string;
  sourceId: number;
  sourceName: string;
  destinations: string[];
  total: number;
  pending: number;
  scheduledCount?: number;
  scheduledIds: number[];
  returnAt: string | null;
  includeRescheduled: boolean;
  rule: Rule;
  revision: number;
  changedBy: string | null;
  changedAt: string | null;
};
export type HistoryItem = {
  id: number;
  customerId: number;
  customerName: string;
  currentCustomerName: string | null;
  removed: boolean;
  destinationId: number;
  campaignName: string;
  scheduledAt: string;
  currentScheduledAt: string | null;
  destinationName: string;
  currentOperatorName: string | null;
  status: "pending" | "rescheduled" | "completed" | "moved" | "returned" | "busy" | "review";
  reason: string | null;
  returnedAt: string | null;
  returnedBy: string | null;
};
export type TransferDetail = { transfer: Transfer; items: HistoryItem[] };
export type HistoryRow = Transfer & { matchingScheduledIds: number[] };
export type ScheduleScope = {
  sourceId: number;
  from?: string;
  to?: string;
  campaignId?: number;
  lateOnly?: boolean;
};
export type HistoryScope = {
  operatorId?: number;
  from?: string;
  to?: string;
  scheduled?: boolean;
};
export type CustomerScope =
  | ({ context: "list" } & ScheduleScope)
  | ({ context: "history" } & HistoryScope);
export type TransferCommands = {
  options: { action: "options" };
  customers: { action: "customers"; filters: CustomerFilters; page: number } & CustomerScope;
  list: { action: "list"; customerIds?: number[]; page: number } & ScheduleScope;
  preview: { action: "preview" } & Selection;
  confirm: { action: "confirm"; operationId: string; version: string } & Selection;
  receipt: { action: "receipt"; operationId: string };
  history: {
    action: "history";
    customer?: string;
    customerIds?: number[];
    page: number;
  } & HistoryScope;
  detail: { action: "detail"; transferId: number };
  return: { action: "return"; transferId: number; scheduleIds: number[]; operationId: string };
  adjust: {
    action: "adjust";
    transfers: { id: number; revision: number; scheduledIds: number[] }[];
    returnAt: string | null;
    operationId: string;
  };
  settings: { action: "settings"; rule: Rule; revision: number };
};
export type TransferReplies = {
  options: Options;
  customers: CustomerPage;
  list: { items: Appointment[]; total: number; earlierLate: number };
  preview: Preview;
  confirm: Result;
  receipt: Result;
  history: { items: HistoryRow[]; total: number };
  detail: TransferDetail;
  return: Result;
  adjust: Result;
  settings: Settings;
};
export type Write = TransferCommands["confirm" | "return" | "adjust"];
