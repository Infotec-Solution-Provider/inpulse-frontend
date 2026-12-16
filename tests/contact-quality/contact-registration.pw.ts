import { expect, test } from "@playwright/test";

const route = "/tests/contact-quality/index.html?register";

test("formata telefone fixo digitado e envia o DDI com DDD 55", async ({ page }) => {
  await page.goto(route);
  const dialog = page.getByRole("dialog", { name: "Novo contato" });
  const box = await dialog.boundingBox();
  expect(box?.width).toBeGreaterThan(700);
  await dialog.getByRole("textbox", { name: /Nome/ }).fill("Contato de teste");
  const phone = dialog.getByRole("textbox", { name: /WhatsApp/ });
  expect(await phone.getAttribute("type")).toBe("tel");
  await phone.pressSequentially("5532345678");
  await expect(phone).toHaveValue("(55) 3234-5678");
  await expect(dialog.getByText("Formato válido")).toBeVisible();
  await phone.press("Enter");
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations")))
    .toEqual([["Contato de teste", "555532345678", [], undefined]]);
});

test("adapta o modal ao celular, mostra erros e aceita colar um celular com DDI", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await page.goto(route);
  const dialog = page.getByRole("dialog", { name: "Novo contato" });
  const name = dialog.getByRole("textbox", { name: /Nome/ });
  const phone = dialog.getByRole("textbox", { name: /WhatsApp/ });
  const submit = dialog.getByRole("button", { name: "Cadastrar" });
  const box = await dialog.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(360);
  expect(box?.height).toBeLessThanOrEqual(520);
  await name.fill("Contato de teste");
  await phone.fill("519876");
  await phone.blur();
  await expect(dialog.getByText("Confira o DDD e complete o número.")).toBeVisible();
  await expect(submit).toBeDisabled();
  await phone.fill("+1 202 555 0100");
  await expect(dialog.getByText("Use um telefone do Brasil (+55).")).toBeVisible();
  await expect(submit).toBeDisabled();
  await phone.fill("5551987654321");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await phone.fill("+55 (51) 98765-4321");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await phone.press("Backspace");
  await expect(phone).toHaveValue("(51) 9876-5432");
  await phone.press("1");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await submit.click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations")))
    .toEqual([["Contato de teste", "5551987654321", [], undefined]]);
});

test("edita nome e setores mantendo o telefone e o cliente do contato", async ({ page }) => {
  await page.goto("/tests/contact-quality/index.html?edit&linked");
  const dialog = page.getByRole("dialog", { name: "Editar contato" });
  await expect(dialog.getByRole("textbox", { name: /Nome/ })).toHaveValue("Contato de teste");
  const phone = dialog.getByRole("textbox", { name: "WhatsApp" });
  await expect(phone).toHaveValue("+55 (51) 98765-4321");
  await expect(phone).not.toBeEditable();
  await expect(dialog.getByRole("combobox", { name: /Cliente/ })).toHaveCount(0);
  await expect(dialog.getByText(/Empresa de teste A/)).toBeVisible();
  await expect(dialog.getByText("Comercial", { exact: true })).toBeVisible();
  await dialog.getByRole("textbox", { name: /Nome/ }).fill("Novo nome");
  await dialog.getByRole("combobox", { name: /Setores/ }).click();
  await page.getByRole("option", { name: "Suporte" }).click();
  await expect(dialog.getByRole("combobox", { name: /Setores/ })).toHaveAttribute("aria-expanded", "false");
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactEdits")))
    .toEqual([[8, "Novo nome", [2, 3], undefined]]);
});

