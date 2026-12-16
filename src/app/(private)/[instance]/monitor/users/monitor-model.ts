import type { Activity, Period, Source } from "@/lib/services/user-monitor.service";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);
const timeZone = "America/Sao_Paulo";

export const sources: Source[] = ["whatsapp", "phone", "crm"];
export const sourceNames: Record<Source, string> = { whatsapp: "WhatsApp", phone: "Telefonia", crm: "CRM" };
export const sessionLabels = { connected: "Conectada", closed: "Encerrada", unknown: "Sem sinal", unavailable: "Indisponível" };
export const phoneLabels = { in_call: "Em ligação", paused: "Em pausa", available: "Disponível", unknown: "Sem sinal" };
export const periodLabels = { 1: "Hoje", 7: "Últimos 7 dias", 30: "Últimos 30 dias" };
export type Days = keyof typeof periodLabels;

export function monitorPeriod(days: Days, now = new Date()): Period {
  const civil = dayjs.utc(dayjs(now).tz(timeZone).format("YYYY-MM-DD"));
  const bound = (offset: number) => dayjs.tz(civil.add(offset, "day").format("YYYY-MM-DD"), timeZone).toISOString();
  return { from: bound(1 - days), to: bound(1) };
}

export function displayTime(value: string | null | undefined, showDate = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone, hour: "2-digit", minute: "2-digit",
    ...(showDate ? { day: "2-digit", month: "2-digit" } : {}),
  }).format(new Date(value));
}

export function describeActivity(event: Pick<Activity, "kind" | "direction">) {
  if (event.kind === "phone_call") return event.direction === "outbound" ? "Ligação de saída" : event.direction === "inbound" ? "Ligação recebida" : "Ligação";
  const labels: Record<string, string> = {
    message_sent: "Mensagem enviada",
    chat_finished: "Atendimento finalizado",
    chat_transferred: "Transferência realizada",
    phone_pause_started: "Pausa iniciada",
    phone_pause_ended: "Pausa encerrada",
    crm_proposal_created: "Proposta cadastrada",
    crm_proposal_updated: "Proposta atualizada",
    crm_proposal_cancelled: "Proposta cancelada",
    crm_proposal_deleted: "Proposta excluída",
    crm_return_scheduled: "Retorno agendado",
  };
  return labels[event.kind] ?? "Ação registrada";
}

export type ActivityStream = {
  items: Activity[];
  cursor: string | null;
  failed: boolean;
  partial: boolean;
  unavailable: boolean;
};

export function orderedActivity(streams: ActivityStream[]) {
  const cutoff = Math.max(-Infinity, ...streams.flatMap((stream) => {
    if (stream.cursor === null) return [];
    const last = Date.parse(stream.items.at(-1)?.occurredAt ?? "");
    return [Number.isFinite(last) ? last : Infinity];
  }));
  return streams.flatMap((stream) => stream.items)
    .filter((event) => Date.parse(event.occurredAt) > cutoff)
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt)
      || left.source.localeCompare(right.source) || left.id.localeCompare(right.id));
}
