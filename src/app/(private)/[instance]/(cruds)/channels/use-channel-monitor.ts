"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { SocketContext } from "@/app/(private)/[instance]/socket-context";
import { SocketEventType } from "@/lib/sdk-local";
import type { AxiosInstance } from "axios";
import type { Channel } from "./channel-sessions";
import type { SessionTopology } from "./session-topology";

export const clientsPath = "/api/whatsapp/session-monitor/clients";

export function useChannelMonitor(api: AxiosInstance) {
  const { socket } = useContext(SocketContext);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const { data } = await api.get<Channel[] | { data: Channel[] }>(clientsPath, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setChannels(Array.isArray(data) ? data : data.data);
        setError("");
        setRevision((value) => value + 1);
      }
    } catch {
      if (!controller.signal.aborted) setError("Falha ao atualizar os canais. Tente novamente.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [api]);
  useEffect(() => {
    void refresh();
    const visibleRefresh = () => {
      if (!document.hidden) void refresh();
    };
    let queued: ReturnType<typeof setTimeout> | undefined;
    const onStatus = () => {
      if (queued) return;
      queued = setTimeout(() => {
        queued = undefined;
        visibleRefresh();
      }, 300);
    };
    const unsubscribe = socket.subscribe(SocketEventType.WwebjsSessionStatus, onStatus);
    document.addEventListener("visibilitychange", visibleRefresh);
    const timer = window.setInterval(visibleRefresh, 30_000);
    return () => {
      request.current?.abort();
      window.clearInterval(timer);
      clearTimeout(queued);
      unsubscribe();
      document.removeEventListener("visibilitychange", visibleRefresh);
    };
  }, [refresh, socket]);
  return { channels, loading, error, revision, refresh };
}

interface Detail {
  clientId: number;
  channel?: Channel;
  topology?: SessionTopology;
  error?: string;
}
export function useChannelDetails(
  api: AxiosInstance,
  clientId: number | undefined,
  manage: boolean,
  revision: number,
) {
  const [detail, setDetail] = useState<Detail>();
  useEffect(() => {
    if (!clientId) return;
    const request = new AbortController();
    const path = clientsPath + "/" + clientId;
    const options = { signal: request.signal };
    void Promise.allSettled([
      api.get<Channel>(path, options),
      manage ? api.get<SessionTopology>(path + "/topology", options) : Promise.resolve(null),
    ]).then(([response, topology]) => {
      if (request.signal.aborted) return;
      setDetail({
        clientId,
        channel:
          response.status === "fulfilled" && response.value.data.id === clientId
            ? response.value.data
            : undefined,
        error:
          response.status === "rejected"
            ? "Falha ao atualizar o histórico desta sessão."
            : undefined,
        topology:
          topology.status === "fulfilled" && Array.isArray(topology.value?.data?.sessions)
            ? topology.value.data
            : undefined,
      });
    });
    return () => request.abort();
  }, [api, clientId, manage, revision]);
  return detail?.clientId === clientId ? detail : undefined;
}
