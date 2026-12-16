import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const chooseConfiguration = async (page: import("@playwright/test").Page, name: string) => {
  await page.getByRole("textbox", { name: "Encontrar configuração", exact: true }).fill(name);
  await page.getByRole("button", { name, exact: true }).click();
};

const featureSection = (page: import("@playwright/test").Page) =>
  page
    .getByRole("navigation", { name: "Áreas de configuração" })
    .getByRole("button", { name: "Features", exact: true });

test.beforeEach(async ({ request, page }) => {
  await request.post("/__fixture/reset", { data: {} });
  if (process.env.ADMIN_REAL_API === "1") {
    const bootstrap = await page.request.post("/infotec/admin/api/session", {
      headers: {
        origin: "http://127.0.0.1:4194",
        authorization: "Bearer fixture-admin",
        "Content-Type": "application/json",
      },
      data: {},
    });
    expect(bootstrap.status()).toBe(200);
  }
  await page.goto("/infotec/admin/");
  await expect(page.getByRole("heading", { name: "Parâmetros dos tenants" })).toBeVisible();
  await page.getByRole("combobox", { name: "Tenant de destino", exact: true }).fill("Infotec");
  await page.getByRole("option", { name: "Infotec (infotec)", exact: true }).click();
  await expect(featureSection(page)).toBeEnabled();
});

test("loads independent assets and allows all areas without Next", async ({ page, request }) => {
  await page.screenshot({ path: "test-results/admin-console-desktop.png", fullPage: true });
  expect((await request.get("/infotec")).status()).toBe(404);
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map((item) => item.name)
        .filter((name) => /\.(js|css|woff2)/.test(name))
        .every((name) => new URL(name).pathname.startsWith("/infotec/admin/")),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Saúde dos tenants", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saúde dos tenants", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await expect(page.getByText("homolog-users-service", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Logs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Logs", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Processo", exact: true }).click();
  await page.getByRole("option", { name: "homolog-users-service" }).click();
  await page.getByRole("button", { name: "Consultar logs" }).click();
  await expect(page.locator("pre")).toContainText("<script>alert('x')</script>");
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Histórico de alterações" })).toBeVisible();
});

