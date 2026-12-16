import { useEffect, useMemo, useRef, useState } from "react";
import { readRequestLimitMessage } from "@/lib/utils/read-request-limit";
import { MonitorRequestGate } from "../request-gate";
import type { CrmMonitorPage } from "./crm-monitor-data";

export function useCrmMonitorQuery<Data extends CrmMonitorPage<unknown>>(
  load: (page: number, pageSize: number, signal: AbortSignal) => Promise<Data>,
) {
  const [page, setPage] = useState(1);
  const [pageSize, changePageSize] = useState(20);
  const [revision, setRevision] = useState(0);
  const request = useMemo(() => ({ load, page, pageSize, revision }), [load, page, pageSize, revision]);
  const [settled, setSettled] = useState<{ request: typeof request; data?: Data; error?: string }>();
  const [blockedUntil, setBlockedUntil] = useState(0);
  const gate = useRef(new MonitorRequestGate());

  useEffect(() => {
    if (!blockedUntil) return;
    const timer = window.setTimeout(() => setBlockedUntil(0), Math.max(0, blockedUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [blockedUntil]);

  useEffect(() => {
    const controller = gate.current;
    const timer = window.setTimeout(async () => {
      const ticket = controller.begin();
      if (!ticket) return;
      try {
        const data = await request.load(request.page, request.pageSize, ticket.controller.signal);
        if (!controller.isCurrent(ticket)) return;
        const lastPage = Math.max(1, Math.ceil(data.totalCount / request.pageSize));
        if (request.page > lastPage) setPage(lastPage);
        else setSettled({ request, data });
      } catch (failure) {
        if (!controller.isCurrent(ticket)) return;
        setBlockedUntil(controller.recordFailure(failure));
        setSettled({
          request,
          error: readRequestLimitMessage(failure) || "Não foi possível carregar a consulta. Tente novamente.",
        });
      } finally {
        controller.complete(ticket);
      }
    }, Math.max(0, controller.retryAfterUntil - Date.now()));
    return () => {
      window.clearTimeout(timer);
      controller.invalidate();
    };
  }, [request]);

  const current = settled?.request === request ? settled : undefined;
  return {
    data: current?.data,
    error: current?.error,
    isLoading: !current,
    rateLimited: blockedUntil > 0,
    refresh: () => setRevision((value) => value + 1),
    page,
    setPage,
    pageSize,
    setPageSize: (value: number) => {
      changePageSize(value);
      setPage(1);
    },
    totalCount: current?.data?.totalCount ?? 0,
  };
}
