"use client";

import { isAxiosError } from "axios";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { StableResults, useStableResults } from "@/lib/ui-system/stable-results";
import { ActiveFilters, AdvancedFilters, filterSections } from "./filters";
import {
  type CustomerFilterGroup,
  type CustomerFilters,
  type CustomerOption,
  type CustomerPage,
  type FieldName,
  type FilterInput,
  type FilterValue,
  customerCriteria,
  hasValue,
  type LoadCatalog,
  customerLabels,
  filterError,
  place,
  selectCustomer,
  selectionText,
  shortName,
  updateFilter,
} from "./model";
import { appointmentCount, clientCount, CustomerRow, Pager, type CountLabels } from "./results";
import "./picker.css";

export type { CustomerFilterGroup, CustomerFilters, CustomerOption, CustomerPage } from "./model";

export type AdvancedCustomerPickerProps = {
  value: CustomerOption[];
  onChange: (value: CustomerOption[]) => void;
  /** Includes the screen's current search scope. Keep the callback stable within that scope. */
  load: (filters: CustomerFilters, page: number) => Promise<CustomerPage>;
  loadCatalog: LoadCatalog;
  multiple: boolean;
  groups: readonly CustomerFilterGroup[];
  fields?: readonly FieldName[];
  context: string;
  disabled?: boolean;
  maxSelections?: number;
  countLabels?: CountLabels;
};

function useCustomers(
  load: AdvancedCustomerPickerProps["load"],
  input: FilterInput,
  page: number,
  refresh: (rows: CustomerOption[]) => void,
  open: boolean,
  context: string,
) {
  const { request, invalid, debounce } = useMemo(() => {
    const filters = customerCriteria(input);
    return {
      request: async () => ({ ...(await load(filters, page)), page }),
      invalid: filterError(filters),
      debounce: page === 1 && Object.keys(filters).length ? 250 : 0,
    };
  }, [input, page, load]);
  const query = useStableResults(request, {
    scopeKey: context,
    enabled: open && !invalid,
    debounceMs: debounce,
    onSuccess: useCallback((data: CustomerPage) => refresh(data.items), [refresh]),
  });
  const cause = query.error instanceof Error ? query.error.cause : query.error;
  if (isAxiosError(cause) && cause.response?.status === 413) {
    return {
      ...query,
      failed: false,
      invalid:
        "A seleção é grande demais para esta consulta. Remova algumas opções e tente novamente.",
      debounce,
    };
  }
  return { ...query, invalid, debounce };
}

