import type { FinishTelephonyScheduleDTO } from "@/lib/sdk-local/types/customers.types";
import { CustomerTelephonySchedule } from "@/lib/sdk-local";

export interface TelephoneQueuePhoneOption {
  key: "FONE1" | "FONE2" | "FONE3" | "FONE4";
  phone: string;
  description: string | null | undefined;
}

export interface TelephoneQueueItem {
  id: number;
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

type PhoneSlot = 1 | 2 | 3 | 4;
type CustomerPhones = Partial<Record<
  `CLIENTE_FONE${PhoneSlot}` | `CLIENTE_DESC_FONE${PhoneSlot}` | "CLIENTE_FONE_PREFERIDO",
  string | null
>>;

export function mapTelephonyScheduleToQueueItem(
  schedule: CustomerTelephonySchedule & CustomerPhones,
): TelephoneQueueItem {
  const availablePhoneOptions: TelephoneQueuePhoneOption[] = [];
  for (const slot of [1, 2, 3, 4] as const) {
    const current = schedule[`CLIENTE_FONE${slot}`]?.trim() ?? "";
    const useCurrent = /^[0-9]{10,12}$/.test(current);
    const phone = useCurrent ? current : schedule[`FONE${slot}`]?.trim() ?? "";
    if (!/^[0-9]{10,12}$/.test(phone) || availablePhoneOptions.some(option => option.phone === phone))
      continue;
    availablePhoneOptions.push({
      key: `FONE${slot}`, phone,
      description: useCurrent ? schedule[`CLIENTE_DESC_FONE${slot}`] : schedule[`DESC_FONE${slot}`],
    });
  }
  const preferred = availablePhoneOptions.find(option => option.phone === schedule.CLIENTE_FONE_PREFERIDO);
  const mainPhone = (preferred ?? availablePhoneOptions[0])?.phone ?? "";
  const customerName = schedule.CLIENTE_RAZAO || schedule.CLIENTE_FANTASIA || null;
  const contactName =
    schedule.CLIENTE_FANTASIA || schedule.CLIENTE_RAZAO || "Cliente sem identificacao";
  const notes = availablePhoneOptions.find((item) => item.phone === mainPhone)?.description || null;

  return {
    id: schedule.CODIGO,
    campaignClientId: schedule.CODIGO,
    customerId: schedule.CLIENTE ?? null,
    contactName,
    phone: mainPhone,
    phoneOptions: availablePhoneOptions,
    hasWhatsapp: Boolean(mainPhone),
    scheduledAt: String(schedule.DT_AGENDAMENTO),
    campaignName: schedule.CAMPANHA_NOME || "Campanha sem nome",
    customerName,
    customerFantasyName: schedule.CLIENTE_FANTASIA || null,
    notes,
    operatorName: schedule.OPERADOR_NOME || null,
    linkedOperatorName: schedule.OPERADOR_LIGACAO_NOME || null,
    status: schedule.CONCLUIDO === "SIM" ? "done" : "pending",
    raw: schedule,
  };
}

export type TelephoneFinishExtensions = Pick<
  FinishTelephonyScheduleDTO,
  "proposalValue" | "cancelProposals" | "survey"
>;
