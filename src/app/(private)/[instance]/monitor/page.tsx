"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";

export default function MonitorPage() {
  const { instance, user } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const router = useRouter();
  useEffect(() => {
    if (!instance || !user || !loaded) return;
    let target = "conversations";
    try {
      if (isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring) &&
          localStorage.getItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${user.CODIGO}`) === "telephony") target = "telephony";
    } catch { /* Storage is optional. */ }
    router.replace(`/${encodeURIComponent(instance)}/monitor/${target}`);
  }, [instance, user, loaded, parameters, router]);
  return <p role="status" className="p-5 text-sm text-slate-500">Carregando monitoria…</p>;
}
