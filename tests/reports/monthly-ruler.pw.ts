import { expect, test } from "@playwright/test";
import type { RulerMetrics, RulerSelection } from "../../src/lib/reports/monthly-ruler";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};
const calendar = [
  { date: "2026-11-02", holiday: "Finados", weekend: false, workDay: false },
  { date: "2026-11-03", holiday: null, weekend: false, workDay: true },
  { date: "2026-11-04", holiday: null, weekend: false, workDay: true },
  { date: "2026-11-11", holiday: null, weekend: false, workDay: false },
  { date: "2026-11-27", holiday: null, weekend: false, workDay: true },
];
const metrics: RulerMetrics = {
  calls: 30, clients: 22, contacts: 9, orders: 5, cancelledOrders: 2,
  soldCents: 90000, cancelledCents: 20000, netOrders: 3, netCents: 70000, netTicketCents: 23333,
  invoicedCents: 54000, conversion: 33.33, productivity: 30,
};

test("ajusta o calendário, mantém a mesma meta na diária e exporta o resultado aplicado", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 860 });
  await page.clock.setFixedTime(new Date("2026-11-11T15:00:00Z"));
  const requests: RulerSelection[] = [];
  let exported = 0;
  await page.route("http://fixture-reports/api/reports/monthly-ruler**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    expect(request.headers()["x-crm-instance"]).toBe("suprimaxxi");
    expect(request.headers().authorization).toBe("Bearer suprimaxxi");
    const url = new URL(request.url());
    if (url.pathname.endsWith("/calendar")) {
      expect(url.searchParams.get("month")).toBe("2026-11");
      return route.fulfill({ headers, json: { data: calendar } });
    }
    if (url.pathname.endsWith("/workbook")) {
      expect(url.pathname).toContain("/fixture-snapshot/workbook");
      exported++;
      return route.fulfill({ headers, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", body: "Excel do teste" });
    }
    const selection = request.postDataJSON() as RulerSelection;
    requests.push(selection);
    return route.fulfill({ headers, json: { data: {
      snapshotId: "fixture-snapshot",
      selection,
      calendar,
      passed: 2,
      model: { id: "regua-crm-v1", format: "xlsx" },
      totals: { ...metrics, goalCents: 270000, expectedCents: 105000, dailyGoalCents: 15000, goalGapCents: 200000, operatorsWithoutGoal: 0 },
      operators: [{ ...metrics, id: 1, name: "Ana", shift: "Manhã", goalCents: 180000, dailyGoalCents: 10000, expectedCents: 70000 }],
      portfolios: [{ ...metrics, portfolio: "ATIVOS" }],
      daily: [{ ...metrics, portfolio: "ATIVOS", date: "2026-11-03", operatorId: 1 }],
      dailyTotals: [{ ...metrics, portfolio: "all", date: "2026-11-03" }],
      reasons: [{ id: 1, name: "Sem estoque", count: 5, contact: 1, noPurchase: 1, negotiation: 0, purchase: 0 }],
      states: [{ ...metrics, state: "RS" }],
      annual: [{ ...metrics, month: 11, goalCents: 270000 }],
    } } });
  });
  await page.goto("/tests/reports/index.html?expanded&monthly");
  await expect(page.getByRole("link", { name: /Régua mensal e diária/ })).toBeVisible();
  await page.getByRole("button", { name: "Ver régua mensal" }).click();
  await expect(page.getByRole("checkbox", { name: "02 · Feriado" })).not.toBeChecked();
  await page.getByRole("checkbox", { name: "27", exact: true }).uncheck();
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByRole("table", { name: "Indicadores por operador" })).toBeVisible();
  expect(requests[0]?.workDays).toEqual(["2026-11-03", "2026-11-04"]);
  expect(requests[0]?.cutoff).toBe("2026-11-11");
  await expect(page.getByText(/1\.050,00/)).toBeVisible();
  await page.getByRole("tab", { name: "Diária" }).click();
  await page.getByRole("combobox", { name: "Dia da régua" }).click();
  await page.getByRole("option", { name: /03\/11\/2026/ }).click();
  const daily = page.getByRole("table", { name: "Indicadores do dia" });
  await expect(daily.getByRole("cell", { name: /100,00/ })).toBeVisible();
  await expect(daily.getByRole("cell", { name: "30", exact: true })).toBeVisible();
  await expect(page.getByText("Ticket líquido no dia", { exact: true })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar modelo Excel" }).click();
  expect((await download).suggestedFilename()).toBe("regua-2026-11.xlsx");
  expect(exported).toBe(1);
  await page.getByRole("checkbox", { name: "27", exact: true }).check();
  await expect(page.getByRole("button", { name: "Baixar modelo Excel" })).toBeDisabled();

  await page.getByRole("button", { name: "Trocar tenant" }).click();
  await expect(page.getByText("Régua mensal e diária indisponível nesta empresa.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Indicadores do dia" })).toHaveCount(0);
});

test("o operador não recebe o catálogo nem acessa a rota direta", async ({ page }) => {
  await page.goto("/tests/reports/index.html?expanded&monthly&operator");
  await expect(page.getByRole("link", { name: /Régua mensal e diária/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver régua mensal" }).click();
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
});
