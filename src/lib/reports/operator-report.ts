import axios from "axios";
import type { EntityOption } from "@/components/reports/SearchableEntityFilter";
import { defaultReportPeriod, validateReportPeriod, type ReportPeriod } from "./filters";

export interface OperatorFilters {
  period: ReportPeriod;
  operators: EntityOption[];
}

export function defaultOperatorFilters(): OperatorFilters {
  return { period: defaultReportPeriod(), operators: [] };
}

export function validateOperatorFilters(filters: OperatorFilters) {
  return (
    validateReportPeriod(filters.period) ??
    (filters.operators.length > 100 ? "Selecione até 100 operadores." : null)
  );
}

export function operatorIdsParam(operators: EntityOption[]) {
  return operators.length ? operators.map(({ id }) => id).join(",") : undefined;
}

export function reportDuration(seconds: number | null) {
  if (seconds === null) return "—";
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function reportCivilDateTime(value: string | null) {
  if (value === null) return "—";
  const [date, time] = value.split(" ");
  return `${date.split("-").reverse().join("/")} ${time}`;
}

const BASE = `${process.env.NEXT_PUBLIC_REPORTS_URL || "http://localhost:8006"}/api/reports`;

export function operatorReportGet(path: string, instance: string, token: string, fallback: string) {
  const headers = {
    Authorization: `Bearer ${token.replace(/^Bearer\s+/i, "")}`,
    "x-crm-instance": instance,
  };
  return async function get<T>(
    suffix: string,
    params: Record<string, unknown>,
    signal: AbortSignal,
  ) {
    try {
      const response = await axios.get<{ data: T }>(`${BASE}/${path}${suffix}`, {
        headers,
        params,
        signal,
      });
      return response.data.data;
    } catch (error) {
      if (axios.isCancel(error)) throw error;
      const message = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      throw new Error(message || fallback);
    }
  };
}
