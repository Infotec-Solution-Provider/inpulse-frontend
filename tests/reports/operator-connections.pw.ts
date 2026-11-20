import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Conexão telefônica observada shows the observed union, gaps and CSV records", async ({
  page,
}) => {
  let selection: string | null = null;
  await page.route("http://fixture-reports/api/reports/operator-connections**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    expect(request.headers().authorization).toBe("Bearer tenant-a");
    if (url.pathname.endsWith("/options"))
      return route.fulfill({
        headers,
        json: { data: { options: [{ id: 7, label: "Ana" }], hasMore: false } },
      });
    selection = url.searchParams.get("operatorIds");
    const gap = {
      id: "1",
      operatorId: 7,
      operator: "Ana",
      startedAt: "2026-11-19 09:10:00",
      lastSeenAt: "2026-11-19 09:12:00",
      endedAt: "2026-11-19 09:12:00",
      resumedAt: "2026-11-19 09:18:00",
      observedSeconds: 120,
      gapSeconds: 360,
      status: "gap",
    };
    return route.fulfill({
      headers,
      json: {
        data: {
          rows: [
            gap,
            {
              ...gap,
              id: "2",
              startedAt: "2026-11-19 09:18:00",
              lastSeenAt: "2026-11-19 09:21:00",
              endedAt: null,
              resumedAt: null,
              observedSeconds: 180,
              gapSeconds: null,
              status: "silent",
            },
            {
              ...gap,
              id: "3",
              startedAt: "2026-11-19 09:19:00",
              lastSeenAt: "2026-11-19 09:21:00",
              endedAt: "2026-11-19 09:21:00",
              resumedAt: null,
              observedSeconds: 120,
              gapSeconds: null,
              status: "disconnected",
            },
          ],
          byOperator: [{ operatorId: 7, operator: "Ana", observedSeconds: 300 }],
        },
      },
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await expect(page.getByRole("link", { name: /Conexão telefônica observada/ })).toBeVisible();
  await page.getByRole("button", { name: "Ver conexões", exact: true }).click();
  await page.getByRole("combobox", { name: "Operadores" }).fill("Ana");
  await page.getByRole("option", { name: /Ana/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Gerar relatório" }).click();

  const totals = page.getByRole("table", { name: "Totais por operador" });
  const detail = page.getByRole("table", { name: "Segmentos de conexão" });
  await expect(totals.getByRole("cell", { name: "00:05:00" })).toBeVisible();
  expect(selection).toBe("7");
  await expect(detail.getByRole("cell", { name: "00:06:00" })).toBeVisible();
  await expect(detail.getByRole("cell", { name: "Sem heartbeat há mais de 90 s" })).toBeVisible();
  await expect(detail.getByRole("cell", { name: "19/11/2026 09:18:00" }).first()).toBeVisible();

  for (const kind of ["Totais por operador", "Segmentos de conexão"]) {
    const download = page.waitForEvent("download");
    const section = page
      .getByRole("region", { name: kind, exact: true })
      .filter({ has: page.getByRole("button", { name: "Exportar CSV" }) });
    await section.getByRole("button", { name: "Exportar CSV" }).click();
    const csv = await readFile((await (await download).path())!, "utf8");
    if (kind === "Totais por operador") expect(csv).toContain('"7";"Ana";"300"');
    else expect(csv).toContain('"Lacuna na sessão";"120";"2026-11-19 09:18:00";"360"');
  }
});
