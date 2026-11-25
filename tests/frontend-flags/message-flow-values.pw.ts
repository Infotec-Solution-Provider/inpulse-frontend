import { expect, test } from "@playwright/test";
import type { FlowLibrary } from "../../src/lib/services/message-flow-studio.service";

test("mantém JSON parcial visível e impede salvar ou testar o valor anterior", async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "@test/parameters",
      JSON.stringify({ feature_message_flow_editor_enabled: "true" }),
    ),
  );
  const library: FlowLibrary = {
    active: {
      name: "Triagem",
      source: "legacy",
      flowId: null,
      revision: null,
      fingerprint: "a".repeat(64),
      steps: [
        {
          type: "CONDITION",
          stepNumber: 1,
          config: { field: "contact.customerId", operator: "in", value: [10] },
          nextStepId: 2,
        },
        { type: "SEND_TO_ADMIN", stepNumber: 2 },
      ],
    },
    flows: [],
    stepTypes: ["CONDITION", "SEND_TO_ADMIN"],
  };
  const writes: string[] = [];
  await page.route("**/api/wallets/manage*", (r) =>
    r.fulfill({ json: { data: [], nextCursor: null } }),
  );
  await page.route("**/message-flow-studio/**", async (r) => {
    if (r.request().method() !== "GET") writes.push(r.request().method());
    await r.fulfill({ json: library });
  });
  await page.goto("/odim?mode=message-flows&route=/nova/odim/message-flows");
  await page.getByLabel("Setor", { exact: true }).selectOption("7");
  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  const comparison = page.getByLabel("Valor da condição");
  await comparison.fill("[");
  await expect(comparison).toHaveValue("[");
  await expect(page.getByRole("button", { name: "Salvar rascunho" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Validar", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Simular fluxo" })).toBeDisabled();
  await comparison.fill("[12, 15]");
  await expect(page.getByRole("button", { name: "Salvar rascunho" })).toBeEnabled();
  expect(writes).toEqual([]);
});

test("mostra o cenário aplicado no resultado com o painel de hipóteses recolhido", async ({
  page,
}) => {
  const library: FlowLibrary = {
    active: {
      source: "default",
      flowId: null,
      revision: null,
      name: "Triagem",
      fingerprint: "f".repeat(64),
      steps: [{ type: "SEND_TO_ADMIN", stepNumber: 1 }],
    },
    flows: [],
    stepTypes: ["SEND_TO_ADMIN"],
  };
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "@test/parameters",
      JSON.stringify({ feature_message_flow_editor_enabled: "true" }),
    ),
  );
  await page.route("**/api/wallets/manage*", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null } }),
  );
  await page.route("**/api/whatsapp/contacts/customer?*", (route) =>
    route.fulfill({
      json: {
        data: [{ id: 9, name: "Lia", customerId: null, phone: "55519" }],
        pagination: { totalPages: 1 },
      },
    }),
  );
  await page.route("**/message-flow-studio/**", (route) =>
    route.fulfill({
      json:
        route.request().method() === "GET"
          ? library
          : {
              status: "assigned",
              destination: { kind: "admin", id: null, name: "Supervisão" },
              trace: [
                {
                  stepNumber: 1,
                  type: "SEND_TO_ADMIN",
                  nextStepNumber: null,
                  reason: "Destino fixo",
                },
              ],
              reason: "Destino fixo",
              observedAt: "2026-11-25T12:00:00Z",
            },
    }),
  );
  await page.goto("/odim?mode=message-flows&route=/nova/odim/message-flows");
  await page.getByLabel("Setor", { exact: true }).selectOption("7");
  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  await page.getByRole("button", { name: "Simular fluxo" }).click();
  await page.getByRole("searchbox").fill("Lia");
  await page.getByRole("button", { name: /Lia.*Sem cliente/ }).click();
  const run = page.getByRole("button", { name: "Simular", exact: true });
  await run.click();
  const summary = page.getByRole("region", { name: "Hipóteses aplicadas" });
  await expect(summary).toContainText("Estado atual do contato e do setor, sem hipóteses.");
  const toggle = page.getByText("Hipóteses do cenário", { exact: true });
  await toggle.click();
  await page.getByLabel("Restrição do contato").selectOption("true");
  await page.getByLabel("Fidelização", { exact: true }).selectOption("none");
  await toggle.click();
  await expect(page.getByLabel("Restrição do contato")).toBeHidden();
  await run.click();
  await expect(summary).toContainText("Atendimento exclusivo de supervisores");
  await expect(summary).toContainText("Sem operador fidelizado");
  await expect(summary).not.toContainText("sem hipóteses");
});
