"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthContext } from "@/app/auth-context";
import { skipAuthInterceptors } from "@/lib/auth-session";
import { useOptionalTelephony } from "@/lib/telephony/telephony-provider";
import { PilotDesignProvider } from "@/lib/ui-system/provider";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import WhatsAppCallPanel from "@/app/(private)/[instance]/(main)/(chat)/whatsapp-call-panel";

export interface IncomingCallOffer {
  id: string;
  clientId: number;
  chatId: number;
  name: string;
  video: boolean;
}

const IncomingCallsContext = createContext(false);
export const useGlobalIncomingCalls = () => useContext(IncomingCallsContext);
const offerKey = (offer: IncomingCallOffer) => `${offer.clientId}:${offer.id}`;

export function WhatsAppIncomingCallsProvider({ children }: { children: ReactNode }) {
  const { instance, user } = useContext(AuthContext);
  return <IncomingCalls key={`${instance}:${user?.CODIGO ?? ""}`}>{children}</IncomingCalls>;
}

function IncomingCalls({ children }: { children: ReactNode }) {
  const { token } = useContext(AuthContext);
  const { wppApi } = useWhatsappContext();
  const audioPreferences = useOptionalTelephony()?.audioPreferences;
  const api = wppApi.current.ax;
  const auth = useRef(token);
  auth.current = token;
  const authenticated = Boolean(token);
  const [offers, setOffers] = useState<IncomingCallOffer[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [panel, setPanel] = useState<IncomingCallOffer | null>(null);
  const finished = useRef(new Set<string>());

  useEffect(() => {
    if (!authenticated || !window.isSecureContext || typeof window.crypto?.randomUUID !== "function") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      const bearer = auth.current;
      if (!bearer) return;
      let delay = 2_000;
      try {
        const { data } = await api.get<{ offers: IncomingCallOffer[] }>("/api/whatsapp/calls/incoming", {
          ...skipAuthInterceptors(),
          headers: { Authorization: `Bearer ${bearer}` },
          signal: controller.signal,
          timeout: 7_000,
        });
        if (controller.signal.aborted) return;
        const next = Array.isArray(data?.offers) ? data.offers : [];
        setEnabled(Array.isArray(data?.offers));
        const keys = new Set(next.map(offerKey));
        for (const key of finished.current) {
          if (!keys.has(key)) finished.current.delete(key);
        }
        setOffers(next);
      } catch {
        if (controller.signal.aborted) return;
        setEnabled(false);
        setOffers([]);
        delay = 8_000;
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), delay);
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, authenticated]);

  useEffect(() => {
    if (!panel) setPanel(offers.find(offer => !finished.current.has(offerKey(offer))) ?? null);
  }, [offers, panel]);

  return (
    <IncomingCallsContext.Provider value={authenticated && (enabled || panel !== null)}>
      {children}
      {authenticated && panel && (
        <PilotDesignProvider className="fixed bottom-5 right-5 z-[1200] rounded-full bg-[var(--ip-surface)] p-2 shadow-lg">
          <WhatsAppCallPanel
            key={offerKey(panel)}
            api={api}
            token={token}
            chatId={panel.chatId}
            name={panel.name}
            audioPreferences={audioPreferences}
            incomingOffer={panel}
            onIncomingComplete={() => {
              finished.current.add(offerKey(panel));
              setPanel(null);
            }}
          />
        </PilotDesignProvider>
      )}
    </IncomingCallsContext.Provider>
  );
}
