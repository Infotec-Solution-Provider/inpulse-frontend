import { expect, test } from "@playwright/test";
import type { BotTrigger, FlowLibrary } from "../../src/lib/services/message-flow-studio.service";

const bot = {
  botId: 33,
  name: "Recepção",
  channelName: "Atendimento SP",
  channelId: 33,
  version: 2,
  versionId: 123,
};
const fixture = "/odim?mode=message-flows&route=/nova/odim/message-flows";
const survey = { ...bot, botId: 43, name: "Pesquisa", version: 3, versionId: 125 };
test("início manual aguarda confirmação, repete a mesma chave após falha e oculta o comando em chat sem autorização", async ({
  page,
}) => {
  const ids: string[] = [];
  await page.route("**/triage/channels/33/chats/*/start", async (route) => {
    expect(route.request().headers().authorization).toBe("Bearer fixture-token");
    if (route.request().url().includes("/52/")) return route.fulfill({ status: 403, json: {} });
    if (route.request().method() === "GET")
      return route.fulfill({ json: { data: { available: true, bots: [bot, survey] } } });
    expect(route.request().postDataJSON().botId).toBe(survey.botId);
    ids.push(route.request().postDataJSON().requestId);
    return ids.length === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { data: { chatId: 51, started: true } } });
  });
  await page.goto("/odim?mode=manual-bot");
  const open = page.getByRole("button", { name: "Abrir início manual" });
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Iniciar bot", exact: true })).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Bot para iniciar" }).selectOption("43");
  await expect(dialog).toContainText("Pesquisa");
  expect(ids).toHaveLength(0);
  await dialog.getByRole("button", { name: "Iniciar bot", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Falha ao confirmar");
  await dialog.getByRole("button", { name: "Iniciar bot", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(ids[0]).toMatch(/^[a-f0-9-]{36}$/i);
  expect(ids[1]).toEqual(ids[0]);
  const denied = page.waitForResponse((response) => response.url().endsWith("/52/start"));
  await page.getByRole("button", { name: "Trocar atendimento" }).click();
  await denied;
  await expect(open).toHaveCount(0);
});
test("gestor simula e aplica os quatro gatilhos e testa a etapa de entrada no canal escolhido", async ({
  page,
}) => {
  const library: FlowLibrary = {
    flows: [],
    active: {
      source: "default",
      flowId: null,
      revision: null,
      name: "Entrada",
      fingerprint: "b".repeat(64),
      steps: [
        { stepNumber: 1, type: "START_BOT", config: {}, fallbackStepId: 2 },
        { stepNumber: 2, type: "SEND_TO_ADMIN" },
      ],
    },
    stepTypes: ["START_BOT", "SEND_TO_ADMIN"],
  };
  const observed: string[] = [];
  let saved: BotTrigger[] = [],
    savedFlow = false;
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "@test/parameters",
      JSON.stringify({
        feature_message_flow_editor_enabled: "true",
        enable_whatsapp_triage: "true",
      }),
    ),
  );
  await page.route("**/api/wallets/manage*", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null } }),
  );
  await page.route("**/api/whatsapp/contacts/customer?*", (route) =>
    route.fulfill({
      json: {
        data: [{ id: 11, name: "Lia", customerId: null, phone: "555100000011" }],
        pagination: { totalPages: 1 },
      },
    }),
  );
  await page.route("**/message-flow-studio/sectors/7/**", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer fixture-token");
    const path = new URL(request.url()).pathname.split("/sectors/7/")[1];
    if (path === "flows" && request.method() === "GET") return route.fulfill({ json: library });
    if (path === "bot-triggers" && request.method() === "GET")
      return route.fulfill({ json: { data: { bots: [bot, survey], rules: saved, revision: 7 } } });
    const data = request.postDataJSON();
    if (path === "bot-triggers/simulate") {
      expect(data.channelId).toBe(33);
      expect(data.rules.length).toBe(data.botId === 43 ? 5 : 4);
      if (data.type === "manual") expect([33, 43]).toContain(data.botId);
      expect(data.rules.find((r: BotTrigger) => r.type === "keyword").keywords).toEqual([
        "atenção",
        "vendas",
      ]);
      if (data.type === "keyword") expect(data.text).toBe("ATENCAO");
      observed.push(data.type);
      return route.fulfill({
        json: { data: { matched: true, bot: data.botId === 43 ? survey : bot } },
      });
    }
    if (path === "bot-triggers" && request.method() === "PUT") {
      expect(data.revision).toBe(7);
      saved = data.rules;
      return route.fulfill({ json: { data: { revision: 8, rules: saved, bots: [bot, survey] } } });
    }
    if (path === "simulate") {
      expect(data.channelId).toBe(33);
      expect(data.steps[0]).toMatchObject({
        type: "START_BOT",
        config: { botId: 43 },
        fallbackStepId: 2,
      });
      expect(data.steps[0].nextStepId).toBeUndefined();
      return route.fulfill({
        json: {
          status: "assigned",
          destination: { kind: "bot", id: 43, name: survey.name, version: 3 },
          reason: "Entrada configurada",
          observedAt: "2026-11-25T12:00:00Z",
          trace: [
            { stepNumber: 1, type: "START_BOT", nextStepNumber: null, reason: "Canal disponível." },
          ],
        },
      });
    }
    if (path === "flows" && request.method() === "POST") {
      savedFlow = true;
      return route.fulfill({ status: 201, json: { ...data, id: 29, revision: 1 } });
    }
    throw Error("Unexpected request " + path);
  });
  await page.goto(fixture);
  await page.getByLabel("Setor", { exact: true }).selectOption("7");
  await page.getByRole("button", { name: "Configurar gatilhos" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Bot e canal")).toHaveValue("33");
  for (const kind of ["Palavra-chave", "Início manual", "Transferência", "Encerramento"]) {
    await dialog.getByRole("checkbox", { name: new RegExp(kind) }).check();
  }
  await expect(dialog.getByText(/Informe pelo menos uma mensagem/)).toBeVisible();
  await dialog.getByLabel(/Mensagens que iniciam/).fill(" atenção \nvendas");
  await dialog.getByText("Simular um gatilho", { exact: true }).click();
  for (const kind of ["keyword", "manual", "transfer", "closed"]) {
    await dialog.getByLabel("Evento para simular").selectOption(kind);
    if (kind === "keyword") await dialog.getByLabel("Mensagem de exemplo").fill("ATENCAO");
    await dialog.getByRole("button", { name: "Testar gatilho" }).click();
    await expect(dialog.getByText(/Iniciaria Recepção/)).toBeVisible();
  }
  expect(saved).toHaveLength(0);
  expect(observed).toEqual(["keyword", "manual", "transfer", "closed"]);
  await dialog.getByLabel("Bot e canal").selectOption("43");
  await expect(dialog.getByRole("checkbox", { name: /Transferência/ })).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /Início manual/ }).check();
  await dialog.getByLabel("Evento para simular").selectOption("manual");
  await dialog.getByRole("button", { name: "Testar gatilho" }).click();
  await expect(dialog.getByText(/Iniciaria Pesquisa/)).toBeVisible();
  await dialog.getByRole("button", { name: "Salvar e aplicar gatilhos" }).click();
  await expect(page.getByText("5 gatilhos configurados em Atendimento.")).toBeVisible();
  await page.getByRole("button", { name: "Abrir fluxo em uso" }).click();
  await page.getByLabel("Bot publicado").selectOption("43");
  await expect(page.getByLabel("Se o bot estiver indisponível (obrigatório)")).toHaveValue("2");
  await expect(page.getByLabel("Próxima etapa")).toHaveCount(0);
  await page.getByRole("button", { name: "Simular fluxo" }).click();
  await page.getByRole("searchbox").fill("Lia");
  await page.getByRole("button", { name: /Lia.*Sem cliente vinculado/ }).click();
  await expect(
    page.getByLabel("Canal de entrada simulado").locator("option[value='33']"),
  ).toHaveCount(1);
  await page.getByLabel("Canal de entrada simulado").selectOption("33");
  await page.getByRole("button", { name: "Simular", exact: true }).click();
  await expect(page.getByText("Bot publicado · versão 3")).toBeVisible();
  await page.getByRole("button", { name: "Voltar ao editor" }).click();
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText(/Rascunho salvo · revisão 1/)).toBeVisible();
  expect(savedFlow).toBeTruthy();
});
