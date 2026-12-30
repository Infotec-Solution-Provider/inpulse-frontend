"use client";
import { CrmPage } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useAuthContext } from "@/app/auth-context";
import { createStateLookup } from "@/lib/geo-state-options";
import CrmMarketingClient, { type CrmResultAction } from "@/lib/sdk-local/crm-marketing.client";
import { crmError } from "@/lib/crm-marketing-form";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CrmMarketingField } from "@/lib/sdk-local/types/crm-marketing.types";
const SessionContext = createContext<{
  client: CrmMarketingClient;
  instance: string;
  token: string;
}>(null!);
export const useCrmSession = () => useContext(SessionContext);
export function CrmMarketingFrame({
  title,
  section,
  children,
}: {
  title: string;
  section?: string;
  children: ReactNode;
}) {
  const { user, instance, token, status } = useAuthContext();
  const client = useMemo(
    () =>
      new CrmMarketingClient(
        process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:8007",
        token ?? undefined,
        instance,
      ),
    [token, instance],
  );
  if (status === "loading")
    return (
      <Box p={3}>
        <CircularProgress aria-label="Carregando sessão" />
      </Box>
    );
  if (user?.NIVEL !== "ADMIN" || !token)
    return (
      <Box p={3}>
        <Alert severity="warning">Acesso restrito a administradores.</Alert>
      </Box>
    );
  return (
    <SessionContext.Provider key={`${instance}:${user.CODIGO}`} value={{ client, instance, token }}>
      <CrmPage
        title={title}
        breadcrumbs={[
          { label: "Campanhas" },
          ...(title === "Campanhas" ? [] : [{ label: title }]),
          ...(section ? [{ label: section }] : []),
        ]}
      >
        {children}
      </CrmPage>
    </SessionContext.Provider>
  );
}
export function useCrmMutation() {
  const { client } = useCrmSession(),
    current = useRef(client),
    mounted = useRef(true),
    writing = useRef(false);
  const [busy, setBusy] = useState(false),
    [gate, setGate] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  current.current = client;
  useCrmLeaveGuard(false, busy, gate);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (writing.current) {
      setGate(true);
      setError(
        "Sua sessão mudou durante a gravação. Recarregue os dados para conferir o resultado.",
      );
    }
  }, [client]);
  async function write<T>(work: () => Promise<T>): Promise<{ value: T } | null> {
    if (writing.current || gate) return null;
    writing.current = true;
    const started = client;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const value = await work();
      if (!mounted.current) return null;
      if (current.current !== started) {
        setGate(true);
        setError("Sua sessão mudou durante a gravação. Confira os dados antes de continuar.");
        return null;
      }
      return { value };
    } catch (failure) {
      if (mounted.current) {
        const details = crmError(failure);
        setError(details.message);
        if (details.reconcile || current.current !== started) setGate(true);
      }
      return null;
    } finally {
      writing.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return {
    busy,
    gate,
    error,
    success,
    write,
    setError,
    setSuccess,
    reconcile: () => {
      setGate(false);
      setError("");
    },
  };
}
export type LookupKind =
  | "units"
  | "groups"
  | "segments"
  | "origins"
  | "operators"
  | "cities"
  | "states";
