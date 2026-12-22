import { test, expect, type Locator, type Page } from "@playwright/test";

const url = "/tests/crm-users/index.html?registration&full";
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true }).click();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const writes = (page: Page) => page.evaluate(() => window.userTest.writes);
const option = (page: Page, name: string) =>
  page.getByRole("option", { name, exact: true }).click();

// Mede a borda visível, sem incluir o texto auxiliar nem a área de toque do interruptor.
async function bounds(locator: Locator) {
  await expect(locator).toBeVisible();
  return locator.evaluate((node) => {
    const control =
      node.closest(".MuiSwitch-root")?.querySelector(".MuiSwitch-track") ??
      node.closest(".MuiInputBase-root") ??
      node;
    const { left, right, top, bottom, width } = control.getBoundingClientRect();
    return { left, right, top, bottom, width };
  });
}

async function alignedPair(first: Locator, second: Locator) {
  const [left, right] = await Promise.all([bounds(first), bounds(second)]);
  expect(left.right).toBeLessThan(right.left);
  expect(Math.abs(left.top - right.top)).toBeLessThanOrEqual(2);
  expect(Math.abs(left.bottom - right.bottom)).toBeLessThanOrEqual(2);
  expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(2);
  return { left, right };
}

test("alinha os controles de acesso e mantém as três permissões em linhas inteiras", async ({
  page,
}) => {
  await page.goto(url);
  await tab(page, "Acesso");
  const mode = page.getByRole("combobox", { name: /Edição da ficha de clientes/ });
  const purchases = page.getByRole("group", { name: "Visualizar compras" });
  await mode.click();
  await option(page, "Somente campos vazios");
  const { left, right } = await alignedPair(mode, purchases);
  const modeLabel = await bounds(
    page.locator("label").filter({ hasText: "Edição da ficha de clientes" }),
  );
  const purchasesLabel = await bounds(page.getByText("Visualizar compras", { exact: true }));
  expect(modeLabel.bottom).toBeLessThanOrEqual(left.top);
  expect(purchasesLabel.bottom).toBeLessThanOrEqual(right.top);

  let previousBottom = right.bottom;
  for (const name of ["Incluir e editar contatos", "Excluir contatos", "Alterar a própria senha"]) {
    const label = await bounds(page.getByText(name, { exact: true }));
    const toggle = await bounds(page.getByLabel(name, { exact: true }));
    expect(label.top).toBeGreaterThan(previousBottom);
    expect(Math.abs(label.left - left.left)).toBeLessThanOrEqual(4);
    expect(Math.abs(toggle.right - right.right)).toBeLessThanOrEqual(4);
    expect(toggle.top).toBeGreaterThan(previousBottom);
    previousBottom = toggle.bottom;
  }
  expect(await writes(page)).toEqual([]);
});

test("alinha os campos de telefonia e de envio mesmo com textos de ajuda diferentes", async ({
  page,
}) => {
  await page.goto(url);
  await tab(page, "Telefonia");
  await alignedPair(
    page.getByRole("group", { name: "Incluir na fila de ligações" }),
    page.getByLabel("Dias sem compra"),
  );
  await tab(page, "E-mail");
  await alignedPair(page.getByLabel(/^E-mail do remetente/), page.getByLabel(/^Nome do remetente/));
  await alignedPair(
    page.getByLabel(/^Servidor SMTP/),
    page.getByRole("combobox", { name: /Conexão SMTP/ }),
  );
  await alignedPair(page.getByLabel(/^Usuário SMTP/), page.getByLabel(/^Senha de aplicativo/));
});

