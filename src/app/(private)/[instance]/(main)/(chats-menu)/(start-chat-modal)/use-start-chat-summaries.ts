import { useEffect, useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import type { WppContactWithCustomer } from "@/lib/sdk-local";
import ApiClient from "@/lib/sdk-local/api-client";
import { crmMutationConfig } from "@/lib/sdk-local/crm-request-context";
import type { StartChatCardModel, StartChatCardSummary } from "./start-chat-card.types";

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");

interface PageSummaries {
  contacts: WppContactWithCustomer[];
  model: StartChatCardModel;
  values: Map<number, StartChatCardSummary>;
  failed: boolean;
}

/** One request for the visible page. Never reuse a response after relinking a contact. */
export function useStartChatSummaries(
  contacts: WppContactWithCustomer[],
  model: StartChatCardModel,
  monitor: boolean,
  enabled: boolean,
) {
  const { instance, token } = useAuthContext();
  const [page, setPage] = useState<PageSummaries>();
  const [attempt, setAttempt] = useState(0);
  const ready = enabled && contacts.length > 0 && !!instance && !!token;
  useEffect(() => {
    if (!ready || !token || !instance) return;
    const controller = new AbortController();
    const { signal } = controller;
    const ids = contacts.map(({ id }) => id).join(",");
    client.ax
      .get<{ data: StartChatCardSummary[] }>("/api/whatsapp/contacts/start-chat-cards", {
        ...crmMutationConfig({ instance, token }),
        params: { ids, model, ...(monitor ? { monitor: true } : {}) },
        signal,
        timeout: 15_000,
      })
      .then(({ data }) => {
        if (signal.aborted) return;
        const values = new Map(data.data.map((row) => [row.contactId, row]));
        setPage({ contacts, model, values, failed: false });
      })
      .catch(() => {
        if (!signal.aborted) setPage({ contacts, model, values: new Map(), failed: true });
      });
    return () => controller.abort();
  }, [contacts, model, monitor, ready, instance, token, attempt]);

  const current = ready && page?.contacts === contacts && page.model === model ? page : undefined;
  return {
    values: current?.values,
    loading: ready && !current,
    failed: current?.failed,
    retry: () => {
      setPage(undefined);
      setAttempt((value) => value + 1);
    },
  };
}
