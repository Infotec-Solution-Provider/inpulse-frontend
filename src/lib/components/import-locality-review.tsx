"use client";

import { useEffect, useState } from "react";
import {
  Alert,
  Autocomplete,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { ImportLocality, LocalityCorrection } from "@/lib/sdk-local/types/crm-imports.types";
import instancesService, { type GeoStateOption } from "@/lib/services/instances.service";

type ReviewProps = {
  locality: ImportLocality;
  disabled: boolean;
  onCorrect: (correction: LocalityCorrection) => void;
  onDownload: () => void;
  onReplace: () => void;
};

function displayPair(city: string, uf: string) {
  return `${city || "Cidade em branco"} / ${uf || "UF em branco"}`;
}

function CorrectionForm({
  issue,
  states,
  disabled,
  onCorrect,
  revision,
}: Pick<ReviewProps, "disabled" | "onCorrect"> & {
  issue: ImportLocality["issues"][number];
  states: GeoStateOption[];
  revision: number;
}) {
  const originalUf = issue.uf.trim().toUpperCase();
  const [uf, setUf] = useState(() =>
    states.some((state) => state.code === originalUf) ? originalUf : "",
  );
  const [cities, setCities] = useState<string[] | null>(null);
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<string | null>(null);
  const [input, setInput] = useState("");

  useEffect(() => {
    if (!uf) return;
    let active = true;
    instancesService.getCitiesByState(uf).then(
      (options) => {
        if (active) setCities(options);
      },
      () => {
        if (active) setCities([]);
      },
    );
    return () => {
      active = false;
    };
  }, [uf, retry]);

  const suggestion =
    originalUf === uf && issue.suggestion && cities?.includes(issue.suggestion)
      ? issue.suggestion
      : null;
  const valid = selection && selection === input && cities?.includes(selection);
  return (
    <Stack spacing={1.5} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
        <strong>Original</strong> · {displayPair(issue.city, issue.uf)}. {issue.message}
      </Typography>
      {suggestion && (
        <Stack
          direction={{ xs: "column", sm: "row" }}
          gap={1}
          alignItems={{ xs: "start", sm: "center" }}
        >
          <Typography variant="body2">Sugestão da IA · {displayPair(suggestion, uf)}</Typography>
          <Button
            size="small"
            variant="outlined"
            disabled={disabled}
            onClick={() => {
              setSelection(suggestion);
              setInput(suggestion);
            }}
          >
            Usar sugestão
          </Button>
        </Stack>
      )}
      <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
        <TextField
          select
          size="small"
          label="UF correta"
          value={uf}
          disabled={disabled}
          sx={{ width: { xs: "100%", sm: 220 }, flexShrink: 0 }}
          onChange={(event) => {
            const next = event.target.value;
            if (next === uf) return;
            setUf(next);
            setCities(null);
            setSelection(null);
            setInput("");
          }}
        >
          {states.map(({ code, name }) => (
            <MenuItem key={code} value={code}>
              {code} · {name}
            </MenuItem>
          ))}
        </TextField>
        <Autocomplete
          size="small"
          fullWidth
          options={cities ?? []}
          value={selection}
          inputValue={input}
          disabled={disabled || !uf || !cities?.length}
          noOptionsText="Nenhuma cidade encontrada"
          onChange={(_, value) => {
            setSelection(value);
            setInput(value ?? "");
          }}
          onInputChange={(_, text, reason) => {
            if (reason === "input" || reason === "clear") setInput(text);
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Cidade correta"
              helperText={
                !uf
                  ? "Escolha a UF."
                  : !cities
                    ? "Carregando cidades…"
                    : "Pesquise e escolha uma cidade da lista."
              }
            />
          )}
        />
      </Stack>
      {uf && cities?.length === 0 && (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              disabled={disabled}
              onClick={() => {
                setCities(null);
                setRetry((n) => n + 1);
              }}
            >
              Tentar novamente
            </Button>
          }
        >
          Não foi possível carregar as cidades desta UF.
        </Alert>
      )}
      <Button
        sx={{ alignSelf: "flex-start" }}
        variant="contained"
        disabled={disabled || !valid}
        onClick={() => {
          if (valid && selection) onCorrect({ line: issue.line, uf, city: selection, revision });
        }}
      >
        Confirmar correção da linha {issue.line}
      </Button>
    </Stack>
  );
}

