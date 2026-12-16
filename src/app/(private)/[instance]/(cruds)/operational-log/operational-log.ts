import axios from "axios";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import type { Customer } from "@/lib/sdk-local";

export const logSources = {
  CLIENTES: "Cadastro de cliente",
  CAMPANHAS_CLIENTES: "Vínculo em campanha",
  CAMPANHAS: "Campanha",
  UNIDADES: "Unidade",
} as const;

export const logOperations = {
  INSERT: "Inclusão",
  UPDATE: "Alteração",
  DELETE: "Exclusão",
} as const;

export type LogSource = keyof typeof logSources;
export type LogOperation = keyof typeof logOperations;
export type LogMode = "customer" | "campaign";
export type LogPeriod = "last-7-days" | "last-30-days" | "custom";
export type DateRange = { from: string; to: string };
export type CustomerSelection = { id: number; label: string; description?: string };
export type OperatorOption = { CODIGO: number; NOME: string };

export type LogFilters = DateRange & {
  period: LogPeriod;
  customer: CustomerSelection | null;
  operator: OperatorOption | null;
  source: LogSource | "";
  operation: LogOperation | "";
};

export type LogEvent = {
  CODIGOLOG: number;
  TABELA: string;
  OPERACAO: string;
  DATA_HORA: string;
  LOGIN: string | null;
  CODIGO_PK: number | null;
  CLIENTE_CODIGO: number | null;
  CLIENTE_NOME: string | null;
  OPERADOR: number | null;
  OPERADOR_NOME: string | null;
};

export type LogDetail = {
  CODIGO: number;
  CAMPO: string;
  OLD_VALOR: string | null;
  NEW_VALOR: string | null;
};

export type LogCursor = { at: string; id: number };
export type LogPage<Row, Cursor> = { data: Row[]; next: Cursor | null };

const baseUrl = (process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002").replace(/\/+$/, "");
const endpoint = baseUrl + "/api/operational-log";
const crmDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const dayInMilliseconds = 86_400_000;

const knownFields: Record<string, string> = {
  ATIVO: "Situação",
  BAIRRO: "Bairro",
  CEP: "CEP",
  CIDADE: "Cidade",
  CLIENTE: "Cliente",
  COD_ERP: "Código ERP",
  COMPLEMENTO: "Complemento",
  CPF_CNPJ: "CPF/CNPJ",
  DATACAD: "Data de cadastro",
  DT_AGENDAMENTO: "Data de agendamento",
  EMAIL: "E-mail",
  ENDERECO: "Endereço",
  FANTASIA: "Nome fantasia",
  NOME: "Nome",
  NUMERO: "Número",
  OPERADOR: "Operador",
  RAZAO: "Razão social",
  RESULTADO: "Resultado",
  TELEFONE: "Telefone",
  UF: "UF",
};

export function resolveLogPeriod(period: Exclude<LogPeriod, "custom">, now = new Date()): DateRange {
  const to = crmDay.format(now);
  const days = period === "last-7-days" ? 7 : 30;
  const from = new Date(Date.parse(to + "T00:00:00Z") - (days - 1) * dayInMilliseconds);
  return { from: from.toISOString().slice(0, 10), to };
}

export function defaultLogFilters(period: Exclude<LogPeriod, "custom"> = "last-7-days"): LogFilters {
  return {
    ...resolveLogPeriod(period),
    period,
    customer: null,
    operator: null,
    source: "",
    operation: "",
  };
}

function dateValue(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = new Date(value + "T00:00:00Z");
  const millis = date.getTime();
  return Number.isFinite(millis) && date.toISOString().slice(0, 10) === value ? millis : NaN;
}

export function validateLogPeriod({ from, to }: DateRange) {
  const first = dateValue(from);
  const last = dateValue(to);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) return "Informe um período válido.";
  if (last - first >= 90 * dayInMilliseconds) return "Selecione um período de até 90 dias.";
  return null;
}

export function formatLogDay(value: string) {
  return value.slice(0, 10).split("-").reverse().join("/");
}

export function formatLogTime(value: string) {
  return value.slice(11, 19);
}

export function fieldLabel(value: string) {
  return Object.hasOwn(knownFields, value) ? knownFields[value] : value;
}

export function operationLabel(value: string) {
  return Object.hasOwn(logOperations, value) ? logOperations[value as LogOperation] : value || "Operação não identificada";
}

export function sourceLabel(value: string) {
  return Object.hasOwn(logSources, value) ? logSources[value as LogSource] : value || "Origem não identificada";
}

export function sourcesForMode(mode: LogMode): LogSource[] {
  return mode === "customer" ? ["CLIENTES", "CAMPANHAS_CLIENTES"] : ["CAMPANHAS", "UNIDADES"];
}

export function operatorLabel(operator: OperatorOption) {
  return operator.NOME?.trim() || "Operador #" + operator.CODIGO;
}

