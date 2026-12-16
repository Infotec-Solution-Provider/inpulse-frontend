import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Conexão telefônica observada reconciles the overview, filters, CSV and printable PDF", async ({
  page,
  context,
}) => {
  let selection: string | null = null;
  let calls = 0;
  const operator = "Ana <Sul>";
  await page.addInitScript(() => {
    const append = HTMLElement.prototype.append;
    HTMLElement.prototype.append = function (...nodes) {
      append.apply(this, nodes);
      for (const node of nodes) {
        if (
          !(node instanceof HTMLIFrameElement) ||
          !node.title.startsWith("Conexão telefônica observada")
        )
          continue;
        const printWindow = node.contentWindow;
        if (!printWindow) continue;
        printWindow.print = () => {
          const captured = document.createElement("template");
          captured.id = "connection-print";
          captured.textContent = printWindow.document.documentElement.outerHTML;
          append.call(document.body, captured);
          printWindow.dispatchEvent(new Event("afterprint"));
        };
      }
    };
  });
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
        json: { data: { options: [{ id: 7, label: operator }], hasMore: false } },
      });
    calls++;
    selection = url.searchParams.get("operatorIds");
    const gap = {
      id: "1",
      operatorId: 7,
      operator,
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
          byOperator: [{ operatorId: 7, operator, observedSeconds: 300 }],
          checkedAt: "2026-11-20 11:30:00",
          analysis: {
            totals: {
              observedSeconds: 300,
              operatorsObserved: 1,
              segments: 3,
              knownGaps: 1,
              gapsWithoutReturn: 0,
              silent: 1,
              invalid: 0,
              overlapSeconds: 120,
            },
            operators: [
              {
                operatorId: 7,
                operator,
                observedSeconds: 300,
                segments: 3,
                knownGaps: 1,
                gapsWithoutReturn: 0,
                silent: 1,
                invalid: 0,
              },
            ],
            timeline: {
              granularity: "day",
              periods: [
                {
                  startDate: "2026-11-18",
                  endDate: "2026-11-18",
                  observedSeconds: 0,
                  operatorsWithTime: 0,
                },
                {
                  startDate: "2026-11-19",
                  endDate: "2026-11-19",
                  observedSeconds: 300,
                  operatorsWithTime: 1,
                },
              ],
            },
          },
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
  await page.getByLabel("Data inicial").fill("2026-11-18");
  await page.getByLabel("Data final").fill("2026-11-19");
  await page.getByRole("button", { name: "Gerar relatório" }).click();

  const totals = page.getByRole("table", { name: "Totais por operador" });
  await expect(totals.getByRole("cell", { name: "00:05:00" })).toBeVisible();
  expect(selection).toBe("7");
  await expect(page.getByText(/eliminou 00:02:00 de sobreposição/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Evolução do tempo observado", exact: true }),
  ).toBeVisible();

  const exportCsv = async (title: string) => {
    const download = page.waitForEvent("download");
    const section = page.getByRole("region", { name: title, exact: true });
    await section.getByRole("button", { name: "Exportar CSV" }).click();
    return readFile((await (await download).path())!, "utf8");
  };
  expect(await exportCsv("Totais por operador")).toContain(
    '"7";"Ana <Sul>";"300";"3";"1";"0";"1";"0"',
  );
  expect(await exportCsv("Evolução por período")).toContain('"2026-11-19";"2026-11-19";"300";"1"');

  await page.getByRole("button", { name: "Imprimir resumo / salvar PDF" }).click();
  const markup = await page.locator("#connection-print").textContent();
  expect(markup).toContain("Ana &lt;Sul&gt;");
  expect(markup).toContain("20/11/2026 11:30:00");
  const printPage = await context.newPage();
  await printPage.setContent("<!doctype html>" + markup);
  await expect(
    printPage.getByRole("heading", { name: "Evolução do tempo observado" }),
  ).toBeVisible();
  const pdf = await printPage.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await printPage.close();

  await totals.getByRole("button", { name: /Ver segmentos de Ana/ }).click();
  await expect(page.getByRole("tab", { name: "Segmentos" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const detail = page.getByRole("table", { name: "Segmentos de conexão" });
  await expect(detail.getByRole("cell", { name: "00:06:00" })).toBeVisible();
  await expect(detail.getByRole("cell", { name: "Sem heartbeat há mais de 90 s" })).toBeVisible();
  await expect(detail.getByRole("cell", { name: "19/11/2026 09:18:00" }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Situação do segmento" }).click();
  await page.getByRole("option", { name: "Desconexão registrada", exact: true }).click();
  const segmentsCsv = await exportCsv("Segmentos de conexão");
  expect(segmentsCsv).toContain("Desconexão registrada");
  expect(segmentsCsv).not.toContain("Lacuna na sessão");

  await page.getByRole("tab", { name: "Lacunas" }).click();
  await page.getByRole("combobox", { name: "Tipo de lacuna" }).click();
  await page.getByRole("option", { name: "Com retomada registrada", exact: true }).click();
  const gaps = await exportCsv("Lacunas e falta de sinal");
  expect(gaps).toContain('"2026-11-19 09:12:00";"2026-11-19 09:18:00";"Lacuna na sessão";"360"');
  expect(gaps).not.toContain("Sem heartbeat");
  await page.getByLabel("Data inicial").fill("2026-11-17");
  await expect(page.getByRole("button", { name: "Imprimir lacunas / salvar PDF" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Exportar CSV" })).toBeDisabled();
  expect(calls).toBe(1);
});
