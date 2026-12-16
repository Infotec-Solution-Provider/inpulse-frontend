import type { TelephonyDateRange, TelephonyLookupOption } from "../telephony/types";

export type MissingField = "segment" | "state" | "city" | "origin" | "operator" | "unit" | "result" | "erp";
export type LookupKind = "customers" | "erpCodes" | "segments" | "states" | "cities" | "origins" | "operators" | "units" | "results" | "campaigns";
type ExceptionMode = "all" | "include" | "exclude";
type LookupField = {
  kind: LookupKind;
  label: string;
  query: string;
  numeric?: boolean;
  missing?: MissingField;
  missingLabel?: string;
};

export const lookupFields: LookupField[] = [
  { kind: "customers", label: "Cliente", query: "customerIds", numeric: true },
  { kind: "erpCodes", label: "Código ERP", query: "erpCodes", missing: "erp", missingLabel: "Sem código ERP informado" },
  { kind: "segments", label: "Segmento", query: "segmentIds", numeric: true, missing: "segment", missingLabel: "Sem segmento informado" },
  { kind: "states", label: "UF", query: "states", missing: "state", missingLabel: "Sem UF informada" },
  { kind: "cities", label: "Cidade", query: "cities", missing: "city", missingLabel: "Sem cidade informada" },
  { kind: "origins", label: "Origem", query: "originIds", numeric: true, missing: "origin", missingLabel: "Sem origem informada" },
  { kind: "operators", label: "Operador", query: "operatorIds", numeric: true, missing: "operator", missingLabel: "Sem operador informado" },
  { kind: "units", label: "Unidade", query: "unitIds", numeric: true, missing: "unit", missingLabel: "Sem unidade informada" },
  { kind: "results", label: "Resultado", query: "resultIds", numeric: true, missing: "result", missingLabel: "Sem resultado concluído" },
  { kind: "campaigns", label: "Campanha", query: "campaignIds", numeric: true },
];

export const statuses = {
  registrationStatus: { label: "Situação cadastral", options: { all: "Todas", active: "Ativos", inactive: "Inativos" } },
  operatorStatus: { label: "Situação do operador", options: { all: "Todos", active: "Ativos", inactive: "Inativos", representative: "Representantes" } },
  commercialStatus: { label: "Situação comercial", options: { all: "Todas", active: "Ativos", recentInactive: "Inativos recentes", oldInactive: "Inativos antigos", prospect: "Prospects" } },
};
export type StatusField = keyof typeof statuses;
export const statusFields = Object.keys(statuses) as StatusField[];

export const exceptions = {
  state: "Exceção por UF",
  city: "Exceção por cidade",
  erp: "Exceção por ERP",
  segment: "Exceção por segmento",
};
export type ExceptionField = keyof typeof exceptions;
export const exceptionFields = Object.keys(exceptions) as ExceptionField[];
export const exceptionOptions: Record<ExceptionMode, string> = { all: "Todas", include: "Somente com exceção", exclude: "Somente sem exceção" };

export const dates = {
  lastPurchase: "Última compra cadastrada",
  lastResult: "Último resultado",
  scheduled: "Agenda",
};
export type DateField = keyof typeof dates;
export const dateFields = Object.keys(dates) as DateField[];

export const money = { potential: "Potencial de compra", balance: "Saldo disponível" };
export type MoneyField = keyof typeof money;
export const moneyFields = Object.keys(money) as MoneyField[];
export type MoneyRange = { min: string; max: string };

export interface CrmDraft {
  customerName: string;
  lookups: Partial<Record<LookupKind, TelephonyLookupOption[]>>;
  missing: MissingField[];
  statuses: Partial<Record<StatusField, string>>;
  exceptions: Partial<Record<ExceptionField, ExceptionMode>>;
  dates: Partial<Record<DateField, TelephonyDateRange>>;
  money: Partial<Record<MoneyField, MoneyRange>>;
}

export const emptyDateRange: TelephonyDateRange = { from: null, to: null };
export const emptyMoneyRange: MoneyRange = { min: "", max: "" };

export function emptyCrmDraft(): CrmDraft {
  return { customerName: "", lookups: {}, missing: [], statuses: {}, exceptions: {}, dates: {}, money: {} };
}

export interface RepurchaseDraft {
  customer?: TelephonyLookupOption;
  erpCode: string;
  customerName: string;
  scheduled: TelephonyDateRange;
}

export function emptyRepurchaseDraft(): RepurchaseDraft {
  return { erpCode: "", customerName: "", scheduled: emptyDateRange };
}

export type RepurchaseView = "overdue" | "upcoming";
export type RepurchaseWindow = 7 | 15 | 30;

export function toCrmFilters(draft: CrmDraft) {
  const fields: Record<string, unknown> = {};
  if (draft.customerName.trim()) fields.customerName = draft.customerName.trim();
  for (const field of lookupFields) {
    const selection = draft.lookups[field.kind];
    if (selection?.length && (!field.missing || !draft.missing.includes(field.missing))) {
      fields[field.query] = selection.map(({ id }) => field.numeric ? Number(id) : id);
    }
  }
  if (draft.missing.length) fields.missing = draft.missing;
  for (const key of statusFields) {
    const status = draft.statuses[key];
    if (status && status !== "all") fields[key] = status;
  }
  const selectedExceptions = Object.fromEntries(
    exceptionFields.filter((key) => draft.exceptions[key] && draft.exceptions[key] !== "all")
      .map((key) => [key, draft.exceptions[key]]),
  );
  if (Object.keys(selectedExceptions).length) fields.exceptions = selectedExceptions;
  for (const key of dateFields) {
    Object.assign(fields, civilRange(dates[key], key, draft.dates[key] ?? emptyDateRange));
  }
  for (const key of moneyFields) {
    const range = draft.money[key];
    if (!range) continue;
    const min = decimal(range.min, money[key]);
    const max = decimal(range.max, money[key]);
    if (min !== undefined && max !== undefined && min > max) {
      throw new Error(`${money[key]}: o valor inicial deve ser menor ou igual ao final.`);
    }
    if (min !== undefined) fields[`${key}Min`] = min;
    if (max !== undefined) fields[`${key}Max`] = max;
  }
  return fields;
}

export function toRepurchaseFilters(draft: RepurchaseDraft, view: RepurchaseView, windowDays: RepurchaseWindow) {
  return {
    view,
    ...(view === "upcoming" && { windowDays }),
    ...(draft.customer && { customerId: Number(draft.customer.id) }),
    ...(draft.erpCode.trim() && { erpCode: draft.erpCode.trim() }),
    ...(draft.customerName.trim() && { customerName: draft.customerName.trim() }),
    ...civilRange("Agenda", "scheduled", draft.scheduled),
  };
}

function civilRange(label: string, prefix: string, { from, to }: TelephonyDateRange) {
  if (from && to && from > to) throw new Error(`${label}: a data inicial deve ser menor ou igual à final.`);
  return { ...(from && { [`${prefix}From`]: from }), ...(to && { [`${prefix}To`]: to }) };
}

function decimal(value: string, label: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^-?\d+(?:[.,]\d{1,2})?$/.test(trimmed)) {
    throw new Error(`${label}: informe um valor com até duas casas decimais.`);
  }
  const result = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(result)) throw new Error(`${label}: informe um valor válido.`);
  return result;
}

export function formatCrmDate(value: string | null) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/);
  if (!match) return "—";
  const [, year, month, day, time] = match;
  return `${day}/${month}/${year}${time ? ` às ${time}` : ""}`;
}
