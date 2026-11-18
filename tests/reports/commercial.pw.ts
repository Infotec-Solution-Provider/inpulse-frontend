import { expect, test, type Page, type Route } from "@playwright/test";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
};
const respond = (route: Route, data: unknown, status = 200) =>
  route.fulfill({ status, headers, json: { data } });
const base = "/tests/reports/index.html?expanded";

async function openReport(page: Page, tab: string, endDate = "2026-11-30") {
  await page.goto(base);
  await page.getByRole("button", { name: tab, exact: true }).click();
  await page.getByLabel("Data inicial").fill("2026-11-01");
  await page.getByLabel("Data final").fill(endDate);
}

const goal = {
  id: 1,
  year: 2026,
  month: 11,
  targetRevenue: 1234.56,
  targetSalesCount: 0,
  targetAvgTicket: null,
  updatedAt: "2026-11-01T00:00:00.000Z",
};
const dashboard = {
  summary: { totalCompras: 1, totalFaturamento: 123.45, ticketMedio: 123.45 },
  byOperator: [
    {
      operadorId: 9,
      operadorNome: "João Tester",
      totalCompras: 1,
      totalFaturamento: 123.45,
      ticketMedio: 123.45,
      propostasConvertidas: 0,
    },
  ],
  byPeriod: [],
  byPeriodByOperator: [],
  byTipo: [],
  byFormaPgto: [],
};

test("general goals preserve cents, integer zero, null, and the loaded version", async ({
  page,
}) => {
  const writes: unknown[] = [];
  let goalReads = 0;
  await page.route("http://fixture-marketing/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return respond(route, null);
    if (request.method() === "PUT") {
      writes.push(request.postDataJSON());
      return respond(route, goal);
    }
    if (request.url().includes("/goals?")) {
      goalReads++;
      return respond(route, { general: goal, operators: [] });
    }
    return respond(route, dashboard);
  });
  await openReport(page, "Metas");
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByLabel("Meta de faturamento")).toHaveValue("1234.56");
  await page.getByRole("button", { name: "Salvar meta geral" }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({
    targetRevenue: 1234.56,
    targetSalesCount: 0,
    targetAvgTicket: null,
    expectedUpdatedAt: goal.updatedAt,
  });
  await expect.poll(() => goalReads).toBe(2);

  await page.getByLabel("Data final").fill("2026-12-01");
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText(/período dentro de um único mês/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar meta geral" })).toHaveCount(0);
  expect(goalReads).toBe(2);
});

test("team uses an applied monthly assignment with preview and an explicit confirmation", async ({
  page,
}) => {
  const previews: unknown[] = [];
  const writes: unknown[] = [];
  await page.route("http://fixture-marketing/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") return respond(route, null);
    if (url.pathname.endsWith("/goal-assignments/participants")) {
      return respond(route, { data: [{ operadorId: 9, name: "João Tester" }], hasNext: false });
    }
    if (url.pathname.endsWith("/goal-assignments/preview")) {
      previews.push(request.postDataJSON());
      return respond(route, {
        previewHash: "a".repeat(64),
        total: 1234.56,
        rows: [{ operadorId: 9, name: "João Tester", value: 1234.56, previous: null }],
      });
    }
    if (url.pathname.endsWith("/goal-assignments") && request.method() === "POST") {
      writes.push(request.postDataJSON());
      return respond(route, { id: 1 });
    }
    if (url.pathname.endsWith("/goal-assignments")) return respond(route, []);
    if (url.pathname.endsWith("/goals")) return respond(route, { general: null, operators: [] });
    if (url.pathname.endsWith("/dashboard")) return respond(route, dashboard);
    return respond(route, null, 404);
  });
  await openReport(page, "Equipe");
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByRole("cell", { name: "João Tester", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Pesquisar nos resultados" }).fill("joao");
  await expect(page.getByRole("cell", { name: "João Tester", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Atribuir metas", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Atribuir metas · 11/2026" });
  await expect(dialog.getByLabel("Ano da atribuição")).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "João Tester (#9)" }).check();
  await dialog
    .getByRole("textbox", { name: "Meta individual de cada participante" })
    .fill("1.234,56");
  await dialog.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(dialog.getByRole("region", { name: "Prévia da atribuição" })).toBeVisible();
  expect(previews[0]).toMatchObject({
    year: 2026,
    month: 11,
    amount: "1234.56",
    participants: [9],
  });
  expect(writes).toHaveLength(0);
  await dialog.getByRole("button", { name: "Confirmar atribuição" }).click();
  await expect(dialog.getByText("Metas atribuídas e histórico registrado.")).toBeVisible();
  expect(writes).toHaveLength(1);
});

