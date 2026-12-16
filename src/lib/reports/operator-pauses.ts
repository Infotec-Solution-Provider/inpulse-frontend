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
import type { OperatorHistoryCoverage } from "./operator-logins";

export type PauseView = "completed" | "open";
export type PauseSource = "web" | "delphi";

export interface PauseFilters extends OperatorFilters {
  reason: EntityOption | null;
  view: PauseView;
  source: PauseSource;
}

export interface PauseResult {
  coverage?: OperatorHistoryCoverage;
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

export function defaultPauseFilters(view: PauseView, source: PauseSource = "web"): PauseFilters {
  return { ...defaultOperatorFilters(), reason: null, view, source };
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
          source: filters.source === "delphi" ? filters.source : undefined,
        },
        signal,
      );
    },
    options(
      kind: "operator" | "reason",
      includeInactive = false,
      source: PauseSource = "web",
    ): EntityOptionsLoader {
      return (search, page, signal) =>
        get<{ options: EntityOption[]; hasMore: boolean }>(
          "/options",
          { kind, search, page, includeInactive, source: source === "delphi" ? source : undefined },
          signal,
        );
    },
  };
}
