"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { isUserMonitorEnabled } from "@/lib/user-monitor-config";

export default function MonitorPage() {
  const { instance, user } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const router = useRouter();
  useEffect(() => {
    if (!instance || !user || !loaded) return;
    let target = "conversations";
    try {
      const previous = localStorage.getItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${user.CODIGO}`);
      if (previous === "telephony" && isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring)) target = "telephony";
      if (previous === "users" && isUserMonitorEnabled(instance)) target = "users";
      if (previous === "customers" && isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers)) target = "customers";
      if (previous === "telephony/receptive" && isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring))
        target = "telephony/receptive";
    } catch { /* Storage is optional. */ }
    router.replace(`/${encodeURIComponent(instance)}/monitor/${target}`);
  }, [instance, user, loaded, parameters, router]);
  return <p role="status" className="p-5 text-sm text-slate-500">Carregando monitoria…</p>;
}
