"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { AppContext } from "@/app/(private)/[instance]/app-context";
import { SocketEventType, type SocketClient } from "@/lib/sdk-local";

const QRModal = dynamic(() => import("@/app/(private)/[instance]/(main)/qr-modal"), { ssr: false });
// Legacy socket events carry no expiry. Discard an abandoned code if refreshes stop.
const MAX_QR_AGE_MS = 90_000;

type Notice = { channel: string; createdAt: string; read: boolean };
type PendingQr = Notice & { qr: string; expiresAt: number };

const PairingContext = createContext<{
  items: Notice[];
  open: (channel: string) => void;
  markAllRead: () => void;
  qrFor: (channel: string) => string | undefined;
}>({ items: [], open: () => {}, markAllRead: () => {}, qrFor: () => undefined });

export const usePairingNotifications = () => useContext(PairingContext);

export function PairingNotificationsProvider({ socket, enabled, children }: {
  socket: SocketClient; enabled: boolean; children: ReactNode;
}) {
  const { openModal } = useContext(AppContext);
  const [pending, setPending] = useState<PendingQr[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const remove = (channel: string) => setPending(previous =>
      previous.some(item => item.channel === channel) ? previous.filter(item => item.channel !== channel) : previous);
    const unsubscribeQr = socket.subscribe(SocketEventType.WwebjsQr, ({ phone: channel, qr }: { phone: string; qr: string }) => {
      if (!channel || !qr) return;
      const now = Date.now();
      setPending(previous => {
        const existing = previous.find(item => item.channel === channel && item.expiresAt > now);
        const notice = { channel, qr, expiresAt: now + MAX_QR_AGE_MS,
          createdAt: existing?.createdAt ?? new Date(now).toISOString(), read: existing?.read ?? false };
        return [...previous.filter(item => item.channel !== channel), notice];
      });
    });
    const unsubscribeAuth = socket.subscribe(SocketEventType.WwebjsAuth, ({ phone }: { phone: string }) => remove(phone));
    const unsubscribeStatus = socket.subscribe(SocketEventType.WwebjsSessionStatus, ({ name, state }: { name: string; state: string }) => {
      if (state === "CONNECTED" || state === "LOGGED_OUT" || state === "ERROR") remove(name);
    });
    return () => { unsubscribeQr(); unsubscribeAuth(); unsubscribeStatus(); };
  }, [socket, enabled]);

  useEffect(() => {
    if (!pending.length) return;
    const firstExpiry = Math.min(...pending.map(item => item.expiresAt));
    const timer = window.setTimeout(() => {
      setPending(previous => previous.filter(item => item.expiresAt > Date.now()));
    }, Math.max(0, firstExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [pending]);

  const open = (channel: string) => {
    if (!pending.some(item => item.channel === channel && item.expiresAt > Date.now())) return;
    setPending(previous => previous.map(item => item.channel === channel ? { ...item, read: true } : item));
    openModal(<QRModal channel={channel} />);
  };
  const markAllRead = useCallback(() => setPending(previous => previous.map(item => ({ ...item, read: true }))), []);
  const qrFor = (channel: string) => pending.find(item => item.channel === channel && item.expiresAt > Date.now())?.qr;
  const items = pending.map(({ channel, createdAt, read }) => ({ channel, createdAt, read }));
  return <PairingContext.Provider value={{ items, open, markAllRead, qrFor }}>{children}</PairingContext.Provider>;
}
