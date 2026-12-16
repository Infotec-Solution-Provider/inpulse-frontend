import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,OPTIONS",
};

const closed = {
  id: "1",
  operatorId: 7,
  operator: "Ana",
  reasonId: 9,
  reason: "Café",
  startedAt: "2026-11-18 23:55:00",
  endedAt: "2026-11-19 00:05:00",
  limitSeconds: 240,
  durationSeconds: 300,
  exceededSeconds: 60,
  status: "completed",
};

test("Pausas Realizadas filters operators and exports every row across pages", async ({ page }) => {
  const requests: URL[] = [];
  await page.route("http://fixture-reports/api/reports/operator-pauses**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const fulfill = (data: unknown) => route.fulfill({ headers, json: { data } });
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    expect(request.headers().authorization).toBe("Bearer tenant-a");
    if (url.pathname.endsWith("/options")) {
      expect(url.searchParams.get("includeInactive")).toBe("true");
      return fulfill({
        options: [
          { id: 7, label: "Ana" },
          { id: 8, label: "Bia (inativo)" },
        ],
        hasMore: false,
      });
    }
    requests.push(url);
    if (url.searchParams.get("view") === "open")
      return fulfill({
        rows: [{ ...closed, endedAt: null, reason: "Pausa vigente", status: "open" }],
        byOperator: [],
      });
    return fulfill({
      rows: Array.from({ length: 26 }, (_, index) => ({
        ...closed,
        id: String(index + 1),
        reason: index === 25 ? "Última página" : closed.reason,
      })),
      byOperator: [
        { operatorId: 7, operator: "Ana", count: 26, seconds: 7800, exceededSeconds: 1560 },
      ],
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await expect(page.getByRole("link", { name: /Pausas Realizadas/ })).toBeVisible();
  await page.getByRole("button", { name: "Ver pausas", exact: true }).click();
  await page.getByRole("checkbox", { name: "Incluir inativos na seleção" }).check();
  await page.getByRole("combobox", { name: "Operadores" }).fill("Bia");
  await page.getByRole("option", { name: /Bia \(inativo\)/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Gerar relatório" }).click();
  const detail = page.getByRole("table", { name: "Intervalos de pausa" });
  await expect(detail.getByRole("cell", { name: "18/11/2026 23:55:00" }).first()).toBeVisible();
  expect(requests[0].searchParams.get("operatorIds")).toBe("8");
  await expect(
    page
      .getByRole("table", { name: "Totais por operador" })
      .getByRole("cell", { name: "02:10:00" }),
  ).toBeVisible();
  await expect(detail.getByText("Última página")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const csv = await readFile((await (await download).path())!, "utf8");
  expect(csv).toContain("Última página");
  expect(csv).toContain('"240";"300";"60";"Encerrada"');

  await page.getByRole("tab", { name: "Em andamento" }).click();
  await expect(detail.getByText("Pausa vigente")).toBeVisible();
  await expect(
    detail.getByRole("columnheader", { name: "Decorrido no período (provisório)" }),
  ).toBeVisible();
  await expect(page.getByRole("table", { name: "Totais por operador" })).toHaveCount(0);
});

test("a delayed pause result cannot appear or be exported after switching company", async ({
  page,
}) => {
  let release!: () => void;
  const oldResponse = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const wasRequested = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route("http://fixture-reports/api/reports/operator-pauses?*", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    const tenant = request.headers()["x-crm-instance"];
    expect(request.headers().authorization).toBe(`Bearer ${tenant}`);
    if (tenant === "tenant-a") {
      started();
      await oldResponse;
    }
    await route
      .fulfill({
        headers,
        json: {
          data: {
            rows: [{ ...closed, operator: tenant === "tenant-a" ? "Empresa A" : "Empresa B" }],
            byOperator: [],
          },
        },
      })
      .catch((error) => {
        if (tenant !== "tenant-a") throw error;
      });
  });
  try {
    await page.goto("/tests/reports/index.html?expanded");
    await page.getByRole("button", { name: "Ver pausas", exact: true }).click();
    await page.getByRole("button", { name: "Gerar relatório" }).click();
    await wasRequested;
    await page.getByRole("button", { name: "Trocar tenant" }).click();
    await expect(page.getByRole("button", { name: "Exportar CSV" })).toHaveCount(0);
    await page.getByRole("button", { name: "Gerar relatório" }).click();
    await expect(page.getByRole("cell", { name: /Empresa B/ })).toBeVisible();
    release();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar CSV" }).click();
    const csv = await readFile((await (await download).path())!, "utf8");
    expect(csv).toContain("Empresa B");
    expect(csv).not.toContain("Empresa A");
  } finally {
    release();
  }
});
