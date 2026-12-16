import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,OPTIONS",
};

const coverage = { status: "available", earliest: "2020-01-02", latest: "2026-11-19" };
const login = {
  id: "100",
  operatorId: 7,
  operator: "Ana",
  startedAt: "2026-11-18 23:55:00",
  endedAt: "2026-11-19 00:05:00",
  durationSeconds: 600,
  module: "Receptivo",
  status: "completed",
};

test("the Delphi report exports recorded login sessions and shows missing coverage per company", async ({ page }) => {
  await page.route("http://fixture-reports/api/reports/operator-logins**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    const tenant = request.headers()["x-crm-instance"];
    expect(request.headers().authorization).toBe(`Bearer ${tenant}`);
    const data = tenant === "tenant-a"
      ? {
          coverage,
          rows: [
            login,
            { ...login, id: "101", endedAt: null, durationSeconds: null, status: "open" },
          ],
        }
      : { coverage: { status: "unavailable", earliest: null, latest: null }, rows: [] };
    return route.fulfill({ headers, json: { data } });
  });

  await page.goto("/tests/reports/index.html?expanded");
  await expect(page.getByRole("link", { name: /Histórico de login do Delphi/ })).toBeVisible();
  await page.getByRole("button", { name: "Ver histórico Delphi" }).click();
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText(/02\/01\/2020 a 19\/11\/2026/)).toBeVisible();
  const sessions = page.getByRole("table", { name: "Sessões do Delphi" });
  await expect(sessions.getByRole("cell", { name: "00:10:00" })).toBeVisible();
  await expect(sessions.getByRole("cell", { name: "Saída não registrada" })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^login-delphi_/);
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain('"600";"Encerrada";"Delphi"');
  expect(csv).toContain('"";"";"Saída não registrada";"Delphi"');

  await page.getByRole("button", { name: "Trocar tenant" }).click();
  await expect(sessions).toHaveCount(0);
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  await expect(page.getByText("O histórico do Delphi está indisponível nesta empresa.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Exportar CSV" })).toHaveCount(0);
});

test("Pausas Realizadas queries and exports Web and Delphi independently", async ({ page }) => {
  const sources: (string | null)[] = [];
  await page.route("http://fixture-reports/api/reports/operator-pauses?*", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    const source = new URL(request.url()).searchParams.get("source");
    sources.push(source);
    const data = {
      rows: [{
        id: "2",
        operatorId: 7,
        operator: "Ana",
        reasonId: 1,
        reason: source === "delphi" ? "Pausa do Delphi" : "Pausa web",
        startedAt: login.startedAt,
        endedAt: login.endedAt,
        limitSeconds: 300,
        durationSeconds: 600,
        exceededSeconds: 300,
        status: "completed",
      }],
      byOperator: [],
      ...(source === "delphi" ? { coverage } : {}),
    };
    return route.fulfill({ headers, json: { data } });
  });

  await page.goto("/tests/reports/index.html?expanded");
  await page.getByRole("button", { name: "Ver pausas", exact: true }).click();
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  const details = page.getByRole("table", { name: "Intervalos de pausa" });
  await expect(details.getByRole("cell", { name: "Pausa web" })).toBeVisible();
  await page.getByRole("button", { name: "Delphi", exact: true }).click();
  await expect(details.getByRole("cell", { name: "Pausa do Delphi" })).toBeVisible();
  await expect(details.getByRole("cell", { name: "Pausa web" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Em andamento" })).toHaveCount(0);
  expect(sources).toEqual([null, "delphi"]);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^pausas-delphi_/);
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain('"300";"600";"300";"Encerrada";"Delphi"');
});
