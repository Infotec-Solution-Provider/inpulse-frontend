import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });

test("usuários ativos apresenta os totais e permite exportar no celular", async ({ page }) => {
  let requests = 0;
  const longName = "Operador".repeat(12);
  await page.route("http://fixture-whatsapp/api/whatsapp/reports/active-users", route => {
    requests++;
    return route.fulfill({
      json: {
        data: {
          from: "2026-08-26T12:00:00.000Z",
          to: "2026-11-26T12:00:00.000Z",
          users: [{
            userId: 7, name: longName, whatsappCount: 12, internalCount: 6,
            messageCount: 18, lastSentAt: "2026-11-25T12:30:00.000Z",
          }],
        },
      },
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await page.getByRole("button", { name: "Ver usuários ativos" }).tap();
  const result = page.getByRole("list", { name: "Usuários ativos no período" }).getByRole("listitem");
  await expect(result).toContainText(longName);
  await expect(result.getByText("Código 7")).toBeVisible();
  for (const detail of ["WhatsApp", "Chat Interno", "Total de envios", "Último envio"]) {
    await expect(result.getByText(detail, { exact: true })).toBeVisible();
  }
  await expect(result.locator("time")).toHaveAttribute("datetime", "2026-11-25T12:30:00.000Z");
  const report = page.locator(".ip-report-page");
  expect(await report.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "Atualizar", exact: true }).tap();
  await expect.poll(() => requests).toBe(2);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).tap();
  expect((await download).suggestedFilename()).toBe("usuarios-ativos.csv");
});
