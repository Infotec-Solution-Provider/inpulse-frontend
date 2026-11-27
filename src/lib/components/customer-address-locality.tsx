"use client";

import instancesService, { type GeoStateOption } from "@/lib/services/instances.service";
import { Autocomplete, MenuItem, TextField } from "@mui/material";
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

  useEffect(() => {
    if (!showState) return;
    let active = true;
    instancesService.getStates().then((rows) => {
      if (!active) return;
      setStates(rows);
      setStateStatus("ready");
    }).catch(() => {
      if (active) setStateStatus("error");
    });
    return () => { active = false; };
  }, [showState]);

  useEffect(() => {
    if (!showCity || readOnly || !/^[A-Z]{2}$/.test(uf)) return;
    let active = true;
    instancesService.getCitiesByState(uf).then((cities) => {
      if (active) setCityList({ uf, cities });
    }).catch(() => {
      if (active) setCityList({ uf, cities: [], failed: true });
    });
    return () => { active = false; };
  }, [showCity, readOnly, uf]);

  const changeState = (next: string) => {
    if (uf !== next) onChange({ state: next, city: "" });
  };
  const currentCities = cityList?.uf === uf ? cityList : undefined;
  const stateLabel = states.find((option) => option.code === uf)?.name ?? state;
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
      {showState && (readOnly || stateStatus === "error" ? (
        <TextField
          {...stateField}
          value={readOnly ? stateLabel : state}
          onChange={(event) => changeState(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2))}
          helperText={stateError || (!readOnly ? "Lista indisponível. Digite a UF." : undefined)}
          slotProps={{ input: { readOnly } }}
        />
      ) : (
        <TextField
          {...stateField}
          select
          value={uf}
          disabled={disabled || stateStatus === "loading"}
          onChange={(event) => changeState(event.target.value)}
          helperText={stateError || (stateStatus === "loading" && editable ? "Carregando estados…" : undefined)}
        >
          <MenuItem value="">Selecione</MenuItem>
          {uf && !states.some((option) => option.code === uf) && <MenuItem value={uf}>{state}</MenuItem>}
          {states.map(({ code, name }) => <MenuItem key={code} value={code}>{name}</MenuItem>)}
        </TextField>
      ))}
      {showCity && (
        <Autocomplete
          freeSolo
          fullWidth
          size={size}
          readOnly={readOnly}
          disabled={disabled}
          options={currentCities?.cities ?? []}
          loading={editable && /^[A-Z]{2}$/.test(uf) && !currentCities}
          value={city}
          inputValue={city}
          onInputChange={(_, next, reason) => {
            if (reason === "input" || reason === "clear") onChange({ state, city: next.slice(0, cityMaxLength) });
          }}
          onChange={(_, next) => onChange({ state, city: (next ?? "").slice(0, cityMaxLength) })}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Cidade"
              required={cityRequired}
              error={Boolean(cityError)}
              helperText={cityError || (currentCities?.failed ? "Lista indisponível. Digite a cidade." : undefined)}
              inputProps={{ ...params.inputProps, maxLength: cityMaxLength }}
            />
          )}
        />
      )}
    </>
  );
}
