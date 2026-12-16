import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("personalized list requests subsequent pages and resets the page when searching", async ({
  page,
}) => {
  const requests: URLSearchParams[] = [];
  await page.route("http://fixture-reports/api/reports/generated?*", async (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ headers });
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const number = Number(params.get("page"));
    const title = params.get("q") ? "Relatório São Paulo" : "Relatório da página " + number;
    return route.fulfill({
      headers,
      json: {
        data: {
          items: [
            { id: "artifact-" + number, title, status: "SAVED", updatedAt: "2026-11-01T12:00:00Z" },
          ],
          hasNext: number === 1 && !params.get("q"),
          page: number,
        },
      },
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await page.getByRole("button", { name: "Lista personalizada" }).click();
  await expect(page.getByRole("link", { name: /Relatório da página 1/ })).toBeVisible();
  await page.getByRole("button", { name: "Próxima" }).click();
  await expect(page.getByRole("link", { name: /Relatório da página 2/ })).toBeVisible();
  await page
    .getByRole("textbox", { name: "Pesquisar relatórios personalizados" })
    .fill("Sao Paulo");
  await expect(page.getByRole("link", { name: /Relatório São Paulo/ })).toBeVisible();
  expect(requests.map((params) => [params.get("page"), params.get("q")])).toEqual([
    ["1", null],
    ["2", null],
    ["1", "Sao Paulo"],
  ]);
});

test("generated line PNG and full table use the same source with independent limits", async ({
  page,
}) => {
  const rows = Array.from({ length: 101 }, (_, index) => ({
    label: "Dia " + (index + 1),
    number: index - 42,
  }));
  const artifact = {
    id: "fixture-report",
    title: "Consulta compartilhada",
    createdByUserId: 1,
    status: "SAVED",
    filters: [],
    findings: [],
    limitations: [],
    sources: [],
    datasets: [{ id: "series", label: "Dados" }],
    blocks: [
      {
        id: "line",
        title: "Histórico por dia",
        datasetId: "series",
        type: "line",
        xKey: "label",
        yKeys: ["number"],
        position: 0,
      },
      {
        id: "table",
        title: "Registros da consulta",
        datasetId: "series",
        type: "table",
        position: 1,
      },
    ],
  };
  await page.route("http://fixture-reports/**", async (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ headers });
    return route.fulfill({
      headers,
      json: {
        data:
          route.request().method() === "GET"
            ? artifact
            : {
                artifact,
                filterValues: {},
                datasets: [
                  {
                    id: "series",
                    totalRows: rows.length,
                    rows,
                    columns: ["label", "number"],
                    truncated: false,
                  },
                ],
                executedAt: "2026-11-18T10:00:00Z",
                durationMs: 1,
              },
      },
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await page.getByRole("button", { name: "Personalizado", exact: true }).click();
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText("O gráfico mostra os primeiros 100 registros.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Registros da consulta" }).getByRole("grid"),
  ).toBeVisible();
  await expect(page.getByText(/of 101|de 101/)).toBeVisible();
  const chart = page.locator('[data-report-block="line"]');
  await expect(chart.locator("path.recharts-line-curve")).toHaveCount(1);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar Histórico por dia em PNG" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(bytes.length).toBeGreaterThan(5_000);
});
