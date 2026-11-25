export const CUSTOMER_COLUMNS = {
  RAZAO: "Cliente",
  CODIGO: "Código",
  FANTASIA: "Nome fantasia",
  ATIVO: "Situação",
  PESSOA: "Tipo de pessoa",
  CPF_CNPJ: "CPF/CNPJ",
  CIDADE: "Cidade",
  ESTADO: "UF",
  COD_ERP: "Código ERP",
  DATACAD: "Data de cadastro",
} as const;

export const CONTACT_COLUMNS = {
  contactName: "Contato",
  firstInboundAt: "Primeira mensagem recebida",
  firstChannelName: "Canal de entrada",
  customerId: "Cliente vinculado",
  firstResponderName: "Quem respondeu primeiro",
  firstReplyAt: "Horário da primeira resposta",
  firstReplySeconds: "Tempo até a primeira resposta",
  ownerName: "Responsável atual ou último",
  sectorName: "Setor atual ou último",
  status: "Situação da conversa",
} as const;

export type CustomerColumn = keyof typeof CUSTOMER_COLUMNS;
export type ContactColumn = keyof typeof CONTACT_COLUMNS;
export type View = "customers" | "new-contacts";
export type Sort = { field: string; direction: "asc" | "desc" };

export const DEFAULT_CUSTOMER_COLUMNS: CustomerColumn[] = [
  "RAZAO", "CODIGO", "ATIVO", "CIDADE", "COD_ERP",
];

export const DEFAULT_CONTACT_COLUMNS: ContactColumn[] = [
  "contactName", "firstInboundAt", "firstChannelName", "customerId", "firstResponderName",
  "firstReplySeconds", "ownerName", "status",
];

export const CONTACT_STATUSES = {
  open: "Aberta",
  finished: "Encerrada",
  no_chat: "Sem conversa",
} as const;

export const PILOT_OWNERS = [
  { id: 12, label: "Valéria" },
  { id: 11, label: "Simone" },
] as const;

type ContactStatus = keyof typeof CONTACT_STATUSES;
type RelativePeriod = "current-month" | "last-30-days";

export interface ContactFilters {
  from: string;
  to: string;
  firstChannelIds?: number[];
  sectorIds?: number[];
  ownerIds?: number[];
  ownership?: "assigned" | "unassigned";
  status?: ContactStatus;
  linked?: boolean;
  firstResponderIds?: number[];
}

export interface ContactRow {
  contactId: number;
  contactName: string | null;
  customerId: number | null;
  firstInboundAt: string;
  firstChannelId: number | null;
  firstChannelName: string | null;
  firstResponderId: number | null;
  firstResponderName: string | null;
  firstReplyAt: string | null;
  firstReplyStatus: "identified" | "unidentified" | "none";
  firstReplySeconds: number | null;
  latestChatId: number | null;
  ownerId: number | null;
  ownerName: string | null;
  sectorId: number | null;
  sectorName: string | null;
  status: ContactStatus;
}

export interface ContactResult {
  rows: ContactRow[];
  total: number;
  byOwner: { ownerId: number | null; ownerName: string | null; count: number }[];
  queriedAt: string;
  page: number;
  pageSize: number;
}

export interface ViewDefinition {
  view: View;
  filters: Record<string, unknown>;
  columns: string[];
  sort?: Sort;
}

export interface NamedView extends ViewDefinition {
  name: string;
}

export interface SavedView extends NamedView {
  id: string;
}

const dateKey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const brazilDateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export function resolvePeriod(period: RelativePeriod, now = new Date()): Pick<ContactFilters, "from" | "to"> {
  const to = dateKey.format(now);
  if (period === "current-month") return { from: to.slice(0, 8) + "01", to };
  const first = new Date(to + "T00:00:00Z");
  first.setUTCDate(first.getUTCDate() - 29);
  return { from: first.toISOString().slice(0, 10), to };
}

export function validatePeriod({ from, to }: Pick<ContactFilters, "from" | "to">): string | undefined {
  const start = Date.parse(from + "T00:00:00Z");
  const end = Date.parse(to + "T00:00:00Z");
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end)
    return "Informe um período válido.";
  if ((end - start) / 86_400_000 >= 90)
    return "Selecione um período de até 90 dias.";
}

export function formatReportDate(value: string | null) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? brazilDateTime.format(date) : "—";
}

export function formatRegistrationDate(value: string | null) {
  const parts = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!parts || parts[1] === "0000" || parts[2] === "00" || parts[3] === "00") return "—";
  return [parts[3], parts[2], parts[1]].join("/");
}

export function formatReplyTime(seconds: number | null) {
  if (seconds === null) return "—";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return `${seconds}s`;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60} min`;
}

export function validColumns<K extends string>(
  columns: string[],
  labels: Record<K, string>,
  defaults: K[],
): K[] {
  const valid = [...new Set(columns)].filter((column): column is K => Object.hasOwn(labels, column));
  return valid.length ? valid : defaults;
}

export function ownerSummary(groups: ContactResult["byOwner"]) {
  const shown = PILOT_OWNERS.map(({ id, label }) => ({
    label,
    count: groups.find(({ ownerId }) => ownerId === id)?.count ?? 0,
  }));
  const others = groups.reduce(
    (total, group) => group.ownerId !== null && !PILOT_OWNERS.some(({ id }) => id === group.ownerId)
      ? total + group.count : total,
    0,
  );
  return [
    ...shown,
    { label: "Outros responsáveis", count: others },
    { label: "Sem responsável", count: groups.find(({ ownerId }) => ownerId === null)?.count ?? 0 },
  ];
}