test("empilha os controles sem cortar as opções de acesso no celular", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(url);
  await tab(page, "Acesso");
  const mode = await bounds(page.getByRole("combobox", { name: /Edição da ficha de clientes/ }));
  const purchases = page.getByRole("group", { name: "Visualizar compras" });
  const group = await bounds(purchases);
  expect(group.top).toBeGreaterThan(mode.bottom);
  expect(Math.abs(group.left - mode.left)).toBeLessThanOrEqual(2);
  expect(Math.abs(group.right - mode.right)).toBeLessThanOrEqual(2);
  expect(group.left).toBeGreaterThanOrEqual(0);
  expect(group.right).toBeLessThanOrEqual(320);
  await expect(purchases.getByRole("button")).toHaveCount(3);
  for (const option of await purchases.getByRole("button").all()) {
    expect(await option.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
});

test("distingue perfil e situação e altera só a permissão escolhida", async ({ page }) => {
  await page.goto(url);
  await tab(page, "Acesso");
  await expect(page.getByRole("combobox", { name: /Situação da conta/ })).toHaveText("Ativa");
  await page.getByRole("combobox", { name: /Perfil de acesso/ }).click();
  await option(page, "Atendimento ativo");
  await expect(page.getByText("Opções de acesso do CRM clássico")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /Edição da ficha de clientes/ })).toHaveText(
    "Edição completa",
  );
  await page.getByRole("combobox", { name: /Edição da ficha de clientes/ }).click();
  await option(page, "Somente campos vazios");
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  expect((await writes(page))[0].data).toEqual({
    changes: { NIVEL: "ATIVO", CADASTRO: "NULOS" },
    version: "opaque-v1",
  });
});

test("preserva a edição e evita consultas de validade em empresas sem habilitação", async ({
  page,
}) => {
  for (const suffix of ["&new", ""]) {
    await page.goto(url + "&legacy-access" + suffix);
    await tab(page, "Acesso");
    await expect(page.getByText(/ainda não estão habilitadas nesta empresa/)).toBeVisible();
    await expect(page.getByText(/Após criar o usuário/)).toHaveCount(0);
    await expect(page.getByLabel("Excluir contatos", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Alterar a própria senha", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Acesso válido até")).toHaveCount(0);
    await expect(page.getByLabel("Incluir e editar contatos", { exact: true })).toBeEnabled();
    expect(await page.evaluate(() => window.userTest.reads)).not.toContain("access");
  }
  await page.getByLabel("Incluir e editar contatos", { exact: true }).uncheck();
  await button(page, "Salvar usuário").click();
  await expect(page.getByText("Usuário atualizado.")).toBeVisible();
  expect((await writes(page))[0].data).toEqual({
    changes: { EDITA_CONTATOS: "NAO" },
    version: "opaque-v1",
  });
});

test("autoriza exclusão sem edição, preservando o prazo antigo até a confirmação", async ({
  page,
}) => {
  await page.goto(url + "&pending");
  await tab(page, "Acesso");
  await expect(page.getByText("Pendente de confirmação")).toBeVisible();
  await expect(page.getByLabel("Incluir e editar contatos", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Excluir contatos", { exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Alterar a própria senha", { exact: true })).not.toBeChecked();
  await page.getByLabel("Incluir e editar contatos", { exact: true }).uncheck();
  await page.getByLabel("Excluir contatos", { exact: true }).check();
  await button(page, "Salvar usuário").click();
  await expect(page.getByText("Usuário atualizado.")).toBeVisible();
  expect((await writes(page))[0].data).toEqual({
    changes: { EDITA_CONTATOS: "NAO", EXCLUI_CONTATOS: "SIM" },
    version: "opaque-v1",
  });
  await button(page, "Confirmar validade").click();
  await expect(page.getByText(/encerradas imediatamente/)).toBeVisible();
  await button(page, "Cancelar").click();
  expect(await writes(page)).toHaveLength(1);
  await button(page, "Confirmar validade").click();
  await button(page, "Bloquear agora").click();
  await expect(page.getByText("Vencido", { exact: true })).toBeVisible();
  expect((await writes(page))[1].data).toEqual({
    action: "confirm",
    date: "2020-02-01",
    version: "access-v1",
  });
});

