import { expect, test } from "@playwright/test";
import type { FlowLibrary, StudioFlow, StudioStep } from "../../src/lib/services/message-flow-studio.service";

const fixture = "/odim?mode=message-flows&route=/nova/odim/message-flows";
const flag = { feature_message_flow_editor_enabled: "true" };
const steps: StudioStep[] = [
  { type: "CHECK_ONLY_ADMIN", stepNumber: 1, nextStepId: 2 },
  { type: "CHECK_LOALTY", stepNumber: 2, nextStepId: 3 },
  { type: "CHECK_AVAILABLE_USERS", stepNumber: 3, nextStepId: 4 },
  { type: "SEND_TO_ADMIN", stepNumber: 4 },
];

test("a direct link never loads sector data before an administrator receives the flag", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/message-flow-studio/**", async route => {
    calls.push(route.request().url());
    await route.fulfill({ status: 403, json: {} });
  });
  await page.goto(fixture);
  await expect(page.getByText("Funcionalidade indisponível para esta instância.")).toBeVisible();
  await page.evaluate(parameters => (window as any).flagTest.update({ user: { CODIGO: 8, NIVEL: "OPERADOR" }, parameters }), flag);
  await expect(page.getByText("Perfil sem acesso a esta funcionalidade.")).toBeVisible();
  await page.evaluate(() => (window as any).flagTest.update({ user: { CODIGO: 8, NIVEL: "ADMIN" }, loaded: false }));
  await expect(page.getByText("Carregando permissões...")).toBeVisible();
  expect(calls).toEqual([]);
});

test("an administrator sets up the incoming call condition, simulates it and activates the draft", async ({ page }) => {
  const callFlow: StudioStep[] = [{ type: "CONDITION", stepNumber: 1, connections: { onTrue: 4, onFalse: 2 } }, ...steps.slice(1)];
  const library: FlowLibrary = {
    flows: [], active: { source: "default", flowId: null, revision: null, name: "Fluxo padrão", steps: callFlow, fingerprint: "a".repeat(64) },
    stepTypes: callFlow.map(step => step.type),
  };
  let saves = 0, activations = 0;
  await page.addInitScript(parameters => sessionStorage.setItem("@test/parameters", JSON.stringify(parameters)), flag);
  await page.route("**/api/wallets/manage*", route => route.fulfill({ json: { data: [], nextCursor: null } }));
  await page.route("**/api/whatsapp/contacts/customer?*", route => route.fulfill({ json: {
    data: [{ id: 11, name: "Lia", customerId: null, phone: "555100000011" }], pagination: { totalPages: 1 },
  } }));
  await page.route("**/message-flow-studio/sectors/7/**", async route => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer fixture-token");
    const path = new URL(request.url()).pathname.split("/sectors/7/")[1];
    if (path === "flows" && request.method() === "GET") return route.fulfill({ json: library });
    const body = request.postDataJSON();
    if (path === "simulate") {
      expect(body.contactId).toBe(11);
      expect(body.steps).toHaveLength(4);
      expect(body.steps[0].config).toEqual({ field: "message.type", operator: "equals", value: "call_log:incoming" });
      expect(body.entryType).toBe("call");
      expect(body).not.toHaveProperty("messageBody");
      expect(body.scenario.loyaltyUserId).toBe(0);
      return route.fulfill({ json: { status: "assigned", destination: { kind: "admin", id: null, name: "Fila de administração" },
        reason: "Restrição do contato.", observedAt: "2026-11-25T12:00:00Z",
        trace: [{ stepNumber: 1, type: "CHECK_ONLY_ADMIN", nextStepNumber: null, reason: "Restrição do contato." }] } });
    }
    if (path === "flows" && request.method() === "POST") {
      saves++;
      const flow: StudioFlow = { ...body, id: 19, revision: 1 };
      library.flows.push(flow);
      return route.fulfill({ status: 201, json: flow });
    }
    if (path === "validate") return route.fulfill({ json: { valid: true, errors: [] } });
    if (path === "flows/19/activate") {
      expect(body).toEqual({ revision: 1, activeFingerprint: library.active.fingerprint });
      activations++;
      library.active = { ...library.flows[0], flowId: 19, source: "library", fingerprint: "b".repeat(64) };
      return route.fulfill({ json: library });
    }
    throw Error("Unexpected studio request " + path);
  });
  await page.goto(fixture);
  const sector = page.getByRole("combobox", { name: /setor/i });
  await sector.selectOption("7");
  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  await page.getByRole("button", { name: /Etapa 1,/ }).click();
  await page.getByRole("button", { name: "Usar condição de ligação recebida" }).click();
  await expect(page.getByLabel("Campo do fluxo")).toHaveValue("message.type");
  const node = page.getByRole("button", { name: /Etapa 4,/ });
  await node.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Etapa selecionada")).toHaveValue("4");
  await page.getByLabel("Nome do fluxo").fill("Triagem de teste");
  await page.getByRole("button", { name: /simular/i }).click();
  await page.getByLabel("Tipo de entrada").selectOption("call");
  await page.getByRole("searchbox").fill("Lia");
  await page.getByRole("button", { name: /Lia.*Sem cliente vinculado/ }).click();
  await page.getByText("Hipóteses do cenário", { exact: true }).click();
  await page.getByLabel("Fidelização", { exact: true }).selectOption({ label: "Agenda pública" });
  await page.getByRole("button", { name: "Simular", exact: true }).click();
  await expect(page.getByText("Fila de administração", { exact: true })).toBeVisible();
  await expect(page.getByText("Cliente na agenda pública", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Etapa 1,.*percorrida/ })).toBeVisible();
  await page.getByRole("button", { name: "Voltar ao editor" }).click();
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText(/Rascunho salvo · revisão 1/)).toBeVisible();
  expect(saves).toBe(1);
  expect(activations).toBe(0);
  await page.getByRole("button", { name: "Revisar e ativar" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Revisão válida.")).toBeVisible();
  await dialog.getByRole("button", { name: "Ativar fluxo" }).click();
  await expect(page.getByText("Fluxo ativado para Atendimento.")).toBeVisible();
  expect(activations).toBe(1);
});

