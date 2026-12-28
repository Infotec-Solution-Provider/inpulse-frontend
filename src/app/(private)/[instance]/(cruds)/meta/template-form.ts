import type { CreateMetaTemplate, MetaButton, MetaCardInput } from "@/lib/services/meta-management.service";
import { templateVariableOptions, type TemplateVariableSource } from "@/lib/utils/message-variables";

export const templateNameLimit = 512;
export const templateBodyLimit = 1024;
export const templateButtonLimit = 10;
export const buttonLabelLimit = 25;
export const metaLanguagePattern = /^[a-z]{2,3}(?:_[A-Z]{2})?$/;
const positionalPlaceholder = /\{\{([1-9][0-9]*)\}\}/g;

export interface TemplateDraft extends Omit<CreateMetaTemplate, "examples" | "variableSources"> {
  variables: Record<string, { example: string; source?: TemplateVariableSource }>;
}

export function showMobileNotice(buttons: MetaButton[]) {
  const quick = buttons.filter((button) => button.type === "QUICK_REPLY").length;
  return buttons.length > 3 || (quick > 0 && quick < buttons.length);
}

export function previewLink(url: string, example?: string) {
  const trimmed = url.trim();
  if (!trimmed.endsWith("{{1}}") || !example?.trim()) return trimmed;
  try {
    return trimmed.slice(0, -5) + encodeURIComponent(example.trim());
  } catch {
    return trimmed;
  }
}