test("lists queue executions by homolog tenant and opens SQL in a dialog on demand", async ({ page }) => {
  const received: string[] = [];
  const list = "/infotec/admin/api/environments/homolog/tenants/infotec/telephony-queue-consultations";
  const first = {
    id: "72",
    at: "2026-12-10T14:00:00Z",
    source: "attendance",
    actorId: 31,
    resultCount: 2,
    filterKinds: ["erpCode", "scheduledDays"],
    hasStatements: true,
  };
  const sql = `SELECT CODIGO FROM clientes WHERE COD_ERP = ?${" AND RAZAO LIKE ?".repeat(8)}`;
  const firstLine = String.raw`SELECT CODIGO FROM clientes WHERE COD_ERP = 'ERP-31' AND RAZAO LIKE '%D\'Ávila & Filhos <loja> €?%'`;
  const longClause = "\t" + "AND CODIGO > 0 ".repeat(12);
  const expanded = `${firstLine}\n${longClause}\r\nAND ATIVO = 'SIM'\r`;
  const countSql = "SELECT COUNT(*) FROM clientes WHERE COD_ERP = '🧪'\n\n";
  const detailsSql = "SELECT RAZAO FROM clientes WHERE CODIGO = ?";
  const oldUpdateSql = " \nupdate campanhas_clientes SET CONCLUIDO = ? WHERE CODIGO = ?";
  const reserveSql = "UPDATE campanhas_clientes AS agenda\n"
    + "JOIN (SELECT CODIGO FROM fila_priorizada LIMIT 1) AS candidato ON agenda.CODIGO = candidato.CODIGO\n"
    + "SET agenda.CONCLUIDO = 'SIM'";
  const overdueSql = reserveSql + "\nWHERE agenda.DATA_HORA_FIM < CURRENT_TIMESTAMP";
  await page.route(/\/telephony-queue-consultations(?:\/\d+)?(?:\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    received.push(url.pathname + url.search);
    expect(route.request().method()).toBe("GET");
    if (url.pathname === list + "/72") {
      return route.fulfill({ json: { data: {
        id: "72",
        operation: "reservation",
        statements: [
          { purpose: "candidate", sql, expandedSql: expanded, delphiFile: "q7.txt" },
          { purpose: "candidate", sql: overdueSql, expandedSql: overdueSql, delphiFile: "q-1.txt", reservesSchedule: true, matchedSchedules: 0 },
          { purpose: "candidate", sql: reserveSql, expandedSql: reserveSql, delphiFile: "q1.txt", reservesSchedule: true, matchedSchedules: 1 },
          { purpose: "count", sql: "SELECT COUNT(*) FROM clientes WHERE COD_ERP = ?", expandedSql: countSql },
          { purpose: "details", sql: detailsSql, delphiFile: "../invalid.txt" },
        ],
      } } });
    }
    if (url.pathname === list + "/70") {
      return route.fulfill({ json: { data: {
        id: "70",
        statements: [{ purpose: "page", sql }, { purpose: "details", sql: oldUpdateSql }, { purpose: "details", sql: detailsSql }],
      } } });
    }
    if (url.pathname === list + "/69") {
      return route.fulfill({ json: { data: {
        id: "69",
        operation: "preview",
        statements: [{ purpose: "candidate", sql, expandedSql: expanded }],
      } } });
    }
    if (url.pathname === list + "/68") {
      return route.fulfill({ json: { data: {
        id: "68",
        operation: "reservation",
        statements: [{ purpose: "candidate", sql, expandedSql: expanded, delphiFile: "q7.txt" }],
      } } });
    }
    if (url.pathname.includes("/cliente/")) {
      return route.fulfill({ json: { data: { items: [], next: null } } });
    }
    const before = url.searchParams.get("before");
    return route.fulfill({
      json: { data: {
        items: before ? [
          { ...first, id: "71", source: "attendance", hasStatements: false },
          { ...first, id: "70", source: "next-dial" },
          { ...first, id: "69", operation: "preview", hasUpdate: false },
          { ...first, id: "68", operation: "reservation", hasUpdate: false },
        ] : [{ ...first, operation: "reservation", hasUpdate: true }],
        next: before ? null : "historico|72",
      } },
    });
  });
  await page.getByRole("button", { name: "Logs", exact: true }).click();
  const source = page.getByRole("combobox", { name: /^Origem dos logs/ });
  await source.click();
  await page.getByRole("option", { name: "Consultas da fila", exact: true }).click();
  await expect(page.getByText("Selecione um tenant para ver as consultas da fila.")).toBeVisible();
  expect(received).toEqual([]);

  const tenant = page.getByRole("combobox", { name: "Tenant de destino", exact: true });
  await tenant.fill("Infotec");
  await page.getByRole("option", { name: "Infotec (infotec)", exact: true }).click();
  const table = page.getByRole("table", { name: "Execuções da fila" });
  await expect(table.getByText("Código ERP, Data do agendamento")).toBeVisible();
  await expect(table.getByRole("cell", { name: "Reserva da fila", exact: true })).toHaveCount(1);
  expect(received).toEqual([list]);
  const viewUpdate = table.getByRole("button", { name: "Ver UPDATE", exact: true });
  const dialog = page.getByRole("dialog", { name: "SQL da consulta", exact: true });
  await viewUpdate.click();
  const executionOrder = dialog.getByRole("list", { name: "Ordem de execução", exact: true });
  await expect(executionOrder.locator("strong")).toHaveText([
    "2. Seleção e reserva do agendamento", "3. Seleção e reserva do agendamento",
  ]);
  await expect(dialog.locator("pre")).toHaveText([overdueSql, reserveSql]);
  await expect(executionOrder.getByRole("button", { name: "Baixar q1.txt", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Ver todos os comandos", exact: true }).click();
  await expect(executionOrder.locator("strong")).toHaveText([
    "1. Seleção do próximo agendamento", "2. Seleção e reserva do agendamento",
    "3. Seleção e reserva do agendamento", "4. Contagem dos resultados", "5. Dados dos resultados",
  ]);
  await expect(dialog.getByText("Infotec", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Reserva da fila", { exact: true })).toBeVisible();
  await expect(dialog.locator("pre")).toHaveText([expanded, overdueSql, reserveSql, countSql, detailsSql]);
  await expect(executionOrder.getByRole("listitem").nth(1)
    .getByText("Agendas selecionadas: 0", { exact: true })).toBeVisible();
  await expect(executionOrder.getByRole("listitem").nth(2)
    .getByText("Agendas selecionadas: 1", { exact: true })).toBeVisible();
  await expect(dialog.locator("code loja")).toHaveCount(0);
  await expect(executionOrder.getByRole("listitem").nth(4)
    .getByText("Modelo SQL sem os valores dos parâmetros", { exact: true })).toBeVisible();
  await expect(executionOrder.getByText("Modelo SQL sem os valores dos parâmetros", { exact: true })).toHaveCount(1);
  await expect(executionOrder.getByText("q7.txt", { exact: true })).toBeVisible();
  await expect(executionOrder.getByText("../invalid.txt", { exact: true })).toHaveCount(0);
  const windowsFile = `${firstLine.replace("€", "\x80")}\r\n${longClause}\r\nAND ATIVO = 'SIM'\r\n`;
  const downloads = [
    ["q7.txt", Buffer.from(windowsFile, "latin1")],
    ["q1.txt", Buffer.from(
      "UPDATE campanhas_clientes AS agenda\r\n"
      + "JOIN (SELECT CODIGO FROM fila_priorizada LIMIT 1) AS candidato ON agenda.CODIGO = candidato.CODIGO\r\n"
      + "SET agenda.CONCLUIDO = 'SIM'\r\n", "ascii",
    )],
    ["consulta-4.txt", Buffer.from("SELECT COUNT(*) FROM clientes WHERE COD_ERP = '🧪'\r\n\r\n", "utf8")],
    ["consulta-5.txt", Buffer.from(detailsSql + "\r\n", "ascii")],
  ] as const;
  for (const [filename, bytes] of downloads) {
    const started = page.waitForEvent("download");
    await executionOrder.getByRole("button", { name: `Baixar ${filename}`, exact: true }).click();
    const download = await started;
    expect(download.suggestedFilename()).toBe(filename);
    expect(await readFile(await download.path())).toEqual(bytes);
  }
  await expect(table.locator("pre")).toHaveCount(0);
  expect(received).toEqual([list, list + "/72"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(viewUpdate).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await viewUpdate.click();
  await dialog.getByRole("button", { name: "Ver todos os comandos", exact: true }).click();
  const longStatement = dialog.locator("pre").first();
  await expect(longStatement).toHaveText(expanded);
  expect(await longStatement.evaluate((pre) => pre.scrollWidth > pre.clientWidth)).toBe(true);
  await longStatement.focus();
  await expect(longStatement).toBeFocused();
  const mobileBounds = await dialog.boundingBox();
  expect(mobileBounds?.width).toBeLessThanOrEqual(390);
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("button", { name: "Próxima página", exact: true }).click();
  await expect(table.getByText("SQL indisponível", { exact: true })).toBeVisible();
  const noSqlRow = table.getByRole("row").filter({ hasText: "SQL indisponível" });
  await expect(noSqlRow.getByRole("cell", { name: "Próxima ligação", exact: true })).toBeVisible();
  await expect(noSqlRow.getByRole("button", { name: "Ver SQL", exact: true })).toHaveCount(0);
  expect(received.at(-1)).toBe(list + "?before=historico%7C72");
  const historicalRow = table.getByRole("row").filter({
    has: page.getByRole("cell", { name: "Próxima ligação automática", exact: true }),
  });
  await historicalRow.getByRole("button", { name: "Ver SQL", exact: true }).click();
  await expect(executionOrder.locator("strong")).toHaveText(["1. Página de resultados", "2. UPDATE", "3. Dados dos resultados"]);
  await expect(dialog.getByText("Próxima ligação automática", { exact: true })).toBeVisible();
  await expect(dialog.locator("pre")).toHaveText([sql, oldUpdateSql, detailsSql]);
  await expect(dialog.getByText("Modelo SQL sem os valores dos parâmetros", { exact: true })).toHaveCount(3);
  await dialog.getByRole("button", { name: "Ver UPDATE", exact: true }).click();
  await expect(executionOrder.locator("strong")).toHaveText(["2. UPDATE"]);
  await expect(dialog.getByRole("button", { name: "Baixar consulta-2.txt", exact: true })).toBeVisible();
  expect(received.at(-1)).toBe(list + "/70");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  const previewRow = table.getByRole("row").filter({
    has: page.getByRole("cell", { name: "Prévia da fila", exact: true }),
  });
  await previewRow.getByRole("button", { name: "Ver SQL", exact: true }).click();
  await expect(dialog.getByText("Prévia da fila", { exact: true })).toBeVisible();
  await expect(executionOrder.locator("strong")).toHaveText(["1. Seleção do próximo agendamento"]);
  await expect(dialog.getByRole("button", { name: "Baixar consulta-1.txt", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ver UPDATE", exact: true })).toHaveCount(0);
  expect(received.at(-1)).toBe(list + "/69");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  const resumedRow = table.getByRole("row").filter({
    has: page.getByRole("cell", { name: "Reserva da fila", exact: true }),
  });
  await resumedRow.getByRole("button", { name: "Ver SQL", exact: true }).click();
  await expect(dialog.getByText("Nenhum UPDATE foi registrado nesta execução.", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ver UPDATE", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Baixar q7.txt", exact: true })).toBeVisible();
  expect(received.at(-1)).toBe(list + "/68");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Página anterior", exact: true }).click();
  await expect(viewUpdate).toHaveCount(1);
  await expect(viewUpdate).toBeVisible();
  expect(received.at(-1)).toBe(list);
  await expect(table.locator("pre")).toHaveCount(0);

  await tenant.fill("Cliente");
  await page.getByRole("option", { name: "Cliente (cliente)", exact: true }).click();
  await expect(page.getByText("Nenhuma consulta nos últimos sete dias.")).toBeVisible();
  expect(received.at(-1)).toContain("/tenants/cliente/telephony-queue-consultations");

  await page.getByRole("combobox", { name: "Ambiente de destino" }).click();
  await page.getByRole("option", { name: "Produção", exact: true }).click();
  await source.click();
  await expect(page.getByRole("option", { name: "Consultas da fila", exact: true })).toHaveCount(0);
  expect(received.every((url) => url.includes("/environments/homolog/"))).toBe(true);
});

test("selects, saves, reloads and clears the operational log permissions by tenant", async ({
  page,
}) => {
  const key = "CRM_OPERATIONAL_LOG_ALLOWED_USER_IDS";
  const source = "operational-log";
  const label = "Retenção do log operacional";
  const field = "Usuários autorizados";
  const values: Record<string, number[]> = { infotec: [99], cliente: [] };
  const changes: number[][] = [];
  await page.route("**/environments/*/sources", async (route) => {
    const original = await route.fetch();
    const body = await original.json();
    if (!body.sources.some((item: { id: string }) => item.id === source)) {
      body.sources.push({ id: source, label, category: "CRM", available: true });
    }
    await route.fulfill({ response: original, json: body });
  });
  await page.route(/\/tenants\/[^/]+\/settings\/operational-log(?:\?|$)/, async (route) => {
    const request = route.request();
    const tenant = new URL(request.url()).pathname.split("/").at(-3)!;
    const save = request.method() === "PATCH" ? request.postDataJSON() : null;
    if (save) {
      expect(save.changes).toEqual([{ key, action: "set", value: expect.any(Array) }]);
      values[tenant] = save.changes[0].value;
      changes.push(values[tenant]);
    }
    const snapshot = {
      tenant,
      source,
      revision: `r${changes.length}`,
      values: { [key]: values[tenant] },
      catalog: [
        {
          key,
          label: field,
          category: "Log operacional",
          type: "multi-select",
          options:
            tenant === "infotec"
              ? [
                  { label: "Ana", value: 21 },
                  { label: "José", value: 41 },
                ]
              : [{ label: "Marta", value: 21 }],
          defaultValue: [],
          applyMode: "dynamic",
        },
      ],
    };
    await route.fulfill({
      status: save ? 202 : 200,
      json: save
        ? {
            operationId: save.operationId,
            state: "COMMITTED",
            result: { revision: snapshot.revision, application: { state: "applied" } },
          }
        : snapshot,
    });
  });
  await page.reload();
  await chooseConfiguration(page, label);
  const selector = page.getByRole("combobox", { name: field, exact: true });
  const setting = page.getByTestId(`setting-${key}`);
  const clear = setting.getByRole("button", { name: "Limpar seleção" });
  const save = page.getByRole("button", { name: "Salvar alterações" });
  const confirm = page.getByRole("button", { name: "Confirmar salvamento" });
  const expectReloadAfterSave = () =>
    page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        response.url().includes(`/tenants/infotec/settings/${source}`),
    );
  await expect(setting).toContainText("Usuário #99 (indisponível)");
  await selector.fill("jose");
  await page.getByRole("option", { name: "José", exact: true }).click();
  await expect(save).toBeDisabled();
  await expect(setting).toContainText("Remova os usuários indisponíveis antes de salvar.");
  await clear.click();
  await selector.fill("jose");
  await page.getByRole("option", { name: "José", exact: true }).click();
  await selector.fill("ana");
  await page.getByRole("option", { name: "Ana", exact: true }).click();
  await save.click();
  await Promise.all([expectReloadAfterSave(), confirm.click()]);
  await expect(setting).toContainText("Ana");
  await expect(save).toBeDisabled();
  expect(changes).toEqual([[21, 41]]);

  await page.reload();
  await expect(setting).toContainText("Ana");
  await expect(setting).toContainText("José");
  await page.getByRole("combobox", { name: "Tenant de destino", exact: true }).fill("Cliente");
  await page.getByRole("option", { name: "Cliente (cliente)", exact: true }).click();
  await selector.click();
  await expect(page.getByRole("option", { name: "Marta", exact: true })).toBeVisible();
  await expect(setting).not.toContainText("Ana");
  await page.getByRole("combobox", { name: "Tenant de destino", exact: true }).fill("Infotec");
  await page.getByRole("option", { name: "Infotec (infotec)", exact: true }).click();
  await expect(setting).toContainText("Ana");
  await selector.focus();
  await clear.click();
  await save.click();
  await Promise.all([expectReloadAfterSave(), confirm.click()]);
  await expect(setting).not.toContainText("Ana");
  await expect(save).toBeDisabled();
  expect(changes).toEqual([[21, 41], []]);
  await page.reload();
  await expect(selector).toBeVisible();
  await expect(setting).not.toContainText("Ana");
});

test("shows both resource types, partial failures and the selected environment", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Saúde dos tenants", exact: true }).click();
  const infotec = page.getByRole("article", { name: "Infotec", exact: true });
  const otherTenant = page.getByRole("article", { name: "Cliente", exact: true });
  const whatsapp = infotec.getByRole("article", { name: "Comercial de homologação", exact: true });
  await expect(infotec.getByText("Conectado", { exact: true })).toBeVisible();
  await expect(infotec.getByRole("article", { name: "Agente #7", exact: true })).toContainText(
    "Em execução",
  );
  await expect(whatsapp).toContainText("Última evidência");
  await expect(whatsapp).toContainText("Sem confirmação");
  await expect(otherTenant).toContainText("Canal oficial");
  await expect(otherTenant.getByText("Aceito pelo provedor", { exact: true })).toBeVisible();
  await expect(otherTenant.getByText("Sem resposta", { exact: true })).toBeVisible();
  await expect(otherTenant).toContainText("Não foi possível consultar os agentes de arquivos.");

  await page.route("**/homolog/tenants/infotec/health", (route) =>
    route.fulfill({ status: 503, json: { message: "raw-fixture-internal-error" } }),
  );
  await page.getByRole("button", { name: "Atualizar agora" }).click();
  await expect(infotec.getByRole("alert")).toContainText("última consulta bem-sucedida");
  await expect(whatsapp).toBeVisible();
  await expect(infotec).not.toContainText("raw-fixture-internal-error");

  const search = page.getByRole("searchbox", { name: "Buscar tenant por nome ou código" });
  await search.fill("infotéc");
  await expect(otherTenant).toHaveCount(0);
  await expect(infotec).toBeVisible();

  await page.getByRole("combobox", { name: "Ambiente de destino" }).click();
  await page.getByRole("option", { name: "Produção", exact: true }).click();
  await expect(whatsapp).toHaveCount(0);
  await expect(
    infotec.getByRole("heading", { name: "Comercial de produção", exact: true }),
  ).toBeVisible();
  await expect(infotec.getByText("Entrega confirmada", { exact: true })).toBeVisible();
  await expect(infotec.getByRole("alert")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(infotec.getByRole("heading", { name: "Agente #7", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("refreshes the visible page and stops polling when the area closes", async ({ page }) => {
  await page.clock.install();
  const tenants = Array.from({ length: 7 }, (_, index) => ({
    id: `tenant-${index + 1}`,
    name: `Tenant ${index + 1}`,
  }));
  const checks: string[] = [];
  const check = { status: "not_configured", checkedAt: null };
  await page.route("**/homolog/tenants", (route) => route.fulfill({ json: { tenants } }));
  await page.route("**/homolog/tenants/*/health", (route) => {
    const tenant = tenants.find(({ id }) => route.request().url().endsWith(`/${id}/health`));
    if (!tenant) return route.fallback();
    checks.push(tenant.id);
    return route.fulfill({
      json: {
        tenant,
        database: check,
        files: { service: check, defaultStorage: check, agents: [] },
        whatsapp: { status: check, clients: [] },
      },
    });
  });

  await page.getByRole("button", { name: "Saúde dos tenants", exact: true }).click();
  await expect(page.getByText("7 tenants", { exact: true })).toBeVisible();
  expect(checks).toHaveLength(6);
  expect(checks).not.toContain("tenant-7");

  await page.getByRole("button", { name: "Ir à página 2", exact: true }).click();
  await expect(page.getByRole("article", { name: "Tenant 7", exact: true })).toContainText(
    "Não configurado",
  );
  expect(checks.slice(6)).toEqual(["tenant-7"]);
  await page.clock.fastForward(61_000);
  await expect.poll(() => checks.slice(6)).toEqual(["tenant-7", "tenant-7"]);

  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await page.clock.fastForward(61_000);
  expect(checks).toHaveLength(8);
});

test("requires an explicit target and remembers only selected IDs across areas", async ({
  page,
}) => {
  await page.evaluate(() => sessionStorage.clear());
  const reads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/settings/")) reads.push(request.url());
  });
  await page.reload();
  await expect(page.getByText("Escolha uma empresa para começar", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "WhatsApp e atendimento", exact: true }),
  ).toBeDisabled();
  expect(reads).toHaveLength(0);
  const tenant = page.getByRole("combobox", { name: "Tenant de destino", exact: true });
  await tenant.fill("Cliente");
  await page.getByRole("option", { name: "Cliente (cliente)", exact: true }).click();
  await chooseConfiguration(page, "Agente padrão");
  await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
    "cliente · Empresa",
  );
  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await page.getByRole("button", { name: "Tenants", exact: true }).click();
  await expect(tenant).toHaveValue("Cliente (cliente)");
  await expect(page.getByRole("button", { name: "Agente padrão", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.getByText("Ambiente: Homologação", { exact: true })).toBeVisible();
  const stored = await page.evaluate(() =>
    Object.entries(sessionStorage).filter(([key]) => key.startsWith("inpulse-admin-selection:")),
  );
  expect(stored).toHaveLength(1);
  expect(JSON.parse(stored[0][1])).toEqual({ tenant: "cliente", source: "ai-agent" });
});

test("keeps a draft when a source change is cancelled and supports source search", async ({
  page,
}) => {
  await featureSection(page).click();
  await expect(featureSection(page)).toHaveAttribute("aria-current", "page");
  await page.getByRole("switch", { name: "Inteligência artificial", exact: true }).check();
  const search = page.getByRole("textbox", { name: "Encontrar configuração", exact: true });
  await search.fill("OPENAI");
  await expect(page.getByRole("button", { name: "Credencial OpenAI", exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Credencial OpenAI", exact: true }).click();
  await expect(
    page.getByRole("switch", { name: "Inteligência artificial", exact: true }),
  ).toBeChecked();
  await expect(search).toHaveValue("OPENAI");
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await search.fill("integracoes");
  await expect(page.getByRole("button", { name: "Armazenamento", exact: true })).toBeVisible();
  await search.fill("ai-agent");
  await expect(page.getByRole("button", { name: "Agente padrão", exact: true })).toBeVisible();
});

test("distinguishes unavailable, empty, editable and apply-only sources", async ({ page }) => {
  const sources = [
    { id: "whatsapp", label: "WhatsApp", category: "Atendimento", available: true },
    { id: "ai", label: "Recursos de IA", category: "IA", available: true },
    { id: "tenant", label: "Parâmetros do tenant", category: "Tenant", available: true },
    { id: "storage", label: "Armazenamento", category: "Integrações", available: true },
    { id: "crm", label: "CRM", category: "CRM", available: true },
    { id: "ami", label: "Conexão AMI", category: "Telefonia", available: true, applyOnly: true },
  ];
  await page.route("**/sources", (route) => route.fulfill({ json: { sources } }));
  await page.route("**/targets/whatsapp*", (route) =>
    route.fulfill({
      json: {
        targets: [],
        hasMore: false,
        unavailableReason: "Não há setores ou usuários disponíveis: runtime ausente.",
      },
    }),
  );
  await page.route("**/tenants/infotec/settings/*", (route) => {
    const source = new URL(route.request().url()).pathname.split("/").at(-1)!;
    if (source === "crm")
      return route.fulfill({
        status: 503,
        json: { message: "Fonte indisponível. Verifique a conexão CRM." },
      });
    const unavailable = ["whatsapp", "storage"].includes(source);
    return route.fulfill({
      json: {
        source,
        tenant: "infotec",
        revision: "r1",
        target: { scope: "INSTANCE" },
        catalog: ["tenant", "ami"].includes(source)
          ? []
          : [
              {
                key: "feature",
                label: "Recurso da fonte",
                description: "Recurso configurável",
                category: "Recursos",
                type: "boolean",
                readOnly: unavailable,
                applyMode: source === "ai" ? "dynamic" : "reload",
              },
            ],
        values: { feature: true },
        resources: [],
        unavailableReason: unavailable
          ? "Esta fonte não está preparada para este tenant."
          : undefined,
        application: { state: "pending", revision: "r1" },
      },
    });
  });
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "não está preparada" })).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Recurso da fonte", exact: true }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Aplicar versão salva", exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText("Aplicação pendente", { exact: false })).toHaveCount(0);
  await page.getByRole("combobox", { name: /^Escopo/ }).click();
  await page.getByRole("option", { name: "Setor", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "runtime ausente" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Setor", exact: true })).toBeDisabled();
  await chooseConfiguration(page, "Parâmetros do tenant");
  await expect(
    page.getByText("Nenhum parâmetro cadastrado ou classificado nesta fonte.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Selecione um registro acima", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aplicar versão salva", exact: true })).toHaveCount(
    0,
  );
  await chooseConfiguration(page, "Armazenamento");
  await expect(page.getByRole("alert").filter({ hasText: "não está preparada" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Armazenamento", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aplicar versão salva", exact: true })).toHaveCount(
    0,
  );
  await chooseConfiguration(page, "CRM");
  await expect(page.getByRole("alert").filter({ hasText: "Fonte indisponível" })).toContainText(
    "Infotec (infotec) · CRM",
  );
  await chooseConfiguration(page, "Recursos de IA");
  await expect(page.getByRole("checkbox", { name: "Recurso da fonte", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Aplicar versão salva", exact: true })).toHaveCount(
    0,
  );
  await chooseConfiguration(page, "Conexão AMI");
  await expect(
    page.getByRole("button", { name: "Aplicar versão salva", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Aplicar versão salva", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Homologação · Infotec (infotec) · Conexão AMI",
  );
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.screenshot({
    path: "test-results/admin-navigation-empty-and-apply.png",
    fullPage: true,
  });
});

test("keeps navigation usable on mobile and both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Alternar tema", exact: true }).click();
    await chooseConfiguration(page, "Credencial OpenAI");
    await expect(
      page.getByRole("button", { name: "Credencial OpenAI", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await expect(
      page.getByRole("textbox", { name: "Chave do provedor", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/admin-navigation-mobile-${theme}.png`,
      fullPage: true,
    });
  }
});

test("searches keys, saves typed changes and clears write-only secrets", async ({
  page,
  request,
}) => {
  const secret = page.getByRole("textbox", { name: "Chave do provedor", exact: true });
  await expect(secret).toHaveValue("");
  await secret.fill("fixture-new-secret");
  await featureSection(page).click();
  await expect(page.getByRole("tab", { name: "Features", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Chave do provedor" })).toHaveCount(0);
  await page.getByRole("switch", { name: "Inteligência artificial", exact: true }).check();
  await expect(page.getByRole("button", { name: "Aplicar versão salva" })).toHaveCount(0);
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toContainText("fixture-new-secret");
  await page.getByRole("button", { name: "Confirmar salvamento" }).click();
  await expect(page.getByRole("status")).toContainText("Nenhuma alteração pendente");
  await chooseConfiguration(page, "WhatsApp e atendimento");
  await expect(secret).toHaveValue("");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain("fixture-new-secret");
  const calls = (await (await request.get("/__fixture/state")).json()).calls;
  expect(calls).toHaveLength(1);
  expect(calls[0].body.changes).toEqual([
    { key: "feature_ai_enabled", action: "set", value: true },
    { key: "api_key", action: "set", value: "fixture-new-secret" },
  ]);
  await page.getByRole("button", { name: "Aplicar versão salva" }).click();
  await page.getByRole("button", { name: "Confirmar aplicação" }).click();
  await expect(page.getByText("Operação confirmada.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Buscar feature, chave ou descrição" })
    .fill("feature_ai_enabled");
  await expect(
    page.getByRole("switch", { name: "Inteligência artificial", exact: true }),
  ).toBeChecked();
  await expect(page.getByTestId("setting-timeout")).toHaveCount(0);
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  await expect(page.locator("tbody")).not.toContainText("[object Object]");
  await page
    .getByRole("row")
    .filter({ hasText: "2 campo(s)" })
    .getByRole("button", { name: "Ver detalhes" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Credencial substituída");
  await expect(page.getByRole("dialog")).not.toContainText("fixture-new-secret");
});

test("retains drafts on revision conflict and requires refresh before resaving", async ({
  page,
  request,
}) => {
  const number = page.getByRole("spinbutton", { name: "Tempo de espera", exact: true });
  await number.fill("4");
  await request.post("/__fixture/advance", { data: {} });
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar salvamento" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "A configuração mudou" })).toBeVisible();
  await expect(number).toHaveValue("4");
  await expect(page.getByRole("button", { name: "Salvar alterações", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await page.getByRole("button", { name: "Recarregar", exact: true }).click();
  await expect(number).toHaveValue("2");
});

test("reconciles an uncertain save without replaying the mutation", async ({ page, request }) => {
  await request.post("/__fixture/uncertain", { data: {} });
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await page.getByRole("switch", { name: "Inteligência artificial", exact: true }).check();
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar salvamento" }).click();
  await expect(page.getByText("Resultado a conferir", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar alterações", exact: true })).toBeDisabled();
  if (process.env.ADMIN_REAL_API === "1") await request.post("/__fixture/reconcile", { data: {} });
  await page.getByRole("button", { name: "Conferir resultado", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Nenhuma alteração pendente");
  expect((await (await request.get("/__fixture/state")).json()).calls).toHaveLength(1);
});

test("confirms a process stop and retains the console for recovery", async ({ page }) => {
  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await page.getByRole("button", { name: "Parar homolog-users-service", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Homologação · homolog-users-service");
  await page.getByRole("button", { name: "Confirmar ação" }).click();
  await expect(page.getByText("stopped", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Iniciar homolog-users-service", exact: true }),
  ).toBeEnabled();
});

test("preserves a dirty tenant target when navigation is cancelled and fits mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await page.getByRole("switch", { name: "Inteligência artificial", exact: true }).check();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Parâmetros dos tenants" })).toBeVisible();
  await expect(
    page.getByRole("switch", { name: "Inteligência artificial", exact: true }),
  ).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: "test-results/admin-console-mobile.png", fullPage: true });
});

test("denies an expired session before any editable settings load", async ({ page, request }) => {
  await request.post("/__fixture/reset", { data: { anonymous: true } });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Acesso administrativo" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("cancels an old tenant read when the target changes", async ({ page }) => {
  await page.route("**/tenants/cliente/settings/whatsapp*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue().catch(() => {});
  });
  const tenant = page.getByRole("combobox", { name: "Tenant de destino", exact: true });
  await tenant.fill("Cliente");
  await page.getByRole("option", { name: "Cliente (cliente)", exact: true }).click();
  await expect(page.getByLabel("Carregando parâmetros", { exact: true })).toBeVisible();
  await tenant.fill("Infotec");
  await page.getByRole("option", { name: "Infotec (infotec)", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
    "infotec · Empresa",
  );
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await expect(
    page.getByRole("switch", { name: "Inteligência artificial", exact: true }),
  ).toBeVisible();
});

test("keeps the current session when renewal is temporarily unavailable", async ({ page }) => {
  await page.route("**/session/renew", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"message":"Users indisponível"}',
    }),
  );
  await page.getByRole("button", { name: "Renovar sessão", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Não foi possível renovar" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Parâmetros dos tenants" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
    "infotec · Empresa",
  );
});

test("loads tenant-wide AI and discovers resource selectors from snapshots", async ({ page }) => {
  const source = page.getByRole("textbox", { name: "Encontrar configuração", exact: true });
  await source.fill("Agente padrão");
  await page.getByRole("button", { name: "Agente padrão", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
    "infotec · Empresa",
  );
  await expect(page.getByRole("combobox", { name: "Registro", exact: true })).toHaveCount(0);
  for (const label of ["Canais e provedores", "Armazenamento"]) {
    await source.fill(label);
    await page.getByRole("button", { name: label, exact: true }).click();
    const resource = page.getByRole("combobox", {
      name: label === "Armazenamento" ? "Armazenamento" : "Canal",
      exact: true,
    });
    await expect(resource).toBeVisible();
    await resource.click();
    await page.getByRole("option", { name: "Recurso comercial", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
      "infotec · Empresa",
    );
  }
});

test("acknowledges a permanently unknown operation locally without replay or backend status changes", async ({
  page,
  request,
}) => {
  await request.post("/__fixture/permanent", { data: {} });
  await page
    .getByRole("textbox", { name: "Chave do provedor", exact: true })
    .fill("discard-this-secret");
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await page.getByRole("switch", { name: "Inteligência artificial", exact: true }).check();
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar salvamento" }).click();
  await expect(page.getByText("Resultado a conferir", { exact: false })).toBeVisible();
  const first = (await (await request.get("/__fixture/state")).json()).calls[0];
  const originalId = first.body.operationId;
  await page.getByRole("button", { name: "Encerrar acompanhamento", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("continua indeterminado no histórico");
  await expect(dialog).not.toContainText("discard-this-secret");
  await dialog.getByRole("button", { name: "Encerrar acompanhamento", exact: true }).click();
  await chooseConfiguration(page, "WhatsApp e atendimento");
  await expect(page.getByRole("textbox", { name: "Chave do provedor", exact: true })).toHaveValue(
    "",
  );
  await expect(page.getByRole("status")).toContainText("Nenhuma alteração pendente");
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain(
    originalId,
  );
  await page.screenshot({ path: "test-results/admin-console-unknown-ack.png", fullPage: true });
  const tenant = page.getByRole("combobox", { name: "Tenant de destino", exact: true });
  await tenant.fill("Cliente");
  await page.getByRole("option", { name: "Cliente (cliente)", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nome de exibição", exact: true })).toHaveValue(
    "cliente · Empresa",
  );
  await page.getByRole("spinbutton", { name: "Tempo de espera", exact: true }).fill("3");
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar salvamento" }).click();
  await expect(page.getByRole("status")).toContainText("Nenhuma alteração pendente");
  const calls = (await (await request.get("/__fixture/state")).json()).calls;
  expect(calls).toHaveLength(2);
  expect(calls[1].body.operationId).not.toBe(originalId);
  expect(calls[1].body.revision).not.toBe(first.body.revision);
  expect(calls[1].body.changes).toEqual([{ key: "timeout", action: "set", value: 3 }]);
  const original = await (
    await page.request.get(`/infotec/admin/api/operations/${originalId}`)
  ).json();
  expect(original.state).toBe("UNKNOWN");
  await page.getByRole("button", { name: "Servidor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Servidor", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Acesso administrativo", exact: true }),
  ).toBeVisible();
});
