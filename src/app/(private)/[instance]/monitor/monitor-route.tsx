"use client";

import { useEffect } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { MonitorProvider } from "./context";
import ConversationMonitor from "./conversations";
import TelephonyMonitor from "./telephony/components/telephony-monitor";

export default function MonitorRoute({ channel }: { channel: "conversations" | "telephony" }) {
  const { instance, user } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const allowed = channel === "conversations" || isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring);
  useEffect(() => {
    if (!loaded || !allowed || !instance || !user) return;
    try { localStorage.setItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${user.CODIGO}`, channel); }
    catch { /* Storage is optional. */ }
  }, [channel, loaded, allowed, instance, user]);
  if (!loaded) return <p role="status" className="p-5">Carregando permissões…</p>;
  if (!allowed) return <p role="alert" className="p-5">Monitoria de telefonia indisponível para esta instância.</p>;
  return <div className="flex min-h-full w-full min-w-0 flex-col lg:h-full lg:min-h-0">
    {channel === "conversations" ? <MonitorProvider><ConversationMonitor /></MonitorProvider> : <TelephonyMonitor />}
  </div>;
}
