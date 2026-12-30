import { expect, test } from "@playwright/test";
import { setupTelephony } from "./telephony-fixtures";

test("Filtro do CRM combina UF, falta de operador, compra e exceção e permite limpar o recorte", async ({ page }) => {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/customers/monitor/crm/search", route => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
    const body = route.request().postDataJSON();
    requests.push(body.filters);
    const item = {
      customerId: 11, customerName: "Padaria Modelo", erpCode: "0007", city: "Porto Alegre", state: "RS",
      operatorName: null, segmentName: "Alimentação", lastPurchaseAt: "2026-12-12", potential: 1250, balance: 635,
    };
    const items = body.filters.missing ? [item] : [item, { ...item, customerId: 12, customerName: "Varejo Exemplo" }];
    return route.fulfill({ json: { data: { items, totalCount: items.length, page: 1, pageSize: 20 } } });
  });
  await page.route("**/api/instances/geo/states", route => route.fulfill({ json: { data: [
    { code: "RS", name: "Rio Grande do Sul" }, { code: "SP", name: "São Paulo" },
  ] } }));
  await setupTelephony(page, {}, "?monitor-crm");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/customers"));
  await expect(page.getByRole("heading", { name: "Filtro do CRM" })).toBeVisible();
  const table = page.getByRole("table", { name: "Clientes encontrados" });
  await expect(table.getByText("Varejo Exemplo")).toBeVisible();
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Filtros do CRM" });
  await panel.getByLabel("Razão social").fill("MODELO");
  await panel.getByRole("button", { name: "Selecionar UF" }).click();
  const lookup = page.getByRole("dialog", { name: "Selecionar uf" });
  await lookup.getByRole("checkbox", { name: "RS · Rio Grande do Sul" }).check();
  await lookup.getByLabel("Pesquisar uf").fill("sao paulo");
  await lookup.getByLabel("Pesquisar uf").press("Enter");
  await expect(lookup.getByRole("checkbox")).toHaveCount(1);
  await lookup.getByRole("checkbox", { name: "SP · São Paulo" }).check();
  await lookup.getByRole("button", { name: "Confirmar seleção" }).click();
  await panel.getByRole("checkbox", { name: "Sem operador informado" }).check();
  await panel.getByLabel("Última compra cadastrada: de").fill("2026-12-01");
  await panel.getByLabel("Última compra cadastrada: até").fill("2026-12-16");
  await panel.getByRole("combobox", { name: "Exceção por UF" }).click();
  await page.getByRole("option", { name: "Somente com exceção" }).click();
  await panel.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => requests.at(-1)).toEqual({
    customerName: "MODELO", states: ["RS", "SP"], missing: ["operator"], lastPurchaseFrom: "2026-12-01", lastPurchaseTo: "2026-12-16",
    exceptions: { state: "include" },
  });
  await expect(table.locator("mark")).toHaveText("Modelo");
  await expect(table.getByText("Varejo Exemplo")).toHaveCount(0);
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect.poll(() => requests.at(-1)).toEqual({});
  await expect(table.getByText("Varejo Exemplo")).toBeVisible();
});

test("Recompra separa prazo vencido, vencimento de hoje e antecedência configurável", async ({ page }) => {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/customers/monitor/crm/search", route =>
    route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } }));
  await page.route("**/api/customers/monitor/crm/repurchase", route => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
    const { filters } = route.request().postDataJSON();
    requests.push(filters);
    const overdue = filters.view === "overdue";
    const item = {
      id: 81, customerId: 11, customerName: "Padaria Modelo", erpCode: "0007", operatorName: "Joana",
      campaignName: "Reativação", scheduledAt: "2026-12-18 09:00:00", lastPurchaseAt: "2026-11-16",
      periodDays: 30, dueDate: overdue ? "2026-12-15" : "2026-12-16", daysUntilDue: overdue ? -1 : 0,
    };
    const items = overdue ? [item, { ...item, id: 82 }] : [item];
    return route.fulfill({ json: { data: {
      items, totalCount: items.length, page: 1, pageSize: 20, referenceDate: "2026-12-16",
      summary: { customerCount: 1, incompleteCount: 4 },
    } } });
  });
  await setupTelephony(page, {}, "?monitor-crm");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/customers"));
  await page.getByRole("link", { name: "Recompra a expirar" }).click();
  await expect(page.getByRole("heading", { name: "Recompra a expirar" })).toBeVisible();
  await expect.poll(() => requests.at(-1)).toEqual({ view: "overdue" });
  await expect(page.getByText("1 dia em atraso", { exact: true })).toHaveCount(2);
  await expect(page.getByText("1 cliente distinto")).toBeVisible();
  await expect(page.getByText("Data de referência 16/12/2026")).toBeVisible();
  await expect(page.getByText(/Clientes com dados de recompra ausentes ou inválidos/)).toBeVisible();
  await page.getByRole("button", { name: "A vencer" }).click();
  await expect.poll(() => requests.at(-1)).toEqual({ view: "upcoming", windowDays: 7 });
  await expect(page.getByText("Vence hoje", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Antecedência" }).click();
  await page.getByRole("option", { name: "15 dias" }).click();
  await expect.poll(() => requests.at(-1)).toEqual({ view: "upcoming", windowDays: 15 });
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Filtros de recompra" });
  await filters.getByLabel("Código ERP").fill("0007");
  await filters.getByLabel("Razão social").fill("padaria");
  await filters.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.locator("table mark")).toHaveText(["Padaria", "0007"]);
});
