import axios from "axios";
import type { RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import { callWindowReason } from "@/lib/components/schedule-picker/window";

export type BatchDestination = { kind: "current" | "public" } | { kind: "operator"; operatorId: number };
export type BatchPriority = "normal" | "supervisor";
export type IndividualSchedule = { id: number; customer: string; operator: string | null; at: string | null };
export type TemporaryValidity = { expiresOn: string; priority: BatchPriority };
export const batchLimit = 100;
export type BatchSelection = { scheduledAt: string } & (
  { customerIds: number[]; destination: BatchDestination } |
  { scheduleIds: number[]; destination: BatchDestination; temporary: TemporaryValidity } |
  { scheduleIds: number[]; destination: BatchDestination; resolveReview: true } |
  { scheduleIds: number[]; destination?: BatchDestination; priority?: BatchPriority }
);
export type TemporaryReviews = {
  items: { scheduleId: number; customerName: string; reason: string }[];
  next: number | null;
};
export type BatchConfirmation = BatchSelection & { operationId: string; version: string; repurchase?: RepurchaseConfirmation };
export type BatchOptions = {
  enabled: boolean;
  publicAvailable: boolean;
  temporaryEnabled?: boolean;
  temporaryReview?: boolean;
  rescheduleAvailable?: boolean;
};
export type BatchItem = {
  customerId: number | null;
  scheduleId?: number;
  original?: { operator: string; scheduledAt: string | null; agenda: number | null; order: number | null } | null;
  name: string;
  campaign: string | null;
  destination: string | null;
  localAt: string | null;
  fallbackCount?: number;
  repurchase?: { dueDate: string; daysOverdue: number; basis: "history" | "registration" };
  reason: string | null;
};
export type BatchPreview = { items: BatchItem[]; operationId: string; version: string | null };
export type BatchReceipt =
  | { status: "not_confirmed"; operationId: string }
  | { status: "applied"; operationId: string; items: { customerId: number; scheduleId: number }[];
      validity?: { scheduleId: number; status: string; reason: string | null; expiresOn: string }[] };

const reasons: Record<string, string> = {
  REPURCHASE_BLOCKED: "Data fora do período de recompra do cliente.",
  FORBIDDEN: "Cliente indisponível para este acesso.",
  SCHEDULE_INVALID_ORIGINAL: "A data original precisa ser corrigida antes do reagendamento temporário.",
  SCHEDULE_BUSY: "A ligação foi concluída, reservada ou está em atendimento.",
  SCHEDULE_VALIDITY: "A ligação já tem validade ou mudou de situação.",
  SAME_DATE: "A ligação já tem esse horário, operador e prioridade.",
  INACTIVE: "Cliente inativo.",
  PENDING: "Já existe uma ligação pendente ou reservada.",
  CAMPAIGN: "Cliente sem campanha disponível.",
  CAMPAIGN_PAUSED: "Campanha pausada.",
  NO_PHONE: "Telefone principal indisponível para a fila.",
  OPERATOR: "Operador indisponível.",
  PUBLIC_UNAVAILABLE: "Agenda pública indisponível.",
  PUBLIC_PAUSED: "Agenda pública pausada nesta campanha.",
  NO_PUBLIC_OPERATOR: "Nenhum operador elegível na agenda pública.",
  MISSING_TIME_ZONE: "Fuso horário do cliente indisponível.",
  MISSING_SHIFT: "Operador sem turno configurado.",
  PAST: "Horário anterior ao relógio do CRM.",
  DAY_LIMIT: "Data além do prazo de agendamento.",
  HOLIDAY: "Agendamento bloqueado no feriado.",
  WEEKEND: "Agendamento bloqueado no fim de semana.",
  OCCUPIED: callWindowReason("OCCUPIED"),
  DAILY_LIMIT: "Limite diário do operador atingido.",
  CUSTOMER_HOURS: "Horário fora da janela local do cliente.",
  OPERATOR_HOURS: "Horário fora do turno do operador.",
};

export const batchReason = (reason: string) => reasons[reason] || "Agendamento indisponível.";

export function batchErrorCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  return axios.isAxiosError<{ code?: string }>(cause) ? cause.response?.data?.code : undefined;
}

export function formatBatchDate(value: string) {
  const [date, time] = value.replace(" ", "T").split("T");
  return `${date?.split("-").reverse().join("/")} às ${time?.slice(0, 5)}`;
}

export function storedBatch(key: string): BatchConfirmation | null {
  try {
    const text = window.sessionStorage.getItem(key);
    if (!text) return null;
    const value = JSON.parse(text) as BatchConfirmation;
    return typeof value.operationId === "string" && typeof value.version === "string" &&
      typeof value.scheduledAt === "string" &&
      ("customerIds" in value ? Array.isArray(value.customerIds) && value.destination : Array.isArray(value.scheduleIds)) ? value : null;
  } catch {
    return null;
  }
}

export function storeBatch(key: string, confirmation: BatchConfirmation | null) {
  try {
    if (confirmation) window.sessionStorage.setItem(key, JSON.stringify(confirmation));
    else window.sessionStorage.removeItem(key);
  } catch {
    // The open monitor can still reconcile the operation without session storage.
  }
}
