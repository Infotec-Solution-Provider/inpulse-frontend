import type { FinishTelephonyScheduleDTO } from "@/lib/sdk-local/types/customers.types";
import { CustomerTelephonySchedule } from "@/lib/sdk-local";
import type { QueuePreview, QueueReservation } from "@/lib/telephony/runtime-client";

export interface TelephoneQueuePhoneOption {
  key: "FONE1" | "FONE2" | "FONE3" | "FONE4";
  phone: string;
  description: string | null;
}

export interface TelephoneQueueItem {
  id: number;
  reservationId?: string;
  campaignClientId: number;
  customerId: number | null;
  contactName: string;
  phone: string;
  phoneOptions: TelephoneQueuePhoneOption[];
  hasWhatsapp: boolean;
  scheduledAt: string;
  campaignName: string;
  customerName: string | null;
  customerFantasyName: string | null;
  notes: string | null;
  operatorName: string | null;
  linkedOperatorName: string | null;
  status: "pending" | "dialing" | "done";
  raw: CustomerTelephonySchedule;
}

export interface TelephoneFinishResult {
  id: number;
  name: string;
  COD_ACAO?: number | null;
  PROPOSTA?: string | null;
  CANCELAPROPOSTA?: string | null;
}

function cleanPhone(phone?: string | null) {
  return phone?.trim() || "";
}

export function mapTelephonyScheduleToQueueItem(
  schedule: CustomerTelephonySchedule,
): TelephoneQueueItem {
  const availablePhoneOptions: TelephoneQueuePhoneOption[] = [];
  for (const slot of [1, 2, 3, 4] as const) {
    const phone = cleanPhone(schedule[`CLIENTE_FONE${slot}`]);
    if (!/^[0-9]{10,12}$/.test(phone) || availablePhoneOptions.some(option => option.phone === phone))
      continue;
    availablePhoneOptions.push({
      key: `FONE${slot}`,
      phone,
      description: schedule[`CLIENTE_DESC_FONE${slot}`] ?? null,
    });
  }

  const preferred = availablePhoneOptions.find(option => option.phone === schedule.CLIENTE_FONE_PREFERIDO);
  const primary = preferred ?? availablePhoneOptions[0];
  const mainPhone = primary?.phone ?? "";
  const customerName = schedule.CLIENTE_RAZAO || schedule.CLIENTE_FANTASIA || null;
  const contactName =
    schedule.CLIENTE_FANTASIA || schedule.CLIENTE_RAZAO || "Cliente sem identificacao";

  return {
    id: schedule.CODIGO,
    campaignClientId: schedule.CODIGO,
    customerId: schedule.CLIENTE ?? null,
    contactName,
    phone: mainPhone,
    phoneOptions: availablePhoneOptions,
    hasWhatsapp: Boolean(mainPhone),
    scheduledAt: schedule.DT_AGENDAMENTO == null ? "" : String(schedule.DT_AGENDAMENTO),
    campaignName: schedule.CAMPANHA_NOME || "Campanha sem nome",
    customerName,
    customerFantasyName: schedule.CLIENTE_FANTASIA || null,
    notes: primary?.description ?? null,
    operatorName: schedule.OPERADOR_NOME || null,
    linkedOperatorName: schedule.OPERADOR_LIGACAO_NOME || null,
    status: schedule.CONCLUIDO === "SIM" ? "done" : "pending",
    raw: schedule,
  };
}

export function mapTelephonyQueuePreview({ schedule, number }: QueuePreview): TelephoneQueueItem {
  return {
    ...mapTelephonyScheduleToQueueItem({
      ...schedule,
      CLIENTE_FONE1: schedule.FONE1?.replace(/\D/g, ""),
      CLIENTE_FONE2: schedule.FONE2?.replace(/\D/g, ""),
      CLIENTE_FONE3: schedule.FONE3?.replace(/\D/g, ""),
      CLIENTE_FONE4: null,
      CLIENTE_DESC_FONE1: schedule.DESC_FONE1,
      CLIENTE_DESC_FONE2: schedule.DESC_FONE2,
      CLIENTE_DESC_FONE3: schedule.DESC_FONE3,
      CLIENTE_FONE_PREFERIDO: number,
    }),
    raw: schedule,
    status: "pending",
  };
}

export function mapReservedTelephonySchedule(reservation: QueueReservation): TelephoneQueueItem {
  return { ...mapTelephonyQueuePreview(reservation), reservationId: reservation.reservationId };
}

export type TelephoneFinishExtensions = Pick<
  FinishTelephonyScheduleDTO,
  "proposalValue" | "cancelProposals" | "survey" | "blockApprovalRequired" | "redialPhone" | "delegateOperatorId" | "repurchase"
>;
