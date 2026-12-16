import { expect, test, type Page } from "@playwright/test";
import type { SupervisorAiAction, SupervisorAiMessage, SupervisorAiSession } from "../../src/lib/types/sdk-local.types";

const testOrigin = "http://127.0.0.1:4232";
const instance = "infotec-fixture";
const user = {
  CODIGO: 23, NOME: "Gestora do teste", NOME_EXIBICAO: "Gestora do teste", NIVEL: "ADMIN",
  SETOR: 1, LOGIN: "fixture", ATIVO: "SIM",
};
const token = `fixture.${Buffer.from(JSON.stringify({ exp: 4102444800, instance, userId: user.CODIGO })).toString("base64url")}.fixture`;
const question = "Transfira o atendimento 42 para Ana";
const messageText = "Seu retorno ficou agendado para *amanhã* em https://example.com/retorno.";
const textQuestion = `Envie no atendimento 42: ${messageText}`;
const base = "/api/ai/supervisor-chat/sessions";
const sessionPath = `${base}/4`;
const actionPath = `${sessionPath}/actions/7`;
const date = "2026-12-02T13:00:00Z";
const session: SupervisorAiSession = {
  id: 4, instance, userId: user.CODIGO, title: "Turno de teste", status: "ACTIVE", mode: "STANDARD",
  createdAt: date, updatedAt: date, lastMessageAt: null,
};
const pendingAction: SupervisorAiAction = {
  id: 7, sessionId: 4, assistantMessageId: 21, instance, requestedByUserId: user.CODIGO,
  decidedByUserId: null, decidedByUserName: null, type: "TRANSFER_WHATSAPP_CHAT", status: "PENDING",
  label: "Transferir atendimento", payload: {}, result: null, errorMessage: null,
  revision: "revision-approved", expiresAt: "2026-12-02T13:15:00Z",
  preview: {
    title: "Transferir atendimento para operador",
    details: [{ label: "Atendimento", value: "42" }, { label: "Operador", value: "Ana" }],
    target: { kind: "whatsapp-chat", id: 42 },
  },
  confirmedAt: null, cancelledAt: null, executedAt: null, createdAt: date, updatedAt: date,
};

const crmDecisions = {
  "update-proposal": {
    type: "UPDATE_CRM_PROPOSAL",
    title: "Alterar valor da proposta",
    prompt: "Altere o valor da proposta 52 para R$ 1250,30",
    detail: { label: "Novo valor", value: "R$ 1250,30" },
    target: { kind: "crm-proposal", id: 52 },
    reviewReference: { label: "Proposta", value: "#52" },
    receiptReference: "Proposta #52",
    button: "Confirmar alteração do valor da proposta",
    result: { proposalId: 52, outcome: "applied", action: "UPDATE", value: "1250.30", status: "ATIVA" },
    success: "Valor da proposta alterado no CRM",
  },
  "cancel-proposal": {
    type: "CANCEL_CRM_PROPOSAL",
    title: "Cancelar proposta no CRM",
    prompt: "Cancele a proposta 52 porque o cliente mudou de ideia",
    detail: { label: "Motivo", value: "O cliente mudou de ideia" },
    target: { kind: "crm-proposal", id: 52 },
    reviewReference: { label: "Proposta", value: "#52" },
    receiptReference: "Proposta #52",
    button: "Confirmar cancelamento da proposta",
    result: { proposalId: 52, outcome: "applied", action: "CANCEL", status: "CANCELADA" },
    success: "Proposta cancelada no CRM",
  },
  "transfer-portfolio": {
    type: "TRANSFER_CRM_PORTFOLIO",
    title: "Transferir carteira de clientes",
    prompt: "Transfira os três clientes de Ana para Bruno",
    detail: { label: "Abrangência", value: "3 clientes com seus vínculos de carteira" },
    target: { kind: "crm-portfolio-destination", id: 22 },
    reviewReference: { label: "Operador de destino", value: "Bruno (#22)" },
    receiptReference: "Transferência #41",
    button: "Confirmar transferência de carteira",
    result: { transferId: 41, outcome: "applied", source: 11, destination: 22, customerCount: 3 },
    success: "Carteira transferida no CRM",
  },
} as const;

