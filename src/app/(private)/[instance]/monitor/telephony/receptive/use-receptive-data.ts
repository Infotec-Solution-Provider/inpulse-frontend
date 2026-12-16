"use client";

import { useEffect, useRef, useState } from "react";
import { TelephonyRefreshController } from "../refresh-controller";
import { receptiveError, searchReceptive, type ReceptiveFilters, type ReceptivePage } from "./receptive-api";

export default function useReceptiveData({
  instance, filters, page, pageSize, paused, autoRefresh, onPageOverflow,
}: {
  instance: string;
  filters: ReceptiveFilters;
  page: number;
  pageSize: number;
  paused: boolean;
  autoRefresh: boolean;
  onPageOverflow: (page: number) => void;
}) {
  const [result, setResult] = useState<{ key: string; data: ReceptivePage; at: number }>();
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const [busy, setBusy] = useState(true);
  const [retryAfter, setRetryAfter] = useState(0);
  const [now, setNow] = useState(Date.now);
  const controller = useRef<TelephonyRefreshController | null>(null);
  const auto = useRef(false);
  const current = useRef("");
  const key = JSON.stringify([filters, page, pageSize]);
  auto.current = autoRefresh && !paused;
  current.current = key;

  useEffect(() => {
    const refresh = new TelephonyRefreshController(
      kind => document.visibilityState !== "hidden" && (kind !== "auto" || auto.current),
      async (_kind, ticket) => {
        const stillCurrent = () => current.current === key && refresh.gate.isCurrent(ticket);
        setBusy(true);
        setRetryAfter(0);
        try {
          const data = await searchReceptive(instance, { filters, page, pageSize }, ticket.controller.signal);
          if (!stillCurrent()) return;
          const lastPage = Math.max(1, Math.ceil(data.totalCount / pageSize));
          if (page > lastPage) onPageOverflow(lastPage);
          else setResult({ key, data, at: Date.now() });
          setFailure(undefined);
        } catch (error) {
          if (!stillCurrent()) return;
          setNow(Date.now());
          setRetryAfter(refresh.gate.recordFailure(error));
          setFailure({
            key,
            message: receptiveError(error, "Não foi possível consultar o receptivo. Tente novamente."),
          });
        } finally {
          if (stillCurrent()) setBusy(false);
        }
      },
    );
    controller.current = refresh;
    setBusy(true);
    setRetryAfter(0);
    refresh.request("query");
    const timer = window.setInterval(() => refresh.request("auto"), 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        refresh.suspend();
        setBusy(false);
      } else {
        refresh.resume("auto");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller.current = null;
      refresh.dispose();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [filters, instance, key, onPageOverflow, page, pageSize]);

  useEffect(() => {
    const refresh = controller.current;
    if (!refresh || (autoRefresh && !paused)) return;
    refresh.pauseAutomatic();
    if (!refresh.busy && result?.key === key) setBusy(false);
  }, [autoRefresh, key, paused, result?.key]);

  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= retryAfter) window.clearInterval(timer);
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [retryAfter]);

  return {
    result: result?.key === key ? result.data : null,
    referenceDate: result?.data.referenceDate,
    lastUpdatedAt: result?.key === key ? result.at : null,
    error: failure?.key === key ? failure.message : null,
    busy,
    retrySeconds: Math.max(0, Math.ceil((retryAfter - now) / 1_000)),
    refresh: () => controller.current?.request("manual"),
  };
}
