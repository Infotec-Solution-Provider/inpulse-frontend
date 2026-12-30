import { createStateLookup } from "@/lib/geo-state-options";
import ApiClient from "@/lib/sdk-local/api-client";
import { toAlmostInactiveRequest, type AlmostInactiveFilters, type AlmostInactivePage } from "./almost-inactive-data";
import type { LookupPageRequest } from "../telephony/components/lookup-dialog";
import type { TelephonyLookupResult } from "../telephony/types";

const endpoint = "/api/customers/monitor/crm";
const client = new ApiClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");

export interface CrmMonitorPage<Item> {
  items: Item[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface CrmMonitorCustomer {
  customerId: number;
  customerName: string;
  erpCode: string | null;
  city: string | null;
  state: string | null;
  operatorName: string | null;
  segmentName: string | null;
  lastPurchaseAt: string | null;
  potential: number | null;
  balance: number | null;
}

export interface RepurchaseItem {
  id: number;
  customerId: number;
  customerName: string;
  erpCode: string | null;
  operatorName: string | null;
  campaignName: string | null;
  scheduledAt: string | null;
  lastPurchaseAt: string;
  periodDays: number;
  dueDate: string;
  daysUntilDue: number;
}

export interface RepurchasePage extends CrmMonitorPage<RepurchaseItem> {
  summary: { customerCount: number; incompleteCount: number };
  referenceDate: string;
}

async function query<Page extends CrmMonitorPage<unknown>>(
  kind: "search" | "options" | "repurchase" | "almost-inactive",
  instance: string,
  payload: object,
  signal: AbortSignal,
): Promise<Page> {
  const response = await client.ax.post<{ data: Page }>(`${endpoint}/${kind}`, payload, {
    signal,
    headers: { "x-crm-instance": instance },
  });
  const result = response.data?.data;
  if (!result || !Array.isArray(result.items) ||
      !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
      !Number.isSafeInteger(result.page) || result.page < 1 ||
      !Number.isSafeInteger(result.pageSize) || result.pageSize < 1) {
    throw new Error("Resposta inválida da Monitoria de clientes.");
  }
  return result;
}

export function searchCrmMonitor(
  instance: string, filters: object, page: number, pageSize: number, signal: AbortSignal,
) {
  return query<CrmMonitorPage<CrmMonitorCustomer>>("search", instance, { filters, page, pageSize }, signal);
}

export async function searchRepurchase(
  instance: string, filters: object, page: number, pageSize: number, signal: AbortSignal,
) {
  const result = await query<RepurchasePage>("repurchase", instance, { filters, page, pageSize }, signal);
  if (typeof result.referenceDate !== "string" ||
      !Number.isSafeInteger(result.summary?.customerCount) ||
      !Number.isSafeInteger(result.summary?.incompleteCount)) {
    throw new Error("Resposta inválida da consulta de recompra.");
  }
  return result;
}

export async function searchAlmostInactive(
  instance: string, filters: AlmostInactiveFilters, page: number, pageSize: number, signal: AbortSignal,
) {
  const result = await query<AlmostInactivePage>("almost-inactive", instance, {
    filters: toAlmostInactiveRequest(filters), page, pageSize,
  }, signal);
  const { summary } = result;
  if (!summary || !Number.isSafeInteger(summary.onTimeCount) || !Number.isSafeInteger(summary.needsAttentionCount) ||
      !Number.isSafeInteger(summary.incompleteCount) || typeof result.referenceAt !== "string" ||
      result.items.some((row) => !Array.isArray(row.schedules) || !row.counts)) {
    throw new Error("Resposta inválida da consulta de clientes quase inativos.");
  }
  return result;
}

export function createCrmStateLookup() {
  const lookup = createStateLookup();
  return async ({ search, page, pageSize }: LookupPageRequest): Promise<TelephonyLookupResult> => {
    const { data } = await lookup(search);
    const start = (page - 1) * pageSize;
    const items = data.slice(start, start + pageSize).map(({ id, label }) => ({ id, label: `${id} · ${label}` }));
    return { items, totalCount: data.length, page, pageSize };
  };
}

export async function loadCrmMonitorOptions(
  instance: string, kind: string, { signal, search, page, pageSize }: LookupPageRequest,
): Promise<TelephonyLookupResult> {
  const result = await query<CrmMonitorPage<{ id: string | number; label: string }>>(
    "options", instance, { kind, search, page, pageSize }, signal,
  );
  return { ...result, items: result.items.map((item) => ({ ...item, id: String(item.id) })) };
}
