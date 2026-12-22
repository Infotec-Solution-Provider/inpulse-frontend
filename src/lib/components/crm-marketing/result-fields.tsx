"use client";

import { cancelledProposalFields, crmLabels, type CrmDraft } from "@/lib/crm-marketing-form";
import { resultOptionLabel, resultOptions } from "@/lib/crm-result-options";
import type { CrmResultActions } from "@/lib/sdk-local/crm-marketing.client";
import type { CrmMarketingField } from "@/lib/sdk-local/types/crm-marketing.types";
import { ExpandMore } from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { CrmActionField } from "./shared";

const highlights = ["ECONTATO", "ESUCESSO", "EVENDA"];
const sections = [
  {
    title: "Propostas e pedidos",
    keys: [
      "CANCELAPROPOSTA",
      "PROPOSTA",
      "EPEDIDO",
      "ENEGOCIACAO",
      "ECOMPRA",
      "NAOECOMPRA",
      "FUNIL_STAGE",
    ],
  },
  {
    title: "Agenda e atendimento",
    keys: [
      "UTILIZAR_AGENDA",
      "PRIORIDADE",
      "ALTERA_DURACAO",
      "PESQUISA_SATISFACAO",
      "FIDELIZARCOTACAO",
      "QTDE_FIDELIZARCOTACAO",
    ],
  },
  {
    title: "WhatsApp",
    keys: ["WHATS_ACAO", "WHATS_ALTERAR_AGENDAMENTO", "WHATS_URGENCIA_AGENDAMENTO"],
  },
];

const grid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
  gap: 2,
  alignItems: "start",
  minWidth: 0,
};
const pair = {
  ...grid,
  gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
};

export function ResultFields({
  fields,
  actions,
  draft,
  disabled,
  errors,
  onChange,
}: {
  fields: CrmMarketingField[];
  actions: CrmResultActions | null;
  draft: CrmDraft;
  disabled: boolean;
  errors: Record<string, string>;
  onChange: (key: string, value: string | null) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const cancelled = draft.CANCELAPROPOSTA === "SIM";
  const available = new Map(
    fields.filter((field) => !field.readOnly).map((field) => [field.key, field]),
  );
  if (!actions?.whatsapp.length && !draft.WHATS_ACAO) available.delete("WHATS_ACAO");
  useEffect(() => {
    const invalid = sections.filter(({ keys }) => keys.some((key) => errors[key]));
    if (invalid.length) {
      setExpanded((previous) => ({
        ...previous,
        ...Object.fromEntries(invalid.map(({ title }) => [title, true])),
      }));
    }
  }, [errors]);

  function input(key: string) {
    const field = available.get(key);
    if (!field) return null;
    const value = draft[key] ?? null;
    const change = (next: string | null) => onChange(key, next);
    const locked = disabled || (cancelled && cancelledProposalFields.includes(key));
    const label = key === "TIPO" ? "Tipo de atendimento" : (crmLabels[key] ?? key);
    if (key === "COD_ACAO" || key === "WHATS_ACAO") {
      if (!actions) return null;
      return (
        <Box key={key} sx={{ gridColumn: "1/-1", minWidth: 0 }}>
          <CrmActionField
            field={field}
            actions={key === "COD_ACAO" ? actions.data : actions.whatsapp}
            value={value}
            onChange={change}
            disabled={disabled}
            error={errors[key]}
          />
        </Box>
      );
    }
    const choices = resultOptions(field);
    const historical = choices && value !== null && !choices.includes(value);
    if (choices && highlights.includes(key) && !historical && (field.nullable || value !== null)) {
      return (
        <Stack key={key} gap={0.5}>
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            aria-label={label}
            value={value ?? "__null"}
            disabled={locked}
            onChange={(_, next: string | null) => {
              if (next !== null) change(next === "__null" ? null : next);
            }}
          >
            {choices.map((choice) => (
              <ToggleButton value={choice} key={choice}>
                {resultOptionLabel(choice)}
              </ToggleButton>
            ))}
            {field.nullable && (
              <ToggleButton sx={{ whiteSpace: "nowrap", minWidth: "fit-content" }} value="__null">
                Indefinido
              </ToggleButton>
            )}
          </ToggleButtonGroup>
        </Stack>
      );
    }
    if (choices) {
      return (
        <TextField
          key={key}
          select
          fullWidth
          size="small"
          disabled={locked}
          label={label}
          error={Boolean(errors[key])}
          helperText={errors[key]}
          value={value ?? "__null"}
          onChange={(event) => change(event.target.value === "__null" ? null : event.target.value)}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        >
          {(field.nullable || value === null) && (
            <MenuItem value="__null" disabled={!field.nullable}>
              {field.nullable ? "Indefinido" : "Selecione"}
            </MenuItem>
          )}
          {historical && (
            <MenuItem value={value!} disabled>
              Valor anterior ({value || "vazio"})
            </MenuItem>
          )}
          {choices.map((choice) => (
            <MenuItem key={choice} value={choice}>
              {resultOptionLabel(choice)}
            </MenuItem>
          ))}
        </TextField>
      );
    }
    const name = key === "NOME";
    return (
      <TextField
        key={key}
        fullWidth
        size="small"
        label={label}
        autoFocus={name}
        required={name || !field.nullable}
        disabled={locked}
        value={value ?? ""}
        type={field.type === "number" ? "number" : "text"}
        slotProps={{ htmlInput: { maxLength: field.maxLength, min: field.min, max: field.max } }}
        onChange={(event) =>
          change(!event.target.value && !name && field.nullable ? null : event.target.value)
        }
        error={Boolean(errors[key])}
        helperText={errors[key]}
      />
    );
  }

  return (
    <Stack gap={2.5} sx={{ pt: 1 }}>
      <Box sx={pair}>
        {input("NOME")}
        {input("TIPO")}
        {input("COD_ACAO")}
      </Box>
      {highlights.some((key) => available.has(key)) && <Box sx={grid}>{highlights.map(input)}</Box>}
      {cancelled && (
        <Alert severity="info">
          Ao cancelar propostas, o CRM marca venda, sucesso, pedido e proposta como “Não”.
        </Alert>
      )}
      <Box>
        {sections.map(({ title, keys }) =>
          keys.some((key) => available.has(key)) ? (
            <Accordion
              key={title}
              disableGutters
              elevation={0}
              variant="outlined"
              expanded={Boolean(expanded[title])}
              onChange={(_, next) => setExpanded((current) => ({ ...current, [title]: next }))}
              sx={{ "&:before": { display: "none" }, "& + &": { borderTop: 0 } }}
            >
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Typography fontWeight={600} variant="body2">
                  {title}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ ...(keys.includes("WHATS_ACAO") ? pair : grid), pt: 1.5 }}>
                {keys.map(input)}
              </AccordionDetails>
            </Accordion>
          ) : null,
        )}
      </Box>
    </Stack>
  );
}