test("origin ranking uses the best score and prints all rows to a real PDF", async ({
  page,
  context,
}, testInfo) => {
  await page.addInitScript(() => {
    const append = HTMLElement.prototype.append;
    HTMLElement.prototype.append = function (...nodes: (Node | string)[]) {
      append.apply(this, nodes);
      for (const node of nodes) {
        if (!(node instanceof HTMLIFrameElement) || !node.title.includes("Origem x Qualidade"))
          continue;
        const printWindow = node.contentWindow;
        if (!printWindow) continue;
        printWindow.print = () => {
          const saved = document.createElement("template");
          saved.id = "print-capture";
          saved.textContent = printWindow.document.documentElement.outerHTML;
          append.call(document.body, saved);
          printWindow.dispatchEvent(new Event("afterprint"));
        };
      }
    };
  });
  const origins = Array.from({ length: 28 }, (_, index) => ({
    originId: index + 1,
    originName: [
      "Conversão Forte",
      "Receita <alta>",
      ...Array.from({ length: 25 }, (_, n) => `Origem ${n + 1}`),
      "Última origem",
    ][index]!,
    leadsCount: 3,
    customersWithPurchases: 1,
    purchasesCount: 1,
    convertedProposalsCount: 0,
    revenue: index === 1 ? 900 : 60,
    conversionRate: 33.33,
    averageTicket: 60,
    revenuePerLead: index === 1 ? 300 : 20,
    qualityScore: 99 - index,
    qualityLabel: "Alta",
  }));
  await page.route("http://fixture-marketing/**", (route) =>
    respond(
      route,
      route.request().method() === "OPTIONS"
        ? null
        : {
            periodStart: "2026-11-01",
            periodEnd: "2026-11-30",
            origins,
            summary: {
              totalLeads: 84,
              conversionRate: 33.33,
              totalCustomersWithPurchases: 28,
              totalRevenue: 2520,
              totalPurchases: 28,
              bestOrigin: "Conversão Forte",
              revenuePerLead: 30,
            },
          },
    ),
  );
  await openReport(page, "Origens");
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText(/99 pontos .*20,00 por lead/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Última origem" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Pesquisar nos resultados" }).fill("ultima origem");
  await expect(page.getByRole("cell", { name: "Última origem" })).toBeVisible();
  await page.getByRole("button", { name: "Imprimir ou salvar PDF" }).click();
  const markup = await page.locator("#print-capture").evaluate((element) => element.textContent);
  expect(markup).toContain("Receita &lt;alta&gt;");
  const print = await context.newPage();
  await print.setContent("<!doctype html>" + markup);
  await expect(print.getByRole("row")).toHaveCount(29);
  await expect(print.getByRole("cell", { name: "Última origem" })).toBeVisible();
  const pdf = await print.pdf({
    path: testInfo.outputPath("origem-qualidade.pdf"),
    preferCSSPageSize: true,
  });
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  expect(pdf.length).toBeGreaterThan(5000);
  await print.close();
});

test("losses show the full outcomes and sends the selected channel", async ({ page }) => {
  const applied: Array<string | null> = [];
  const byReason = Array.from({ length: 30 }, (_, index) => ({
    resultId: index + 1,
    resultName: index === 29 ? "Último motivo" : `Motivo ${index + 1}`,
    lossesCount: 30 - index,
    share: 2,
  }));
  await page.route("http://fixture-marketing/**", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null);
    applied.push(new URL(route.request().url()).searchParams.get("channel"));
    return respond(route, {
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      summary: {
        totalFinishedAttendances: 500,
        totalLosses: 465,
        unclassifiedAttendances: 10,
        lossRate: 93,
        topReason: "Motivo 1",
        operatorsImpacted: 1,
      },
      byReason,
      byOperator: [{ operatorName: "João", lossesCount: 465, share: 100 }],
      byChannel: [],
      dailySeries: [],
    });
  });
  await openReport(page, "Perdas");
  await page.getByRole("combobox", { name: "Canal" }).click();
  await page.getByRole("option", { name: "WhatsApp" }).click();
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText("10 sem resultado identificado")).toBeVisible();
  const reasons = page.getByRole("region", { name: "Perdas por motivo", exact: true });
  await reasons.getByRole("textbox", { name: "Pesquisar nos resultados" }).fill("ultimo motivo");
  await expect(reasons.getByRole("cell", { name: "Último motivo" })).toBeVisible();
  expect(applied).toEqual(["WHATSAPP"]);
});
