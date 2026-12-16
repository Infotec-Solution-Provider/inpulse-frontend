"use client";

import { useState } from "react";
import { Alert, CircularProgress } from "@mui/material";
import { CrmPage } from "@/lib/ui-system";
import { useCentralRecordingAccess } from "@/lib/telephony/central-recordings-access";
import { RecordingList } from "./recording-list";
import { RecordingFilters } from "./recording-filters";
import { defaultRecordingFilters } from "@/lib/telephony/central-recordings-format";
import type { RecordingSession } from "@/lib/telephony/call-recording-api";

function Central({ session }: { session: RecordingSession }) {
  const [query, setQuery] = useState(() => ({ filters: defaultRecordingFilters(), revision: 0 }));
  return (
    <>
      <RecordingFilters filters={query.filters}
        onApply={(filters) => setQuery((current) => ({ filters, revision: current.revision + 1 }))} />
      <RecordingList key={query.revision} filters={query.filters} session={session} />
    </>
  );
}

export default function CentralRecordingsPage() {
  const { state, session } = useCentralRecordingAccess();
  return (
    <CrmPage title="Gravações telefônicas" breadcrumbs={[{ label: "Monitoria" }, { label: "Gravações telefônicas" }]}>
      {state === "loading" && <CircularProgress size={22} aria-label="Conferindo acesso à Central" />}
      {state === "error" && <Alert severity="error">Não foi possível conferir o acesso à Central. Atualize a página para tentar novamente.</Alert>}
      {state === "denied" && <Alert severity="info">A Central de gravações está indisponível para esta sessão.</Alert>}
      {session && <Central key={session.instance} session={session} />}
    </CrmPage>
  );
}
