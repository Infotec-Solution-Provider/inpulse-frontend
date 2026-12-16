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
  const stateLabel = states.find((option) => option.code === uf)?.name ?? state;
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
    label: "Estado",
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
            value={stateLabel}
            helperText={!readOnly ? retryCatalog : stateError}
            slotProps={{ input: { readOnly: true } }}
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
          value={city || null}
          inputValue={search ?? city}
          onInputChange={(_, text, reason) => {
            if (reason !== "input") return;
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
