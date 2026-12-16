import { expect, test } from "@playwright/test";

test("imports priorities, adds a municipality by UF, and activates after comparison", async ({ page }) => {
  await page.goto("/tests/crm-marketing/index.html?panel=ordering");
  await page.getByRole("tab", { name: "Localidades" }).click();
  await page.getByRole("button", { name: "Importar prioridades atuais" }).click();
  await page.getByRole("combobox", { name: "Lista de prioridades" }).click();
  await page.getByRole("option", { name: "Municípios · Santa Catarina (SC)" }).click();
  await expect(page.getByText("Joinville — SC")).toBeVisible();
  await page.getByRole("combobox", { name: "Adicionar município" }).fill("blume");
  await page.getByRole("option", { name: "Blumenau / SC" }).click();
  await page.getByRole("button", { name: "Subir Blumenau — SC" }).click();
  const list = page.getByRole("list", { name: "Sequência completa de prioridades" });
  await expect(list.getByRole("listitem").first()).toContainText("Blumenau");
  await page.getByRole("button", { name: "Salvar prioridades", exact: true }).click();
  await expect(page.getByText("Prioridades salvas.")).toBeVisible();
  await page.getByRole("button", { name: "Comparar com a ordem atual" }).click();
  await expect(page.getByText("A comparação encontrou os mesmos pesos para os clientes na fila.")).toBeVisible();
  await page.getByRole("button", { name: "Ativar prioridade por localidades" }).click();
  await expect(page.getByText("Prioridade por localidades ativada.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Cadastro anterior de cidades" })).toHaveCount(0);
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls.find((call: any) => call.payload.action === "save").payload).toMatchObject({
    scope: "SC", ids: ["4202404", "4209102"],
  });
  expect(calls.at(-1).payload).toMatchObject({ action: "activate", reviewRevision: "review-1" });
});
