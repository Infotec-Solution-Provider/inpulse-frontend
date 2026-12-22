import { Autocomplete } from "@mui/material";
import { Check } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import instancesService from "@/lib/services/instances.service";
import {
  lookupKinds,
  type Choice,
  type Field,
  type FieldName,
  type LoadCatalog,
  type LookupField,
} from "./model";

export function isSelectField(field: Field) {
  return (
    !!field.options ||
    field.name === "state" ||
    field.name === "cityExact" ||
    Object.hasOwn(lookupKinds, field.name)
  );
}

export function choiceLabel(item: Choice, multipleStates: boolean) {
  return multipleStates && item.state ? item.label + " · " + item.state : item.label;
}

const keyOf = (item: Choice) => (item.state ? item.state + ":" + item.value : item.value);
const none: Choice[] = [];

async function optionsFor(
  name: FieldName,
  states: string,
  load: LoadCatalog,
  signal: AbortSignal,
  cache: Map<string, Choice[]>,
) {
  if (name === "state") {
    const items = await instancesService.getStates();
    return items.map(({ code, name }) => ({ value: code, label: code + " · " + name }));
  }
  if (name === "cityExact") {
    // Cache each state once, even when the user changes the combination of states.
    const results = await Promise.all(
      states.split(",").map(async (state) => {
        const key = "cities:" + state;
        const existing = cache.get(key);
        if (existing) return existing;
        const cities = await instancesService.getCitiesByState(state);
        if (!cities.length) throw new Error("Lista de cidades indisponível.");
        const items = cities.map((city) => ({ value: city, label: city, state }));
        if (!signal.aborted) cache.set(key, items);
        return items;
      }),
    );
    return results.flat().sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }
  return load(lookupKinds[name as LookupField], signal);
}

export function CatalogSelect({
  field,
  states,
  selected = none,
  onChange,
  load,
  cache,
}: {
  field: Field;
  states: string[];
  selected?: Choice[];
  onChange: (key: FieldName, items: Choice[]) => void;
  load: LoadCatalog;
  cache: Map<string, Choice[]>;
}) {
  const id = useId();
  const { name, label, options: fixed } = field;
  const region = name === "cityExact" ? states.join(",") : "";
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState(() => {
    if (fixed) return Object.entries(fixed).map(([value, label]) => ({ value, label }));
    return cache.get(name);
  });
  const [failed, setFailed] = useState(false);
  const disabled = name === "cityExact" && !region;
  useEffect(() => {
    if (!open || options || disabled) return;
    const request = new AbortController();
    optionsFor(name, region, load, request.signal, cache)
      .then((items) => {
        if (request.signal.aborted) return;
        if (!items.length && (name === "state" || name === "cityExact")) {
          setFailed(true);
          return;
        }
        if (name !== "cityExact") cache.set(name, items);
        setOptions(items);
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      });
    return () => request.abort();
  }, [cache, disabled, load, name, open, options, region]);

  const display = (item: Choice) => choiceLabel(item, states.length > 1);
  const names = selected.map(display);
  const all = fixed && names.length === options?.length;
  const limit = selected.length >= 1000;
  const selectedKeys = useMemo(() => new Set(selected.map(keyOf)), [selected]);
  return (
    <div className="cp-select-field">
      <label htmlFor={id}>{label}</label>
      <Autocomplete
        id={id}
        multiple
        disableCloseOnSelect
        size="small"
        className="cp-combo"
        open={open}
        onOpen={() => {
          setFailed(false);
          setOpen(true);
        }}
        inputValue={search}
        onInputChange={(_, text) => setSearch(text)}
        onClose={() => {
          setOpen(false);
          setSearch("");
        }}
        disabled={disabled}
        value={selected}
        options={options ?? none}
        getOptionKey={keyOf}
        getOptionLabel={display}
        getOptionDisabled={(item) => limit && !selectedKeys.has(keyOf(item))}
        slotProps={{
          listbox: { "aria-label": label },
          paper: {
            sx: {
              "& .MuiAutocomplete-option": {
                fontSize: 13,
                gap: 1,
                overflowWrap: "anywhere",
                px: 1.5,
              },
            },
          },
        }}
        isOptionEqualToValue={(a, b) => keyOf(a) === keyOf(b)}
        onChange={(_, items) => onChange(name, items)}
        loading={open && !options && !failed}
        loadingText="Carregando opções…"
        noOptionsText={
          failed ? "Lista indisponível. Reabra para tentar novamente." : "Nenhuma opção encontrada"
        }
        openText="Abrir lista"
        closeText="Fechar lista"
        clearText={"Limpar " + label}
        renderOption={({ key, ...props }, item, { selected: checked }) => (
          <li key={key} {...props}>
            <span className="cp-option-check" aria-hidden="true">
              {checked && <Check size={13} strokeWidth={3} />}
            </span>
            {display(item)}
          </li>
        )}
        renderValue={() => null}
        renderInput={({ inputProps, InputProps }) => (
          <div ref={InputProps.ref} onMouseDown={InputProps.onMouseDown} className="cp-combo-input">
            <input
              {...inputProps}
              placeholder={
                disabled
                  ? "Selecione a UF"
                  : open
                    ? limit
                      ? "Limite de 1.000 opções"
                      : "Pesquisar…"
                    : names.length
                      ? ""
                      : "Qualquer"
              }
              title={names.length ? names.join(", ") : undefined}
              aria-describedby={names.length ? id + "-summary" : undefined}
            />
            {!!names.length && (
              <span
                id={id + "-summary"}
                className={"cp-combo-summary" + (open ? " cp-visually-hidden" : "")}
              >
                <span>{all ? "Todas as opções" : names[0]}</span>
                {!all && names.length > 1 && <b>+{names.length - 1}</b>}
                {names.length > 1 && (
                  <span className="cp-visually-hidden">{names.slice(all ? 0 : 1).join(", ")}</span>
                )}
              </span>
            )}
            {InputProps.endAdornment}
          </div>
        )}
      />
    </div>
  );
}
