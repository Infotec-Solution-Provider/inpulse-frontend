import { expect, test, type Page } from "@playwright/test";

const rows = Array.from({ length: 85 }, (_, index) => ({
  scheduleId: 200 + index,
  priority: "high",
  campaign: "Renovação",
  customer: "Cliente " + String(index + 1).padStart(2, "0") + " <Sul>",
  phone: "51999991234",
}));

async function stubCallOrder(page: Page) {
  const queries: URL[] = [];
  await page.route("http://fixture-customers/**", async route => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    expect(request.headers().authorization).toBe("Bearer tenant-a");
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    const url = new URL(request.url());
    if (url.pathname.endsWith("/campaigns")) {
      return route.fulfill({ headers, json: { data: [{ CODIGO: 13, NOME: "Renovação" }] } });
    }
    expect(url.pathname).toBe("/api/customers/schedules/telephony/call-order");
    queries.push(url);
    return route.fulfill({ headers, json: { data: {
      referenceAt: "2026-11-20 09:30:00",
      operators: [{
        id: 1, name: "Ana", status: "paused", pauseReason: "Intervalo", inProgress: null, rows,
      }],
    } } });
  });
  return queries;
}

test("prints the applied queue result across pages without rerunning the report", async ({ page, context }) => {
  const queries = await stubCallOrder(page);
  await page.addInitScript(() => {
    const append = HTMLElement.prototype.append;
    HTMLElement.prototype.append = function (...nodes) {
      append.apply(this, nodes);
      for (const node of nodes) {
        if (!(node instanceof HTMLIFrameElement) || !node.title.startsWith("Ordem prevista de ligações")) continue;
        const printWindow = node.contentWindow;
        if (!printWindow) continue;
        printWindow.print = () => {
          const captured = document.createElement("template");
          captured.id = "call-order-print";
          captured.textContent = printWindow.document.documentElement.outerHTML;
          append.call(document.body, captured);
          printWindow.dispatchEvent(new Event("afterprint"));
        };
      }
    };
  });
  await page.goto("/tests/reports/index.html");
  await expect(page.getByRole("link", { name: /Ordem prevista de ligações/ })).toBeVisible();
  await page.getByRole("button", { name: "Ordem de ligações", exact: true }).click();
  const printButton = page.getByRole("button", { name: "Imprimir", exact: true });
  await expect(printButton).toBeDisabled();
  const operator = page.getByRole("combobox", { name: "Operador", exact: true });
  await operator.focus();
  await page.getByRole("button", { name: "Limpar seleção" }).click();
  await page.getByRole("combobox", { name: "Campanha" }).fill("Renovação");
  await page.getByRole("option", { name: "Renovação" }).click();
  await page.getByRole("combobox", { name: "Prioridade" }).click();
  await page.getByRole("option", { name: "Alta prioridade" }).click();
  await page.getByRole("button", { name: "Gerar prévia" }).click();
  const preview = page.getByRole("article", { name: "Prévia para impressão" });
  await expect(preview.getByText("Em pausa · Intervalo")).toBeVisible();
  await expect(preview.getByRole("row")).toHaveCount(rows.length + 2);
  expect(Object.fromEntries(queries[0].searchParams)).toEqual({ operator: "all", campaign: "13", priority: "high" });

  const visibleRows = await preview.getByRole("table").locator("tbody tr").allTextContents();
  await printButton.click();
  const markup = await page.locator("#call-order-print").textContent();
  const printPage = await context.newPage();
  await printPage.setContent("<!doctype html>" + markup);
  await expect(printPage.getByText("Referência no CRM em 20/11/2026 às 09:30:00 · 85 ligações previstas")).toBeVisible();
  expect(await printPage.locator("tbody tr").allTextContents()).toEqual(visibleRows);
  expect(markup).toContain("Cliente 85 &lt;Sul&gt;");
  const pdf = await printPage.pdf({ preferCSSPageSize: true });
  expect((pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  expect(queries).toHaveLength(1);
  await printPage.close();
});

test("an operator reaches G30 in the catalog and generates only their own queue", async ({ page }) => {
  const queries = await stubCallOrder(page);
  await page.goto("/tests/reports/index.html?operator");
  await expect(page.getByRole("link", { name: /Ordem prevista de ligações/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Curva ABC/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Ordem de ligações", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Operador" })).toHaveCount(0);
  await page.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(page.getByRole("table", { name: "Fila de Ana" })).toBeVisible();
  expect(queries[0].searchParams.get("operator")).toBe("1");
});
