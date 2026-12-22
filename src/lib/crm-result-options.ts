import type { CrmResultActions } from "./sdk-local/crm-marketing.client";
import type { CrmMarketingField, CrmMarketingRecord } from "./sdk-local/types/crm-marketing.types";

const labels: Record<string, string> = {
  ATIVO: "Ativo",
  RECEP: "Receptivo",
  AMBOS: "Ativo e receptivo",
  SIM: "Sim",
  S: "Sim",
  "1": "Sim",
  NAO: "Não",
  N: "Não",
  "0": "Não",
  MUITO_ALTA: "Muito alta",
  ALTA: "Alta",
  MEDIA: "Média",
  NORMAL: "Normal",
};

export function resultOptionLabel(value: string) {
  return labels[value] ?? value;
}

export function resultOptions(field: CrmMarketingField) {
  if (field.type === "enum") return field.values ?? [];
  if (field.key === "WHATS_ALTERAR_AGENDAMENTO" && field.type === "number") return ["1", "0"];
  if (field.key === "ALTERA_DURACAO" && field.type === "text") return ["S", "N"];
  return null;
}

export function resultCell(row: CrmMarketingRecord, key: string, actions: CrmResultActions | null) {
  const value = row[key];
  if (key === "COD_ACAO") {
    if (value == null) return "Sem ação definida";
    const action = actions?.data.find((item) => String(item.CODIGO) === String(value));
    if (action) return `${action.NOME} (${action.CODIGO})`;
    const fallback = row.NOME_ACAO ? `${row.NOME_ACAO} (${value})` : `Código ${value}`;
    return actions ? `${fallback} · ação anterior` : fallback;
  }
  if (value == null || value === "") return "—";
  return key === "NOME" ? String(value) : resultOptionLabel(String(value));
}
