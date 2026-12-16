import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });

test("usuários ativos apresenta os totais e permite exportar no celular", async ({ page }) => {
  const requests: string[] = [];
  const longName = "Operador".repeat(12);
  await page.route(url => url.origin === "http://fixture-whatsapp" && url.pathname === "/api/whatsapp/reports/active-users", route => {
    const { search } = new URL(route.request().url());
    requests.push(search);
    return route.fulfill({
      json: {
        data: {
          from: search ? "2026-11-25T03:00:00.000Z" : "2026-08-26T12:00:00.000Z",
          to: search ? "2026-11-26T02:59:59.999Z" : "2026-11-26T12:00:00.000Z",
          users: [{
            userId: 7, name: longName, whatsappCount: search ? 3 : 12, internalCount: search ? 1 : 6,
            messageCount: search ? 4 : 18, lastSentAt: "2026-11-25T12:30:00.000Z",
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
  await expect.poll(() => requests.slice()).toEqual([""]);
  await page.getByLabel("Data inicial").fill("2026-11-25");
  await page.getByLabel("Data final").fill("2026-11-25");
  await page.getByRole("button", { name: "Filtrar", exact: true }).tap();
  const filter = "?startDate=2026-11-25&endDate=2026-11-25";
  await expect.poll(() => requests.slice()).toEqual(["", filter]);
  await expect(page.getByText(/25\/11\/2026, 00:00.*25\/11\/2026, 23:59/)).toBeVisible();
  await page.getByRole("button", { name: "Atualizar", exact: true }).tap();
  await expect.poll(() => requests.slice()).toEqual(["", filter, filter]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).tap();
  const csv = await download;
  expect(csv.suggestedFilename()).toBe("usuarios-ativos.csv");
  expect(await readFile(await csv.path(), "utf8")).toContain(`"7";"${longName}";"3";"1";"4";`);
  await page.getByRole("button", { name: "Últimos três meses" }).tap();
  await expect.poll(() => requests.slice()).toEqual(["", filter, filter, ""]);
});
