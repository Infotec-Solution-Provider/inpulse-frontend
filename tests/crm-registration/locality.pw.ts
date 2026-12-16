import { expect, test, type Page } from "@playwright/test";

const path = "/tests/crm-registration/index.html?polish";
async function openAddress(page: Page) {
  await page.route("**/api/instances/geo/states", (route) =>
    route.fulfill({
      json: {
        data: [
          { code: "RS", name: "Rio Grande do Sul" },
          { code: "SC", name: "Santa Catarina" },
        ],
      },
    }),
  );
  await page.route("**/api/instances/geo/states/RS/cities", (route) =>
    route.fulfill({ json: { data: ["Porto Alegre"] } }),
  );
  await page.route("**/api/instances/geo/states/SC/cities", (route) =>
    route.fulfill({ json: { data: ["Florianópolis"] } }),
  );
  await page.goto(path);
  await page.getByRole("tab", { name: "Endereço", exact: true }).click();
  return {
    state: page.getByRole("combobox", { name: /^Estado/ }),
    city: page.getByRole("combobox", { name: "Cidade", exact: true }),
    save: page.getByRole("button", { name: "Salvar cadastro", exact: true }),
  };
}

test("a pesquisa não grava texto livre, a troca de UF exige nova seleção e o salvamento usa o nome oficial", async ({
  page,
}) => {
  const { state, city, save } = await openAddress(page);
  await expect(city).toHaveValue("Cidade legada");
  await state.click();
  await page.getByRole("option", { name: "Santa Catarina", exact: true }).click();
  await expect(city).toHaveValue("");
  await city.fill("Cidade inválida");
  await city.press("Tab");
  await expect(city).toHaveValue("");
  await save.click();
  await expect(
    page.getByText("Selecione uma cidade válida para o estado.").first(),
  ).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes)).toHaveLength(0);
  await city.fill("Florian");
  await page.getByRole("option", { name: "Florianópolis", exact: true }).click();
  await save.click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { ESTADO: "SC", CIDADE: "Florianópolis" },
  });
});

test("permite limpar os dois campos de uma vez", async ({ page }) => {
  const { state, city, save } = await openAddress(page);
  await state.click();
  await page.getByRole("option", { name: "Sem estado e cidade" }).click();
  await expect(city).toHaveValue("");
  await expect(city).toBeDisabled();
  await save.click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { ESTADO: null, CIDADE: null },
  });
});

test("falha no catálogo não libera digitação livre nem impede editar a rua de um cadastro legado", async ({
  page,
}) => {
  await page.route("**/api/instances/geo/states**", (route) =>
    route.fulfill({ status: 503, json: { message: "Offline" } }),
  );
  await page.goto(path);
  await page.getByRole("tab", { name: "Endereço", exact: true }).click();
  await expect(page.getByText(/Lista indisponível/).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Cidade", exact: true })).toBeDisabled();
  await page.getByLabel("Rua e número", { exact: true }).fill("Rua atualizada");
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  const saved = (await page.evaluate(() => window.registrationTest.writes[0].data)) as {
    changes: object;
  };
  expect(saved.changes).toEqual({ END_RUA: "Rua atualizada" });
});
