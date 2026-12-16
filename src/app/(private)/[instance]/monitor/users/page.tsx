"use client";

import { useEffect } from "react";
import { useAuthContext } from "@/app/auth-context";
import { isUserMonitorEnabled } from "@/lib/user-monitor-config";
import UserMonitor from "./user-monitor";

export default function Page() {
  const { instance, user, token, impersonating } = useAuthContext();
  const enabled = isUserMonitorEnabled(instance) && user?.NIVEL === "ADMIN" && !impersonating && Boolean(token);
  useEffect(() => {
    if (!enabled || !user) return;
    try { localStorage.setItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${user.CODIGO}`, "users"); }
    catch { /* Preferences are optional. */ }
  }, [enabled, instance, user]);

  if (!enabled || !user) return <p role="alert" className="p-5">Monitoria de usuários indisponível para esta sessão.</p>;
  return <UserMonitor instance={instance} key={JSON.stringify([instance, user.CODIGO, user.SETOR, user.NIVEL])} />;
}
