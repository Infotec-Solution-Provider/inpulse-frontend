"use client";

import {
  Alert,
  Autocomplete,
  Box,
  Button,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { brazilianAreaCode } from "@/lib/crm-contact-phone";
import crmUserSettings, { type OperatorFilters } from "@/lib/services/crm-user-settings.service";
import { useOperatorSettings, type OperatorSettingProps } from "./crm-user-settings-state";
import { MapPin } from "lucide-react";
import { operatorGrid, OperatorHeading } from "./crm-user-form-layout";

const states: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins",
};
const areaCodes = Array.from({ length: 90 }, (_, i) => String(i + 10)).filter((code) =>
  brazilianAreaCode.test(code),
);
const changed = <T,>(before: T[], after: T[]) =>
  before.length !== after.length || before.some((item) => !after.includes(item));

function RegionSelector({
  area = false,
  values,
  onChange,
  disabled,
}: {
  area?: boolean;
  values: string[];
  onChange: (values: string[]) => void;
  disabled: boolean;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const valid = (v: string) => (area ? /^[1-9]\d$/.test(v) : Object.hasOwn(states, v));
  const options = area
    ? [...new Set([...areaCodes, ...(valid(input) ? [input] : [])])]
    : Object.keys(states);
  const label = area ? "DDDs permitidos" : "Estados permitidos";
  return (
    <Autocomplete
      multiple
      filterSelectedOptions
      disableCloseOnSelect
      autoHighlight
      size="small"
      options={options}
      value={values}
      disabled={disabled}
      inputValue={input}
      onInputChange={(_, next) => {
        setInput(next);
        setError("");
      }}
      getOptionLabel={(key) => (area ? key : `${key} · ${states[key]}`)}
      onChange={(_, next) => onChange(next)}
      clearText="Limpar seleção"
      openText="Ver opções"
      closeText="Fechar"
      noOptionsText={area ? "Digite um DDD de dois dígitos." : "Nenhum estado encontrado."}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          error={!!error}
          placeholder={values.length ? undefined : area ? "Buscar DDD" : "Buscar nome ou sigla"}
          onPaste={(event) => {
            const parts = event.clipboardData
              .getData("text")
              .trim()
              .toUpperCase()
              .split(/[\s,;]+/)
              .filter(Boolean);
            if (
              parts.length < 2 ||
              (!area &&
                Object.values(states).some((name) => name.toUpperCase() === parts.join(" ")))
            )
              return;
            event.preventDefault();
            if (!parts.every(valid)) {
              setError(
                area
                  ? "Confira os DDDs. Use dois dígitos por código."
                  : "Confira as siglas dos estados.",
              );
              return;
            }
            onChange([...new Set([...values, ...parts])]);
            setError("");
            setInput("");
          }}
          helperText={
            error ||
            (values.length
              ? "Selecione mais opções ou remova as que desejar."
              : area
                ? "Sem restrição por DDD."
                : "Sem restrição por estado.")
          }
        />
      )}
    />
  );
}

export default function CrmUserFiltersPanel(props: OperatorSettingProps) {
  const [snapshot, setSnapshot] = useState<OperatorFilters | null>(null);
  const [ddd, setDdd] = useState<string[]>([]);
  const [uf, setUf] = useState<string[]>([]);
  const accept = (data: OperatorFilters) => {
    setSnapshot(data);
    setDdd(data.ddd.map(String));
    setUf(data.states);
  };
  const settings = useOperatorSettings(props, crmUserSettings.getFilters, accept);
  const dddDirty = !!snapshot?.available.ddd && changed(snapshot.ddd, ddd.map(Number));
  const ufDirty = !!snapshot?.available.states && changed(snapshot.states, uf);
  const dirty = dddDirty || ufDirty;
  useEffect(() => {
    props.onDirtyChange?.(dirty);
  }, [dirty, props.onDirtyChange]);
  const disabled = settings.loading || settings.saving || settings.uncertain;
  const save = () => {
    if (!snapshot || !dirty) return;
    void settings.save(
      (context) =>
        crmUserSettings.saveFilters(
          props.userId,
          { ...(dddDirty ? { ddd: ddd.map(Number) } : {}), ...(ufDirty ? { states: uf } : {}) },
          snapshot.version,
          context,
        ),
      accept,
      "Filtros de atendimento salvos.",
    );
  };
  return (
    <Stack spacing={1.5}>
      <OperatorHeading icon={MapPin}>Regiões de atendimento</OperatorHeading>
      {settings.loading && <LinearProgress aria-label="Carregando filtros de atendimento" />}
      {settings.error && (
        <Alert
          severity="error"
          action={<Button onClick={settings.reload}>Conferir valores salvos</Button>}
        >
          {settings.error}
        </Alert>
      )}
      {settings.success && !dirty && <Alert severity="success">{settings.success}</Alert>}
      {snapshot && !(snapshot.available.ddd || snapshot.available.states) && (
        <Typography variant="body2" color="text.secondary">
          A seleção por região está indisponível para este usuário.
        </Typography>
      )}
      {(snapshot?.available.ddd || snapshot?.available.states) && (
        <>
          <Typography variant="body2" color="text.secondary">
            A fila pública aplica os filtros salvos aqui, mesmo com a limitação desligada no CRM
            clássico.
          </Typography>
          <Box sx={operatorGrid}>
            {snapshot.available.ddd && (
              <RegionSelector area values={ddd} onChange={setDdd} disabled={disabled} />
            )}
            {snapshot.available.states && (
              <RegionSelector values={uf} onChange={setUf} disabled={disabled} />
            )}
          </Box>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
            <Button type="button" variant="outlined" disabled={disabled || !dirty} onClick={save}>
              Salvar filtros
            </Button>
            {dirty && (
              <Button type="button" disabled={disabled} onClick={() => accept(snapshot)}>
                Desfazer alterações
              </Button>
            )}
          </Stack>
        </>
      )}
    </Stack>
  );
}
