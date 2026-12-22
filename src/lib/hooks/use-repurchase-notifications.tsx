"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  refreshRepurchase, repurchaseChanged, repurchaseService, type RepurchaseSummary,
} from "@/lib/services/repurchase.service";

type Seen = { pendingId: number; decision: string };

export function repurchaseNotices(summary: RepurchaseSummary, previous: Seen) {
  const decision = summary.latestDecision;
  const key = decision ? `${decision.decidedAt}:${decision.id}` : "";
  return {
    notifySupervisor: summary.canManage && summary.pendingCount > 0 && summary.latestPendingId > previous.pendingId,
    notifyRequester: Boolean(key && key !== previous.decision),
    seen: {
      pendingId: Math.max(previous.pendingId, summary.latestPendingId || 0),
      decision: key || previous.decision,
    },
  };
}

export function useRepurchaseNotifications(instance: string, userId?: number) {
  const scope = instance && userId ? `@inpulse/repurchase:${instance}:${userId}` : null;
  const [state, setState] = useState<{ scope: string; pending: boolean; enabled: boolean } | null>(null);
  useEffect(() => {
    if (!scope) {
      setState(null);
      return;
    }
    const url = `/${encodeURIComponent(instance)}/repurchase-requests`;
    const pendingToast = `${scope}:pending`;
    const decisionToast = `${scope}:decision`;
    let seen: Seen = { pendingId: 0, decision: "" };
    try {
      const stored = JSON.parse(localStorage.getItem(scope) || "null") as Seen | null;
      if (stored && Number.isSafeInteger(stored.pendingId) && typeof stored.decision === "string") seen = stored;
    } catch { /* The session can still track notices in memory. */ }
    let last: RepurchaseSummary | undefined;
    let request: AbortController | null = null;
    async function refresh(force: boolean) {
      if (!scope || document.hidden || (!force && (request || last?.enabled === false))) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const summary = await repurchaseService.summary(instance, controller.signal);
        if (controller.signal.aborted) return;
        const changed = last && (summary.pendingCount !== last.pendingCount ||
          summary.latestPendingId !== last.latestPendingId ||
          summary.latestDecision?.id !== last.latestDecision?.id || summary.enabled !== last.enabled ||
          summary.canManage !== last.canManage || summary.mode !== last.mode);
        last = summary;
        if (changed) window.dispatchEvent(new Event(repurchaseChanged));
        const pending = summary.pendingCount > 0;
        setState(previous => previous?.scope === scope && previous.pending === pending && previous.enabled === summary.enabled
          ? previous : { scope, pending, enabled: summary.enabled });
        if (!summary.pendingCount || !summary.enabled) toast.dismiss(pendingToast);
        if (!summary.enabled) return;
        const notices = repurchaseNotices(summary, seen);
        if (notices.notifySupervisor) {
          toast.info(
            <Link href={url} className="underline">Nova solicitação de agendamento fora da recompra. Ver pendências</Link>,
            { toastId: pendingToast, autoClose: 10000 },
          );
        }
        if (notices.notifyRequester && summary.latestDecision) {
          const { status, customerName } = summary.latestDecision;
          toast.info(
            <Link href={`${url}?status=${status}`} className="underline">
              Solicitação de agendamento para {customerName} {status === "APPROVED" ? "aprovada" : "recusada"}. Ver histórico
            </Link>,
            { toastId: decisionToast, autoClose: 10000 },
          );
        }
        if (seen.pendingId !== notices.seen.pendingId || seen.decision !== notices.seen.decision) {
          seen = notices.seen;
          try { localStorage.setItem(scope, JSON.stringify(seen)); } catch { /* Storage unavailable. */ }
        }
      } catch { /* A failed read does not clear pending requests. Retry when active. */ }
      finally { if (request === controller) request = null; }
    }
    const poll = () => { void refresh(false); };
    const force = () => { void refresh(true); };
    poll();
    const timer = window.setInterval(poll, 25000);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener(refreshRepurchase, force);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener(refreshRepurchase, force);
      toast.dismiss(pendingToast);
      toast.dismiss(decisionToast);
    };
  }, [scope, instance]);
  return state?.scope === scope ? state : null;
}
