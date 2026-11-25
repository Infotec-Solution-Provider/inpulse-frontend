import type {
  Operator,
  Scenario,
  Simulation,
  StudioContact,
} from "@/lib/services/message-flow-studio.service";

export function scenarioSummary(
  scenario: Scenario,
  contact: StudioContact,
  users: Operator[],
  trace: Simulation["trace"],
): string[] {
  const entries: string[] = [];
  const name = (id: number) => users.find((u) => u.id === id)?.name || "Operador #" + id;
  if (scenario.isOnlyAdmin !== undefined)
    entries.push(
      scenario.isOnlyAdmin
        ? "Atendimento exclusivo de supervisores"
        : "Atendimento liberado aos operadores",
    );
  if (scenario.customerStatus) {
    const customerId = scenario.customerId ?? contact.customerId;
    const states = {
      found: "Cliente identificado" + (customerId ? " (#" + customerId + ")" : ""),
      not_found: "Contato sem cliente",
      ambiguous: "Vínculo de cliente ambíguo",
      unavailable: "Consulta do cliente indisponível",
    };
    entries.push(states[scenario.customerStatus]);
  }
  if (scenario.loyaltyUserId !== undefined)
    entries.push(
      scenario.loyaltyUserId === null
        ? "Sem operador fidelizado"
        : "Fidelização de " + name(scenario.loyaltyUserId),
    );
  if (scenario.onlineUserIds)
    entries.push(
      scenario.onlineUserIds.length
        ? "Online · " + scenario.onlineUserIds.map(name).join(", ")
        : "Nenhum operador online",
    );
  if (scenario.pausedUserIds)
    entries.push(
      scenario.pausedUserIds.length
        ? "Em pausa · " + scenario.pausedUserIds.map(name).join(", ")
        : "Nenhum operador em pausa",
    );
  for (const [id, count] of Object.entries(scenario.openChats ?? {}))
    entries.push(
      name(Number(id)) +
        " com " +
        count +
        (count === 1 ? " conversa aberta" : " conversas abertas"),
    );
  const visited = new Set(trace.map((t) => t.stepNumber));
  for (const [number, rows] of Object.entries(scenario.querySamples ?? {})) {
    if (visited.has(Number(number)))
      entries.push(
        "Amostra da etapa " +
          number +
          " · " +
          rows.length +
          (rows.length === 1 ? " linha" : " linhas"),
      );
  }
  return entries;
}
