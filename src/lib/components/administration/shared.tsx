"use client";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Alert,
  Autocomplete,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  TextField,
} from "@mui/material";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  AdminOption,
  BlockDecision,
  PickerScope,
} from "@/lib/sdk-local/crm-administration.client";
import { StableResults, useStableResults } from "@/lib/ui-system/stable-results";
import {
  AdvancedCustomerPicker,
  type CustomerOption,
  type CustomerFilters,
} from "../advanced-customer-picker";
import { MAX_SELECTED, name, pageSelection, selectRows } from "../schedule-transfers/model";
import { Toggle } from "../schedule-transfers/shared";
import "../schedule-transfers/transfer.css";
import "./administration.css";

export type AdminDecision = { ids: number[]; version: string } & (
  | { mode: "release" }
  | { mode: "blocks"; decision: BlockDecision }
);
export type DecisionProps = {
  api: Client;
  disabled: boolean;
  initialCustomerId?: number;
  onSubmit: (decision: AdminDecision) => void;
  onDirty: (dirty: boolean) => void;
};

const groups = ["identity", "contact", "location", "registration", "commercial"] as const;
const contexts = {
  release: "Clientes para desfidelização",
  blocks: "Clientes com solicitações de bloqueio pendentes",
  "no-action": "Clientes sem ação no último atendimento concluído",
};

export function AdminCustomerFilter({
  api,
  scope,
  value,
  onChange,
  disabled,
}: {
  api: Client;
  scope: PickerScope;
  value: CustomerOption[];
  onChange: (next: CustomerOption[]) => void;
  disabled: boolean;
}) {
  const { mode } = scope;
  const key = JSON.stringify(scope);
  const load = useCallback(
    (filters: CustomerFilters, page: number) => api.customerPicker(scope, filters, page),
    [api, scope],
  );
  return (
    <AdvancedCustomerPicker
      loadCatalog={api.customerFilterOptions}
      key={key}
      value={value}
      onChange={onChange}
      load={load}
      groups={groups}
      multiple
      maxSelections={1000}
      countLabels={mode === "blocks" ? ["solicitação", "solicitações"] : false}
      context={contexts[mode] + " · Filtros da tela aplicados"}
      disabled={disabled}
    />
  );
}

export function AdminLookup({
  api,
  kind,
  label,
  value,
  onChange,
  disabled,
}: {
  api: Client;
  kind: "operators" | "campaigns";
  label: string;
  value: AdminOption | null;
  onChange: (next: AdminOption | null) => void;
  disabled: boolean;
}) {
  const [input, setInput] = useState<string | null>(null),
    [open, setOpen] = useState(false);
  const search = input?.trim() ?? "";
  const query = useStableResults(
    useCallback(() => api.options(kind, search), [api, kind, search]),
    { scopeKey: kind, enabled: open && !disabled, debounceMs: search ? 200 : 0 },
  );
  return (
    <Autocomplete
      size="small"
      options={query.display?.items ?? []}
      value={value}
      disabled={disabled}
      open={open && !disabled}
      onOpen={() => setOpen(true)}
      onClose={() => {
        setOpen(false);
        setInput(null);
      }}
      inputValue={input ?? (value ? name(value.name) : "")}
      onInputChange={(_, str, reason) => setInput(reason === "input" ? str : null)}
      onChange={(_, item) => {
        onChange(item);
        setInput(null);
      }}
      getOptionKey={(item) => item.id}
      getOptionLabel={(item) => name(item.name)}
      getOptionDisabled={() => !query.data}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      filterOptions={(items) => items}
      openText="Abrir"
      closeText="Fechar"
      clearText="Limpar"
      loading={query.loading}
      loadingText="Consultando…"
      noOptionsText={
        query.failed ? "Consulta indisponível. Reabra para tentar novamente." : "Nenhum resultado"
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={query.data?.hasMore ? "Digite para refinar os resultados" : undefined}
        />
      )}
    />
  );
}

type CursorPage<T> = { items: T[]; nextAfter: number | null };
export function useAdminPages<T extends { id: number }>(
  load: (after: number) => Promise<CursorPage<T>>,
  scopeKey: string | number,
) {
  const [history, setHistory] = useState<{ load: typeof load; cursors: number[] }>();
  const [revision, setRevision] = useState(0);
  const started = !!history;
  const cursors = history?.load === load ? history.cursors : [0];
  const after = cursors[cursors.length - 1]!,
    page = cursors.length;
  const request = useCallback(async () => ({ ...(await load(after)), page }), [load, after, page]);
  const query = useStableResults(request, { enabled: started, scopeKey, revision });
  const consult = useCallback(() => {
    setHistory({ load, cursors: [0] });
    setRevision((n) => n + 1);
  }, [load]);
  const reset = useCallback(() => setHistory(undefined), []);
  function onPage(next: number) {
    if (!query.data) return;
    if (next === page - 1 && page > 1) setHistory({ load, cursors: cursors.slice(0, -1) });
    if (next === page + 1 && query.data.nextAfter != null)
      setHistory({ load, cursors: [...cursors, query.data.nextAfter] });
  }
  return {
    query,
    page: query.display?.page ?? 1,
    hasNext: query.display?.nextAfter != null,
    onPage,
    consult,
    started,
    reset,
  };
}

