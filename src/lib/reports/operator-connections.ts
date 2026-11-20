import type { EntityOptionsLoader } from "@/components/reports/SearchableEntityFilter";
import { operatorIdsParam, operatorReportGet, type OperatorFilters } from "./operator-report";

export interface ConnectionResult {
  rows: {
    id: string;
    operatorId: number;
    operator: string;
    startedAt: string;
    lastSeenAt: string;
    endedAt: string | null;
    resumedAt: string | null;
    observedSeconds: number | null;
    gapSeconds: number | null;
    status: "observing" | "silent" | "disconnected" | "gap" | "closed" | "invalid";
  }[];
  byOperator: { operatorId: number; operator: string; observedSeconds: number }[];
}

export function operatorConnectionsApi(instance: string, token: string) {
  const get = operatorReportGet(
    "operator-connections",
    instance,
    token,
    "Não foi possível consultar as conexões telefônicas.",
  );
  return {
    execute(filters: OperatorFilters, signal: AbortSignal) {
      return get<ConnectionResult>(
        "",
        { ...filters.period, operatorIds: operatorIdsParam(filters.operators) },
        signal,
      );
    },
    options(includeInactive: boolean): EntityOptionsLoader {
      return (search, page, signal) =>
        get<Awaited<ReturnType<EntityOptionsLoader>>>(
          "/options",
          { search, page, includeInactive },
          signal,
        );
    },
  };
}
