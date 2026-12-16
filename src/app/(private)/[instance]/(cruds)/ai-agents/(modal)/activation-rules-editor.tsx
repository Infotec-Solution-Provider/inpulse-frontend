import { useAuthContext } from "@/app/auth-context";
import aiService from "@/lib/services/ai.service";
import type {
  AiAgentActivationCondition,
  AiAgentActivationRule,
  AiAgentTriggerOption,
  AiAgentTriggerOptions,
} from "@/lib/sdk-local";
import { Add as AddIcon, Delete as DeleteIcon } from "@/lib/ui-system/crm-icons";
import {
  type ActivationRuleDraft,
  getActivationConditionError,
  MAX_ACTIVATION_IDS,
  MAX_ACTIVATION_KEYWORD_LENGTH,
  MAX_ACTIVATION_KEYWORDS,
  MAX_ACTIVATION_RULES,
  TIMEZONE_OPTIONS,
  WEEKDAY_OPTIONS,
} from "@/lib/utils/ai-agent-activation-rules";
import {
  Alert, Autocomplete, Box, Button, Chip, FormLabel, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import { useEffect, useState } from "react";

const CONDITION_LABELS: Record<AiAgentActivationCondition["type"], string> = {
  KEYWORD: "Palavra ou frase",
  SCHEDULE: "Dias e horários",
  CHANNEL: "Canal",
  SECTOR: "Setor",
};
const CONDITION_TYPES = Object.keys(CONDITION_LABELS) as AiAgentActivationCondition["type"][];

function createCondition(type: AiAgentActivationCondition["type"]): AiAgentActivationCondition {
  switch (type) {
    case "KEYWORD": return { type, keywords: [] };
    case "SCHEDULE": return { type, daysOfWeek: [], timezone: TIMEZONE_OPTIONS[0] };
    case "CHANNEL": return { type, channelIds: [] };
    case "SECTOR": return { type, sectorIds: [] };
  }
}

type CatalogState =
  | { status: "loading" | "error" }
  | { status: "loaded"; options: AiAgentTriggerOptions };

interface CatalogFieldProps {
  label: "Canal" | "Setor";
  ids: number[];
  options: AiAgentTriggerOption[];
  catalogStatus: CatalogState["status"];
  error?: string;
  onChange: (ids: number[]) => void;
}

function CatalogField({ label, ids, options, catalogStatus, error, onChange }: CatalogFieldProps) {
  const knownOptions = new Map(options.map((option) => [option.id, option]));
  const value = ids.map((id) => knownOptions.get(id) ?? {
    id,
    name: catalogStatus === "loaded" ? `${label} indisponível (#${id})` : `${label} #${id}`,
  });
  const missing = value.filter((option) => !knownOptions.has(option.id));
  const hasMissingOptions = catalogStatus === "loaded" && missing.length > 0;
  return (
    <Autocomplete
      multiple
      filterSelectedOptions
      options={[...options, ...missing]}
      value={value}
      loading={catalogStatus === "loading"}
      loadingText="Carregando opções…"
      noOptionsText="Nenhuma opção disponível"
      getOptionKey={(option) => option.id}
      getOptionLabel={(option) => option.name}
      getOptionDisabled={(option) => !knownOptions.has(option.id) || ids.length >= MAX_ACTIVATION_IDS}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      onChange={(_, selected) => onChange(selected.map((option) => option.id))}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label === "Canal" ? "Canais de entrada" : "Setores do atendimento"}
          error={!!error}
          helperText={error ?? (hasMissingOptions
            ? "Remova as opções indisponíveis para salvar alterações nestas regras."
            : "A condição é atendida quando um dos itens selecionados corresponde à conversa.")}
        />
      )}
    />
  );
}

interface ConditionFieldProps {
  condition: AiAgentActivationCondition;
  catalog: CatalogState;
  onChange: (condition: AiAgentActivationCondition) => void;
}