async function simulateServices(page: Page, scenario: "lost-confirmation" | "cancel" | "send-text" | keyof typeof crmDecisions, customerId?: number) {
  const textAction = scenario === "send-text";
  const crmAction = scenario === "update-proposal" || scenario === "cancel-proposal" || scenario === "transfer-portfolio"
    ? crmDecisions[scenario]
    : null;
  const prompt = crmAction?.prompt ?? (textAction ? textQuestion : question);
  const draft: SupervisorAiAction = crmAction ? {
    ...pendingAction,
    type: crmAction.type,
    label: crmAction.title,
    preview: {
      title: crmAction.title,
      details: [crmAction.reviewReference, crmAction.detail],
      target: crmAction.target,
    },
  } : textAction ? {
    ...pendingAction,
    type: "SEND_WHATSAPP_TEXT",
    label: "Enviar mensagem no WhatsApp",
    preview: {
      title: "Enviar mensagem de WhatsApp",
      details: [{ label: "Destinatário", value: "Contato sintético" }, { label: "Mensagem", value: messageText }],
      target: { kind: "whatsapp-chat", id: 42 },
    },
  } : pendingAction;
  const reply = crmAction ? "Preparei a ação solicitada no CRM." : textAction ? "Preparei a mensagem solicitada." : "Preparei a transferência solicitada.";
  let storedAction: SupervisorAiAction | null = null;
  let messages: SupervisorAiMessage[] = [];
  const requests: string[] = [];
  const decisions: unknown[] = [];
  const errors: string[] = [];
  let transfers = 0;
  let acceptedTexts = 0;

  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== testOrigin) return route.abort("blockedbyclient");
    if (!url.pathname.startsWith("/_fixture/")) return route.continue();
    const path = url.pathname.slice("/_fixture".length);
    const method = request.method();
    const send = (json: unknown) => route.fulfill({ json });
    if (path.startsWith(base)) {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      requests.push(`${method} ${path}`);
      if (path === base && method === "GET") return send({ data: [session] });
      if (path === sessionPath && method === "GET") {
        return send({ data: { session, messages, actions: storedAction ? [storedAction] : [] } });
      }
      if (path === `${sessionPath}/messages/stream` && method === "POST") {
        expect(request.postDataJSON()).toMatchObject({ message: prompt });
        if (customerId !== undefined) expect(request.postDataJSON().context).toEqual({ customerId });
        storedAction = draft;
        const userMessage: SupervisorAiMessage = { id: 20, sessionId: 4, role: "USER", content: prompt, createdAt: date, metadata: null };
        const assistantMessage: SupervisorAiMessage = {
          id: 21, sessionId: 4, role: "ASSISTANT", content: reply, createdAt: date, metadata: null,
        };
        messages = [userMessage, assistantMessage];
        return route.fulfill({
          contentType: "text/event-stream; charset=utf-8",
          body: [
            ["ready", { sessionId: 4 }],
            ["delta", { text: assistantMessage.content }],
            ["result", { session, userMessage, assistantMessage, actions: [draft], sources: [], reportPreview: null }],
          ].map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
        });
      }
      if (path === `${actionPath}/decision` && method === "POST") {
        decisions.push(request.postDataJSON());
        expect(storedAction?.status).toBe("PENDING");
        if (scenario === "cancel") {
          storedAction = { ...draft, status: "CANCELLED", cancelledAt: date, decidedByUserId: user.CODIGO, decidedByUserName: user.NOME };
          return send({ data: storedAction });
        }
        if (crmAction) {
          storedAction = {
            ...draft, status: "EXECUTED", confirmedAt: date, executedAt: date, decidedByUserId: user.CODIGO, decidedByUserName: user.NOME,
            operationId: "operation-crm-fixture", result: crmAction.result,
          };
          return send({ data: storedAction });
        }
        if (textAction) {
          acceptedTexts += 1;
          storedAction = {
            ...draft, status: "EXECUTED", confirmedAt: date, executedAt: date, decidedByUserId: user.CODIGO, decidedByUserName: user.NOME,
            operationId: "operation-text-42", result: { chatId: 42, clientId: 9, attemptKey: "fixture-key", messageId: 51, sendStatus: "QUEUED" },
          };
          return send({ data: storedAction });
        }
        transfers += 1;
        storedAction = {
          ...draft, status: "EXECUTED", confirmedAt: date, executedAt: date, decidedByUserId: user.CODIGO,
          decidedByUserName: user.NOME, operationId: "operation-transfer-42", result: { chatId: 42, toUserId: 8 },
        };
        // O servidor registrou o resultado, mas o navegador perdeu a resposta do POST.
        return route.abort("connectionreset");
      }
      if (path === actionPath && method === "GET") {
        if (textAction && storedAction?.result) {
          storedAction = { ...storedAction, result: { ...storedAction.result, sendStatus: "DELIVERED" } };
        }
        return send({ data: storedAction });
      }
      throw new Error(`Requisição inesperada do Assistente: ${method} ${path}`);
    }

    if (path === "/api/auth/refresh") return send({ data: { user, token } });
    if (path === "/api/auth/session") return send({ data: { userId: user.CODIGO, instance, sectorId: 1, role: user.NIVEL } });
    if (path.endsWith("/session/parameters")) {
      return send({ parameters: { feature_ai_enabled: "true", feature_ai_supervisor_enabled: "true" } });
    }
    if (path.endsWith("/session/chats") || path.endsWith("/session/changes")) {
      return send({ data: { chats: [], messages: [], syncCursor: "fixture", nextCursor: "fixture", hasMore: false } });
    }
    if (path.endsWith("/sectors")) return send({ data: [{ id: 1, name: "Atendimento" }] });
    if (path.endsWith("/notifications")) return send({ data: { notifications: [], totalCount: 0 } });
    if (path.includes("notification-preferences") || path.startsWith("/api/ai/tenant-config/")) return send({ data: {} });
    if (path === "/socket.io/") return route.fulfill({ status: 503 });
    return send({ data: [], page: { totalRows: 0, current: 1, totalPages: 1 } });
  });
  return { requests, decisions, errors, prompt, reply, transfers: () => transfers, acceptedTexts: () => acceptedTexts };
}

