"use client";

import { useEffect, useRef, useState } from "react";
import {
  MonitorAccessDenied, userMonitor,
  type CustomerOverview, type Operator, type Period, type Presence, type Source, type WhatsAppOverview,
} from "@/lib/services/user-monitor.service";
import { orderedActivity, sources, type ActivityStream } from "./monitor-model";

function value<T>(result: PromiseSettledResult<T>): T | null {
  if (result.status === "fulfilled") return result.value;
  if (result.reason instanceof MonitorAccessDenied) throw result.reason;
  return null;
}

export type OverviewRow = Operator & {
  whatsapp?: WhatsAppOverview;
  presence?: Presence;
  customers?: CustomerOverview;
};
type Snapshot = {
  rows: OverviewRow[];
  scopeKey: string;
  observedAt: string;
  unavailable: string[];
  partial: string[];
};

export function useMonitorOverview(instance: string, period: Period, today: Period, historical: boolean, refresh: number) {
  const key = instance + "|" + period.from + "|" + period.to + "|" + historical + "|" + refresh;
  const [state, setState] = useState<{ key?: string; snapshot?: Snapshot; problem?: "access" | "network" }>({});
  useEffect(() => {
    let stopped = false;
    let request: AbortController | undefined;
    const load = async () => {
      if (request) return;
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      try {
        const roster = await userMonitor.scope(instance, signal);
        if (!Array.isArray(roster.users)) throw new Error("Equipe indisponível");
        const [whatsAppResult, presenceResult, customersResult] = await Promise.allSettled([
          userMonitor.whatsApp(instance, historical ? period : undefined, signal),
          historical ? Promise.resolve(null) : userMonitor.presence(instance, signal),
          userMonitor.customers(instance, historical ? period : today, signal),
        ]);
        const whatsApp = value(whatsAppResult);
        const presence = value(presenceResult);
        const customers = value(customersResult);
        const whatsappRows = new Map(whatsApp?.operators?.map((row) => [row.userId, row]));
        const presenceRows = new Map(presence?.users?.map((row) => [row.id, row]));
        const customersRows = new Map(customers?.operators?.map((row) => [row.userId, row]));
        const unavailable: string[] = [];
        const partial: string[] = [];
        const inspect = (name: string, status?: string) => {
          if (status === "unavailable") unavailable.push(name);
          if (status === "partial") partial.push(name);
        };
        if (!whatsApp) unavailable.push("WhatsApp");
        else {
          inspect("WhatsApp", historical ? undefined : whatsApp.coverage?.load);
          if (historical) {
            for (const coverage of Object.values(whatsApp.coverage?.displayedActivity ?? {})) inspect("WhatsApp", coverage);
          }
        }
        if (!historical && !presence) unavailable.push("Sessões do in.pulse");
        else inspect("Sessões do in.pulse", presence?.coverage);
        if (!customers) unavailable.push("Telefonia", "CRM");
        else {
          inspect("Telefonia", customers.coverage?.telephony);
          if (!historical) inspect("Estado do ramal", customers.coverage?.telephonyStatus);
          inspect("CRM", customers.coverage?.crm);
          if (!historical) inspect("Retornos", customers.coverage?.returns);
        }
        const rows = roster.users.map((operator) => ({
          ...operator,
          whatsapp: whatsappRows.get(operator.id),
          presence: presenceRows.get(operator.id),
          customers: customersRows.get(operator.id),
        }));
        const scopeKey = JSON.stringify([roster.scope, roster.sectorId, rows.map(({ id, sectorId }) => [id, sectorId])]);
        if (!stopped) setState({ key, snapshot: { rows, scopeKey, observedAt: new Date().toISOString(), unavailable: [...new Set(unavailable)], partial: [...new Set(partial)] } });
      } catch (error) {
        if (!stopped) setState({ key, problem: error instanceof MonitorAccessDenied ? "access" : "network" });
      } finally {
        request = undefined;
      }
    };
    void load();
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const interval = setInterval(tick, 45_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      request?.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [instance, period, today, historical, refresh, key]);
  return state.key === key ? state : {};
}

export function useMonitorActivity(instance: string, period: Period, operator: number | null, source: Source | "", enabled: boolean, refresh: number) {
  const [streams, setStreams] = useState<Partial<Record<Source, ActivityStream>>>({});
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);
  const active = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const selected = source ? [source] : sources;
  async function load(previous: typeof streams, epoch: number) {
    if (active.current || !enabled) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    const requestedSources = selected.filter((channel) => !previous[channel] || previous[channel]?.cursor || previous[channel]?.failed);
    const next = { ...previous };
    try {
      const results = await Promise.allSettled(requestedSources.map((channel) =>
        userMonitor.activity(instance, channel, period, operator, previous[channel]?.cursor ?? null, controller.signal)));
      for (const [index, channel] of requestedSources.entries()) {
        const existing = previous[channel];
        const page = value(results[index]);
        const coverage = page && (channel === "whatsapp" ? Object.values(page.coverage ?? {}) :
          [page.coverage?.[channel === "phone" ? "telephony" : "crm"]]);
        const unavailable = Boolean(coverage?.length && coverage.every((status) => status === "unavailable"));
        const items = [...(existing?.items ?? []), ...(page?.items ?? [])];
        next[channel] = page ? {
          items: unavailable ? [] : [...new Map(items.map((item) => [item.id, item])).values()],
          cursor: page.nextCursor,
          failed: false,
          partial: !unavailable && Boolean(coverage?.some((status) => status === "partial" || status === "unavailable")),
          unavailable,
        } : { items: existing?.items ?? [], cursor: existing?.cursor ?? null, failed: true, partial: false, unavailable: false };
      }
      if (generation.current === epoch) setStreams(next);
    } catch {
      if (generation.current === epoch) {
        setStreams({});
        setDenied(true);
      }
    } finally {
      if (active.current === controller) active.current = null;
      if (generation.current === epoch) setLoading(false);
    }
  }
  useEffect(() => {
    const epoch = ++generation.current;
    setDenied(false);
    setLoading(false);
    setStreams({});
    if (enabled) void load({}, epoch);
    return () => {
      generation.current++;
      active.current?.abort();
      active.current = null;
    };
    // Inputs describe one feed scope. loadMore is bound to the current streams.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance, period, operator, source, enabled, refresh]);
  const activeStreams = selected.flatMap((channel) => streams[channel] ?? []);
  return {
    items: orderedActivity(activeStreams),
    loading,
    denied,
    failed: selected.filter((channel) => streams[channel]?.failed),
    partial: selected.filter((channel) => streams[channel]?.partial),
    unavailable: selected.filter((channel) => streams[channel]?.unavailable),
    more: activeStreams.some((stream) => stream.cursor || stream.failed),
    loadMore: () => void load(streams, generation.current),
  };
}
