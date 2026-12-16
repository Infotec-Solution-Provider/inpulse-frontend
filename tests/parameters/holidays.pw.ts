import { expect, test } from "@playwright/test";

test("migrated tenants manage named CRM dates from Parameters", async ({ page }) => {
  await page.goto("/tests/parameters/index.html?crm-calendar");
  await expect(page.getByRole("link", { name: "Gerenciar feriados" })).toHaveAttribute(
    "href",
    "/test/holidays",
  );
  await expect(page.getByRole("button", { name: "Adicionar feriado" })).toHaveCount(0);

  const writes: unknown[] = [];
  let holidays = [{ CODIGO: 10, DATA: "2026-12-25", DESCRICAO: "Natal" }];
  await page.route("**/api/crm-catalogs/holidays**", async (route) => {
    const request = route.request();
    expect(request.headers()["x-crm-instance"]).toBe("test");
    expect(request.headers()["authorization"]).toBe("Bearer calendar-test-token");
    if (request.method() === "GET") {
      return route.fulfill({
        json: { data: holidays, page: { current: 1, totalRows: holidays.length } },
      });
    }
    const body = request.postDataJSON();
    writes.push(body);
    if (request.method() === "POST") holidays = [...holidays, { CODIGO: 11, ...body }];
    if (request.method() === "PATCH") {
      expect(request.url()).toMatch(/\/11$/);
      holidays = holidays.map((row) => (row.CODIGO === 11 ? { ...row, ...body.changes } : row));
    }
    if (request.method() === "DELETE") {
      expect(request.url()).toMatch(/\/11$/);
      holidays = holidays.filter((row) => row.CODIGO !== 11);
    }
    await route.fulfill({ json: { message: "OK" } });
  });
  await page.goto("/tests/parameters/index.html?crm-calendar&holidays");
  const calendar = page.getByRole("region", { name: "Cadastro de feriados" });
  await expect(calendar.getByRole("row", { name: /25\/12\/2026 Natal/ })).toBeVisible();

  await calendar.getByRole("button", { name: "Cadastrar feriado" }).click();
  let dialog = page.getByRole("dialog", { name: "Cadastrar feriado" });
  await dialog.getByRole("textbox", { name: "Data", exact: true }).fill("2026-12-31");
  await dialog.getByLabel("Descrição").fill("Recesso");
  await dialog.getByRole("button", { name: "Salvar" }).click();

  await calendar
    .getByRole("row", { name: /31\/12\/2026 Recesso/ })
    .getByRole("button", { name: "Editar" })
    .click();
  dialog = page.getByRole("dialog", { name: "Editar feriado" });
  await dialog.getByLabel("Descrição").fill("Recesso da empresa");
  await dialog.getByRole("button", { name: "Salvar" }).click();

  await calendar
    .getByRole("row", { name: /31\/12\/2026 Recesso da empresa/ })
    .getByRole("button", { name: "Excluir" })
    .click();
  await page
    .getByRole("dialog", { name: "Excluir feriado" })
    .getByRole("button", { name: "Excluir" })
    .click();
  await expect(calendar.getByRole("row", { name: /31\/12\/2026/ })).toHaveCount(0);
  expect(writes).toEqual([
    { DATA: "2026-12-31", DESCRICAO: "Recesso" },
    {
      changes: { DESCRICAO: "Recesso da empresa" },
      expected: { DATA: "2026-12-31", DESCRICAO: "Recesso" },
    },
    { expected: { DATA: "2026-12-31", DESCRICAO: "Recesso da empresa" } },
  ]);
});

test("standalone calendar rejects operators and retains the dates editor before migration", async ({
  page,
}) => {
  await page.goto("/tests/parameters/index.html?holidays");
  await expect(page.getByRole("heading", { name: "Feriados", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar feriado" })).toBeDisabled();
  await expect(page.getByText("Nenhum feriado cadastrado.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nome do feriado (opcional)" })).toHaveCount(0);

  await page.goto("/tests/parameters/index.html?crm-calendar&holidays&operator");
  await expect(page.getByRole("alert")).toContainText("Acesso restrito a administradores");
  await expect(page.getByRole("region", { name: "Cadastro de feriados" })).toHaveCount(0);
});

test("adds, edits and clears optional WhatsApp holiday names without clearing them on date-only saves", async ({ page }) => {
  await page.goto("/tests/parameters/index.html?holidays&named-calendar");
  const calendar = page.getByRole("region", { name: "Feriados do WhatsApp" });
  const nameField = calendar.getByRole("textbox", { name: "Nome do feriado (opcional)", exact: true });
  const dateField = calendar.getByLabel("Data do feriado");
  const add = calendar.getByRole("button", { name: "Adicionar feriado" });
  const december24 = calendar.getByRole("listitem").filter({ hasText: "24/12/2026" });

  await expect(december24.getByText("Véspera de Natal")).toBeVisible();
  await expect(nameField).toHaveAttribute("maxlength", "60");

  await dateField.fill("2026-12-24");
  await add.click();
  await expect(december24.getByText("Véspera de Natal")).toBeVisible();

  await dateField.fill("2027-01-01");
  await nameField.fill("Confraternização Universal");
  await add.click();
  await expect(calendar.getByText("Confraternização Universal")).toBeVisible();

  await december24.getByRole("button", { name: /Editar nome do feriado/ }).click();
  await expect(nameField).toHaveValue("Véspera de Natal");
  await expect(dateField).toBeDisabled();
  await nameField.fill("Recesso da empresa");
  await calendar.getByRole("button", { name: "Salvar nome" }).click();
  await expect(december24.getByText("Recesso da empresa")).toBeVisible();

  await december24.getByRole("button", { name: /Editar nome do feriado/ }).click();
  await nameField.clear();
  await calendar.getByRole("button", { name: "Salvar nome" }).click();
  await expect(december24.getByText("24/12/2026", { exact: true })).toBeVisible();
  await expect(december24.getByText("Recesso da empresa")).toHaveCount(0);

  await page.evaluate(() => { window.parameterTest.failNames = true; });
  await dateField.fill("2026-12-31");
  await nameField.fill("Ano Novo");
  await add.click();
  await expect(calendar.getByRole("alert")).toContainText("O cadastro de nomes de feriados está temporariamente indisponível");
  await expect(dateField).toHaveValue("2026-12-31");
  await expect(nameField).toHaveValue("Ano Novo");

  expect(await page.evaluate(() => window.parameterTest.holidayWrites)).toEqual([
    { date: "2026-12-24" },
    { date: "2027-01-01", name: "Confraternização Universal" },
    { date: "2026-12-24", name: "Recesso da empresa" },
    { date: "2026-12-24", name: null },
  ]);
});