export default function ImportLocalityReview({
  locality,
  disabled,
  onCorrect,
  onDownload,
  onReplace,
}: ReviewProps) {
  const { issues, revision, invalid, corrections } = locality;
  const [selected, setSelected] = useState<number | null>(null);
  const issue = issues.find((item) => item.line === selected) ?? issues[0];
  const [states, setStates] = useState<GeoStateOption[] | null>(null);
  const [retry, setRetry] = useState(0);
  const blocked = invalid > 0;

  useEffect(() => {
    if (!blocked) return;
    let active = true;
    instancesService.getStates().then(
      (options) => {
        if (active) setStates(options);
      },
      () => {
        if (active) setStates([]);
      },
    );
    return () => {
      active = false;
    };
  }, [blocked, retry]);

  if (!blocked && !corrections?.length) return null;
  return (
    <Paper
      component="section"
      aria-label="Revisão de cidades e UFs"
      variant="outlined"
      sx={{ p: 2, minWidth: 0 }}
    >
      <Stack spacing={2}>
        {blocked ? (
          <>
            <Alert severity="warning">
              <strong>Importação bloqueada</strong> ·{" "}
              {invalid === 1 ? "1 linha com erro" : `${invalid} linhas com erro`} de cidade ou UF.{" "}
              Corrija todas na prévia ou substitua o arquivo. Nenhuma linha será gravada até a
              validação completa.
            </Alert>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              <Button variant="outlined" disabled={disabled} onClick={onDownload}>
                Baixar erros
              </Button>
              <Button disabled={disabled} onClick={onReplace}>
                Substituir arquivo
              </Button>
            </Stack>
            {issue && (
              <TextField
                select
                label="Linhas com erro de localidade"
                size="small"
                disabled={disabled}
                value={issue.line}
                onChange={(event) => setSelected(Number(event.target.value))}
                helperText={
                  issues.length < invalid
                    ? `Exibindo as primeiras ${issues.length} linhas. As demais aparecem a cada correção.`
                    : undefined
                }
              >
                {issues.map((item) => (
                  <MenuItem
                    key={item.line}
                    value={item.line}
                    sx={{ whiteSpace: "normal", overflowWrap: "anywhere" }}
                  >
                    Linha {item.line} · {displayPair(item.city, item.uf)}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {!states ? (
              <Typography role="status">Carregando estados…</Typography>
            ) : !states.length ? (
              <Alert
                severity="error"
                action={
                  <Button
                    disabled={disabled}
                    color="inherit"
                    onClick={() => {
                      setStates(null);
                      setRetry((n) => n + 1);
                    }}
                  >
                    Tentar novamente
                  </Button>
                }
              >
                Não foi possível carregar as UFs.
              </Alert>
            ) : (
              issue && (
                <CorrectionForm
                  key={`${revision}-${issue.line}`}
                  {...{ issue, states, onCorrect, revision, disabled }}
                />
              )
            )}
          </>
        ) : (
          <Alert severity="success">
            Cidades e UFs validadas. Confira o resumo antes de confirmar a importação.
          </Alert>
        )}
        {corrections?.length > 0 && (
          <details>
            <summary style={{ cursor: "pointer" }}>
              Últimas correções na prévia ({corrections.length})
            </summary>
            {corrections.map((item) => (
              <Typography key={item.line} variant="body2" sx={{ overflowWrap: "anywhere" }}>
                Linha {item.line} · {displayPair(item.originalCity, item.originalUf)} →{" "}
                {displayPair(item.city, item.uf)}
              </Typography>
            ))}
          </details>
        )}
      </Stack>
    </Paper>
  );
}
