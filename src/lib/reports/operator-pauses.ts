import type {
  EntityOption,
  EntityOptionsLoader,
} from "@/components/reports/SearchableEntityFilter";
import {
  defaultOperatorFilters,
  operatorIdsParam,
  operatorReportGet,
  validateOperatorFilters,
  type OperatorFilters,
} from "./operator-report";

export type PauseView = "completed" | "open";

export interface PauseFilters extends OperatorFilters {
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
  return { ...defaultOperatorFilters(), reason: null, view };
}

export const validatePauseFilters = validateOperatorFilters;

export function operatorPausesApi(instance: string, token: string) {
  const get = operatorReportGet(
    "operator-pauses",
    instance,
    token,
    "Não foi possível consultar as pausas.",
  );
  return {
    execute(filters: PauseFilters, signal: AbortSignal) {
      return get<PauseResult>(
        "",
        {
          ...filters.period,
          view: filters.view,
          operatorIds: operatorIdsParam(filters.operators),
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
