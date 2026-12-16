import { expect, test } from "vitest";
import { scenarioSummary } from "./scenario-summary";
const contact = { id: 1, phone: "55", name: "Lia", customerId: null };
test("resume hipóteses combinadas por nome e amostras somente de etapas percorridas", () => {
  const users = [{ id: 23, name: "Ana", admin: false }];
  expect(
    scenarioSummary(
      {
        isOnlyAdmin: false,
        customerStatus: "found",
        customerId: 9,
        loyaltyUserId: 23,
        onlineUserIds: [],
        pausedUserIds: [23],
        openChats: { 23: 0 },
        querySamples: { 2: [], 4: [{ value: "privado" }] },
      },
      contact,
      users,
      [{ stepNumber: 2, type: "QUERY", reason: "", nextStepNumber: null }],
    ),
  ).toEqual([
    "Atendimento liberado aos operadores",
    "Cliente identificado (#9)",
    "Fidelização de Ana",
    "Nenhum operador online",
    "Em pausa · Ana",
    "Ana com 0 conversas abertas",
    "Amostra da etapa 2 · 0 linhas",
  ]);
  expect(scenarioSummary({}, contact, users, [])).toEqual([]);
});
