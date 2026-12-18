"use client";

import { Button } from "@mui/material";
import { useCallback, useState } from "react";
import { FilterChipBar, UiIcon, type AppliedFilterChip } from "@/lib/ui-system";
import { searchCrmMonitor } from "./crm-monitor-data";
import {
  type CrmDraft, dateFields, dates, emptyCrmDraft, exceptionFields, exceptionOptions, exceptions,
  formatCrmDate, lookupFields, money, moneyFields, statusFields, statuses, toCrmFilters,
} from "./filter-values";
import { CrmFilterPanel } from "./filter-panel";
import ReadonlyCustomerPanel from "../(components)/readonly-customer-panel";
import MonitorResults, { CustomerNameButton } from "./monitor-results";
import { useCrmMonitorQuery } from "./use-crm-monitor-query";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function CrmSearch({ instance }: { instance: string }) {
  const [applied, setApplied] = useState(emptyCrmDraft);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const load = useCallback((page: number, pageSize: number, signal: AbortSignal) =>
    searchCrmMonitor(instance, toCrmFilters(applied), page, pageSize, signal), [instance, applied]);
  const state = useCrmMonitorQuery(load);

  const apply = (next: CrmDraft) => {
    toCrmFilters(next);
    setApplied(next);
    state.setPage(1);
    setFiltersOpen(false);
  };
  const chips = customerChips(applied, apply);
  return (
    <>
      <div className="ip-actions flex shrink-0 flex-wrap gap-2">
        <Button startIcon={<UiIcon name="filter" scale="toolbar" />} variant="outlined" onClick={() => setFiltersOpen(true)}>
          Filtros
        </Button>
        <Button onClick={state.refresh} disabled={state.isLoading || state.rateLimited}>Atualizar lista</Button>
        {state.data && <p role="status" className="ip-muted text-sm">{state.totalCount.toLocaleString("pt-BR")} {state.totalCount === 1 ? "cliente" : "clientes"}</p>}
      </div>
      <FilterChipBar items={chips} maxVisible={6} onShowAll={() => setFiltersOpen(true)} onClearAll={() => apply(emptyCrmDraft())} />
      <MonitorResults state={state} label="Clientes encontrados" empty="Nenhum cliente encontrado">
        <table aria-label="Clientes encontrados" className="ip-table min-w-max w-full text-left text-sm">
          <thead>
            <tr>
              {["Cliente", "Código CRM", "Código ERP", "Cidade / UF", "Operador", "Segmento", "Última compra cadastrada", "Potencial de compra", "Saldo disponível"].map((heading) =>
                <th scope="col" key={heading}>{heading}</th>)}
            </tr>
          </thead>
          <tbody>
            {state.data?.items.map((row) => (
              <tr key={row.customerId}>
                <th scope="row"><CustomerNameButton id={row.customerId} name={row.customerName} query={applied.customerName} onOpen={setCustomerId} /></th>
                <td>{row.customerId}</td>
                <td>{row.erpCode || "—"}</td>
                <td>{[row.city, row.state].filter(Boolean).join(" · ") || "—"}</td>
                <td>{row.operatorName || "—"}</td>
                <td>{row.segmentName || "—"}</td>
                <td>{formatCrmDate(row.lastPurchaseAt)}</td>
                <td>{row.potential == null ? "—" : currency.format(row.potential)}</td>
                <td>{row.balance == null ? "—" : currency.format(row.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </MonitorResults>
      {filtersOpen && <CrmFilterPanel instance={instance} initial={applied} onApply={apply} onClose={() => setFiltersOpen(false)} />}
      {customerId !== null && <ReadonlyCustomerPanel id={customerId} onClose={() => setCustomerId(null)} />}
    </>
  );
}

function customerChips(draft: CrmDraft, apply: (draft: CrmDraft) => void): AppliedFilterChip[] {
  const chips: AppliedFilterChip[] = [];
  if (draft.customerName.trim()) {
    chips.push({ key: "name", label: `Razão social · ${draft.customerName.trim()}`, onDelete: () => apply({ ...draft, customerName: "" }) });
  }
  for (const field of lookupFields) {
    const missing = field.missing;
    if (missing && draft.missing.includes(missing) && field.missingLabel) {
      chips.push({ key: missing, label: field.missingLabel, onDelete: () => apply({ ...draft, missing: draft.missing.filter((value) => value !== missing) }) });
      continue;
    }
    const options = draft.lookups[field.kind] ?? [];
    for (const option of options) {
      chips.push({
        key: `${field.kind}:${option.id}`, label: `${field.label} · ${option.label}`,
        onDelete: () => apply({ ...draft, lookups: { ...draft.lookups, [field.kind]: options.filter((value) => value.id !== option.id) } }),
      });
    }
  }
  for (const key of statusFields) {
    const status = draft.statuses[key];
    if (!status || status === "all") continue;
    const options: Record<string, string> = statuses[key].options;
    chips.push({
      key, label: `${statuses[key].label} · ${options[status]}`,
      onDelete: () => apply({ ...draft, statuses: { ...draft.statuses, [key]: "all" } }),
    });
  }
  for (const key of dateFields) {
    const range = draft.dates[key];
    if (!range?.from && !range?.to) continue;
    chips.push({
      key, label: `${dates[key]} · ${formatCrmDate(range.from)} a ${formatCrmDate(range.to)}`,
      onDelete: () => apply({ ...draft, dates: { ...draft.dates, [key]: undefined } }),
    });
  }
  for (const key of moneyFields) {
    const range = draft.money[key];
    if (!range?.min.trim() && !range?.max.trim()) continue;
    chips.push({
      key, label: `${money[key]} · ${range.min || "—"} a ${range.max || "—"}`,
      onDelete: () => apply({ ...draft, money: { ...draft.money, [key]: undefined } }),
    });
  }
  for (const key of exceptionFields) {
    const status = draft.exceptions[key];
    if (!status || status === "all") continue;
    chips.push({
      key: `exception:${key}`, label: `${exceptions[key]} · ${exceptionOptions[status]}`,
      onDelete: () => apply({ ...draft, exceptions: { ...draft.exceptions, [key]: "all" } }),
    });
  }
  return chips;
}
