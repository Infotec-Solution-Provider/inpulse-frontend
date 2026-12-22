import { test, expect } from "@playwright/test";
const path = "/tests/crm-registration/index.html";
for (const edit of [true, false]) {
  for (const remove of [true, false]) {
    test(`contatos com edição ${edit} e exclusão ${remove}`, async ({ page }) => {
      await page.goto(`${path}?legacy-contact&empty-only${edit ? "" : "&deny-edit"}${remove ? "" : "&deny-delete"}`);
      await expect(page.getByLabel("Nome fantasia", { exact: true })).toBeDisabled();
      await page.getByRole("tab", { name: /Contatos/ }).click();
      await expect(page.getByRole("button", { name: "Adicionar contato", exact: true })).toHaveCount(edit ? 1 : 0);
      await expect(page.getByRole("button", { name: "Editar contato Contato legado" })).toHaveCount(edit ? 1 : 0);
      await expect(page.getByRole("button", { name: "Excluir contato Contato legado" })).toHaveCount(remove ? 1 : 0);
    });
  }
}
test("creates complete registration and navigates to returned identity", async ({ page }) => {
  await page.goto(`${path}?new`);
  await page.getByLabel("Razão social ou nome *", { exact: true }).fill("Cliente novo");
  await expect(page.getByRole("button", { name: "Ver registro de alterações" })).toHaveCount(0);
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.registrationTest.navigation))
    .toContain("/tenant-a/crm-customers/52");
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toEqual({
    RAZAO: "Cliente novo",
  });
});
test("consulta o registro do cadastro completo sem gravar o rascunho", async ({ page }) => {
  await page.route("**/api/operational-log?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({ customerId: "41", source: "CLIENTES" });
    return route.fulfill({ json: { data: [], next: null } });
  });
  await page.goto(path);
  const draft = page.getByLabel("Nome fantasia", { exact: true });
  await draft.fill("Nome editado");
  await page.getByRole("button", { name: "Ver registro de alterações" }).click();
  const history = page.getByRole("dialog", { name: "Registro de alterações" });
  await expect(history.getByText("Nenhuma alteração encontrada")).toBeVisible();
  await history.getByRole("button", { name: "Fechar registro de alterações" }).click();
  await expect(draft).toHaveValue("Nome editado");
  expect(await page.evaluate(() => window.registrationTest.writes)).toEqual([]);
});
test("edits only changed fields with a complete version and clears email explicitly", async ({
  page,
}) => {
  await page.goto(path);
  await page.getByLabel("Nome fantasia", { exact: true }).fill("Nome editado");
  await page.getByRole("tab", { name: "Telefones e e-mails" }).click();
  await page.getByLabel("E-mail", { exact: true }).fill("");
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { FANTASIA: "Nome editado", EMAIL: null },
    version: expect.any(String),
  });
});
test("uses real lookup options while preserving a historical zero until explicitly cleared", async ({
  page,
}) => {
  await page.goto(path);
  await page.getByRole("tab", { name: "Origem e classificação" }).click();
  const group = page.getByRole("combobox", { name: "Grupo de clientes" });
  await expect(group).toHaveAttribute("placeholder", "Nenhum");
  await group.click();
  await page.getByRole("option", { name: "Grupo real" }).click();
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0].data)).toMatchObject({
    changes: { GRUPO: 1 },
  });
});
test("contact create omits the code and uses the assigned identity when editing and deleting", async ({
  page,
}) => {
  await page.goto(path);
  await page.getByRole("tab", { name: /Contatos/ }).click();
  await page.getByRole("button", { name: "Adicionar contato", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Adicionar contato" });
  await expect(dialog.getByText("Cliente A", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Nome *", { exact: true })).toBeFocused();
  expect((await dialog.boundingBox())?.width).toBe(860);
  await expect(dialog.getByLabel(/Código do contato/)).toHaveCount(0);
  await dialog.getByLabel("Nome *", { exact: true }).fill("Pessoa nova");
  await dialog.getByRole("combobox", { name: "Cargo" }).click();
  await page.getByRole("option", { name: "Cargo real" }).click();
  await expect(dialog.getByRole("heading", { name: "Telefones e e-mails" })).toBeVisible();
  await expect(dialog.getByLabel(/DDD (celular|direto|residencial)/)).toHaveCount(0);
  const mobile = dialog.getByRole("textbox", { name: "Celular", exact: true });
  await expect(mobile).toHaveAttribute("inputmode", "tel");
  await mobile.fill("99999-1234");
  await mobile.press("Tab");
  await expect(dialog.getByText("Informe o DDD junto com o número completo.")).toBeVisible();
  await dialog.getByRole("button", { name: "Salvar contato", exact: true }).click();
  expect(await page.evaluate(() => window.registrationTest.writes)).toEqual([]);
  await mobile.fill("+55 (51) 99999-1234");
  await expect(mobile).toHaveValue("(51) 99999-1234");
  const direct = dialog.getByRole("textbox", { name: "Telefone direto", exact: true });
  await direct.pressSequentially("5533331234");
  await expect(direct).toHaveValue("(55) 3333-1234");
  const residential = dialog.getByRole("textbox", { name: "Telefone residencial", exact: true });
  await residential.fill("23999991234");
  await expect(residential).toHaveValue("(23) 99999-1234");
  await residential.press("Tab");
  await expect(dialog.getByText("Confira o DDD informado.")).toBeVisible();
  await residential.fill("5133332345");
  await dialog.getByRole("button", { name: "Salvar contato", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Pessoa nova", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0]?.data)).toEqual({
    NOME: "Pessoa nova",
    CARGO: 1,
    AREA_CEL: "51", CELULAR: "999991234",
    AREA_DIRETO: "55", FONE_DIRETO: "33331234",
    AREA_RESI: "51", FONE_RESIDENCIAL: "33332345",
  });
  await page.getByRole("button", { name: "Editar contato Pessoa nova", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Editar contato" });
  await dialog.getByLabel("Nome *", { exact: true }).fill("Pessoa editada");
  await expect(dialog.getByRole("heading", { name: "Telefones e e-mails" })).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Celular", exact: true })).toHaveValue("(51) 99999-1234");
  await dialog.getByRole("textbox", { name: "Telefone direto", exact: true }).clear();
  await dialog.getByRole("textbox", { name: "Telefone residencial", exact: true }).clear();
  await dialog.getByRole("button", { name: "Salvar contato", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Pessoa editada", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[1]?.data)).toMatchObject({
    changes: { NOME: "Pessoa editada", AREA_DIRETO: "", FONE_DIRETO: "", AREA_RESI: null, FONE_RESIDENCIAL: null },
  });
  await page.getByRole("button", { name: "Excluir contato Pessoa editada", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar exclusão", exact: true })
    .click();
  await expect(page.getByText("Nenhum contato cadastrado.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes.map((row) => row.kind))).toEqual([
    "contact.create",
    "contact.update",
    "contact.delete",
  ]);
});
test("changing a contact name preserves legacy phone values that were not edited", async ({ page }) => {
  await page.goto(`${path}?legacy-contact`);
  await page.getByRole("tab", { name: /Contatos/ }).click();
  await page.getByRole("button", { name: "Editar contato Contato legado" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Telefones e e-mails" })).toBeVisible();
  const mobile = dialog.getByRole("textbox", { name: "Celular", exact: true });
  await expect(mobile).toHaveValue("99999-1234");
  await mobile.focus();
  await mobile.press("Tab");
  await expect(dialog.getByText(/Informe o DDD/)).toHaveCount(0);
  await dialog.getByLabel("Nome *", { exact: true }).fill("Contato atualizado");
  await dialog.getByRole("button", { name: "Salvar contato", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Contato atualizado", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes[0]?.data)).toMatchObject({
    changes: { NOME: "Contato atualizado" },
  });
  expect(await page.evaluate(() => window.registrationTest.contacts[0].record)).toMatchObject({
    AREA_CEL: null, CELULAR: "99999-1234", AREA_RESI: null, FONE_RESIDENCIAL: "0000-0000",
  });
});
test("contact dialog keeps actions within the mobile viewport and protects a draft on close", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await page.goto(path);
  await page.getByRole("tab", { name: /Contatos/ }).click();
  await page.getByRole("button", { name: "Adicionar contato", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Adicionar contato" });
  const name = dialog.getByRole("textbox", { name: "Nome *", exact: true });
  const save = dialog.getByRole("button", { name: "Salvar contato" });
  await expect(save).toBeInViewport();
  expect((await dialog.boundingBox())?.width).toBe(336);
  await name.fill("Rascunho do contato");
  await dialog.getByRole("textbox", { name: "Telefone residencial" }).scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("dialog", { name: "Descartar o rascunho?" }).getByRole("button", { name: "Voltar" }).click();
  await expect(name).toHaveValue("Rascunho do contato");
  await name.press("Enter");
  await expect(page.getByRole("cell", { name: "Rascunho do contato" })).toBeVisible();
});
test("brand associations preserve purchase history and delete only the selected manual link", async ({
  page,
}) => {
  await page.goto(path);
  await page.getByRole("tab", { name: /Marcas/ }).click();
  await expect(page.getByRole("button", { name: "Histórico preservado" })).toBeDisabled();
  await page.getByRole("combobox", { name: "Marca", exact: true }).click();
  await page.getByRole("option", { name: "Marca real" }).click();
  await page.getByRole("button", { name: "Vincular marca", exact: true }).click();
  await expect(page.getByText("Marca vinculada.")).toBeVisible();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar exclusão", exact: true })
    .click();
  await expect(page.getByText("Vínculo 2")).not.toBeVisible();
  await expect(page.getByText("Marca histórica")).toBeVisible();
});
for (const mode of ["conflict", "unknown", "network"])
  test(`${mode}: preserves draft and blocks writes until an authoritative successful check`, async ({
    page,
  }) => {
    await page.goto(path);
    await page.getByLabel("Nome fantasia", { exact: true }).fill("Rascunho preservado");
    await page.evaluate((value) => {
      window.registrationTest.failure = value;
    }, mode);
    await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
    await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
    await expect(page.getByLabel("Nome fantasia", { exact: true })).toHaveValue(
      "Rascunho preservado",
    );
    await page.evaluate(() => {
      window.registrationTest.failure = "";
      window.registrationTest.failRead = true;
    });
    await page.getByRole("button", { name: "Conferir dados", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Descartar e continuar" }).click();
    await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
    await page.evaluate(() => {
      window.registrationTest.failRead = false;
    });
    await page.getByRole("button", { name: "Conferir dados", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Descartar e continuar" }).click();
    await expect(page.getByText("Dados conferidos e atualizados.")).toBeVisible();
    await page.getByLabel("Nome fantasia", { exact: true }).fill("Depois de conferir");
    await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeEnabled();
    expect(await page.evaluate(() => window.registrationTest.writes)).toHaveLength(1);
  });
test("late tenant A write cannot replace tenant B form", async ({ page }) => {
  await page.goto(path);
  await page.getByLabel("Nome fantasia", { exact: true }).fill("Gravação A");
  await page.evaluate(() => {
    window.registrationTest.delay = 500;
  });
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await page.getByRole("button", { name: "Trocar tenant" }).click();
  await expect(page.getByRole("heading", { name: "Cliente B", exact: true })).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.getByLabel("Nome fantasia", { exact: true })).toHaveValue("Outro tenant");
  expect(await page.evaluate(() => window.registrationTest.writes[0])).toMatchObject({
    tenant: "tenant-a",
    token: "token-a",
  });
});
test("session changes during a write keep the form gated until reread", async ({ page }) => {
  await page.goto(path);
  await page.getByLabel("Nome fantasia", { exact: true }).fill("Sessão antiga");
  await page.evaluate(() => {
    window.registrationTest.delay = 400;
  });
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await page.getByRole("button", { name: "Renovar sessão" }).click();
  await page.waitForTimeout(500);
  await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Conferir dados", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Descartar e continuar" }).click();
  await expect(page.getByText("Dados conferidos e atualizados.")).toBeVisible();
});
test("idle session renewal preserves an unsaved draft and requires an explicit check", async ({
  page,
}) => {
  await page.goto(path);
  await page.getByLabel("Nome fantasia", { exact: true }).fill("Rascunho sem gravação");
  await page.getByRole("button", { name: "Renovar sessão" }).click();
  await expect(page.getByLabel("Nome fantasia", { exact: true })).toHaveValue(
    "Rascunho sem gravação",
  );
  await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
  expect(await page.evaluate(() => window.registrationTest.writes)).toHaveLength(0);
});
test("new create UNKNOWN survives a reload and cannot replay automatically", async ({ page }) => {
  await page.goto(`${path}?new`);
  await page.getByLabel("Razão social ou nome *", { exact: true }).fill("Resultado incerto");
  await page.evaluate(() => {
    window.registrationTest.failure = "unknown";
  });
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
  await page.reload();
  await expect(page.getByText(/Confira a lista de clientes antes/)).toBeVisible();
  await page.getByLabel("Razão social ou nome *", { exact: true }).fill("Outra tentativa");
  await expect(page.getByRole("button", { name: "Salvar cadastro", exact: true })).toBeDisabled();
});
test("operator cannot access administration", async ({ page }) => {
  await page.goto(`${path}?operator`);
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.reads)).toEqual([]);
});
for (const [name, width, height, query] of [
  ["mobile", 390, 844, ""],
  ["dark", 1280, 800, "?dark"],
] as const)
  test(`${name}: renders usable labels without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`${path}${query}`);
    await expect(page.getByLabel("Razão social ou nome *", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`crm-registration-${name}.png`),
      fullPage: true,
    });
  });


test("sub-abas preservam o rascunho e levam ao primeiro campo inválido", async ({ page }) => {
  await page.goto(`${path}?new`);
  await page.getByRole("tab", { name: "Endereço" }).click();
  await expect(page.getByRole("tabpanel", { name: "Endereço" })).toBeVisible();
  await page.getByRole("button", { name: "Salvar cadastro", exact: true }).click();
  await expect(page.getByRole("tab", { name: /Identificação/ })).toHaveAttribute("aria-selected", "true");
  await page.getByLabel("Razão social ou nome *", { exact: true }).fill("Cliente com rascunho");
  await page.getByRole("tab", { name: "Endereço" }).click();
  await page.getByRole("tab", { name: /Identificação/ }).click();
  await expect(page.getByLabel("Razão social ou nome *", { exact: true })).toHaveValue("Cliente com rascunho");
  expect(await page.evaluate(() => window.registrationTest.writes)).toHaveLength(0);
});
