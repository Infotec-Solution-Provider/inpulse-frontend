"use client";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";


import { useAuthContext } from "@/app/auth-context";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import { AI_MODEL_CATALOG, AI_MODEL_TIERS, findCatalogModel, modelSupportsTemperature } from "@/lib/ai-model-catalog";
import filesService from "@/lib/services/files.service";
import type {
  AiAgent,
  AiAgentActionType,
  AiAgentAudienceFilters,
  AiAgentKnowledgeEntryInput,
  AiAgentProactiveConfig,
  AiAgentProactiveEntryMessageMode,
  AiAgentProactiveFrequency,
  AiAgentTriggerInput,
  AiAgentTriggerType,
  CreateAiAgentInput,
  CustomerAgeLevel,
  CustomerInteractionLevel,
  CustomerLookupOption,
  CustomerProfileSummaryLevel,
  CustomerPurchaseInterestLevel,
  CustomerPurchaseLevel,
  WppContactWithCustomer,
} from "@/lib/types/sdk-local.types";
import instancesService, { type GeoStateOption } from "@/lib/services/instances.service";
import { FileDirType } from "@/lib/sdk-local";
import {
  AGENT_HUMAN_PAUSE_HINT,
  AGENT_PRIORITY_HINT,
  AUTO_REPLY_PRECEDENCE_HINT,
} from "@/lib/utils/ai-agent-labels";
import {
  type ActivationRuleDraft,
  buildReceptiveSettings,
  convertLegacyActivationRules,
  getActivationConditionError,
  TIME_PATTERN,
  TIMEZONE_OPTIONS,
  toActivationRuleDrafts,
  WEEKDAY_OPTIONS,
} from "@/lib/utils/ai-agent-activation-rules";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { type MessageTemplate, useWhatsappContext } from "../../../whatsapp-context";
import { useSendableTemplates } from "@/lib/hooks/use-sendable-templates";
import TemplateInteractions from "@/lib/components/template-interactions";
import { completeCards, templateButtons, templateCards } from "@/lib/utils/template-buttons";
import { Add as AddIcon } from "@/lib/ui-system/crm-icons";
import { CheckBox as CheckBoxIcon } from "@/lib/ui-system/crm-icons";
import { CheckBoxOutlineBlank as CheckBoxOutlineBlankIcon } from "@/lib/ui-system/crm-icons";
import { Close as CloseIcon } from "@/lib/ui-system/crm-icons";
import { Delete as DeleteIcon } from "@/lib/ui-system/crm-icons";
import { Groups2 as Groups2Icon } from "@/lib/ui-system/crm-icons";
import { InfoOutlined as InfoOutlinedIcon } from "@/lib/ui-system/crm-icons";
import { Save as SaveIcon } from "@/lib/ui-system/crm-icons";
import { SmartToyOutlined as SmartToyOutlinedIcon } from "@/lib/ui-system/crm-icons";
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  FormLabel,
  IconButton,
  MenuItem,
  Pagination,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useAiAgentsContext } from "../ai-agents-context";
import FilePicker from "../../ready-messages/(modal)/file-picker";
import ActivationRulesEditor from "./activation-rules-editor";

const ALL_ACTIONS: { value: AiAgentActionType; label: string; description: string }[] = [
  { value: "REPLY", label: "Responder", description: "Permite que o agente responda mensagens diretamente." },
  {
    value: "SEND_TEMPLATE",
    label: "Enviar template WABA",
    description: "Libera o disparo de templates aprovados no WhatsApp Business API.",
  },
  { value: "SEND_FILE", label: "Enviar arquivo", description: "Autoriza o envio de anexos e materiais de apoio." },
  { value: "ESCALATE", label: "Transferir para humano", description: "Transfere a conversa para um operador humano." },
  { value: "CLOSE_CHAT", label: "Encerrar conversa", description: "Permite encerrar o atendimento automaticamente." },
  { value: "IGNORED", label: "Ignorar mensagem", description: "Permite decidir que uma mensagem não deve receber resposta." },
];

const ALL_TRIGGERS: { value: AiAgentTriggerType; label: string; description: string; comingSoon?: boolean }[] = [
  {
    value: "MESSAGE_DURING_HOURS",
    label: "Mensagem dentro do horário",
    description: "Aciona quando chega uma nova mensagem do cliente dentro da janela de horário configurada.",
  },
  {
    value: "RESPONSE_TIMEOUT",
    label: "Tempo sem resposta",
    description: "Em breve: o agente poderá assumir conversas sem resposta depois de alguns minutos.",
    comingSoon: true,
  },
  {
    value: "KEYWORD",
    label: "Palavra-chave",
    description:
      "Aciona quando a mensagem do cliente contém uma das palavras ou frases inteiras cadastradas (sem diferenciar acentos e maiúsculas). Cadastre também as variações, como o plural. Vale para iniciar o atendimento do agente.",
  },
  {
    value: "ALWAYS",
    label: "Sempre",
    description: "Mantém o agente elegível em qualquer mensagem compatível com o público.",
  },
];

const PROACTIVE_FREQUENCY_OPTIONS: { value: AiAgentProactiveFrequency; label: string; description: string }[] = [
  {
    value: "DAILY",
    label: "Todos os dias",
    description: "Executa uma rodada por dia no horário informado.",
  },
  {
    value: "WEEKDAYS",
    label: "Dias úteis",
    description: "Executa automaticamente de segunda a sexta.",
  },
  {
    value: "CUSTOM_DAYS",
    label: "Dias customizados",
    description: "Permite escolher exatamente em quais dias da semana o agente dispara.",
  },
];

const ENTRY_MESSAGE_MODE_OPTIONS: { value: AiAgentProactiveEntryMessageMode; label: string; description: string }[] = [
  {
    value: "AI_TEXT",
    label: "Texto gerado por IA",
    description: "Abre a conversa com uma primeira mensagem escrita pelo modelo configurado.",
  },
  {
    value: "WABA_TEMPLATE",
    label: "Template WABA",
    description: "Inicia a abordagem usando um template oficial do WhatsApp Business.",
  },
];

const DEFAULT_MESSAGE_DURING_HOURS_TRIGGER_CONFIG = {
  startTime: "09:00",
  endTime: "18:00",
  timezone: "America/Sao_Paulo",
};

const MODEL_OPTIONS = AI_MODEL_CATALOG.map((model) => model.value);

function modelGroup(value: string): string {
  const tier = findCatalogModel(value)?.tier;
  return AI_MODEL_TIERS.find((entry) => entry.value === tier)?.label ?? "Outros";
}

const PROFILE_LEVEL_OPTIONS: { value: CustomerProfileSummaryLevel; label: string }[] = [
  { value: "potencial_de_compra", label: "Potencial de compra" },
  { value: "consolidado", label: "Consolidado" },
  { value: "precisa_mais_interacao", label: "Precisa de mais interação" },
  { value: "em_observacao", label: "Em observação" },
];

const INTERACTION_LEVEL_OPTIONS: { value: CustomerInteractionLevel; label: string }[] = [
  { value: "sem_interacao", label: "Sem interação" },
  { value: "pouca_interacao", label: "Pouca interação" },
  { value: "interacao_media", label: "Interação média" },
  { value: "interacao_alta", label: "Interação alta" },
];

const PURCHASE_LEVEL_OPTIONS: { value: CustomerPurchaseLevel; label: string }[] = [
  { value: "sem_compras", label: "Sem compras" },
  { value: "poucas_compras", label: "Poucas compras" },
  { value: "compras_medias", label: "Compras médias" },
  { value: "muitas_compras", label: "Muitas compras" },
];

const AGE_LEVEL_OPTIONS: { value: CustomerAgeLevel; label: string }[] = [
  { value: "sem_data_cadastro", label: "Sem data de cadastro" },
  { value: "cliente_novo", label: "Cliente novo" },
  { value: "ate_6_meses", label: "Até 6 meses" },
  { value: "ate_12_meses", label: "Até 12 meses" },
  { value: "mais_de_12_meses", label: "Mais de 12 meses" },
];

const PURCHASE_INTEREST_OPTIONS: { value: CustomerPurchaseInterestLevel; label: string }[] = [
  { value: "nao_analisado", label: "Não analisado" },
  { value: "baixo_interesse", label: "Baixo interesse" },
  { value: "interesse_moderado", label: "Interesse moderado" },
  { value: "alto_interesse", label: "Alto interesse" },
  { value: "pronto_para_compra", label: "Pronto para compra" },
];

const PREVIEW_PAGE_SIZE = 8;
const EMPTY_ICON = <CheckBoxOutlineBlankIcon fontSize="small" />;
const CHECKED_ICON = <CheckBoxIcon fontSize="small" />;

interface Props {
  agent?: AiAgent;
  onClose: () => void;
}

type FormState = {
  name: string;
  description: string;
  enabled: boolean;
  systemPrompt: string;
  model: string;
  temperature: number;
  maxTokens: number;
  maxTurnsPerChat: number;
  allowedActions: AiAgentActionType[];
  templateName: string;
  templateId: string;
  templateLanguage: string;
  escalateToWalletId: string;
  escalateToUserIds: number[];
};

type AudienceFormState = {
  profileLevel: CustomerProfileSummaryLevel | "";
  interactionLevel: CustomerInteractionLevel | "";
  purchaseLevel: CustomerPurchaseLevel | "";
  ageLevel: CustomerAgeLevel | "";
  purchaseInterestLevel: CustomerPurchaseInterestLevel | "";
  state: string;
  city: string;
  segmentIds: number[];
  campaignIds: number[];
  operatorIds: number[];
};

type ProactiveFormState = {
  enabled: boolean;
  frequency: AiAgentProactiveFrequency;
  timezone: string;
  startTime: string;
  daysOfWeek: number[];
  batchSize: number;
  entryMessageMode: AiAgentProactiveEntryMessageMode;
  skipContactsWithOpenChat: boolean;
};

const DEFAULT_FORM: FormState = {
  name: "",
  description: "",
  enabled: true,
  systemPrompt: "",
  model: "gpt-5.4",
  temperature: 0.7,
  maxTokens: 2000,
  maxTurnsPerChat: 10,
  allowedActions: ["REPLY"],
  templateName: "",
  templateId: "",
  templateLanguage: "pt_BR",
  escalateToWalletId: "",
  escalateToUserIds: [],
};

const DEFAULT_AUDIENCE_FORM: AudienceFormState = {
  profileLevel: "",
  interactionLevel: "",
  purchaseLevel: "",
  ageLevel: "",
  purchaseInterestLevel: "",
  state: "",
  city: "",
  segmentIds: [],
  campaignIds: [],
  operatorIds: [],
};

const DEFAULT_PROACTIVE_FORM: ProactiveFormState = {
  enabled: false,
  frequency: "WEEKDAYS",
  timezone: "America/Sao_Paulo",
  startTime: "09:00",
  daysOfWeek: [],
  batchSize: 20,
  entryMessageMode: "AI_TEXT",
  skipContactsWithOpenChat: true,
};

