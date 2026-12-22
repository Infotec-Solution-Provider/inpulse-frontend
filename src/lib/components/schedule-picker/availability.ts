import { crmScheduleInstant } from "./window";
import customersService, { ScheduleAvailability } from "@/lib/services/customers.service";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";

export const holidayBlockedMessage = "A empresa não permite agendamentos em feriados. Selecione outra data.";

class HolidayBlockedError extends Error {
  constructor() {
    super(holidayBlockedMessage);
  }
}

export function isHolidayBlocked(error: unknown): boolean {
  if (error instanceof HolidayBlockedError) return true;
  const { status, code } = getCustomerSegmentsError(error);
  return status === 409 && code === "SCHEDULE_HOLIDAY_BLOCKED";
}

export function scheduleHolidayLabel(description: string | null): string {
  const name = description?.trim();
  return name ? "Feriado: " + name : "Feriado";
}

export function individualScheduleLimitReached(data: ScheduleAvailability, day: string): boolean {
  const limit = data.individualDailyLimit ?? 0;
  return limit > 0 && (data.individualDailyCounts?.[day] ?? 0) >= limit;
}

export function availabilityError(data: ScheduleAvailability, value: string, crmClock = false, checkIndividualLimit = true): string | null {
  const [day, time] = value.split("T");
  if (data.blockHolidays && data.holidays?.some((holiday) => holiday.date === day))
    return holidayBlockedMessage;
  if (!day || !time || !/^\d{2}:\d{2}$/.test(time) || !data.periods.some(p => time >= p.start && time < p.end)) return "Selecione um horário dentro do expediente.";
  if ((crmClock ? crmScheduleInstant(value) : new Date(value)).getTime() <= Date.now()) return "Selecione um horário futuro.";
  const count = data.appointments.filter(a => a.startsWith(day + "T")).length;
  if (data.blockDailyLimit && data.dailyLimit > 0 && count >= data.dailyLimit) return "O limite diário de agendamentos foi atingido.";
  if (checkIndividualLimit && individualScheduleLimitReached(data, day)) return "O limite diário individual de agendamentos foi atingido.";
  return null;
}
export async function validateScheduleAvailability(value: string, crmClock = false, otherOperator = false) {
  const day = value.slice(0, 10);
  const data = await customersService.scheduleAvailability(day, day);
  // A delegated appointment is validated against its actual operator by the server.
  // The detailed CRM window already checks the actual operator and the current appointment.
  const error = otherOperator ? null : availabilityError(data, value, crmClock, !crmClock);
  if (error === holidayBlockedMessage) throw new HolidayBlockedError();
  if (error) throw new Error(error);
  return data.holidays?.find((holiday) => holiday.date === day);
}


