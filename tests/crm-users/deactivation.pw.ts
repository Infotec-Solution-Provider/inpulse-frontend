import { test, expect } from "@playwright/test";

const url = "/tests/crm-users/index.html?registration";

test("requires an agenda destination, retries the same confirmation and enables ERP and review actions", async ({ page }) => {
  await page.goto(url);
  await page.getByRole("tab", { name: "Acesso", exact: true }).click();
  await page.getByRole("button", { name: "Desativar usuário", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Desativar usuário · Maria/ });
  await expect(dialog.getByText("Cliente Alfa · CRM #10 · ERP 00010")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Confirmar desativação" })).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Destino da agenda #55" }).click();
  await page.getByRole("option", { name: "João" }).click();
  await page.evaluate(() => { window.userTest.failure = "network"; });
  await dialog.getByRole("button", { name: "Confirmar desativação" }).click();
  await expect(dialog.getByText(/A baixa pode ter sido concluída/)).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Destino da agenda #55" })).toBeDisabled();
  await page.evaluate(() => { window.userTest.failure = ""; });
  await dialog.getByRole("button", { name: "Consultar confirmação" }).click();

  const review = page.getByRole("dialog", { name: /Revisar desativação · Maria/ });
  await expect(review.getByText(/Usuário desativado/)).toBeVisible();
  await expect(review.getByText(/Data da desativação: 30\/12\/2026 08:44/)).toBeVisible();
  await expect(review.getByText(/2026-12-17 14:00:00/)).toBeVisible();
  const writes = await page.evaluate(() => window.userTest.writes);
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[0]).toMatchObject({ operation: "deactivate", data: {
    decisions: [{ scheduleId: 55, destination: 43 }],
  } });
  const downloaded = page.waitForEvent("download");
  await review.getByRole("button", { name: "Baixar lista para ajuste no ERP" }).click();
  expect((await downloaded).suggestedFilename()).toBe("ajuste-erp-operador-42.csv");
  await review.getByRole("button", { name: "Confirmar ajuste no ERP" }).click();
  await expect(review.getByRole("button", { name: "Ajuste no ERP confirmado" })).toBeDisabled();

  await review.getByRole("combobox", { name: "Destino da agenda #56" }).click();
  await page.getByRole("option", { name: "Agenda pública" }).click();
  await review.getByRole("button", { name: "Confirmar destino" }).click();
  await expect(review.getByText("Revisada", { exact: true })).toBeVisible();
});

test("mantém a hora de Brasília do comprovante selecionado ao revisar outra desativação", async ({ page }) => {
  await page.goto(url + "&deactivation-history");
  await page.getByRole("tab", { name: "Acesso", exact: true }).click();
  await page.getByRole("button", { name: "Revisar desativação", exact: true }).click();
  const review = page.getByRole("dialog", { name: /Revisar desativação · Maria/ });
  const cases = review.getByRole("combobox", { name: "Desativação" });
  await expect(cases).toHaveText("30/12/2026 08:44 · 12345678");
  await cases.click();
  await page.getByRole("option", { name: "20/12/2026 22:15 · 87654321" }).click();
  await expect(review.getByText(/Data da desativação: 20\/12\/2026 22:15/)).toBeVisible();
  await expect(review.getByText(/Comprovante 87654321-/)).toBeVisible();
  expect(await page.evaluate(() => window.userTest.writes)).toEqual([]);
});

test("keeps a reserved attempt without a result from being silently transferred", async ({ page }) => {
  await page.goto(url + "&deactivation-blocked");
  await page.getByRole("tab", { name: "Acesso", exact: true }).click();
  await page.getByRole("button", { name: "Desativar usuário", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Desativar usuário · Maria/ });
  await expect(dialog.getByText(/Resolva a ligação em curso ou sem resultado/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Confirmar desativação" })).toBeDisabled();
  expect(await page.evaluate(() => window.userTest.writes)).toEqual([]);
});

test("opens the same action in the legacy registration", async ({ page }) => {
  await page.goto("/tests/crm-users/index.html?legacy-modal&flags-off");
  await page.getByRole("button", { name: "Desativar usuário", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Desativar usuário/ });
  await expect(dialog.getByRole("combobox", { name: "Destino da agenda #55" })).toBeVisible();
});
