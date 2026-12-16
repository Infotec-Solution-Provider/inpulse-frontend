"use client";

import type { AxiosInstance } from "axios";
import { useEffect, useRef, useState } from "react";
import { skipAuthInterceptors } from "@/lib/auth-session";

const HISTORY_UPDATED = "inpulse:whatsapp-call-history-updated";

export interface WhatsAppCallHistoryEntry {
  id: string;
  direction: "INCOMING" | "OUTGOING";
  video: boolean;
  startedAt: string;
  connectedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  hasRecording: boolean;
}

interface WhatsAppCallHistoryPage {
  canPlay: boolean;
  calls: WhatsAppCallHistoryEntry[];
  nextCursor?: string | null;
}

export function whatsappRecordingPath(chatId: number, callId: string) {
  return `/api/whatsapp/chats/${chatId}/calls/${encodeURIComponent(callId)}/recording`;
}

export function refreshWhatsAppCallHistory(chatId: number) {
  window.dispatchEvent(new CustomEvent(HISTORY_UPDATED, { detail: chatId }));
}

export function useWhatsAppCallHistory(api: AxiosInstance, chatId: number | null, token: string | null) {
  const scope = chatId && token ? `${chatId}:${token}` : null;
  const [result, setResult] = useState<({ scope: string } & WhatsAppCallHistoryPage) | null>(null);
  const loader = useRef<{ scope: string; load: (before?: string) => void } | null>(null);

  useEffect(() => {
    if (!scope || !chatId || !token) return;
    let controller: AbortController | undefined;
    const load = (before?: string) => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      void api.get<WhatsAppCallHistoryPage>(`/api/whatsapp/chats/${chatId}/calls/history`, {
        ...skipAuthInterceptors(),
        headers: { Authorization: `Bearer ${token}` },
        params: before ? { before } : undefined,
        signal,
      }).then(({ data }) => {
        if (signal.aborted || !Array.isArray(data?.calls)) return;
        setResult(current => ({
          ...data,
          scope,
          calls: before && current?.scope === scope ? [...current.calls, ...data.calls] : data.calls,
        }));
      }).catch(() => undefined);
    };
    const refresh = (event: Event) => {
      if ((event as CustomEvent<number>).detail === chatId) load();
    };
    loader.current = { scope, load };
    load();
    window.addEventListener(HISTORY_UPDATED, refresh);
    return () => {
      controller?.abort();
      window.removeEventListener(HISTORY_UPDATED, refresh);
      loader.current = null;
    };
  }, [api, chatId, scope, token]);

  const history = result?.scope === scope ? result : null;
  return {
    history,
    loadMore: () => {
      const current = loader.current;
      if (current?.scope === scope && history?.nextCursor) current.load(history.nextCursor);
    },
  };
}
