import { Autocomplete, CircularProgress, InputAdornment, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import { UiIcon } from "@/lib/ui-system";
import { customerLookup, historicCustomer, searchLogCustomers, type CustomerSelection } from "./operational-log";

type SearchState = {
  key: string;
  options: CustomerSelection[];
  failed: boolean;
};

export function LogCustomerSearch({ context, value, onChange }: {
  context: CrmRequestContext;
  value: CustomerSelection | null;
  onChange: (customer: CustomerSelection | null) => void;
}) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<SearchState | null>(null);
  const term = input.trim();
  const fields = customerLookup(term);
  const loading = fields.length > 0 && result?.key !== term;
  const current = result?.key === term ? result : null;
  const historic = historicCustomer(term);
  const options = current?.options ?? [];
  const suggestions = historic && !options.some((option) => option.id === historic.id)
    ? [historic, ...options]
    : options;

  useEffect(() => {
    if (customerLookup(term).length === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchLogCustomers(context, term, controller.signal).then((options) => {
        if (!controller.signal.aborted) setResult({ key: term, options, failed: false });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ key: term, options: [], failed: true });
      });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [context, term]);

  return (
    <Autocomplete
      size="small"
      fullWidth
      forcePopupIcon={false}
      clearText="Limpar cliente"
      loading={loading}
      loadingText="Buscando clientes…"
      noOptionsText={current?.failed ? "Busca indisponível. Digite novamente." : (fields.length
        ? "Nenhum cliente encontrado"
        : "Digite um nome, código ou CPF/CNPJ")}
      options={loading ? [] : suggestions}
      filterOptions={(items) => items}
      value={value}
      getOptionKey={(option) => option.id}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      onInputChange={(_, next, reason) => {
        if (reason === "input") {
          setInput(next);
        } else {
          setInput("");
        }
      }}
      onChange={(_, next) => onChange(next)}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        return (
          <li key={key} {...optionProps}>
            <span className="ip-log-customer-option">
              <strong>{option.label}</strong>
              <span>{option.description ?? "Código " + option.id}</span>
            </span>
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Buscar cliente"
          placeholder="Nome, código ou CPF/CNPJ"
          InputProps={{
            ...params.InputProps,
            startAdornment: (
              <InputAdornment position="start" aria-hidden="true">
                <UiIcon name="search" scale="metadata" />
              </InputAdornment>
            ),
            endAdornment: (
              <>
                {loading && <CircularProgress size={15} aria-label="Buscando clientes" />}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
