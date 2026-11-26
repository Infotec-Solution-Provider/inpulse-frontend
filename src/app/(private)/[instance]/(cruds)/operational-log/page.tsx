"use client";

import { useCallback, useMemo, useState } from "react";
import { Alert, Button, Tab, Tabs } from "@mui/material";
import { Megaphone, UsersRound } from "lucide-react";
import { useAuthContext } from "@/app/auth-context";
import SelectCustomerInput from "@/lib/components/select-customer-input";
import {
  CrmPage, CrmToolbar, FilterChipBar, OperationalIconButton, UiIcon, type AppliedFilterChip,
} from "@/lib/ui-system";
import { LogDetailsPanel } from "./log-details";
import { LogFiltersPanel } from "./log-filters";
import { LogLoadError, LogLoadingState, LogTimeline } from "./log-timeline";
import {
  defaultLogFilters, fetchLogTimeline, formatLogDay, operatorLabel,
  operationLabel, resolveLogPeriod, sourceLabel, type LogCursor, type LogEvent, type LogFilters, type LogMode,
} from "./operational-log";
import { useLogPages } from "./use-log-pages";
import "./operational-log.css";

function LogView({ instance, token }: { instance: string; token: string }) {
  const context = useMemo(() => ({ instance, token }), [instance, token]);
  const [mode, setMode] = useState<LogMode>("customer");
  const [filters, setFilters] = useState(defaultLogFilters);
  const [panel, setPanel] = useState<"period" | "filters" | null>(null);
  const [selected, setSelected] = useState<LogEvent | null>(null);
  const [customerPickerKey, setCustomerPickerKey] = useState(0);

  const request = useCallback(
    (signal: AbortSignal, cursor: LogCursor | null) => fetchLogTimeline(context, mode, filters, signal, cursor),
    [context, mode, filters],
  );
  const { data, next, status, reload, loadMore } = useLogPages(request);

  function applyFilters(nextFilters: LogFilters, resetCustomer = false) {
    setSelected(null);
    setFilters(nextFilters);
    if (resetCustomer) setCustomerPickerKey((current) => current + 1);
  }

  function clearFilters() {
    applyFilters(defaultLogFilters(), mode === "customer");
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
  if (filters.customer) chips.push({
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
  if (filters.source) chips.push({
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
        <Tabs
          className="ip-log-tabs"
          value={mode}
          onChange={(_event, nextMode: LogMode) => switchMode(nextMode)}
          aria-label="Escopo do histórico"
        >
          <Tab id="log-tab-customer" aria-controls="log-tabpanel" value="customer" label="Clientes"
            icon={<UiIcon icon={UsersRound} scale="metadata" />} iconPosition="start" />
          <Tab id="log-tab-campaign" aria-controls="log-tabpanel" value="campaign" label="Campanhas"
            icon={<UiIcon icon={Megaphone} scale="metadata" />} iconPosition="start" />
        </Tabs>
        <div className="ip-log-toolbar">
          <CrmToolbar>
            {mode === "customer" && (
              <div className="ip-log-customer-search">
                <SelectCustomerInput
                  key={customerPickerKey}
                  label="Buscar cliente"
                  showDetails
                  defaultValue={filters.customer?.record}
                  onChange={(customer) => {
                    if (customer) {
                      applyFilters({
                        ...filters,
                        customer: {
                          id: customer.CODIGO,
                          label: customer.RAZAO || customer.FANTASIA || "Cliente #" + customer.CODIGO,
                          record: customer,
                        },
                      });
                    } else if (filters.customer) {
                      applyFilters({ ...filters, customer: null });
                    }
                  }}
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
          </CrmToolbar>
          <FilterChipBar items={chips} onShowAll={() => setPanel("filters")} onClearAll={clearFilters} />
        </div>
      </div>

      <section className="ip-log-results" id="log-tabpanel" role="tabpanel" aria-labelledby={currentTab}>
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
            <LogTimeline mode={mode} events={data} onSelect={setSelected} />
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

export default function OperationalLogPage() {
  const { user, instance, token, status } = useAuthContext();
  return (
    <CrmPage
      title="Histórico de alterações"
      description="Veja quem fez cada alteração e compare os valores gravados antes e depois."
    >
      {status === "loading" && <p role="status">Carregando sessão…</p>}
      {status === "authenticated" && user?.NIVEL !== "ADMIN" && <Alert severity="error">Acesso não autorizado.</Alert>}
      {status === "authenticated" && user?.NIVEL === "ADMIN" && token && instance && (
        <LogView key={instance + ":" + user.CODIGO + ":" + token} instance={instance} token={token} />
      )}
    </CrmPage>
  );
}
