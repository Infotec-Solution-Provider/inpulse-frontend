import type { CreateMetaTemplate } from "@/lib/services/meta-management.service";
import { templateVariableOptions, type TemplateVariableSource } from "@/lib/utils/message-variables";

export const templateNameLimit = 512;
export const templateBodyLimit = 1024;
export const metaLanguagePattern = /^[a-z]{2,3}(?:_[A-Z]{2})?$/;
const positionalPlaceholder = /\{\{([1-9][0-9]*)\}\}/g;

export interface TemplateDraft extends Omit<CreateMetaTemplate, "examples" | "variableSources"> {
  variables: Record<string, { example: string; source?: TemplateVariableSource }>;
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
  return {
    name, language, category: draft.category, body, examples,
    ...(parameters.length && { variableSources: parameters.map((key) => draft.variables[key]?.source ?? "manual") }),
  };
}