function PickerContent({
  countLabels,
  value,
  onChange,
  load,
  loadCatalog,
  groups,
  fields,
  multiple,
  context,
  maxSelections,
  cancel,
  titleId,
  open,
}: AdvancedCustomerPickerProps & { cancel: () => void; titleId: string; open: boolean }) {
  const [draft, setDraft] = useState(value);
  // The origin may have changed its date range or received new transfers since the last visit.
  const [unverified, setUnverified] = useState(() => new Set(value.map((item) => item.id)));
  const refresh = useCallback((rows: CustomerOption[]) => {
    const byId = new Map(rows.map((row) => [row.id, row]));
    setDraft((current) => current.map((item) => byId.get(item.id) ?? item));
    setUnverified((previous) => new Set([...previous].filter((id) => !byId.has(id))));
  }, []);
  const [input, setInput] = useState<FilterInput>({});
  const [advanced, setAdvanced] = useState(false);
  const [page, setPage] = useState(1);
  const search = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const filtersId = useId();
  const groupName = useId();
  const sections = filterSections(groups, fields);
  const count = sections.reduce(
    (sum, section) => sum + section.fields.filter((f) => hasValue(input[f.name])).length,
    0,
  );
  const { data, display, refreshing, loading, failed, invalid, retry, debounce } = useCustomers(
    load,
    input,
    page,
    refresh,
    open,
    context,
  );
  const pages = display ? Math.max(1, Math.ceil(display.total / display.pageSize)) : 0;
  // Keep the previous scroll position while the list is dimmed.
  useLayoutEffect(() => {
    if (!loading && list.current) list.current.scrollTop = 0;
  }, [loading, data]);
  const selectedIds = new Set(draft.map((item) => item.id));
  const atLimit = multiple && maxSelections !== undefined && draft.length >= maxSelections;
  const labels = customerLabels(draft);
  const total = draft.some((item) => unverified.has(item.id))
    ? null
    : draft.reduce((sum, item) => sum + item.count, 0);
  function resetScroll() {
    if (body.current) body.current.scrollTop = 0;
  }
  function update(name: keyof FilterInput, value: FilterValue) {
    setPage(1);
    setInput((current) => updateFilter(current, name, value));
  }
  return (
    <div className="ip-customer-picker">
      <div className="cp-head">
        <div className="cp-muted">{context}</div>
        <h2 id={titleId}>{multiple ? "Selecionar clientes" : "Selecionar cliente"}</h2>
        <div className="cp-flex cp-tools">
          <div className="cp-find">
            <Search size={17} aria-hidden />
            <input
              type="search"
              aria-label="Busca rápida"
              placeholder="Nome, documento, telefone ou código"
              value={input.search ?? ""}
              ref={search}
              onChange={(e) => update("search", e.target.value)}
              autoComplete="off"
              maxLength={120}
              autoFocus
            />
          </div>
          {!!sections.length && (
            <button
              type="button"
              aria-label="Filtros avançados"
              title={advanced ? "Recolher filtros avançados" : "Filtros avançados"}
              aria-expanded={advanced}
              aria-controls={filtersId}
              onClick={() => {
                setAdvanced(!advanced);
                resetScroll();
              }}
            >
              <SlidersHorizontal size={21} aria-hidden />
            </button>
          )}
        </div>
      </div>
      <div className="cp-body" ref={body}>
        {!advanced && count > 0 && (
          <ActiveFilters sections={sections} values={input} onChange={update} />
        )}
        {!!sections.length && (
          <div className="cp-filters" id={filtersId} hidden={!advanced}>
            <AdvancedFilters
              sections={sections}
              values={input}
              onChange={update}
              loadCatalog={loadCatalog}
            />
          </div>
        )}
        <div className="cp-flex cp-meta">
          <div className="cp-flex cp-summary">
            <strong role="status" aria-busy={loading}>
              {display && clientCount(display.total)}
            </strong>
            <button
              type="button"
              className="cp-link"
              disabled={!input.search && !count}
              onClick={() => {
                setPage(1);
                setInput({});
                resetScroll();
                search.current?.focus();
              }}
            >
              Limpar pesquisa
            </button>
          </div>
          <Pager
            page={display?.page ?? 1}
            pages={pages}
            disabled={!data}
            onChange={(next) => {
              setPage(next);
              search.current?.focus();
            }}
          />
        </div>
        <StableResults
          loading={loading}
          refreshing={refreshing}
          delayMs={debounce + 180}
          label={refreshing ? "Atualizando clientes" : "Buscando clientes"}
          className="cp-results"
          role="group"
          aria-label="Clientes encontrados"
        >
          <div ref={list} className="cp-list">
            {invalid && (
              <div role="alert" className="cp-message">
                {invalid}
              </div>
            )}
            {failed && (
              <div role="alert" className="cp-message">
                Não foi possível consultar os clientes.
                <button
                  type="button"
                  onClick={() => {
                    retry();
                    search.current?.focus();
                  }}
                >
                  Tentar novamente
                </button>
              </div>
            )}
            {display && !display.items.length && (
              <div role="status" className="cp-message">
                Nenhum cliente encontrado com esses filtros.
              </div>
            )}
            {display?.items.map((item) => (
              <CustomerRow
                countLabels={countLabels}
                key={item.id}
                item={item}
                groupName={groupName}
                multiple={multiple}
                checked={selectedIds.has(item.id)}
                disabled={!data || (atLimit && !selectedIds.has(item.id))}
                onChange={() => setDraft((current) => selectCustomer(current, item, multiple))}
              />
            ))}
          </div>
        </StableResults>
      </div>
      {!!draft.length && (
        <div className="cp-flex cp-selected" role="group" aria-label="Clientes selecionados">
          {draft.map((item, index) => {
            const title = [shortName(item), place(item), item.document].filter(Boolean).join(" · ");
            return (
              <button
                key={item.id}
                type="button"
                aria-label={"Remover " + title}
                title={title}
                onClick={(e) => {
                  const sibling =
                    e.currentTarget.nextElementSibling ?? e.currentTarget.previousElementSibling;
                  setDraft((current) => current.filter((entry) => entry.id !== item.id));
                  (sibling instanceof HTMLButtonElement ? sibling : search.current)?.focus();
                }}
              >
                {labels[index]}
                <X size={14} aria-hidden />
              </button>
            );
          })}
        </div>
      )}
      <div className="cp-flex cp-footer">
        <div role="status">
          {draft.length ? clientCount(draft.length) : "Nenhum cliente selecionado"}
          {!!draft.length &&
            total !== null &&
            countLabels !== false &&
            " · " + appointmentCount(total, countLabels)}
          {atLimit && <span className="cp-muted">Limite de clientes atingido.</span>}
        </div>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
        <button
          type="button"
          className="cp-primary"
          disabled={!data || (!draft.length && !value.length)}
          onClick={() => onChange(draft)}
        >
          {draft.length
            ? multiple
              ? "Selecionar (" + draft.length + ")"
              : "Selecionar"
            : value.length
              ? "Limpar filtro"
              : "Selecionar"}
        </button>
      </div>
    </div>
  );
}