async function requestAction(page: Page, fixture: { prompt: string; reply: string }) {
  await page.goto(`/${instance}/ai-supervisor`);
  const composer = page.getByPlaceholder("Escreva sua pergunta…");
  await expect(composer).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(session.title).first()).toBeVisible();
  await composer.fill(fixture.prompt);
  await page.getByRole("button", { name: "Enviar mensagem", exact: true }).click();
  await expect(page.getByText(fixture.reply)).toBeVisible();
  await expect(page.getByRole("button", { name: "Revisar e confirmar" })).toBeEnabled();
}

test("recupera o comprovante por leitura quando a resposta da confirmação se perde", async ({ page }) => {
  const fixture = await simulateServices(page, "lost-confirmation");
  await requestAction(page, fixture);
  await page.getByRole("button", { name: "Revisar e confirmar" }).click();
  const review = page.getByRole("dialog", { name: "Transferir atendimento para operador" });
  await expect(review.getByText("Operador", { exact: true })).toBeVisible();
  await expect(review.getByText("Ana", { exact: true })).toBeVisible();
  await expect(review.getByText("42", { exact: true })).toBeVisible();
  expect(fixture.decisions).toEqual([]);
  expect(fixture.transfers()).toBe(0);
  await review.getByRole("button", { name: "Confirmar transferência" }).click();

  await expect(page.getByText("Operação operation-transfer-42")).toBeVisible();
  await expect(page.getByText("Ação executada", { exact: true })).toBeVisible();
  const actionRequests = [`POST ${actionPath}/decision`, `GET ${actionPath}`];
  expect(fixture.requests.filter((call) => call.includes("/actions/"))).toEqual(actionRequests);
  expect(fixture.decisions).toEqual([{ decision: "CONFIRM", revision: "revision-approved" }]);
  expect(fixture.transfers()).toBe(1);

  await page.reload();
  await expect(page.getByText("Operação operation-transfer-42")).toBeVisible();
  expect(fixture.requests.filter((call) => call.includes("/actions/"))).toEqual(actionRequests);
  expect(fixture.transfers()).toBe(1);
  expect(fixture.errors).toEqual([]);
});

