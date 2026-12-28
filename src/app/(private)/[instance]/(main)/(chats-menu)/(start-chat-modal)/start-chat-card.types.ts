export const START_CHAT_MODELS = {
  team: "Equipe e agenda",
  compact: "Lista compacta",
  agenda: "Agenda em destaque",
  profile: "Ficha cadastral",
  timeline: "Linha do tempo",
  channels: "Duas agendas",
  purchases: "Resumo de compras",
  message: "Última mensagem",
  portfolio: "Carteira e setor",
  details: "Detalhes sob demanda",
} as const;

export type StartChatCardModel = keyof typeof START_CHAT_MODELS;

export interface CardSchedule {
  channel: "WHATSAPP" | "TELEFONIA";
  at: string;
  operator: string | null;
}

type Access = "ok" | "restricted" | "unavailable";

export interface StartChatCardSummary {
  contactId: number;
  customerId: number | null;
  status: Access | "unlinked";
  owner: string | null;
  agenda: Access | "unlinked";
  next: CardSchedule | null;
  whatsapp: CardSchedule | null;
  telephony: CardSchedule | null;
  city?: string;
  unit?: string;
  role?: string;
  note?: string;
  sector?: string;
  wallet?: string;
  lastEvent?: { at: string; label: string; operator: string | null };
  purchases?: {
    lastAt: string | null;
    lastAmount: number | null;
    count: number;
    average: number | null;
  };
  message?: { at: string; text: string };
  commercial?: Access;
  messageAccess?: Access;
}
