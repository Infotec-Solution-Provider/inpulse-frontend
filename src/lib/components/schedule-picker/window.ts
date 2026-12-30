import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

// The WhatsApp API transports an instant, while the CRM calendar uses a civil time.
export function crmScheduleInstant(value: string) {
  return dayjs.tz(value, "America/Sao_Paulo").toDate();
}

export function crmScheduleValue(instant: string) {
  const date = dayjs(instant);
  return date.isValid() ? date.tz("America/Sao_Paulo").format("YYYY-MM-DDTHH:mm:ss") : "";
}

export function crmNow() {
  return dayjs().tz("America/Sao_Paulo").format("YYYY-MM-DDTHH:mm:00");
}

export function crmToday() {
  return crmNow().slice(0, 10);
}

export interface ScheduleWindowInput {
  customerId: number;
  scheduledAt: string;
  scheduleId?: number | undefined;
  operatorId?: number | undefined;
}

export interface ScheduleWindow {
  enabled: boolean;
  allowed: boolean;
  reason: string | null;
  offsetHours: number | null;
  fallbackCount?: number;
  customerAt: string | null;
  nextAt: string | null;
  nextCustomerAt: string | null;
}

const reasons: Record<string, string> = {
  PAST: "Escolha uma data futura.",
  CUSTOMER_HOURS: "Fora do horário local de atendimento ao cliente.",
  OPERATOR_HOURS: "Fora do expediente do operador.",
  OCCUPIED: "O operador já tem um compromisso neste horário.",
  DAILY_LIMIT: "O limite de ligações agendadas para o dia foi atingido.",
  HOLIDAY: "O agendamento está bloqueado por feriado.",
  WEEKEND: "O dia escolhido não faz parte do expediente.",
  DAY_LIMIT: "A data ultrapassa o prazo permitido para agendar.",
  MISSING_TIME_ZONE: "Não foi possível calcular a hora local. Confira a cidade e a UF do cliente.",
  MISSING_SHIFT: "Selecione um operador com expediente configurado.",
};

export function windowReason(reason: string | null) {
  return reasons[reason ?? ""] ?? "O horário escolhido não está disponível.";
}

export function callWindowReason(reason: string | null) {
  return reason === "OCCUPIED"
    ? "Para horários diferentes, deixe pelo menos 15 minutos entre as ligações do operador."
    : windowReason(reason);
}

export function civilTimeLabel(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year} às ${value.slice(11, 16)}`;
}