test("renova a validade sem enviar o rascunho da outra aba", async ({ page }) => {
  await page.goto(url + "&pending");
  const name = page.getByRole("textbox", { name: "Nome", exact: true });
  await name.fill("Maria da Silva");
  await tab(page, "Acesso");
  await page.getByLabel("Acesso válido até").fill("2099-03-01");
  await button(page, "Salvar validade").click();
  await expect(page.getByText("Válido até 01/03/2099")).toBeVisible();
  await tab(page, "Dados pessoais");
  await expect(name).toHaveValue("Maria da Silva");
  expect((await writes(page)).map((row) => row.data)).toEqual([
    { action: "set", date: "2099-03-01", version: "access-v1" },
  ]);
});

test("o supervisor INFOTEC não pode receber validade", async ({ page }) => {
  await page.goto(url + "&exempt");
  await tab(page, "Acesso");
  await expect(page.getByText("Sem vencimento")).toBeVisible();
  await expect(page.getByLabel("Acesso válido até")).toHaveCount(0);
  expect(await writes(page)).toHaveLength(0);
});

test("filtra setores por nome e conserva o código do vínculo", async ({ page }) => {
  await page.goto(url);
  await tab(page, "Organização");
  const sector = page.getByRole("combobox", { name: "Setor de atendimento" });
  await sector.fill("atend");
  await option(page, "Atendimento");
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  expect((await writes(page))[0].data).toMatchObject({ changes: { SETOR: 2 } });
});

test("só habilita dias com representantes e preserva códigos antigos do discador", async ({
  page,
}) => {
  await page.goto(url);
  await tab(page, "Telefonia");
  const days = page.getByLabel("Dias sem compra");
  await expect(days).toBeDisabled();
  await expect(days).toHaveValue("60");
  await button(page, "Sim").click();
  await expect(days).toBeEnabled();
  await days.fill("35");
  await page.getByLabel("Código do operador na central").fill("0003");
  await page.getByText("Integrações e discagem no CRM clássico").click();
  const codecs = page.getByRole("combobox", { name: "Codecs de áudio" });
  await expect(page.getByText("Outro (15)")).toBeVisible();
  await codecs.click();
  await option(page, "PCMA");
  await codecs.press("Escape");
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  expect((await writes(page))[0].data).toEqual({
    changes: {
      CODEC: "0,15,1",
      LIGA_REPRESENTANTE: "SIM",
      LIGA_REPRESENTANTE_DIAS: 35,
      CODTELEFONIA: "0003",
    },
    version: "opaque-v1",
  });
});

test("valida e remove o limite diário e leva o foco ao erro em outra aba", async ({ page }) => {
  await page.goto(url);
  await tab(page, "Agendamento");
  const individual = page.getByLabel("Definir um limite para este usuário", { exact: true });
  await individual.check();
  const limit = page.getByLabel(/^Limite diário individual/);
  await limit.fill("-2");
  await tab(page, "Dados pessoais");
  await button(page, "Salvar usuário").click();
  await expect(limit).toBeFocused();
  expect(await writes(page)).toEqual([]);
  await limit.fill("12");
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  await individual.uncheck();
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  expect((await writes(page)).map((row) => row.data)).toEqual([
    { changes: { LIMITE_DIARIO_AGENDAMENTO: 12 }, version: "opaque-v1" },
    { changes: { LIMITE_DIARIO_AGENDAMENTO: 0 }, version: "opaque-v2" },
  ]);
});

