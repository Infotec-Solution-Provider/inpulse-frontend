import { createRoot } from "react-dom/client";
import { useRef, useState } from "react";
import { Button } from "@mui/material";
import { ThemeProvider, useThemeContext } from "../../src/app/theme-context";
import { PilotDesignProvider, CrmQueryProvider } from "../../src/lib/ui-system";
import SchedulesModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(schedules-modal)/schedules-modal";
import { AuthContext } from "./doubles";
import type { DialAgendaSchedule } from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(schedules-modal)/schedule-actions";
import { authSession } from "../../src/lib/auth-session";
import { useCrmQueryState } from "../../src/lib/ui-system/query-state";
import CustomerBusinessFiltersPanel from "../../src/lib/components/customer-business-filters";
import useCustomerBusinessFilterOptions from "../../src/lib/hooks/use-customer-business-filter-options";
import { createEmptyCustomerBusinessFilters } from "../../src/lib/types/customer-business-filters";

declare global {
  interface Window {
    schedulesHarness: {
      switchUser: (id: number) => void;
      switchTenant: (name: string) => void;
      dark: () => void;
      dialed: Array<Parameters<DialAgendaSchedule>[0]>;
      finishDial: (error?: string) => void;
      openedChat?: number;
    };
  }
}
function Harness() {
  const [open, setOpen] = useState(true),
    [userId, setUser] = useState(1),
    [instance, setInstance] = useState("suprimaxxi");
  const { setPreference } = useThemeContext();
  const dialed = useRef<Array<Parameters<DialAgendaSchedule>[0]>>([]);
  const pendingDial = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);
  const dial: DialAgendaSchedule = (schedule) => {
    const { scheduleId, channel, customerId, contactPhone } = schedule;
    dialed.current.push({ scheduleId, channel, customerId, contactPhone });
    return new Promise<void>((resolve, reject) => { pendingDial.current = { resolve, reject }; });
  };
  const token = `test-${instance}-${userId}`;
  authSession.setAccessToken(token);
  window.schedulesHarness = {
    switchUser: setUser,
    switchTenant: setInstance,
    dark: () => setPreference("dark"),
    dialed: dialed.current,
    openedChat: window.schedulesHarness?.openedChat,
    finishDial: (error) => {
      const pending = pendingDial.current;
      pendingDial.current = null;
      if (error) pending?.reject(new Error(error));
      else pending?.resolve();
    },
  };
  const content = (
    <>
      <Button onClick={() => setOpen(true)}>Consultar agendamentos</Button>
      {open && <SchedulesModal onClose={() => setOpen(false)}
        onDialSchedule={new URLSearchParams(location.search).has("actions") ? dial : undefined} />}
    </>
  );
  const user = {
    CODIGO: userId,
    NIVEL: "AMBOS",
    VISUALIZA_COMPRAS: new URLSearchParams(location.search).has("financial-denied") ? "NAO" : "SIM",
  };
  return (
    <AuthContext.Provider value={{ instance, token, user }}>
      <CrmQueryProvider scope={`${instance}:${userId}`}>
        {new URLSearchParams(location.search).has("legacy-query") && (
          <LegacyQuerySeed scope={`http://127.0.0.1:4193:${instance}:${userId}`} />
        )}
        {new URLSearchParams(location.search).has("shared-default") ? (
          <SharedDefaultPanel />
        ) : (
          <>
            {new URLSearchParams(location.search).has("legacy") ? (
              content
            ) : (
              <PilotDesignProvider>{content}</PilotDesignProvider>
            )}
          </>
        )}
      </CrmQueryProvider>
    </AuthContext.Provider>
  );
}
function LegacyQuerySeed({ scope }: { scope: string }) {
  useCrmQueryState(`operator-schedules:${scope}`, () => ({
    filters: {
      search: "Fantasma legado",
      profileLevel: "consolidado",
      interactionLevel: "interacao_alta",
      purchaseLevel: "muitas_compras",
      ageLevel: "cliente_novo",
      purchaseInterestLevel: "alto_interesse",
      repurchaseStatuses: ["red"],
    },
    page: 3,
    perPage: 50,
  }));
  return null;
}
function SharedDefaultPanel() {
  const [filters, setFilters] = useState(createEmptyCustomerBusinessFilters);
  const { options } = useCustomerBusinessFilterOptions();
  return <CustomerBusinessFiltersPanel filters={filters} onChange={setFilters} options={options} />;
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <Harness />
  </ThemeProvider>,
);