function ConditionField({ condition, catalog, onChange }: ConditionFieldProps) {
  const error = getActivationConditionError(condition);
  switch (condition.type) {
    case "KEYWORD":
      return (
        <Autocomplete
          multiple
          freeSolo
          options={[]}
          value={condition.keywords}
          onChange={(_, value, reason) => {
            if (reason === "createOption" && condition.keywords.length >= MAX_ACTIVATION_KEYWORDS) return;
            onChange({
              type: condition.type,
              keywords: [...new Set(value.map((word) => word.trim()).filter(Boolean))],
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Palavras ou frases"
              error={!!error}
              helperText={error ?? (condition.keywords.length >= MAX_ACTIVATION_KEYWORDS
                ? "Limite de 30 palavras ou frases."
                : "Pressione Enter para adicionar. Basta uma palavra ou frase inteira na mensagem.")}
              inputProps={{ ...params.inputProps, maxLength: MAX_ACTIVATION_KEYWORD_LENGTH }}
            />
          )}
        />
      );
    case "SCHEDULE": {
      const timezones = TIMEZONE_OPTIONS.includes(condition.timezone)
        ? TIMEZONE_OPTIONS
        : [...TIMEZONE_OPTIONS, condition.timezone];
      return (
        <Stack spacing={1.5}>
          <Stack role="group" aria-label="Dias da semana" direction="row" spacing={1} useFlexGap flexWrap="wrap">
            {WEEKDAY_OPTIONS.map((day) => {
              const selected = condition.daysOfWeek.includes(day.value);
              return (
                <Chip
                  key={day.value}
                  label={day.label}
                  aria-label={day.name}
                  aria-pressed={selected}
                  clickable
                  color={selected ? "primary" : "default"}
                  variant={selected ? "filled" : "outlined"}
                  onClick={() => onChange({
                    ...condition,
                    daysOfWeek: selected
                      ? condition.daysOfWeek.filter((value) => value !== day.value)
                      : [...condition.daysOfWeek, day.value].sort((left, right) => left - right),
                  })}
                />
              );
            })}
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              type="time"
              label="Início"
              fullWidth
              value={condition.startTime ?? ""}
              onChange={(event) => onChange({ ...condition, startTime: event.target.value || undefined })}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              type="time"
              label="Fim"
              fullWidth
              value={condition.endTime ?? ""}
              onChange={(event) => onChange({ ...condition, endTime: event.target.value || undefined })}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              select
              fullWidth
              label="Fuso horário"
              value={condition.timezone}
              onChange={(event) => onChange({ ...condition, timezone: event.target.value })}
            >
              {timezones.map((timezone) => <MenuItem key={timezone} value={timezone}>{timezone}</MenuItem>)}
            </TextField>
          </Stack>
          <Typography variant="caption" color={error ? "error" : "text.secondary"}>
            {error ?? "Deixe os horários em branco para o dia todo. Se a janela cruzar meia-noite, marque o dia de início."}
          </Typography>
        </Stack>
      );
    }
    case "CHANNEL":
      return <CatalogField
        label="Canal"
        ids={condition.channelIds}
        options={catalog.status === "loaded" ? catalog.options.channels : []}
        catalogStatus={catalog.status}
        error={error}
        onChange={(channelIds) => onChange({ type: condition.type, channelIds })}
      />;
    case "SECTOR":
      return <CatalogField
        label="Setor"
        ids={condition.sectorIds}
        options={catalog.status === "loaded" ? catalog.options.sectors : []}
        catalogStatus={catalog.status}
        error={error}
        onChange={(sectorIds) => onChange({ type: condition.type, sectorIds })}
      />;
  }
}

interface Props {
  rules: ActivationRuleDraft[];
  onChange: (rules: ActivationRuleDraft[]) => void;
}

export default function ActivationRulesEditor({ rules, onChange }: Props) {
  const { token, instance } = useAuthContext();
  const [catalog, setCatalog] = useState<CatalogState>({ status: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setCatalog({ status: "loading" });
    aiService.getAgentTriggerOptions(token, controller.signal).then(
      (options) => {
        if (!controller.signal.aborted) setCatalog({ status: "loaded", options });
      },
      () => {
        if (!controller.signal.aborted) setCatalog({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [token, instance, reload]);

  function updateRule(nextRule: ActivationRuleDraft) {
    onChange(rules.map((rule) => rule.draftId === nextRule.draftId ? nextRule : rule));
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        O agente pode iniciar o atendimento quando pelo menos uma regra corresponder à mensagem.
      </Typography>
      {catalog.status === "error" && (
        <Alert severity="warning" action={<Button color="inherit" onClick={() => setReload(reload + 1)}>Recarregar</Button>}>
          Não foi possível carregar os canais e setores da empresa.
        </Alert>
      )}
      {rules.map((rule, index) => {
        const availableTypes = CONDITION_TYPES.filter((type) => !rule.conditions.some((condition) => condition.type === type));
        return (
          <Stack
            key={rule.draftId}
            spacing={2}
            role="group"
            aria-label={`Regra ${index + 1}`}
            sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: { xs: 1.5, sm: 2 } }}
          >
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} justifyContent="space-between">
              <Typography variant="subtitle2" sx={{ alignSelf: { sm: "center" } }}>Regra {index + 1}</Typography>
              <Button
                startIcon={<DeleteIcon />}
                color="error"
                onClick={() => onChange(rules.filter((item) => item.draftId !== rule.draftId))}
              >
                Remover regra
              </Button>
            </Stack>
            <TextField
              select
              label="Condições necessárias"
              value={rule.operator}
              onChange={(event) => updateRule({ ...rule, operator: event.target.value as AiAgentActivationRule["operator"] })}
            >
              <MenuItem value="ALL">Todas as condições (E)</MenuItem>
              <MenuItem value="ANY">Qualquer condição (OU)</MenuItem>
            </TextField>
            {rule.conditions.map((condition) => (
              <Stack key={condition.type} spacing={1}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                  <FormLabel>{CONDITION_LABELS[condition.type]}</FormLabel>
                  <Button
                    size="small"
                    onClick={() => updateRule({
                      ...rule,
                      conditions: rule.conditions.filter((item) => item.type !== condition.type),
                    })}
                  >
                    Remover condição
                  </Button>
                </Stack>
                <ConditionField
                  condition={condition}
                  catalog={catalog}
                  onChange={(updated) => updateRule({
                    ...rule,
                    conditions: rule.conditions.map((item) => item.type === updated.type ? updated : item),
                  })}
                />
              </Stack>
            ))}
            {availableTypes.length > 0 && (
              <TextField
                select
                label="Adicionar condição"
                value=""
                onChange={(event) => updateRule({
                  ...rule,
                  conditions: [...rule.conditions, createCondition(event.target.value as AiAgentActivationCondition["type"])],
                })}
              >
                {availableTypes.map((type) => <MenuItem key={type} value={type}>{CONDITION_LABELS[type]}</MenuItem>)}
              </TextField>
            )}
          </Stack>
        );
      })}
      <Box>
        <Button
          variant="outlined"
          startIcon={<AddIcon />}
          disabled={rules.length >= MAX_ACTIVATION_RULES}
          onClick={() => onChange([
            ...rules,
            { draftId: Math.max(0, ...rules.map(({ draftId }) => draftId)) + 1, operator: "ALL", conditions: [] },
          ])}
        >
          Adicionar regra
        </Button>
      </Box>
    </Stack>
  );
}
