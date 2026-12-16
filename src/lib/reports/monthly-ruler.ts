import axios from "axios";
import { operatorReportGet } from "./operator-report";

export interface RulerReferences {
  ticket: number;
  conversion: number[];
  calls: number;
  productivity: number;
}

export interface RulerSelection {
  month: string;
  cutoff: string;
  workDays: string[];
  basis: "orders" | "invoiced";
  references: RulerReferences;
}

export interface RulerDay {
  date: string;
  weekend: boolean;
  holiday: string | null;
  workDay: boolean;
}

export const portfolioLabels = {
  ATIVOS: "Ativos",
  INAT_R: "Inativos recentes",
  INAT_A: "Inativos antigos",
  PROSPE: "Prospects",
  OUTRA: "Sem carteira padrão",
} as const;
export type Portfolio = keyof typeof portfolioLabels;

export interface RulerMetrics {
  calls: number;
  clients: number;
  contacts: number;
  orders: number;
  cancelledOrders: number;
  soldCents: number;
  cancelledCents: number;
  invoicedCents: number;
  netOrders: number;
  netCents: number;
  netTicketCents: number | null;
  conversion: number | null;
  productivity: number | null;
}

export interface RulerOperator extends RulerMetrics {
  id: number;
  name: string;
  shift: string | null;
  goalCents: number | null;
  dailyGoalCents: number | null;
  expectedCents: number | null;
}

export interface RulerResult {
  snapshotId: string;
  selection: RulerSelection;
  calendar: (RulerDay & { passed: boolean })[];
  model: { id: string; format: "xlsx" };
  passed: number;
  totals: RulerMetrics & {
    goalCents: number;
    expectedCents: number;
    dailyGoalCents: number;
    goalGapCents: number;
    operatorsWithoutGoal: number;
  };
  operators: RulerOperator[];
  portfolios: (RulerMetrics & { portfolio: Portfolio })[];
  daily: (RulerMetrics & { operatorId: number; portfolio: Portfolio; date: string })[];
  dailyTotals: (RulerMetrics & { portfolio: Portfolio | "all"; date: string })[];
  reasons: { id: number; name: string; count: number; contact: number; noPurchase: number; negotiation: number; purchase: number }[];
  states: (RulerMetrics & { state: string })[];
  annual: (RulerMetrics & { month: number; goalCents: number })[];
}

export function canAccessMonthlyRuler(instance: string) {
  const configured = process.env.NEXT_PUBLIC_MONTHLY_RULER_ENABLED_INSTANCES ?? "";
  return configured.split(",").map((item) => item.trim()).filter(Boolean).includes(instance);
}

const yearMonth = /^\d{4}-\d{2}$/;
const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

export function civilDate() {
  const format = Object.fromEntries(formatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return [format.year, format.month, format.day].join("-");
}

export function rulerCutoff(month: string) {
  const today = civilDate();
  if (!yearMonth.test(month) || month === today.slice(0, 7)) return today;
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return today;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return month + "-" + String(lastDay).padStart(2, "0");
}

export function defaultRulerSelection(): RulerSelection {
  const cutoff = civilDate();
  return {
    month: cutoff.slice(0, 7),
    cutoff,
    workDays: [],
    basis: "orders",
    references: { ticket: 0, conversion: [8, 5, 2, 1], calls: 100, productivity: 33 },
  };
}

export function validateRuler(filters: RulerSelection) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(filters.month)) return "Selecione um mês válido.";
  if (!filters.cutoff.startsWith(filters.month + "-")) return "Selecione uma data de corte no mês.";
  if (!filters.workDays.length) return "Selecione pelo menos um dia útil.";
  const { ticket, conversion, calls, productivity } = filters.references;
  if (ticket < 0 || ticket > 1_000_000 || !Number.isFinite(ticket)) return "Confira o ticket de referência.";
  if (!Number.isInteger(calls) || calls < 0 || calls > 100_000) return "Confira a referência diária de ligações.";
  if ([...conversion, productivity].some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    return "Informe percentuais de referência entre 0 e 100.";
  }
  return null;
}

export function rulerFiltersKey(filters: RulerSelection) {
  return JSON.stringify({ ...filters, workDays: [...filters.workDays].sort() });
}

export function rulerApi(instance: string, token: string) {
  const base = (process.env.NEXT_PUBLIC_REPORTS_URL || "http://localhost:8006") + "/api/reports/monthly-ruler";
  const headers = { Authorization: "Bearer " + token.replace(/^Bearer\s+/i, ""), "x-crm-instance": instance };
  const get = operatorReportGet("monthly-ruler", instance, token, "Não foi possível consultar o calendário da régua.");
  return {
    calendar(month: string, signal: AbortSignal) {
      return get<RulerDay[]>("/calendar", { month }, signal);
    },
    async execute(selection: RulerSelection, signal: AbortSignal) {
      try {
        const response = await axios.post<{ data: RulerResult }>(base, selection, { headers, signal });
        return response.data.data;
      } catch (error) {
        if (axios.isCancel(error)) throw error;
        const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
        throw new Error(message || "Não foi possível gerar a régua.");
      }
    },
    async workbook(snapshotId: string, signal: AbortSignal) {
      try {
        const response = await axios.get<Blob>(base + "/" + encodeURIComponent(snapshotId) + "/workbook", {
          headers, responseType: "blob", signal,
        });
        return response.data;
      } catch (error) {
        if (axios.isCancel(error)) throw error;
        if (axios.isAxiosError(error) && error.response?.status === 404)
          throw new Error("O resultado expirou. Gere a régua novamente para exportar.");
        throw new Error("Não foi possível baixar o Excel da régua.");
      }
    },
  };
}
