import { expect, test, type Page } from "@playwright/test";

const contactsPath = "/api/whatsapp/customer/40/contacts";

async function openContacts(page: Page, query = "") {
  await page.goto(`/tests/customer-segments/index.html?modal${query}`);
  await page.getByRole("tab", { name: "Contatos", exact: true }).click();
  return page.getByRole("region", { name: "WhatsApp" });
}

test("adiciona, edita e desvincula contatos do WhatsApp pela ficha", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const changes: { method: string; path: string; body: unknown }[] = [];
  let contact: { id: number; name: string; phone: string; customerId: number | null } | null = null;
  await page.route(`**${contactsPath}**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    if (method === "GET") {
      expect(url.pathname).toBe(contactsPath);
      expect(url.searchParams.get("profile")).toBe("true");
      return route.fulfill({ json: { data: contact?.customerId === 40 ? [contact] : [], canManage: true } });
    }

    const body = request.postDataJSON();
    changes.push({ method, path: url.pathname, body });
    if (method === "POST") {
      if (body.phone === "+5511987650000") {
        return route.fulfill({ status: 409, json: { message: "Este número já tem um cadastro indisponível para vincular nesta ficha." } });
      }
      contact = { id: 81, name: body.name, phone: body.phone.slice(1), customerId: 40 };
    } else if (method === "PUT" && contact) {
      contact = { ...contact, name: body.name };
    } else if (method === "DELETE" && contact) {
      contact = { ...contact, customerId: null };
    }
    return route.fulfill({ json: { data: contact } });
  });

  const section = await openContacts(page, "&dark");
  await expect(section.getByText("Nenhum contato do WhatsApp vinculado.")).toBeVisible();
  await section.getByRole("button", { name: "Adicionar contato do WhatsApp" }).click();
  await section.getByRole("textbox", { name: "Nome", exact: true }).fill("Compras");
  await section.getByRole("textbox", { name: "Número do WhatsApp" }).fill("+55 (11) 98765-0000");
  await section.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(section.getByText("Este número já tem um cadastro indisponível para vincular nesta ficha.")).toBeVisible();
  await expect(section.getByRole("textbox", { name: "Nome", exact: true })).toHaveValue("Compras");
  await section.getByRole("textbox", { name: "Número do WhatsApp" }).fill("+55 (11) 98765-4321");
  await section.getByRole("button", { name: "Salvar", exact: true }).click();

  await section.getByRole("button", { name: "Editar Compras" }).click();
  await expect(section.getByRole("textbox", { name: "Número do WhatsApp" })).toHaveCount(0);
  await section.getByRole("textbox", { name: "Nome", exact: true }).fill("Compras e pedidos");
  await section.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(section.getByText("Compras e pedidos", { exact: true })).toBeVisible();
  await section.getByRole("button", { name: "Remover Compras e pedidos" }).click();
  const confirmation = page.getByRole("dialog", { name: "Remover vínculo do WhatsApp?" });
  await expect(confirmation.getByText(/histórico/i)).toBeVisible();
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  await expect(section.getByText("Compras e pedidos", { exact: true })).toBeVisible();
  await section.getByRole("button", { name: "Remover Compras e pedidos" }).click();
  await confirmation.getByRole("button", { name: "Remover vínculo" }).click();
  await expect(section.getByText("Nenhum contato do WhatsApp vinculado.")).toBeVisible();

  expect(changes).toEqual([
    { method: "POST", path: contactsPath, body: { name: "Compras", phone: "+5511987650000" } },
    { method: "POST", path: contactsPath, body: { name: "Compras", phone: "+5511987654321" } },
    { method: "PUT", path: `${contactsPath}/81`, body: { name: "Compras e pedidos" } },
    { method: "DELETE", path: `${contactsPath}/81`, body: null },
  ]);
});

for (const { query, canManage, label } of [
  { query: "&readonly", canManage: true, label: "a ficha é de consulta" },
  { query: "", canManage: false, label: "a API não permite editar" },
]) {
  test(`consulta contatos sem ações quando ${label}`, async ({ page }) => {
    await page.route(`**${contactsPath}**`, (route) => route.fulfill({
      json: { data: [{ id: 81, name: "Compras", phone: "5511987654321", customerId: 40 }], canManage },
    }));
    const section = await openContacts(page, query);
    await expect(section.getByText("Compras", { exact: true })).toBeVisible();
    await expect(section.getByRole("button", { name: /Adicionar|Editar|Remover/ })).toHaveCount(0);
  });
}
