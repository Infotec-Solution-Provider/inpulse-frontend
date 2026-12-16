import { describe, expect, it } from "vitest";
import {
  changedSteps,
  edgesOf,
  isLegacyQuery,
  newStep,
  remapSteps,
  removeStep,
} from "./step-model";
import type { StudioStep } from "@/lib/services/message-flow-studio.service";

describe("editor de fluxos", () => {
  const steps: StudioStep[] = [
    { type: "CONDITION", stepNumber: 1, connections: { onTrue: 3, onFalse: 2 } },
    {
      type: "QUERY",
      stepNumber: 2,
      config: { query: "consulta legada", params: [10], storeAs: "resposta" },
      nextStepId: 3,
      fallbackStepId: 4,
    },
    { type: "ROUTER", stepNumber: 3, connections: { routes: { yes: 4 }, defaultRoute: 2 } },
    { type: "SEND_TO_ADMIN", stepNumber: 4 },
  ];
  it("renumera conexões inclusive a contingência, ramificações e rotas sem editar a consulta existente", () => {
    const [query, condition, assign, router] = remapSteps(
      steps,
      new Map([
        [1, 2],
        [2, 1],
        [3, 4],
        [4, 3],
      ]),
    );
    expect([query.stepNumber, query.nextStepId, query.fallbackStepId]).toEqual([1, 4, 3]);
    expect(query.config).toEqual(steps[1].config);
    expect(condition.connections).toEqual({ onTrue: 4, onFalse: 1 });
    expect(router.connections).toEqual({ routes: { yes: 3 }, defaultRoute: 1 });
    expect(assign.type).toBe("SEND_TO_ADMIN");
    expect(edgesOf(router)).toEqual([
      { label: "yes", to: 3 },
      { label: "Padrão", to: 1 },
    ]);
  });
  it("remove as conexões da etapa excluída e preserva os números das demais", () => {
    const next = removeStep(steps, 2);
    expect(next.map((step) => step.stepNumber)).toEqual([1, 3, 4]);
    expect(next[0].connections).toEqual({ onTrue: 3 });
    expect(next[1].connections).toEqual({ routes: { yes: 4 } });
  });
  it("troca apenas os números escolhidos no fluxo com lacunas e preserva referências de etapas distantes", () => {
    const sparse: StudioStep[] = [
      { type: "CONDITION", stepNumber: 1, connections: { onTrue: 10, onFalse: 2 } },
      { type: "CHECK_LOALTY", stepNumber: 2, nextStepId: 10, connections: { onPublicAgenda: 12 } },
      { type: "ROUTER", stepNumber: 10, connections: { routes: { a: 2 }, defaultRoute: 12 } },
      { type: "SEND_TO_ADMIN", stepNumber: 12 },
    ];
    const swapped = remapSteps(
      sparse,
      new Map([
        [2, 10],
        [10, 2],
      ]),
    );
    expect(swapped.map((s) => [s.stepNumber, s.type])).toEqual([
      [1, "CONDITION"],
      [2, "ROUTER"],
      [10, "CHECK_LOALTY"],
      [12, "SEND_TO_ADMIN"],
    ]);
    expect(swapped[0].connections).toEqual({ onTrue: 2, onFalse: 10 });
    expect(swapped[1].connections).toEqual({ routes: { a: 10 }, defaultRoute: 12 });
    expect(swapped[2].nextStepId).toBe(2);
    expect(edgesOf(swapped[2])).toEqual([
      { label: "Seguinte", to: 2 },
      { label: "Agenda pública", to: 12 },
    ]);
    expect(remapSteps(sparse, new Map([[12, 9]]))[1].connections).toEqual({ onPublicAgenda: 9 });
    expect(removeStep(sparse, 12)[1].connections).toEqual({});
    expect(removeStep(sparse, 10).map((s) => s.stepNumber)).toEqual([1, 2, 12]);
    const promoted = removeStep(sparse, 1);
    expect(promoted.map((s) => s.stepNumber)).toEqual([1, 10, 12]);
    expect(promoted[1].connections).toEqual({ routes: { a: 1 }, defaultRoute: 12 });
  });
  it("só cria consultas de identificação e reconhece SQL legado para leitura e amostra", () => {
    expect(isLegacyQuery(steps[1])).toBe(true);
    const built = newStep("QUERY", steps);
    expect(isLegacyQuery(built)).toBe(false);
    expect(built.config).toEqual({
      operation: "resolveContactCustomer",
      storeAs: "customerResolution",
    });
  });
  it("compara configurações por valor JSON para revisar a ativação", () => {
    const snapshot = { name: "Padrão", steps };
    const same = {
      ...steps[1],
      config: { storeAs: "resposta", params: [10], query: "consulta legada" },
    };
    expect(
      changedSteps(snapshot, { ...snapshot, steps: [steps[0], same, steps[2], steps[3]] }),
    ).toEqual([]);
    expect(changedSteps(snapshot, { ...snapshot, steps: steps.slice(1) })).toEqual([
      "#1 Avaliar condição · removida",
    ]);
  });
});
