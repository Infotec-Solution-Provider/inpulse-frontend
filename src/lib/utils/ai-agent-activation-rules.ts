import type {
  AiAgentActivationCondition,
  AiAgentActivationRule,
  AiAgentTriggerInput,
  UpdateAiAgentInput,
} from "@/lib/sdk-local";

export const WEEKDAY_OPTIONS = [
  { value: 0, label: "Dom", name: "Domingo" },
  { value: 1, label: "Seg", name: "Segunda-feira" },
  { value: 2, label: "Ter", name: "Terça-feira" },
  { value: 3, label: "Qua", name: "Quarta-feira" },
  { value: 4, label: "Qui", name: "Quinta-feira" },
  { value: 5, label: "Sex", name: "Sexta-feira" },
  { value: 6, label: "Sáb", name: "Sábado" },
];

export const TIMEZONE_OPTIONS = [
  "America/Sao_Paulo",
  "America/Fortaleza",
  "America/Recife",
  "America/Manaus",
  "America/Cuiaba",
  "America/Belem",
  "America/Porto_Velho",
];
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_ACTIVATION_RULES = 20;
export const MAX_ACTIVATION_KEYWORDS = 30;
export const MAX_ACTIVATION_KEYWORD_LENGTH = 120;
export const MAX_ACTIVATION_IDS = 100;

export type ActivationRuleDraft = AiAgentActivationRule & { draftId: number };

export function toActivationRuleDrafts(rules: AiAgentActivationRule[]): ActivationRuleDraft[] {
  return rules.map((rule, index) => ({ ...rule, draftId: index + 1 }));
}

export function convertLegacyActivationRules(triggers: AiAgentTriggerInput[]): ActivationRuleDraft[] {
  const rules: AiAgentActivationRule[] = [];
  for (const trigger of triggers) {
    if (trigger.type === "KEYWORD") {
      rules.push({ operator: "ALL", conditions: [{ type: "KEYWORD", keywords: trigger.config?.keywords ?? [] }] });
    }
    if (trigger.type === "MESSAGE_DURING_HOURS") {
      const { startTime, endTime, timezone } = trigger.config ?? {};
      const hasCompleteWindow = TIME_PATTERN.test(startTime ?? "") && TIME_PATTERN.test(endTime ?? "") && !!timezone;
      rules.push({
        operator: "ALL",
        conditions: [{
          type: "SCHEDULE",
          daysOfWeek: hasCompleteWindow ? WEEKDAY_OPTIONS.map(({ value }) => value) : [],
          timezone: timezone || TIMEZONE_OPTIONS[0],
          startTime,
          endTime,
        }],
      });
    }
  }
  return toActivationRuleDrafts(rules);
}

export function getActivationConditionError(condition: AiAgentActivationCondition): string | undefined {
  switch (condition.type) {
    case "KEYWORD": {
      if (!condition.keywords.length) return "Adicione ao menos uma palavra ou frase.";
      if (condition.keywords.length > MAX_ACTIVATION_KEYWORDS) return "Mantenha até 30 palavras ou frases nesta condição.";
      if (condition.keywords.some((keyword) => !/[\p{L}\p{N}]/u.test(keyword) || keyword.trim().length > MAX_ACTIVATION_KEYWORD_LENGTH)) {
        return "Use palavras ou frases com letras ou números e até 120 caracteres.";
      }
      break;
    }
    case "SCHEDULE": {
      if (!condition.daysOfWeek.length) return "Selecione ao menos um dia da semana.";
      if (condition.startTime || condition.endTime) {
        if (!TIME_PATTERN.test(condition.startTime ?? "") || !TIME_PATTERN.test(condition.endTime ?? "")) {
          return "Preencha os dois horários ou deixe os dois em branco.";
        }
      }
      break;
    }
    case "CHANNEL":
      if (!condition.channelIds.length) return "Selecione ao menos um canal.";
      break;
    case "SECTOR":
      if (!condition.sectorIds.length) return "Selecione ao menos um setor.";
      break;
  }
}

interface ReceptiveSettings {
  enabled: boolean;
  combined: boolean;
  rules: ActivationRuleDraft[];
  triggers: AiAgentTriggerInput[];
  originalRules: AiAgentActivationRule[] | null | undefined;
}

export function buildReceptiveSettings({
  enabled,
  combined,
  rules,
  triggers,
  originalRules,
}: ReceptiveSettings): Pick<UpdateAiAgentInput, "triggers" | "activationRules"> {
  if (!enabled || !combined) {
    const selectedTriggers = enabled ? triggers : [];
    if (originalRules == null) return { triggers: selectedTriggers };
    return { triggers: selectedTriggers, activationRules: null };
  }

  // Omitting unchanged rules allows unrelated edits while a saved channel or sector is unavailable.
  const activationRules = rules.map(({ operator, conditions }) => ({ operator, conditions }));
  const original = originalRules?.map(({ operator, conditions }) => ({ operator, conditions }));
  if (original && JSON.stringify(activationRules) === JSON.stringify(original)) return {};

  return { triggers: [], activationRules };
}
