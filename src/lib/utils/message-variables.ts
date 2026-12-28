import type { TemplateVariables } from "@/lib/types/chats.types";

export type InpulseMessageVariableKey = keyof Omit<TemplateVariables, "bodyValues" | "urlValues" | "cards">;
export type TemplateVariableSource = InpulseMessageVariableKey | "manual";

export const inpulseMessageVariables = [
  { source: "saudação_tempo", label: "Saudação pelo horário", example: "Bom dia", readyValue: "currentSaudation" },
  { source: "cliente_razao", label: "Razão social do cliente", example: "Empresa Exemplo Ltda.", readyValue: "customerRazao" },
  { source: "cliente_cnpj", label: "CPF ou CNPJ do cliente", example: "00.000.000/0001-00", readyValue: "customerCnpj" },
  { source: "atendente_nome", label: "Nome do atendente", example: "Ana Oliveira", readyValue: "operatorName" },
  { source: "atendente_nome_exibição", label: "Nome de exibição do atendente", example: "Ana", readyValue: "operatorNameExibition" },
  { source: "contato_primeiro_nome", label: "Primeiro nome do contato", example: "Mariana", readyValue: "customerFirstName" },
  { source: "contato_nome_completo", label: "Nome completo do contato", example: "Mariana Santos", readyValue: "customerFullName" },
] as const satisfies readonly { source: InpulseMessageVariableKey; label: string; example: string; readyValue: string }[];

export const templateVariableOptions: readonly {
  source: TemplateVariableSource;
  label: string;
  example: string;
}[] = [...inpulseMessageVariables, { source: "manual", label: "Digitar na hora", example: "" }];

export function templateVariableLabel(source: TemplateVariableSource): string {
  return templateVariableOptions.find(option => option.source === source)?.label ?? "Digitar na hora";
}

export function legacyTemplateVariableSource(value: string): InpulseMessageVariableKey | undefined {
  const normalize = (text: string) =>
    text.trim().replace(/^@/, "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const key = normalize(value);
  return inpulseMessageVariables.find(item => normalize(item.source) === key)?.source;
}

export function messageGreeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}
