import { test, expect } from "@playwright/test";
const url = "/tests/crm-proposals/index.html";
test("desktop: editing is reviewed, closed proposals are protected and report/history remain available", async ({
  page,
}, testInfo) => {
  await page.goto(url);
  await expect(page.getByText("Cliente exemplo / ERP-1")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("desktop.png"), fullPage: true });
  const open = page.getByRole("row").filter({ hasText: "Cliente exemplo" }),
    closed = page.getByRole("row").filter({ hasText: "Cliente fechado" });
  await expect(closed.getByRole("button", { name: "Alterar proposta 12" })).toBeDisabled();
  await open.getByRole("button", { name: "Alterar proposta 11" }).click();
  await page.getByLabel("Novo valor (R$)").fill("120,75");
  await page.getByLabel("Justificativa").fill("Revisão comercial");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const change = await page.evaluate(() => (window as any).proposalTest.changes[0]);
  expect(change.body.value).toBe("120.75");
  expect(change.body.version).toBe("a".repeat(64));
  expect(change.instance).toBe("tenant-a");
  await open.getByRole("button", { name: "Histórico da proposta 11" }).click();
  await expect(page.getByRole("dialog")).toContainText("Revisão");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Histórico por código" }).click();
  await page.getByRole("spinbutton", { name: "Código da proposta" }).fill("99");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Revisão");
  expect(await page.evaluate(() => (window as any).proposalTest.requests.at(-1).historyId)).toBe(
    99,
  );
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Relatório para impressão" }).click();
  await expect(
    page.frameLocator('iframe[title="Relatório de propostas"]').getByRole("heading"),
  ).toHaveText("Relatório de propostas");
});
test("search, filter drafts and pagination use the applied query", async ({ page }) => {
  await page.goto(url + "?paging");
  const search = page.getByRole("textbox", { name: "Buscar por código ERP" });
  await search.fill("ERP-1");
  await page.getByRole("button", { name: "Buscar propostas" }).click();
  await expect(page.getByText("Código ERP: ERP-1")).toBeVisible();
  const filter = page.getByRole("button", { name: "Filtros de propostas", exact: true });
  await filter.click();
  const drawer = page.getByRole("dialog", { name: "Filtros de propostas" });
  await drawer.getByLabel("Código ERP").fill("Descartar");
  await drawer.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(search).toHaveValue("ERP-1");
  await filter.click();
  await expect(drawer.getByLabel("Código ERP")).toHaveValue("ERP-1");
  await drawer.getByLabel("Código da campanha").fill("42");
  await drawer.getByRole("combobox", { name: "Situação" }).click();
  await page.getByRole("option", { name: "Fechadas" }).click();
  await drawer.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByText("Situação: Fechadas")).toBeVisible();
  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(page.getByText("Página 2", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Próxima página" })).toBeDisabled();
  expect(
    await page.evaluate(() => (window as any).proposalTest.requests.at(-1).filters),
  ).toMatchObject({
    erp: "ERP-1",
    campaignId: "42",
    status: "closed",
    page: 2,
  });
  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(page.getByRole("button", { name: "Próxima página" })).toBeEnabled();
});
test("mobile: filters and confirmation fit viewport; unknown writes stay blocked until reread", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "?unknown");
  await expect(page.getByRole("heading", { name: "Gestão de propostas" })).toBeVisible();
  await expect(page.getByText("Cliente exemplo / ERP-1")).toBeVisible();
  await expect(page.locator("thead")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Filtros de propostas", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Filtros de propostas" });
  await expect(drawer.getByLabel("Data inicial")).toBeVisible();
  expect(await drawer.evaluate((element) => element.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("mobile-filters.png"),
    animations: "disabled",
  });
  await drawer.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "Cliente exemplo" })
    .getByRole("button", { name: "Cancelar proposta 11" })
    .click();
  await page.getByLabel("Justificativa").fill("Solicitação do cliente");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Confirmar", exact: true })).toBeDisabled();
  await expect(page.getByRole("alert").first()).toContainText("Não foi possível");
  expect(await page.evaluate(() => (window as any).proposalTest.changes.length)).toBe(1);
});
test("tenant changes discard delayed old results and readonly/operator contexts cannot mutate", async ({
  page,
}) => {
  await page.goto(url + "?slow");
  await page.getByRole("button", { name: "Trocar empresa" }).click();
  await expect(page.getByText("Empresa B / ERP-1")).toBeVisible();
  await page.evaluate(() => (window as any).proposalTest.release?.());
  await expect(page.getByText("Cliente exemplo / ERP-1")).toHaveCount(0);
  await page.goto(url + "?readonly");
  await expect(page.getByRole("alert")).toContainText("Auditoria indisponível");
  await expect(page.getByRole("button", { name: "Alterar proposta 11" })).toBeDisabled();
  await page.goto(url + "?operator");
  await expect(page.getByRole("alert")).toContainText("Acesso restrito");
  expect(await page.evaluate(() => (window as any).proposalTest.requests)).toEqual([]);
});
test("finish: proposal flags require a value or explicit selection and pass additive extension fields", async ({
  page,
}) => {
  await page.goto(url + "?finish");
  await page.getByLabel("Resultado").click();
  await page.getByRole("option", { name: "Proposta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByLabel("Valor da proposta (R$)").fill("25,50");
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  expect(await page.evaluate(() => (window as any).proposalTest.finishes[0][4])).toEqual({
    proposalValue: "25.50",
  });
  await page.reload();
  await page.getByLabel("Resultado").click();
  await page.getByRole("option", { name: "Cancelar proposta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  expect(await page.evaluate(() => (window as any).proposalTest.finishes[0][4])).toEqual({
    cancelProposals: [{ id: 11, version: "a".repeat(64) }],
  });
});
