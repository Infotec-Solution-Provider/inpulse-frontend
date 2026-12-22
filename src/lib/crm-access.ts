import type { OperatorAccess, OperatorAccessChange } from "./services/crm-user-settings.service";

export const accessStatus = {
  pending: "Pendente de confirmação",
  none: "Sem vencimento",
  expired: "Vencido",
  valid: "Válido até",
  exempt: "Sem vencimento",
} as const;

export function crmToday(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function accessChange(access: OperatorAccess, date: string): OperatorAccessChange | null {
  if (access.status === "exempt" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1000-01-01")
    return null;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  const same = date === access.date;
  if (same && access.status !== "pending") return null;
  return { action: same ? "confirm" : "set", date, version: access.version };
}
