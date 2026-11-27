export const costNumber = new Intl.NumberFormat("pt-BR");
const monthNumber = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
});

const categoryLabels: Record<string, string> = {
  AUTHENTICATION: "Autenticação",
  AUTHENTICATION_INTERNATIONAL: "Autenticação internacional",
  MARKETING: "Marketing",
  MARKETING_LITE: "Marketing Lite",
  MARKETING_LITE_DYNAMIC: "Marketing com preço variável",
  SERVICE: "Serviço",
  UTILITY: "Utilidade",
  AI_BOT: "Agente da Meta",
  GROUP_MARKETING: "Marketing em grupo",
  GROUP_MARKETING_LITE: "Marketing Lite em grupo",
  GROUP_SERVICE: "Serviço em grupo",
  GROUP_UTILITY: "Utilidade em grupo",
};

const pricingTypeLabels: Record<string, string> = {
  REGULAR: "Cobrança regular",
  FREE_CUSTOMER_SERVICE: "Atendimento gratuito",
  FREE_ENTRY_POINT: "Entrada gratuita",
  FREE_GROUP_CUSTOMER_SERVICE: "Atendimento em grupo gratuito",
};

export function metaCurrentMonth() {
  return monthNumber.format(new Date());
}

export function costCategoryLabel(value: string) {
  return categoryLabels[value.toUpperCase()] ?? value;
}

export function pricingTypeLabel(value: string) {
  return pricingTypeLabels[value.toUpperCase()] ?? value;
}

export function formatCost(value: number | null, currency: string | null = "BRL") {
  if (value === null) return "Não informado";
  const options: Intl.NumberFormatOptions =
    currency && /^[A-Z]{3}$/.test(currency)
      ? { style: "currency", currency }
      : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return new Intl.NumberFormat("pt-BR", options).format(value);
}

export const maxBudgetCents = 2_147_483_647;

export function parseBudgetCents(value: string) {
  const match = /^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents <= maxBudgetCents ? cents : null;
}
