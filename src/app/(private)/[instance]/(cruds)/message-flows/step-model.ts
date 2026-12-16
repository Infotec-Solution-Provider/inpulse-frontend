import type { Definition, StudioStep } from "@/lib/services/message-flow-studio.service";

export const titles: Record<string, string> = {
  ASSIGN: "Atribuir atendimento",
  CHECK_ONLY_ADMIN: "Verificar restrição a supervisores",
  CHECK_LOALTY: "Verificar fidelização",
  CHECK_AVAILABLE_USERS: "Distribuir entre disponíveis",
  CHECK_USER_ONLINE: "Verificar operador online",
  SEND_TO_ADMIN: "Enviar aos supervisores",
  SEND_TO_SECTOR_USER: "Enviar a operador do setor",
  CONDITION: "Avaliar condição",
  ROUTER: "Escolher caminho por valor",
  QUERY: "Identificar cliente",
  HTTP_QUERY: "Consultar API HTTP",
  AI_AGENT: "Acionar agente de IA",
  START_BOT: "Iniciar bot",
};
export const isLegacyQuery = (s: StudioStep) =>
  s.type === "QUERY" && typeof s.config?.query === "string";
export const isHttpQuery = (s: StudioStep) =>
  s.type === "QUERY" && s.config?.operation === "httpLookup";
export const typeTitle = (s: StudioStep) =>
  isLegacyQuery(s) ? "Consulta SQL legada" : isHttpQuery(s) ? titles.HTTP_QUERY : titles[s.type] || s.type;
export const stepName = (s: StudioStep) => s.description?.trim() || typeTitle(s);
export const sorted = (steps: StudioStep[]) =>
  [...steps].sort((a, b) => a.stepNumber - b.stepNumber);
const stepConnectionKeys = ["onTrue", "onFalse", "onPublicAgenda", "defaultRoute"];
export function newStep(type: string, steps: StudioStep[]): StudioStep {
  const base = type === "HTTP_QUERY" ? "dadosConsulta" : "customerResolution";
  let storeAs = base;
  if (type === "QUERY" || type === "HTTP_QUERY") {
    const variables = new Set(steps.map((step) => step.config?.storeAs));
    for (let suffix = 2; variables.has(storeAs); suffix++) storeAs = base + suffix;
  }
  const config: Record<string, unknown> =
    type === "HTTP_QUERY"
      ? { operation: "httpLookup", storeAs, bindings: {} }
      : type === "QUERY"
        ? { operation: "resolveContactCustomer", storeAs }
        : type === "CONDITION"
          ? { field: "contact.isOnlyAdmin", operator: "equals", value: true }
          : type === "ROUTER"
            ? { field: "contact.customerId" }
            : type === "ASSIGN"
              ? { userId: -1 }
              : {};
  return {
    type: type === "HTTP_QUERY" ? "QUERY" : type,
    stepNumber: steps.some((s) => s.stepNumber === 1)
      ? Math.max(...steps.map((s) => s.stepNumber)) + 1
      : 1,
    enabled: true,
    config,
  };
}
export function edgesOf(step: StudioStep) {
  const edges: { label: string; to: number }[] = [];
  function edge(label: string, value: unknown) {
    if (typeof value === "number") edges.push({ label, to: value });
  }
  const c = step.connections || {};
  if (step.type === "CONDITION" || step.type === "CHECK_USER_ONLINE") {
    const online = step.type === "CHECK_USER_ONLINE";
    edge(online ? "Disponível" : "Sim", c.onTrue ?? step.nextStepId);
    edge(online ? "Indisponível" : "Não", c.onFalse ?? step.nextStepId);
  } else if (step.type === "ROUTER") {
    if (c.routes && typeof c.routes === "object" && !Array.isArray(c.routes)) {
      for (const [name, target] of Object.entries(c.routes)) edge(name, target);
    }
    edge("Padrão", c.defaultRoute ?? step.nextStepId);
  } else if (step.type !== "START_BOT") {
    edge("Seguinte", step.nextStepId);
    if (step.type === "CHECK_LOALTY") edge("Agenda pública", c.onPublicAgenda);
  }
  edge(step.type === "START_BOT" ? "Bot indisponível" : "Contingência", step.fallbackStepId);
  return edges;
}
export function remapSteps(steps: StudioStep[], map: ReadonlyMap<number, number>): StudioStep[] {
  const remap = (v: unknown) => (typeof v === "number" ? (map.get(v) ?? v) : v);
  return sorted(
    steps.map((s) => {
      const connections = s.connections ? { ...s.connections } : s.connections;
      if (connections) {
        for (const key of stepConnectionKeys) {
          if (key in connections) connections[key] = remap(connections[key]);
        }
        if (
          connections.routes &&
          typeof connections.routes === "object" &&
          !Array.isArray(connections.routes)
        )
          connections.routes = Object.fromEntries(
            Object.entries(connections.routes).map(([k, v]) => [k, remap(v)]),
          );
      }
      return {
        ...s,
        stepNumber: map.get(s.stepNumber) ?? s.stepNumber,
        nextStepId: remap(s.nextStepId) as number | null | undefined,
        fallbackStepId: remap(s.fallbackStepId) as number | null | undefined,
        connections,
      };
    }),
  );
}
export function removeStep(steps: StudioStep[], n: number) {
  const kept = steps
    .filter((s) => s.stepNumber !== n)
    .map((s) => {
      const conn = s.connections ? { ...s.connections } : s.connections;
      if (conn) {
        for (const key of stepConnectionKeys) if (conn[key] === n) delete conn[key];
        if (conn.routes && typeof conn.routes === "object" && !Array.isArray(conn.routes))
          conn.routes = Object.fromEntries(Object.entries(conn.routes).filter(([, v]) => v !== n));
      }
      return {
        ...s,
        nextStepId: s.nextStepId === n ? null : s.nextStepId,
        fallbackStepId: s.fallbackStepId === n ? null : s.fallbackStepId,
        connections: conn,
      };
    });
  const remaining = sorted(kept);
  if (n !== 1 || !remaining.length) return remaining;
  const entry = remaining.find((step) => step.enabled !== false) ?? remaining[0];
  return remapSteps(remaining, new Map([[entry.stepNumber, 1]]));
}
export function changedSteps(before: Definition, after: Definition) {
  const byNumber = new Map(before.steps.map((s) => [s.stepNumber, s]));
  const next = new Map(after.steps.map((s) => [s.stepNumber, s]));
  // Normalize serialized JSON from MySQL, whose object key order may differ.
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, canonical(v)]),
      );
    return value;
  };
  return [...new Set([...byNumber.keys(), ...next.keys()])]
    .sort((a, b) => a - b)
    .flatMap((n) => {
      const a = byNumber.get(n),
        b = next.get(n);
      if (JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))) return [];
      return [
        "#" +
          n +
          " " +
          stepName((b || a)!) +
          " · " +
          (!a ? "adicionada" : !b ? "removida" : "alterada"),
      ];
    });
}
