import { expect, test } from "@playwright/test";

const fixture = "/odim?mode=meta&route=/nova/odim/meta";
const path = "**/api/whatsapp/meta";

test("Meta route never queries accounts while the flag is off or the user is an operator", async ({ page }) => {
  let accountRequests = 0;
  await page.route(`${path}/accounts`, async (route) => {
    accountRequests += 1;
    await route.fulfill({ json: { accounts: [] } });
  });
  await page.goto(fixture);
  await expect(page.getByText("Funcionalidade indisponível para esta instância.")).toBeVisible();
  await page.evaluate(() => (window as any).flagTest.update({
    user: { CODIGO: 23, NIVEL: "OPERADOR" },
    parameters: { feature_meta_management_enabled: "true" },
  }));
  await expect(page.getByText("Perfil sem acesso a esta funcionalidade.")).toBeVisible();
  expect(accountRequests).toBe(0);
  await page.evaluate(() => (window as any).flagTest.update({ loaded: false, user: { CODIGO: 23, NIVEL: "ADMIN" } }));
  await expect(page.getByRole("progressbar", { name: "Carregando permissões" })).toBeVisible();
  expect(accountRequests).toBe(0);
  await page.evaluate(() => (window as any).flagTest.update({ loaded: true }));
  await expect(page.getByText(/Nenhuma conta oficial/)).toBeVisible();
  expect(accountRequests).toBe(1);
});

test("an administrator submits a template, edits profile fields and uploads a photo", async ({ page }) => {
  const template = {
    id: "31", name: "confirmacao_pedido", body: "Olá {{1}}, confirme seu pedido.",
    language: "pt_BR", category: "UTILITY", status: "PENDING", rejectionReason: null,
  };
  const initialProfile = {
    address: null, email: null, websites: [], vertical: "RETAIL", photoUrl: null,
    description: "Detalhes da empresa", about: "Texto anterior",
  };
  let profile = initialProfile;
  let created = false;
  let uploaded = false;
  await page.addInitScript(() => {
    sessionStorage.setItem("@test/parameters", JSON.stringify({ feature_meta_management_enabled: "true" }));
  });
  await page.route(`${path}/accounts`, (route) => route.fulfill({
    json: { accounts: [{ id: "5", name: "Loja piloto", numbers: [{ clientId: 1, name: "Canal", phone: "+55 11 0000-0000" }] }] },
  }));
  await page.route(`${path}/accounts/5/templates`, async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().headers().authorization).toBe("Bearer fixture-token");
      expect(route.request().postDataJSON()).toEqual({
        name: template.name, body: template.body, language: template.language,
        category: template.category, examples: ["Ana"],
      });
      created = true;
      await route.fulfill({ status: 201, json: { template } });
      return;
    }
    await route.fulfill({ json: { templates: created ? [template] : [], nextCursor: null } });
  });
  await page.route(`${path}/accounts/5/numbers`, (route) => route.fulfill({
    json: { numbers: [{
      clientId: 1, name: "Canal", phone: "+55 11 0000-0000",
      status: "CONNECTED", verifiedName: "Loja piloto", qualityRating: "GREEN",
    }] },
  }));
  await page.route(`${path}/numbers/1/profile`, async (route) => {
    if (route.request().method() === "PATCH") {
      expect(route.request().postDataJSON()).toEqual({ about: "Atendemos até as 18h." });
      profile = { ...profile, about: "Atendemos até as 18h." };
    }
    await route.fulfill({ json: { profile } });
  });
  await page.route(`${path}/numbers/1/photo`, async (route) => {
    expect(route.request().headers()["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
    expect(route.request().postData()).toContain('name="photo"; filename="loja.png"');
    uploaded = true;
    await route.fulfill({ json: { profile } });
  });

  await page.goto(fixture);
  await expect(page.getByText("Nenhum template encontrado.")).toBeVisible();
  await page.getByRole("button", { name: "Novo template" }).click();
  await page.getByRole("textbox", { name: "Nome do template" }).fill(template.name);
  await page.getByRole("textbox", { name: "Texto da mensagem" }).fill(template.body);
  await page.getByRole("textbox", { name: "Exemplo para {{1}}" }).fill("Ana");
  await expect(page.getByText("Olá Ana, confirme seu pedido.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar para análise" }).click();
  await expect(page.getByRole("table").getByText("Em análise")).toBeVisible();

  await page.getByRole("tab", { name: "Números e perfil" }).click();
  await expect(page.getByText("Status: Conectado")).toBeVisible();
  await expect(page.getByText("Qualidade: Alta")).toBeVisible();
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await page.getByRole("textbox", { name: "Sobre", exact: true }).fill("Atendemos até as 18h.");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByText("Atendemos até as 18h.")).toBeVisible();

  await page.getByRole("button", { name: "Alterar foto" }).click();
  const photoInput = page.getByLabel(/Foto em JPEG ou PNG/);
  await photoInput.setInputFiles({ name: "exemplo.txt", mimeType: "text/plain", buffer: Buffer.from("texto") });
  await expect(page.getByRole("button", { name: "Salvar foto" })).toBeDisabled();
  await photoInput.setInputFiles({
    name: "loja.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yYFcAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.getByRole("img", { name: "Prévia da nova foto" })).toBeVisible();
  await page.getByRole("button", { name: "Salvar foto" }).click();
  await expect(page.getByText("Foto do perfil atualizada.")).toBeVisible();
  expect(uploaded).toBe(true);
});
