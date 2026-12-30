"use client";

import { Alert, Button, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { useCallback, useState } from "react";
import { OperationalPanel } from "@/lib/ui-system";
import TelephonyLookupDialog, { type LookupPageRequest } from "../telephony/components/lookup-dialog";
import { TelephonyDateField, TelephonyLookupField } from "../telephony/components/filter-fields";
import { createCrmStateLookup, loadCrmMonitorOptions } from "./crm-monitor-data";
import {
  type CrmDraft, type LookupKind, type MoneyRange, type RepurchaseDraft,
  dateFields, dates, emptyDateRange, emptyMoneyRange, exceptionFields, exceptionOptions,
  exceptions, lookupFields, money, moneyFields, statusFields, statuses,
} from "./filter-values";

const grid = "grid gap-3 sm:grid-cols-2";
const filtersFormId = "customer-monitor-filters";

export function CrmFilterPanel({ instance, initial, onApply, onClose }: {
  instance: string;
  initial: CrmDraft;
  onApply: (draft: CrmDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [lookup, setLookup] = useState<LookupKind>();
  const [loadStates] = useState(createCrmStateLookup);
  const [error, setError] = useState<string>();
  const field = lookupFields.find((entry) => entry.kind === lookup);
  const loadPage = useCallback((request: LookupPageRequest) => {
    if (!lookup) throw new Error("Selecione um catálogo.");
    if (lookup === "states") return loadStates(request);
    return loadCrmMonitorOptions(instance, lookup, request);
  }, [instance, lookup, loadStates]);

  return (
    <FiltersPanel title={field ? `Selecionar ${field.label.toLowerCase()}` : "Filtros do CRM"} inLookup={Boolean(field)}
      onClose={onClose} onBack={() => setLookup(undefined)}>
      {field ? (
        <TelephonyLookupDialog
          key={field.kind}
          embedded
          title={field.label}
          description={field.kind === "states" ? "Pesquise pela sigla ou pelo nome do estado." : undefined}
          initialSelection={draft.lookups[field.kind] ?? []}
          loadPage={loadPage}
          onConfirm={(selection) => {
            setDraft((current) => ({ ...current, lookups: { ...current.lookups, [field.kind]: selection } }));
            setLookup(undefined);
          }}
          onClose={() => setLookup(undefined)}
        />
      ) : (
        <form id={filtersFormId} className="grid gap-5" onSubmit={(event) => {
          event.preventDefault();
          try { onApply(draft); } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Confira os filtros informados.");
          }
        }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField size="small" label="Razão social" value={draft.customerName}
            onChange={(event) => setDraft({ ...draft, customerName: event.target.value })}
            slotProps={{ htmlInput: { maxLength: 200 } }} />
          <FilterGroup title="Cadastros e vínculos">
            {lookupFields.map((entry) => {
              const missing = entry.missing;
              const isMissing = Boolean(missing && draft.missing.includes(missing));
              return (
                <div key={entry.kind}>
                  <TelephonyLookupField label={entry.label} multiple selection={draft.lookups[entry.kind] ?? []}
                    disabled={isMissing} onOpen={() => setLookup(entry.kind)} />
                  {missing && (
                    <FormControlLabel label={entry.missingLabel}
                      control={<Checkbox size="small" checked={isMissing} onChange={(_, checked) =>
                        setDraft((current) => ({
                          ...current,
                          missing: checked ? [...current.missing, missing] : current.missing.filter((value) => value !== missing),
                          lookups: checked ? { ...current.lookups, [entry.kind]: [] } : current.lookups,
                        }))
                      } />}
                    />
                  )}
                </div>
              );
            })}
          </FilterGroup>
          <FilterGroup title="Situação">
            {statusFields.map((key) => (
              <SelectFilter key={key} label={statuses[key].label} items={statuses[key].options}
                value={draft.statuses[key] ?? "all"}
                onChange={(value) => setDraft({ ...draft, statuses: { ...draft.statuses, [key]: value } })} />
            ))}
          </FilterGroup>
          <FilterGroup title="Datas">
            {dateFields.map((key) => (
              <TelephonyDateField key={key} label={dates[key]} value={draft.dates[key] ?? emptyDateRange}
                onChange={(value) => setDraft({ ...draft, dates: { ...draft.dates, [key]: value } })} />
            ))}
          </FilterGroup>
          <FilterGroup title="Compras e crédito">
            {moneyFields.map((key) => (
              <MoneyFilter key={key} label={money[key]} value={draft.money[key] ?? emptyMoneyRange}
                onChange={(value) => setDraft({ ...draft, money: { ...draft.money, [key]: value } })} />
            ))}
          </FilterGroup>
          <FilterGroup title="Exceções">
            {exceptionFields.map((key) => (
              <SelectFilter key={key} label={exceptions[key]} items={exceptionOptions}
                value={draft.exceptions[key] ?? "all"}
                onChange={(value) => setDraft({ ...draft, exceptions: { ...draft.exceptions, [key]: value } })} />
            ))}
          </FilterGroup>
        </form>
      )}
    </FiltersPanel>
  );
}

export function RepurchaseFilterPanel({ instance, initial, onApply, onClose }: {
  instance: string;
  initial: RepurchaseDraft;
  onApply: (draft: RepurchaseDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [lookup, setLookup] = useState(false);
  const [error, setError] = useState<string>();
  const loadPage = useCallback((request: LookupPageRequest) => loadCrmMonitorOptions(instance, "customers", request), [instance]);
  return (
    <FiltersPanel title={lookup ? "Selecionar cliente" : "Filtros de recompra"} inLookup={lookup} onBack={() => setLookup(false)} onClose={onClose}>
      {lookup ? (
        <TelephonyLookupDialog
          embedded
          multiple={false}
          title="Cliente"
          initialSelection={draft.customer ? [draft.customer] : []}
          loadPage={loadPage}
          onConfirm={(selection) => {
            setDraft({ ...draft, customer: selection[0] });
            setLookup(false);
          }}
          onClose={() => setLookup(false)}
        />
      ) : (
        <form id={filtersFormId} className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          try { onApply(draft); } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Confira os filtros informados.");
          }
        }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TelephonyLookupField label="Cliente pelo código CRM" selection={draft.customer ? [draft.customer] : []}
            multiple={false} onOpen={() => setLookup(true)} />
          <TextField size="small" label="Código ERP" value={draft.erpCode}
            onChange={(event) => setDraft({ ...draft, erpCode: event.target.value })}
            slotProps={{ htmlInput: { maxLength: 200 } }} />
          <TextField size="small" label="Razão social" value={draft.customerName}
            onChange={(event) => setDraft({ ...draft, customerName: event.target.value })}
            slotProps={{ htmlInput: { maxLength: 200 } }} />
          <TelephonyDateField label="Agenda" value={draft.scheduled} onChange={(scheduled) => setDraft({ ...draft, scheduled })} />
        </form>
      )}
    </FiltersPanel>
  );
}

function FiltersPanel({ title, inLookup, onClose, onBack, children }: {
  title: string;
  inLookup: boolean;
  onClose: () => void;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <OperationalPanel open title={title} width={620} onClose={onClose}
      headerAction={inLookup ? <Button size="small" onClick={onBack}>Voltar aos filtros</Button> : undefined}
      footer={!inLookup ? (
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button form={filtersFormId} type="submit" variant="contained">Aplicar filtros</Button>
        </>
      ) : undefined}
    >
      {children}
    </OperationalPanel>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="ip-panel-section min-w-0 border-t border-[var(--ip-border)] pt-3">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className={grid}>{children}</div>
    </fieldset>
  );
}

function SelectFilter<Value extends string>({ label, items, value, onChange }: {
  label: string;
  items: Record<Value, string>;
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <TextField size="small" select label={label} value={value} onChange={(event) => onChange(event.target.value as Value)}>
      {Object.entries(items).map(([key, title]) => <MenuItem key={key} value={key}>{String(title)}</MenuItem>)}
    </TextField>
  );
}

function MoneyFilter({ label, value, onChange }: { label: string; value: MoneyRange; onChange: (range: MoneyRange) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="ip-muted mb-1 text-xs font-medium">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <TextField size="small" label="De R$" value={value.min} onChange={(event) => onChange({ ...value, min: event.target.value })}
          slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": label + " de" } }} />
        <TextField size="small" label="Até R$" value={value.max} onChange={(event) => onChange({ ...value, max: event.target.value })}
          slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": label + " até" } }} />
      </div>
    </fieldset>
  );
}