export function eventOperator(event: LogEvent) {
  return event.OPERADOR_NOME?.trim() || event.LOGIN?.trim() ||
    (event.OPERADOR ? "Operador #" + event.OPERADOR : "Operador não identificado");
}

export function eventSubject(event: LogEvent, mode: LogMode) {
  if (mode === "customer") {
    return event.CLIENTE_NOME?.trim() ||
      (event.CLIENTE_CODIGO ? "Cliente #" + event.CLIENTE_CODIGO : "Cliente não identificado");
  }
  return event.CODIGO_PK ? sourceLabel(event.TABELA) + " #" + event.CODIGO_PK : sourceLabel(event.TABELA);
}

type CustomerLookup = Partial<Record<"CODIGO" | "COD_ERP" | "RAZAO" | "FANTASIA" | "CPF_CNPJ", string>>;

export function historicCustomer(term: string): CustomerSelection | null {
  if (!/^#?\d{1,10}$/.test(term)) return null;
  const id = Number(term.replace(/^#/, ""));
  return id > 0 && id <= 2_147_483_647
    ? { id, label: "Cliente #" + id, description: "Consultar histórico pelo código" }
    : null;
}

export function customerLookup(term: string): CustomerLookup[] {
  const historic = historicCustomer(term);
  const digits = term.replace(/\D/g, "");
  if (/^#/.test(term)) return historic ? [{ CODIGO: String(historic.id) }] : [];
  if (/^[\d./\s-]+$/.test(term) && (digits.length === 11 || digits.length === 14)) {
    return /^[0-9]+$/.test(term) ? [{ CPF_CNPJ: digits }, { COD_ERP: term }] : [{ CPF_CNPJ: digits }];
  }
  if (/^\d+$/.test(term)) {
    const matchers: CustomerLookup[] = historic ? [{ CODIGO: String(historic.id) }] : [];
    if (term.length >= 3) matchers.push({ COD_ERP: term });
    return matchers;
  }
  if (term.length < 2) return [];
  const matchers: CustomerLookup[] = [{ RAZAO: term }, { FANTASIA: term }];
  if (!/\s/.test(term)) matchers.push({ COD_ERP: term });
  return matchers;
}

export async function searchLogCustomers(context: CrmRequestContext, term: string, signal: AbortSignal) {
  const results = await Promise.all(customerLookup(term).map(async (match) => {
    const { data } = await axios.get<{ data: Customer[] }>(baseUrl + "/api/customers", {
      ...crmMutationConfig(context),
      signal,
      params: { ...match, page: "1", perPage: "8" },
    });
    return data.data;
  }));
  const exactId = historicCustomer(term)?.id;
  const options = new Map<number, CustomerSelection>();
  for (const customer of results.flat()) {
    if (!Number.isSafeInteger(customer.CODIGO) || customer.CODIGO <= 0 || options.has(customer.CODIGO)) continue;
    const legal = customer.RAZAO?.trim();
    const trade = customer.FANTASIA?.trim();
    const label = legal || trade || "Cliente #" + customer.CODIGO;
    const description = [
      trade && trade !== label ? trade : null,
      "Código " + customer.CODIGO,
      customer.COD_ERP ? "ERP " + customer.COD_ERP : null,
    ].filter(Boolean).join(" · ");
    options.set(customer.CODIGO, { id: customer.CODIGO, label, description });
  }
  const exact = exactId === undefined ? undefined : options.get(exactId);
  if (exact) options.delete(exact.id);
  return (exact ? [exact, ...options.values()] : [...options.values()]).slice(0, 12);
}

export async function fetchLogTimeline(
  context: CrmRequestContext,
  mode: LogMode,
  filters: LogFilters,
  signal: AbortSignal,
  cursor: LogCursor | null,
) {
  const { data } = await axios.get<LogPage<LogEvent, LogCursor>>(endpoint, {
    ...crmMutationConfig(context),
    signal,
    params: {
      view: "timeline",
      mode,
      from: filters.from,
      to: filters.to,
      customerId: mode === "customer" ? filters.customer?.id : undefined,
      operatorId: filters.operator?.CODIGO,
      operation: filters.operation || undefined,
      source: filters.source || undefined,
      afterAt: cursor?.at,
      afterId: cursor?.id,
    },
  });
  return data;
}

export async function fetchLogDetails(
  context: CrmRequestContext,
  id: number,
  signal: AbortSignal,
  cursor: number | null,
) {
  const { data } = await axios.get<LogPage<LogDetail, number>>(endpoint + "/" + id + "/details", {
    ...crmMutationConfig(context),
    signal,
    params: { view: "timeline", after: cursor ?? undefined },
  });
  return data;
}

export async function fetchLogOperators(context: CrmRequestContext, signal: AbortSignal) {
  const { data } = await axios.get<{ data: OperatorOption[] }>(baseUrl + "/api/customers/operators", {
    ...crmMutationConfig(context),
    signal,
  });
  return data.data.filter((row) => row.CODIGO > 0);
}
