import type { CrmMonitorPage } from "./crm-monitor-data";
import type { TelephonyLookupOption } from "../telephony/types";
import { parseWarningDays } from "@/lib/inactivity-warning";

export const scheduleLabels = {
  all: "Todos os retornos",
  needsAttention: "Precisa de atenção",
  onTime: "No prazo",
  none: "Sem agendamento",
  overdue: "Com atraso",
  atOrAfterLimit: "No limite ou depois",
  undated: "Sem data válida",
} as const;

type ScheduleState = "onTime" | "overdue" | "atOrAfterLimit" | "undated";
export type AlmostInactiveSchedule = {
  scheduleId: number;
  campaignId: number | null;
  campaignName: string | null;
  operatorId: number | null;
  operatorName: string | null;
  scheduledAt: string | null;
  status: ScheduleState;
};

export type AlmostInactiveCustomer = {
  customerId: number;
  customerName: string;
  erpCode: string | null;
  registration: "active" | "inactive";
  unitId: number;
  unitName: string;
  unitSource: "customer" | "campaign";
  lastPurchaseAt: string;
  inactivityDate: string;
  daysLeft: number;
  warningDays: number;
  warningSource: "unit" | "fallback";
  needsAttention: boolean;
  nextOnTimeScheduleId: number | null;
  counts: Record<ScheduleState, number>;
  schedules: AlmostInactiveSchedule[];
};

export interface AlmostInactivePage extends CrmMonitorPage<AlmostInactiveCustomer> {
  referenceDate: string;
  referenceAt: string;
  summary: { onTimeCount: number; needsAttentionCount: number; incompleteCount: number };
}

export interface AlmostInactiveFilters {
  search: string;
  unit?: TelephonyLookupOption;
  operator?: TelephonyLookupOption;
  registration: "active" | "all";
  fallbackDays: number;
  scheduleStatus: keyof typeof scheduleLabels;
}

export function defaultFilters(fallbackDays: number): AlmostInactiveFilters {
  return { search: "", registration: "active", scheduleStatus: "all", fallbackDays };
}

export function toAlmostInactiveRequest({ unit, operator, ...filters }: AlmostInactiveFilters) {
  return {
    ...filters,
    search: filters.search.trim(),
    unitId: unit ? Number(unit.id) : null,
    scheduleOperatorId: operator ? Number(operator.id) : null,
  };
}

export function preferenceKey(instance: string, userId: number) {
  return `monitor_almost_inactive_days:v1:${encodeURIComponent(instance)}:${userId}`;
}

export function readPreferredDays(key: string) {
  try {
    return parseWarningDays(window.localStorage.getItem(key)) ?? 10;
  } catch {
    return 10;
  }
}

export function scheduleSummary(item: AlmostInactiveCustomer) {
  const { onTime, overdue, atOrAfterLimit, undated } = item.counts;
  const next = item.schedules.find((s) => s.scheduleId === item.nextOnTimeScheduleId);
  const detail = [
    onTime > 1 && `${onTime} no prazo`,
    overdue > 0 && `${overdue} em atraso`,
    atOrAfterLimit > 0 && `${atOrAfterLimit} no limite ou depois`,
    undated > 0 && `${undated} sem data válida`,
  ].filter(Boolean).join(" · ");
  return { next, detail };
}
