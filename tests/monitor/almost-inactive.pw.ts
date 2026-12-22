import { expect, test, type Page } from "@playwright/test";
import { setupTelephony } from "./telephony-fixtures";

async function openMonitor(page: Page, batch: boolean) {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/customers/monitor/crm/search", route =>
    route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } }));
  await page.route("**/api/customers/monitor/crm/almost-inactive", route => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
    const { filters } = route.request().postDataJSON();
    requests.push(filters);
    const customer = {
      customerId: 44, customerName: "Loja Horizonte", erpCode: "0012", registration: "active",
      unitId: 1, unitName: "Matriz", unitSource: "customer", warningDays: 15, warningSource: "unit",
      lastPurchaseAt: "2026-09-26", inactivityDate: "2026-12-25", daysLeft: 3,
      needsAttention: false, nextOnTimeScheduleId: 241,
      counts: { onTime: 1, atOrAfterLimit: 1, overdue: 0, undated: 0 },
      schedules: [
        { scheduleId: 241, campaignName: "Vendas", operatorName: "João", scheduledAt: "2026-12-23T09:00:00", status: "onTime" },
        { scheduleId: 253, campaignName: "Pós-venda", operatorName: "Maria", scheduledAt: "2026-12-28T10:00:00", status: "atOrAfterLimit" },
      ],
    };
    return route.fulfill({ json: { data: {
      items: [customer], totalCount: 1, page: 1, pageSize: 20,
      referenceAt: "2026-12-22T10:00:00", referenceDate: "2026-12-22",
      summary: { onTimeCount: 1, needsAttentionCount: 0, incompleteCount: 0 },
    } } });
  });
  await setupTelephony(page, { batchEnabled: () => batch, batchReschedule: batch }, "?monitor-crm");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/customers"));
  await page.getByRole("link", { name: "Clientes quase inativos" }).click();
  await expect(page.getByRole("button", { name: "Ver detalhes de Loja Horizonte" })).toBeVisible();
  return requests;
}

test("uma linha por cliente, uma ficha selecionada e limpeza ao aplicar outro filtro", async ({ page }) => {
  const requests = await openMonitor(page, true);
  const table = page.getByRole("table", { name: "Clientes quase inativos" });
  await expect(table.getByText("No prazo", { exact: true })).toBeVisible();
  await expect(table.getByText(/23\/12\/2026.*João/)).toBeVisible();
  await expect(table.getByText("1 no limite ou depois")).toBeVisible();
  await page.getByRole("button", { name: "Reagendar em lote" }).click();
  const toggle = page.getByRole("button", { name: "2 fichas" });
  await toggle.click();
  const second = page.getByRole("checkbox", { name: /Selecionar ligação 253/ });
  await second.check();
  await toggle.click();
  await toggle.click();
  await expect(second).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Selecionar ligação 241/ })).not.toBeChecked();
  await page.getByRole("combobox", { name: "Situação do retorno" }).click();
  await page.getByRole("option", { name: "No limite ou depois" }).click();
  await expect.poll(() => requests.at(-1)?.scheduleStatus).toBe("atOrAfterLimit");
  await expect(page.getByRole("button", { name: "Preparar lote" })).toHaveCount(0);
});

test("troca da empresa interrompe a seleção sem exibir um total falso", async ({ page }) => {
  await openMonitor(page, true);
  await page.getByRole("button", { name: "Reagendar em lote" }).click();
  await page.getByRole("button", { name: "2 fichas" }).click();
  await page.getByRole("checkbox", { name: /Selecionar ligação 253/ }).check();
  await expect(page.getByRole("button", { name: "Preparar lote" })).toBeEnabled();
  await page.route("**/api/customers/monitor/crm/almost-inactive", route =>
    route.fulfill({ status: 409, json: { message: "Empresa divergente." } }), { times: 1 });
  await page.getByRole("button", { name: "Atualizar lista", exact: true }).click();
  await expect(page.getByText(/A empresa da sessão mudou/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Preparar lote" })).toHaveCount(0);
  await expect(page.getByText("Nenhum cliente no período de aviso")).toHaveCount(0);
});

test("sem lote, mantém a consulta, a preferência pessoal e o prazo da unidade", async ({ page }) => {
  const requests = await openMonitor(page, false);
  expect(requests[0]).toMatchObject({ fallbackDays: 10, registration: "active" });
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toHaveCount(0);
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Filtros de clientes quase inativos" });
  await panel.getByLabel("Dias para unidades sem aviso").fill("20");
  await panel.getByLabel("Incluir cadastros inativos").check();
  await panel.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => requests.at(-1)).toMatchObject({ fallbackDays: 20, registration: "all" });
  await expect(page.getByText("Aviso da unidade · 15 dias")).toBeVisible();
  await page.getByRole("link", { name: "Filtro do CRM" }).click();
  await page.getByRole("link", { name: "Clientes quase inativos" }).click();
  await expect.poll(() => requests.at(-1)).toMatchObject({ fallbackDays: 20, registration: "active" });
  await page.setViewportSize({ width: 360, height: 780 });
  const table = page.getByRole("table", { name: "Clientes quase inativos" });
  await expect(table).toBeVisible();
  expect(await table.evaluate(t => t.scrollWidth <= t.clientWidth + 1)).toBe(true);
});
