import { expect, test, type Page } from "@playwright/test";
const base = "/tests/crm-marketing/index.html?panel=units";
const multiUnit = `${base}&multiUnit`;
type ListView = "Por unidade" | "Lista compacta";
function viewButton(page: Page, name: ListView) {
  return page
    .getByRole("group", { name: "Modo de exibição" })
    .getByRole("button", { name, exact: true });
}
async function expectView(page: Page, selected: ListView) {
  for (const name of ["Por unidade", "Lista compacta"] as const) {
    await expect(viewButton(page, name)).toHaveAttribute("aria-pressed", String(name === selected));
  }
}
const openCampaign = (page: Page, name: string) =>
  page.getByRole("link", { name: `Abrir ${name}`, exact: true });
const compactCampaigns = (page: Page) => page.getByRole("tab", { name: "Campanhas", exact: true });
const compactUnits = (page: Page) => page.getByRole("tab", { name: "Unidades", exact: true });

test("list preference survives reload and is isolated per instance and operator", async ({ page }) => {
  await page.goto(base);
  await expectView(page, "Por unidade");
  await viewButton(page, "Lista compacta").click();
  await expectView(page, "Lista compacta");
  // Navigation in this harness is virtual. Reloading the original URL omits any explicit view.
  await page.reload();
  await expectView(page, "Lista compacta");
  await expect(compactUnits(page)).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-b", "token-b", 7));
  await expectView(page, "Por unidade");
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "token-8", 8));
  await expectView(page, "Por unidade");
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "renewed", 7));
  await expectView(page, "Lista compacta");
  await viewButton(page, "Por unidade").click();
  await expectView(page, "Por unidade");
  await page.reload();
  await expectView(page, "Por unidade");
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toEqual([]);
});

test("blocked preferences still allow switching lists and returning from a campaign", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get: () => { throw new DOMException("Storage unavailable", "SecurityError"); },
    });
  });
  await page.goto(multiUnit);
  await viewButton(page, "Lista compacta").click();
  await compactCampaigns(page).click();
  await expectView(page, "Lista compacta");
  await openCampaign(page, "Campanha A").click();
  await page.getByRole("link", { name: "Todas as campanhas", exact: true }).click();
  await expectView(page, "Lista compacta");
  await viewButton(page, "Por unidade").click();
  await expectView(page, "Por unidade");
});

