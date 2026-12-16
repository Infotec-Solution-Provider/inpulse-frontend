import type { Block, BlockType, Definition, Draft } from "@/lib/services/triage.service";

export const blockNames: Record<BlockType, string> = {
  message: "Enviar mensagem",
  menu: "Oferecer opções",
  question: "Fazer pergunta",
  condition: "Verificar resposta",
  hours: "Verificar horário",
  handoff: "Encaminhar para equipe",
  ai_agent: "Acionar agente de IA",
};
export interface Exit {
  key: string;
  label: string;
  target: string;
}
export function exits(node: Block): Exit[] {
  if (node.type === "handoff" || node.type === "ai_agent") return [];
  if (node.type === "menu")
    return (node.options ?? []).map((option, i) => ({
      key: String(i),
      label: option.label || `Opção ${i + 1}`,
      target: option.next,
    }));
  if (node.type === "hours" || node.type === "condition")
    return [
      {
        key: "yes",
        label: node.type === "hours" ? "Dentro do expediente" : "Sim",
        target: node.yes ?? "",
      },
      {
        key: "no",
        label: node.type === "hours" ? "Fora do expediente" : "Não",
        target: node.no ?? "",
      },
    ];
  return [{ key: "next", label: "Em seguida", target: node.next ?? "" }];
}
export function connect(node: Block, key: string, target: string): Block {
  if (node.type === "menu")
    return {
      ...node,
      options: node.options?.map((o, i) => (String(i) === key ? { ...o, next: target } : o)),
    };
  return { ...node, [key]: target };
}
export function makeBlock(type: BlockType): Block {
  const id = "b_" + crypto.randomUUID().replaceAll("-", "");
  const node: Block = { id, title: blockNames[type], type };
  if (type === "question" || type === "menu") node.answerKey = id;
  if (type === "menu")
    node.options = [
      { label: "Opção 1", next: "" },
      { label: "Opção 2", next: "" },
    ];
  return node;
}
export function removeBlock(d: Definition, id: string): Definition {
  return {
    ...d,
    entry: d.entry === id ? "" : d.entry,
    nodes: d.nodes
      .filter((n) => n.id !== id)
      .map((n) =>
        exits(n)
          .filter((edge) => edge.target === id)
          .reduce((current, edge) => connect(current, edge.key, ""), n),
      ),
  };
}
export function changes(a: Draft | null, b: Draft): string[] {
  if (!a) return [`Primeira publicação com ${b.definition.nodes.length} etapas.`];
  const differences: string[] = [];
  if (a.name !== b.name) differences.push("Nome do bot alterado");
  const original = new Map(a.definition.nodes.map((n) => [n.id, n]));
  for (const n of b.definition.nodes) {
    const prior = original.get(n.id);
    if (!prior) differences.push(`Etapa adicionada · ${n.title}`);
    else if (!same(prior, n)) differences.push(`Etapa alterada · ${n.title}`);
    original.delete(n.id);
  }
  for (const n of original.values()) differences.push(`Etapa removida · ${n.title}`);
  if (a.definition.entry !== b.definition.entry) differences.push("Início do fluxo alterado");
  if (!same(a.definition.schedule, b.definition.schedule)) differences.push("Expediente alterado");
  if (
    ["fallbackSectorId", "timeoutMinutes", "maxInvalid"].some(
      (k) => a.definition[k as keyof Definition] !== b.definition[k as keyof Definition],
    )
  )
    differences.push("Contingência alterada");
  return differences;
}
// MySQL JSON may return object keys in a different order on a round trip.
export function same(left: unknown, right: unknown): boolean {
  const canon = (_key: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value;
  return JSON.stringify(left, canon) === JSON.stringify(right, canon);
}
