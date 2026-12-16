import { expect, test } from "@playwright/test";

const path = "/tests/crm-registration/index.html?polish";

test("pastes all 14 CNPJ digits and persists both documents without punctuation", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(path);
  const cnpj = page.getByRole("textbox", { name: "CPF/CNPJ", exact: true });
  await expect(cnpj).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText("CNPJ 12.345.678/0001-95"));
  await cnpj.press("Control+V");
  await expect(cnpj).toHaveValue("12.345.678/0001-95");
  await page.getByRole("textbox", { name: "RG / Inscrição estadual" }).fill("12.345.678-9x");
  await expect(page.getByRole("textbox", { name: "RG / Inscrição estadual" })).toHaveValue("12.345.678-9");
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { CPF_CNPJ: "12345678000195", IE_RG: "123456789" },
  });
});

test("uses the instances catalog for UFs and cities and keeps the historical city until the UF changes", async ({ page }) => {
  await page.route("**/api/instances/geo/states", (route) => route.fulfill({ json: { data: [
    { code: "RS", name: "Rio Grande do Sul" }, { code: "SC", name: "Santa Catarina" },
  ] } }));
  await page.route("**/api/instances/geo/states/RS/cities", (route) => route.fulfill({ json: { data: ["Porto Alegre"] } }));
  await page.route("**/api/instances/geo/states/SC/cities", (route) => route.fulfill({ json: { data: ["Florianópolis"] } }));
  await page.goto(path);
  await page.getByRole("tab", { name: "Endereço", exact: true }).click();
  const city = page.getByRole("combobox", { name: "Cidade", exact: true });
  await expect(city).toHaveValue("Cidade legada");
  await page.getByRole("combobox", { name: /^Estado/ }).click();
  await page.getByRole("option", { name: "Santa Catarina", exact: true }).click();
  await expect(city).toHaveValue("");
  await city.fill("Florian");
  await page.getByRole("option", { name: "Florianópolis", exact: true }).click();
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { ESTADO: "SC", CIDADE: "Florianópolis" },
  });
  expect(await page.evaluate(() => window.registrationTest.reads.some((entry) => entry.startsWith("lookup:states")))).toBe(false);
});

test("resolves the current origin by name and shows Nenhum for an unset group", async ({ page }) => {
  await page.goto(path);
  await page.getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Origem", exact: true })).toHaveValue("Indicação");
  await expect(page.getByRole("combobox", { name: "Grupo de clientes" })).toHaveAttribute("placeholder", "Nenhum");
});

test("opens the next available phone with separate DDD and number and removes the empty field", async ({ page }) => {
  await page.goto("/tests/crm-registration/index.html?phones");
  await page.getByRole("tab", { name: "Telefones e e-mails", exact: true }).click();
  await expect(page.getByLabel("Telefone 3", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Adicionar telefone", exact: true }).click();
  await expect(page.getByLabel("DDD do telefone 3", { exact: true })).toBeFocused();
  await page.getByLabel("Telefone 3", { exact: true }).fill("99999-1234");
  await expect(page.getByLabel("Telefone 3", { exact: true })).toHaveValue("999991234");
  await page.getByRole("button", { name: "Remover telefone 3", exact: true }).click();
  await expect(page.getByLabel("Telefone 3", { exact: true })).toHaveCount(0);
});
