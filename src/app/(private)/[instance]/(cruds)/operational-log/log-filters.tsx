import { useEffect, useState, type FormEvent } from "react";
import { Alert, Autocomplete, Button, MenuItem, TextField } from "@mui/material";
import { OperationalPanel } from "@/lib/ui-system";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import {
  defaultLogFilters,
  fetchLogOperators,
  logOperations,
  logSources,
  operatorLabel,
  resolveLogPeriod,
  sourcesForMode,
  validateLogPeriod,
  type LogFilters,
  type LogMode,
  type LogPeriod,
  type OperatorOption,
} from "./operational-log";

export function LogFiltersPanel({ context, filters, mode, focusPeriod, registrationScope = false, onClose, onApply }: {
  context: CrmRequestContext;
  filters: LogFilters;
  mode: LogMode;
  focusPeriod: boolean;
  registrationScope?: boolean;
  onClose: () => void;
  onApply: (filters: LogFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [customerCode, setCustomerCode] = useState(String(filters.customer?.id ?? ""));
  const [dateError, setDateError] = useState<string | null>(null);
  const [customerError, setCustomerError] = useState(false);
  const [operatorOptions, setOperatorOptions] = useState<OperatorOption[]>([]);
  const [operatorStatus, setOperatorStatus] = useState<"loading" | "ready" | "error">("loading");
  const [operatorRetry, setOperatorRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    void fetchLogOperators(context, request.signal).then((next) => {
      if (request.signal.aborted) return;
      setOperatorOptions(next);
      setOperatorStatus("ready");
    }).catch(() => {
      if (!request.signal.aborted) setOperatorStatus("error");
    });
    return () => request.abort();
  }, [context, operatorRetry]);

  function changePeriod(period: LogPeriod) {
    setDraft((current) => ({ ...current, ...(period === "custom" ? {} : resolveLogPeriod(period)), period }));
    setDateError(null);
  }

  function changeDate(field: "from" | "to", value: string) {
    setDraft((current) => ({ ...current, [field]: value, period: "custom" }));
    setDateError(null);
  }

  function clearDraft() {
    setDraft(registrationScope
      ? { ...defaultLogFilters("last-30-days"), customer: filters.customer, source: filters.source }
      : defaultLogFilters());
    setCustomerCode("");
    setDateError(null);
    setCustomerError(false);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dates = draft.period === "custom" ? { from: draft.from, to: draft.to } : resolveLogPeriod(draft.period);
    const invalidDates = validateLogPeriod(dates);
    setDateError(invalidDates);
    if (registrationScope) {
      if (!invalidDates) onApply({ ...draft, ...dates });
      return;
    }
    const code = customerCode.trim();
    const customerId = mode === "customer" && code ? Number(code) : null;
    const invalidCustomer = customerId !== null && (!/^\d+$/.test(code) || !Number.isSafeInteger(customerId) || customerId < 1);
    setCustomerError(invalidCustomer);
    if (invalidDates || invalidCustomer) return;
    const customer = customerId === null ? null : draft.customer?.id === customerId
      ? draft.customer
      : { id: customerId, label: "Cliente #" + customerId };
    onApply({ ...draft, ...dates, customer });
  }

  return (
    <OperationalPanel
      open
      title="Filtros do histórico"
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button onClick={clearDraft}>Limpar filtros</Button>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="operational-log-filters" variant="contained">Aplicar filtros</Button>
        </>
      }
    >
      <form id="operational-log-filters" className="ip-log-filter-form" onSubmit={apply} noValidate>
        <fieldset className="ip-log-filter-group">
          <legend>Período</legend>
          <TextField
            select size="small" label="Intervalo" value={draft.period} autoFocus={focusPeriod}
            onChange={(event) => changePeriod(event.target.value as LogPeriod)}
          >
            <MenuItem value="last-7-days">Últimos 7 dias</MenuItem>
            <MenuItem value="last-30-days">Últimos 30 dias</MenuItem>
            <MenuItem value="custom">Personalizado</MenuItem>
          </TextField>
          <div className="ip-log-date-fields">
            <TextField
              size="small" type="date" label="De" value={draft.from} error={Boolean(dateError)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: draft.to || undefined } }}
              onChange={(event) => changeDate("from", event.target.value)}
            />
            <TextField
              size="small" type="date" label="Até" value={draft.to} error={Boolean(dateError)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: draft.from || undefined } }}
              onChange={(event) => changeDate("to", event.target.value)}
            />
          </div>
          {dateError && <Alert severity="error">{dateError}</Alert>}
        </fieldset>
        <fieldset className="ip-log-filter-group">
          <legend>Alteração</legend>
          {mode === "customer" && !registrationScope && (
            <TextField
              size="small" label="Código do cliente" value={customerCode}
              error={customerError}
              helperText={customerError ? "Informe um código de cliente válido." : "Aceita o código de um cadastro já excluído."}
              slotProps={{ htmlInput: { inputMode: "numeric" } }}
              onChange={(event) => {
                setCustomerCode(event.target.value);
                setCustomerError(false);
              }}
            />
          )}
          <Autocomplete
            size="small"
            options={operatorOptions}
            value={draft.operator}
            loading={operatorStatus === "loading"}
            loadingText="Carregando operadores…"
            noOptionsText="Nenhum operador encontrado"
            getOptionKey={(option) => option.CODIGO}
            getOptionLabel={operatorLabel}
            isOptionEqualToValue={(option, value) => option.CODIGO === value.CODIGO}
            onChange={(_event, operator) => setDraft((current) => ({ ...current, operator }))}
            renderInput={(params) => <TextField {...params} label="Operador" placeholder="Todos os operadores" />}
          />
          {operatorStatus === "error" && (
            <Alert
              severity="warning"
              action={<Button color="inherit" onClick={() => {
                setOperatorStatus("loading");
                setOperatorRetry((current) => current + 1);
              }}>Tentar novamente</Button>}
            >
              Não foi possível carregar os operadores.
            </Alert>
          )}
          <div className={registrationScope ? undefined : "ip-log-date-fields"}>
            <TextField fullWidth={registrationScope}
              select size="small" label="Operação" value={draft.operation}
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
              onChange={(event) => setDraft((current) => ({ ...current, operation: event.target.value as LogFilters["operation"] }))}
            >
              <MenuItem value="">Todas</MenuItem>
              {Object.entries(logOperations).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </TextField>
            {!registrationScope && <TextField
              select size="small" label="Origem" value={draft.source}
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
              onChange={(event) => setDraft((current) => ({ ...current, source: event.target.value as LogFilters["source"] }))}
            >
              <MenuItem value="">Todas</MenuItem>
              {sourcesForMode(mode).map((value) => <MenuItem key={value} value={value}>{logSources[value]}</MenuItem>)}
            </TextField>}
          </div>
        </fieldset>
      </form>
    </OperationalPanel>
  );
}