test("permite vincular um cliente na edição pelo celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await page.goto("/tests/contact-quality/index.html?edit");
  const dialog = page.getByRole("dialog", { name: "Editar contato" });
  const customer = dialog.getByRole("searchbox", { name: /Buscar cliente/ });
  await customer.fill("Empresa");
  await dialog.getByRole("button", { name: /Empresa de teste B/ }).click();
  const save = dialog.getByRole("button", { name: "Salvar alterações" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactEdits")))
    .toEqual([[8, "Contato de teste", [2], 13]]);
});

test("troca o critério, cadastra um cliente e preserva os dados do novo contato", async ({ page }) => {
  await page.goto(route);
  const contact = page.getByRole("dialog", { name: "Novo contato" });
  await contact.getByRole("textbox", { name: /Nome/ }).fill("Contato do teste");
  await contact.getByRole("textbox", { name: /WhatsApp/ }).fill("+55 51987654321");
  const search = contact.getByRole("searchbox");
  await search.fill("A12");
  await contact.getByRole("combobox", { name: "Buscar por" }).click();
  const filters = page.getByRole("listbox");
  await expect(filters.getByRole("option")).toHaveText([
    "Razão", "Fantasia", "CPF/CNPJ", "Código Inpulse", "Código ERP",
  ]);
  await filters.getByRole("option", { name: "Código ERP" }).click();
  await expect(search).toHaveValue("A12");
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactFixture").searches))
    .toContainEqual({ text: "A12", field: "COD_ERP" });
  await contact.getByRole("button", { name: "Novo cliente" }).click();
  const registration = page.getByRole("dialog", { name: "Novo cliente" });
  await registration.getByRole("button", { name: "Voltar" }).click();
  await expect(search).toHaveValue("A12");
  await contact.getByRole("button", { name: "Novo cliente" }).click();
  await registration.getByRole("textbox", { name: "Razão social ou nome" }).fill("Empresa recém-cadastrada");
  const customerPhone = registration.getByRole("textbox", { name: /Telefone com DDD/ });
  await expect(customerPhone).toHaveValue("(51) 98765-4321");
  await customerPhone.fill("+55 (55) 3333-0123");
  await registration.getByRole("button", { name: "Cadastrar e selecionar" }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactFixture").customerCreations))
    .toEqual([{ RAZAO: "Empresa recém-cadastrada", ATIVO: "SIM", AREA1: 55, FONE1: "33330123" }]);
  await expect(contact.getByText("Empresa recém-cadastrada")).toBeVisible();
  await expect(contact.getByRole("textbox", { name: /Nome/ })).toHaveValue("Contato do teste");
  await expect(contact.getByRole("textbox", { name: /WhatsApp/ })).toHaveValue("(51) 98765-4321");
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations"))).toEqual([]);
  await contact.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations")))
    .toEqual([["Contato do teste", "5551987654321", [], 71]]);
});

test("oferece o cadastro existente quando o servidor rejeita documento duplicado", async ({ page }) => {
  await page.goto(route + "&scenario=duplicate-customer");
  const contact = page.getByRole("dialog", { name: "Novo contato" });
  await contact.getByRole("button", { name: "Novo cliente" }).click();
  const registration = page.getByRole("dialog", { name: "Novo cliente" });
  await registration.getByRole("textbox", { name: "Razão social ou nome" }).fill("Empresa de teste");
  await registration.getByRole("textbox", { name: "CPF/CNPJ" }).fill("12345678000190");
  await registration.getByRole("textbox", { name: /Telefone com DDD/ }).fill("(51) 3333-0001");
  await registration.getByRole("button", { name: "Cadastrar e selecionar" }).click();
  await expect(registration.getByRole("alert")).toBeVisible();
  await registration.getByRole("button", { name: "Selecionar cliente existente" }).click();
  await expect(contact.getByText("Empresa de teste A", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations"))).toEqual([]);
});

test("pede o telefone do cliente ao partir de um WhatsApp internacional", async ({ page }) => {
  await page.goto("/tests/contact-quality/index.html?edit&international");
  const contact = page.getByRole("dialog", { name: "Editar contato" });
  await contact.getByRole("button", { name: "Novo cliente" }).click();
  const registration = page.getByRole("dialog", { name: "Novo cliente" });
  await registration.getByRole("textbox", { name: "Razão social ou nome" }).fill("Empresa de teste");
  const phone = registration.getByRole("textbox", { name: /Telefone com DDD/ });
  await expect(phone).toHaveValue("");
  await registration.getByRole("button", { name: "Cadastrar e selecionar" }).click();
  await expect(registration.getByText("Informe um telefone brasileiro completo com DDD.")).toBeVisible();
  await expect(phone).toBeFocused();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactFixture").customerCreations)).toEqual([]);
});

test("permite buscar sem expor o cadastro a perfis sem essa permissão", async ({ page }) => {
  await page.goto(route + "&scenario=read-only");
  const contact = page.getByRole("dialog", { name: "Novo contato" });
  await expect(contact.getByRole("button", { name: "Novo cliente" })).toHaveCount(0);
  await contact.getByRole("searchbox").fill("Empresa de teste");
  await expect(contact.getByRole("button", { name: /Empresa de teste A/ })).toBeVisible();
});

test("preserva identificadores legados quando o cliente e o setor estão fora do catálogo", async ({ page }) => {
  await page.goto("/tests/contact-quality/index.html?edit&legacy");
  const dialog = page.getByRole("dialog", { name: "Editar contato" });
  await expect(dialog.getByText("Cliente 55", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Setor 42", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "WhatsApp" })).toHaveValue("+1 202 555 0100");
  await dialog.getByRole("textbox", { name: /Nome/ }).fill("Contato legado");
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "contactEdits")))
    .toEqual([[8, "Contato legado", [42], undefined]]);
});
