import type { CrmCatalogName } from "./sdk-local/types/crm-catalogs.types";

export type CatalogRecord = Record<string, string | number | null>;
export type CatalogDraft = Record<string, string>;
export interface CatalogField {
  key: string;
  label: string;
  kind?: "integer" | "unit" | "enum" | "time" | "decimal";
  options?: { value: string; label: string }[];
  minimum?: number;
  readOnly?: boolean;
  maxLength?: number;
  required?: boolean;
  help?: string;
  group?: string;
  advanced?: boolean;
}
export interface CatalogDefinition {
  title: string;
  singular: string;
  description: string;
  identity: string;
  identityKind?: "text";
  identityMaxLength?: number;
  identityPattern?: string;
  deleteUnavailable?: string;
  expectedIncludesIdentity?: boolean;
  sortable?: boolean;
  autoId?: boolean;
  fields: CatalogField[];
}
const description = (maxLength: number): CatalogField => ({
  key: "DESCRICAO",
  label: "Descrição",
  maxLength,
  required: true,
});
const name = (maxLength: number): CatalogField => ({
  key: "NOME",
  label: "Nome",
  maxLength,
  required: true,
});
const order = (key: string, label: string): CatalogField => ({
  key,
  label,
  kind: "integer",
  group: "Opções avançadas",
  advanced: true,
  help: "Vazio preserva o padrão na criação e grava sem valor na edição.",
});

export const CRM_CATALOGS: Record<CrmCatalogName, CatalogDefinition> = {
  "phone-areas": {
    title: "Áreas telefônicas e DDD",
    singular: "DDD",
    description: "Mantenha a descrição dos DDDs e consulte as cidades na BrasilAPI. O código preserva a identidade e os vínculos existentes.",
    identity: "CODIGO", identityKind: "text", identityMaxLength: 2, identityPattern: "^[1-9]\\d$",
    deleteUnavailable: "Exclusão indisponível até validar os vínculos telefônicos do tenant.",
    fields: [description(20)],
  },
  "customer-groups": {
    title: "Grupos de clientes",
    singular: "grupo",
    description: "Organize os grupos usados no cadastro de clientes.",
    identity: "CODIGO",
    fields: [description(35)],
  },
  positions: {
    title: "Cargos dos contatos",
    singular: "cargo",
    description: "Mantenha os cargos associados aos contatos de cada cliente.",
    identity: "CODIGO",
    fields: [description(50)],
  },
  origins: {
    title: "Origens de clientes",
    singular: "origem",
    description: "Mantenha as origens utilizadas no cadastro e nos relatórios de clientes.",
    identity: "CODIGO",
    fields: [description(35)],
  },
  brands: {
    title: "Marcas",
    singular: "marca",
    description: "Cadastre as marcas e sua unidade de atendimento.",
    identity: "CODIGO",
    autoId: true,
    fields: [
      description(60),
      { key: "COD_ERPMARCA", label: "Código da marca no ERP", maxLength: 20 },
      { key: "UNIDADE", label: "Unidade", kind: "unit", required: true },
    ],
  },
  medias: {
    title: "Mídias CRM",
    singular: "mídia",
    description: "Mantenha as mídias associadas à origem dos clientes.",
    identity: "CODIGO",
    fields: [
      name(35),
      order("PRIORIDADE", "Prioridade"),
      { key: "COD_UNIDADE", label: "Unidade", kind: "unit" },
    ],
  },
  cities: {
    title: "Cidades CRM",
    singular: "cidade",
    description: "Administre o catálogo e os campos de ordenação das cidades do CRM.",
    identity: "CODIGO",
    fields: [
      name(40),
      { ...order("ORDEM", "Posição no estado"), readOnly: true },
      { ...order("ORDEMESTADO", "Posição do estado"), readOnly: true },
      { ...order("ORDEMCIDADE", "Posição nacional"), readOnly: true },
      {
        key: "UF",
        label: "Estado",
        maxLength: 50,
        help: "Selecione um estado cadastrado. Referências históricas são preservadas.",
      },
    ],
  },
  states: {
    title: "Estados CRM",
    singular: "estado",
    description: "Cadastre sigla, descrição e diferença de horário em relação ao relógio do CRM.",
    identity: "UF",
    fields: [
      { ...name(35), label: "Descrição" },
      { ...order("ORDEM", "Posição"), readOnly: true },
      {
        key: "FUSOHORARIO",
        label: "Fuso horário CRM",
        kind: "integer",
        help: "Diferença em horas inteiras. Use -1 para uma hora atrás do CRM, 0 para o mesmo horário ou 1 para uma hora à frente.",
      },
    ],
  },
};