type LookupOption = { id: string; label: string | null };
export function CrmLookup({
  kind,
  label,
  value,
  onChange,
  multiple = false,
  required = false,
  disabled = false,
  onLabelChange,
}: {
  kind: LookupKind;
  label: string;
  value: string | string[] | null;
  onChange: (value: string | string[] | null) => void;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  onLabelChange?: (label: string | null) => void;
}) {
  const { client } = useCrmSession(),
    [stateOptions] = useState(createStateLookup),
    [options, setOptions] = useState<LookupOption[]>([]),
    [selected, setSelected] = useState<LookupOption[]>([]),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [hasNext, setNext] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const request = kind === "states" ? stateOptions(search) : client.options(kind, search, page);
      void request
        .then((response) => {
          if (active) {
            setOptions((previous) =>
              page === 1
                ? response.data
                : [
                    ...previous,
                    ...response.data.filter((item) => !previous.some((old) => old.id === item.id)),
                  ],
            );
            setNext(response.page.hasNext);
            if (!response.supported) setError("Catálogo indisponível nesta instância.");
          }
        })
        .catch(() => {
          if (active) setError("Não foi possível carregar as opções.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, kind, search, page, stateOptions]);
  const ids = Array.isArray(value) ? value : value === null ? [] : [value],
    chosen = ids.map(
      (id) =>
        options.find((option) => option.id === id) ??
        selected.find((option) => option.id === id) ?? {
          id,
          label: ["cities", "states"].includes(kind) ? id : `Código ${id}`,
        },
    ),
    all = [
      ...chosen.filter((option) => !options.some((item) => item.id === option.id)),
      ...options,
    ];
  return (
    <Box sx={{ minWidth: 0 }}>
      <Autocomplete
        multiple={multiple}
        options={all}
        value={multiple ? chosen : (chosen[0] ?? null)}
        disabled={disabled}
        loading={loading}
        filterOptions={(options) => options}
        getOptionLabel={(option) =>
          `${option.label ?? "Sem nome"}${["cities", "states"].includes(kind) ? "" : ` (${option.id})`}`
        }
        isOptionEqualToValue={(option, chosen) => option.id === chosen.id}
        onInputChange={(_event, term, reason) => {
          if (reason === "input" || reason === "clear") {
            // Keep labels from the previous page while fetching a different search.
            setSelected(chosen);
            setSearch(term);
            setPage(1);
          }
        }}
        onChange={(_event, option) => {
          setSelected(Array.isArray(option) ? option : option ? [option] : []);
          setSearch("");
          setPage(1);
          onChange(Array.isArray(option) ? option.map((item) => item.id) : (option?.id ?? null));
          onLabelChange?.(
            Array.isArray(option)
              ? option.map((item) => item.label).join(", ")
              : (option?.label ?? null),
          );
        }}
        renderInput={(params) => (
          <TextField {...params} label={label} required={required} error={!!error} helperText={error || undefined} />
        )}
      />
      {hasNext && (
        <Button size="small" disabled={loading || disabled} onClick={() => setPage(page + 1)}>
          Carregar mais opções
        </Button>
      )}
    </Box>
  );
}
export function NullableCrmField({
  field,
  value,
  onChange,
  disabled,
  label,
  error,
  required = false,
}: {
  field: CrmMarketingField;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
  label: string;
  error?: string;
  required?: boolean;
}) {
  const choices = field.values ?? [],
    historical = value !== null && field.type === "enum" && !choices.includes(value);
  const lookup = field.key === "UNIDADE" ? "units" : field.key === "OPERADOR" ? "operators" : null;
  return (
    <Box>
      {lookup ? (
        <CrmLookup
          kind={lookup}
          label={label}
          value={value}
          disabled={disabled}
          onChange={(next) => onChange(Array.isArray(next) ? (next[0] ?? null) : next)}
        />
      ) : (
        <TextField
          required={required}
          error={Boolean(error)}
          label={label}
          fullWidth
          disabled={disabled || value === null}
          value={value ?? ""}
          select={field.type === "enum"}
          type={field.type === "number" ? "number" : "text"}
          multiline={field.type === "text" && (field.maxLength ?? 0) > 255}
          minRows={field.type === "text" && (field.maxLength ?? 0) > 255 ? 3 : undefined}
          onChange={(event) => onChange(event.target.value)}
          inputProps={{ maxLength: field.maxLength, min: field.min, max: field.max }}
          helperText={error || (field.type === "datetime" ? "AAAA-MM-DD HH:mm:ss" : undefined)}
        >
          {field.type === "enum"
            ? [
                ...(historical
                  ? [
                      <MenuItem key="historical" value={value!} disabled>
                        Valor histórico: {value || "vazio"}
                      </MenuItem>,
                    ]
                  : []),
                ...choices.map((choice) => (
                  <MenuItem key={choice} value={choice}>
                    {choice === "SIM" || choice === "S"
                      ? "Sim"
                      : choice === "NAO" || choice === "N"
                        ? "Não"
                        : choice}
                  </MenuItem>
                )),
              ]
            : undefined}
        </TextField>
      )}
      {field.nullable && (
        <FormControlLabel
          disabled={disabled}
          control={
            <Checkbox
              size="small"
              checked={value === null}
              onChange={(event) =>
                onChange(
                  event.target.checked ? null : field.type === "enum" ? (choices[0] ?? "") : "",
                )
              }
            />
          }
          label={<Typography variant="caption">Sem valor</Typography>}
        />
      )}
    </Box>
  );
}
export function CrmActionField({
  actions,
  field,
  value,
  onChange,
  disabled,
  error,
}: {
  actions: CrmResultAction<number | string>[];
  field: CrmMarketingField;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
  error?: string;
}) {
  const whatsapp = field.key === "WHATS_ACAO";
  const options = useMemo(() => {
    const choices = actions.map((row) => ({
      code: String(row.CODIGO) as string | null,
      label: whatsapp ? row.NOME : `${row.NOME} (${row.CODIGO})`,
      description: row.DESCRICAO,
      historical: false,
    }));
    if (field.nullable || whatsapp) {
      choices.unshift({
        code: whatsapp && (!field.nullable || value === "") ? "" : null,
        label: "Sem ação definida",
        description: whatsapp
          ? "Nenhuma ação adicional ao encerrar a conversa."
          : "A telefonia avançada exige uma ação. Para finalizar sem retorno, escolha “Concluir sem reagendar”.",
        historical: false,
      });
    }
    if (value !== null && !choices.some((option) => option.code === value)) {
      choices.unshift({
        code: value,
        label: `Ação anterior (${value || "vazia"})`,
        description: "Esta ação não consta no catálogo. O valor será mantido até você escolher outra opção.",
        historical: true,
      });
    }
    return choices;
  }, [actions, field.nullable, value, whatsapp]);
  const selected = options.find((option) => option.code === value) ?? null;
  return (
    <Autocomplete
      fullWidth
      size="small"
      options={options}
      value={selected}
      getOptionDisabled={(option) => option.historical}
      getOptionKey={(option) => option.code ?? "none"}
      filterOptions={(choices, { inputValue }) => {
        const normalize = (text: string) =>
          text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
        const query = normalize(inputValue);
        if (!query) return choices;
        const matches = choices.filter((item) =>
          normalize(`${item.label} ${item.description}`).includes(query),
        );
        // An exact code must come before a duration such as "20 minutos".
        return matches.sort((a, b) => Number(b.code === query) - Number(a.code === query));
      }}
      disableClearable={selected !== null}
      autoHighlight
      disabled={disabled}
      openText="Mostrar ações"
      closeText="Fechar opções"
      noOptionsText="Nenhuma ação encontrada."
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
      onChange={(_, option) => onChange(option?.code ?? null)}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props} aria-label={option.label}>
          <Stack sx={{ py: 0.5, overflowWrap: "anywhere" }}>
            <Typography variant="body2" fontWeight={600}>{option.label}</Typography>
            <Typography variant="caption" color="text.secondary">{option.description}</Typography>
          </Stack>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label={whatsapp ? "Ação no WhatsApp" : "Ação do CRM"}
          placeholder={whatsapp ? "Buscar ação" : "Buscar por nome ou código"}
          error={Boolean(error)}
          helperText={error || selected?.description}
        />
      )}
    />
  );
}
