import { expect, test } from "@playwright/test";

test("confirms only the client and revision from the displayed repair preview", async ({ page }) => {
  await page.goto("/tests/crm-marketing/index.html?panel=repair");
  await page.getByRole("button", { name: "Manutenção de campanhas" }).click();
  const dialog = page.getByRole("dialog");
  const customer = dialog.getByRole("textbox", { name: "Código do cliente" });
  const confirm = dialog.getByRole("button", { name: "Confirmar alteração" });
  await customer.fill("12");
  await dialog.getByRole("button", { name: "Consultar prévia" }).click();
  await expect(dialog.getByText("Novo agendamento em Prospecção")).toBeVisible();
  await customer.fill("13");
  await expect(confirm).toHaveCount(0);
  await dialog.getByRole("button", { name: "Consultar prévia" }).click();
  await expect(dialog.getByText("Cliente Exemplo · #13")).toBeVisible();
  await confirm.click();
  await expect(dialog.getByText("1 agendamento alterado.")).toBeVisible();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls).toMatchObject([{
    name: "repairCampaign",
    instance: "tenant-a",
    token: "token-a",
    payload: { routine: "include", customerId: 13, revision: "a".repeat(64) },
  }]);
});