export function buttonError(buttons: MetaButton[]) {
  if (buttons.length > templateButtonLimit) return "Use até 10 botões.";
  if (buttons.filter(({ type }) => type === "URL").length > 2) return "Use no máximo dois links.";
  if (buttons.filter(({ type }) => type === "PHONE_NUMBER").length > 1) return "Use apenas um botão de ligação.";
  let quick: boolean | undefined;
  let groups = 0;
  for (const [index, button] of buttons.entries()) {
    if (quick !== (button.type === "QUICK_REPLY")) groups++;
    if (groups > 2) return "Mantenha as respostas rápidas juntas, antes ou depois dos links e do telefone.";
    quick = button.type === "QUICK_REPLY";
    const text = button.text.trim();
    const label = "Botão " + (index + 1);
    if (!text || [...text].length > buttonLabelLimit || /[\r\n]/.test(text)) {
      return label + " precisa de um texto com até 25 caracteres em uma linha.";
    }
    if (button.type === "FLOW") {
      if (buttons.length !== 1) return "Use apenas o botão do formulário.";
      if (!/^[1-9]\d{0,31}$/.test(button.flow_id)) return "Selecione um formulário publicado na conta.";
      if (button.navigate_screen && (button.flow_action !== "navigate" || /\s/.test(button.navigate_screen))) {
        return "Confira o identificador da tela inicial do formulário.";
      }
    }
    if (button.type === "PHONE_NUMBER") {
      const phone = button.phone_number.trim().replace(/[ ()-]/g, "");
      if (!/^\+?[1-9]\d{5,19}$/.test(phone) || phone.length > 20) {
        return label + " precisa de um telefone com código do país e até 20 caracteres.";
      }
    }
    if (button.type === "URL") {
      const url = button.url.trim();
      const dynamic = url.endsWith("{{1}}");
      const base = dynamic ? url.slice(0, -5) : url;
      const error = label + " precisa de um link HTTP ou HTTPS com até 2.000 caracteres. Use {{1}} apenas no final.";
      if (!/^https?:\/\//i.test(base) || /[{}\\\s\u0000-\u001f]/.test(base) || [...url].length > 2000) return error;
      try {
        const parsed = new URL(base);
        if (parsed.username || parsed.password) return error;
      } catch {
        return error;
      }
      if (dynamic) {
        if (!/^https?:\/\/[^/?#]+[/?#]/i.test(base)) return error;
        if (!button.example?.trim()) return "Informe um exemplo para a variável do botão " + (index + 1) + ".";
        if ([...previewLink(url, button.example)].length > 2000) return error;
      }
    }
  }
  return null;
}

export function cardError(cards: MetaCardInput[]) {
  if (cards.length < 2 || cards.length > 10) return "Inclua de 2 a 10 cartões.";
  const first = cards[0];
  for (const [index, card] of cards.entries()) {
    const label = "Cartão " + (index + 1);
    if (!card.handle.trim() || /\s|:\/\//.test(card.handle.trim()) || /^data:/i.test(card.handle.trim())) {
      return label + " precisa de uma mídia enviada à Meta ou de uma referência de aprovação.";
    }
    if ([...card.body.trim()].length > 1024 || /[{}]{2}/.test(card.body)) {
      return label + " aceita texto fixo de até 1.024 caracteres.";
    }
    if (card.format !== first.format || Boolean(card.body.trim()) !== Boolean(first.body.trim()) ||
      card.buttons.length !== first.buttons.length || card.buttons.some((button, i) => button.type !== first.buttons[i].type)) {
      return "Todos os cartões devem usar o mesmo tipo de mídia, presença de texto e sequência de botões.";
    }
    if (card.buttons.length > 2 || card.buttons.some(button => button.type === "FLOW")) {
      return "Use até dois botões de resposta rápida, link ou ligação em cada cartão.";
    }
    const error = buttonError(card.buttons);
    if (error) return label + " · " + error;
  }
  return null;
}

export function getTemplateParameters(body: string): string[] {
  const parameters = Array.from(body.matchAll(positionalPlaceholder), (match) => match[1]);
  return [...new Set(parameters)].sort((left, right) => Number(left) - Number(right));
}

export function templatePreview(draft: TemplateDraft) {
  return draft.body.replace(positionalPlaceholder, (placeholder, key: string) => {
    return draft.variables[key]?.example.trim() || placeholder;
  });
}

export function updateTemplateBody(draft: TemplateDraft, body: string): TemplateDraft {
  const remaining = new Set(getTemplateParameters(body));
  const variables = Object.fromEntries(Object.entries(draft.variables).filter(([key]) => remaining.has(key)));
  return { ...draft, body, variables };
}

export function updateTemplateVariableSource(
  draft: TemplateDraft,
  key: string,
  source: TemplateVariableSource,
): TemplateDraft {
  const previous = draft.variables[key];
  const previousExample = templateVariableOptions.find((option) => option.source === previous?.source)?.example;
  const suggestedExample = templateVariableOptions.find((option) => option.source === source)?.example ?? "";
  const example = previous?.example && previous.example !== previousExample ? previous.example : suggestedExample;
  return { ...draft, variables: { ...draft.variables, [key]: { example, source } } };
}

function renumberTemplate(draft: TemplateDraft, before: string, after: string) {
  const positions = new Map<string, string>();
  const variables: TemplateDraft["variables"] = {};
  const remap = (_placeholder: string, key: string) => {
    let position = positions.get(key);
    if (!position) {
      position = String(positions.size + 1);
      positions.set(key, position);
      if (draft.variables[key]) variables[position] = draft.variables[key];
    }
    return `{{${position}}}`;
  };
  const prefix = before.replace(positionalPlaceholder, remap);
  const body = prefix + after.replace(positionalPlaceholder, remap);
  return { draft: { ...draft, body, variables }, caret: prefix.length };
}

export function insertTemplateVariable(
  draft: TemplateDraft,
  source: TemplateVariableSource,
  selection: { start: number; end: number },
) {
  let { start, end } = selection;
  const isCaret = start === end;
  // Keep an existing variable intact when the caret is inside its number.
  // A range that overlaps an existing variable replaces it as a whole.
  for (const match of draft.body.matchAll(positionalPlaceholder)) {
    const first = match.index;
    const last = first + match[0].length;
    if (first < start && start < last) start = isCaret ? last : first;
    if (first < end && end < last) end = last;
  }
  const used = new Set(getTemplateParameters(draft.body));
  let next = used.size + 1;
  while (used.has(String(next))) next++;
  const key = String(next);
  return renumberTemplate(
    updateTemplateVariableSource(draft, key, source),
    `${draft.body.slice(0, start)}{{${key}}}`,
    draft.body.slice(end),
  );
}

export function removeTemplateVariable(draft: TemplateDraft, key: string): TemplateDraft {
  const body = draft.body.replace(positionalPlaceholder, (placeholder, position: string) =>
    position === key ? "" : placeholder,
  );
  return renumberTemplate(draft, body, "").draft;
}

export function templatePayload(draft: TemplateDraft): CreateMetaTemplate | string {
  const name = draft.name.trim();
  const language = draft.language.trim();
  const body = draft.body.trim();
  if (!/^[a-z0-9_]+$/.test(name) || name.length > templateNameLimit) {
    return "Use letras minúsculas, números e sublinhados no nome do template.";
  }
  if (!metaLanguagePattern.test(language)) {
    return "Informe um código de idioma válido, como pt_BR.";
  }
  if (!body || [...body].length > templateBodyLimit) {
    return "Informe o texto do template com até 1.024 caracteres.";
  }
  if (/[{}]{2}/.test(body.replace(positionalPlaceholder, ""))) {
    return "Use apenas variáveis numeradas no formato {{1}}, {{2}}.";
  }
  const parameters = getTemplateParameters(body);
  if (parameters.some((key, index) => key !== String(index + 1))) {
    return "Numere as variáveis em sequência, sem pular números.";
  }
  const examples = parameters.map((key) => draft.variables[key]?.example.trim() ?? "");
  if (examples.some((example) => !example)) {
    return "Preencha um exemplo para cada variável.";
  }
  if (examples.some((example) => [...example].length > templateBodyLimit)) {
    return "Use até 1.024 caracteres em cada exemplo.";
  }
  const buttons = draft.buttons ?? [];
  const invalidButton = buttonError(buttons);
  if (invalidButton) return invalidButton;
  if (draft.cards?.length) {
    if (draft.category !== "MARKETING" || buttons.length) return "O carrossel exige marketing e aceita botões apenas nos cartões.";
    const invalidCard = cardError(draft.cards);
    if (invalidCard) return invalidCard;
  }
  return {
    name, language, category: draft.category, body, examples,
    ...(buttons.length ? { buttons } : {}),
    ...(draft.cards?.length ? { cards: draft.cards } : {}),
    ...(parameters.length && { variableSources: parameters.map((key) => draft.variables[key]?.source ?? "manual") }),
  };
}