test("usa o cliente indicado no link somente quando a pergunta é enviada", async ({ page }) => {
  const fixture = await simulateServices(page, "lost-confirmation", 19);
  await page.goto(`/${instance}/ai-supervisor?customerId=19`);
  await expect(page.getByText("Cliente #19", { exact: true })).toBeVisible();
  expect(fixture.requests).not.toContain(`POST ${sessionPath}/messages/stream`);

  await page.getByPlaceholder("Escreva sua pergunta…").fill(fixture.prompt);
  await page.getByRole("button", { name: "Enviar mensagem", exact: true }).click();
  await expect(page.getByText(fixture.reply)).toBeVisible();
  expect(fixture.requests.filter((request) => request.endsWith("/messages/stream"))).toEqual([`POST ${sessionPath}/messages/stream`]);
  expect(fixture.decisions).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test("cancela a proposta sem executar a transferência", async ({ page }) => {
  const fixture = await simulateServices(page, "cancel");
  await requestAction(page, fixture);
  await page.getByRole("button", { name: "Cancelar proposta" }).click();
  await expect(page.getByText("Proposta cancelada", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Revisar e confirmar" })).toHaveCount(0);
  expect(fixture.decisions).toEqual([{ decision: "CANCEL" }]);
  expect(fixture.transfers()).toBe(0);
  expect(fixture.errors).toEqual([]);
});

test("revisa o texto e o destinatário, enfileira uma vez e consulta a entrega", async ({ page }) => {
  const fixture = await simulateServices(page, "send-text");
  await requestAction(page, fixture);
  await page.getByRole("button", { name: "Revisar e confirmar" }).click();
  const review = page.getByRole("dialog", { name: "Enviar mensagem de WhatsApp" });
  await expect(review.getByText("Contato sintético", { exact: true })).toBeVisible();
  await expect(review.locator("strong")).toHaveText("amanhã");
  await expect(review.getByRole("link", { name: "https://example.com/retorno" })).toHaveAttribute("href", "https://example.com/retorno");
  expect(fixture.decisions).toEqual([]);
  await review.getByRole("button", { name: "Confirmar envio da mensagem" }).click();

  await expect(page.getByText("Mensagem enfileirada para envio", { exact: true })).toBeVisible();
  await expect(page.getByText("Entrega confirmada", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Atualizar entrega", exact: true }).click();
  await expect(page.getByText("Entrega confirmada", { exact: true })).toBeVisible();
  expect(fixture.decisions).toEqual([{ decision: "CONFIRM", revision: "revision-approved" }]);
  expect(fixture.acceptedTexts()).toBe(1);
  expect(fixture.requests.filter((call) => call.includes("/actions/"))).toEqual([`POST ${actionPath}/decision`, `GET ${actionPath}`]);
  expect(fixture.errors).toEqual([]);
});

for (const scenario of ["update-proposal", "cancel-proposal", "transfer-portfolio"] as const) {
  const action = crmDecisions[scenario];
  test(`revisa a ação no CRM e só executa ao clicar em ${action.button}`, async ({ page }) => {
    const fixture = await simulateServices(page, scenario);
    await requestAction(page, fixture);
    await expect(page.getByRole("button", { name: "Descartar solicitação" })).toBeVisible();
    await page.getByRole("button", { name: "Revisar e confirmar" }).click();
    const review = page.getByRole("dialog", { name: action.title });
    await expect(review.getByText(action.reviewReference.value, { exact: true })).toBeVisible();
    await expect(review.getByText(action.detail.value, { exact: true })).toBeVisible();
    expect(fixture.decisions).toEqual([]);
    await review.getByRole("button", { name: action.button, exact: true }).click();
    await expect(page.getByText(action.success, { exact: true })).toBeVisible();
    await expect(page.getByText(action.receiptReference, { exact: true })).toBeVisible();
    await expect(page.getByText("Operação operation-crm-fixture")).toBeVisible();
    expect(fixture.decisions).toEqual([{ decision: "CONFIRM", revision: "revision-approved" }]);
    expect(fixture.errors).toEqual([]);
  });
}
