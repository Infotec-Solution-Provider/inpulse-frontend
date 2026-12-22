"use client";

import { Button, Chip, IconButton, InputAdornment, MenuItem, TextField, Tooltip } from "@mui/material";
import { CalendarClock, ChevronDown, CircleCheck, ClockAlert, Info, RefreshCw, Search, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { SearchHighlight } from "@/lib/components/search-highlight";
import { UiIcon } from "@/lib/ui-system";
import ReadonlyCustomerPanel from "../(components)/readonly-customer-panel";
import { searchAlmostInactive } from "./crm-monitor-data";
import { formatCrmDate } from "./filter-values";
import MonitorResults, { CustomerNameButton } from "./monitor-results";
import { useCrmMonitorQuery } from "./use-crm-monitor-query";
import { useAlmostInactiveActions } from "./almost-inactive-actions";
import {
  defaultFilters, preferenceKey, readPreferredDays, scheduleLabels, scheduleSummary,
  type AlmostInactiveCustomer, type AlmostInactiveFilters,
} from "./almost-inactive-data";
import AlmostInactiveFilterPanel from "./almost-inactive-filters";
import styles from "./almost-inactive.module.css";

function dayCount(days: number) {
  return days === 1 ? "1 dia" : `${days} dias`;
}

export default function AlmostInactive({ instance, userId }: { instance: string; userId: number }) {
  const key = preferenceKey(instance, userId);
  const [filters, setFilters] = useState(() => defaultFilters(readPreferredDays(key)));
  const [search, setSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [customer, setCustomer] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const load = useCallback((page: number, pageSize: number, signal: AbortSignal) =>
    searchAlmostInactive(instance, filters, page, pageSize, signal), [instance, filters]);
  const state = useCrmMonitorQuery(load);
  const { data } = state;
  const actions = useAlmostInactiveActions({
    instance, resetKey: JSON.stringify([filters, Boolean(state.error)]), onUpdated: state.refresh,
  });

  useEffect(() => {
    if (!data) return;
    try {
      window.localStorage.setItem(key, String(filters.fallbackDays));
    } catch { /* The current view still keeps the applied value. */ }
  }, [data, filters.fallbackDays, key]);

  function apply(next: AlmostInactiveFilters) {
    setFilters(next);
    setSearch(next.search);
    state.setPage(1);
    setExpanded(new Set());
    setPanelOpen(false);
  }

  function toggle(id: number) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const activeFilters = Boolean(filters.unit || filters.operator || filters.registration === "all");
  return (
    <>
      <div className={styles.controls}>
        <form className={styles.search} role="search" onSubmit={(event) => {
          event.preventDefault();
          apply({ ...filters, search: search.trim() });
        }}>
          <TextField label="Pesquisar cliente" size="small" fullWidth value={search}
            placeholder="Nome, código CRM ou ERP"
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{
              htmlInput: { maxLength: 200 },
              input: { endAdornment: <InputAdornment position="end">
                {(search || filters.search) && <IconButton size="small" aria-label="Limpar pesquisa"
                  onClick={() => apply({ ...filters, search: "" })}><X size={16} /></IconButton>}
                <IconButton size="small" type="submit" aria-label="Pesquisar"><Search size={18} /></IconButton>
              </InputAdornment> },
            }} />
        </form>
        <TextField select label="Situação do retorno" size="small" value={filters.scheduleStatus}
          sx={{ minWidth: 185 }} onChange={(event) => apply({
            ...filters, scheduleStatus: event.target.value as AlmostInactiveFilters["scheduleStatus"],
          })}>
          {Object.entries(scheduleLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
        <Button variant="outlined" startIcon={<UiIcon name="filter" scale="toolbar" />}
          onClick={() => setPanelOpen(true)}>Filtros</Button>
        <Tooltip title="Atualizar lista"><span>
          <IconButton aria-label="Atualizar lista" disabled={state.isLoading || state.rateLimited} onClick={state.refresh}>
            <RefreshCw size={18} />
          </IconButton>
        </span></Tooltip>
        {actions.toolbar}
      </div>
      {activeFilters && <div className="flex flex-wrap gap-2">
        {filters.unit && <Chip size="small" label={`Unidade · ${filters.unit.label}`}
          onDelete={() => apply({ ...filters, unit: undefined })} />}
        {filters.operator && <Chip size="small" label={`Operador · ${filters.operator.label}`}
          onDelete={() => apply({ ...filters, operator: undefined })} />}
        {filters.registration === "all" && <Chip size="small" label="Incluindo cadastros inativos"
          onDelete={() => apply({ ...filters, registration: "active" })} />}
        <Button size="small" onClick={() => apply(defaultFilters(filters.fallbackDays))}>Limpar filtros</Button>
      </div>}
      <div className={styles.metrics} role="status">
        {data && <>
          <span><strong>{data.totalCount.toLocaleString("pt-BR")}</strong> {data.totalCount === 1 ? "cliente" : "clientes"}</span>
          <span><ClockAlert size={16} className={styles.alertIcon} />
            <strong>{data.summary.needsAttentionCount.toLocaleString("pt-BR")}</strong>
            {data.summary.needsAttentionCount === 1 ? "requer atenção" : "requerem atenção"}</span>
          <span><CircleCheck size={16} className={styles.successIcon} />
            <strong>{data.summary.onTimeCount.toLocaleString("pt-BR")}</strong> no prazo</span>
          {data.summary.incompleteCount > 0 && <Tooltip title="Fora da lista por falta de unidade, prazo, aviso válido ou última compra válida.">
            <span tabIndex={0}><Info size={15} />{data.summary.incompleteCount.toLocaleString("pt-BR")} sem cálculo</span>
          </Tooltip>}
        </>}
        <button className={styles.preference} type="button" onClick={() => setPanelOpen(true)}>
          <CalendarClock size={15} /> Sem aviso na unidade · {dayCount(filters.fallbackDays)}
        </button>
      </div>
      <MonitorResults state={state} label="Lista de clientes quase inativos" empty="Nenhum cliente no período de aviso">
        <div className={styles.container}>
          <table aria-label="Clientes quase inativos" className={styles.table}>
            <thead><tr>
              <th scope="col">Cliente</th>
              <th scope="col">Unidade</th>
              <th scope="col">Última compra</th>
              <th scope="col">Inatividade prevista</th>
              <th scope="col">Situação do retorno</th>
              <th scope="col" className={styles.right}>Ações</th>
            </tr></thead>
            <tbody>
              {data?.items.map((item) => {
                const id = item.customerId;
                const open = expanded.has(id);
                const count = item.schedules.length;
                return (
                  <Fragment key={id}>
                    <tr className={open ? styles.open : undefined}>
                      <td className={styles.customer}>
                        <div className={styles.identity}>
                          {actions.customerCheckbox(item)}
                          {count > 0 && <IconButton size="small" aria-expanded={open}
                            aria-label={`${open ? "Recolher" : "Expandir"} retornos de ${item.customerName}`}
                            onClick={() => toggle(id)}>
                            <ChevronDown size={18} className={open ? "" : "-rotate-90"} />
                          </IconButton>}
                          <div className="min-w-0">
                            <CustomerNameButton id={id} name={item.customerName} query={filters.search} onOpen={setCustomer} />
                            <small>#<SearchHighlight text={String(id)} query={filters.search} />
                              {item.erpCode && <> · ERP <SearchHighlight text={item.erpCode} query={filters.search} /></>}
                              {item.registration === "inactive" && <strong> · Cadastro inativo</strong>}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td data-label="Unidade">
                        {item.unitName || `#${item.unitId}`}{item.unitSource === "campaign" && <small>Via campanha</small>}
                        <small>Aviso {item.warningSource === "unit" ? "da unidade" : "pessoal"} · {dayCount(item.warningDays)}</small>
                      </td>
                      <td data-label="Última compra">{formatCrmDate(item.lastPurchaseAt)}</td>
                      <td data-label="Inatividade">
                        <strong>{item.daysLeft === 1 ? "Amanhã" : `Em ${dayCount(item.daysLeft)}`}</strong>
                        <small>{formatCrmDate(item.inactivityDate)}</small>
                      </td>
                      <td className={styles.status}><ScheduleStatus item={item} /></td>
                      <td className={styles.right}>
                        <div className={styles.rowActions}>
                          {count > 0 && <Button size="small" aria-expanded={open} onClick={() => toggle(id)}>
                            {count === 1 ? "1 ficha" : `${count} fichas`}
                          </Button>}
                          {actions.customerActions(item)}
                        </div>
                      </td>
                    </tr>
                    {open && count > 0 && <tr className={styles.detail}><td colSpan={6}>
                      <ul aria-label={`Retornos de ${item.customerName}`}>
                        {item.schedules.map((schedule) => (
                          <li key={schedule.scheduleId}>
                            <div className={styles.identity}>
                              {actions.scheduleCheckbox(item, schedule)}
                              <div><strong>#{schedule.scheduleId}</strong> · {schedule.campaignName || "Sem campanha"}</div>
                            </div>
                            <div>{schedule.operatorName || (schedule.operatorId === 0 ? "Agenda pública" : "Sem operador")}</div>
                            <div>{formatCrmDate(schedule.scheduledAt)}</div>
                            <span className={styles.tag} data-status={schedule.status}>{scheduleLabels[schedule.status]}</span>
                            <div className={styles.rowActions}>{actions.scheduleActions(item, schedule)}</div>
                          </li>
                        ))}
                      </ul>
                    </td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </MonitorResults>
      {panelOpen && <AlmostInactiveFilterPanel instance={instance} initial={filters} onApply={apply} onClose={() => setPanelOpen(false)} />}
      {customer !== null && <ReadonlyCustomerPanel id={customer} onClose={() => setCustomer(null)} />}
      {actions.dialogs}
    </>
  );
}

function ScheduleStatus({ item }: { item: AlmostInactiveCustomer }) {
  const { next, detail } = scheduleSummary(item);
  // Schedules arrive in chronological order. Prefer the nearest future return, then the last missed one.
  const featured = next ?? item.schedules.find((s) => s.status === "atOrAfterLimit")
    ?? item.schedules.findLast((s) => s.status === "overdue");
  return (
    <>
      <span className={styles.tag} data-status={next ? "onTime" : "needsAttention"}>
        {next ? "No prazo" : item.schedules.length ? "Precisa de atenção" : "Sem agendamento"}
      </span>
      {featured && <small>{formatCrmDate(featured.scheduledAt)}
        {featured.operatorName ? ` · ${featured.operatorName}` : featured.operatorId === 0 ? " · Agenda pública" : ""}</small>}
      {detail && <small>{detail}</small>}
    </>
  );
}
