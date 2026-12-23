export type FlowSuggestion = { label: string; value: string; crm?: string };
export type FlowReview = { messageId: number; fields: FlowSuggestion[] };

export const customerFields: Record<string, string> = {
  EMAIL: "E-mail", EMAIL2: "Segundo e-mail", CONTATO_MAIL: "Contato do e-mail", WEBSITE: "Site", FANTASIA: "Nome fantasia",
  END_RUA: "Endereço", BAIRRO: "Bairro", CEP: "CEP", COMPLEMENTO: "Complemento",
  FONE1: "Telefone 1 sem DDD", FONE2: "Telefone 2 sem DDD", FONE3: "Telefone 3 sem DDD",
};

export function suggestionTab(key: string) {
  if (!Object.prototype.hasOwnProperty.call(customerFields, key)) return null;
  if (key === "FANTASIA") return "main";
  if (key.startsWith("FONE")) return "phones";
  if (["END_RUA", "BAIRRO", "CEP", "COMPLEMENTO"].includes(key)) return "address";
  return "origin";
}

export function canSaveReview(
  customerId: number, current: object, fresh: object, fields: FlowSuggestion[], changes: object,
  review?: { customerId: number | null; review: FlowSuggestion[] } | null,
) {
  if (review?.customerId !== customerId) return false;
  return fields.every(({ crm, value }) => {
    if (!crm || !Object.prototype.hasOwnProperty.call(changes, crm)) return true;
    return !!suggestionTab(crm) && current[crm as keyof typeof current] === fresh[crm as keyof typeof fresh] &&
      review.review.some(f => f.crm === crm && f.value === value);
  });
}
