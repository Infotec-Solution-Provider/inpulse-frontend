import axios from "axios";
import type {
  Appointment,
  Assignment,
  HistoryItem,
  HistoryRow,
  HistoryScope,
  Person,
  Rule,
  Transfer,
  Write,
} from "@/lib/sdk-local/schedule-transfers";

export const MAX_SELECTED = 100;
export function customerFilter(customers: { id: number }[]) {
  return customers.length ? { customerIds: customers.map(({ id }) => id) } : {};
}

export function customerBreakdown(rows: { customerId: number }[], customers: { id: number }[]) {
  const ids = new Set(customers.map(({ id }) => id));
  const outside = ids.size ? rows.filter((row) => !ids.has(row.customerId)).length : 0;
  return { inside: rows.length - outside, outside };
}

// A data é comum a todo o lote. Destino, cliente e programação pertencem ao mesmo item.
export function itemMatches(transfer: Transfer, scope: HistoryScope, customers: { id: number }[]) {
  const ids = new Set(customers.map(({ id }) => id));
  const scheduled = new Set(transfer.scheduledIds);
  return (row: HistoryItem) =>
    (!scope.operatorId ||
      scope.operatorId === transfer.sourceId ||
      scope.operatorId === row.destinationId) &&
    (!scope.scheduled || scheduled.has(row.id)) &&
    (!ids.size || ids.has(row.customerId));
}

export function deadlineImpact(rows: HistoryRow[]) {
  let total = 0,
    inside = 0;
  for (const row of rows) {
    const ids = new Set(row.scheduledIds);
    const matching = new Set(row.matchingScheduledIds);
    if (
      !row.returnAt ||
      !ids.size ||
      ids.size !== row.scheduledCount ||
      !row.matchingScheduledIds ||
      [...matching].some((id) => !ids.has(id))
    )
      return null;
    total += ids.size;
    inside += matching.size;
  }
  return { total, inside, outside: total - inside };
}
export const publicName = "Agenda Pública";
export const rules: Record<Rule, string> = {
  preserve: "Preservar a carteira e os demais agendamentos",
  company: "Seguir a fidelização da empresa",
};
export const statuses: Record<HistoryItem["status"], string> = {
  pending: "Pendente",
  rescheduled: "Remarcado",
  completed: "Concluído",
  moved: "Repassado",
  returned: "Devolvido",
  busy: "Em atendimento",
  review: "Revisão necessária",
};

export function failure(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const response = axios.isAxiosError(cause) ? cause.response : undefined;
  const message = response?.data?.message;
  const outcome = String(response?.data?.outcome ?? "").toUpperCase();
  return {
    missingReceipt:
      response?.status === 404 &&
      response.data?.code === "CRM_SCHEDULE_TRANSFER_NOT_FOUND" &&
      outcome !== "UNKNOWN",
    message:
      typeof message === "string" && message.trim()
        ? message
        : "Não foi possível concluir a solicitação. Tente novamente.",
    notCommitted:
      outcome === "NOT_COMMITTED" ||
      (outcome !== "UNKNOWN" && !!response && response.status >= 400 && response.status < 500),
  };
}
// Datas civis do CRM. Não fazer conversão pelo fuso horário do navegador.
export function dateText(value: string | null, withYear = true) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!day || !month) return "Data indisponível";
  const time = value.slice(11, 16);
  return day + "/" + month + (withYear ? "/" + year : "") + (time ? " às " + time : "");
}
export function toStamp(value: string) {
  return value.length === 16 ? value.replace("T", " ") + ":00" : "";
}
export function name(value: string | null | undefined) {
  return value?.trim() || "Nome indisponível";
}
export function operatorLabel(value: Person) {
  return name(value.name);
}
export function owner(row: Appointment) {
  return row.ownerId ? name(row.ownerName) : "Sem responsável";
}
export function label(row: { customerName: string; scheduledAt: string }) {
  return name(row.customerName) + " em " + dateText(row.scheduledAt);
}
export function assignmentName(item: Assignment) {
  return item.destinationId === 0
    ? publicName
    : item.destinationId === null
      ? "Sem destino"
      : name(item.destinationName);
}
export function isReady(item: Assignment) {
  return !item.reason && item.destinationId !== null;
}
export function eligibleForReturn(item: HistoryItem) {
  return item.status === "pending" || item.status === "rescheduled" || item.status === "review";
}
export function scheduledCount(transfer: Transfer, items: HistoryItem[]) {
  return (
    transfer.scheduledCount ??
    items.filter(
      (row) =>
        row.status === "pending" ||
        row.status === "busy" ||
        (row.status === "rescheduled" && transfer.includeRescheduled),
    ).length
  );
}
export function canAdjust(transfer: Transfer) {
  return !!transfer.returnAt && (transfer.scheduledCount ?? transfer.pending) > 0;
}
export function selectRows<T extends { id: number }>(selected: T[], page: T[], checked: boolean) {
  const ids = new Set(page.map((row) => row.id));
  const next = selected.filter((row) => !ids.has(row.id));
  if (!checked) return next;
  return next.length + page.length > MAX_SELECTED ? selected : [...next, ...page];
}
export function pageSelection(selected: { id: number }[], page: { id: number }[]) {
  const ids = new Set(selected.map((row) => row.id));
  const here = page.filter((row) => ids.has(row.id)).length;
  const elsewhere = selected.length - here;
  return {
    all: !!here && here === page.length,
    some: !!here && here < page.length,
    elsewhere,
    overLimit: elsewhere + page.length > MAX_SELECTED,
  };
}
export type Pending = Pick<Write, "action" | "operationId">;
export function getPending(key: string): Pending | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "null");
    return saved &&
      typeof saved.operationId === "string" &&
      ["confirm", "adjust", "return"].includes(saved.action)
      ? saved
      : null;
  } catch {
    return null;
  }
}
