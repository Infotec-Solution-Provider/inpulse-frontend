import { expect, test } from "@playwright/test";

const url = "/tests/crm-catalogs/index.html?catalog=phone-digit-rules";

test("edits a shared DDD and returns to the inherited rule", async ({ page }) => {
  await page.goto(`${url}&inactive=1`);
  await expect(page.getByText("Para aplicar as regras, habilite a Telefonia web, as regras de discagem do Delphi e o acréscimo do nono dígito.")).toBeVisible();
  await expect(page.getByText("Valores conflitantes no CRM")).toBeVisible();
  await page.getByRole("combobox", { name: "Filtrar por UF" }).click();
  await page.getByRole("option", { name: "GO" }).click();
  await expect(page.getByRole("cell", { name: "DF, GO" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "11" })).toHaveCount(0);

  const edit = page.getByRole("button", { name: "Editar regra do DDD 61" });
  const dialog = page.getByRole("dialog");
  await edit.click();
  await dialog.getByRole("combobox", { name: "Regra de discagem" }).click();
  await page.getByRole("option", { name: "Não acrescentar dígito" }).click();
  await dialog.getByRole("button", { name: "Salvar regra" }).click();
  await expect(page.getByText("Regra do DDD 61 salva.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Não acrescentar dígito" })).toBeVisible();

  await edit.click();
  await dialog.getByRole("combobox", { name: "Regra de discagem" }).click();
  await page.getByRole("option", { name: "Usar valor herdado do CRM" }).click();
  await dialog.getByRole("button", { name: "Salvar regra" }).click();
  await expect(page.getByRole("cell", { name: "Usar valor herdado do CRM" })).toBeVisible();
  expect(await page.evaluate(() => window.catalogTest.digitRuleUpdates)).toEqual([
    { ddd: "61", mode: "disabled", expectedRevision: 3, context: { instance: "tenant-a", token: "token-a" } },
    { ddd: "61", mode: "legacy", expectedRevision: 4, context: { instance: "tenant-a", token: "token-a" } },
  ]);
});

test("reconciles a write that reached the service before the connection failed", async ({ page }) => {
  await page.goto(url);
  await expect(page.getByText("A política de discagem da empresa aplica estas regras.")).toBeVisible();
  await page.getByRole("button", { name: "Editar regra do DDD 61" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Regra de discagem" }).click();
  await page.getByRole("option", { name: "Acrescentar 9" }).click();
  await page.evaluate(() => { window.catalogTest.failure = "network"; });
  await dialog.getByRole("button", { name: "Salvar regra" }).click();
  await expect(dialog.getByText(/Não foi possível confirmar a gravação/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Salvar regra" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Atualizar regra" }).click();
  await expect(dialog.getByText("Regra atual: Acrescentar 9")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Salvar regra" })).toBeDisabled();
  expect(await page.evaluate(() => window.catalogTest.digitRuleUpdates.length)).toBe(1);
});

test("blocks direct access for operators before requesting data", async ({ page }) => {
  await page.goto(`${url}&operator=1`);
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  expect(await page.evaluate(() => window.catalogTest.reads)).toEqual([]);
});

test("keeps the draft and displays the current mode after a conflicting change", async ({ page }) => {
  await page.goto(url);
  await page.getByRole("button", { name: "Editar regra do DDD 61" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Regra de discagem" }).click();
  await page.getByRole("option", { name: "Não acrescentar dígito" }).click();
  await page.evaluate(() => {
    const rule = window.catalogTest.digitRules.rules.find((item) => item.ddd === "61")!;
    rule.mode = "apply-nine";
    rule.revision = 4;
  });
  await dialog.getByRole("button", { name: "Salvar regra" }).click();
  await expect(dialog.getByText(/A configuração mudou/)).toBeVisible();
  await dialog.getByRole("button", { name: "Atualizar regra" }).click();
  await expect(dialog.getByText("Regra atual: Acrescentar 9")).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Regra de discagem" })).toHaveText("Não acrescentar dígito");
  await dialog.getByRole("button", { name: "Salvar regra" }).click();
  await expect(page.getByText("Regra do DDD 61 salva.")).toBeVisible();
  const revisions = await page.evaluate(() => window.catalogTest.digitRuleUpdates.map((call) => call.expectedRevision));
  expect(revisions).toEqual([3, 4]);
});