export function isCrmCatalog(value: string): value is CrmCatalogName {
  return Object.hasOwn(CRM_CATALOGS, value);
}
export function catalogDraft(catalog: CrmCatalogName, record?: CatalogRecord): CatalogDraft {
  return catalogDefinitionDraft(CRM_CATALOGS[catalog], record);
}
export function catalogDefinitionDraft(
  definition: CatalogDefinition,
  record?: CatalogRecord,
): CatalogDraft {
  return Object.fromEntries(
    [definition.identity, ...definition.fields.map((field) => field.key)].map((key) => [
      key,
      record?.[key]?.toString() ?? "",
    ]),
  );
}
export function catalogExpected(catalog: CrmCatalogName, record: CatalogRecord): CatalogRecord {
  return catalogDefinitionExpected(CRM_CATALOGS[catalog], record);
}
export function catalogDefinitionExpected(
  definition: CatalogDefinition,
  record: CatalogRecord,
): CatalogRecord {
  return Object.fromEntries(
    [
      ...(definition.expectedIncludesIdentity ? [{ key: definition.identity }] : []),
      ...definition.fields.filter((field) => !field.readOnly),
    ].map((field) => [field.key, record[field.key]]),
  );
}
export function validateCatalogDraft(
  catalog: CrmCatalogName,
  draft: CatalogDraft,
  original?: CatalogRecord,
) {
  return validateCatalogDefinition(CRM_CATALOGS[catalog], draft, original);
}
export function validateCatalogDefinition(
  definition: CatalogDefinition,
  draft: CatalogDraft,
  original?: CatalogRecord,
) {
  const errors: Record<string, string> = {};
  const changes: CatalogRecord = {};
  const compatible = (value: string) =>
    Array.from(value).every(
      (char) =>
        char.charCodeAt(0) >= 32 &&
        char.charCodeAt(0) <= 255 &&
        char.charCodeAt(0) !== 127 &&
        !(char.charCodeAt(0) >= 128 && char.charCodeAt(0) < 160),
    );
  const integer = (value: string) =>
    /^-?\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) >= -2147483648 &&
    Number(value) <= 2147483647;
  if (!original && !definition.autoId) {
    const value = (draft[definition.identity] ?? "").trim();
    if (definition.identityKind === "text") {
      if (!value || value.length > (definition.identityMaxLength ?? 50) || !compatible(value))
        errors[definition.identity] =
          `Informe um código com até ${definition.identityMaxLength ?? 50} caracteres compatíveis com o CRM.`;
      changes[definition.identity] = value;
      if (definition.identityPattern && !new RegExp(definition.identityPattern).test(value)) errors[definition.identity] = "Informe um DDD de dois dígitos, sem zero ou prefixo.";
    } else if (definition.identity === "UF") {
      if (!/^[A-Z]{2}$/.test(value)) errors.UF = "Informe uma sigla com duas letras maiúsculas.";
      changes.UF = value;
    } else {
      if (!integer(value) || Number(value) <= 0)
        errors.CODIGO = "Informe um código inteiro positivo até 2147483647.";
      changes.CODIGO = Number(value);
    }
  }
  for (const field of definition.fields) {
    if (field.readOnly) continue;
    const raw = draft[field.key] ?? "";
    // Preserve untouched historical NULL, whitespace and charset bytes in expected snapshots.
    if (original && raw === (original[field.key]?.toString() ?? "")) continue;
    const value = raw.trim();
    if (field.kind === "integer" || field.kind === "unit") {
      if (value && (!integer(value) || (field.kind === "unit" && Number(value) <= 0)))
        errors[field.key] =
          field.kind === "unit"
            ? "Selecione uma unidade cadastrada."
            : "Informe um número inteiro entre -2147483648 e 2147483647.";
      if (!value && field.required) errors[field.key] = "Selecione uma unidade cadastrada.";
      if (value && field.minimum !== undefined && Number(value) < field.minimum)
        errors[field.key] = `Informe um inteiro a partir de ${field.minimum}.`;
      if (value && field.key === "FUSOHORARIO" && Math.abs(Number(value)) > 23)
        errors[field.key] = "Informe a diferença de horário em horas, de -23 a 23.";
      if (value) changes[field.key] = Number(value);
      else if (original) {
        if (field.key === "FUSOHORARIO")
          errors[field.key] = "Informe o valor numérico de fuso do CRM.";
        else changes[field.key] = null;
      }
    } else if (field.kind === "enum" || field.kind === "time" || field.kind === "decimal") {
      if (!value && field.required) errors[field.key] = "Informe um valor.";
      if (
        value &&
        field.kind === "enum" &&
        !field.options?.some((option) => option.value === value)
      )
        errors[field.key] = "Selecione uma opção válida.";
      if (value && field.kind === "time" && !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value))
        errors[field.key] = "Informe o horário no formato HH:mm:ss.";
      const normalized = field.kind === "decimal" ? value.replace(",", ".") : value;
      if (
        normalized &&
        field.kind === "decimal" &&
        !/^-?(?:0|[1-9]\d?)(?:\.\d{1,2})?$/.test(normalized)
      )
        errors[field.key] = "Informe um decimal entre -99,99 e 99,99, com até duas casas.";
      if (normalized) changes[field.key] = normalized;
      else if (original) changes[field.key] = null;
    } else {
      if (
        (!value && field.required) ||
        (field.maxLength && Array.from(value).length > field.maxLength) ||
        !compatible(value)
      )
        errors[field.key] =
          `Informe ${field.required ? "um texto" : "texto"} com até ${field.maxLength} caracteres compatíveis com o CRM.`;
      if (
        definition === CRM_CATALOGS.cities &&
        field.key === "UF" &&
        value &&
        !/^[A-Z]{2}$/.test(value)
      )
        errors.UF = "Selecione um estado cadastrado.";
      if (value || field.required) changes[field.key] = value;
      else if (original || field.key === "COD_ERPMARCA" || field.key === "UF")
        changes[field.key] = null;
    }
  }
  return {
    errors,
    changes,
    valid: Object.keys(errors).length === 0,
    hasChanges: Object.keys(changes).length > 0,
  };
}
