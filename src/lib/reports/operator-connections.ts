import type { EntityOptionsLoader } from "@/components/reports/SearchableEntityFilter";
import { operatorIdsParam, operatorReportGet, type OperatorFilters } from "./operator-report";

export interface ConnectionQuality {
  segments: number;
  knownGaps: number;
  gapsWithoutReturn: number;
  silent: number;
  invalid: number;
}

export interface ConnectionTimelinePeriod {
  startDate: string;
  endDate: string;
  observedSeconds: number;
  operatorsWithTime: number;
}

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
  checkedAt?: string | null;
  analysis?: {
    totals: ConnectionQuality & {
      observedSeconds: number;
      operatorsObserved: number;
      overlapSeconds: number;
    };
    operators: (ConnectionQuality & {
      operatorId: number;
      operator: string;
      observedSeconds: number | null;
    })[];
    timeline: {
      granularity: "day" | "month" | "year" | "period";
      periods: ConnectionTimelinePeriod[] | null;
    };
  };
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
