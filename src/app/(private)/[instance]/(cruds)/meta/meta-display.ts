import type { MetaChannel } from "@/lib/services/meta-management.service";

export function formatMetaChannel({ name, phone }: MetaChannel) {
  return phone ? `${name} · ${phone}` : name;
}

const templateStatuses: Record<string, string> = {
  APPROVED: "Aprovado",
  ARCHIVED: "Arquivado na Meta",
  PENDING: "Em análise",
  REJECTED: "Rejeitado",
  PAUSED: "Pausado",
  DISABLED: "Desativado",
  IN_APPEAL: "Em recurso",
  PENDING_DELETION: "Exclusão pendente",
  DELETED: "Excluído",
  LIMIT_EXCEEDED: "Limite excedido",
};

const numberStatuses: Record<string, string> = {
  CONNECTED: "Conectado",
  PENDING: "Pendente",
  DISCONNECTED: "Desconectado",
  FLAGGED: "Sinalizado",
  RESTRICTED: "Restrito",
  MIGRATED: "Migrado",
  BANNED: "Banido",
  DELETED: "Excluído",
};

const qualityRatings: Record<string, string> = {
  GREEN: "Alta",
  YELLOW: "Média",
  RED: "Baixa",
  UNKNOWN: "Não informada",
  NA: "Não informada",
};

const categories: Record<string, string> = {
  AUTHENTICATION: "Autenticação",
  MARKETING: "Marketing",
  UTILITY: "Utilidade",
};

export const templateStatusOptions = ["APPROVED", "PENDING", "REJECTED", "PAUSED", "DISABLED", "IN_APPEAL"];

export const profileVerticals: Record<string, string> = {
  OTHER: "Outra",
  AUTO: "Automotivo",
  BEAUTY: "Beleza e bem-estar",
  APPAREL: "Vestuário",
  EDU: "Educação",
  ENTERTAIN: "Entretenimento",
  EVENT_PLAN: "Eventos",
  FINANCE: "Finanças",
  GROCERY: "Alimentos e mercearia",
  GOVT: "Governo",
  HOTEL: "Hotelaria",
  HEALTH: "Saúde",
  NONPROFIT: "Organização sem fins lucrativos",
  PROF_SERVICES: "Serviços profissionais",
  RETAIL: "Varejo",
  TRAVEL: "Viagens e transporte",
  RESTAURANT: "Restaurantes",
};

export function profileVertical(value: string) {
  if (value === "UNDEFINED") return "Não especificada";
  if (value === "NOT_A_BIZ") return "Não é uma empresa";
  return profileVerticals[value] ?? value;
}

export function templateStatus(value: string) {
  return templateStatuses[value] ?? value;
}

export function templateCategory(value: string) {
  return categories[value] ?? value;
}

export function numberStatus(value: string | null) {
  return value ? numberStatuses[value] ?? value : "Não informado";
}

export function qualityRating(value: string | null) {
  return value ? qualityRatings[value] ?? value : "Não informada";
}
