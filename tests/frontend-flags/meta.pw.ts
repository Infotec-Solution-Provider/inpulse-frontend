import { expect, test } from "@playwright/test";

const fixture = "/odim?mode=meta&route=/nova/odim/meta";
const path = "**/api/whatsapp/meta";

test("Meta route never queries channels while the flag is off or the user is an operator", async ({ page }) => {
  let channelRequests = 0;
  await page.route(`${path}/channels`, async (route) => {
    channelRequests += 1;
    await route.fulfill({ json: { channels: [] } });
  });
  await page.goto(fixture);
  await expect(page.getByText("Funcionalidade indisponível para esta instância.")).toBeVisible();
  await page.evaluate(() => (window as any).flagTest.update({
    user: { CODIGO: 23, NIVEL: "OPERADOR" },
    parameters: { feature_meta_management_enabled: "true" },
  }));
  await expect(page.getByText("Perfil sem acesso a esta funcionalidade.")).toBeVisible();
  expect(channelRequests).toBe(0);
  await page.evaluate(() => (window as any).flagTest.update({ loaded: false, user: { CODIGO: 23, NIVEL: "ADMIN" } }));
  await expect(page.getByRole("progressbar", { name: "Carregando permissões" })).toBeVisible();
  expect(channelRequests).toBe(0);
  await page.evaluate(() => (window as any).flagTest.update({ loaded: true }));
  await expect(page.getByText(/Nenhum canal oficial/)).toBeVisible();
  expect(channelRequests).toBe(1);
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
  await page.route(`${path}/channels`, (route) => route.fulfill({
    json: { channels: [{ clientId: 1, name: "Canal piloto", phone: "+55 11 0000-0000" }] },
  }));
  await page.route(`${path}/channels/1/templates`, async (route) => {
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
  await page.route(`${path}/channels/1/number`, (route) => route.fulfill({
    json: { number: {
      clientId: 1, name: "Canal", phone: "+55 11 0000-0000",
      status: "CONNECTED", verifiedName: "Loja piloto", qualityRating: "GREEN",
    } },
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
  await expect(page.getByRole("combobox", { name: "Canal oficial" })).toHaveText("Canal piloto · +55 11 0000-0000");
  await expect(page.getByText("Nenhum template encontrado.")).toBeVisible();
  await page.getByRole("button", { name: "Novo template" }).click();
  await page.getByRole("textbox", { name: "Nome do template" }).fill(template.name);
  await page.getByRole("textbox", { name: "Texto da mensagem" }).fill(template.body);
  await page.getByRole("textbox", { name: "Exemplo para {{1}}" }).fill("Ana");
  await expect(page.getByText("Olá Ana, confirme seu pedido.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar para análise" }).click();
  await expect(page.getByRole("table").getByText("Em análise")).toBeVisible();

  await page.getByRole("tab", { name: "Número e perfil" }).click();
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

test("switching official channels resets templates and targets the selected number", async ({ page }) => {
  const channels = [
    { clientId: 17, name: "Central", phone: "+55 11 2222-1001" },
    { clientId: 28, name: "Central", phone: "+55 11 2222-2002" },
  ];
  const profilesEdited: number[] = [];
  const templateChannels: number[] = [];
  await page.addInitScript(() => {
    sessionStorage.setItem("@test/parameters", JSON.stringify({ feature_meta_management_enabled: "true" }));
  });
  await page.route(`${path}/channels`, (route) => route.fulfill({ json: { channels } }));
  let finishOldQuery = () => {};
  const oldQuery = new Promise<void>((resolve) => { finishOldQuery = resolve; });
  for (const channel of channels) {
    const { clientId } = channel;
    await page.route(
      (url) => url.pathname === `/api/whatsapp/meta/channels/${clientId}/templates`,
      async (route) => {
        templateChannels.push(clientId);
        const delayed = clientId === 17 && new URL(route.request().url()).searchParams.has("language");
        if (delayed) await oldQuery;
        const fulfillment = route.fulfill({
          json: {
            templates: [{
              id: String(clientId), name: delayed ? "resultado_anterior" : `template_${clientId}`,
              body: null, language: "pt_BR", category: "UTILITY", status: "APPROVED", rejectionReason: null,
            }],
            nextCursor: null,
          },
        });
        if (delayed) await fulfillment.catch(() => undefined);
        else await fulfillment;
      },
    );
    await page.route(`${path}/channels/${clientId}/number`, (route) => route.fulfill({
      json: {
        number: {
          ...channel, verifiedName: `Nome verificado ${clientId}`,
          status: "CONNECTED", qualityRating: clientId === 17 ? "GREEN" : "YELLOW",
        },
      },
    }));
    await page.route(`${path}/numbers/${clientId}/profile`, (route) => {
      const patch = route.request().method() === "PATCH" ? route.request().postDataJSON() : {};
      if (patch.about) profilesEdited.push(clientId);
      return route.fulfill({
        json: {
          profile: {
            description: null, email: null, address: null, websites: [], vertical: null, photoUrl: null,
            about: patch.about ?? `Perfil do canal ${clientId}`,
          },
        },
      });
    });
  }

  await page.goto(fixture);
  const selector = page.getByRole("combobox", { name: "Canal oficial" });
  await expect(page.getByText(/Selecione um canal oficial/)).toBeVisible();
  expect(templateChannels).toEqual([]);
  await expect(page.getByRole("button", { name: "Novo template" })).toHaveCount(0);
  await selector.click();
  await page.getByRole("option", { name: "Central · +55 11 2222-1001" }).click();
  await expect(page.getByText("template_17")).toBeVisible();
  await page.getByRole("textbox", { name: "Idioma" }).fill("pt_BR");
  await Promise.all([
    page.waitForRequest((request) => request.url().includes("/channels/17/templates?language=pt_BR")),
    page.getByRole("button", { name: "Filtrar", exact: true }).click(),
  ]);
  await selector.click();
  await page.getByRole("option", { name: "Central · +55 11 2222-2002" }).click();
  finishOldQuery();
  await expect(page.getByText("template_28")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Idioma" })).toHaveValue("");
  await expect(page.getByText("resultado_anterior")).toHaveCount(0);
  await expect(page.getByText("template_17")).toHaveCount(0);

  await page.getByRole("tab", { name: "Número e perfil" }).click();
  await expect(page.getByText("Nome verificado 28")).toBeVisible();
  await expect(page.getByText("Perfil do canal 28")).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(1);
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await page.getByRole("textbox", { name: "Sobre", exact: true }).fill("Perfil atualizado");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByText("Perfil atualizado")).toBeVisible();
  expect(profilesEdited).toEqual([28]);

  await selector.click();
  await page.getByRole("option", { name: "Central · +55 11 2222-1001" }).click();
  await expect(page.getByRole("tab", { name: "Número e perfil" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Nome verificado 17")).toBeVisible();
  await expect(page.getByText("Perfil do canal 17")).toBeVisible();
  await expect(page.getByText("Perfil atualizado")).toHaveCount(0);
});