function sanitizeIds(values: unknown): number[] {
  if (!Array.isArray(values)) return [];

  return [...new Set(values.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))].sort(
    (left, right) => left - right,
  );
}

function sanitizeDaysOfWeek(values: unknown): number[] {
  if (!Array.isArray(values)) return [];

  return [...new Set(values.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value >= 0 && value <= 6))].sort(
    (left, right) => left - right,
  );
}

function getEscalationOperatorIds(agent?: AiAgent): number[] {
  const idsFromList = sanitizeIds(agent?.escalateToUserIds);
  if (idsFromList.length > 0) {
    return idsFromList;
  }

  return sanitizeIds(agent?.escalateToUserId ? [agent.escalateToUserId] : []);
}

function getAudienceFormState(agent?: AiAgent): AudienceFormState {
  const filters = (agent?.audience?.filtersJson ?? {}) as Partial<AiAgentAudienceFilters>;

  return {
    profileLevel: filters.profileLevel ?? "",
    interactionLevel: filters.interactionLevel ?? "",
    purchaseLevel: filters.purchaseLevel ?? "",
    ageLevel: filters.ageLevel ?? "",
    purchaseInterestLevel: filters.purchaseInterestLevel ?? "",
    state: typeof filters.state === "string" ? filters.state.trim().toUpperCase() : "",
    city: filters.city ?? "",
    segmentIds: sanitizeIds(filters.segmentIds),
    campaignIds: sanitizeIds(filters.campaignIds),
    operatorIds: sanitizeIds(filters.operatorIds),
  };
}

function getProactiveFormState(agent?: AiAgent): ProactiveFormState {
  const proactive = agent?.proactiveConfig;

  return {
    enabled: proactive?.enabled ?? false,
    frequency: proactive?.schedule.frequency ?? DEFAULT_PROACTIVE_FORM.frequency,
    timezone: proactive?.schedule.timezone ?? DEFAULT_PROACTIVE_FORM.timezone,
    startTime: proactive?.schedule.startTime ?? DEFAULT_PROACTIVE_FORM.startTime,
    daysOfWeek: sanitizeDaysOfWeek(proactive?.schedule.daysOfWeek),
    batchSize: proactive?.batchSize ?? DEFAULT_PROACTIVE_FORM.batchSize,
    entryMessageMode: proactive?.entryMessageMode ?? DEFAULT_PROACTIVE_FORM.entryMessageMode,
    skipContactsWithOpenChat:
      proactive?.skipContactsWithOpenChat ?? DEFAULT_PROACTIVE_FORM.skipContactsWithOpenChat,
  };
}

function buildProactiveConfig(proactive: ProactiveFormState): AiAgentProactiveConfig | null {
  if (!proactive.enabled) {
    return null;
  }

  return {
    enabled: true,
    schedule: {
      frequency: proactive.frequency,
      timezone: proactive.timezone.trim() || DEFAULT_PROACTIVE_FORM.timezone,
      startTime: proactive.startTime,
      daysOfWeek: proactive.frequency === "CUSTOM_DAYS" ? sanitizeDaysOfWeek(proactive.daysOfWeek) : [],
    },
    batchSize: proactive.batchSize,
    entryMessageMode: proactive.entryMessageMode,
    skipContactsWithOpenChat: proactive.skipContactsWithOpenChat,
  };
}

function buildAudienceInput(audience: AudienceFormState) {
  const filters: AiAgentAudienceFilters = {};

  if (audience.profileLevel) filters.profileLevel = audience.profileLevel;
  if (audience.interactionLevel) filters.interactionLevel = audience.interactionLevel;
  if (audience.purchaseLevel) filters.purchaseLevel = audience.purchaseLevel;
  if (audience.ageLevel) filters.ageLevel = audience.ageLevel;
  if (audience.purchaseInterestLevel) filters.purchaseInterestLevel = audience.purchaseInterestLevel;
  if (audience.state.trim()) filters.state = audience.state.trim().toUpperCase();
  if (audience.city.trim()) filters.city = audience.city.trim();

  const segmentIds = sanitizeIds(audience.segmentIds);
  const campaignIds = sanitizeIds(audience.campaignIds);
  const operatorIds = sanitizeIds(audience.operatorIds);

  if (segmentIds.length > 0) filters.segmentIds = segmentIds;
  if (campaignIds.length > 0) filters.campaignIds = campaignIds;
  if (operatorIds.length > 0) filters.operatorIds = operatorIds;

  return { filters };
}

function hasAudienceFilters(audience: AudienceFormState) {
  return Object.keys(buildAudienceInput(audience).filters ?? {}).length > 0;
}

function audienceSnapshot(audience: AudienceFormState) {
  return JSON.stringify(buildAudienceInput(audience).filters ?? {});
}

function hasManualInclusions(agent?: AiAgent) {
  const manualInclude = agent?.audience?.manualIncludeJson;
  if (!manualInclude || typeof manualInclude !== "object") return false;

  return Object.values(manualInclude).some((value) => Array.isArray(value) && value.length > 0);
}

function getLookupLabel(option: CustomerLookupOption) {
  return option.NOME?.trim() || `Código ${option.CODIGO}`;
}

function getCustomerLabel(agentContact: WppContactWithCustomer) {
  return agentContact.customer?.FANTASIA?.trim() || agentContact.customer?.RAZAO?.trim() || "Sem cliente vinculado";
}

function getTemplateIdentity(template: MessageTemplate) {
  return `${template.name}::${template.language}::${template.raw?.id ?? template.id}`;
}

function getTriggerConfig(trigger: AiAgentTriggerInput) {
  return trigger.config ?? {};
}

function normalizeTriggers(triggers: AiAgentTriggerInput[]) {
  return triggers.map((trigger) => {
    if (trigger.type === "MESSAGE_DURING_HOURS") {
      const startTime = String(getTriggerConfig(trigger).startTime ?? "").trim();
      const endTime = String(getTriggerConfig(trigger).endTime ?? "").trim();
      const timezone = String(getTriggerConfig(trigger).timezone ?? "").trim();

      return {
        type: trigger.type,
        config: {
          ...(startTime ? { startTime } : {}),
          ...(endTime ? { endTime } : {}),
          ...(timezone ? { timezone } : {}),
        },
      } satisfies AiAgentTriggerInput;
    }

    if (trigger.type === "RESPONSE_TIMEOUT") {
      const timeoutMinutes = Number(getTriggerConfig(trigger).timeoutMinutes);

      return {
        type: trigger.type,
        config: Number.isInteger(timeoutMinutes) && timeoutMinutes > 0 ? { timeoutMinutes } : {},
      } satisfies AiAgentTriggerInput;
    }

    if (trigger.type === "KEYWORD") {
      const keywords = (getTriggerConfig(trigger).keywords ?? [])
        .map((keyword) => keyword.trim())
        .filter(Boolean);

      return {
        type: trigger.type,
        config: keywords.length > 0 ? { keywords } : {},
      } satisfies AiAgentTriggerInput;
    }

    return {
      type: trigger.type,
      config: {},
    } satisfies AiAgentTriggerInput;
  });
}