export function AdvancedCustomerPicker(props: AdvancedCustomerPickerProps) {
  const { value, disabled, multiple, onChange } = props;
  // A keyboard user can reopen the dialog while the previous exit transition is running.
  const [{ open, session }, setDialog] = useState({ open: false, session: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const valueId = useId();
  const label = multiple ? "Clientes" : "Cliente";
  const text = !multiple && !value.length ? "Selecionar cliente" : selectionText(value);
  const cancel = () => setDialog({ open: false, session });
  useEffect(() => {
    if (open && disabled) setDialog({ open: false, session });
  }, [open, disabled, session]);
  return (
    <div className="ip-customer-field">
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        aria-describedby={valueId}
        title={text}
        onClick={(event) => {
          // MUI restores the element that held focus before the dialog opened.
          event.currentTarget.focus({ preventScroll: true });
          setDialog({ open: true, session: session + 1 });
        }}
        disabled={disabled}
      >
        <span className="cp-label">{label}</span>
        <span id={valueId}>{text}</span>
        <ChevronDown size={17} aria-hidden />
      </button>
      {!!value.length && (
        <button
          type="button"
          aria-label="Limpar filtro de clientes"
          title="Limpar filtro de clientes"
          disabled={disabled}
          onClick={() => {
            onChange([]);
            trigger.current?.focus();
          }}
        >
          <X aria-hidden size={16} />
        </button>
      )}
      <CrmDialog
        open={open && !disabled}
        onClose={cancel}
        aria-labelledby={titleId}
        fullWidth
        stableHeight={680}
        maxWidth="md"
        slotProps={{ paper: { sx: { maxWidth: 760 } } }}
      >
        <PickerContent
          key={JSON.stringify([session, props.context, props.groups, props.fields, multiple])}
          {...props}
          open={open && !disabled}
          titleId={titleId}
          cancel={cancel}
          onChange={(selection) => {
            onChange(selection);
            cancel();
          }}
        />
      </CrmDialog>
    </div>
  );
}
