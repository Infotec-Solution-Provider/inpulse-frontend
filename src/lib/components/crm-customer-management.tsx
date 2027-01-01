"use client";
import RecordLink from "@/lib/components/record-link";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { CrmPage, OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useAuthContext } from "@/app/auth-context";
import CustomerChangeHistoryAction from "@/app/(private)/[instance]/(cruds)/operational-log/customer-change-history-action";
import CustomerReleaseLink from "@/lib/components/customer-release-link";
import CustomerCrmClient from "@/lib/sdk-local/customer-crm.client";
import { validateCustomerLocality } from "@/lib/customer-locality-validation";
import type {
  CustomerCrmBrandLink,
  CustomerCrmField,
  CustomerCrmFormOptions,
  CustomerCrmLookupOption,
  CustomerCrmRecord,
  CustomerCrmSnapshot,
  CustomerCrmValue,
} from "@/lib/sdk-local/types/customer-crm.types";
import {
  CRM_FIELD_GROUPS,
  crmErrorDetails,
  crmFormPayload,
  type CustomerCrmDraft,
} from "@/lib/crm-customer-form";
import { hybridCache } from "@/lib/cache/hybrid-cache";
import {
  contactPhoneFields,
  contactPhonePayload,
  formatContactPhoneInput,
  parseContactPhone,
  storedContactPhone,
  type ContactPhoneDraft,
  type ContactPhoneField,
} from "@/lib/crm-contact-phone";
import CustomerRegistrationLocality from "@/lib/components/customer-registration-locality";
import { canFillCustomerField } from "@/lib/customer-edit-access";
import CustomerDocumentInput from "@/lib/components/customer-document-input";
import CustomerPhoneFields, { customerPhoneKeys } from "@/lib/components/customer-phone-fields";
import CustomerWhatsappContacts from "@/lib/components/customer-whatsapp-contacts";
import { createCacheScope } from "@/lib/cache/cache-scope";
import {
  Add,
  ArrowBack,
  Close,
  DeleteOutline,
  EditOutlined,
  ExpandMore,
  Refresh,
  SaveOutlined,
  VisibilityOutlined,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { UserRound, UserRoundPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";

interface LookupOption extends CustomerCrmLookupOption {
  historical?: boolean;
}
const lookupKinds = {
  "customer-groups": "groups",
  positions: "positions",
  origins: "origins",
  medias: "medias",
  brands: "brands",
  units: "units",
} as const;
export function CrmLookup({
  api,
  kind,
  label,
  value,
  onChange,
  disabled,
  error,
  size = "medium",
  namesOnly = false,
}: {
  api: CustomerCrmClient;
  kind: string;
  label: string;
  value: CustomerCrmValue | undefined;
  onChange: (value: CustomerCrmValue) => void;
  disabled: boolean;
  error?: string;
  size?: "small" | "medium";
  namesOnly?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [options, setOptions] = useState<LookupOption[]>([]),
    [loading, setLoading] = useState(false),
    [failed, setFailed] = useState(false),
    [hasMore, setHasMore] = useState(false);
  const selectedId = value == null || value === "" || (namesOnly && Number(value) <= 0) ? "" : String(value);
  const [resolved, setResolved] = useState<{ api: CustomerCrmClient; kind: string; id: string; label: string | null; failed?: boolean }>();
  const [picked, setPicked] = useState<LookupOption | null>(null);
  const selectedFromList = options.find((row) => row.id === selectedId) ?? (picked?.id === selectedId ? picked : undefined);
  const currentLabel = resolved?.api === api && resolved.kind === kind && resolved.id === selectedId ? resolved : undefined;
  useEffect(() => {
    if (!namesOnly || !selectedId || selectedFromList || currentLabel) return;
    let active = true;
    const resolve = async () => {
      const catalog = lookupKinds[kind as keyof typeof lookupKinds];
      if (catalog) {
        for (let page = 1; active; page++) {
          const result = await api.registrationLookup(catalog, selectedId, page);
          const row = result.data.find((item) => item.id === selectedId);
          if (row || !result.page.hasNext) return row?.label ?? null;
        }
        return null;
      }
      const rows = kind === "segments" ? await api.getSegments() : kind === "operators"
        ? await api.getOperators() : await api.getCampaigns();
      return rows.find((row) => String(row.CODIGO) === selectedId)?.NOME ?? null;
    };
    resolve().then((label) => {
      if (active) setResolved({ api, kind, id: selectedId, label });
    }).catch(() => {
      if (active) setResolved({ api, kind, id: selectedId, label: null, failed: true });
    });
    return () => { active = false; };
  }, [api, currentLabel, kind, namesOnly, selectedFromList, selectedId]);

  const sequence = useRef(0);
  useEffect(() => {
    const request = ++sequence.current;
    if (!open || disabled) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      try {
        let rows: CustomerCrmLookupOption[];
        let more = false;
        if (kind in lookupKinds) {
          const response = await api.registrationLookup(
            lookupKinds[kind as keyof typeof lookupKinds],
            search,
          );
          rows = response.data;
          more = response.page.hasNext;
        } else {
          const existing =
            kind === "segments"
              ? await api.getSegments()
              : kind === "operators"
                ? await api.getOperators()
                : await api.getCampaigns();
          const filtered = existing.filter(
            (row) =>
              !search ||
              (row.NOME ?? "")
                .toLocaleLowerCase("pt-BR")
                .includes(search.toLocaleLowerCase("pt-BR")),
          );
          rows = filtered.slice(0, 100).map((row) => ({ id: String(row.CODIGO), label: row.NOME }));
          more = filtered.length > 100;
        }
        if (request !== sequence.current) return;
        setOptions(rows.filter((row) => Number(row.id) > 0 && (!namesOnly || Boolean(row.label?.trim()))));
        setHasMore(more);
      } catch {
        if (request === sequence.current) {
          setFailed(true);
          setOptions([]);
        }
      } finally {
        if (request === sequence.current) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      sequence.current += 1;
    };
  }, [api, disabled, kind, namesOnly, open, search]);
  const selected = selectedId
    ? selectedFromList ?? {
        id: selectedId,
        label: namesOnly
          ? currentLabel?.label?.trim() || (currentLabel?.failed ? "Nome indisponível" : currentLabel ? "Nenhum" : "Carregando…")
          : `Código ${selectedId} (atual)`,
        historical: true,
      }
    : null;
  return (
    <Autocomplete<LookupOption>
      fullWidth
      size={size}
      open={open}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      value={selected}
      options={selected?.historical ? [selected, ...options] : options}
      disabled={disabled}
      loading={loading}
      filterOptions={(rows) => rows}
      getOptionLabel={(option) => option.label ?? (namesOnly ? "Nenhum" : `Código ${option.id}`)}
      getOptionDisabled={(option) => Boolean(option.historical)}
      isOptionEqualToValue={(option, item) => option.id === item.id}
      onInputChange={(_, text, reason) => {
        if (reason === "input") setSearch(text);
      }}
      onChange={(_, option) => {
        setPicked(option);
        onChange(option ? Number(option.id) : null);
      }}
      noOptionsText={failed ? "Não foi possível buscar as opções" : "Nenhum cadastro encontrado"}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={namesOnly ? "Nenhum" : undefined}
          InputLabelProps={namesOnly ? { ...params.InputLabelProps, shrink: true } : params.InputLabelProps}
          error={Boolean(error)}
          helperText={
            error ||
            (failed
              ? "Tente abrir a lista novamente."
              : hasMore
                ? "Digite para refinar a busca."
                : undefined)
          }
        />
      )}
    />
  );
}
function ContactPhoneInput({ field, input, original, disabled, error, onChange }: {
  field: ContactPhoneField;
  input?: string;
  original?: CustomerCrmRecord;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const [blurred, setBlurred] = useState(false);
  const saved = storedContactPhone(original, field);
  const message = error || (blurred && input !== undefined && input !== saved
    ? parseContactPhone(input, field).error
    : undefined);
  return (
    <TextField
      label={field.number.label}
      placeholder={field.number.name === "CELULAR" ? "(51) 99999-9999" : "(51) 3333-3333"}
      type="tel"
      size="small"
      fullWidth
      required={field.number.required || field.area.required}
      disabled={disabled}
      value={input ?? saved}
      error={Boolean(message)}
      helperText={message}
      slotProps={{ htmlInput: { inputMode: "tel" } }}
      onChange={(event) => {
        const target = event.target as HTMLInputElement;
        // Keep the caret in place while the user edits in the middle of the number.
        onChange(target.selectionStart === target.value.length
          ? formatContactPhoneInput(target.value)
          : target.value);
      }}
      onBlur={() => {
        setBlurred(true);
        if (input === undefined || input === saved) return;
        const formatted = formatContactPhoneInput(input);
        if (formatted !== input) onChange(formatted);
      }}
    />
  );
}

const contactFieldOrder = new Map(
  ["NOME", "CARGO", "ANIVERSARIO", "EMAIL", "CELULAR", "FONE_DIRETO", "FONE_RESIDENCIAL"]
    .map((name, index) => [name, index]),
);
const contactFieldRank = (name: string) => contactFieldOrder.get(name) ?? contactFieldOrder.size;

function CrmFields({
  api,
  fields,
  draft,
  setDraft,
  errors,
  disabled,
  original,
  locked = () => false,
  contactPhones,
  groupTabs = false,
  phoneEditorVersion,
  groupExtra,
  onCepPending,
  customerTabLabels = false,
}: {
  api: CustomerCrmClient;
  fields: CustomerCrmField[];
  draft: CustomerCrmDraft;
  setDraft: (draft: CustomerCrmDraft) => void;
  errors: Record<string, string>;
  disabled: boolean;
  original?: CustomerCrmRecord;
  locked?: (field: string) => boolean;
  contactPhones?: { draft: ContactPhoneDraft; setValue: (name: string, value: string) => void };
  groupTabs?: boolean;
  phoneEditorVersion?: string;
  groupExtra?: { group: string; content: ReactNode };
  onCepPending?: (pending: boolean) => void;
  customerTabLabels?: boolean;
}) {
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const cepRequest = useRef(0);
  useEffect(() => () => { cepRequest.current += 1; }, []);
  const [activeGroup, setActiveGroup] = useState<string>("identification");
  const [expanded, setExpanded] = useState<string[]>([
    ...new Set([
      "identification",
      ...fields.filter((field) => field.required).map((field) => field.group),
    ]),
  ]);
  useEffect(() => {
    const first = fields.find((field) => errors[field.name]);
    if (first) {
      if (groupTabs) setActiveGroup(first.group);
      setExpanded((current) =>
        current.includes(first.group) ? current : [...current, first.group],
      );
    }
  }, [errors, fields, groupTabs]);
  const change = (name: string, value: CustomerCrmValue) => setDraft({ ...draft, [name]: value });
  const combinedPhones = contactPhones ? contactPhoneFields(fields) : [];
  const fieldSize = contactPhones ? "small" : "medium";
  const render = (field: CustomerCrmField) => {
    const fieldDisabled = disabled || locked(field.name);
    if (combinedPhones.some((slot) => slot.area.name === field.name)) return null;
    const phone = combinedPhones.find((slot) => slot.number.name === field.name);
    if (phone && contactPhones) return (
      <ContactPhoneInput
        key={field.name}
        field={phone}
        input={contactPhones.draft[field.name]}
        original={original}
        disabled={fieldDisabled}
        error={errors[field.name] || errors[phone.area.name]}
        onChange={(value) => contactPhones.setValue(field.name, value)}
      />
    );
    const value = draft[field.name],
      label = `${field.label}${field.required ? " *" : ""}`;
    if (field.name === "CPF_CNPJ" || field.name === "IE_RG")
      return (
        <CustomerDocumentInput
          key={field.name}
          kind={field.name}
          label={field.name === "CPF_CNPJ" ? "CPF/CNPJ" : "RG / Inscrição estadual"}
          required={field.required}
          value={value == null ? null : String(value)}
          person={String(draft.PESSOA ?? "")}
          state={String(draft.ESTADO ?? "")}
          maxLength={field.maxLength}
          onChange={(next) => change(field.name, next === "" && field.nullable ? null : next)}
          disabled={fieldDisabled}
          error={errors[field.name]}
          size={fieldSize}
        />
      );
    if (field.lookup)
      return (
        <CrmLookup
          key={field.name}
          api={api}
          kind={field.lookup}
          namesOnly={field.group === "origin"}
          label={label}
          value={value}
          onChange={(next) => change(field.name, next)}
          disabled={fieldDisabled}
          error={errors[field.name]}
          size={fieldSize}
        />
      );
    if (field.type === "enum")
      return (
        <TextField
          key={field.name}
          select
          label={label}
          size={fieldSize}
          fullWidth
          value={value === undefined ? "__DEFAULT__" : value === null ? "__EMPTY__" : value}
          disabled={fieldDisabled}
          onChange={(event) => {
            if (event.target.value === "__DEFAULT__")
              setDraft({ ...draft, [field.name]: undefined });
            else change(field.name, event.target.value === "__EMPTY__" ? null : event.target.value);
          }}
          error={Boolean(errors[field.name])}
          helperText={errors[field.name]}
        >
          {!original && <MenuItem value="__DEFAULT__">Usar padrão do cadastro</MenuItem>}
          {field.nullable && <MenuItem value="__EMPTY__">Não informado</MenuItem>}
          {field.options?.map((option) => (
            <MenuItem key={option} value={option}>
              {(
                {
                  SIM: "Sim",
                  NAO: "Não",
                  FIS: "Pessoa física",
                  JUR: "Pessoa jurídica",
                  M: "Masculino",
                  F: "Feminino",
                } as Record<string, string>
              )[option] ?? option}
            </MenuItem>
          ))}
        </TextField>
      );
    const multiline = field.name.startsWith("OBS_");
    const contactName = Boolean(contactPhones) && field.name === "NOME";
    const contactEmail = Boolean(contactPhones) && field.name === "EMAIL";
    let inputType = "text";
    if (contactEmail) inputType = "email";
    if (field.type === "integer") inputType = "number";
    if (field.type === "date") inputType = "date";
    return (
      <TextField
        key={field.name}
        label={label}
        size={fieldSize}
        fullWidth
        disabled={fieldDisabled}
        value={value ?? ""}
        type={inputType}
        autoFocus={contactName}
        autoComplete={contactName ? "name" : contactEmail ? "email" : undefined}
        multiline={multiline}
        minRows={multiline ? 3 : undefined}
        onChange={(event) => {
          const text = event.target.value;
          change(
            field.name,
            text === "" && field.nullable ? null : field.type === "integer" ? Number(text) : text,
          );
        }}
        onBlur={field.name !== "CEP" ? undefined : async () => {
          if (!onCepPending) return;
          const initial = latestDraft.current;
          const cep = String(initial.CEP ?? "").replace(/\D/g, "");
          if (cep.length !== 8) return;
          const request = ++cepRequest.current;
          onCepPending?.(true);
          try {
            const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(8000) });
            if (!response.ok) throw new Error("CEP indisponível");
            const result = await response.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
            if (request !== cepRequest.current || result.erro || String(latestDraft.current.CEP ?? "").replace(/\D/g, "") !== cep) return;
            const current = latestDraft.current;
            setDraft({ ...current,
              ...(result.logradouro && current.END_RUA === initial.END_RUA ? { END_RUA: result.logradouro } : {}),
              ...(result.bairro && current.BAIRRO === initial.BAIRRO ? { BAIRRO: result.bairro } : {}),
              ...(result.localidade && current.CIDADE === initial.CIDADE && current.ESTADO === initial.ESTADO ? { CIDADE: result.localidade } : {}),
              ...(result.uf && current.CIDADE === initial.CIDADE && current.ESTADO === initial.ESTADO ? { ESTADO: result.uf } : {}),
            });
          } catch { /* O endereço pode ser preenchido manualmente. */ }
          finally { if (request === cepRequest.current) onCepPending?.(false); }
        }}
        error={Boolean(errors[field.name])}
        helperText={
          errors[field.name] ||
          (field.maxLength && String(value ?? "").length > field.maxLength * 0.8
            ? `${String(value ?? "").length} de ${field.maxLength} caracteres`
            : undefined)
        }
        slotProps={{
          inputLabel: field.type === "date" ? { shrink: true } : {},
          htmlInput: {
            maxLength: field.maxLength,
            ...(field.type === "integer" ? { min: 0, step: 1 } : {}),
          },
        }}
      />
    );
  };
  return (
    <Stack spacing={contactPhones ? 0 : 1}>
      {(() => {
        const groups = CRM_FIELD_GROUPS.filter((group) => fields.some((field) => field.group === group.id));
        const selected = groups.some((group) => group.id === activeGroup) ? activeGroup : groups[0]?.id;
        const groupContent = (group: (typeof CRM_FIELD_GROUPS)[number]) => {
          const groupFields = fields.filter((field) => field.group === group.id);
          const state = groupFields.find((field) => field.name === "ESTADO");
          const city = groupFields.find((field) => field.name === "CIDADE");
          const hasPhones = group.id === "phones" && groupFields.some((field) => field.name === "FONE1");
          return (
            <Stack spacing={2}>
              {hasPhones && (
                <CustomerPhoneFields
                  key={phoneEditorVersion}
                  locked={locked}
                  fields={groupFields}
                  draft={draft}
                  onChange={(patch) => setDraft({ ...draft, ...patch })}
                  errors={errors}
                  disabled={disabled}
                />
              )}
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2,minmax(0,1fr))" }, gap: 2 }}>
                {(state || city) && (
                  <CustomerRegistrationLocality
                    lockState={locked("ESTADO")}
                    lockCity={locked("CIDADE")}
                    state={String(draft.ESTADO ?? "")}
                    city={String(draft.CIDADE ?? "")}
                    showState={Boolean(state)}
                    showCity={Boolean(city)}
                    stateRequired={state?.required}
                    cityRequired={city?.required}
                    cityMaxLength={city?.maxLength}
                    stateError={errors.ESTADO}
                    cityError={errors.CIDADE}
                    disabled={disabled}
                    size={fieldSize}
                    onChange={(next) => setDraft({
                      ...draft,
                      ...(state && next.state !== String(draft.ESTADO ?? "") ? { ESTADO: next.state || (state.nullable ? null : "") } : {}),
                      ...(city && next.city !== String(draft.CIDADE ?? "") ? { CIDADE: next.city || (city.nullable ? null : "") } : {}),
                    })}
                  />
                )}
                {groupFields.filter((field) => field !== state && field !== city && !(hasPhones && customerPhoneKeys.has(field.name))).map(render)}
              </Box>
              {groupExtra?.group === group.id && groupExtra.content}
            </Stack>
          );
        };
        if (contactPhones) return groups.map((group) => {
          const groupFields = fields.filter((field) => group.id === field.group);
          groupFields.sort((left, right) => contactFieldRank(left.name) - contactFieldRank(right.name));

          return (
            <Box
              key={group.id}
              component="section"
              aria-label={group.label}
              sx={{
                py: { xs: 2, sm: 2.5 },
                "& + &": { borderTop: "1px solid var(--ip-border)" },
              }}
            >
              <Typography component="h3" variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                {group.label}
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "minmax(0, 1fr)",
                    sm: "repeat(2, minmax(0, 1fr))",
                    md: group.id === "identification" ? "repeat(4, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))",
                  },
                  alignItems: "start",
                  gap: 1.5,
                }}
              >
                {groupFields.map((field) => {
                  const input = render(field);
                  if (!input) return null;
                  const wide = field.name === "NOME";
                  const full = field.name === "EMAIL" || field.name.startsWith("OBS_");
                  return (
                    <Box key={field.name} sx={{ minWidth: 0, gridColumn: full ? "1 / -1" : { sm: wide ? "span 2" : "auto" } }}>
                      {input}
                    </Box>
                  );
                })}
              </Box>
            </Box>
          );
        });
        if (groupTabs) return (
          <Box>
            <Tabs value={selected ?? false} onChange={(_, value: string) => setActiveGroup(value)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Seções do cadastro" sx={{ mb: 2 }}>
              {groups.map((group) => {
                const label = customerTabLabels && group.id === "identification" ? "Cliente" : customerTabLabels && group.id === "phones" ? "Telefones" : group.label;
                return <Tab key={group.id} value={group.id} id={`customer-group-tab-${group.id}`} aria-controls={`customer-group-panel-${group.id}`} label={fields.some(field => field.group === group.id && errors[field.name]) ? `${label} •` : label} />;
              })}
            </Tabs>
            {groups.filter(group => group.id === selected).map(group => (
              <Box key={group.id} role="tabpanel" id={`customer-group-panel-${group.id}`} aria-labelledby={`customer-group-tab-${group.id}`}>{groupContent(group)}</Box>
            ))}
          </Box>
        );
        return groups.map(group => (
          <Accordion key={group.id} disableGutters expanded={expanded.includes(group.id)} onChange={(_, checked) => setExpanded(current => checked ? [...current, group.id] : current.filter(item => item !== group.id))} variant="outlined">
            <AccordionSummary expandIcon={<ExpandMore />}><Typography component="h3" fontSize={14} fontWeight={600}>{group.label}</Typography></AccordionSummary>
            <AccordionDetails>{groupContent(group)}</AccordionDetails>
          </Accordion>
        ));
      })()}
    </Stack>
  );
}
type Gate = { state: "pending" | "unknown"; at: number } | null;
function readGate(key: string): Gate {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as Gate;
    return value?.state === "pending" && Date.now() - value.at > 70_000
      ? { state: "unknown", at: value.at }
      : value;
  } catch {
    return null;
  }
}
function storeGate(key: string, gate: Gate) {
  try {
    if (gate) sessionStorage.setItem(key, JSON.stringify(gate));
    else sessionStorage.removeItem(key);
  } catch {
    /* The current component still keeps its gate if storage is unavailable. */
  }
  window.dispatchEvent(new Event("crm-registration-gate"));
}
export function CustomerCrmEditor({
  instance,
  userId,
  token,
  customerId,
  embedded,
}: {
  instance: string;
  userId: number;
  token: string;
  customerId?: number;
  embedded?: {
    canEdit: boolean;
    onChange: () => void;
    onClose?: () => void;
    closeRequestRef?: Ref<() => void>;
    refreshVersion: number;
    active: boolean;
    supplement?: boolean;
    onCreated?: () => void;
  };
}) {
  const router = useRouter(),
    api = useMemo(
      () => new CustomerCrmClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002"),
      [],
    );
  const storageKey = `crm-registration:${instance}:${userId}:${customerId ?? "new"}`;
  const [gate, setGate] = useState<Gate>(() => readGate(storageKey)),
    [reconcile, setReconcile] = useState(false),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [validatingLocality, setValidatingLocality] = useState(false),
    [cepPending, setCepPending] = useState(false);
  const [options, setOptions] = useState<CustomerCrmFormOptions | null>(null),
    [snapshot, setSnapshot] = useState<CustomerCrmSnapshot | null>(null),
    [draft, setDraft] = useState<CustomerCrmDraft>({}),
    [deactivationReason, setDeactivationReason] = useState(""),
    [errors, setErrors] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState<CustomerCrmSnapshot[]>([]),
    [brands, setBrands] = useState<CustomerCrmBrandLink[]>([]),
    [tab, setTab] = useState(0),
    [message, setMessage] = useState(""),
    [success, setSuccess] = useState("");
  const [contact, setContact] = useState<{
      original?: CustomerCrmSnapshot;
      draft: CustomerCrmDraft;
      phones: ContactPhoneDraft;
      viewOnly?: boolean;
    } | null>(null),
    [contactErrors, setContactErrors] = useState<Record<string, string>>({}),
    [brand, setBrand] = useState<CustomerCrmValue | undefined>(null),
    [deleteTarget, setDeleteTarget] = useState<{
      kind: "contact" | "brand";
      record: CustomerCrmSnapshot | CustomerCrmBrandLink;
    } | null>(null);
  const [discardAction, setDiscardAction] = useState<"reload" | "contact" | "leave" | "new" | null>(
    null,
  );
  const current = useRef({ token, customerId, instance }),
    alive = useRef(true),
    request = useRef(0),
    checking = useRef(false),
    writing = useRef(false),
    refreshedVersion = useRef(embedded?.refreshVersion);
  current.current = { token, customerId, instance };
  const contextKey = `${instance}:${customerId ?? "new"}:${token}`;
  const active = (key: string) =>
    alive.current &&
    key ===
      `${current.current.instance}:${current.current.customerId ?? "new"}:${current.current.token}`;
  const allFields = snapshot?.fields ?? options?.customer.fields ?? [];
  const fields = embedded?.supplement
    ? allFields.filter(field => ["GRUPO", "ORIGEM", "COD_MIDIA", "COD_UNIDADE", "OPERADOR", "PERIODO_RECOMPRA", "STATUS_CAD", "BLOCK_COMPRAS"].includes(field.name))
    : allFields;
  const
    parsed = crmFormPayload(fields, draft, snapshot?.record),
    dirty = embedded
      ? fields.some((field) => draft[field.name] !== snapshot?.record[field.name])
      : Boolean(options && parsed.hasChanges && Object.keys(draft).length);
  const editable = embedded?.canEdit !== false && snapshot?.writable !== false;
  const editingContact = Boolean(contact && !contact.viewOnly);
  const access = options?.registrationAccess;
  const canEditContacts = editable && access?.editContacts === true;
  const canDeleteContacts = editable && access?.deleteContacts === true;
  const contactEditable = canEditContacts && editingContact;
  const customerEditable = editable && (customerId === undefined || Boolean(access));
  const locked = (name: string) => Boolean(snapshot && !canFillCustomerField(access, snapshot.record[name]));
  const fieldsDisabled = saving || validatingLocality || Boolean(embedded && loading);
  const showWriteActions = !embedded || editable;
  const blocked = loading || saving || validatingLocality || cepPending || Boolean(gate) || reconcile || !editable;
  const load = async (confer = false) => {
    const sequence = ++request.current,
      context = contextKey;
    api.setRegistrationContext(instance, token);
    setLoading(true);
    setMessage("");
    try {
      const [formOptions, loaded, loadedContacts, loadedBrands] = await Promise.all([
        api.getRegistrationOptions(),
        customerId !== undefined ? api.getRegistration(customerId) : null,
        customerId && customerId > 0 ? api.listRegistrationContacts(customerId) : [],
        customerId && customerId > 0 ? api.listRegistrationBrands(customerId) : [],
      ]);
      if (!active(context) || sequence !== request.current) return;
      setOptions(formOptions);
      setSnapshot(loaded);
      setDraft(loaded ? { ...loaded.record } : {});
      setDeactivationReason("");
      setContacts(loadedContacts);
      setBrands(loadedBrands);
      setErrors({});
      if (confer) {
        storeGate(storageKey, null);
        setGate(null);
        setReconcile(false);
        setContact(null);
        setDeleteTarget(null);
        setSuccess("Dados conferidos e atualizados.");
      }
    } catch (error) {
      if (active(context) && sequence === request.current)
        setMessage(crmErrorDetails(error).message);
    } finally {
      if (active(context) && sequence === request.current) setLoading(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current += 1;
    };
  }, []);
  useEffect(() => {
    if (writing.current || dirty || editingContact) {
      setReconcile(true);
      setMessage("Sua sessão mudou. O rascunho foi preservado; confira os dados para continuar.");
    } else void load();
  }, [token]); // A session renewal must never replace an unsaved draft or replay an in-flight write.
  const refreshVersion = embedded?.refreshVersion;
  const visible = embedded?.active;
  useEffect(() => {
    if (
      !visible || refreshedVersion.current === refreshVersion || loading || saving ||
      writing.current || gate || reconcile || dirty || contact || deleteTarget
    ) return;
    refreshedVersion.current = refreshVersion;
    void load();
  }, [visible, refreshVersion, loading, saving, gate, reconcile, dirty, contact, deleteTarget]);
  useEffect(() => {
    const refresh = () => setGate(readGate(storageKey));
    window.addEventListener("crm-registration-gate", refresh);
    return () => window.removeEventListener("crm-registration-gate", refresh);
  }, [storageKey]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty || saving || editingContact) event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [editingContact, dirty, saving]);
  useCrmLeaveGuard(dirty || editingContact, saving || validatingLocality, Boolean(gate) || reconcile);
  const requestClose = () => {
    if (saving || writing.current || checking.current || gate?.state === "pending") return;
    if (dirty || editingContact) setDiscardAction("leave");
    else embedded?.onClose?.();
  };
  useImperativeHandle(embedded?.closeRequestRef, () => requestClose);
  const invalidate = () => {
    void hybridCache
      .invalidateResource(createCacheScope(instance, userId), "customer-page")
      .catch(() => {});
  };
  const mutate = async (work: () => Promise<void>, refresh?: () => Promise<void>) => {
    if (blocked || writing.current) return;
    const context = contextKey;
    api.setRegistrationContext(instance, token);
    writing.current = true;
    setSaving(true);
    setMessage("");
    setSuccess("");
    storeGate(storageKey, { state: "pending", at: Date.now() });
    try {
      try {
        await work();
      } catch (error) {
        const detail = crmErrorDetails(error),
          unknown =
            detail.outcome === "UNKNOWN" || detail.status === undefined || detail.status >= 500;
        storeGate(storageKey, unknown ? { state: "unknown", at: Date.now() } : null);
        if (active(context)) {
          setMessage(detail.message);
          if (unknown || detail.code?.endsWith("_CHANGED")) setReconcile(true);
        }
        return;
      }
      storeGate(storageKey, null);
      invalidate();
      if (active(context)) {
        try {
          embedded?.onChange();
          await refresh?.();
        } catch {
          if (active(context)) setMessage("A alteração foi salva. Use Conferir dados para atualizar a lista.");
        }
      }
    } finally {
      writing.current = false;
      if (active(context)) setSaving(false);
      else if (alive.current) {
        setSaving(false);
        setReconcile(true);
      }
    }
  };
  const save = async () => {
    if (blocked || !customerEditable || checking.current || writing.current) return;
    setErrors(parsed.errors);
    if (!parsed.valid || !parsed.hasChanges) return;
    if (customerId === undefined || Object.hasOwn(parsed.values, "ESTADO") || Object.hasOwn(parsed.values, "CIDADE")) {
      const context = contextKey;
      checking.current = true;
      setValidatingLocality(true);
      try {
        const state = String(draft.ESTADO ?? "");
        const localityError = await validateCustomerLocality(state, String(draft.CIDADE ?? ""));
        if (!active(context) || readGate(storageKey)) return;
        if (localityError) {
          const hasState = fields.some(field => field.name === "ESTADO");
          const hasCity = fields.some(field => field.name === "CIDADE");
          setErrors({ ...parsed.errors, [hasState && (!state || !hasCity) ? "ESTADO" : "CIDADE"]: localityError });
          setMessage(localityError);
          return;
        }
      } finally {
        checking.current = false;
        if (alive.current) setValidatingLocality(false);
      }
    }
    if (draft.ATIVO === "NAO" && (!snapshot || snapshot.record.ATIVO !== "NAO") && !snapshot?.hasDeactivationHistory && !deactivationReason.trim()) {
      setErrors({ ...parsed.errors, ATIVO: "Informe o motivo da inativação." });
      setMessage("Informe o motivo da inativação.");
      return;
    }
    const context = contextKey;
    let created = false;
    await mutate(async () => {
      const next =
        customerId === undefined
          ? await api.createRegistration({ ...parsed.values, ...(draft.ATIVO === "NAO" ? { deactivationReason } : {}) })
          : await api.updateRegistration(customerId, {
              changes: parsed.values,
              version: snapshot!.version,
              ...(parsed.values.ATIVO === "NAO" ? { deactivationReason } : {}),
            });
      if (!active(context)) return;
      setSnapshot({ ...next, hasDeactivationHistory: next.record.ATIVO === "NAO" || snapshot?.hasDeactivationHistory });
      setDraft({ ...next.record });
      setDeactivationReason("");
      setErrors({});
      setSuccess("Cadastro salvo.");
      created = customerId === undefined;
      if (created && !embedded?.onCreated)
        router.replace(`/${instance}/crm-customers/${next.record.CODIGO}`);
    });
    if (created && active(context)) embedded?.onCreated?.();
  };
  const saveContact = async () => {
    if (!contact || !contactEditable || blocked || !customerId || !options) return;
    const fields = contact.original?.fields ?? options.contact.fields;
    const phones = contactPhonePayload(fields, contact.phones, contact.original?.record);
    const result = crmFormPayload(
      fields,
      { ...contact.draft, ...phones.values },
      contact.original?.record,
    );
    setContactErrors({ ...result.errors, ...phones.errors });
    if (!result.valid || Object.keys(phones.errors).length || !result.hasChanges) return;
    const context = contextKey;
    await mutate(async () => {
      const saved = contact.original
        ? await api.updateRegistrationContact(customerId, Number(contact.original.record.CODIGO), {
            changes: result.values,
            version: contact.original.version,
          })
        : await api.createRegistrationContact(customerId, result.values);
      if (active(context)) {
        setContacts((items) => contact.original
          ? items.map((item) => item.record.CODIGO === saved.record.CODIGO ? saved : item)
          : [...items, saved]);
        setContact(null);
        setContactErrors({});
        setSuccess("Contato salvo.");
      }
    }, async () => {
      const next = await api.listRegistrationContacts(customerId);
      if (active(context)) setContacts(next);
    });
  };
  const remove = async () => {
    if (!deleteTarget || blocked || !customerId || (deleteTarget.kind === "contact" && !canDeleteContacts)) return;
    const context = contextKey;
    const id = Number(deleteTarget.record.record.CODIGO);
    const { version } = deleteTarget.record;
    await mutate(async () => {
      if (deleteTarget.kind === "contact") {
        await api.deleteRegistrationContact(customerId, id, version);
        if (active(context)) setContacts((items) => items.filter((item) => Number(item.record.CODIGO) !== id));
      } else {
        await api.deleteRegistrationBrand(customerId, id, version);
        if (active(context)) setBrands((items) => items.filter((item) => Number(item.record.CODIGO) !== id));
      }
      if (active(context)) {
        setDeleteTarget(null);
        setSuccess("Vínculo removido.");
      }
    }, async () => {
      if (deleteTarget.kind === "contact") {
        const next = await api.listRegistrationContacts(customerId);
        if (active(context)) setContacts(next);
      } else {
        const next = await api.listRegistrationBrands(customerId);
        if (active(context)) setBrands(next);
      }
    });
  };
  const confer = () => {
    if (checking.current || writing.current) return;
    if (dirty || editingContact) setDiscardAction("reload");
    else void load(true);
  };
  const closeContact = () => {
    if (saving) return;
    if (editingContact) setDiscardAction("contact");
    else setContact(null);
  };
  const confirmDiscard = () => {
    if (saving || writing.current || checking.current || gate?.state === "pending") return;
    const action = discardAction;
    setDiscardAction(null);
    if (action === "reload") void load(true);
    else if (action === "contact") setContact(null);
    else if (action === "leave") {
      if (embedded) embedded.onClose?.();
      else router.push(`/${instance}/customers`);
    } else if (action === "new") {
      storeGate(storageKey, null);
      setGate(null);
      setReconcile(false);
      setMessage("");
      setSnapshot(null);
      setDraft({});
    }
  };
  const refreshAction = (
    <OperationalIconButton
      label="Conferir dados"
      tooltip="Conferir dados"
      onClick={confer}
      disabled={saving || validatingLocality || gate?.state === "pending" || loading || (customerId === undefined && Boolean(gate))}
    >
      <UiIcon name="refresh" scale="toolbar" />
    </OperationalIconButton>
  );
  const content = (
    <>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}
      {message && (
        <Alert severity={reconcile || gate ? "warning" : "error"} sx={{ mb: 2 }}>
          {message}
        </Alert>
      )}
      {(gate || reconcile) && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {gate?.state === "pending"
            ? "Aguardando a confirmação da gravação."
            : customerId === undefined
              ? "Confira a lista de clientes antes de iniciar outro cadastro, pois a gravação pode ter sido concluída."
              : "Confira os dados atuais antes de salvar novamente. Seu rascunho foi preservado."}
          {customerId === undefined && gate?.state !== "pending" && (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
              <Button onClick={embedded?.onCreated ? requestClose : () => router.push(`/${instance}/customers`)}>
                Abrir lista de clientes
              </Button>
              <Button onClick={() => setDiscardAction("new")}>Já conferi a lista</Button>
            </Stack>
          )}
        </Alert>
      )}
      {snapshot?.writable === false && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Este cadastro do sistema está disponível somente para consulta.
        </Alert>
      )}
      {options && customerId !== undefined && editable && !access && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Não foi possível confirmar suas permissões para editar dados e contatos. Recarregue a ficha.
        </Alert>
      )}
      {!embedded && customerEditable && snapshot && access?.mode === "NULOS" && (
        <Alert severity="info" sx={{ mb: 2 }}>Você pode preencher apenas os campos vazios do cliente.</Alert>
      )}
      {!options && !loading ? (
        <Button onClick={() => void load()}>Tentar carregar novamente</Button>
      ) : (
        options && (
          <>
            {!embedded?.supplement && customerId !== undefined && customerId > 0 && (
              <Tabs
                value={tab}
                onChange={(_, next) => setTab(next)}
                variant="scrollable"
                scrollButtons="auto"
                sx={{ mb: 2 }}
              >
                <Tab label={embedded ? "Dados cadastrais" : "Cadastro"} />
                <Tab label={`Contatos (${contacts.length})`} />
                <Tab label={`Marcas (${brands.length})`} />
              </Tabs>
            )}
            {(embedded?.supplement || tab === 0) && (
              <Stack gap={2}>
                <CrmFields
                  api={api}
                  fields={fields}
                  draft={draft}
                  setDraft={(next) => {
                    setDraft(next);
                    if ((next.ESTADO !== draft.ESTADO || next.CIDADE !== draft.CIDADE) && (errors.ESTADO || errors.CIDADE)) {
                      const remaining = { ...errors };
                      delete remaining.ESTADO;
                      delete remaining.CIDADE;
                      setErrors(remaining);
                      if (message === errors.ESTADO || message === errors.CIDADE) setMessage("");
                    }
                  }}
                  errors={errors}
                  disabled={fieldsDisabled || !customerEditable}
                  locked={locked}
                  original={snapshot?.record}
                  groupTabs
                  phoneEditorVersion={snapshot?.version}
                  onCepPending={customerId === undefined ? setCepPending : undefined}
                  customerTabLabels={Boolean(embedded?.onCreated)}
                  groupExtra={{
                    group: fields.find(field => field.name === "ATIVO")?.group ?? "administration",
                    content: editable && draft.ATIVO === "NAO" && (!snapshot || snapshot.record.ATIVO !== "NAO") && (
                      snapshot?.hasDeactivationHistory
                        ? <Alert severity="info">Este cliente já possui um motivo registrado no histórico de inativação.</Alert>
                        : <TextField label="Motivo da inativação" value={deactivationReason} onChange={event => setDeactivationReason(event.target.value)} multiline minRows={2} required disabled={fieldsDisabled} inputProps={{ maxLength: 4000 }} />
                    ),
                  }}
                />
              </Stack>
            )}
            {!embedded?.supplement && tab === 1 && (
              <Stack spacing={2}>
                {!embedded && customerId !== undefined && customerId > 0 && Number(snapshot?.record.CODIGO) === customerId && (
                  <>
                    <CustomerWhatsappContacts customerId={customerId} allowEdit={!blocked} />
                    <Typography component="h3" fontWeight={700}>Contatos do CRM</Typography>
                  </>
                )}
                {canEditContacts && (
                  <Box>
                    <Button
                      variant="contained"
                      startIcon={<Add />}
                      disabled={blocked}
                      onClick={() => {
                        setContact({ draft: {}, phones: {} });
                        setContactErrors({});
                        setMessage("");
                      }}
                    >
                      Adicionar contato
                    </Button>
                  </Box>
                )}
                <TableContainer className="ip-crud-table" sx={{ maxWidth: "100%" }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Nome</TableCell>
                        <TableCell>E-mail</TableCell>
                        <TableCell>Telefone</TableCell>
                        <TableCell align="right">Ações</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {contacts.map((item) => {
                        const viewOnly = !canEditContacts || !item.writable;
                        const openContact = () => {
                          setContact({ original: item, draft: { ...item.record }, phones: {}, viewOnly });
                          setContactErrors({});
                          setMessage("");
                        };
                        return (
                          <TableRow key={String(item.record.CODIGO)}>
                            <TableCell data-label="Nome">
                              {embedded ? item.record.NOME : (
                                <RecordLink
                                  reference={{ kind: "customer-contact", id: item.record.CODIGO, customerId }}
                                  onOpen={openContact}
                                  unavailable={viewOnly ? loading : blocked}
                                >
                                  {item.record.NOME}
                                </RecordLink>
                              )}
                            </TableCell>
                            <TableCell data-label="E-mail" sx={{ overflowWrap: "anywhere" }}>
                              {item.record.EMAIL || "—"}
                            </TableCell>
                            <TableCell data-label="Telefone">
                              {item.record.CELULAR || item.record.FONE_DIRETO || "—"}
                            </TableCell>
                            <TableCell data-label="Ações" align="right">
                              <Tooltip title={viewOnly ? "Ver contato" : "Editar contato"}>
                                <span>
                                  <IconButton
                                    aria-label={`${viewOnly ? "Ver" : "Editar"} contato ${item.record.NOME}`}
                                    disabled={viewOnly ? loading : blocked || !item.writable}
                                    onClick={openContact}
                                  >
                                    {viewOnly ? <VisibilityOutlined fontSize="small" /> : <UiIcon name="edit" scale="row" />}
                                  </IconButton>
                                </span>
                              </Tooltip>
                              {canDeleteContacts && item.writable && (
                                <Tooltip title="Excluir contato">
                                  <span>
                                    <IconButton
                                      aria-label={`Excluir contato ${item.record.NOME}`}
                                      disabled={blocked || !item.writable}
                                      onClick={() => setDeleteTarget({ kind: "contact", record: item })}
                                    >
                                      <UiIcon name="delete" scale="row" />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {!contacts.length && (
                        <TableRow>
                          <TableCell colSpan={4}>Nenhum contato cadastrado.</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            )}
            {(embedded?.supplement || tab === 2) && (
              <Stack spacing={2}>
                {embedded?.supplement && <Typography component="h3" fontWeight={700} sx={{ mt: 2 }}>Marcas</Typography>}
                <Alert severity="info">
                  Vínculos com histórico de compra são preservados. Cada vínculo é exibido
                  separadamente.
                </Alert>
                {showWriteActions && <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <Box sx={{ flex: 1 }}>
                    <CrmLookup
                      api={api}
                      kind="brands"
                      label="Marca"
                      value={brand}
                      onChange={setBrand}
                      disabled={blocked}
                    />
                  </Box>
                  <Button
                    variant="contained"
                    disabled={blocked || typeof brand !== "number" || brand < 1}
                    onClick={() => {
                      if (!customerId || typeof brand !== "number") return;
                      const context = contextKey;
                      void mutate(async () => {
                        const saved = await api.createRegistrationBrand(customerId, brand);
                        if (active(context)) {
                          setBrands((items) => items.some((item) => item.record.CODIGO === saved.record.CODIGO)
                            ? items.map((item) => item.record.CODIGO === saved.record.CODIGO ? saved : item)
                            : [...items, saved]);
                          setBrand(null);
                          setSuccess("Marca vinculada.");
                        }
                      }, async () => {
                        const next = await api.listRegistrationBrands(customerId);
                        if (active(context)) setBrands(next);
                      });
                    }}
                  >
                    Vincular marca
                  </Button>
                </Stack>}
                <TableContainer className="ip-crud-table">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Marca</TableCell>
                        <TableCell>Última compra</TableCell>
                        {showWriteActions && <TableCell align="right">Ações</TableCell>}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {brands.map((item) => (
                        <TableRow key={String(item.record.CODIGO)}>
                          <TableCell data-label="Marca">
                            {item.brandName || `Marca ${item.record.MARCA}`}{" "}
                            <Chip size="small" label={`Vínculo ${item.record.CODIGO}`} />
                          </TableCell>
                          <TableCell data-label="Última compra">
                            {item.record.DATA_ULTIMA_COMPRA
                              ? String(item.record.DATA_ULTIMA_COMPRA)
                              : "Sem compra registrada"}
                          </TableCell>
                          {showWriteActions && <TableCell data-label="Ações" align="right">
                            <Button
                              size="small"
                              startIcon={<UiIcon name="delete" scale="row" />}
                              disabled={blocked || !item.removable}
                              onClick={() => setDeleteTarget({ kind: "brand", record: item })}
                            >
                              {item.removable ? "Remover" : "Histórico preservado"}
                            </Button>
                          </TableCell>}
                        </TableRow>
                      ))}
                      {!brands.length && (
                        <TableRow>
                          <TableCell colSpan={showWriteActions ? 3 : 2}>Nenhuma marca vinculada.</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            )}
          </>
        )
      )}
      <Dialog
        open={Boolean(contact)}
        fullWidth
        maxWidth={false}
        aria-labelledby="customer-contact-dialog-title"
        onClose={closeContact}
        slotProps={{
          paper: {
            sx: {
              width: "min(860px, calc(100% - 24px))",
              maxWidth: "none",
              maxHeight: "calc(100dvh - 24px)",
              m: 1.5,
              borderRadius: 3,
            },
          },
        }}
      >
        <Box
          component="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (contactEditable && !blocked) void saveContact();
          }}
          sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}
        >
          <Box
            component="header"
            sx={{
              px: { xs: 2, sm: 3 },
              py: { xs: 1.5, sm: 2 },
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              borderBottom: "1px solid var(--ip-border)",
              flexShrink: 0,
            }}
          >
            <Box
              aria-hidden="true"
              sx={{
                display: "grid",
                placeItems: "center",
                width: 44,
                height: 44,
                flexShrink: 0,
                bgcolor: "var(--ip-accent-soft)",
                color: "var(--ip-accent)",
                borderRadius: 2,
              }}
            >
              {contact?.original ? <UserRound size={22} /> : <UserRoundPlus size={22} />}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <DialogTitle id="customer-contact-dialog-title" sx={{ p: 0, fontSize: 20, fontWeight: 700 }}>
                {contact?.original ? (contactEditable ? "Editar contato" : "Dados do contato") : "Adicionar contato"}
              </DialogTitle>
              {snapshot?.record.RAZAO && (
                <Typography variant="body2" color="text.secondary" noWrap title={String(snapshot.record.RAZAO)}>
                  {snapshot.record.RAZAO}
                </Typography>
              )}
            </Box>
            <IconButton aria-label="Fechar" disabled={saving} onClick={closeContact}>
              <Close fontSize="small" />
            </IconButton>
          </Box>
          <DialogContent sx={{ px: { xs: 2, sm: 3 }, py: 0 }}>
            {message && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {message}
              </Alert>
            )}
            {(gate || reconcile) && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Confira os dados atuais antes de salvar novamente. O rascunho foi preservado.
              </Alert>
            )}
            {contact && options && (
              <CrmFields
                api={api}
                fields={contact.original?.fields ?? options.contact.fields}
                draft={contact.draft}
                setDraft={(next) => setContact({ ...contact, draft: next })}
                errors={contactErrors}
                disabled={fieldsDisabled || !contactEditable}
                original={contact.original?.record}
                contactPhones={{
                  draft: contact.phones,
                  setValue: (name, value) => {
                    setContact((current) => current && { ...current, phones: { ...current.phones, [name]: value } });
                    setContactErrors((current) => {
                      if (!current[name]) return current;
                      const next = { ...current };
                      delete next[name];
                      return next;
                    });
                  },
                }}
              />
            )}
          </DialogContent>
          <DialogActions
            sx={{
              px: { xs: 2, sm: 3 },
              py: 1.5,
              flexShrink: 0,
              flexWrap: "wrap",
              gap: 1,
              "& > :not(style) ~ :not(style)": { ml: 0 },
            }}
          >
            {(gate || reconcile) && (
              <Button onClick={confer} disabled={saving || gate?.state === "pending"}>
                Conferir dados
              </Button>
            )}
            <Button variant="outlined" disabled={saving} onClick={closeContact}>
              {contactEditable ? "Cancelar" : "Fechar"}
            </Button>
            {contactEditable && <Button
              type="submit"
              variant="contained"
              startIcon={<SaveOutlined />}
              loading={saving}
              disabled={blocked}
            >
              Salvar contato
            </Button>}
          </DialogActions>
        </Box>
      </Dialog>
      <Dialog
        open={Boolean(deleteTarget && editable)}
        onClose={() => {
          if (!saving) setDeleteTarget(null);
        }}
      >
        <DialogTitle>
          {deleteTarget?.kind === "brand" ? "Remover vínculo da marca?" : "Excluir contato?"}
        </DialogTitle>
        <DialogContent>
          <Typography>
            {deleteTarget?.kind === "brand"
              ? "O histórico de compras será preservado."
              : "O contato será excluído deste cliente."}
          </Typography>
          {message && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {message}
            </Alert>
          )}
          {(gate || reconcile) && (
            <Button onClick={confer} disabled={saving || gate?.state === "pending"}>
              Conferir dados
            </Button>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setDeleteTarget(null)}>
            Cancelar
          </Button>
          <Button color="error" disabled={blocked} onClick={() => void remove()}>
            Confirmar exclusão
          </Button>
        </DialogActions>
      </Dialog>
      {tab === 0 && showWriteActions && (
        <footer className="ip-crud-save-footer">
          <Button
            variant="contained"
            startIcon={<UiIcon name="finish" scale="toolbar" />}
            onClick={() => void save()}
            disabled={blocked || !customerEditable || loading || !parsed.hasChanges}
          >
            {saving ? "Salvando…" : embedded?.supplement ? "Salvar classificação" : "Salvar cadastro"}
          </Button>
        </footer>
      )}
      <Dialog open={Boolean(discardAction)} onClose={() => setDiscardAction(null)}>
        <DialogTitle>
          {discardAction === "new" ? "Iniciar outro cadastro?" : "Descartar o rascunho?"}
        </DialogTitle>
        <DialogContent>
          <Typography>
            {discardAction === "new"
              ? "Continue somente após conferir na lista se o cliente já foi cadastrado."
              : "As alterações que ainda não foram salvas serão descartadas."}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDiscardAction(null)}>Voltar</Button>
          <Button onClick={confirmDiscard}>
            {discardAction === "new" ? "Iniciar novo cadastro" : "Descartar e continuar"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
  if (embedded) return (
    <>
      <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1 }}>
        {refreshAction}
      </Stack>
      {content}
    </>
  );
  return (
    <CrmPage
      title={customerId === undefined ? "Novo cadastro de cliente" : String(snapshot?.record.RAZAO || "Cadastro do cliente")}
      description={customerId === undefined ? "Preencha os dados de identificação e os vínculos comerciais." : `Código ${customerId}`}
      breadcrumbs={[
        { label: "Clientes", href: `/${instance}/customers` },
        { label: customerId === undefined ? "Novo cadastro" : "Cadastro" },
      ]}
      actions={
        <>
          {customerId !== undefined && snapshot?.record.CODIGO === customerId && (
            <>
              <CustomerChangeHistoryAction customerId={customerId} customerName={String(snapshot.record.RAZAO || "")} />
              <CustomerReleaseLink customerId={customerId} />
            </>
          )}
          {refreshAction}
        </>
      }
    >
      {content}
    </CrmPage>
  );
}
export default function CustomerCrmManagement({ customerId }: { customerId?: number }) {
  const { instance, user, token } = useAuthContext();
  if (user?.NIVEL !== "ADMIN")
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Acesso restrito a administradores.
      </Alert>
    );
  if (!token)
    return (
      <Box sx={{ p: 3 }}>
        <CircularProgress size={24} />
      </Box>
    );
  return (
    <CustomerCrmEditor
      key={`${instance}:${user.CODIGO}:${customerId ?? "new"}`}
      instance={instance}
      userId={user.CODIGO}
      token={token}
      customerId={customerId}
    />
  );
}