type AdminListProps<T> = {
  query: { loading: boolean; refreshing: boolean; failed: boolean; retry: () => void };
  rows: T[];
  selected: T[];
  onSelect: (next: T[]) => void;
  disabled: boolean;
  page: number;
  hasNext: boolean;
  onPage: (next: number) => void;
  label: string;
  rowLabel: (item: T) => string;
  renderRow: (item: T) => ReactNode;
  details: (item: T) => ReactNode;
  children?: ReactNode;
  notice?: ReactNode;
  selectLabel?: string;
  errorText?: string;
};

export function AdminList<T extends { id: number }>({
  query,
  rows,
  selected,
  onSelect,
  disabled,
  page,
  hasNext,
  onPage,
  label,
  rowLabel,
  renderRow,
  details,
  children,
  notice,
  selectLabel = "Selecionar registros exibidos",
  errorText = "Não foi possível consultar os registros.",
}: AdminListProps<T>) {
  const uid = useId(),
    scroller = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<number[]>([]);
  const locked = disabled || query.loading || query.failed;
  const { all, some, elsewhere, overLimit } = pageSelection(selected, rows);
  const ids = useMemo(() => new Set(selected.map((item) => item.id)), [selected]);
  useLayoutEffect(() => {
    if (!query.loading) {
      scroller.current?.scrollTo(0, 0);
      setExpanded((previous) => (previous.length ? [] : previous));
    }
  }, [query.loading, page]);
  const allOpen = !!rows.length && rows.every((row) => expanded.includes(row.id));
  return (
    <>
      <div className="st-between st-pad adm-tools">
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Checkbox
              size="small"
              disabled={locked || overLimit || !rows.length}
              checked={all}
              indeterminate={some}
              onChange={(_, v) => onSelect(selectRows(selected, rows, v))}
            />
          }
          label={selectLabel}
        />
        <div className="st-row">
          <span className="st-meta" aria-live="polite" aria-busy={query.loading}>
            {rows.length} {rows.length === 1 ? "registro" : "registros"} nesta página
          </span>
          <Button
            size="small"
            disabled={locked || !rows.length}
            onClick={() => setExpanded(allOpen ? [] : rows.map((row) => row.id))}
          >
            {allOpen ? "Recolher detalhes" : "Exibir detalhes"}
          </Button>
        </div>
      </div>
      <StableResults
        className="st-pending adm-results"
        label={"Consultando " + label.toLowerCase()}
        loading={query.loading}
        refreshing={query.refreshing}
      >
        <div ref={scroller} className="st-pending-scroll" role="region" aria-label={label}>
          {query.failed ? (
            <Alert
              severity="error"
              action={
                <Button disabled={disabled} color="inherit" onClick={query.retry}>
                  Tentar novamente
                </Button>
              }
            >
              {errorText}
            </Alert>
          ) : !rows.length ? (
            <div className="st-empty">Nenhum registro encontrado.</div>
          ) : (
            rows.map((row) => {
              const checked = ids.has(row.id),
                open = expanded.includes(row.id),
                id = uid + "-" + row.id;
              return (
                <div key={row.id} className={"st-line" + (checked ? " st-active" : "")}>
                  <div className="adm-line">
                    <Checkbox
                      size="small"
                      checked={checked}
                      inputProps={{ "aria-label": "Selecionar " + rowLabel(row) }}
                      disabled={locked || (!checked && ids.size >= MAX_SELECTED)}
                      onChange={(_, v) => onSelect(selectRows(selected, [row], v))}
                    />
                    <div className="adm-item">{renderRow(row)}</div>
                    <Toggle
                      controls={id}
                      label={"Detalhes de " + rowLabel(row)}
                      open={open}
                      onClick={() =>
                        setExpanded(
                          open ? expanded.filter((n) => n !== row.id) : [...expanded, row.id],
                        )
                      }
                    />
                  </div>
                  <div id={id} hidden={!open} className="adm-details">
                    {open && details(row)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </StableResults>
      {overLimit && (
        <Alert severity="info">
          Para marcar a página inteira, reduza a seleção. O limite por operação é de {MAX_SELECTED}{" "}
          itens.
        </Alert>
      )}
      {notice}
      <div className="st-between st-foot">
        <div className="st-row">
          <strong aria-live="polite">
            {selected.length} de {MAX_SELECTED} selecionados
          </strong>
          {!!elsewhere && <span className="st-meta">{elsewhere} fora da página atual</span>}
          {!!selected.length && (
            <Button size="small" disabled={disabled} onClick={() => onSelect([])}>
              Limpar seleção
            </Button>
          )}
        </div>
        <div className="st-row">
          <IconButton
            size="small"
            aria-label="Página anterior"
            disabled={locked || page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft size={18} />
          </IconButton>
          <span className="st-meta">Página {page}</span>
          <IconButton
            size="small"
            aria-label="Próxima página"
            disabled={locked || !hasNext}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight size={18} />
          </IconButton>
        </div>
        {children}
      </div>
    </>
  );
}
