import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { setupTelephony } from "./telephony-fixtures";

const referenceDate = "2026-12-16";
const finished = {
  id: 101, operatorId: 7, operatorName: "Joana", customerId: 11, customerName: "Padaria Modelo",
  phone: "0051000000001", receivedAt: "2026-12-16 09:12:00", finishedAt: "2026-12-16 09:13:00",
  result: null, observation: "=1+2", exceeded: true, exceededTime: "00:00:32", action: "Existente",
};
const incoming = {
  id: 102, operatorId: null, operatorName: null, customerId: null, customerName: null,
  phone: "0051000000002", receivedAt: "2026-12-16 10:20:00", finishedAt: null,
  result: null, observation: null, exceeded: null, exceededTime: null, action: "RECEBIDA",
};
const lost = {
  id: 101, operatorId: 7, operatorName: "Joana", phone: "0051000000001",
  receivedAt: "2026-12-16 09:12:00", observation: "Motivo registrado pelo operador",
};

test("Receptivo exibe desfechos registrados e exporta o recorte de perdas", async ({ page }) => {
  const filters: Record<string, unknown>[] = [];
  let exported: Record<string, unknown> | undefined;
  await page.route("**/api/customers/monitor/receptive/*", async route => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
    const body = route.request().postDataJSON();
    const missed = body.filters.view === "missed";
    if (route.request().url().endsWith("/export")) {
      exported = body.filters;
      await route.fulfill({ json: { data: { items: missed ? [lost] : [finished] } } });
      return;
    }
    filters.push(body.filters);
    const items = missed ? [lost] : body.filters.status === "finished" ? [finished] : [incoming, finished];
    await route.fulfill({
      json: { data: {
        items, totalCount: items.length, page: 1, pageSize: 20, referenceDate,
        summary: { finishedCount: 1, unfinishedCount: 1, unlinkedCount: 1 },
      } },
    });
  });
  await setupTelephony(page);
  await page.getByRole("link", { name: "Chamadas Receptivas", exact: true }).click();
  const calls = page.getByRole("table", { name: "Chamadas receptivas" });
  await expect(calls.getByText("Sem finalização registrada")).toBeVisible();
  await expect(calls.getByText("Sem vínculo")).toBeVisible();
  await expect(calls.getByText("Excedeu 00:00:32")).toBeVisible();
  await expect(calls.getByText("Finalizada", { exact: true })).toBeVisible();
  await expect(calls.getByText("Perdida", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Período de", { exact: true })).toHaveValue(referenceDate);
  await page.getByLabel("Período de", { exact: true }).fill("2026-12-15");
  await page.getByRole("combobox", { name: "Situação" }).click();
  await page.getByRole("option", { name: "Finalizada", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => filters.at(-1)).toMatchObject({ from: "2026-12-15", to: referenceDate, status: "finished" });
  await expect(calls.getByText("Sem vínculo")).toHaveCount(0);

  await page.getByRole("button", { name: "Perdas registradas" }).click();
  const misses = page.getByRole("table", { name: "Perdas registradas" });
  await expect(misses.getByText("Motivo registrado pelo operador")).toBeVisible();
  await expect(calls).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const file = await download;
  expect(exported).toEqual({ view: "missed", from: "2026-12-15", to: referenceDate });
  expect(file.suggestedFilename()).toBe("perdas-registradas.csv");
  const csv = await readFile(await file.path(), "utf8");
  expect(csv).toContain("Motivo registrado pelo operador");
  expect(csv).toContain("0051000000001");
});

test("Receptivo retoma a consulta manual e pausa a atualização automática", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/customers/monitor/receptive/search", route => {
    reads++;
    return route.fulfill({ json: { data: {
      items: [], totalCount: 0, page: 1, pageSize: 20, referenceDate,
      summary: { finishedCount: 0, unfinishedCount: 0, unlinkedCount: 0 },
    } } });
  });
  await page.clock.install();
  await setupTelephony(page);
  await page.getByRole("link", { name: "Chamadas Receptivas", exact: true }).click();
  await expect(page.getByText("Nenhum registro no período")).toBeVisible();
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect.poll(() => reads).toBe(2);
  await page.getByRole("button", { name: "Retomar atualização automática" }).click();
  await expect(page.getByText(/Atualização a cada 30 segundos/)).toBeVisible();
  await page.clock.fastForward(30_100);
  await expect.poll(() => reads).toBe(3);
  await page.getByRole("button", { name: "Pausar atualização automática" }).click();
  await expect(page.getByText(/Atualização automática pausada/)).toBeVisible();
  await page.clock.fastForward(30_100);
  expect(reads).toBe(3);
});

test("Receptivo respeita o módulo de Telefonia e a restrição a administradores", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/customers/monitor/receptive/search", route => {
    reads++;
    return route.abort();
  });
  await page.goto("/tests/monitor/index.html?telephony-off");
  await page.waitForFunction(() => Boolean(window.monitorHarness?.navigate));
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/telephony/receptive"));
  await expect(page.getByRole("alert").getByText(/Monitoria de telefonia indisponível/)).toBeVisible();
  await page.evaluate(() => window.monitorHarness.setRole("ATIVO"));
  await expect(page.getByRole("alert").getByText(/apenas para administradores/)).toBeVisible();
  expect(reads).toBe(0);
});