test("a conflicting save keeps local changes and lets the admin save a separate flow", async ({ page }) => {
  const active: StudioFlow = { id: 19, name: "Fluxo de atendimento", revision: 2, steps };
  let latest = active;
  let copy: StudioFlow | undefined;
  await page.addInitScript(parameters => sessionStorage.setItem("@test/parameters", JSON.stringify(parameters)), flag);
  await page.route("**/api/wallets/manage*", route => route.fulfill({ json: { data: [], nextCursor: null } }));
  await page.route("**/message-flow-studio/sectors/7/**", async route => {
    switch (route.request().method()) {
      case "GET":
        return route.fulfill({ json: {
          active: { ...active, source: "library", flowId: 19, fingerprint: "a".repeat(64) },
          flows: [latest], stepTypes: steps.map(s => s.type),
        } });
      case "PUT":
        expect(route.request().postDataJSON().revision).toBe(2);
        latest = { ...active, revision: 3, name: "Alterado por outra pessoa" };
        return route.fulfill({ status: 409, json: { code: "FLOW_CONFLICT", message: "O fluxo mudou." } });
      case "POST":
        expect(new URL(route.request().url()).pathname.endsWith("/flows")).toBe(true);
        copy = { ...route.request().postDataJSON(), id: 20, revision: 1 };
        return route.fulfill({ status: 201, json: copy });
      default:
        throw Error("Unexpected studio request");
    }
  });
  await page.goto(fixture);
  await page.getByRole("combobox", { name: /setor/i }).selectOption("7");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByLabel("Nome do fluxo").fill("Edição local");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByLabel("Nome do fluxo")).toHaveValue("Edição local");
  await page.getByRole("button", { name: "Salvar como cópia" }).click();
  await expect(page.getByText(/Rascunho salvo · revisão 1/)).toBeVisible();
  expect(copy?.name).toContain("Edição local");
  expect(latest.name).toBe("Alterado por outra pessoa");
});
