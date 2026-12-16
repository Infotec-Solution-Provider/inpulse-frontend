import { expect, test, type Page } from "@playwright/test";
import type {
  FlowLibrary,
  StudioFlow,
  StudioStep,
} from "../../src/lib/services/message-flow-studio.service";

const legacyField = "customerData.OPERADOR";
const oldStep: StudioStep = {
  type: "CHECK_USER_ONLINE",
  stepNumber: 1,
  description: "Consultar presença",
  config: { userIdField: legacyField, sourceNote: "preservar" },
  connections: { onTrue: 2, onFalse: 3 },
  fallbackStepId: 3,
};

async function openEditor(page: Page, sector: string, steps: StudioStep[]) {
  const saved: StudioStep[][] = [];
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "@test/parameters",
      JSON.stringify({ feature_message_flow_editor_enabled: "true" }),
    );
    sessionStorage.setItem(
      "@test/operators",
      JSON.stringify([
        {
          CODIGO: 42,
          NOME: "Lia Silva",
          NOME_EXIBICAO: "Lia",
          ATIVO: "SIM",
          SETOR: 7,
          NIVEL: "ADMIN",
        },
        { CODIGO: 43, NOME: "Bia", ATIVO: "SIM", SETOR: 7, NIVEL: "OPERADOR" },
        { CODIGO: 44, NOME: "Rui", ATIVO: "NAO", SETOR: 7, NIVEL: "OPERADOR" },
        { CODIGO: 45, NOME: "Caio", ATIVO: "SIM", SETOR: 9, NIVEL: "OPERADOR" },
      ]),
    );
  });
  const library: FlowLibrary = {
    active: {
      name: "Fluxo em uso",
      source: "legacy",
      flowId: null,
      revision: null,
      fingerprint: "a".repeat(64),
      steps,
    },
    flows: [],
    stepTypes: ["CHECK_USER_ONLINE", "CHECK_LOALTY", "CHECK_AVAILABLE_USERS", "SEND_TO_ADMIN"],
  };
  await page.route("**/api/wallets/manage*", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null } }),
  );
  const flowsPath = new RegExp(`/message-flow-studio/sectors/${sector}/flows(?:/12)?$`);
  await page.route(flowsPath, (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: library });
    const body = route.request().postDataJSON();
    const draft: StudioFlow = { ...body, id: 12, revision: (body.revision ?? 0) + 1 };
    library.flows = [draft];
    saved.push(body.steps);
    return route.fulfill({ status: route.request().method() === "POST" ? 201 : 200, json: draft });
  });
  await page.goto("/odim?mode=message-flows&route=/nova/odim/message-flows");
  await page.getByRole("combobox", { name: "Setor", exact: true }).selectOption(sector);
  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  return saved;
}

test("reabre a origem de uma consulta e permite trocar pelo operador do setor sem perder as saídas", async ({
  page,
}) => {
  const saved = await openEditor(page, "7", [
    oldStep,
    { type: "SEND_TO_ADMIN", stepNumber: 2 },
    { type: "SEND_TO_ADMIN", stepNumber: 3 },
  ]);
  const operator = page.getByRole("combobox", { name: "Operador a verificar" });
  const field = page.getByRole("textbox", { name: "Campo que contém o código do operador" });
  const save = page.getByRole("button", { name: "Salvar rascunho" });
  await expect(operator).toHaveValue("field");
  await expect(field).toHaveValue(legacyField);
  await expect(field).toHaveAccessibleDescription(/customerData\.OPERADOR/);
  await field.fill("");
  await expect(field).toBeVisible();
  await field.fill(legacyField);
  await page.getByLabel("Nome do fluxo").fill("Atendimento");
  await save.click();
  await expect(page.getByText(/Rascunho salvo · revisão 1/)).toBeVisible();
  expect(saved[0][0]).toEqual(oldStep);

  await expect(operator.getByRole("option", { name: /Lia/ })).toHaveAttribute("value", "42");
  await expect(operator.getByRole("option", { name: /Rui/ })).toHaveCount(0);
  await operator.selectOption("42");
  await expect(field).toHaveCount(0);
  await save.click();
  await expect(page.getByText(/Rascunho salvo · revisão 2/)).toBeVisible();
  expect(saved[1][0]).toEqual({ ...oldStep, config: { sourceNote: "preservar", userId: 42 } });
  await expect(operator).toHaveValue("42");

  await operator.selectOption("field");
  await field.fill("agendamentos.0.OPERADOR");
  await save.click();
  await expect(page.getByText(/Rascunho salvo · revisão 3/)).toBeVisible();
  expect(saved[2][0]).toEqual({
    ...oldStep,
    config: { sourceNote: "preservar", userIdField: "agendamentos.0.OPERADOR" },
  });
});

