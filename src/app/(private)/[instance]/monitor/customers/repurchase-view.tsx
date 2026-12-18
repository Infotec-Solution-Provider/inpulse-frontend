"use client";
import { SearchHighlight } from "@/lib/components/search-highlight";

import { Button, MenuItem, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useCallback, useState } from "react";
import { FilterChipBar, UiIcon, type AppliedFilterChip } from "@/lib/ui-system";
import { searchRepurchase } from "./crm-monitor-data";
import { RepurchaseFilterPanel } from "./filter-panel";
import {
  emptyDateRange, emptyRepurchaseDraft, formatCrmDate, toRepurchaseFilters,
  type RepurchaseDraft, type RepurchaseView, type RepurchaseWindow,
} from "./filter-values";
import ReadonlyCustomerPanel from "../(components)/readonly-customer-panel";
import MonitorResults, { CustomerNameButton } from "./monitor-results";
import { useCrmMonitorQuery } from "./use-crm-monitor-query";

export default function Repurchase({ instance }: { instance: string }) {
  const [applied, setApplied] = useState(emptyRepurchaseDraft);
  const [view, setView] = useState<RepurchaseView>("overdue");
  const [windowDays, setWindowDays] = useState<RepurchaseWindow>(7);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const load = useCallback((page: number, pageSize: number, signal: AbortSignal) =>
    searchRepurchase(instance, toRepurchaseFilters(applied, view, windowDays), page, pageSize, signal),
    [instance, applied, view, windowDays]);
  const state = useCrmMonitorQuery(load);

  const apply = (filters: RepurchaseDraft) => {
    toRepurchaseFilters(filters, view, windowDays);
    setApplied(filters);
    state.setPage(1);
    setFiltersOpen(false);
  };
  const chips = repurchaseChips(applied, apply);
  return (
    <>
      <div className="ip-actions flex shrink-0 flex-wrap gap-2">
        <ToggleButtonGroup size="small" exclusive value={view} aria-label="Prazo de recompra"
          onChange={(_, value: RepurchaseView | null) => {
            if (!value) return;
            setView(value);
            state.setPage(1);
          }}>
          <ToggleButton value="overdue">Vencidas</ToggleButton>
          <ToggleButton value="upcoming">A vencer</ToggleButton>
        </ToggleButtonGroup>
        {view === "upcoming" && <TextField size="small" select label="Antecedência" value={windowDays}
          sx={{ minWidth: 110 }}
          onChange={(event) => {
            setWindowDays(Number(event.target.value) as RepurchaseWindow);
            state.setPage(1);
          }}>
          {[7, 15, 30].map((days) => <MenuItem key={days} value={days}>{days} dias</MenuItem>)}
        </TextField>}
        <Button startIcon={<UiIcon name="filter" scale="toolbar" />} variant="outlined" onClick={() => setFiltersOpen(true)}>
          Filtros
        </Button>
        <Button onClick={state.refresh} disabled={state.isLoading || state.rateLimited}>Atualizar lista</Button>
      </div>
      <FilterChipBar items={chips} onShowAll={() => setFiltersOpen(true)} onClearAll={() => apply(emptyRepurchaseDraft())} />
      {state.data && (
        <div role="status" className="ip-muted shrink-0 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>{state.totalCount.toLocaleString("pt-BR")} {state.totalCount === 1 ? "agenda" : "agendas"}</span>
          <span>{state.data.summary.customerCount.toLocaleString("pt-BR")} {state.data.summary.customerCount === 1 ? "cliente distinto" : "clientes distintos"}</span>
          <span>Data de referência {formatCrmDate(state.data.referenceDate)}</span>
          {state.data.summary.incompleteCount > 0 && (
            <span>Clientes com dados de recompra ausentes ou inválidos ({state.data.summary.incompleteCount.toLocaleString("pt-BR")})</span>
          )}
        </div>
      )}
      <MonitorResults state={state} label="Agendas de recompra" empty="Nenhuma agenda no prazo selecionado">
        <table aria-label="Agendas de recompra" className="ip-table min-w-max w-full text-left text-sm">
          <thead>
            <tr>
              {["Cliente", "Código ERP", "Operador da agenda", "Campanha", "Agenda", "Última compra cadastrada", "Prazo cadastrado", "Vencimento", "Situação"].map((heading) =>
                <th scope="col" key={heading}>{heading}</th>)}
            </tr>
          </thead>
          <tbody>
            {state.data?.items.map((row) => (
              <tr key={row.id}>
                <th scope="row"><CustomerNameButton id={row.customerId} name={row.customerName} query={applied.customerName} onOpen={setCustomerId} /></th>
                <td>{row.erpCode ? <SearchHighlight text={row.erpCode} query={applied.erpCode} /> : "—"}</td>
                <td>{row.operatorName || "—"}</td>
                <td>{row.campaignName || "—"}</td>
                <td>{formatCrmDate(row.scheduledAt)}</td>
                <td>{formatCrmDate(row.lastPurchaseAt)}</td>
                <td>{dayCount(row.periodDays)}</td>
                <td>{formatCrmDate(row.dueDate)}</td>
                <td>{row.daysUntilDue === 0 ? "Vence hoje" : row.daysUntilDue < 0
                  ? `${dayCount(Math.abs(row.daysUntilDue))} em atraso` : `Vence em ${dayCount(row.daysUntilDue)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </MonitorResults>
      {filtersOpen && <RepurchaseFilterPanel instance={instance} initial={applied} onApply={apply} onClose={() => setFiltersOpen(false)} />}
      {customerId !== null && <ReadonlyCustomerPanel id={customerId} onClose={() => setCustomerId(null)} />}
    </>
  );
}

function dayCount(days: number) {
  return `${days} ${days === 1 ? "dia" : "dias"}`;
}

function repurchaseChips(draft: RepurchaseDraft, apply: (draft: RepurchaseDraft) => void): AppliedFilterChip[] {
  const chips: AppliedFilterChip[] = [];
  if (draft.customer) {
    chips.push({ key: "customer", label: `Cliente · ${draft.customer.label}`, onDelete: () => apply({ ...draft, customer: undefined }) });
  }
  if (draft.erpCode.trim()) {
    chips.push({ key: "erp", label: `Código ERP · ${draft.erpCode.trim()}`, onDelete: () => apply({ ...draft, erpCode: "" }) });
  }
  if (draft.customerName.trim()) {
    chips.push({ key: "name", label: `Razão social · ${draft.customerName.trim()}`, onDelete: () => apply({ ...draft, customerName: "" }) });
  }
  if (draft.scheduled.from || draft.scheduled.to) {
    chips.push({
      key: "scheduled", label: `Agenda · ${formatCrmDate(draft.scheduled.from)} a ${formatCrmDate(draft.scheduled.to)}`,
      onDelete: () => apply({ ...draft, scheduled: emptyDateRange }),
    });
  }
  return chips;
}
