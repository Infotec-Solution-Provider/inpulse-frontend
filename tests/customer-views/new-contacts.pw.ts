import { expect, test } from "@playwright/test";
import type { SavedView } from "../../src/app/(private)/[instance]/(cruds)/customers/_views/model";

test("shows the tenant's contact assignments and exports the saved view", async ({ page }) => {
  const presets: SavedView[] = [];
  const exportedDelimiters: string[] = [];
  await page.route("**/api/whatsapp/reports/new-contacts/query", async (route) => {
    const { page, pageSize } = route.request().postDataJSON();
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-exemplo");
    await route.fulfill({ json: { data: {
      rows: [{
        contactId: 8, contactName: "Contato Exemplo", customerId: null,
        firstInboundAt: "2026-11-23T15:30:00.000Z", firstChannelId: 3, firstChannelName: "Comercial",
        firstResponderId: 7, firstResponderName: "Ana", firstReplyAt: "2026-11-23T15:32:00.000Z",
        firstReplyStatus: "identified", firstReplySeconds: 120, latestChatId: 9,
        ownerId: 38, ownerName: "Rafaela", sectorId: 2, sectorName: "Vendas", status: "finished",
      }],
      total: 750,
      byOwner: [
        { ownerId: 20, ownerName: null, count: 100 },
        { ownerId: null, ownerName: null, count: 50 },
        { ownerId: 38, ownerName: "Rafaela", count: 600 },
      ],
      queriedAt: "2026-11-23T16:00:00.000Z",
      page, pageSize,
    } } });
  });
  await page.route("**/api/reports/customer-views/presets", async (route) => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-exemplo");
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { data: presets } });
    } else {
      const preset = { id: "1", ...route.request().postDataJSON() };
      presets.push(preset);
      await route.fulfill({ status: 201, json: { data: preset } });
    }
  });
  await page.route("**/api/reports/customer-views/new-contacts/export", async (route) => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-exemplo");
    const body = route.request().postDataJSON();
    expect(body.filters).toMatchObject({ from: expect.any(String), to: expect.any(String), linked: false });
    expect(body.filters).not.toHaveProperty("period");
    expect(body.columns).toMatchObject(presets[0]?.columns);
    expect(body.columns[0]).toBe("firstInboundAt");
    if (body.format === "pdf") {
      expect(body).not.toHaveProperty("csvDelimiter");
      await route.fulfill({
        headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="novos-contatos.pdf"' },
        body: "%PDF-1.4",
      });
      return;
    }
    expect(body.format).toBe("csv");
    exportedDelimiters.push(body.csvDelimiter);
    await route.fulfill({
      headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="novos-contatos.csv"' },
      body: "Contato\nContato Exemplo",
    });
  });
  await page.goto("/tests/customer-views/index.html");
  const table = page.getByRole("table", { name: "Novos contatos" });
  await expect(table.getByRole("row").nth(1)).toContainText("Ana");
  await expect(table.getByRole("row").nth(1)).toContainText("Rafaela");
  await expect(table.getByRole("row").nth(1)).toContainText("Encerrada");
  const summary = page.getByRole("region", { name: "Resumo dos novos contatos" });
  await expect(summary.locator("dl > div")).toHaveText(["Novos contatos750", "Com responsável700", "Sem responsável50"]);
  await expect(summary.getByRole("list", { name: "Por responsável" }).getByRole("listitem")).toHaveText([
    "Rafaela600", "Operador #20100",
  ]);
  const toolbar = page.locator(".ip-crud-toolbar");
  const quickFilter = toolbar.getByRole("button", { name: "Filtro rápido", exact: true });
  await expect(toolbar).toHaveCount(1);
  await expect(quickFilter).toHaveText("Este mês");
  const toolbarControls = [
    quickFilter,
    toolbar.getByRole("button", { name: "Período", exact: true }),
    toolbar.getByRole("button", { name: "Filtros de novos contatos" }),
    toolbar.getByRole("button", { name: "Atualizar novos contatos" }),
    toolbar.getByRole("button", { name: "Colunas e ordenação" }),
    toolbar.getByRole("button", { name: "Exportar", exact: true }),
  ];
  for (const control of toolbarControls) await expect(control).toBeVisible();
  const centers = await Promise.all(toolbarControls.map(async (control) => {
    const rect = await control.boundingBox();
    if (!rect) throw new Error("A toolbar control has no bounds");
    return { x: rect.x, y: rect.y + rect.height / 2 };
  }));
  const verticalCenters = centers.map(({ y }) => y);
  expect(Math.max(...verticalCenters) - Math.min(...verticalCenters)).toBeLessThan(3);
  const positions = centers.map(({ x }) => x);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  await expect(toolbar.getByRole("button", { name: "Salvar como filtro rápido" })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("button", { name: "Período", exact: true }).click();
  let drawer = page.getByRole("dialog", { name: "Filtros de novos contatos" });
  await expect(drawer.getByRole("combobox", { name: "Período" })).toBeFocused();
  await drawer.getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Filtros de novos contatos" }).click();
  drawer = page.getByRole("dialog", { name: "Filtros de novos contatos" });
  await drawer.getByRole("combobox", { name: "Vínculo com o CRM" }).click();
  await page.getByRole("option", { name: "Sem vínculo" }).click();
  await drawer.getByRole("button", { name: "Aplicar filtros" }).click();

  await page.getByRole("button", { name: "Colunas e ordenação" }).click();
  drawer = page.getByRole("dialog", { name: "Colunas e ordenação" });
  await drawer.getByRole("button", { name: "Subir Primeira mensagem recebida" }).click();
  await drawer.getByRole("checkbox", { name: "Tempo até a primeira resposta" }).uncheck();
  await drawer.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(table.getByRole("columnheader").first()).toHaveText("Primeira mensagem recebida");
  await expect(table.getByRole("columnheader", { name: "Tempo até a primeira resposta" })).toHaveCount(0);

  const quickFilterMenu = page.getByRole("menu", { name: "Filtro rápido" });
  await quickFilter.press("Enter");
  await expect(quickFilterMenu.getByRole("menuitemradio", { name: "Este mês" })).toHaveAttribute("aria-checked", "true");
  await quickFilterMenu.getByRole("menuitem", { name: "Salvar como filtro rápido" }).click();
  await page.getByLabel("Nome do filtro rápido").fill("Sem vínculo");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Filtro rápido salvo.")).toBeVisible();
  expect(presets[0]?.filters).toEqual({ period: "current-month", linked: false });

  await page.reload();
  await quickFilter.click();
  await quickFilterMenu.getByRole("menuitemradio", { name: "Sem vínculo" }).click();
  await expect(table.getByRole("columnheader").first()).toHaveText("Primeira mensagem recebida");
  await expect(table.getByRole("columnheader", { name: "Tempo até a primeira resposta" })).toHaveCount(0);
  await quickFilter.click();
  await expect(quickFilterMenu.getByRole("menuitem", { name: "Atualizar filtro rápido" })).toBeVisible();
  await expect(quickFilterMenu.getByRole("menuitem", { name: "Excluir filtro rápido" })).toBeVisible();
  await quickFilterMenu.getByRole("menuitemradio", { name: "Sem vínculo", checked: true }).press("Enter");

  const exportButton = page.getByRole("button", { name: "Exportar", exact: true });
  await expect(exportButton).toHaveText("");
  for (const option of [/CSV padrão/, /CSV para Excel/]) {
    await exportButton.click();
    await page.getByRole("menuitem", { name: "CSV", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("menu", { name: "Formato do CSV" }).getByRole("menuitem", { name: option }).click();
    expect((await download).suggestedFilename()).toBe("novos-contatos.csv");
  }
  expect(exportedDelimiters).toEqual([",", ";"]);
  await exportButton.press("Enter");
  await page.getByRole("menuitem", { name: "CSV", exact: true }).press("Enter");
  await page.getByRole("menuitem", { name: "Voltar", exact: true }).click();
  const pdf = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "PDF", exact: true }).click();
  expect((await pdf).suggestedFilename()).toBe("novos-contatos.pdf");
});