test("as listas aceitam busca por nome e código, colagem sem duplicados e exclusão", async ({
  page,
}) => {
  await page.goto(url);
  await tab(page, "Telefonia");
  const region = page.getByRole("combobox", { name: "Estados permitidos" });
  await region.fill("catarina");
  await option(page, "SC · Santa Catarina");
  await region.press("Escape");
  const ddd = page.getByRole("combobox", { name: "DDDs permitidos" });
  await ddd.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "51, 54, 54; 11");
    input.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  });
  await ddd.focus();
  await ddd.press("Backspace");
  await button(page, "Salvar filtros").click();
  await expect(page.getByText("Filtros de atendimento salvos.")).toBeVisible();
  expect((await writes(page))[0].data).toEqual({
    changes: { states: ["RS", "SC"], ddd: [51, 54] },
    version: "v1",
  });
});

test("copia o e-mail sob demanda e restringe a conexão às duas portas compatíveis", async ({
  page,
}) => {
  await page.goto(url);
  await tab(page, "E-mail");
  const sender = page.getByLabel(/^E-mail do remetente/);
  await expect(sender).toHaveValue("");
  await button(page, "Usar e-mail de contato").click();
  await expect(sender).toHaveValue("operador@example.invalid");
  await expect(page.getByLabel(/^Usuário SMTP/)).toHaveValue("operador@example.invalid");
  await page.getByRole("combobox", { name: /Conexão SMTP/ }).click();
  await expect(page.getByRole("option")).toHaveCount(2);
  await option(page, "TLS · porta 465");
  await button(page, "Salvar conta de envio").click();
  await expect(page.getByText(/Informe apenas o servidor/)).toBeVisible();
  expect(await writes(page)).toEqual([]);
  await page.getByLabel(/^Servidor SMTP/).fill("smtp.example.invalid");
  await page.getByLabel(/^Senha de aplicativo/).fill("teste");
  await button(page, "Salvar conta de envio").click();
  await expect(page.getByText("Conta individual salva.")).toBeVisible();
  await expect(page.getByLabel("Nova senha SMTP")).toHaveValue("");
  await page.getByLabel(/^Nome do remetente/).fill("Maria S");
  await button(page, "Salvar conta de envio").click();
  await expect(button(page, "Salvar conta de envio")).toBeDisabled();
  const saved = await writes(page);
  expect(saved[0].data).toMatchObject({ port: 465, expectedVersion: 0, passwordEntered: true });
  expect(saved[1].data).toMatchObject({ port: 465, expectedVersion: 1, passwordEntered: false });
});

test("mantém as abas no lugar e preserva o rascunho ao voltar de uma seção longa", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(url + "&dark");
  const tabs = page.getByRole("tablist");
  await expect(tabs).toBeVisible();
  const position = (await tabs.boundingBox())!.y;
  const name = page.getByRole("textbox", { name: "Nome", exact: true });
  await name.fill("Maria da Silva");
  for (const section of [
    "Acesso",
    "Organização",
    "Telefonia",
    "Agendamento",
    "E-mail",
    "WhatsApp",
    "Dados pessoais",
  ]) {
    await tab(page, section);
    await expect(page.getByRole("tabpanel", { name: section })).toBeVisible();
    expect((await tabs.boundingBox())!.y).toBeCloseTo(position, 0);
    await expect(button(page, "Salvar usuário")).toBeInViewport();
    expect(await page.getByRole("tabpanel").evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true,
    );
  }
  await expect(name).toHaveValue("Maria da Silva");
  expect(await writes(page)).toEqual([]);
});

test("formata o número do WhatsApp para leitura sem regravar a máscara", async ({ page }) => {
  await page.goto(url);
  await tab(page, "WhatsApp");
  const phone = page.getByLabel("WhatsApp para notificações");
  await expect(phone).toHaveValue("antigo");
  await phone.fill("5554999990000");
  await phone.blur();
  await expect(phone).toHaveValue("+55 (54) 99999-0000");
  await button(page, "Salvar usuário").click();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
  expect((await writes(page))[0].data).toMatchObject({ changes: { WHATSAPP: "5554999990000" } });
  await phone.focus();
  await phone.blur();
  await expect(button(page, "Salvar usuário")).toBeDisabled();
});