function HelpLabel({ label, tooltip, required = false }: { label: string; tooltip?: string; required?: boolean }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
      <Typography variant="body2" sx={{ fontWeight: 700, color: "text.primary" }}>
        {label}
        {required ? " *" : ""}
      </Typography>
      {tooltip && (
        <Tooltip title={tooltip} placement="top">
          <IconButton size="small" sx={{ p: 0.25, color: "text.secondary" }}>
            <InfoOutlinedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
}

export default function AgentModal({ agent, onClose }: Props) {
  const theme = useTheme();
  const { instance } = useAuthContext();
  const { wppApi, channels, globalChannel } = useWhatsappContext();
  const officialChannels = channels.filter(channel => channel.type === "WABA" || channel.type === "GUPSHUP");
  const [catalogChannel, setCatalogChannel] = useState<number>();
  const clientId = catalogChannel ?? officialChannels.find(channel => channel.id === globalChannel.current?.id)?.id
    ?? officialChannels[0]?.id;
  const { templates, loading: loadingTemplates, error: templateError } = useSendableTemplates(clientId, !!clientId);
  const [savedArchived, setSavedArchived] = useState(false);
  const [interactionMap, setInteractionMap] = useState<Record<string, string>>(agent?.templateVariableMapping ?? {});
  const {
    agents,
    createAgent,
    updateAgent,
    saveAgentAudience,
    previewAgentAudience,
    audiencePreview,
    audiencePreviewLoading,
    clearAudiencePreview,
    campaignOptions,
    segmentOptions,
    operatorOptions,
    lookupsLoading,
    addKnowledgeEntry,
    deleteKnowledgeEntry,
  } = useAiAgentsContext();
  const isEdit = !!agent;
  const knowledgeTabIndex = isEdit ? 4 : -1;

  const [tab, setTab] = useState(0);
  const [saving, setSaving] = useState(false);
  const [stateOptions, setStateOptions] = useState<GeoStateOption[]>([]);
  const [stateOptionsLoading, setStateOptionsLoading] = useState(false);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [cityOptionsLoading, setCityOptionsLoading] = useState(false);
  const [form, setForm] = useState<FormState>(() =>
    agent
      ? {
          name: agent.name,
          description: agent.description ?? "",
          enabled: agent.enabled,
          systemPrompt: agent.systemPrompt,
          model: agent.model,
          temperature: agent.temperature,
          maxTokens: agent.maxTokens,
          maxTurnsPerChat: agent.maxTurnsPerChat,
          allowedActions: agent.allowedActions,
          templateName: agent.templateName ?? "",
          templateId: agent.templateId ?? "",
          templateLanguage: agent.templateLanguage ?? "pt_BR",
          escalateToWalletId: agent.escalateToWalletId?.toString() ?? "",
          escalateToUserIds: getEscalationOperatorIds(agent),
        }
      : DEFAULT_FORM,
  );
  const [triggers, setTriggers] = useState<AiAgentTriggerInput[]>(
    agent?.triggers.map((trigger) => ({
      type: trigger.type,
      config: trigger.config as AiAgentTriggerInput["config"],
    })) ?? [],
  );
  const [receptiveEnabled, setReceptiveEnabled] = useState(
    () => (agent?.activationRules?.length ?? agent?.triggers.length ?? 0) > 0,
  );
  const [combinedMode, setCombinedMode] = useState(() => agent?.activationRules != null);
  const [ruleDraft, setRuleDraft] = useState<ActivationRuleDraft[] | null>(() =>
    agent?.activationRules ? toActivationRuleDrafts(agent.activationRules) : null,
  );
  const [confirmedRemoveAlways, setConfirmedRemoveAlways] = useState(false);
  const [proactive, setProactive] = useState<ProactiveFormState>(() => getProactiveFormState(agent));
  const [audience, setAudience] = useState<AudienceFormState>(() => getAudienceFormState(agent));
  const [newKnowledge, setNewKnowledge] = useState({ title: "", content: "" });
  const [selectedKnowledgeFile, setSelectedKnowledgeFile] = useState<File | null>(null);
  const [addingKnowledge, setAddingKnowledge] = useState(false);
  const currentAgent = useMemo(
    () => (agent ? agents.find((candidate) => candidate.id === agent.id) ?? agent : undefined),
    [agent, agents],
  );

  const initialAudience = useMemo(() => getAudienceFormState(agent), [agent]);
  const audienceInput = useMemo(() => buildAudienceInput(audience), [audience]);
  const normalizedTriggers = useMemo(() => normalizeTriggers(triggers), [triggers]);
  const proactiveConfig = useMemo(() => buildProactiveConfig(proactive), [proactive]);
  const audienceDirty = useMemo(
    () => audienceSnapshot(audience) !== audienceSnapshot(initialAudience),
    [audience, initialAudience],
  );
  const hasPersistedAudience = useMemo(() => hasAudienceFilters(initialAudience), [initialAudience]);
  const hasAnyAudienceFilter = useMemo(() => hasAudienceFilters(audience), [audience]);
  const selectedFilterChips = useMemo(() => {
    const chips: string[] = [];

    if (audience.profileLevel) {
      chips.push(PROFILE_LEVEL_OPTIONS.find((option) => option.value === audience.profileLevel)?.label ?? "Perfil");
    }
    if (audience.interactionLevel) {
      chips.push(
        INTERACTION_LEVEL_OPTIONS.find((option) => option.value === audience.interactionLevel)?.label ?? "Interação",
      );
    }
    if (audience.purchaseLevel) {
      chips.push(PURCHASE_LEVEL_OPTIONS.find((option) => option.value === audience.purchaseLevel)?.label ?? "Compras");
    }
    if (audience.ageLevel) {
      chips.push(AGE_LEVEL_OPTIONS.find((option) => option.value === audience.ageLevel)?.label ?? "Tempo de cliente");
    }
    if (audience.purchaseInterestLevel) {
      chips.push(
        PURCHASE_INTEREST_OPTIONS.find((option) => option.value === audience.purchaseInterestLevel)?.label ??
          "Interesse",
      );
    }
    if (audience.state.trim()) {
      const selectedState = stateOptions.find((option) => option.code === audience.state.trim().toUpperCase());
      chips.push(`Estado: ${selectedState?.name ?? audience.state.trim().toUpperCase()}`);
    }
    if (audience.city.trim()) chips.push(`Cidade: ${audience.city.trim()}`);
    if (audience.segmentIds.length > 0) chips.push(`Segmentos: ${audience.segmentIds.length}`);
    if (audience.campaignIds.length > 0) chips.push(`Campanhas: ${audience.campaignIds.length}`);
    if (audience.operatorIds.length > 0) chips.push(`Fidelização: ${audience.operatorIds.length}`);

    return chips;
  }, [audience, stateOptions]);
  const availableTemplates = useMemo(() => {
    const currentTemplateName = form.templateName.trim();
    const currentTemplateLanguage = form.templateLanguage.trim();
    const options = [...templates];

    if (!currentTemplateName) {
      return options;
    }

    const exists = options.some(
      (template) =>
        template.name === currentTemplateName &&
        (!form.templateId || form.templateId === template.raw?.id) &&
        (!currentTemplateLanguage || template.language === currentTemplateLanguage),
    );

    if (!exists && agent?.templateName?.trim() === currentTemplateName && (agent.templateId ?? "") === form.templateId &&
      (agent.templateLanguage?.trim() || "pt_BR") === currentTemplateLanguage) {
      options.unshift({
        id: `saved:${currentTemplateName}:${currentTemplateLanguage || "unknown"}`,
        name: currentTemplateName,
        language: currentTemplateLanguage || "pt_BR",
        category: "Cadastrado",
        status: "UNKNOWN",
        text: "",
        source: "saved",
        raw: null,
      });
    }

    return options;
  }, [agent?.templateLanguage, agent?.templateName, agent?.templateId, form.templateLanguage, form.templateName, form.templateId, templates]);
  const selectedTemplate = useMemo(() => {
    const currentTemplateName = form.templateName.trim();
    const currentTemplateLanguage = form.templateLanguage.trim();

    if (!currentTemplateName) {
      return null;
    }

    return (
      availableTemplates.find(
        (template) =>
          template.name === currentTemplateName &&
          (template.source === "saved" || !form.templateId || form.templateId === template.raw?.id) &&
          (!currentTemplateLanguage || template.language === currentTemplateLanguage),
      ) ||
      null
    );
  }, [availableTemplates, form.templateLanguage, form.templateName, form.templateId]);
  useEffect(() => {
    setSavedArchived(false);
    if (loadingTemplates || selectedTemplate?.source !== "saved") return;
    const cancel = new AbortController();
    void wppApi.current.ax.get<{ archived: boolean; instance: string }>("/api/whatsapp/template-availability", {
      params: { name: selectedTemplate.name, language: selectedTemplate.language, savedId: agent?.templateId ?? undefined },
      signal: cancel.signal,
    }).then(({ data }) => {
      if (!cancel.signal.aborted && data?.instance === instance) setSavedArchived(data.archived === true);
    }).catch(() => {
      // A consulta é informativa. A API valida novas escolhas no salvamento.
    });
    return () => cancel.abort();
  }, [instance, wppApi, selectedTemplate, loadingTemplates, agent?.templateId]);
  const templateHint = () => {
    if (proactiveHasTemplateError) return "Selecione um template existente para a prospecção ativa.";
    if (savedArchived) return "Arquivado no in.pulse · Em uso. Você pode manter o vínculo ou escolher outro template.";
    if (templateError) return templateError;
    if (selectedTemplate?.source === "saved") return "Vínculo salvo fora do catálogo atual. Você pode mantê-lo ao editar outros campos.";
    if (loadingTemplates) return "Consultando templates…";
    if (!availableTemplates.length) return "Nenhum template foi carregado para a sessão atual do WhatsApp.";
    return "Pesquise e selecione um dos templates existentes da operação.";
  };
  const selectedTemplatePreview = useMemo(() => selectedTemplate?.text?.trim() || "", [selectedTemplate]);
  const interactionChanged = !agent || (agent.templateId ?? "") !== form.templateId || (agent.templateName ?? "") !== form.templateName ||
    (agent.templateLanguage ?? "pt_BR") !== form.templateLanguage;
  const mappingEdited = interactionMap !== agent?.templateVariableMapping &&
    (!!agent?.templateVariableMapping || Object.keys(interactionMap).length > 0);
  const missingInteractions = (interactionChanged || mappingEdited) &&
    (templateButtons(selectedTemplate).some(button => button.dynamic && !interactionMap[`url:${button.index}`]) ||
      !completeCards(templateCards(selectedTemplate), interactionMap));
  const escalationOperatorOptions = useMemo(() => {
    if (form.escalateToUserIds.length === 0) {
      return operatorOptions;
    }

    const missingSelectedOptions = form.escalateToUserIds
      .filter((operatorId) => !operatorOptions.some((option) => option.CODIGO === operatorId))
      .map((operatorId) => ({ CODIGO: operatorId, NOME: null } satisfies CustomerLookupOption));

    return [...operatorOptions, ...missingSelectedOptions];
  }, [form.escalateToUserIds, operatorOptions]);
  const triggerErrors = useMemo(() => {
    const errors: Partial<Record<AiAgentTriggerType, string>> = {};

    for (const trigger of normalizedTriggers) {
      if (
        trigger.type === "MESSAGE_DURING_HOURS" &&
        (!TIME_PATTERN.test(trigger.config?.startTime ?? "") ||
          !TIME_PATTERN.test(trigger.config?.endTime ?? "") ||
          !(trigger.config?.timezone ?? "").trim())
      ) {
        errors[trigger.type] = "Informe horário inicial, horário final e fuso para este gatilho.";
      }

      if (trigger.type === "RESPONSE_TIMEOUT" && !trigger.config?.timeoutMinutes) {
        errors[trigger.type] = "Informe quantos minutos sem resposta devem acionar o agente.";
      }

      if (trigger.type === "KEYWORD" && (trigger.config?.keywords?.length ?? 0) === 0) {
        errors[trigger.type] = "Adicione ao menos uma palavra-chave para este gatilho.";
      }
    }

    return errors;
  }, [normalizedTriggers]);
  const ruleCount = ruleDraft?.length ?? 0;
  const reactiveMissingTriggers = receptiveEnabled && (combinedMode ? ruleCount === 0 : normalizedTriggers.length === 0);
  const hasInvalidRule = ruleDraft?.some((rule) =>
    !rule.conditions.length || rule.conditions.some((condition) => !!getActivationConditionError(condition)),
  );
  const hasInvalidTriggerConfig =
    receptiveEnabled && (combinedMode ? !!hasInvalidRule : Object.keys(triggerErrors).length > 0);
  const hasAnyModeEnabled = receptiveEnabled || proactive.enabled;
  const proactiveHasTimeError = proactive.enabled && !TIME_PATTERN.test(proactive.startTime);
  const proactiveHasBatchSizeError =
    proactive.enabled && (!Number.isInteger(proactive.batchSize) || proactive.batchSize < 1 || proactive.batchSize > 500);
  const proactiveHasCustomDaysError =
    proactive.enabled && proactive.frequency === "CUSTOM_DAYS" && proactive.daysOfWeek.length === 0;
  const proactiveNeedsTemplate = proactive.enabled && proactive.entryMessageMode === "WABA_TEMPLATE";
  const proactiveHasTemplateError = proactiveNeedsTemplate && form.templateName.trim().length === 0;
  const hasEscalationTargetError = form.allowedActions.includes("ESCALATE") && form.escalateToUserIds.length === 0;
  const temperatureSupported = modelSupportsTemperature(form.model);
  const hasAlwaysTrigger = triggers.some((trigger) => trigger.type === "ALWAYS");
  const alwaysTriggerSelected = receptiveEnabled && !combinedMode && hasAlwaysTrigger;
  const confirmRemoveAlways = receptiveEnabled && combinedMode
    && (hasAlwaysTrigger || agent?.triggers.some((trigger) => trigger.type === "ALWAYS"));
  const duringHoursTriggerSelected =
    receptiveEnabled && !combinedMode && triggers.some((trigger) => trigger.type === "MESSAGE_DURING_HOURS");
  const hasEmptyAudience = !hasAnyAudienceFilter && !hasManualInclusions(currentAgent);
  const receptiveSummary = useMemo(() => {
    if (!receptiveEnabled) {
      return ["Desligado"];
    }

    if (combinedMode) {
      return [ruleCount === 0 ? "Configure as regras" : `${ruleCount} ${ruleCount === 1 ? "regra" : "regras"}`];
    }

    if (normalizedTriggers.length === 0) {
      return ["Selecione gatilhos"];
    }

    return normalizedTriggers.map(
      (trigger) => ALL_TRIGGERS.find((option) => option.value === trigger.type)?.label ?? trigger.type,
    );
  }, [combinedMode, normalizedTriggers, receptiveEnabled, ruleCount]);
  const proactiveSummary = useMemo(() => {
    if (!proactive.enabled) {
      return ["Desligado"];
    }

    const frequencyLabel =
      PROACTIVE_FREQUENCY_OPTIONS.find((option) => option.value === proactive.frequency)?.label ?? proactive.frequency;
    const entryModeLabel =
      ENTRY_MESSAGE_MODE_OPTIONS.find((option) => option.value === proactive.entryMessageMode)?.label ??
      proactive.entryMessageMode;

    return [frequencyLabel, proactive.startTime, `${proactive.batchSize} contatos`, entryModeLabel];
  }, [proactive]);
  const isValid =
    form.name.trim().length > 0 &&
    form.systemPrompt.trim().length > 0 &&
    form.allowedActions.length > 0 &&
    hasAnyModeEnabled &&
    !reactiveMissingTriggers &&
    !hasInvalidTriggerConfig &&
    (!confirmRemoveAlways || confirmedRemoveAlways) &&
    !proactiveHasTimeError &&
    !proactiveHasBatchSizeError &&
    !proactiveHasCustomDaysError &&
    !proactiveHasTemplateError &&
    !missingInteractions &&
    !hasEscalationTargetError;

  useEffect(() => {
    clearAudiencePreview();
    return () => clearAudiencePreview();
  }, [agent?.id, clearAudiencePreview]);

  useEffect(() => {
    let cancelled = false;

    const loadStates = async () => {
      setStateOptionsLoading(true);

      try {
        const states = await instancesService.getStates();
        if (!cancelled) {
          setStateOptions(states);
        }
      } catch {
        if (!cancelled) {
          setStateOptions([]);
        }
      } finally {
        if (!cancelled) {
          setStateOptionsLoading(false);
        }
      }
    };

    loadStates();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const stateCode = audience.state.trim().toUpperCase();

    if (!stateCode || stateCode.length !== 2) {
      setCityOptions([]);
      setCityOptionsLoading(false);
      return;
    }

    let cancelled = false;

    const loadCities = async () => {
      setCityOptionsLoading(true);

      try {
        const cities = await instancesService.getCitiesByState(stateCode);
        if (!cancelled) {
          setCityOptions(cities);
        }
      } catch {
        if (!cancelled) {
          setCityOptions([]);
        }
      } finally {
        if (!cancelled) {
          setCityOptionsLoading(false);
        }
      }
    };

    loadCities();

    return () => {
      cancelled = true;
    };
  }, [audience.state]);

  const surfaceSx = {
    borderRadius: 3,
    border: "1px solid",
    borderColor: theme.palette.divider,
    bgcolor: theme.palette.background.paper,
    p: { xs: 2, md: 2.5 },
  };

  const setField = <T extends keyof FormState>(field: T, value: FormState[T]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const setProactiveField = <T extends keyof ProactiveFormState>(field: T, value: ProactiveFormState[T]) => {
    setProactive((prev) => ({ ...prev, [field]: value }));
  };

  const setNumericField = (field: "temperature" | "maxTokens" | "maxTurnsPerChat") =>
    (value: string) => {
      const nextValue = Number(value);
      setField(field, Number.isFinite(nextValue) ? nextValue : 0);
    };

  const toggleAction = (action: AiAgentActionType) => {
    setForm((prev) => ({
      ...prev,
      allowedActions: prev.allowedActions.includes(action)
        ? prev.allowedActions.filter((allowed) => allowed !== action)
        : [...prev.allowedActions, action],
    }));
  };

  const toggleTrigger = (type: AiAgentTriggerType) => {
    setTriggers((prev) =>
      prev.some((trigger) => trigger.type === type)
        ? prev.filter((trigger) => trigger.type !== type)
        : [
            ...prev,
            {
              type,
              config:
                type === "KEYWORD"
                  ? { keywords: [] }
                  : type === "MESSAGE_DURING_HOURS"
                    ? { ...DEFAULT_MESSAGE_DURING_HOURS_TRIGGER_CONFIG }
                    : {},
            },
          ],
    );
  };

  const getSelectedTrigger = (type: AiAgentTriggerType) => triggers.find((trigger) => trigger.type === type);

  const updateTriggerConfig = (type: AiAgentTriggerType, nextConfig: NonNullable<AiAgentTriggerInput["config"]>) => {
    setTriggers((prev) =>
      prev.map((trigger) =>
        trigger.type === type
          ? {
              ...trigger,
              config: nextConfig,
            }
          : trigger,
      ),
    );
  };

  const handleLookupChange = (field: "segmentIds" | "campaignIds" | "operatorIds") =>
    (_: unknown, values: CustomerLookupOption[]) => {
      setAudience((prev) => ({
        ...prev,
        [field]: values.map((value) => value.CODIGO),
      }));
    };

  const handleEscalationOperatorsChange = (_: unknown, values: CustomerLookupOption[]) => {
    setField(
      "escalateToUserIds",
      values.map((value) => value.CODIGO),
    );
  };

  const toggleCustomDay = (day: number) => {
    setProactive((prev) => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter((value) => value !== day)
        : [...prev.daysOfWeek, day].sort((left, right) => left - right),
    }));
  };

  async function handleSave() {
    if (!isValid) return;

    setSaving(true);
    try {
      const escalationUserIds = sanitizeIds(form.escalateToUserIds);
      const payload: CreateAiAgentInput = {
        ...(mappingEdited ? { templateVariableMapping: interactionMap } : {}),
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        enabled: form.enabled,
        systemPrompt: form.systemPrompt.trim(),
        model: form.model,
        temperature: form.temperature,
        maxTokens: form.maxTokens,
        maxTurnsPerChat: form.maxTurnsPerChat,
        allowedActions: form.allowedActions,
        ...buildReceptiveSettings({
          enabled: receptiveEnabled,
          combined: combinedMode,
          rules: ruleDraft ?? [],
          triggers: normalizedTriggers,
          originalRules: agent?.activationRules,
        }),
        proactiveConfig,
        ...(interactionChanged && (form.templateName.trim() || agent?.templateName) && {
          templateName: form.templateName.trim(),
          ...(form.templateName.trim() && {
            templateLanguage: form.templateLanguage.trim(), templateClientId: clientId, templateId: form.templateId,
          }),
        }),
        ...(form.escalateToWalletId && { escalateToWalletId: Number(form.escalateToWalletId) }),
        ...(escalationUserIds.length > 0 && { escalateToUserIds: escalationUserIds }),
      };

      if (!isEdit) {
        const created = await createAgent({
          ...payload,
          ...(hasAnyAudienceFilter ? { audience: audienceInput } : {}),
        });

        if (created) onClose();
        return;
      }

      const updated = await updateAgent(agent.id, payload);
      if (!updated) return;

      if (hasPersistedAudience || hasAnyAudienceFilter) {
        const audienceSaved = await saveAgentAudience(agent.id, audienceInput, {
          showSuccessToast: false,
        });
        if (!audienceSaved) return;
      }

      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddKnowledge() {
    if (!currentAgent || !newKnowledge.title.trim() || !newKnowledge.content.trim()) return;

    setAddingKnowledge(true);
    try {
      const uploadedFile = selectedKnowledgeFile
        ? await filesService.uploadBrowserFile({
            instance,
            dirType: FileDirType.MODELS,
            file: selectedKnowledgeFile,
          })
        : null;

      const payload: AiAgentKnowledgeEntryInput = {
        title: newKnowledge.title.trim(),
        content: newKnowledge.content.trim(),
        ...(uploadedFile && {
          fileId: uploadedFile.id,
          fileName: uploadedFile.name,
          fileType: uploadedFile.mime_type,
          fileSize: uploadedFile.size,
        }),
      };

      const saved = await addKnowledgeEntry(currentAgent.id, payload);
      if (!saved) return;

      setNewKnowledge({ title: "", content: "" });
      setSelectedKnowledgeFile(null);
    } catch (error) {
      toast.error(`Falha ao adicionar conhecimento: ${sanitizeErrorMessage(error)}`);
    } finally {
      setAddingKnowledge(false);
    }
  }

  async function handlePreview(page = 1) {
    if (!agent) return;
    await previewAgentAudience(agent.id, page, PREVIEW_PAGE_SIZE);
  }

  const previewPages = audiencePreview ? Math.max(1, Math.ceil(audiencePreview.page.totalRows / PREVIEW_PAGE_SIZE)) : 1;

  return (
    <Dialog
      open
      fullWidth
      maxWidth="lg"
      onClose={onClose}
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: "hidden",
          backgroundImage: "none",
        },
      }}
    >
      <DialogTitle
        sx={{
          px: 3,
          py: 2.5,
          borderBottom: "1px solid",
          borderColor: theme.palette.divider,
        }}
      >
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{minWidth:0}}>
            <Box sx={{minWidth:0}}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {isEdit ? `Editar agente: ${agent.name}` : "Novo agente de IA"}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{display:{xs:"none",sm:"block"}}}>
                Configure identidade, modo receptivo e prospecção ativa no mesmo cadastro do agente.
              </Typography>
            </Box>
          </Stack>

          <IconButton aria-label="Fechar" onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Tabs
        value={tab}
        onChange={(_, value) => setTab(value)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          px: 2.5,
          borderBottom: "1px solid",
          borderColor: theme.palette.divider,
          "& .MuiTab-root": {
            minHeight: 40,
            fontWeight: 600,
            color: "text.secondary",
          },
          "& .Mui-selected": {
            color: "primary.main",
          },
        }}
      >
        <Tab label="Geral" />
        <Tab label="Atuação" />
        <Tab label="Ações" />
        <Tab label="Público" />
        {isEdit && <Tab label="Conhecimento" />}
      </Tabs>

      <DialogContent sx={{ px: 3, py: 3 }}>
        {tab === 0 && (
          <Stack spacing={3}>
            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Identidade do agente
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "1.4fr auto" },
                  alignItems: "start",
                }}
              >
                <TextField
                  label="Nome *"
                  fullWidth
                  value={form.name}
                  onChange={(event) => setField("name", event.target.value)}
                />
                <FormControlLabel
                  sx={{
                    m: 0,
                    mt: { xs: 0, md: 1 },
                    px: 1.5,
                    py: 0.5,
                    borderRadius: 999,
                    bgcolor: alpha(theme.palette.success.main, 0.08),
                  }}
                  control={
                    <Checkbox
                      checked={form.enabled}
                      onChange={(event) => setField("enabled", event.target.checked)}
                    />
                  }
                  label="Ativo"
                />
              </Box>

              <TextField
                label="Descrição"
                fullWidth
                value={form.description}
                onChange={(event) => setField("description", event.target.value)}
                sx={{ mt: 2 }}
              />
            </Box>

            <Box sx={surfaceSx}>
              <HelpLabel
                label="Prompt do sistema"
                required
                tooltip="Define tom, limites e objetivos do agente. Use esse campo para orientar como ele deve responder e quando transferir para uma pessoa da equipe."
              />
              <TextField
                fullWidth
                multiline
                minRows={5}
                placeholder="Ex.: Você atende clientes com tom cordial, objetivo e sempre confirma o contexto antes de sugerir uma ação."
                value={form.systemPrompt}
                onChange={(event) => setField("systemPrompt", event.target.value)}
                helperText="Escreva as instruções em texto livre. Este campo não substitui marcadores como {NOME_CLIENTE} ou {EMPRESA}; hoje o agente recebe automaticamente o histórico recente da conversa e a base de conhecimento cadastrada."
              />
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Configuração do modelo
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                }}
              >
                <Box>
                  <HelpLabel
                    label="Modelo"
                    tooltip="Escolhe o modelo usado nas respostas. Você pode usar uma sugestão da lista ou digitar manualmente o nome exato de um modelo liberado para a empresa."
                  />
                  <Autocomplete
                    freeSolo
                    options={MODEL_OPTIONS}
                    groupBy={modelGroup}
                    value={form.model}
                    onChange={(_, value) => setField("model", value ?? "")}
                    onInputChange={(_, value, reason) => {
                      if (reason === "input" || reason === "clear") {
                        setField("model", value);
                      }
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        fullWidth
                        placeholder="Ex.: gpt-5.4"
                        helperText="Sugestões por geração, do GPT-6 ao GPT-4o. Se precisar, digite outro modelo manualmente."
                      />
                    )}
                  />
                </Box>

                <Box>
                  <HelpLabel
                    label="Temperatura"
                    tooltip="Controla a variação criativa. Valores baixos deixam as respostas mais previsíveis; valores altos deixam as respostas mais livres."
                  />
                  {temperatureSupported ? (
                    <TextField
                      type="number"
                      fullWidth
                      value={form.temperature}
                      onChange={(event) => setNumericField("temperature")(event.target.value)}
                      inputProps={{ min: 0, max: 2, step: 0.1 }}
                    />
                  ) : (
                    <Box
                      sx={{
                        borderRadius: 1,
                        border: "1px dashed",
                        borderColor: alpha(theme.palette.divider, 0.9),
                        px: 1.75,
                        py: 1.75,
                      }}
                    >
                      <Typography variant="body2" color="text.secondary">
                        Este modelo não usa temperatura.
                      </Typography>
                    </Box>
                  )}
                </Box>

                <Box>
                  <HelpLabel
                    label="Máximo de tokens"
                    tooltip="Limita o tamanho da resposta gerada, de 100 a 16000. Modelos de raciocínio, como os da família GPT-5, gastam parte desse limite pensando antes de responder; se as respostas vierem cortadas, aumente o valor."
                  />
                  <TextField
                    type="number"
                    fullWidth
                    value={form.maxTokens}
                    onChange={(event) => setNumericField("maxTokens")(event.target.value)}
                    inputProps={{ min: 100, max: 16000 }}
                  />
                </Box>

                <Box>
                  <HelpLabel
                    label="Turnos máximos por chat"
                    tooltip="Define quantas interações o agente pode conduzir na mesma conversa antes de parar ou depender de outra regra."
                  />
                  <TextField
                    type="number"
                    fullWidth
                    value={form.maxTurnsPerChat}
                    onChange={(event) => setNumericField("maxTurnsPerChat")(event.target.value)}
                    inputProps={{ min: 1, max: 200 }}
                  />
                </Box>
              </Box>
            </Box>
          </Stack>
        )}

        {tab === 1 && (
          <Stack spacing={3}>
            <Alert severity="info" sx={{ borderRadius: 3 }}>
              Um mesmo agente pode operar de forma receptiva, em prospecção ativa ou híbrida. Os dois modos compartilham identidade, ações, conhecimento e o mesmo público salvo.
            </Alert>

            {!hasAnyModeEnabled && (
              <Alert severity="warning" sx={{ borderRadius: 3 }}>
                Ative ao menos um modo de atuação para salvar o agente.
              </Alert>
            )}

            {reactiveMissingTriggers && (
              <Alert severity="warning" sx={{ borderRadius: 3 }}>
                {combinedMode
                  ? "Adicione pelo menos uma regra para ativar o modo receptivo."
                  : "O modo receptivo precisa de pelo menos um gatilho selecionado."}
              </Alert>
            )}

            {hasInvalidTriggerConfig && (
              <Alert severity="warning" sx={{ borderRadius: 3 }}>
                {combinedMode
                  ? "Preencha as condições de cada regra antes de salvar."
                  : "Alguns gatilhos do modo receptivo ainda precisam de configuração antes de salvar."}
              </Alert>
            )}

            {proactiveHasCustomDaysError && (
              <Alert severity="warning" sx={{ borderRadius: 3 }}>
                Na prospecção ativa com dias customizados, selecione ao menos um dia da semana.
              </Alert>
            )}

            {proactiveHasTemplateError && (
              <Alert severity="warning" sx={{ borderRadius: 3 }}>
                A prospecção ativa com template exige um template configurado na aba Ações.
              </Alert>
            )}

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Modo de atuação
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                }}
              >
                <Box
                  sx={{
                    borderRadius: 3,
                    border: "1px solid",
                    borderColor: receptiveEnabled
                      ? alpha(theme.palette.primary.main, 0.32)
                      : alpha(theme.palette.divider, 0.78),
                    bgcolor: receptiveEnabled
                      ? alpha(theme.palette.primary.main, 0.08)
                      : alpha(theme.palette.background.default, 0.2),
                    p: 2,
                  }}
                >
                  <Stack spacing={1.5}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
                      <Box>
                        <Typography sx={{ fontWeight: 600 }}>Receptivo</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Entra em conversas iniciadas pelo cliente com base em gatilhos de mensagem.
                        </Typography>
                      </Box>
                      <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                          <Checkbox
                            checked={receptiveEnabled}
                            onChange={(event) => setReceptiveEnabled(event.target.checked)}
                          />
                        }
                        label={receptiveEnabled ? "Ligado" : "Desligado"}
                      />
                    </Stack>

                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                      {receptiveSummary.map((item) => (
                        <Chip
                          key={item}
                          size="small"
                          label={item}
                          color={receptiveEnabled ? "primary" : "default"}
                          variant={receptiveEnabled ? "filled" : "outlined"}
                          sx={{ borderRadius: 999 }}
                        />
                      ))}
                    </Stack>
                  </Stack>
                </Box>

                <Box
                  sx={{
                    borderRadius: 3,
                    border: "1px solid",
                    borderColor: proactive.enabled
                      ? alpha(theme.palette.secondary.main, 0.32)
                      : alpha(theme.palette.divider, 0.78),
                    bgcolor: proactive.enabled
                      ? alpha(theme.palette.secondary.main, 0.08)
                      : alpha(theme.palette.background.default, 0.2),
                    p: 2,
                  }}
                >
                  <Stack spacing={1.5}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
                      <Box>
                        <Typography sx={{ fontWeight: 600 }}>Prospecção ativa</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Agenda rodadas recorrentes para iniciar conversas de forma automática.
                        </Typography>
                      </Box>
                      <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                          <Checkbox
                            checked={proactive.enabled}
                            onChange={(event) => setProactiveField("enabled", event.target.checked)}
                          />
                        }
                        label={proactive.enabled ? "Ligado" : "Desligado"}
                      />
                    </Stack>

                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                      {proactiveSummary.map((item) => (
                        <Chip
                          key={item}
                          size="small"
                          label={item}
                          color={proactive.enabled ? "secondary" : "default"}
                          variant={proactive.enabled ? "filled" : "outlined"}
                          sx={{ borderRadius: 999 }}
                        />
                      ))}
                    </Stack>
                  </Stack>
                </Box>
              </Box>
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Receptivo: gatilhos de entrada
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Escolha em quais eventos de mensagem o agente pode assumir a conversa quando o modo receptivo estiver ligado.
              </Typography>

              {!receptiveEnabled && (
                <Alert severity="info" sx={{ borderRadius: 3, mb: 2 }}>
                  Ative o modo receptivo acima para configurar os gatilhos que tornam o agente elegível em conversas recebidas.
                </Alert>
              )}

              <TextField
                select
                label="Configuração dos gatilhos"
                disabled={!receptiveEnabled}
                value={combinedMode ? "combined" : "simple"}
                onChange={(event) => {
                  const nextIsCombined = event.target.value === "combined";
                  if (nextIsCombined && ruleDraft === null) setRuleDraft(convertLegacyActivationRules(normalizedTriggers));
                  setCombinedMode(nextIsCombined);
                  setConfirmedRemoveAlways(false);
                }}
                helperText="Ao salvar, o modo selecionado substitui os gatilhos do outro modo."
                sx={{ mb: 2, width: { xs: "100%", sm: 340 } }}
              >
                <MenuItem value="simple">Gatilhos simples</MenuItem>
                <MenuItem value="combined">Regras combinadas</MenuItem>
              </TextField>

              {combinedMode && receptiveEnabled && (
                <Stack spacing={2}>
                  {confirmRemoveAlways && (
                    <Alert severity="warning">
                      O gatilho “Sempre” será removido ao salvar. O agente só poderá iniciar atendimentos que correspondam às regras combinadas.
                      <FormControlLabel
                        sx={{ display: "flex", mt: 0.5 }}
                        control={<Checkbox checked={confirmedRemoveAlways} onChange={(event) => setConfirmedRemoveAlways(event.target.checked)} />}
                        label="Confirmo a remoção do gatilho Sempre"
                      />
                    </Alert>
                  )}
                  <ActivationRulesEditor rules={ruleDraft ?? []} onChange={setRuleDraft} />
                </Stack>
              )}
              {!combinedMode && <Box
                sx={{
                  display: "grid",
                  gap: 1.5,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                }}
              >
                {ALL_TRIGGERS.map((trigger) => {
                  const selected = triggers.some((item) => item.type === trigger.value);
                  const selectedTrigger = getSelectedTrigger(trigger.value);
                  const config = selectedTrigger ? getTriggerConfig(selectedTrigger) : {};
                  const triggerError = triggerErrors[trigger.value];
                  // Gatilho “Em breve”: não pode ser marcado, mas um agente antigo que já o tem consegue desmarcá-lo.
                  const lockedComingSoon = !!trigger.comingSoon && !selected;
                  return (
                    <Box
                      key={trigger.value}
                      sx={{
                        borderRadius: 2.5,
                        border: "1px solid",
                        borderColor: selected
                          ? alpha(theme.palette.primary.main, 0.38)
                          : alpha(theme.palette.divider, 0.8),
                        bgcolor: selected
                          ? alpha(theme.palette.primary.main, 0.08)
                          : alpha(theme.palette.background.default, 0.2),
                        opacity: receptiveEnabled && !lockedComingSoon ? 1 : 0.6,
                        px: 1.5,
                        py: 1,
                      }}
                    >
                      <FormControlLabel
                        sx={{ m: 0, alignItems: "flex-start" }}
                        control={
                          <Checkbox
                            checked={selected}
                            disabled={!receptiveEnabled || lockedComingSoon}
                            onChange={() => toggleTrigger(trigger.value)}
                          />
                        }
                        label={
                          <Box sx={{ pt: 0.6 }}>
                            <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                              <Typography sx={{ fontWeight: 700 }}>{trigger.label}</Typography>
                              {trigger.comingSoon && (
                                <Chip size="small" label="Em breve" variant="outlined" sx={{ borderRadius: 999 }} />
                              )}
                            </Stack>
                            <Typography variant="body2" color="text.secondary">
                              {trigger.description}
                            </Typography>

                            {selected && trigger.value === "RESPONSE_TIMEOUT" && (
                              <Box sx={{ mt: 1.5, maxWidth: 280 }}>
                                <TextField
                                  label="Minutos sem resposta"
                                  type="number"
                                  fullWidth
                                  disabled={!receptiveEnabled}
                                  value={config.timeoutMinutes ?? ""}
                                  onChange={(event) => {
                                    const rawValue = event.target.value.trim();

                                    updateTriggerConfig(trigger.value, {
                                      timeoutMinutes:
                                        rawValue.length === 0 ? undefined : Math.max(1, Number(rawValue) || 0),
                                    });
                                  }}
                                  inputProps={{ min: 1 }}
                                  error={!!triggerError}
                                  helperText={triggerError ?? "Valor guardado para quando o gatilho estiver disponível."}
                                  onClick={(event) => event.stopPropagation()}
                                />
                              </Box>
                            )}

                            {selected && trigger.value === "KEYWORD" && (
                              <Box sx={{ mt: 1.5, maxWidth: 420 }}>
                                <Autocomplete
                                  multiple
                                  freeSolo
                                  options={[]}
                                  value={config.keywords ?? []}
                                  onChange={(_, value) => {
                                    updateTriggerConfig(trigger.value, {
                                      keywords: value.map((keyword) => String(keyword).trim()).filter(Boolean),
                                    });
                                  }}
                                  renderInput={(params) => (
                                    <TextField
                                      {...params}
                                      label="Palavras-chave"
                                      disabled={!receptiveEnabled}
                                      error={!!triggerError}
                                      helperText={triggerError ?? "Digite e pressione Enter para adicionar cada palavra ou frase acionadora."}
                                      onClick={(event) => event.stopPropagation()}
                                    />
                                  )}
                                />
                              </Box>
                            )}

                            {selected && trigger.value === "MESSAGE_DURING_HOURS" && (
                              <Stack sx={{ mt: 1.5, maxWidth: 420 }} spacing={1.5}>
                                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                                  <TextField
                                    label="Início"
                                    placeholder="09:00"
                                    fullWidth
                                    disabled={!receptiveEnabled}
                                    value={String(config.startTime ?? "")}
                                    onChange={(event) => {
                                      updateTriggerConfig(trigger.value, {
                                        ...config,
                                        startTime: event.target.value.trim(),
                                      });
                                    }}
                                    error={!!triggerError}
                                    helperText={triggerError ?? "Use HH:MM para o início da janela."}
                                    onClick={(event) => event.stopPropagation()}
                                  />

                                  <TextField
                                    label="Fim"
                                    placeholder="18:00"
                                    fullWidth
                                    disabled={!receptiveEnabled}
                                    value={String(config.endTime ?? "")}
                                    onChange={(event) => {
                                      updateTriggerConfig(trigger.value, {
                                        ...config,
                                        endTime: event.target.value.trim(),
                                      });
                                    }}
                                    error={!!triggerError}
                                    helperText={triggerError ?? "Pode cruzar meia-noite, por exemplo 22:00 até 06:00."}
                                    onClick={(event) => event.stopPropagation()}
                                  />
                                </Stack>

                                <TextField
                                  select
                                  label="Fuso horário"
                                  fullWidth
                                  disabled={!receptiveEnabled}
                                  value={String(config.timezone ?? DEFAULT_MESSAGE_DURING_HOURS_TRIGGER_CONFIG.timezone)}
                                  onChange={(event) => {
                                    updateTriggerConfig(trigger.value, {
                                      ...config,
                                      timezone: event.target.value,
                                    });
                                  }}
                                  error={!!triggerError}
                                  helperText={triggerError ?? "A mensagem só aciona o agente se chegar dentro dessa janela no fuso escolhido."}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {TIMEZONE_OPTIONS.map((timezone) => (
                                    <MenuItem key={timezone} value={timezone}>
                                      {timezone}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              </Stack>
                            )}

                            {selected && trigger.value === "ALWAYS" && (
                              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
                                Este gatilho não exige configuração adicional.
                              </Typography>
                            )}
                          </Box>
                        }
                      />

                      {/* Fora do label: clicar no aviso não pode desmarcar o gatilho. */}
                      {selected && trigger.comingSoon && (
                        <Alert severity="warning" sx={{ mt: 1, mb: 0.5, ml: { xs: 0, sm: 5.25 }, borderRadius: 2 }}>
                          Este gatilho ainda não dispara. Remova-o ou mantenha outro gatilho ativo.
                        </Alert>
                      )}
                    </Box>
                  );
                })}
              </Box>}

              <Stack spacing={1.5} sx={{ mt: 2 }}>
                {alwaysTriggerSelected && hasEmptyAudience && (
                  <Alert severity="info" sx={{ borderRadius: 3 }}>
                    Com o gatilho “Sempre” e sem público definido, este agente pode responder a qualquer contato da empresa que ainda não esteja com outro agente ou com uma pessoa da equipe.
                  </Alert>
                )}

                {(alwaysTriggerSelected || duringHoursTriggerSelected || (receptiveEnabled && combinedMode)) && (
                  <Alert severity="info" sx={{ borderRadius: 3 }}>
                    {AUTO_REPLY_PRECEDENCE_HINT}
                  </Alert>
                )}

                <Alert severity="info" variant="outlined" sx={{ borderRadius: 3 }}>
                  <Typography variant="body2">{AGENT_PRIORITY_HINT}</Typography>
                  <Typography variant="body2" sx={{ mt: 0.75 }}>
                    {AGENT_HUMAN_PAUSE_HINT}
                  </Typography>
                </Alert>
              </Stack>
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Prospecção ativa: agenda recorrente
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                A prospecção ativa usa o mesmo público salvo para abrir conversas novas em lotes recorrentes, sem depender de mensagem recebida.
              </Typography>

              {!proactive.enabled && (
                <Alert severity="info" sx={{ borderRadius: 3, mb: 2 }}>
                  Ative a prospecção ativa acima para definir frequência, horário, lote e a forma de primeiro contato.
                </Alert>
              )}

              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                  opacity: proactive.enabled ? 1 : 0.68,
                }}
              >
                <TextField
                  label="Frequência"
                  select
                  fullWidth
                  disabled={!proactive.enabled}
                  value={proactive.frequency}
                  onChange={(event) =>
                    setProactive((prev) => ({
                      ...prev,
                      frequency: event.target.value as AiAgentProactiveFrequency,
                      daysOfWeek:
                        event.target.value === "CUSTOM_DAYS"
                          ? prev.daysOfWeek.length > 0
                            ? prev.daysOfWeek
                            : [1]
                          : [],
                    }))
                  }
                  helperText={
                    PROACTIVE_FREQUENCY_OPTIONS.find((option) => option.value === proactive.frequency)?.description
                  }
                >
                  {PROACTIVE_FREQUENCY_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Horário de início"
                  type="time"
                  fullWidth
                  disabled={!proactive.enabled}
                  value={proactive.startTime}
                  onChange={(event) => setProactiveField("startTime", event.target.value)}
                  error={proactiveHasTimeError}
                  helperText={proactiveHasTimeError ? "Use um horário válido no formato HH:MM." : "Horário base da rodada automática."}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ step: 60 }}
                />

                <Autocomplete
                  freeSolo
                  options={TIMEZONE_OPTIONS}
                  value={proactive.timezone}
                  disabled={!proactive.enabled}
                  onChange={(_, value) => setProactiveField("timezone", value ?? DEFAULT_PROACTIVE_FORM.timezone)}
                  onInputChange={(_, value, reason) => {
                    if (reason === "input" || reason === "clear") {
                      setProactiveField("timezone", value);
                    }
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Fuso horário"
                      helperText="Escolha uma sugestão ou digite outro fuso horário válido no formato IANA, como America/Sao_Paulo."
                    />
                  )}
                />

                <TextField
                  label="Tamanho do lote"
                  type="number"
                  fullWidth
                  disabled={!proactive.enabled}
                  value={proactive.batchSize}
                  onChange={(event) => {
                    const nextValue = Number(event.target.value);
                    setProactiveField("batchSize", Number.isFinite(nextValue) ? nextValue : 0);
                  }}
                  inputProps={{ min: 1, max: 500 }}
                  error={proactiveHasBatchSizeError}
                  helperText={proactiveHasBatchSizeError ? "Informe um lote entre 1 e 500 contatos." : "Quantidade máxima de contatos por rodada."}
                />

                <TextField
                  label="Primeira mensagem"
                  select
                  fullWidth
                  disabled={!proactive.enabled}
                  value={proactive.entryMessageMode}
                  onChange={(event) =>
                    setProactiveField("entryMessageMode", event.target.value as AiAgentProactiveEntryMessageMode)
                  }
                  helperText={
                    ENTRY_MESSAGE_MODE_OPTIONS.find((option) => option.value === proactive.entryMessageMode)?.description
                  }
                >
                  {ENTRY_MESSAGE_MODE_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>

              {proactive.enabled && proactive.frequency === "CUSTOM_DAYS" && (
                <Box sx={{ mt: 2.5 }}>
                  <HelpLabel
                    label="Dias da semana"
                    required
                    tooltip="Esses dias são usados apenas quando a frequência está como dias customizados."
                  />
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                    {WEEKDAY_OPTIONS.map((day) => {
                      const selected = proactive.daysOfWeek.includes(day.value);

                      return (
                        <Chip
                          key={day.value}
                          clickable={proactive.enabled}
                          color={selected ? "secondary" : "default"}
                          variant={selected ? "filled" : "outlined"}
                          label={day.label}
                          onClick={() => proactive.enabled && toggleCustomDay(day.value)}
                          sx={{ borderRadius: 999 }}
                        />
                      );
                    })}
                  </Stack>
                </Box>
              )}

              <FormControlLabel
                sx={{ mt: 2 }}
                control={
                  <Checkbox
                    checked={proactive.skipContactsWithOpenChat}
                    disabled={!proactive.enabled}
                    onChange={(event) => setProactiveField("skipContactsWithOpenChat", event.target.checked)}
                  />
                }
                label="Pular contatos que já tenham chat aberto"
              />

              {proactiveNeedsTemplate && (
                <Alert severity="info" sx={{ borderRadius: 3, mt: 2 }}>
                  Como a abertura da prospecção ativa está em modo template, selecione o template na aba Ações.
                </Alert>
              )}
            </Box>
          </Stack>
        )}

        {tab === 2 && (
          <Stack spacing={3}>
            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Permissões do agente
              </Typography>
              <FormGroup>
                <Box
                  sx={{
                    display: "grid",
                    gap: 1.5,
                    gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                  }}
                >
                  {ALL_ACTIONS.map((action) => {
                    const selected = form.allowedActions.includes(action.value);
                    return (
                      <Box
                        key={action.value}
                        sx={{
                          borderRadius: 2.5,
                          border: "1px solid",
                          borderColor: selected
                            ? alpha(theme.palette.secondary.main, 0.38)
                            : alpha(theme.palette.divider, 0.8),
                          bgcolor: selected
                            ? alpha(theme.palette.secondary.main, 0.08)
                            : alpha(theme.palette.background.default, 0.2),
                          px: 1.5,
                          py: 1,
                        }}
                      >
                        <FormControlLabel
                          sx={{ m: 0, alignItems: "flex-start" }}
                          control={
                            <Checkbox
                              checked={selected}
                              onChange={() => toggleAction(action.value)}
                            />
                          }
                          label={
                            <Box sx={{ pt: 0.6 }}>
                              <Typography sx={{ fontWeight: 700 }}>{action.label}</Typography>
                              <Typography variant="body2" color="text.secondary">
                                {action.description}
                              </Typography>
                            </Box>
                          }
                        />
                      </Box>
                    );
                  })}
                </Box>
              </FormGroup>
            </Box>

            {(form.allowedActions.includes("SEND_TEMPLATE") || proactiveNeedsTemplate) && (
              <Box sx={surfaceSx}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                  Configuração de template WABA
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Este template pode ser reutilizado tanto nas ações do agente quanto como primeira mensagem da prospecção ativa.
                </Typography>
                {officialChannels.length > 1 && (
                  <TextField
                    select fullWidth label="Canal para consultar templates" value={clientId ?? ""} sx={{ mb: 2 }}
                    helperText="Novos vínculos da Meta usam a versão desta conta. Trocar o catálogo mantém o vínculo salvo até você escolher outro template."
                    onChange={(event) => {
                      setCatalogChannel(Number(event.target.value));
                      setInteractionMap(agent?.templateVariableMapping ?? {});
                      setForm(current => ({
                        ...current, templateName: agent?.templateName ?? "", templateId: agent?.templateId ?? "",
                        templateLanguage: agent?.templateLanguage ?? "pt_BR",
                      }));
                    }}
                  >
                    {officialChannels.map(channel => <MenuItem value={channel.id} key={channel.id}>{channel.name}</MenuItem>)}
                  </TextField>
                )}
                <Box>
                  <Autocomplete
                    options={availableTemplates}
                    value={selectedTemplate}
                    loading={loadingTemplates}
                    loadingText="Consultando templates…"
                    getOptionDisabled={option => option.source === "saved"}
                    onChange={(_, option) => {
                      if (option && selectedTemplate && getTemplateIdentity(option) === getTemplateIdentity(selectedTemplate)) return;
                      setField("templateName", option?.name ?? "");
                      const restore = option && agent?.templateId && option.raw?.id === agent.templateId;
                      setInteractionMap((current) => restore ? agent?.templateVariableMapping ?? {} :
                        Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("url:") && !key.startsWith("card:"))));
                      setField("templateId", option?.raw?.id ?? "");
                      setField("templateLanguage", option?.language ?? "");
                    }}
                    getOptionLabel={(option) => `${option.name} · ${option.language}`}
                    isOptionEqualToValue={(option, value) => getTemplateIdentity(option) === getTemplateIdentity(value)}
                    noOptionsText="Nenhum template disponível"
                    renderOption={(props, option) => {
                      const { key, ...rest } = props;

                      return (
                        <li key={key} {...rest}>
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              {option.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {option.source === "saved"
                                ? savedArchived ? "Arquivado no in.pulse · Em uso" : "Vínculo salvo · Fora do catálogo atual"
                                : `${option.category} • ${option.language} • ${option.status}`}
                            </Typography>
                          </Box>
                        </li>
                      );
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Template"
                        fullWidth
                        required={proactiveNeedsTemplate}
                        error={proactiveHasTemplateError}
                        helperText={templateHint()}
                      />
                    )}
                  />
                </Box>

                {selectedTemplate && <TemplateInteractions agent template={selectedTemplate} values={interactionMap} onChange={setInteractionMap} disabled={saving} />}
                {missingInteractions && <Typography color="error" variant="body2">Preencha a origem de cada variável e a mídia dos cartões antes de salvar.</Typography>}
                {selectedTemplate && selectedTemplatePreview && (
                  <Box
                    sx={{
                      mt: 2,
                      borderRadius: 2.5,
                      border: "1px solid",
                      borderColor: alpha(theme.palette.secondary.main, 0.16),
                      bgcolor: alpha(theme.palette.secondary.main, 0.05),
                      px: 1.5,
                      py: 1.25,
                    }}
                  >
                    <Typography variant="caption" sx={{ display: "block", fontWeight: 600, mb: 1, color: "text.secondary" }}>
                      Prévia do template {selectedTemplate.language ? `• ${selectedTemplate.language}` : ""}
                    </Typography>
                    <Box sx={{ color: "text.secondary" }}>
                      <WhatsAppMessageText text={selectedTemplatePreview} />
                    </Box>
                  </Box>
                )}
              </Box>
            )}

            {form.allowedActions.includes("ESCALATE") && (
              <Box sx={surfaceSx}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                  Destino da transferência
                </Typography>
                <Stack spacing={2}>
                  {hasEscalationTargetError && (
                    <Alert severity="warning" sx={{ borderRadius: 2 }}>
                      Sem operador de transferência, o agente não oferece a transferência ao cliente.
                    </Alert>
                  )}

                  <Autocomplete
                    multiple
                    disableCloseOnSelect
                    options={escalationOperatorOptions}
                    value={escalationOperatorOptions.filter((option) => form.escalateToUserIds.includes(option.CODIGO))}
                    onChange={handleEscalationOperatorsChange}
                    loading={lookupsLoading}
                    getOptionLabel={getLookupLabel}
                    isOptionEqualToValue={(option, value) => option.CODIGO === value.CODIGO}
                    noOptionsText="Nenhum operador encontrado"
                    renderOption={(props, option, { selected }) => {
                      const { key, ...optionProps } = props;

                      return (
                        <li key={key} {...optionProps}>
                          <Checkbox
                            icon={EMPTY_ICON}
                            checkedIcon={CHECKED_ICON}
                            checked={selected}
                            sx={{ mr: 1 }}
                          />
                          {getLookupLabel(option)}
                        </li>
                      );
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Operadores de destino"
                        required
                        error={hasEscalationTargetError}
                        helperText={
                          hasEscalationTargetError
                            ? "Selecione pelo menos um operador para a transferência."
                            : "A IA escolhe um operador por vez, em rodízio."
                        }
                      />
                    )}
                  />

                  <Alert severity="info" sx={{ borderRadius: 2 }}>
                    Carteira de destino representa a carteira ou setor para onde o chat seria encaminhado. Essa transferência por carteira está desabilitada no momento; use os operadores acima.
                    {form.escalateToWalletId ? ` Valor salvo atualmente: ${form.escalateToWalletId}.` : ""}
                  </Alert>
                </Stack>
              </Box>
            )}
          </Stack>
        )}

        {tab === 3 && (
          <Stack spacing={3}>
            <Box sx={surfaceSx}>
              <Stack spacing={1.5}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Escopo de atendimento
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  O mesmo público salvo aqui vale para o modo receptivo e para a prospecção ativa. Sem filtros, o agente considera toda a base elegível.
                </Typography>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                  {selectedFilterChips.length > 0 ? (
                    selectedFilterChips.map((chip) => (
                      <Chip
                        key={chip}
                        label={chip}
                        color="primary"
                        variant="outlined"
                        sx={{ borderRadius: 999 }}
                      />
                    ))
                  ) : (
                    <Chip label="Sem filtros aplicados" variant="outlined" sx={{ borderRadius: 999 }} />
                  )}
                </Stack>
              </Stack>
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Tags automáticas de perfil
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                }}
              >
                <TextField
                  label="Perfil do cliente"
                  select
                  fullWidth
                  value={audience.profileLevel}
                  onChange={(event) => setAudience((prev) => ({ ...prev, profileLevel: event.target.value as CustomerProfileSummaryLevel | "" }))}
                >
                  <MenuItem value="">Todos</MenuItem>
                  {PROFILE_LEVEL_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Nível de interação"
                  select
                  fullWidth
                  value={audience.interactionLevel}
                  onChange={(event) =>
                    setAudience((prev) => ({ ...prev, interactionLevel: event.target.value as CustomerInteractionLevel | "" }))
                  }
                >
                  <MenuItem value="">Todos</MenuItem>
                  {INTERACTION_LEVEL_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Nível de compras"
                  select
                  fullWidth
                  value={audience.purchaseLevel}
                  onChange={(event) =>
                    setAudience((prev) => ({ ...prev, purchaseLevel: event.target.value as CustomerPurchaseLevel | "" }))
                  }
                >
                  <MenuItem value="">Todos</MenuItem>
                  {PURCHASE_LEVEL_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Tempo de cliente"
                  select
                  fullWidth
                  value={audience.ageLevel}
                  onChange={(event) => setAudience((prev) => ({ ...prev, ageLevel: event.target.value as CustomerAgeLevel | "" }))}
                >
                  <MenuItem value="">Todos</MenuItem>
                  {AGE_LEVEL_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Interesse de compra"
                  select
                  fullWidth
                  value={audience.purchaseInterestLevel}
                  onChange={(event) =>
                    setAudience((prev) => ({
                      ...prev,
                      purchaseInterestLevel: event.target.value as CustomerPurchaseInterestLevel | "",
                    }))
                  }
                >
                  <MenuItem value="">Todos</MenuItem>
                  {PURCHASE_INTEREST_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Filtros de CRM
              </Typography>
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
                <Autocomplete
                  options={stateOptions}
                  loading={stateOptionsLoading}
                  value={stateOptions.find((option) => option.code === audience.state) ?? null}
                  onChange={(_, value) =>
                    setAudience((prev) => ({
                      ...prev,
                      state: value?.code ?? "",
                      city: "",
                    }))
                  }
                  isOptionEqualToValue={(option, value) => option.code === value.code}
                  getOptionLabel={(option) => `${option.name} (${option.code})`}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Estado"
                      helperText="Selecione o estado a partir da base geográfica do sistema."
                    />
                  )}
                />

                <Autocomplete
                  freeSolo
                  options={cityOptions}
                  loading={cityOptionsLoading}
                  value={audience.city}
                  onChange={(_, value) =>
                    setAudience((prev) => ({
                      ...prev,
                      city: typeof value === "string" ? value : "",
                    }))
                  }
                  onInputChange={(_, value, reason) => {
                    if (reason === "input" || reason === "clear") {
                      setAudience((prev) => ({ ...prev, city: value }));
                    }
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Cidade"
                      helperText={
                        audience.state
                          ? "Use as cidades sugeridas para o estado selecionado."
                          : "Selecione um estado para carregar a lista de cidades sugeridas."
                      }
                    />
                  )}
                />
              </Box>

              <Stack spacing={2} sx={{ mt: 2 }}>
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={segmentOptions}
                  value={segmentOptions.filter((option) => audience.segmentIds.includes(option.CODIGO))}
                  onChange={handleLookupChange("segmentIds")}
                  loading={lookupsLoading}
                  getOptionLabel={getLookupLabel}
                  isOptionEqualToValue={(option, value) => option.CODIGO === value.CODIGO}
                  renderOption={(props, option, { selected }) => {
                    const { key, ...rest } = props;
                    return (
                      <li key={key} {...rest}>
                        <Checkbox icon={EMPTY_ICON} checkedIcon={CHECKED_ICON} checked={selected} sx={{ mr: 1 }} />
                        {getLookupLabel(option)}
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Segmentos"
                      helperText="Selecione os segmentos de CRM que o agente pode atender."
                    />
                  )}
                />

                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={campaignOptions}
                  value={campaignOptions.filter((option) => audience.campaignIds.includes(option.CODIGO))}
                  onChange={handleLookupChange("campaignIds")}
                  loading={lookupsLoading}
                  getOptionLabel={getLookupLabel}
                  isOptionEqualToValue={(option, value) => option.CODIGO === value.CODIGO}
                  renderOption={(props, option, { selected }) => {
                    const { key, ...rest } = props;
                    return (
                      <li key={key} {...rest}>
                        <Checkbox icon={EMPTY_ICON} checkedIcon={CHECKED_ICON} checked={selected} sx={{ mr: 1 }} />
                        {getLookupLabel(option)}
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Campanhas / carteiras"
                      helperText="Usa as campanhas do CRM para restringir em quais carteiras comerciais o agente atua."
                    />
                  )}
                />

                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={operatorOptions}
                  value={operatorOptions.filter((option) => audience.operatorIds.includes(option.CODIGO))}
                  onChange={handleLookupChange("operatorIds")}
                  loading={lookupsLoading}
                  getOptionLabel={getLookupLabel}
                  isOptionEqualToValue={(option, value) => option.CODIGO === value.CODIGO}
                  renderOption={(props, option, { selected }) => {
                    const { key, ...rest } = props;
                    return (
                      <li key={key} {...rest}>
                        <Checkbox icon={EMPTY_ICON} checkedIcon={CHECKED_ICON} checked={selected} sx={{ mr: 1 }} />
                        {getLookupLabel(option)}
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Fidelização"
                      helperText="Selecione os usuários responsáveis pela fidelização que este agente pode atender."
                    />
                  )}
                />
              </Stack>
            </Box>

            <Box sx={surfaceSx}>
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", md: "center" }}
                  spacing={1.5}
                >
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                      Prévia do público
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Gere a lista de contatos elegíveis sob demanda. A prévia representa o público compartilhado pelos dois modos de atuação.
                    </Typography>
                  </Box>

                  <Button
                    variant="contained"
                    startIcon={audiencePreviewLoading ? <CircularProgress size={16} color="inherit" /> : <Groups2Icon />}
                    onClick={() => handlePreview(1)}
                    disabled={!isEdit || audiencePreviewLoading}
                  >
                    {audiencePreviewLoading ? "Gerando prévia..." : "Gerar prévia"}
                  </Button>
                </Stack>

                {!isEdit && (
                  <Alert severity="info" sx={{ borderRadius: 3 }}>
                    Salve o agente primeiro para habilitar a prévia do público.
                  </Alert>
                )}

                {isEdit && audienceDirty && (
                  <Alert severity="warning" sx={{ borderRadius: 3 }}>
                    A prévia considera o público salvo por último. Salve o agente para refletir alterações recentes nesta aba.
                  </Alert>
                )}

                {audiencePreview && (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      {audiencePreview.page.totalRows} contato(s) elegível(is).
                    </Typography>

                    {audiencePreview.data.length === 0 ? (
                      <Alert severity="info" sx={{ borderRadius: 3 }}>
                        Nenhum contato encontrado para os filtros atuais salvos.
                      </Alert>
                    ) : (
                      <Stack spacing={1.5}>
                        {audiencePreview.data.map((contact) => (
                          <Box
                            key={contact.id}
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                              borderRadius: 2.5,
                              border: "1px solid",
                              borderColor: theme.palette.divider,
                              bgcolor: alpha(theme.palette.primary.main, 0.03),
                              px: 1.5,
                              py: 1.25,
                            }}
                          >
                            <Avatar sx={{ bgcolor: alpha(theme.palette.primary.main, 0.12), color: theme.palette.primary.main }}>
                              {(contact.name || "?").charAt(0).toUpperCase()}
                            </Avatar>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography sx={{ fontWeight: 700 }} noWrap>
                                {contact.name || contact.phone}
                              </Typography>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {contact.phone}
                              </Typography>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {getCustomerLabel(contact)}
                              </Typography>
                            </Box>
                            {contact.customerId && (
                              <Chip
                                size="small"
                                label={`CRM ${contact.customerId}`}
                                variant="outlined"
                                sx={{ borderRadius: 999 }}
                              />
                            )}
                          </Box>
                        ))}
                      </Stack>
                    )}

                    {previewPages > 1 && (
                      <Box sx={{ display: "flex", justifyContent: "center", pt: 1 }}>
                        <Pagination
                          count={previewPages}
                          page={audiencePreview.page.current}
                          onChange={(_, page) => handlePreview(page)}
                          color="primary"
                          disabled={audiencePreviewLoading}
                        />
                      </Box>
                    )}
                  </>
                )}
              </Stack>
            </Box>
          </Stack>
        )}

        {tab === knowledgeTabIndex && isEdit && (
          <Stack spacing={3}>
            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Base de conhecimento
              </Typography>
              {(currentAgent?.knowledgeEntries.length ?? 0) === 0 && (
                <Typography variant="body2" color="text.secondary">
                  Nenhuma entrada de conhecimento cadastrada.
                </Typography>
              )}
              <Stack spacing={1.5}>
                {currentAgent?.knowledgeEntries.map((entry) => (
                  <Box
                    key={entry.id}
                    sx={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 1,
                      borderRadius: 2.5,
                      border: "1px solid",
                      borderColor: theme.palette.divider,
                      bgcolor: alpha(theme.palette.primary.main, 0.03),
                      px: 1.5,
                      py: 1.25,
                    }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700 }}>{entry.title}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
                        {entry.content}
                      </Typography>

                      {entry.fileId && (
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1.25 }} useFlexGap flexWrap="wrap">
                          <Chip
                            size="small"
                            color="secondary"
                            variant="outlined"
                            label={entry.fileName ? `Anexo: ${entry.fileName}` : `Anexo #${entry.fileId}`}
                            sx={{ borderRadius: 999, maxWidth: "100%" }}
                          />
                          <Chip
                            size="small"
                            variant="outlined"
                            label={entry.fileType ?? "Tipo não informado"}
                            sx={{ borderRadius: 999 }}
                          />
                          {entry.fileSize !== null && (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={`${entry.fileSize} bytes`}
                              sx={{ borderRadius: 999 }}
                            />
                          )}
                          <Button
                            size="small"
                            variant="text"
                            component="a"
                            href={filesService.getFileDownloadUrl(entry.fileId)}
                            target="_blank"
                            rel="noreferrer"
                            sx={{ alignSelf: "flex-start" }}
                          >
                            Abrir anexo
                          </Button>
                        </Stack>
                      )}
                    </Box>
                    <Tooltip title="Remover entrada">
                      <IconButton aria-label="Remover entrada"
                        size="small"
                        color="error"
                        onClick={() => deleteKnowledgeEntry(currentAgent.id, entry.id)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                ))}
              </Stack>
            </Box>

            <Box sx={surfaceSx}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                Adicionar entrada
              </Typography>
              <Stack spacing={2}>
                <TextField
                  label="Título"
                  fullWidth
                  value={newKnowledge.title}
                  onChange={(event) => setNewKnowledge((prev) => ({ ...prev, title: event.target.value }))}
                />
                <TextField
                  label="Conteúdo"
                  fullWidth
                  multiline
                  minRows={4}
                  value={newKnowledge.content}
                  onChange={(event) => setNewKnowledge((prev) => ({ ...prev, content: event.target.value }))}
                  helperText="Explique para a IA o que existe neste conhecimento e em que contexto ele deve ser usado."
                />
                <FilePicker selectedFile={selectedKnowledgeFile} onChangeFile={setSelectedKnowledgeFile} />
                <Button
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={handleAddKnowledge}
                  disabled={addingKnowledge || !newKnowledge.title.trim() || !newKnowledge.content.trim()}
                  sx={{ alignSelf: "flex-start" }}
                >
                  {addingKnowledge ? "Adicionando..." : "Adicionar conhecimento"}
                </Button>
              </Stack>
            </Box>
          </Stack>
        )}
      </DialogContent>

      {tab !== knowledgeTabIndex && (
        <Box className="ip-crud-form-footer"
          sx={{
            display: "flex",
            flexWrap: "wrap",
            minWidth: 0,
            justifyContent: "space-between",
            alignItems: "center",
            gap: 2,
            px: 3,
            py: 2,
            borderTop: "1px solid",
            borderColor: theme.palette.divider,
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{display:{xs:"none",sm:"block"},minWidth:0,flex:"1 1 260px"}}>
            {tab === 1
              ? "Ative ao menos um modo. O receptivo depende de gatilhos; a prospecção ativa depende da agenda recorrente configurada."
              : tab === 3
                ? "O público salvo aqui é reutilizado tanto no modo receptivo quanto na prospecção ativa."
                : "Campos obrigatórios: nome, prompt do sistema, ao menos uma ação permitida e um modo de atuação ativo."}
          </Typography>

          <Stack direction="row" spacing={1.5} sx={{flexShrink:0,marginLeft:"auto"}}>
            <Button onClick={onClose} color="inherit">
              Cancelar
            </Button>
            <Button
              variant="contained"
              startIcon={<SaveIcon />}
              onClick={handleSave}
              disabled={saving || !isValid}
            >
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </Stack>
        </Box>
      )}
    </Dialog>
  );
}
