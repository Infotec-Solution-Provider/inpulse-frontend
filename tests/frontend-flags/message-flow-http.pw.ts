import { expect, test } from "@playwright/test";
import type {
  FlowLibrary,
  Integration,
  ResponseContract,
} from "../../src/lib/services/message-flow-studio.service";

test("cadastra uma integração, seleciona um campo da resposta e simula sucesso e falha", async ({
  page,
}) => {
  test.setTimeout(60_000);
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
    stepTypes: ["ASSIGN", "QUERY", "CONDITION", "SEND_TO_ADMIN"],
    fieldCatalog: [
      { path: "contact.phone", label: "Telefone do contato", type: "string" },
      { path: "contact.isOnlyAdmin", label: "Somente supervisores", type: "boolean" },
    ],
    httpIntegrationsAvailable: true,
  };
  const contract: ResponseContract = {
    mode: "example",
    schema: {
      type: "object",
      properties: {
        itens: {
          type: "array",
          items: { type: "object", properties: { codigo: { type: "number" } } },
        },
      },
    },
  };
  const integrations: Integration[] = [];
  const scenarios: unknown[] = [];
  const externalRequests: string[] = [];
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "@test/parameters",
      JSON.stringify({ feature_message_flow_editor_enabled: "true" }),
    ),
  );
  await page.route("https://api.example.test/**", (route) => {
    externalRequests.push(route.request().url());
    return route.abort();
  });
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
  await page.route("**/message-flow-studio/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname
      .split("/message-flow-studio/")[1]
      .replace(/^sectors\/7\//, "");
    if (path === "flows" && request.method() === "GET") return route.fulfill({ json: library });
    if (path === "integrations" && request.method() === "GET")
      return route.fulfill({ json: { available: true, integrations } });
    const body = request.postDataJSON();
    if (path === "integrations" && request.method() === "POST") {
      expect(body).toEqual({
        name: "Consulta de cadastro",
        method: "GET",
        url: "https://api.example.test/cadastro",
        authMode: "none",
        parameters: [{ name: "telefone", required: true }],
      });
      const saved = { ...body, id: 8, enabled: true, hasCredential: false };
      integrations.push(saved);
      return route.fulfill({ status: 201, json: saved });
    }
    if (path === "response-contract/preview") {
      expect(body).toEqual({ mode: "example", source: '{"itens":[{"codigo":42}]}' });
      return route.fulfill({ json: contract });
    }
    if (path === "flows" && request.method() === "POST") {
      expect(body.steps[0]).toMatchObject({
        type: "QUERY",
        stepNumber: 1,
        config: {
          operation: "httpLookup",
          integrationId: 8,
          storeAs: "dadosConsulta",
          bindings: { telefone: { kind: "field", path: "contact.phone" } },
          responseContract: contract,
        },
      });
      expect(body.steps[2].config.field).toBe("dadosConsulta.itens.0.codigo");
      return route.fulfill({ status: 201, json: { ...body, id: 12, revision: 1 } });
    }
    if (path === "simulate") {
      scenarios.push(body.scenario.httpSamples);
      return route.fulfill({
        json: {
          status: "assigned",
          destination: { kind: "admin", id: -1, name: "Administração do setor" },
          trace: [{ stepNumber: 1, type: "QUERY", nextStepNumber: 2, reason: "Retorno simulado." }],
          reason: "Destino previsto.",
          observedAt: "2026-12-09T12:00:00Z",
        },
      });
    }
    throw Error("Unexpected studio request " + path);
  });

  await page.goto("/odim?mode=message-flows&route=/nova/odim/message-flows", {
    waitUntil: "domcontentloaded",
  });
  await page.getByLabel("Setor", { exact: true }).selectOption("7");
  await page.getByRole("button", { name: "Integrações HTTP" }).click();
  await page.getByRole("button", { name: "Cadastrar integração" }).click();
  await page.getByLabel("Nome da integração").fill("Consulta de cadastro");
  await page.getByLabel("Endereço HTTPS").fill("https://api.example.test/cadastro");
  await page.getByRole("button", { name: "Adicionar parâmetro" }).click();
  await page.getByLabel("Nome do parâmetro 1").fill("telefone");
  await page.getByLabel("Obrigatório").check();
  await page.getByRole("button", { name: "Salvar integração" }).click();
  await expect(page.getByRole("button", { name: "Editar Consulta de cadastro" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();

  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("Tipo de etapa").selectOption({ label: "Consultar API HTTP" });
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("button", { name: "Subir", exact: true }).click();
  await page.getByLabel("Integração HTTP", { exact: true }).selectOption("8");
  await page.getByLabel("telefone (obrigatório)", { exact: true }).selectOption("field");
  const parameter = page.getByRole("combobox", { name: "Campo para telefone" });
  await parameter.fill("Telefone do contato");
  await page.getByRole("option", { name: /Telefone do contato/ }).click();
  await page.getByRole("button", { name: "Definir contrato" }).click();
  await page.getByLabel("Exemplo de resposta JSON").fill('{"itens":[{"codigo":42}]}');
  await page.getByRole("button", { name: "Ver campos" }).click();
  await expect(page.getByText("dadosConsulta.itens.0.codigo", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Aplicar contrato" }).click();
  await page.getByRole("button", { name: "Editar contrato" }).click();
  await expect(page.getByLabel("Formato do contrato")).toHaveValue("example");
  await expect(page.getByLabel("Exemplo de resposta JSON")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Aplicar contrato" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();

  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("Tipo de etapa").selectOption("CONDITION");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByLabel("Caminho se sim", { exact: true }).selectOption("2");
  await page.getByLabel("Caminho se não", { exact: true }).selectOption("2");
  await page.getByLabel("Etapa selecionada").selectOption("1");
  await page.getByLabel("Próxima etapa", { exact: true }).selectOption("3");
  await page.getByLabel("Etapa de contingência", { exact: true }).selectOption("2");
  await page.getByLabel("Etapa selecionada").selectOption("3");
  const field = page.getByRole("combobox", { name: "Campo do fluxo" });
  await field.fill("itens.0.codigo");
  await expect(page.getByRole("option", { name: /itens\.0\.codigo/ })).toBeVisible();
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(field).toHaveValue("dadosConsulta.itens.0.codigo");

  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText("Rascunho salvo · revisão 1.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Simular fluxo" }).click();
  await page.getByRole("searchbox").fill("Lia");
  await page.getByRole("button", { name: /Lia.*Sem cliente/ }).click();
  await page.getByText("Respostas HTTP simuladas", { exact: true }).click();
  const sample = page.getByLabel("Etapa 1 · Consultar API HTTP");
  await sample.selectOption("response");
  await page.getByLabel("Resposta JSON da etapa 1").fill("null");
  const simulate = page.getByRole("button", { name: "Simular", exact: true });
  await simulate.click();
  await expect(page.getByText("Consulta HTTP da etapa 1 · Resposta simulada")).toBeVisible();
  await sample.selectOption("failure");
  await simulate.click();
  await expect(page.getByText("Consulta HTTP da etapa 1 · Falha simulada")).toBeVisible();
  expect(scenarios).toEqual([{ 1: { kind: "response", value: null } }, { 1: { kind: "failure" } }]);
  expect(externalRequests).toEqual([]);
});
