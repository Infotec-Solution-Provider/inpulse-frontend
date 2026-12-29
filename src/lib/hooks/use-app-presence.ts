"use client";

import { useEffect, useRef } from "react";
import { USERS_URL } from "@/lib/user-monitor-config";
import { tokenSessionId } from "@/lib/auth-session";
import { crmSessionPresenceUrl, presenceHeaders } from "@/lib/crm-session-presence";

export default function useAppPresence(
  instance: string | null,
  token: string | null,
  tokenRef: { current: string | null },
  includeUserMonitor: boolean,
) {
  const leaveRef = useRef<(() => void) | null>(null);
  const sessionId = tokenSessionId(token);
  useEffect(() => {
    if (!instance || !sessionId || typeof crypto.randomUUID !== "function") return;
    const tabId = crypto.randomUUID();
    const body = JSON.stringify({ tabId });
    const urls = [crmSessionPresenceUrl];
    if (includeUserMonitor) urls.push(USERS_URL.replace(/\/$/, "") + "/api/monitor/users/presence");
    const headers = (token: string) => ({
      ...presenceHeaders(instance, token), "Content-Type": "application/json",
    });
    let active = true;
    let sentToken: string | null = null;
    let request: AbortController | undefined;
    const send = async () => {
      const token = tokenRef.current;
      if (!active || !token || tokenSessionId(token) !== sessionId || request) return;
      sentToken = token;
      const controller = new AbortController();
      request = controller;
      const deadline = window.setTimeout(() => controller.abort(), 10_000);
      try {
        await Promise.allSettled(urls.map((url) => fetch(url, {
          method: "POST",
          body,
          headers: headers(token),
          signal: controller.signal,
        })));
      } finally {
        window.clearTimeout(deadline);
        request = undefined;
      }
    };
    const leave = () => {
      if (!active) return;
      active = false;
      request?.abort();
      const latest = tokenRef.current;
      const logoutToken = latest && tokenSessionId(latest) === sessionId ? latest : sentToken;
      if (!sentToken || !logoutToken) return;
      for (const url of urls) {
        void fetch(url, {
          method: "DELETE",
          headers: headers(logoutToken),
          body,
          keepalive: true,
        }).catch(() => undefined);
      }
    };
    const visible = () => { if (document.visibilityState === "visible") void send(); };
    const interval = window.setInterval(send, 30_000);
    // Navigation and unmount age out naturally. Only a sign-out closes a login explicitly.
    leaveRef.current = leave;
    void send();
    window.addEventListener("online", send);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      request?.abort();
      if (leaveRef.current === leave) leaveRef.current = null;
      window.clearInterval(interval);
      window.removeEventListener("online", send);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [instance, includeUserMonitor, sessionId, tokenRef]);
  return leaveRef;
}
