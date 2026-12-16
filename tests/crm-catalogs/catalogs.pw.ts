import { test, expect, type Page } from "@playwright/test";
const url = "/tests/crm-catalogs/index.html";
const catalogCases = [
  {
    catalog: "customer-groups",
    title: "Grupos de clientes",
    singular: "grupo",
    field: "Descrição",
  },
  { catalog: "positions", title: "Cargos dos contatos", singular: "cargo", field: "Descrição" },
  { catalog: "origins", title: "Origens de clientes", singular: "origem", field: "Descrição" },
  { catalog: "brands", title: "Marcas", singular: "marca", field: "Descrição" },
  { catalog: "medias", title: "Mídias CRM", singular: "mídia", field: "Nome" },
  { catalog: "cities", title: "Cidades CRM", singular: "cidade", field: "Nome" },
  { catalog: "states", title: "Estados CRM", singular: "estado", field: "Descrição" },
];
async function initial(page: Page, query = "") {
  await page.goto(`${url}${query}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Atualizar lista", exact: true })).toBeEnabled();
}

test("brands fill the available desktop height and keep pagination visible", async ({ page }) => {
  const height = 900;
  await page.setViewportSize({ width: 1440, height });
  await initial(page, "?catalog=brands");

  const table = page.getByRole("table", { name: "Marcas" });
  const records = page.locator(".MuiTableContainer-root");
  const pagination = page.locator(".MuiTablePagination-root");
  const singleRow = table.getByRole("row", { name: /Marca inicial/ });
  await expect(singleRow).toBeVisible();
  const singleRowBox = (await singleRow.boundingBox())!;
  const paginationBox = (await pagination.boundingBox())!;
  expect(singleRowBox.height).toBeLessThan(80);
  expect(paginationBox.y + paginationBox.height).toBeGreaterThan(height - 64);
  await expect(pagination).toBeInViewport({ ratio: 1 });

  const search = page.getByRole("textbox", { name: "Buscar por nome ou descrição" });
  const searchButton = page.getByRole("button", { name: "Buscar", exact: true });
  await search.fill("Marca inexistente");
  await searchButton.click();
  await expect(records.getByText("Nenhum registro encontrado.")).toBeVisible();
  await expect(pagination.getByText("0–0 de 0")).toBeVisible();
  expect((await pagination.boundingBox())!.y).toBeCloseTo(paginationBox.y, 0);

  await page.evaluate(() => {
    window.catalogTest.rows.brands.splice(
      0,
      1,
      ...Array.from({ length: 25 }, (_, index) => ({
        CODIGO: index + 1,
        DESCRICAO: `Marca ${String(index + 1).padStart(2, "0")}`,
        COD_ERPMARCA: null,
        UNIDADE: 2,
      })),
    );
  });
  await search.clear();
  await searchButton.click();
  await expect(pagination.getByText("1–20 de 25")).toBeVisible();

  const header = table.getByRole("columnheader", { name: "Descrição" });
  const headerTop = (await header.boundingBox())!.y;
  const scrollTop = await records.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);
  expect((await header.boundingBox())!.y).toBeCloseTo(headerTop, 0);
  await expect(pagination).toBeInViewport({ ratio: 1 });
  await pagination.getByRole("button", { name: "Próxima página" }).click();
  await expect(pagination.getByText("21–25 de 25")).toBeVisible();
  await expect(records).toHaveJSProperty("scrollTop", 0);
});

test("brands show a centered empty state within the expanded mobile results", async ({ page }) => {
  const width = 390;
  const height = 844;
  await page.setViewportSize({ width, height });
  await initial(page, "?catalog=brands");
  await page
    .getByRole("textbox", { name: "Buscar por nome ou descrição" })
    .fill("Marca inexistente");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const empty = page.getByText("Nenhum registro encontrado.");
  await expect(empty).toBeVisible();

  const layout = await empty.evaluate((element) => {
    const region = element.closest(".MuiTableContainer-root")!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    return {
      height: region.height,
      offsetX: text.left + text.width / 2 - (region.left + region.width / 2),
      offsetY: text.top + text.height / 2 - (region.top + region.height / 2),
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.height).toBeGreaterThan(200);
  expect(Math.abs(layout.offsetX)).toBeLessThan(10);
  expect(Math.abs(layout.offsetY)).toBeLessThan(20);
  expect(layout.scrollWidth).toBe(width);
  const pagination = page.locator(".MuiTablePagination-root");
  const paginationBox = (await pagination.boundingBox())!;
  expect(paginationBox.y + paginationBox.height).toBeGreaterThan(height - 48);
  await expect(pagination).toBeInViewport({ ratio: 1 });
});

for (const fixture of catalogCases)
  test(`${fixture.catalog}: creates, edits with original snapshot and deletes`, async ({
    page,
  }) => {
    await initial(page, `?catalog=${fixture.catalog}`);
    await expect(page.getByRole("heading", { name: fixture.title, exact: true })).toBeVisible();
    await page
      .getByRole("button", {
        name: `${["origem", "marca", "mídia", "cidade"].includes(fixture.singular) ? "Nova" : "Novo"} ${fixture.singular}`,
        exact: true,
      })
      .click();
    let dialog = page.getByRole("dialog");
    if (fixture.catalog === "states") {
      await dialog.getByLabel("Sigla do estado", { exact: true }).fill("RS");
      const offset = dialog.getByLabel("Fuso horário CRM", { exact: true });
      await expect(offset).toBeVisible();
      await offset.fill("-1");
    } else
      await expect(dialog.getByLabel("Código", { exact: true })).toHaveCount(0);
    await dialog.getByLabel(fixture.field, { exact: false }).first().fill("Cadastro de teste");
    if (fixture.catalog === "brands") {
      await dialog.getByRole("combobox", { name: "Unidade" }).click();
      await page.getByRole("option", { name: "Unidade real (#2)" }).click();
    }
    if (fixture.catalog === "cities") {
      await dialog.getByRole("combobox", { name: "Estado" }).click();
      await page.getByRole("option", { name: "SP · São Paulo" }).click();
    }
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText("Registro salvo com sucesso.")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Cadastro de teste", exact: true })).toBeVisible();
    const id = fixture.catalog === "states" ? "RS" : "22";
    if (fixture.catalog === "states")
      expect(await page.evaluate(() => window.catalogTest.creates[0])).toMatchObject({ UF: "RS", FUSOHORARIO: -1 });
    if (fixture.catalog !== "states")
      expect((await page.evaluate(() => window.catalogTest.creates[0])).CODIGO).toBeUndefined();
    await page.getByRole("button", { name: `Editar ${id}`, exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel(fixture.field, { exact: false }).first().fill("Cadastro alterado");
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByRole("cell", { name: "Cadastro alterado", exact: true })).toBeVisible();
    const writes = await page.evaluate(() => window.catalogTest.updates);
    expect(Object.values(writes[0].expected)).toContain("Cadastro de teste");
    expect(Object.values(writes[0].changes)).toEqual(["Cadastro alterado"]);
    await page.getByRole("button", { name: `Excluir ${id}`, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir", exact: true }).click();
    await expect(page.getByText("Registro excluído com sucesso.")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Cadastro alterado", exact: true })).toHaveCount(0);
  });

test("conflict preserves draft, blocks repeat write and reloads original", async ({ page }) => {
  await initial(page);
  await page.getByRole("button", { name: "Editar 1", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Descrição", { exact: false }).fill("Meu rascunho");
  await page.evaluate(() => {
    window.catalogTest.failure = "conflict";
    window.catalogTest.rows["customer-groups"][0].DESCRICAO = "Outra edição";
  });
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    dialog.getByText("O registro foi alterado por outra pessoa. Recarregue os dados."),
  ).toBeVisible();
  await expect(dialog.getByLabel("Descrição", { exact: false })).toHaveValue("Meu rascunho");
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Recarregar registro" }).click();
  await expect(dialog.getByLabel("Descrição", { exact: false })).toHaveValue("Outra edição");
  expect(await page.evaluate(() => window.catalogTest.updates.length)).toBe(1);
});
for (const failure of ["unknown", "network", "duplicate-unknown"])
  test(`${failure}: requires reconciliation after uncertain write`, async ({ page }) => {
    await initial(page);
    await page.getByRole("button", { name: "Novo grupo", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Descrição", { exact: false }).fill("Nova tentativa");
    await page.evaluate((failure) => {
      window.catalogTest.failure = failure;
    }, failure);
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(dialog.getByText(/Não foi possível confirmar a gravação/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await page.getByRole("button", { name: "Fechar formulário" }).click();
    await expect(page.getByRole("button", { name: "Novo grupo", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Conferi os dados" }).click();
    await expect(page.getByRole("button", { name: "Novo grupo", exact: true })).toBeEnabled();
    expect(await page.evaluate(() => window.catalogTest.creates.length)).toBe(1);
  });
test("reference refusal keeps the row and does not remove relations", async ({ page }) => {
  await initial(page);
  await page.evaluate(() => {
    window.catalogTest.failure = "in-use";
  });
  await page.getByRole("button", { name: "Excluir 1", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("O registro possui vínculos e não pode ser excluído."),
  ).toBeVisible();
  expect(await page.evaluate(() => window.catalogTest.rows["customer-groups"].length)).toBe(1);
});
test("session renewal during a pending write keeps its result unknown", async ({ page }) => {
  await initial(page);
  await page.getByRole("button", { name: "Editar 1", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Descrição", { exact: false }).fill("Alteração em andamento");
  await page.evaluate(() => {
    window.catalogTest.delay = 900;
  });
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await page
    .getByRole("button", { name: "Renovar sessão", exact: true, includeHidden: true })
    .click({ force: true });
  await expect(
    dialog.getByText(
      "Sua sessão mudou durante a gravação. Confira os dados antes de tentar novamente.",
    ),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
  await expect(dialog.getByLabel("Descrição", { exact: false })).toHaveValue(
    "Alteração em andamento",
  );
  expect(await page.evaluate(() => window.catalogTest.updates.length)).toBe(1);
});
test("non-admin never loads administrative catalogs", async ({ page }) => {
  await page.goto(`${url}?operator`);
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  expect(await page.evaluate(() => window.catalogTest.reads)).toEqual([]);
});
test("switching tenant discards drafts and ignores late old responses", async ({ page }) => {
  await initial(page);
  await page.getByRole("button", { name: "Editar 1", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Descrição", { exact: false })
    .fill("Rascunho tenant A");
  await page.evaluate(() => {
    window.catalogTest.listDelay = 400;
  });
  await page
    .getByRole("button", { name: "Atualizar lista", exact: true, includeHidden: true })
    .evaluate((button) => (button as HTMLButtonElement).click());
  await page
    .getByRole("button", { name: "Trocar tenant", exact: true, includeHidden: true })
    .click({ force: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Grupo tenant B", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Grupo inicial", exact: true })).toHaveCount(0);
});
test("dark mobile form remains operable within viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await initial(page, "?catalog=brands&dark");
  await page.getByRole("button", { name: "Nova marca", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
  const size = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: innerWidth,
  }));
  expect(size.scroll).toBeLessThanOrEqual(size.width);
  await page.screenshot({ path: test.info().outputPath("crm-catalogs-dark-mobile.png") });
});