test("um rascunho legado com campo vazio começa na escolha por nome até o usuário optar pela consulta", async ({
  page,
}) => {
  await openEditor(page, "7", [{ ...oldStep, config: { userIdField: "" } }]);
  const operator = page.getByRole("combobox", { name: "Operador a verificar" });
  const field = page.getByRole("textbox", { name: "Campo que contém o código do operador" });
  await expect(operator).toHaveValue("");
  await expect(field).toHaveCount(0);
  await operator.selectOption("field");
  await field.fill("consulta.OPERADOR");
  await field.fill("");
  await expect(operator).toHaveValue("field");
  await expect(field).toBeFocused();
});

test("uma nova verificação em setor sem operadores oferece a origem avançada por teclado", async ({
  page,
}) => {
  await openEditor(page, "8", [{ type: "SEND_TO_ADMIN", stepNumber: 1 }]);
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tipo de etapa").selectOption("CHECK_USER_ONLINE");
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  const operator = page.getByRole("combobox", { name: "Operador a verificar" });
  await expect(operator).toHaveValue("");
  await expect(
    operator.getByRole("option", { name: "Nenhum operador ativo neste setor" }),
  ).toHaveCount(1);
  await expect(operator.getByRole("option", { name: /Lia/ })).toHaveCount(0);
  const field = page.getByRole("textbox", { name: "Campo que contém o código do operador" });
  await expect(field).toHaveCount(0);
  await operator.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Tab");
  await expect(operator).toHaveValue("field");
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(/customerData\.OPERADOR/);
});

test("define um caminho para a agenda pública e suas exceções de distribuição", async ({
  page,
}) => {
  const loyalty: StudioStep = { type: "CHECK_LOALTY", stepNumber: 1, nextStepId: 3 };
  const distribute: StudioStep = {
    type: "CHECK_AVAILABLE_USERS",
    stepNumber: 2,
    nextStepId: 3,
    config: { excludedUserIds: [99], sourceNote: "preservar" },
  };
  const admin: StudioStep = { type: "SEND_TO_ADMIN", stepNumber: 3 };
  const saved = await openEditor(page, "7", [loyalty, distribute, admin]);
  const selectedStep = page.getByLabel("Etapa selecionada");
  const publicAgenda = page.getByLabel("Se o cliente estiver na agenda pública");
  await expect(publicAgenda).toHaveValue("");
  await publicAgenda.selectOption("2");
  await expect(page.getByLabel("Próxima etapa")).toHaveValue("3");
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.getByRole("button", { name: /Verificar fidelização.*Agenda pública → #2/ })).toBeVisible();

  await selectedStep.selectOption("2");
  await expect(publicAgenda).toHaveCount(0);
  const exclusions = page.getByRole("group", { name: "Operadores excluídos da distribuição" });
  const absent = exclusions.getByRole("checkbox", { name: /#99/ });
  const lia = exclusions.getByRole("checkbox", { name: /Lia/ });
  const bia = exclusions.getByRole("checkbox", { name: /Bia/ });
  const save = page.getByRole("button", { name: "Salvar rascunho" });

  await expect(absent).toBeChecked();
  await expect(exclusions.getByRole("checkbox", { name: /Rui|Caio/ })).toHaveCount(0);
  await lia.focus();
  await page.keyboard.press("Space");
  await expect(lia).toBeChecked();
  await bia.check();

  await selectedStep.selectOption("3");
  await expect(exclusions).toHaveCount(0);
  await selectedStep.selectOption("2");
  await expect(bia).toBeChecked();
  await save.click();
  await expect(page.getByText(/Rascunho salvo · revisão 1/)).toBeVisible();
  const updatedLoyalty = { ...loyalty, connections: { onPublicAgenda: 2 } };
  expect(saved[0]).toEqual([
    updatedLoyalty,
    { ...distribute, config: { excludedUserIds: [99, 42, 43], sourceNote: "preservar" } },
    admin,
  ]);

  await selectedStep.selectOption("2");
  await absent.click();
  await expect(absent).toHaveCount(0);
  await lia.uncheck();
  await bia.uncheck();
  await save.click();
  await expect(page.getByText(/Rascunho salvo · revisão 2/)).toBeVisible();
  expect(saved[1]).toEqual([
    updatedLoyalty,
    { ...distribute, config: { sourceNote: "preservar" } },
    admin,
  ]);
});
