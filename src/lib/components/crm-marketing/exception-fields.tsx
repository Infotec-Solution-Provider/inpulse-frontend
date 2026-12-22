"use client";

import { Alert, Autocomplete, Button, TextField, Typography } from "@mui/material";
import { useCallback, useMemo, useState } from "react";
import CrmAdministrationClient from "@/lib/sdk-local/crm-administration.client";
import type {
  CrmExceptionKind,
  CrmExceptionRecord,
} from "@/lib/sdk-local/types/crm-marketing.types";
import { useStableResults } from "@/lib/ui-system/stable-results";
import {
  AdvancedCustomerPicker,
  type CustomerFilters,
  type CustomerOption,
} from "../advanced-customer-picker";
import { catalog } from "../advanced-customer-picker/model";
import CustomerAddressLocality from "../customer-address-locality";
import { useCrmSession } from "./shared";

export type ExceptionDraft = {
  original?: CrmExceptionRecord;
  value: string;
  uf?: string;
  customer?: CustomerOption;
  segmentName?: string | null;
};

type FieldProps = {
  draft: ExceptionDraft;
  onChange: (next: ExceptionDraft) => void;
  disabled: boolean;
};

const groups = ["identity", "contact", "location", "registration", "commercial"] as const;
const fields = groups
  .flatMap((group) => catalog[group].fields.map((field) => field.name))
  .filter((name) => name !== "hasErpCode");

function CustomerField({ draft, onChange, disabled }: FieldProps) {
  const { instance, token } = useCrmSession();
  const api = useMemo(
    () =>
      new CrmAdministrationClient(
        process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002",
        {
          instance,
          token,
        },
      ),
    [instance, token],
  );
  // Sem operador ou campanha, a consulta abrange os clientes permitidos para a sessão.
  const load = useCallback(
    (filters: CustomerFilters, page: number) =>
      api.customerPicker({ mode: "release" }, { ...filters, hasErpCode: "yes" }, page),
    [api],
  );
  return (
    <>
      <AdvancedCustomerPicker
        context="Exceções de campanhas · Clientes com código ERP"
        value={draft.customer ? [draft.customer] : []}
        onChange={([customer]) =>
          onChange({ ...draft, customer, value: customer?.erpCode?.trim() ?? "" })
        }
        load={load}
        loadCatalog={api.customerFilterOptions}
        groups={groups}
        fields={fields}
        multiple={false}
        countLabels={false}
        disabled={disabled}
      />
      {draft.customer && !draft.value ? (
        <Alert severity="warning">Selecione um cliente com código ERP preenchido.</Alert>
      ) : (
        draft.value && (
          <Typography variant="body2">
            {draft.customer ? "Código ERP selecionado" : "Código ERP atual"} · <b>{draft.value}</b>
          </Typography>
        )
      )}
    </>
  );
}

type Segment = { id: string; label: string | null };
const segmentLabel = ({ id, label }: Segment) =>
  label?.trim() ? `${label.trim()} (${id})` : `Código ${id}`;

function SegmentField({ draft, onChange, disabled }: FieldProps) {
  const { client, instance } = useCrmSession();
  const [input, setInput] = useState<string | null>(null);
  const [previous, setPrevious] = useState<Segment[]>([]);
  const [page, setPage] = useState(1);
  const search = input?.trim() ?? "";
  const query = useStableResults(
    useCallback(() => client.options("segments", search, page), [client, search, page]),
    { scopeKey: instance, debounceMs: search && page === 1 ? 200 : 0 },
  );
  const options = useMemo(() => {
    const all = [...previous, ...(query.data?.data ?? [])];
    return [...new Map(all.map((option) => [option.id, option])).values()];
  }, [previous, query.data]);
  const selected = useMemo(() => {
    if (!draft.value) return null;
    return (
      options.find((option) => option.id === draft.value) ?? {
        id: draft.value,
        label: draft.segmentName ?? null,
      }
    );
  }, [draft.value, draft.segmentName, options]);
  function filter(text: string | null) {
    setInput(text);
    setPage(1);
    setPrevious([]);
  }
  return (
    <Autocomplete
      size="small"
      fullWidth
      value={selected}
      inputValue={input ?? (selected ? segmentLabel(selected) : "")}
      disabled={disabled}
      options={options}
      filterOptions={(items) => items}
      getOptionKey={(item) => item.id}
      getOptionLabel={segmentLabel}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      loading={query.loading}
      loadingText="Buscando segmentos…"
      noOptionsText={query.failed ? "Falha na consulta" : "Nenhum segmento encontrado"}
      openText="Abrir lista"
      closeText="Fechar lista"
      clearText="Limpar segmento"
      onInputChange={(_, text, reason) => {
        if (reason !== "input" && reason !== "clear") return;
        filter(text || null);
        if (draft.value) onChange({ ...draft, value: "", segmentName: null });
      }}
      onChange={(_, item) => {
        filter(null);
        onChange({ ...draft, value: item?.id ?? "", segmentName: item?.label });
      }}
      slotProps={{
        listbox: {
          onScroll: (event) => {
            const list = event.currentTarget;
            if (
              query.data?.page.hasNext &&
              list.scrollTop + list.clientHeight >= list.scrollHeight - 40
            ) {
              setPrevious(options);
              setPage(page + 1);
            }
          },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Segmento"
          placeholder="Buscar por nome ou código"
          inputProps={{ ...params.inputProps, maxLength: 150 }}
          error={query.failed || query.data?.supported === false}
          helperText={
            query.failed ? (
              <>
                Não foi possível carregar os segmentos.{" "}
                <Button size="small" onClick={query.retry} disabled={disabled}>
                  Tentar novamente
                </Button>
              </>
            ) : query.data?.supported === false ? (
              "Catálogo de segmentos indisponível nesta empresa."
            ) : (
              "Pesquise pelo nome ou código do segmento."
            )
          }
        />
      )}
    />
  );
}

export function ExceptionFields({ kind, ...props }: FieldProps & { kind: CrmExceptionKind }) {
  if (kind === "customers") return <CustomerField {...props} />;
  if (kind === "segments") return <SegmentField {...props} />;
  const { draft, onChange, disabled } = props;
  const cities = kind === "cities";
  return (
    <>
      {cities && draft.original?.CIDADE != null && draft.uf && (
        <Typography variant="body2">
          Cidade atual · <b>{draft.original.CIDADE}</b>
        </Typography>
      )}
      <CustomerAddressLocality
        searchableState
        stateRequired
        cityRequired={cities}
        showCity={cities}
        state={cities ? (draft.uf ?? "") : draft.value}
        city={cities ? draft.value : ""}
        onChange={({ state, city }) =>
          onChange({ ...draft, uf: state, value: cities ? city : state })
        }
        disabled={disabled}
      />
    </>
  );
}
