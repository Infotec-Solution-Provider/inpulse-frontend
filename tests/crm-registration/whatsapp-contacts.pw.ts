import { expect, test, type Page } from "@playwright/test";

const registrationPath = "/tests/crm-registration/index.html?legacy-contact&whatsapp-contacts";
const contactsPath = "/api/whatsapp/customer/41/contacts";
const initialContact = {
  id: 72,
  name: "Contato comercial",
  customerId: 41,
  phone: "5511987654321",
  whatsappId: "5511987654321",
  instance: "tenant-a",
  isDeleted: false,
  isOnlyAdmin: false,
  sectors: [],
};

async function mockWhatsappContacts(page: Page, canManage: boolean) {
  let contact = canManage ? null : initialContact;
  const reads: string[] = [];
  const writes: { method: string; path: string; body: unknown }[] = [];

  await page.route("**/api/whatsapp/**", async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    const method = request.method();
    if (method === "GET") {
      reads.push(`${pathname}${search}`);
      await route.fulfill({ json: { data: contact ? [contact] : [], canManage } });
      return;
    }

    const body = request.postDataJSON();
    writes.push({ method, path: pathname, body });
    if (method === "POST" || method === "PUT") {
      contact = { ...initialContact, name: body.name };
      await route.fulfill({ json: { data: contact } });
      return;
    }

    const removed = { ...contact, customerId: null };
    contact = null;
    await route.fulfill({ json: { data: removed } });
  });

  return { reads, writes };
}

test("gerencia os contatos do WhatsApp na ficha completa sem alterar o contato cadastral", async ({ page }) => {
  const records = await mockWhatsappContacts(page, true);
  await page.goto(registrationPath);
  await expect(page.getByRole("textbox", { name: "Razão social ou nome *", exact: true })).toHaveValue("Cliente A");
  expect(records.reads).toEqual([]);

  await page.getByRole("tab", { name: "Contatos (1)", exact: true }).click();
  await expect(page.getByRole("cell", { name: /^Contato legado\b/ })).toBeVisible();
  const whatsapp = page.getByRole("region", { name: "WhatsApp", exact: true });
  await expect(whatsapp.getByText("Nenhum contato do WhatsApp vinculado.")).toBeVisible();
  expect(records.reads[0]).toBe(`${contactsPath}?profile=true`);

  await whatsapp.getByRole("button", { name: "Adicionar contato do WhatsApp", exact: true }).click();
  await whatsapp.getByRole("textbox", { name: /^Nome\b/ }).fill(initialContact.name);
  await whatsapp.getByRole("textbox", { name: /^Número do WhatsApp\b/ }).fill("+55 (11) 98765-4321");
  await whatsapp.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(whatsapp.getByText(initialContact.name, { exact: true })).toBeVisible();

  const renamed = "Comercial atualizado";
  await whatsapp.getByRole("button", { name: `Editar ${initialContact.name}`, exact: true }).click();
  await expect(whatsapp.getByRole("textbox", { name: /^Número do WhatsApp\b/ })).toHaveCount(0);
  await whatsapp.getByRole("textbox", { name: /^Nome\b/ }).fill(renamed);
  await whatsapp.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(whatsapp.getByText(renamed, { exact: true })).toBeVisible();

  await whatsapp.getByRole("button", { name: `Remover ${renamed}`, exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Remover vínculo do WhatsApp?", exact: true });
  await expect(confirmation.getByText(/histórico/i)).toBeVisible();
  await confirmation.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(whatsapp.getByText(renamed, { exact: true })).toBeVisible();
  expect(records.writes).toHaveLength(2);

  await whatsapp.getByRole("button", { name: `Remover ${renamed}`, exact: true }).click();
  await confirmation.getByRole("button", { name: "Remover vínculo", exact: true }).click();
  await expect(whatsapp.getByText("Nenhum contato do WhatsApp vinculado.")).toBeVisible();
  await expect(page.getByRole("cell", { name: /^Contato legado\b/ })).toBeVisible();
  expect(await page.evaluate(() => window.registrationTest.writes)).toEqual([]);
  expect(records.writes).toEqual([
    { method: "POST", path: contactsPath, body: { name: initialContact.name, phone: `+${initialContact.phone}` } },
    { method: "PUT", path: `${contactsPath}/72`, body: { name: renamed } },
    { method: "DELETE", path: `${contactsPath}/72`, body: null },
  ]);
});

test("exibe o contato vinculado em modo de consulta quando a API nega edição", async ({ page }) => {
  const records = await mockWhatsappContacts(page, false);
  await page.goto(registrationPath);
  await page.getByRole("tab", { name: "Contatos (1)", exact: true }).click();
  const whatsapp = page.getByRole("region", { name: "WhatsApp", exact: true });
  await expect(whatsapp.getByText(initialContact.name, { exact: true })).toBeVisible();
  await expect(whatsapp.getByRole("button", { name: "Adicionar contato do WhatsApp", exact: true })).toHaveCount(0);
  await expect(whatsapp.getByRole("button", { name: `Editar ${initialContact.name}`, exact: true })).toHaveCount(0);
  await expect(whatsapp.getByRole("button", { name: `Remover ${initialContact.name}`, exact: true })).toHaveCount(0);
  expect(records.writes).toEqual([]);
});
