import { describe, expect, it } from "vitest";
import type { StudioStep } from "@/lib/services/message-flow-studio.service";
import { fieldsForStep } from "./flow-fields";

const decision: StudioStep = { type: "CONDITION", stepNumber: 3 };
const query: StudioStep = {
  type: "QUERY",
  stepNumber: 2,
  nextStepId: 3,
  config: {
    operation: "httpLookup",
    storeAs: "dados",
    responseContract: {
      mode: "schema",
      schema: {
        type: "object",
        required: ["status", "items"],
        properties: {
          status: { type: "string" },
          "invalid.key": { type: "boolean" },
          items: { type: "array", items: { properties: { id: { type: "integer" } } } },
        },
      },
    },
  },
};

describe("campos disponíveis até a etapa atual", () => {
  it("segue conexões de sucesso e preserva a possibilidade de ausência nas ramificações", () => {
    const entry: StudioStep = {
      type: "CONDITION",
      stepNumber: 1,
      connections: { onTrue: 2, onFalse: 3 },
    };
    const selected = fieldsForStep([], [entry, query, decision], decision);
    expect(selected).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "dados.status", optional: true, source: "http" }),
        expect.objectContaining({ path: "dados.items.0.id", type: "integer", optional: true }),
      ]),
    );
    expect(selected.some(({ path }) => path === "dados.invalid.key")).toBe(false);

    const guaranteed = { ...entry, connections: { onTrue: 2, onFalse: 2 } };
    expect(fieldsForStep([], [guaranteed, query, decision], decision)).toContainEqual(
      expect.objectContaining({ path: "dados.status", optional: false }),
    );
  });

  it("não conta a contingência da consulta nem uma volta pelo consumidor como uma resposta anterior", () => {
    expect(
      fieldsForStep(
        [],
        [
          { ...query, stepNumber: 1, nextStepId: 2, fallbackStepId: 3 },
          { type: "SEND_TO_ADMIN", stepNumber: 2, nextStepId: 3 },
          decision,
        ],
        decision,
      ),
    ).toEqual([]);

    const entry: StudioStep = { type: "QUERY", stepNumber: 1, nextStepId: 3 };
    expect(fieldsForStep([], [entry, query, { ...decision, nextStepId: 2 }], decision)).toEqual([]);
    expect(
      fieldsForStep(
        [],
        [{ ...entry, nextStepId: 2 }, { ...query, enabled: false }, decision],
        decision,
      ),
    ).toEqual([]);
  });

  it("mapeia colunas SQL com espaços e sinaliza quando a consulta pode retornar nenhuma linha", () => {
    const sql: StudioStep = {
      type: "QUERY",
      stepNumber: 1,
      nextStepId: 3,
      config: {
        query: "consulta legada",
        storeAs: "resultado",
        single: true,
        responseContract: {
          mode: "schema",
          schema: {
            type: "object",
            required: ["Código externo-1"],
            properties: { "Código externo-1": { type: "integer" } },
          },
        },
      },
    };
    expect(fieldsForStep([], [sql, decision], decision)).toContainEqual(
      expect.objectContaining({ path: "resultado.Código externo-1", optional: true }),
    );
  });
});
