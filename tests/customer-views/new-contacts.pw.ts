import { expect, test } from "@playwright/test";
import type { SavedView } from "../../src/app/(private)/[instance]/(cruds)/customers/_views/model";

test("keeps the first responder separate from the latest owner and exports the saved view", async ({ page }) => {
  const presets: SavedView[] = [];
  const exportedDelimiters: string[] = [];
  await page.route("**/api/whatsapp/reports/new-contacts/query", async (route) => {
    const { page, pageSize } = route.request().postDataJSON();
    expect(route.request().headers()["x-crm-instance"]).toBe("suprimaxxi");
    await route.fulfill({ json: { data: {
      rows: [{
        contactId: 8, contactName: "Contato Exemplo", customerId: null,
        firstInboundAt: "2026-11-23T15:30:00.000Z", firstChannelId: 3, firstChannelName: "Comercial",
        firstResponderId: 7, firstResponderName: "Ana", firstReplyAt: "2026-11-23T15:32:00.000Z",
        firstReplyStatus: "identified", firstReplySeconds: 120, latestChatId: 9,
        ownerId: 12, ownerName: "Valéria", sectorId: 2, sectorName: "Vendas", status: "finished",
      }],
      total: 750,
      byOwner: [{ ownerId: 12, ownerName: "Valéria", count: 750 }],
      queriedAt: "2026-11-23T16:00:00.000Z",
      page, pageSize,
    } } });
  });
  await page.route("**/api/reports/customer-views/presets", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { data: presets } });
    } else {
      const preset = { id: "1", ...route.request().postDataJSON() };
      presets.push(preset);
      await route.fulfill({ status: 201, json: { data: preset } });
    }
  });
  await page.route("**/api/reports/customer-views/new-contacts/export", async (route) => {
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
  await expect(table.getByRole("row").nth(1)).toContainText("Valéria");
  await expect(table.getByRole("row").nth(1)).toContainText("Encerrada");
  await expect(page.getByLabel("Resumo dos novos contatos").getByText("Simone")).toBeVisible();
  const toolbar = page.locator(".ip-crud-toolbar");
  await expect(toolbar).toHaveCount(1);
  const toolbarControls = [
    toolbar.getByRole("button", { name: "Filtros de novos contatos" }),
    toolbar.getByRole("button", { name: "Atualizar novos contatos" }),
    toolbar.getByRole("combobox", { name: "Filtro rápido" }),
    toolbar.getByRole("button", { name: "Colunas e ordenação" }),
    toolbar.getByRole("button", { name: "Exportar", exact: true }),
  ];
  for (const control of toolbarControls) await expect(control).toBeVisible();
  const centers = await Promise.all(toolbarControls.map(async (control) => {
    const rect = await control.boundingBox();
    if (!rect) throw new Error("A toolbar control has no bounds");
    return rect.y + rect.height / 2;
  }));
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("button", { name: "Filtros de novos contatos" }).click();
  let drawer = page.getByRole("dialog", { name: "Filtros de novos contatos" });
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

  const saveFilter = page.getByRole("button", { name: "Salvar como filtro rápido" });
  await expect(saveFilter).toHaveText("");
  await saveFilter.click();
  await page.getByLabel("Nome do filtro rápido").fill("Sem vínculo");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Filtro rápido salvo.")).toBeVisible();
  expect(presets[0]?.filters).toEqual({ period: "current-month", linked: false });

  await page.reload();
  await page.getByRole("combobox", { name: "Filtro rápido" }).click();
  await page.getByRole("option", { name: "Sem vínculo" }).click();
  await expect(table.getByRole("columnheader").first()).toHaveText("Primeira mensagem recebida");
  await expect(table.getByRole("columnheader", { name: "Tempo até a primeira resposta" })).toHaveCount(0);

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
