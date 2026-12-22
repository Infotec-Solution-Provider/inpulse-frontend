"use client";

import instancesService, { type GeoStateOption } from "@/lib/services/instances.service";
import { Autocomplete, Button, MenuItem, TextField } from "@mui/material";
import { useEffect, useState } from "react";

type Locality = { state: string; city: string };

export default function CustomerAddressLocality({
  state,
  city,
  onChange,
  showState = true,
  showCity = true,
  searchableState = false,
  cityRequired,
  stateRequired,
  cityMaxLength,
  disabled,
  readOnly,
  cityError,
  stateError,
  size = "small",
}: Locality & {
  onChange: (location: Locality) => void;
  showState?: boolean;
  showCity?: boolean;
  searchableState?: boolean;
  cityRequired?: boolean;
  stateRequired?: boolean;
  cityMaxLength?: number;
  disabled?: boolean;
  readOnly?: boolean;
  cityError?: string;
  stateError?: string;
  size?: "small" | "medium";
}) {
  const uf = state.trim().toUpperCase();
  const [states, setStates] = useState<GeoStateOption[]>([]);
  const [stateStatus, setStateStatus] = useState<"loading" | "ready" | "error">("loading");
  const [cityList, setCityList] = useState<{ uf: string; cities: string[]; failed?: boolean }>();
  const editable = !disabled && !readOnly;
  const [retry, setRetry] = useState(0);
  const [stateSearch, setStateSearch] = useState<string | null>(null);
  const [search, setSearch] = useState<string | null>(null);

  useEffect(() => {
    if (!showState) return;
    let active = true;
    instancesService
      .getStates()
      .then((rows) => {
        if (!active) return;
        setStates(rows);
        setStateStatus(rows.length ? "ready" : "error");
      })
      .catch(() => {
        if (active) setStateStatus("error");
      });
    return () => {
      active = false;
    };
  }, [showState, retry]);

  useEffect(() => {
    if (!showCity || readOnly || !/^[A-Z]{2}$/.test(uf)) return;
    let active = true;
    instancesService
      .getCitiesByState(uf)
      .then((cities) => {
        if (active) setCityList({ uf, cities, failed: !cities.length });
      })
      .catch(() => {
        if (active) setCityList({ uf, cities: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [showCity, readOnly, uf, retry]);

  const changeState = (next: string) => {
    if (uf === next) return;
    setSearch(null);
    onChange({ state: next, city: "" });
  };
  const currentCities = cityList?.uf === uf ? cityList : undefined;
  const stateName = (code: string) => {
    const name = states.find((option) => option.code === code)?.name;
    return name ? (searchableState ? code + " · " + name : name) : state;
  };
  const retryCatalog = (
    <>
      Lista indisponível.{" "}
      <Button
        size="small"
        onClick={() => {
          setStateStatus("loading");
          setCityList(undefined);
          setRetry((n) => n + 1);
        }}
        disabled={!editable}
      >
        Tentar novamente
      </Button>
    </>
  );
  const stateField = {
    label: searchableState ? "UF" : "Estado",
    size,
    fullWidth: true,
    required: stateRequired,
    disabled,
    error: Boolean(stateError),
  };

  return (
    <>
      {showState &&
        (readOnly || stateStatus === "error" ? (
          <TextField
            {...stateField}
            value={stateName(uf)}
            helperText={!readOnly ? retryCatalog : stateError}
            slotProps={{ input: { readOnly: true } }}
          />
        ) : searchableState ? (
          <Autocomplete
            fullWidth
            size={size}
            options={states.map(({ code }) => code)}
            getOptionLabel={stateName}
            value={uf || null}
            inputValue={stateSearch ?? stateName(uf)}
            disabled={disabled || stateStatus === "loading"}
            onInputChange={(_, text, reason) => {
              if (reason !== "input" && reason !== "clear") return;
              setStateSearch(text);
              if (uf) changeState("");
            }}
            onBlur={() => setStateSearch(null)}
            onChange={(_, next) => {
              setStateSearch(null);
              changeState(next ?? "");
            }}
            noOptionsText="Nenhum estado encontrado"
            openText="Abrir lista"
            closeText="Fechar lista"
            clearText="Limpar UF"
            renderInput={(params) => (
              <TextField
                {...params}
                {...stateField}
                disabled={disabled || stateStatus === "loading"}
                placeholder={
                  stateStatus === "loading" ? "Carregando estados…" : "Buscar por sigla ou nome"
                }
                helperText={stateError}
              />
            )}
          />
        ) : (
          <TextField
            {...stateField}
            select
            value={uf}
            disabled={disabled || stateStatus === "loading"}
            onChange={(event) => changeState(event.target.value)}
            helperText={
              stateError ||
              (stateStatus === "loading" && editable ? "Carregando estados…" : undefined)
            }
          >
            <MenuItem value="">Sem estado e cidade</MenuItem>
            {uf && !states.some((option) => option.code === uf) && (
              <MenuItem disabled value={uf}>
                {state}
              </MenuItem>
            )}
            {states.map(({ code, name }) => (
              <MenuItem key={code} value={code}>
                {name}
              </MenuItem>
            ))}
          </TextField>
        ))}
      {showCity && (
        <Autocomplete
          key={uf}
          fullWidth
          size={size}
          readOnly={readOnly}
          disabled={disabled || (!readOnly && !currentCities?.cities.length)}
          options={currentCities?.cities ?? []}
          getOptionDisabled={(option) =>
            cityMaxLength !== undefined && option.length > cityMaxLength
          }
          loading={editable && /^[A-Z]{2}$/.test(uf) && !currentCities}
          noOptionsText="Nenhuma cidade encontrada"
          openText="Abrir lista"
          closeText="Fechar lista"
          clearText="Limpar cidade"
          value={city || null}
          inputValue={search ?? city}
          onInputChange={(_, text, reason) => {
            if (reason !== "input" && reason !== "clear") return;
            setSearch(text);
            if (city) onChange({ state, city: "" });
          }}
          onBlur={() => setSearch(null)}
          onChange={(_, next) => {
            setSearch(null);
            onChange({ state, city: next ?? "" });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Cidade"
              required={cityRequired}
              error={Boolean(cityError)}
              helperText={
                !readOnly && currentCities?.failed
                  ? retryCatalog
                  : cityError ||
                    (!readOnly &&
                      (!uf
                        ? "Selecione o estado para escolher a cidade."
                        : !currentCities
                          ? "Carregando cidades…"
                          : "Pesquise e selecione uma cidade da lista."))
              }
              inputProps={{ ...params.inputProps, maxLength: cityMaxLength }}
            />
          )}
        />
      )}
    </>
  );
}
