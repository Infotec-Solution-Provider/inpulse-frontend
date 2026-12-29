import type {
  Attachment,
  EmailLocation,
  EmailRecipient,
  EmailTemplate,
  TemplateCatalog,
  TemplateChanges,
  Variables,
} from "./types";
import { validRecipientEmail } from "@/lib/email-recipients";

export const locations: Record<EmailLocation, string> = {
  INDIVIDUAL: "E-mail individual",
  CALL: "Ligação",
  WHATSAPP: "WhatsApp",
  CAMPAIGN: "Campanha",
};
export const profiles: Record<string, string> = {
  ADMIN: "Administrador",
  ATIVO: "Ativo",
  RECEP: "Receptivo",
  AMBOS: "Ambos",
};
export const fields = {
  CONTATO_MAIL: "Nome do contato",
  RAZAO_SOCIAL: "Razão social",
  NOME_OPERADOR: "Nome do operador",
  CODIGO_CLI: "Código do cliente",
  ASSINATURA: "Assinatura",
  CODIGO_ERP: "Código ERP",
  OBS_DIGITADA: "Observação da ligação",
};
export type Variable = string;
export function fieldLabel(key: string) {
  return fields[key as keyof typeof fields] || key;
}
export const samples: Variables = {
  CONTATO_MAIL: "Marina Costa",
  RAZAO_SOCIAL: "Solar Móveis",
  NOME_OPERADOR: "Camila Lopes",
  CODIGO_CLI: "1037",
  ASSINATURA: "Camila Lopes\nAtendimento",
  CODIGO_ERP: "421",
  OBS_DIGITADA: "Segue a proposta que combinamos na ligação.",
};
export const variablePattern = /\{([A-Z][A-Z0-9_]{0,49})\}/gi;
const attributeVariable = /<[^>]*\{[A-Z][A-Z0-9_]{0,49}\}[^>]*>/i;

export function variableIssue(html: string, subject: string) {
  if (attributeVariable.test(html))
    return "Use variáveis apenas no texto, fora de endereços de links e imagens.";
  if (variableKeys(html, subject).length > 32) return "Use até 32 variáveis diferentes por modelo.";
  return "";
}

export function variableKeys(html: string, subject = ""): Variable[] {
  return [
    ...new Set(
      Array.from(
        (subject + " " + html).matchAll(variablePattern),
        (m) => m[1].toUpperCase() as Variable,
      ),
    ),
  ];
}
export const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function personalize(text: string, values: Variables, html = true) {
  // Não envie dados pessoais em endereços de imagens ou links legados durante a prévia.
  if (html && attributeVariable.test(text)) return text;
  return text.replace(variablePattern, (placeholder, name: string) => {
    const value = values[name.toUpperCase()];
    return !value?.trim()
      ? placeholder
      : html
        ? escapeHtml(value).replace(/\r\n?|\n/g, "<br>")
        : value;
  });
}
export const missing = (keys: Variable[], values: Variables) =>
  keys.filter((key) => !values[key]?.trim());
export function pickVariables(keys: Variable[], values: Variables) {
  return Object.fromEntries(
    keys.filter((key) => values[key]?.trim()).map((key) => [key, values[key]]),
  );
}
export function blankTemplate(): EmailTemplate {
  return {
    id: 0,
    expected: "",
    description: "",
    subject: "",
    html: "",
    active: true,
    editable: false,
    locations: Object.keys(locations) as EmailLocation[],
    cc: [],
    bcc: [],
    attachments: [],
    sectorIds: [],
    profiles: [],
    editorIds: [],
    userIds: [],
    blockedIds: [],
    compatibilityWarning: false,
  };
}
export function duplicate(template: EmailTemplate): EmailTemplate {
  return {
    ...template,
    id: 0,
    expected: "",
    description: ("Cópia de " + template.description).slice(0, 50),
    sectorIds: [],
    profiles: [],
    editorIds: [],
    userIds: [],
    blockedIds: [],
    compatibilityWarning: false,
  };
}
export function changesFor(
  template: EmailTemplate,
  original: EmailTemplate | undefined,
  admin: boolean,
) {
  // O assunto é obrigatório na API. Preserve o HTML, as listas legadas e os anexos se não mudaram.
  const changes: TemplateChanges = { subject: template.subject };
  if (original?.html !== template.html) changes.html = template.html;
  if (!admin) return changes;
  const include = <Key extends keyof TemplateChanges>(key: Key) => {
    const value = template[key];
    const saved = original?.[key];
    if (value !== saved && JSON.stringify(value) !== JSON.stringify(saved)) {
      changes[key] = value;
    }
  };
  (
    [
      "description",
      "cc",
      "bcc",
      "editable",
      "active",
      "locations",
      "userIds",
      "blockedIds",
      "sectorIds",
      "profiles",
      "editorIds",
      "attachments",
    ] as const
  ).forEach(include);
  return changes;
}
export function access(template: EmailTemplate, person: TemplateCatalog["users"][number]) {
  const sector = person.sectorId !== null && template.sectorIds.includes(person.sectorId);
  const profile = template.profiles.includes(person.profile);
  const direct = template.userIds.includes(person.id);
  const blocked = template.blockedIds.includes(person.id);
  const eligible = person.active && Object.hasOwn(profiles, person.profile);
  const reason = !person.active
    ? "Usuário inativo"
    : !eligible
      ? "Perfil sem envio"
      : blocked
        ? "Bloqueio individual"
        : direct
          ? "Liberação individual"
          : sector && profile
            ? "Setor e perfil"
            : sector
              ? "Setor"
              : profile
                ? "Perfil"
                : "Sem acesso";
  return {
    direct,
    blocked,
    eligible,
    reason,
    granted: eligible && !blocked && (direct || sector || profile),
  };
}
export function toggle<T>(array: T[], value: T) {
  return array.includes(value) ? array.filter((item) => item !== value) : array.concat(value);
}
export const bytes = (item: Attachment) =>
  (item.content.length * 3) / 4 - (item.content.match(/=+$/)?.[0].length ?? 0);
export function validAttachments(items: Attachment[], files: Pick<File, "size">[]) {
  const sizes = [...items.map(bytes), ...files.map((file) => file.size)];
  return (
    sizes.length <= 5 &&
    sizes.every((size) => size <= 2_000_000 && size > 0) &&
    sizes.reduce((sum, size) => sum + size, 0) <= 4_000_000
  );
}
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export type RecipientChanges = { selected?: string; values?: Variables };
export function campaignRows(
  emails: string[],
  excluded: string[],
  sources: EmailRecipient[],
  overrides: Record<string, RecipientChanges>,
  keys: Variable[],
  defaults: Variables,
) {
  const omitted = new Set(excluded.map(normalizeEmail));
  return [...new Set(emails.map(normalizeEmail).filter(Boolean))].map((email) => {
    const contacts = sources.filter((person) => normalizeEmail(person.email) === email);
    const changes = overrides[email];
    const selected =
      contacts.length === 1
        ? contacts[0]
        : contacts.find((c) => c.key && c.key === changes?.selected);
    const variables = pickVariables(keys, {
      ...selected?.variables,
      ...changes?.values,
      ...defaults,
    });
    const conflict = contacts.length > 1 && !selected;
    const invalid = !validRecipientEmail(email);
    return {
      email,
      contacts,
      selected,
      conflict,
      variables,
      invalid,
      excluded: omitted.has(email),
      pending: invalid || conflict || !!missing(keys, variables).length,
    };
  });
}
export type CampaignRow = ReturnType<typeof campaignRows>[number];
