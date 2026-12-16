"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Tab, Tabs } from "@mui/material";
import { Megaphone, UsersRound } from "lucide-react";
import {
  CrmToolbar, FilterChipBar, OperationalIconButton, UiIcon, type AppliedFilterChip,
} from "@/lib/ui-system";
import { exportLog } from "./log-export";
import { LogDetailsPanel } from "./log-details";
import { LogCustomerSearch } from "./log-customer-search";
import { LogFiltersPanel } from "./log-filters";
import { LogRetention } from "./log-retention";
import { LogLoadError, LogLoadingState, LogTimeline } from "./log-timeline";
import {
  defaultLogFilters, fetchLogTimeline, formatLogDay, operatorLabel,
  operationLabel, resolveLogPeriod, sourceLabel, type CustomerSelection, type LogCursor,
  type LogEvent, type LogFilters, type LogMode,
} from "./operational-log";
import { useLogPages } from "./use-log-pages";
import "./operational-log.css";

function initialFilters(registrationCustomer?: CustomerSelection): LogFilters {
  return registrationCustomer ? {
    ...defaultLogFilters("last-30-days"),
    customer: registrationCustomer,
    source: "CLIENTES",
  } : defaultLogFilters();
}

export function LogView({ instance, token, operator, registrationCustomer }: {
  instance: string;
  token: string;
  operator?: number;
  registrationCustomer?: CustomerSelection;
}) {
  const context = useMemo(() => ({ instance, token }), [instance, token]);
  const exportController = useRef<AbortController | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  useEffect(() => () => exportController.current?.abort(), []);
  const [mode, setMode] = useState<LogMode>("customer");
  const [filters, setFilters] = useState(() => initialFilters(registrationCustomer));
  const [panel, setPanel] = useState<"period" | "filters" | null>(null);
  const [selected, setSelected] = useState<LogEvent | null>(null);
  const [customerPickerKey, setCustomerPickerKey] = useState(0);

  const request = useCallback(
    (signal: AbortSignal, cursor: LogCursor | null) => fetchLogTimeline(context, mode, filters, signal, cursor),
    [context, mode, filters],
  );
  const { data, next, status, reload, loadMore } = useLogPages(request);

  async function downloadHistory() {
    const controller = new AbortController();
    exportController.current = controller;
    setExporting(true);
    setExportError(false);
    try {
      await exportLog(context, mode, filters, controller.signal);
    } catch {
      if (!controller.signal.aborted) setExportError(true);
    } finally {
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  function applyFilters(nextFilters: LogFilters, resetCustomer = false) {
    setSelected(null);
    setFilters(registrationCustomer
      ? { ...nextFilters, customer: registrationCustomer, source: "CLIENTES" }
      : nextFilters);
    if (resetCustomer) setCustomerPickerKey((current) => current + 1);
  }

  function clearFilters() {
    applyFilters(initialFilters(registrationCustomer), mode === "customer" && !registrationCustomer);
  }

  function switchMode(nextMode: LogMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    applyFilters({ ...filters, customer: null, source: "" });
  }

  function refresh() {
    if (filters.period !== "custom") {
      const dates = resolveLogPeriod(filters.period);
      if (dates.to !== filters.to) {
        setFilters({ ...filters, ...dates });
        return;
      }
    }
    reload();
  }

  const chips: AppliedFilterChip[] = [];
  if (filters.customer && !registrationCustomer) chips.push({
    key: "customer",
    label: filters.customer.label,
    onDelete: () => applyFilters({ ...filters, customer: null }, true),
  });
  if (filters.operator) chips.push({
    key: "operator",
    label: "Operador: " + operatorLabel(filters.operator),
    onDelete: () => applyFilters({ ...filters, operator: null }),
  });
  if (filters.operation) chips.push({
    key: "operation",
    label: operationLabel(filters.operation),
    onDelete: () => applyFilters({ ...filters, operation: "" }),
  });
  if (filters.source && !registrationCustomer) chips.push({
    key: "source",
    label: sourceLabel(filters.source),
    onDelete: () => applyFilters({ ...filters, source: "" }),
  });

  const currentTab = "log-tab-" + mode;
  const periodLabel = formatLogDay(filters.from) + " – " + formatLogDay(filters.to);
  const countLabel = data.length === 1 ? "1 registro carregado" : data.length.toLocaleString("pt-BR") + " registros carregados";

  return (
    <div className="ip-operational-log">
      <div className="ip-log-controls">
        {!registrationCustomer && <Tabs
          className="ip-log-tabs"
          value={mode}
          onChange={(_event, nextMode: LogMode) => switchMode(nextMode)}
          aria-label="Escopo do histórico"
        >
          <Tab id="log-tab-customer" aria-controls="log-tabpanel" value="customer" label="Clientes"
            icon={<UiIcon icon={UsersRound} scale="metadata" />} iconPosition="start" />
          <Tab id="log-tab-campaign" aria-controls="log-tabpanel" value="campaign" label="Campanhas"
            icon={<UiIcon icon={Megaphone} scale="metadata" />} iconPosition="start" />
        </Tabs>}
        <div className="ip-log-toolbar">
          <CrmToolbar>
            {mode === "customer" && !registrationCustomer && (
              <div className="ip-log-customer-search">
                <LogCustomerSearch
                  key={customerPickerKey}
                  context={context}
                  value={filters.customer}
                  onChange={(customer) => applyFilters({ ...filters, customer })}
                />
              </div>
            )}
            <Button
              variant="outlined"
              size="small"
              aria-label="Período"
              aria-expanded={panel !== null}
              startIcon={<UiIcon name="calendar" scale="metadata" />}
              onClick={() => setPanel("period")}
            >
              {periodLabel}
            </Button>
            <Button
              variant="outlined"
              size="small"
              aria-expanded={panel !== null}
              startIcon={<UiIcon name="filter" scale="metadata" />}
              onClick={() => setPanel("filters")}
            >
              Filtros{chips.length > 0 && <span className="ip-log-filter-count">{chips.length}</span>}
            </Button>
            <OperationalIconButton label="Atualizar histórico" tooltip="Atualizar"
              disabled={status === "loading" || status === "loading-more"} onClick={refresh}>
              <UiIcon name="refresh" scale="toolbar" />
            </OperationalIconButton>
            <Button variant="outlined" size="small" onClick={downloadHistory}
              disabled={exporting || status !== "ready" || data.length === 0}>
              {exporting ? "Exportando…" : "Exportar CSV"}
            </Button>
            {!registrationCustomer && operator !== undefined && (
              <LogRetention context={context} operator={operator} onChanged={refresh} />
            )}
          </CrmToolbar>
          <FilterChipBar items={chips} onShowAll={() => setPanel("filters")} onClearAll={clearFilters} />
        </div>
      </div>

      {exportError && <Alert severity="error" onClose={() => setExportError(false)}>Não foi possível exportar o histórico completo. Tente novamente.</Alert>}
      {exporting && <p role="status">Preparando todos os registros e valores do período selecionado…</p>}
      <section className="ip-log-results" {...(registrationCustomer
        ? { "aria-label": "Alterações do cadastro" }
        : { id: "log-tabpanel", role: "tabpanel", "aria-labelledby": currentTab })}>
        {status === "loading" && <LogLoadingState label="Carregando histórico…" />}
        {status === "error" && <LogLoadError message="Não foi possível consultar o histórico." retry={reload} />}
        {status === "ready" && data.length === 0 && (
          <div className="ip-log-empty ip-empty-state" role="status">
            <span className="ip-empty-icon"><UiIcon name="empty" scale="empty" /></span>
            <h2>Nenhuma alteração encontrada</h2>
            <p>{chips.length ? "Ajuste o período ou limpe os filtros para ampliar a consulta." : "Sem registros no período selecionado."}</p>
            <div className="ip-actions">
              <Button variant="outlined" onClick={() => setPanel("period")}>Alterar período</Button>
              {chips.length > 0 && <Button onClick={clearFilters}>Limpar filtros</Button>}
            </div>
          </div>
        )}
        {data.length > 0 && (
          <>
            <div className="ip-log-results-heading">
              <h2>Alterações</h2>
              <span aria-live="polite">{countLabel}</span>
            </div>
            <LogTimeline mode={mode} events={data} onSelect={setSelected} showSubject={!registrationCustomer} />
            {status === "error-more" && <LogLoadError message="Não foi possível carregar mais registros." retry={loadMore} />}
            {next !== null && status !== "error-more" && (
              <div className="ip-log-more">
                <Button variant="outlined" disabled={status === "loading-more"} onClick={loadMore}>
                  {status === "loading-more" ? "Carregando registros…" : "Carregar mais registros"}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {panel && <LogFiltersPanel
        context={context} mode={mode} filters={filters} focusPeriod={panel === "period"}
        registrationScope={Boolean(registrationCustomer)}
        onClose={() => setPanel(null)}
        onApply={(nextFilters) => {
          applyFilters(nextFilters, filters.customer?.id !== nextFilters.customer?.id);
          setPanel(null);
        }}
      />}
      {selected && <LogDetailsPanel
        key={selected.CODIGOLOG} context={context} event={selected} mode={mode} onClose={() => setSelected(null)}
      />}
    </div>
  );
}
