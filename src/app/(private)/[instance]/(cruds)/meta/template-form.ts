import type { CreateMetaTemplate } from "@/lib/services/meta-management.service";

export const templateNameLimit = 512;
export const templateBodyLimit = 1024;
export const metaLanguagePattern = /^[a-z]{2,3}(?:_[A-Z]{2})?$/;
const positionalPlaceholder = /\{\{([1-9][0-9]*)\}\}/g;

export interface TemplateDraft extends Omit<CreateMetaTemplate, "examples"> {
  examples: Record<string, string>;
}

export function getTemplateParameters(body: string): string[] {
  const parameters = Array.from(body.matchAll(positionalPlaceholder), (match) => match[1]);
  return [...new Set(parameters)].sort((left, right) => Number(left) - Number(right));
}

export function templatePreview(draft: TemplateDraft) {
  return draft.body.replace(positionalPlaceholder, (placeholder, key: string) => {
    return draft.examples[key]?.trim() || placeholder;
  });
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
  const examples = parameters.map((key) => draft.examples[key]?.trim() ?? "");
  if (examples.some((example) => !example)) {
    return "Preencha um exemplo para cada variável.";
  }
  if (examples.some((example) => [...example].length > templateBodyLimit)) {
    return "Use até 1.024 caracteres em cada exemplo.";
  }
  return { name, language, category: draft.category, body, examples };
}
