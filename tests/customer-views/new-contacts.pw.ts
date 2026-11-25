import { expect, test } from "@playwright/test";
import type { SavedView } from "../../src/app/(private)/[instance]/(cruds)/customers/_views/model";

test("keeps the first responder separate from the latest owner and exports the saved view", async ({ page }) => {
  const presets: SavedView[] = [];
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
      total: 1,
      byOwner: [{ ownerId: 12, ownerName: "Valéria", count: 1 }],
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
      await route.fulfill({
        status: 422,
        json: { message: "A exportação aceita até 500 linhas. Refine os filtros e tente novamente." },
      });
      return;
    }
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

  await page.getByRole("button", { name: "Salvar como preset" }).click();
  await page.getByLabel("Nome do preset").fill("Sem vínculo");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Preset salvo para a empresa.")).toBeVisible();
  expect(presets[0]?.filters).toEqual({ period: "current-month", linked: false });

  await page.reload();
  await page.getByRole("combobox", { name: "Preset da empresa" }).click();
  await page.getByRole("option", { name: "Sem vínculo" }).click();
  await expect(table.getByRole("columnheader").first()).toHaveText("Primeira mensagem recebida");
  await expect(table.getByRole("columnheader", { name: "Tempo até a primeira resposta" })).toHaveCount(0);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  expect((await download).suggestedFilename()).toBe("novos-contatos.csv");
  await page.getByRole("button", { name: "Exportar PDF" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "A exportação aceita até 500 linhas." })).toBeVisible();
});
