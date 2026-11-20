import axios from "axios";
import type {
  EntityOption,
  EntityOptionsLoader,
} from "@/components/reports/SearchableEntityFilter";
import { defaultReportPeriod, validateReportPeriod, type ReportPeriod } from "./filters";

export type PauseView = "completed" | "open";

export interface PauseFilters {
  period: ReportPeriod;
  operators: EntityOption[];
  reason: EntityOption | null;
  view: PauseView;
}

export interface PauseResult {
  rows: {
    id: string;
    operatorId: number;
    operator: string;
    reasonId: number;
    reason: string;
    startedAt: string;
    endedAt: string | null;
    limitSeconds: number;
    durationSeconds: number | null;
    exceededSeconds: number | null;
    status: "open" | "completed" | "invalid";
  }[];
  byOperator: {
    operatorId: number;
    operator: string;
    count: number;
    seconds: number;
    exceededSeconds: number;
  }[];
}

export function defaultPauseFilters(view: PauseView): PauseFilters {
  return { period: defaultReportPeriod(), operators: [], reason: null, view };
}

export function validatePauseFilters(filters: PauseFilters) {
  return (
    validateReportPeriod(filters.period) ??
    (filters.operators.length > 100 ? "Selecione até 100 operadores." : null)
  );
}

const BASE = `${process.env.NEXT_PUBLIC_REPORTS_URL || "http://localhost:8006"}/api/reports/operator-pauses`;

export function operatorPausesApi(instance: string, token: string) {
  const headers = {
    Authorization: `Bearer ${token.replace(/^Bearer\s+/i, "")}`,
    "x-crm-instance": instance,
  };
  async function get<T>(suffix: string, params: Record<string, unknown>, signal: AbortSignal) {
    try {
      const response = await axios.get<{ data: T }>(BASE + suffix, { headers, params, signal });
      return response.data.data;
    } catch (error) {
      if (axios.isCancel(error)) throw error;
      const message = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      throw new Error(message || "Não foi possível consultar as pausas.");
    }
  }

  return {
    execute(filters: PauseFilters, signal: AbortSignal) {
      return get<PauseResult>(
        "",
        {
          ...filters.period,
          view: filters.view,
          operatorIds: filters.operators.length
            ? filters.operators.map(({ id }) => id).join(",")
            : undefined,
          reasonId: filters.reason?.id,
        },
        signal,
      );
    },
    options(kind: "operator" | "reason", includeInactive = false): EntityOptionsLoader {
      return (search, page, signal) =>
        get<{ options: EntityOption[]; hasMore: boolean }>(
          "/options",
          { kind, search, page, includeInactive },
          signal,
        );
    },
  };
}