test("unit search and unit detail links survive switching layouts", async ({ page }) => {
  await page.goto(`${multiUnit}&view=units`);
  await expectView(page, "Por unidade");
  const search = page.getByLabel("Buscar unidade pelo nome", { exact: true });
  const detail = page.getByRole("link", { name: "Abrir unidade", exact: true });
  await expect(detail).toHaveAttribute("href", /^\/tenant-a\/crm-units\/1(?:\?|$)/);
  await search.fill("Filial Norte");
  await viewButton(page, "Lista compacta").click();
  await expect(compactUnits(page)).toHaveAttribute("aria-selected", "true");
  await expect(search).toHaveValue("Filial Norte");
  await expect(detail).toHaveAttribute("href", /^\/tenant-a\/crm-units\/2(?:\?|$)/);
  await detail.click();
  await expect(page.getByRole("heading", { name: "Filial Norte", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Por unidade", exact: true }).click();
  await expectView(page, "Lista compacta");
  await expect(search).toHaveValue("Filial Norte");
  await viewButton(page, "Por unidade").click();
  await expect(search).toHaveValue("Filial Norte");
  await expect(detail).toHaveAttribute("href", /^\/tenant-a\/crm-units\/2(?:\?|$)/);
  await search.fill("Unidade inexistente");
  await expect(page.getByText(/Nenhuma unidade encontrada/i)).toBeVisible();
  await expect(detail).toHaveCount(0);
});

test("compact units expand linked campaigns, including manual audiences, and collapse again", async ({
  page,
}) => {
  await page.goto(`${multiUnit}&view=compact`);
  await expectView(page, "Lista compacta");
  await expect(compactUnits(page)).toHaveAttribute("aria-selected", "true");
  const matrix = page.getByRole("button", { name: "Campanhas de Matriz", exact: true });
  const north = page.getByRole("button", { name: "Campanhas de Filial Norte", exact: true });
  await expect(matrix).toHaveAttribute("aria-expanded", "true");
  await expect(north).toHaveAttribute("aria-expanded", "false");
  await expect(openCampaign(page, "Campanha A")).toBeVisible();
  await expect(openCampaign(page, "Campanha A manual")).toBeVisible();
  await expect(openCampaign(page, "Campanha A Norte")).toBeHidden();
  await matrix.click();
  await expect(matrix).toHaveAttribute("aria-expanded", "false");
  await expect(openCampaign(page, "Campanha A")).toBeHidden();
  await north.click();
  await expect(north).toHaveAttribute("aria-expanded", "true");
  await expect(openCampaign(page, "Campanha A Norte")).toBeVisible();
  await expect(openCampaign(page, "Campanha A manual")).toBeHidden();
  await expect(page.getByText("Unidade vazia", { exact: true })).toBeVisible();
});

test("campaign name, unit and pause status survive layout changes and audience navigation", async ({
  page,
}) => {
  await page.goto(`${multiUnit}&view=compact`);
  await compactCampaigns(page).click();
  await expect(compactCampaigns(page)).toHaveAttribute("aria-selected", "true");
  await expect(openCampaign(page, "Campanha A")).toBeVisible();
  await expect(openCampaign(page, "Campanha A Norte")).toBeVisible();
  const search = page.getByRole("textbox", { name: "Buscar campanha pelo nome" });
  const submit = page.getByRole("button", { name: "Buscar", exact: true });
  const clear = page.getByRole("button", { name: "Limpar filtros", exact: true });
  const unit = page.getByLabel("Unidade", { exact: true });
  const status = page.getByLabel("Situação", { exact: true });
  await search.fill("Campanha A");
  await submit.click();
  await unit.click();
  await page.getByRole("option", { name: "Matriz", exact: true }).click();
  await status.click();
  await page.getByRole("option", { name: "Pausadas", exact: true }).click();
  const filteredRows = async () => {
    await expect(search).toHaveValue("Campanha A");
    await expect(openCampaign(page, "Campanha A manual")).toBeVisible();
    for (const name of ["Campanha A", "Campanha A Norte", "Retorno de clientes"]) {
      await expect(openCampaign(page, name)).toBeHidden();
    }
  };
  await filteredRows();
  await viewButton(page, "Por unidade").click();
  await expectView(page, "Por unidade");
  await filteredRows();
  await viewButton(page, "Lista compacta").click();
  await expectView(page, "Lista compacta");
  await filteredRows();
  await expect(unit).toHaveText("Matriz");
  await expect(status).toHaveText("Pausadas");
  await page.getByRole("link", { name: "Configurar público de Campanha A manual" }).click();
  await expect(page.getByRole("tab", { name: "Público" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "Todas as campanhas", exact: true }).click();
  await expectView(page, "Lista compacta");
  await filteredRows();
  await search.fill("Campanha inexistente");
  await submit.click();
  await expect(page.getByText(/Nenhuma campanha encontrada/i)).toBeVisible();
  await clear.click();
  await expect(search).toHaveValue("");
  await expect(openCampaign(page, "Campanha A")).toBeVisible();
  await expect(openCampaign(page, "Campanha A Norte")).toBeVisible();
  await expect(openCampaign(page, "Retorno de clientes")).toBeVisible();
  await expect(clear).toBeHidden();
});

test("mobile dark layouts keep navigation and campaign actions reachable", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${multiUnit}&dark`);
  const fits = async () => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await expectView(page, "Por unidade");
  await expect(page.getByRole("link", { name: "Abrir unidade", exact: true })).toBeVisible();
  await fits();
  await viewButton(page, "Lista compacta").click();
  await expect(openCampaign(page, "Campanha A")).toBeVisible();
  await fits();
  await compactCampaigns(page).click();
  const audience = page.getByRole("link", { name: "Configurar público de Campanha A", exact: true });
  await expect(audience).toBeVisible();
  await fits();
  await audience.click();
  await expect(page.getByRole("tab", { name: "Público" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "Todas as campanhas" }).click();
  await expect(compactCampaigns(page)).toHaveAttribute("aria-selected", "true");
  await expect(openCampaign(page, "Campanha A Norte")).toBeVisible();
  await fits();
});

test("quick creation from management returns to the filtered unit list", async ({ page }) => {
  await page.goto(base);
  const search = page.getByLabel("Buscar unidade pelo nome");
  await search.fill("Matriz");
  await page.getByRole("link", { name: "Nova campanha" }).click();
  await page.getByRole("link", { name: "Por unidade" }).click();
  await expect(search).toHaveValue("Matriz");
});
const unitName = (page: Page) => page.getByRole("textbox", { name: "Nome da unidade", exact: true });
async function openUnit(page: Page) {
  await page.goto(base);
  await page.getByRole("link", { name: "Abrir unidade", exact: true }).click();
}
test("aviso compartilhado da unidade preserva o ciclo e exige releitura após conflito", async ({ page }) => {
  await openUnit(page);
  await page.getByRole("tab", { name: "Regras da unidade" }).click();
  const days = page.getByLabel("Dias antes da inatividade");
  const save = page.getByRole("button", { name: "Salvar aviso" });
  await expect(days).toHaveValue("");
  await days.fill("0");
  await expect(save).toBeDisabled();
  await days.fill("15");
  await page.getByRole("tab", { name: "Campanhas", exact: true }).click();
  await page.getByRole("tab", { name: "Regras da unidade" }).click();
  await expect(days).toHaveValue("15");
  await save.click();
  await expect(page.getByText(/Aviso da unidade salvo/)).toBeVisible();
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toMatchObject([
    { name: "saveWarning", payload: { unitId: 1, days: 15, expectedDays: null } },
  ]);
  await page.evaluate(() => (window as any).crmHarness.fault("conflict"));
  await days.fill("20");
  await save.click();
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Recarregar aviso" }).click();
  await expect(days).toHaveValue("15");
  await expect(page.getByText(/Inativos recentes.*90 dias/)).toBeVisible();
});
test("unit list opens a dedicated named detail and explicit cancel preserves stored data", async ({
  page,
}) => {
  await openUnit(page);
  await expect(page.getByRole("heading", { name: "Matriz", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  await unitName(page).fill("Rascunho");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(unitName(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Matriz", exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toHaveLength(0);
});
test("a edição de unidade valida e grava novos períodos sem enviar o nome", async ({ page }) => {
  await openUnit(page);
  await page.getByRole("tab", { name: "Regras da unidade" }).click();
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  const recent = page.getByLabel("Inativos recentes a partir de (dias)", { exact: true });
  const old = page.getByLabel("Inativos antigos a partir de (dias)", { exact: true });
  const save = page.getByRole("button", { name: "Salvar alterações", exact: true });
  await expect(recent).toHaveValue("90");
  await recent.fill("300");
  await old.fill("100");
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Os inativos antigos devem começar depois dos recentes." })).toBeVisible();
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toHaveLength(0);
  await old.fill("420");
  await save.click();
  await expect(page.getByText(/Inativos recentes: a partir de 300 dias. Inativos antigos: a partir de 420 dias/)).toBeVisible();
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toMatchObject([
    { name: "patchUnit", payload: { id: 1, changes: { INATIVOS_RECENTES: 300, INATIVOS_ANTIGOS: 420 } } },
  ]);
  const [call] = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(call.payload.changes).not.toHaveProperty("DESCRICAO");
});
test("unit creation allocates its identity on the server and continues to its detail", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("link", { name: "Nova unidade", exact: true }).click();
  await expect(page.getByLabel("Código da unidade", { exact: true })).toHaveCount(0);
  await unitName(page).fill("Equipe varejo");
  await page.getByRole("button", { name: "Personalizar períodos do ciclo de compra" }).click();
  await page.getByLabel("Inativos recentes a partir de (dias)", { exact: true }).fill("30");
  await page.getByLabel("Inativos antigos a partir de (dias)", { exact: true }).fill("90");
  await page.getByRole("button", { name: "Criar unidade", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Equipe varejo", exact: true })).toBeVisible();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls).toHaveLength(1);
  expect(calls[0].payload).toEqual({
    fields: { DESCRICAO: "Equipe varejo", INATIVOS_RECENTES: 30, INATIVOS_ANTIGOS: 90 },
    campaigns: [],
  });
});
test("session renewal preserves edits and pins a pending unit mutation", async ({ page }) => {
  await openUnit(page);
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  await unitName(page).fill("Rascunho mantido");
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "token-renovado"));
  await expect(unitName(page)).toHaveValue("Rascunho mantido");
  await page.evaluate(() => (window as any).crmHarness.fault("delay"));
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "outro-token"));
  await page.evaluate(() => (window as any).crmHarness.release());
  await expect(page.getByRole("button", { name: "Salvar alterações", exact: true })).toBeDisabled();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls).toHaveLength(1);
  expect(calls[0].token).toBe("token-renovado");
});
test("mobile detail creates a supplemental paused campaign without copied IDs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openUnit(page);
  await page.getByRole("button", { name: "Adicionar campanha", exact: true }).click();
  await page.getByRole("textbox", { name: "Nome da campanha", exact: true }).fill("Reativação regional");
  await expect(page.getByLabel("Forma de operação", { exact: true })).toHaveText(
    "Público definido · geração manual",
  );
  await page.getByRole("button", { name: "Criar campanha", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Reativação regional", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "Público" })).toHaveAttribute("aria-selected", "true");
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls).toHaveLength(1);
  expect(calls[0].payload).toMatchObject({
    operationMode: "audience-manual",
    organizationalUnitId: 1,
    NOME: "Reativação regional",
    UNIDADE: null,
    TIPO: null,
    PAUSADA: "SIM",
  });
  expect(calls[0].payload.CODIGO).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Voltar para Matriz" }).click();
  await expect(page.getByRole("link", { name: "Abrir Reativação regional" })).toBeVisible();
});
test("global creation verifies the unit, builds a paused cycle role and returns to the filtered list", async ({ page }) => {
  await page.goto(base);
  await page.getByRole("tab", { name: "Todas as campanhas" }).click();
  const search = page.getByRole("textbox", { name: "Buscar campanha pelo nome" });
  await search.fill("Campanha A");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Limpar filtros" })).toBeVisible();
  await page.getByRole("link", { name: "Nova campanha" }).click();
  const name = page.getByRole("textbox", { name: "Nome da campanha", exact: true });
  await name.fill("Rascunho");
  const create = page.getByRole("button", { name: "Criar campanha", exact: true });
  await expect(create).toBeDisabled();
  await page.getByRole("combobox", { name: "Unidade da campanha" }).fill("Matriz");
  await page.getByRole("option", { name: "Matriz (1)" }).click();
  await expect(create).toBeEnabled();
  await page.getByLabel("Forma de operação", { exact: true }).click();
  await page.getByRole("option", { name: "Ciclo de compra" }).click();
  await page.getByLabel("Papel no ciclo de compra", { exact: true }).click();
  await page.getByRole("option", { name: "Prospecção" }).click();
  await expect(name).toHaveValue("Matriz - PROSPE");
  await expect(name).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: "Configurações avançadas" }).click();
  await page.getByLabel("Data de início", { exact: true }).fill("2026-12-22T10:30");
  await create.click();
  await expect(page.getByRole("tab", { name: "Público" })).toHaveAttribute("aria-selected", "true");
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls).toHaveLength(1);
  expect(calls[0].payload).toMatchObject({
    NOME: "Matriz - PROSPE", UNIDADE: 1, TIPO: "PROSPE", PAUSADA: "SIM", DATA_INI: "2026-12-22 10:30:00",
  });
  expect(calls[0].payload.operationMode).toBeUndefined();
  await page.getByRole("link", { name: "Todas as campanhas" }).click();
  await expect(search).toHaveValue("Campanha A");
  await expect(page.getByRole("link", { name: "Configurar público de Campanha A" })).toBeVisible();
});
test("audience drafts survive tabs, invalidate previews and block generation until reviewed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}&configure&dark`);
  const save = page.getByRole("button", { name: "Salvar critérios" });
  const preview = page.getByRole("button", { name: "Prévia do público" });
  await preview.click();
  await expect(save).toBeEnabled();
  await page.getByLabel("Situação dos clientes", { exact: true }).click();
  await page.getByRole("option", { name: "Inativos" }).click();
  await expect(save).toBeDisabled();
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  await expect(page.getByLabel("Responsável pelos novos agendamentos", { exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Revisar público" }).click();
  await expect(page.getByLabel("Situação dos clientes", { exact: true })).toHaveText("Inativos");
  const segments = page.getByRole("combobox", { name: "Segmentos", exact: true });
  await segments.fill("Varejo");
  await page.getByRole("option", { name: "Varejo (1)" }).click();
  await segments.fill("Sem correspondência");
  await expect(page.getByRole("option", { name: "Atacado (2)" })).toHaveCount(0);
  await expect(page.getByRole("tabpanel", { name: "Público" }).getByText("Varejo (1)", { exact: true })).toBeVisible();
  await segments.fill("Atacado");
  await page.getByRole("option", { name: "Atacado (2)" }).click();
  await expect(page.getByText("Varejo (1)", { exact: true })).toBeVisible();
  await expect(page.getByText("Atacado (2)", { exact: true })).toBeVisible();
  await preview.click();
  await save.click();
  await page.getByRole("button", { name: "Preparar agendamentos" }).click();
  await expect(page.getByRole("tab", { name: "Operação" })).toHaveAttribute("aria-selected", "true");
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls.map((call: any) => call.name)).toEqual(["preview", "preview", "configure"]);
  expect(calls[2].payload.criteria.active).toBe("NAO");
  expect(calls[2].payload.criteria.segmentIds).toEqual([1, 2]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("tenant changes clear the unit edit and non-admin access has no actions", async ({ page }) => {
  await openUnit(page);
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  await unitName(page).fill("Tenant A");
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-b", "token-b"));
  await expect(page.getByRole("heading", { name: "Filial B", exact: true })).toBeVisible();
  await expect(unitName(page)).toHaveCount(0);
  await page.evaluate(() => (window as any).crmHarness.setRole("ATIVO"));
  await expect(page.getByText("Acesso restrito a administradores.", { exact: true })).toBeVisible();
});

test("campaign and unassigned-call pauses can be applied and resumed independently", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await viewButton(page, "Lista compacta").click();
  await compactCampaigns(page).click();
  await page.getByRole("link", { name: "Abrir Campanha A", exact: true }).click();
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  const section = page.getByRole("region", { name: "Pausa de ligações", exact: true });
  const update = async (action: string) => {
    await section.getByRole("button", { name: action, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `${action}?` });
    await expect(dialog.getByText(/agendamentos e as ligações em atendimento/)).toBeVisible();
    await dialog.getByRole("button", { name: action, exact: true }).click();
  };
  await update("Pausar ligações sem operador");
  await expect(section.getByRole("button", { name: "Retomar ligações sem operador" })).toBeEnabled();
  await update("Pausar campanha");
  await expect(section.getByRole("button", { name: "Retomar campanha", exact: true })).toBeEnabled();
  await update("Retomar ligações sem operador");
  await expect(section.getByRole("button", { name: "Pausar ligações sem operador" })).toBeEnabled();
  await expect(section.getByRole("button", { name: "Retomar campanha", exact: true })).toBeEnabled();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls.map((call: any) => call.payload.changes)).toEqual([
    { PAUSAR_AG_PUBLICA: "SIM" },
    { PAUSADA: "SIM" },
    { PAUSAR_AG_PUBLICA: "NAO" },
  ]);
  expect(calls[2].payload.expected).toMatchObject({ PAUSADA: "SIM", PAUSAR_AG_PUBLICA: "SIM" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
