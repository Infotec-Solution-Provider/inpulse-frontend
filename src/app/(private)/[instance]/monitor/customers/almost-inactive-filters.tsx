"use client";

import { Button, Checkbox, FormControlLabel, TextField } from "@mui/material";
import { useCallback, useState } from "react";
import { OperationalPanel } from "@/lib/ui-system";
import TelephonyLookupDialog, { type LookupPageRequest } from "../telephony/components/lookup-dialog";
import { TelephonyLookupField } from "../telephony/components/filter-fields";
import { loadCrmMonitorOptions } from "./crm-monitor-data";
import { parseWarningDays } from "@/lib/inactivity-warning";
import type { AlmostInactiveFilters } from "./almost-inactive-data";

const catalogs = {
  unit: { label: "Unidade", kind: "inactivityUnits" },
  operator: { label: "Operador do agendamento", kind: "operators" },
} as const;
type Catalog = keyof typeof catalogs;

export default function AlmostInactiveFilterPanel({ instance, initial, onApply, onClose }: {
  instance: string;
  initial: AlmostInactiveFilters;
  onApply: (filters: AlmostInactiveFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [days, setDays] = useState(String(initial.fallbackDays));
  const [lookup, setLookup] = useState<Catalog>();
  const loadPage = useCallback((request: LookupPageRequest) => {
    if (!lookup) throw new Error("Selecione um filtro.");
    return loadCrmMonitorOptions(instance, catalogs[lookup].kind, request);
  }, [instance, lookup]);
  const parsed = parseWarningDays(days);

  return (
    <OperationalPanel open title={lookup ? catalogs[lookup].label : "Filtros de clientes quase inativos"}
      onClose={onClose} width={520}
      headerAction={lookup ? <Button size="small" onClick={() => setLookup(undefined)}>Voltar aos filtros</Button> : undefined}
      footer={!lookup && <>
        <Button onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="almost-inactive-filters" variant="contained" disabled={!parsed}>Aplicar filtros</Button>
      </>}>
      {lookup ? (
        <TelephonyLookupDialog embedded multiple={false} title={catalogs[lookup].label}
          initialSelection={draft[lookup] ? [draft[lookup]] : []} loadPage={loadPage}
          onConfirm={([choice]) => {
            setDraft({ ...draft, [lookup]: choice });
            setLookup(undefined);
          }}
          onClose={() => setLookup(undefined)}
        />
      ) : (
        <form className="grid gap-5" id="almost-inactive-filters" onSubmit={(event) => {
          event.preventDefault();
          if (parsed) onApply({ ...draft, fallbackDays: parsed });
        }}>
          {(["unit", "operator"] as const).map((key) => (
            <div key={key}>
              <TelephonyLookupField label={catalogs[key].label} selection={draft[key] ? [draft[key]] : []}
                multiple={false} onOpen={() => setLookup(key)} />
              {draft[key] && <Button size="small" onClick={() => setDraft({ ...draft, [key]: undefined })}>
                Remover {catalogs[key].label.toLowerCase()}
              </Button>}
            </div>
          ))}
          {draft.operator && <p className="ip-muted text-sm">
            A situação do cliente inclui também os retornos de outros operadores.
          </p>}
          <FormControlLabel label="Incluir cadastros inativos" control={
            <Checkbox size="small" checked={draft.registration === "all"}
              onChange={(_, checked) => setDraft({ ...draft, registration: checked ? "all" : "active" })} />
          } />
          <TextField size="small" label="Dias para unidades sem aviso" value={days}
            slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 10 } }}
            onChange={(event) => setDays(event.target.value)} error={!parsed}
            helperText={parsed
              ? "Preferência pessoal neste navegador e nesta empresa. O aviso configurado na unidade sempre prevalece."
              : "Informe um número inteiro positivo de até 2.147.483.647 dias."} />
        </form>
      )}
    </OperationalPanel>
  );
}
