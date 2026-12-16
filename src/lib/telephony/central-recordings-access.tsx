"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { centralRecordingParameter, getCentralRecordingAccess } from "./central-recordings-api";
import type { RecordingSession } from "./call-recording-api";

type AccessState = "loading" | "allowed" | "denied" | "error";
type RecordingAccess = { state: AccessState; session: RecordingSession | null };
const defaultAccess: RecordingAccess = { state: "loading", session: null };
const RecordingAccessContext = createContext<RecordingAccess>(defaultAccess);

export function CentralRecordingAccessProvider({ children }: { children: ReactNode }) {
  const { user, token, instance } = useAuthContext();
  const { parameters, loaded } = useWhatsappContext();
  const delegation = parameters[centralRecordingParameter];
  const canCheck = Boolean(user && !isExternalOperator(user.NIVEL) && instance && token &&
    (user.NIVEL === "ADMIN" || delegation === "true"));
  const identity = canCheck ? `${instance}:${user?.CODIGO}` : null;
  const [access, setAccess] = useState<{ identity: string; token: string; delegation: string | undefined; state: AccessState } | null>(null);

  useEffect(() => {
    if (!identity || !token || !loaded) return;
    const controller = new AbortController();
    getCentralRecordingAccess({ instance, token }, controller.signal).then((enabled) => {
      if (!controller.signal.aborted) {
        setAccess({ identity, token, delegation, state: enabled ? "allowed" : "denied" });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setAccess({ identity, token, delegation, state: "error" });
    });
    return () => controller.abort();
  }, [identity, instance, token, delegation, loaded]);

  const state = !loaded ? "loading" : !identity ? "denied"
    : access && access.identity === identity && access.token === token && access.delegation === delegation
      ? access.state : "loading";

  return (
    <RecordingAccessContext.Provider value={{ state, session: state === "allowed" && token ? { token, instance } : null }}>
      {children}
    </RecordingAccessContext.Provider>
  );
}

export function useCentralRecordingAccess() {
  return useContext(RecordingAccessContext);
}
