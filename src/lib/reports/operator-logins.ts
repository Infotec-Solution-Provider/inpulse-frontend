import type { EntityOption, EntityOptionsLoader } from "@/components/reports/SearchableEntityFilter";
import {
  operatorIdsParam,
  operatorReportGet,
  type OperatorFilters,
} from "./operator-report";

export interface OperatorHistoryCoverage {
  status: "available" | "empty" | "unavailable";
  earliest: string | null;
  latest: string | null;
}

export interface OperatorLoginResult {
  coverage: OperatorHistoryCoverage;
  rows: {
    id: string;
    operatorId: number;
    operator: string;
    startedAt: string;
    endedAt: string | null;
    durationSeconds: number | null;
    module: string | null;
    status: "completed" | "open" | "invalid";
  }[];
}

export function operatorLoginsApi(instance: string, token: string) {
  const get = operatorReportGet(
    "operator-logins",
    instance,
    token,
    "Não foi possível consultar o histórico de login do Delphi.",
  );
  return {
    execute(filters: OperatorFilters, signal: AbortSignal) {
      return get<OperatorLoginResult>(
        "",
        { ...filters.period, operatorIds: operatorIdsParam(filters.operators) },
        signal,
      );
    },
    options(includeInactive: boolean): EntityOptionsLoader {
      return (search, page, signal) =>
        get<{ options: EntityOption[]; hasMore: boolean }>(
          "/options",
          { search, page, includeInactive },
          signal,
        );
    },
  };
}
