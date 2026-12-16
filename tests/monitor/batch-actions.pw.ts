import { expect, test, type Locator, type Page } from "@playwright/test";

function conversation(id: number, name: string, isFinished = false) {
  return {
    id,
    chatType: "wpp",
    contact: { id: id + 100, name },
    isFinished,
    sectorId: 1,
    userId: 2,
    priority: "NORMAL",
    startedAt: "2026-12-08T12:00:00Z",
    operational: { status: isFinished ? "finished" : "in_progress" },
  };
}

async function setup(page: Page, search = "") {
  const queries: { page: number; pageSize: number; filters: { searchText: string } }[] = [];
  await page.route("**/api/whatsapp/monitor/summary", (route) =>
    route.fulfill({ json: { data: {
      inProgress: 3, waitingAgent: 0, waitingCustomer: 0, unread: 0,
      overdue: 0, scheduled: 1, slaMinutes: 30,
    } } }),
  );
  await page.route("**/api/whatsapp/monitor/people", (route) =>
    route.fulfill({ json: { data: { page: 1, contacts: [], customers: [], hasNext: false } } }),
  );
  await page.route("**/api/whatsapp/monitor/search", async (route) => {
    const query = route.request().postDataJSON() as (typeof queries)[number];
    queries.push(query);
    const items = query.filters.searchText ? [conversation(11, "Bruna")] : query.page === 2
      ? [conversation(51, "Daniela")]
      : [
          conversation(11, "Bruna"),
          conversation(12, "Caio"),
          conversation(13, "Encerrado", true),
          { id: 11, chatType: "internal", users: [{ CODIGO: 2, NOME: "Equipe" }], operational: { status: "in_progress" } },
          { id: 12, contact: { id: 114, name: "Cliente agendado" }, operational: { status: "scheduled" } },
        ];
    await route.fulfill({ json: { data: {
      items, totalCount: query.filters.searchText ? 1 : 21, page: query.page, pageSize: query.pageSize,
    } } });
  });
  await page.goto(`/tests/monitor/index.html${search}`);
  await expect(page.getByRole("heading", { name: "Monitoria de conversas" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(5);
  return queries;
}

function selection(page: Page, name: string) {
  return page.getByRole("checkbox", { name: `Selecionar conversa de ${name}`, exact: true });
}

async function openBatchAction(page: Page, action: string) {
  await page.getByRole("button", { name: "Ações em lote" }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
  return page.getByRole("dialog");
}

async function choose(page: Page, dialog: Locator, label: string, option: string) {
  await dialog.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("limita a seleção aos atendimentos ativos da página e limpa ao trocar filtros ou página", async ({ page }) => {
  await setup(page);
  const visible = page.getByRole("checkbox", { name: "Selecionar conversas desta página" });
  const bruna = selection(page, "Bruna");
  const caio = selection(page, "Caio");
  await expect(page.getByRole("checkbox", { name: /^Selecionar conversa de / })).toHaveCount(2);
  await expect(selection(page, "Encerrado")).toHaveCount(0);
  await expect(selection(page, "Equipe")).toHaveCount(0);
  await expect(selection(page, "Cliente agendado")).toHaveCount(0);

  await bruna.check();
  await expect(visible).toHaveAttribute("aria-checked", "mixed");
  await visible.click();
  await expect(caio).toBeChecked();
  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await expect(bruna).toBeChecked();
  await expect(caio).toBeChecked();

  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(selection(page, "Daniela")).toBeVisible();
  await expect(selection(page, "Daniela")).not.toBeChecked();
  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(bruna).toBeVisible();
  await expect(bruna).not.toBeChecked();
  await expect(caio).not.toBeChecked();

  await bruna.check();
  await page.getByLabel("Pesquisar", { exact: true }).fill("Bruna");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(bruna).not.toBeChecked();
});

test("confirma a urgência em lote, aguarda cada resposta e identifica a falha parcial", async ({ page }) => {
  const requests: { id: number; priority: string }[] = [];
  let releaseFirst: () => void = () => { throw new Error("A primeira alteração ainda não chegou."); };
  await page.route(/\/api\/whatsapp\/chats\/\d+\/priority$/, async (route) => {
    expect(route.request().method()).toBe("PATCH");
    const id = Number(route.request().url().split("/").at(-2));
    const { priority } = route.request().postDataJSON();
    requests.push({ id, priority });
    if (id === 11) {
      await new Promise<void>((resolve) => { releaseFirst = resolve; });
      await route.fulfill({ json: { data: { id, priority } } });
    } else {
      await route.fulfill({ status: 409, json: { message: "Atendimento encerrado" } });
    }
  });
  await setup(page);
  await page.getByRole("checkbox", { name: "Selecionar conversas desta página" }).check();
  const dialog = await openBatchAction(page, "Alterar urgência");
  await expect(dialog).toContainText(/2 conversas/);
  await choose(page, dialog, "Urgência", "Alta");
  expect(requests).toEqual([]);
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect.poll(() => requests).toEqual([{ id: 11, priority: "HIGH" }]);
  releaseFirst();
  await expect(dialog).toContainText("Caio");
  await expect(dialog).toContainText("1 de 2 solicitações confirmadas.");
  await expect(dialog).toContainText("Sem confirmação");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  expect(requests).toEqual([{ id: 11, priority: "HIGH" }, { id: 12, priority: "HIGH" }]);
});

test("transfere sequencialmente e interrompe o lote ao trocar a empresa", async ({ page }) => {
  await setup(page);
  await page.getByRole("checkbox", { name: "Selecionar conversas desta página" }).check();
  const dialog = await openBatchAction(page, "Transferir atendimento");
  await choose(page, dialog, "Atendente", "Ana");
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([]);
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.monitorHarness.actions()))
    .toEqual([{ type: "transfer", chatId: 11 }]);
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await expect(dialog).toHaveCount(0);
  await page.evaluate(() => window.monitorHarness.complete());
  await expect(selection(page, "Bruna")).toBeVisible();
  await expect(selection(page, "Bruna")).not.toBeChecked();
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([{ type: "transfer", chatId: 11 }]);
});

test("finaliza as conversas selecionadas com o resultado escolhido e atualiza a lista", async ({ page }) => {
  const queries = await setup(page, "?batch-results");
  await page.getByRole("checkbox", { name: "Selecionar conversas desta página" }).check();
  const dialog = await openBatchAction(page, "Finalizar atendimento");
  await expect(dialog).toContainText(/2 conversas/);
  await dialog.getByRole("combobox", { name: "Resultado" }).click();
  await expect(page.getByRole("option", { name: "Agendar retorno" })).toHaveCount(0);
  await page.getByRole("option", { name: "Concluído", exact: true }).click();
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([]);
  const before = queries.length;
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.monitorHarness.actions()))
    .toEqual([{ type: "finish", chatId: 11 }]);
  await page.evaluate(() => window.monitorHarness.complete());
  await expect.poll(() => page.evaluate(() => window.monitorHarness.actions()))
    .toEqual([{ type: "finish", chatId: 11 }, { type: "finish", chatId: 12 }]);
  expect(queries).toHaveLength(before);
  await page.evaluate(() => window.monitorHarness.complete());
  await expect.poll(() => queries.length).toBeGreaterThan(before);
});

test("permite parar o lote após a solicitação em andamento", async ({ page }) => {
  await setup(page);
  await page.getByRole("checkbox", { name: "Selecionar conversas desta página" }).check();
  const dialog = await openBatchAction(page, "Transferir atendimento");
  await choose(page, dialog, "Atendente", "Ana");
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.monitorHarness.actions()))
    .toEqual([{ type: "transfer", chatId: 11 }]);

  await dialog.getByRole("button", { name: "Parar após esta conversa" }).click();
  await expect(dialog.getByRole("button", { name: "Aguardando a conversa atual" })).toBeDisabled();
  await page.evaluate(() => window.monitorHarness.complete());
  await expect(dialog).toContainText("1 de 2 solicitações confirmadas.");
  await expect(dialog).toContainText("Conversas sem tentativa: 1.");
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([{ type: "transfer", chatId: 11 }]);
});
