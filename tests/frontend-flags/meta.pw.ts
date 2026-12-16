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
        category: template.category, examples: ["Ana"], variableSources: ["manual"],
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


test("Meta costs show channel and company data separately and save monthly operator budgets", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-27T14:00:00Z"));
  await page.addInitScript(() => {
    sessionStorage.setItem("@test/parameters", JSON.stringify({ feature_meta_management_enabled: "true" }));
  });
  await page.route(path + "/channels", (route) => route.fulfill({
    json: { channels: [{ clientId: 7, name: "Atendimento", phone: "+55 11 0000-8400" }] },
  }));
  await page.route(path + "/channels/7/templates", (route) => route.fulfill({ json: { templates: [], nextCursor: null } }));
  const operator = { operatorId: 16, name: "Ana Souza", active: true, paidMessages: 4, spentCents: 450, unpricedMessages: 1 };
  const budgetByMonth = new Map<string, number | null>();
  const budgetForNovember = () => budgetByMonth.get("2026-11") ?? null;
  let reportRequests = 0;
  let companyRequests = 0;
  await page.route((url) => url.pathname === "/api/whatsapp/meta/channels/7/costs", (route) => {
    reportRequests += 1;
    const month = new URL(route.request().url()).searchParams.get("month");
    return route.fulfill({ json: {
      month,
      timeZone: "America/Sao_Paulo",
      report: month === "2026-11"
        ? { currency: "USD", totalVolume: 7, totalCost: 1.25, buckets: [
          { category: "UTILITY", pricingType: "REGULAR", cost: 1.25, volume: 7 },
        ] }
        : null,
    } });
  });
  await page.route((url) => url.pathname === "/api/whatsapp/meta/costs", (route) => {
    companyRequests += 1;
    const month = new URL(route.request().url()).searchParams.get("month");
    return route.fulfill({ json: {
      month,
      timeZone: "America/Sao_Paulo",
      estimate: {
        status: month === "2026-11" ? "available" : "unavailable",
        reason: month === "2026-11" ? null : "Recibos temporariamente indisponíveis.",
        currency: "BRL",
        totalCents: 500,
        observedMessages: 7,
        pricedMessages: 4,
        channelCount: 1,
        unpricedMessages: 1,
        unclassifiedMessages: 0,
        withoutOperatorCents: 50,
        withoutOperatorMessages: 2,
        rows: [{ category: "UTILITY", paidMessages: 5, freeMessages: 2, estimateCents: 500 }],
      },
      operators: [{ ...operator, budgetCents: budgetByMonth.get(month ?? "") ?? null }],
    } });
  });
  await page.route((url) => url.pathname === "/api/whatsapp/meta/budgets/16", (route) => {
    expect(route.request().method()).toBe("PUT");
    expect(route.request().headers().authorization).toBe("Bearer fixture-token");
    const month = new URL(route.request().url()).searchParams.get("month") ?? "";
    expect(["2026-11", "2026-12"]).toContain(month);
    const budgetCents = route.request().postDataJSON().budgetCents;
    budgetByMonth.set(month, budgetCents);
    return route.fulfill({ json: { budgetCents } });
  });

  await page.goto(fixture);
  await expect(page.getByText("Nenhum template encontrado.")).toBeVisible();
  expect(reportRequests).toBe(0);
  expect(companyRequests).toBe(0);
  await page.getByRole("tab", { name: "Custos e orçamentos" }).click();

  const officialTable = page.getByRole("table", { name: "Custos informados pela Meta por categoria" });
  const estimateTable = page.getByRole("table", { name: "Estimativa por categoria" });
  await expect(officialTable.getByRole("row", { name: /Utilidade/ })).toContainText(/US\$\s*1,25/);
  await expect(estimateTable.getByRole("row", { name: /Utilidade/ })).toContainText(/R\$\s*5,00/);
  await expect(page.getByText(/Sem operador identificado: 2 mensagens/)).toBeVisible();

  await page.getByRole("button", { name: "Adicionar orçamento", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Operador" }).fill("Ana");
  await page.getByRole("option", { name: /Ana Souza/ }).click();
  await dialog.getByRole("textbox", { name: "Orçamento mensal" }).fill("21474836,48");
  await dialog.getByRole("button", { name: "Salvar orçamento" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Informe um valor de até");
  expect(budgetForNovember()).toBeNull();
  await dialog.getByRole("textbox", { name: "Orçamento mensal" }).fill("4,00");
  await dialog.getByRole("button", { name: "Salvar orçamento" }).click();
  const operatorRow = page.getByRole("table", { name: "Orçamentos mensais por operador" }).getByRole("row", { name: /Ana Souza/ });
  await expect(operatorRow).toContainText("Orçamento ultrapassado");
  await expect(operatorRow).toContainText("Saldo parcial");
  expect(budgetForNovember()).toBe(400);

  await operatorRow.getByRole("button", { name: "Editar orçamento de Ana Souza" }).click();
  await dialog.getByRole("textbox", { name: "Orçamento mensal" }).fill("0");
  await dialog.getByRole("button", { name: "Salvar orçamento" }).click();
  await expect(operatorRow.getByText(/^R\$\s*0,00$/)).toBeVisible();
  expect(budgetForNovember()).toBe(0);

  await operatorRow.getByRole("button", { name: "Remover orçamento de Ana Souza" }).click();
  await dialog.getByRole("button", { name: "Remover orçamento" }).click();
  await expect(operatorRow.getByText("Sem orçamento")).toBeVisible();
  expect(budgetForNovember()).toBeNull();

  await page.getByLabel("Mês de referência").fill("2026-10");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.getByText("O relatório da Meta está indisponível para este canal.")).toBeVisible();
  await expect(page.getByText("Recibos temporariamente indisponíveis.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar orçamento", exact: true })).toBeEnabled();
  await expect(operatorRow).not.toContainText(/R\$\s*4,50/);

  const countBeforeFutureMonth = reportRequests;
  await page.getByLabel("Mês de referência").fill("2026-12");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.getByText("O relatório fica disponível após o início do mês.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar orçamento", exact: true })).toBeEnabled();
  expect(reportRequests).toBe(countBeforeFutureMonth);
  await operatorRow.getByRole("button", { name: "Adicionar orçamento de Ana Souza" }).click();
  await dialog.getByRole("textbox", { name: "Orçamento mensal" }).fill("60,00");
  await dialog.getByRole("button", { name: "Salvar orçamento" }).click();
  await expect(operatorRow).toContainText(/R\$\s*60,00/);
  expect(budgetByMonth.get("2026-12")).toBe(6000);
  expect(budgetForNovember()).toBeNull();
});


test("an isolated channel opens costs, then lists Meta templates without offering creation", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-27T14:00:00Z"));
  await page.addInitScript(() => {
    sessionStorage.setItem("@test/parameters", JSON.stringify({ feature_meta_management_enabled: "true" }));
  });

  const requests: string[] = [];
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith("/api/whatsapp/meta/")) requests.push(pathname);
  });
  await page.route(path + "/channels", (route) => route.fulfill({
    json: { channels: [{ clientId: 7, name: "Canal de consulta", phone: "+55 11 0000-8400", managementMode: "pricing-only" }] },
  }));
  await page.route((url) => url.pathname === "/api/whatsapp/meta/channels/7/costs", (route) => route.fulfill({
    json: {
      month: "2026-11",
      timeZone: "America/Sao_Paulo",
      report: { currency: "BRL", totalVolume: 1, totalCost: 0.035, buckets: [
        { category: "UTILITY", pricingType: "REGULAR", cost: 0.035, volume: 1 },
      ] },
    },
  }));
  await page.route((url) => url.pathname === "/api/whatsapp/meta/costs", (route) => route.fulfill({
    json: {
      month: "2026-11",
      timeZone: "America/Sao_Paulo",
      estimate: {
        currency: "BRL", status: "available", reason: null, observedMessages: 0, pricedMessages: 0,
        channelCount: 1, totalCents: 0, unpricedMessages: 0, unclassifiedMessages: 0,
        withoutOperatorCents: 0, withoutOperatorMessages: 0, rows: [],
      },
      operators: [],
    },
  }));

  await page.route(path + "/channels/7/templates", (route) => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: { templates: [{
      id: "41", name: "pedido_confirmado", body: "Seu pedido foi *confirmado*.\n- Acompanhe em https://example.com/pedido",
      status: "APPROVED", category: "UTILITY", language: "pt_BR", rejectionReason: null,
    }, {
      id: "42", name: "pedido_recusado", body: null,
      status: "REJECTED", category: "UTILITY", language: "pt_BR", rejectionReason: "Conteúdo fora da categoria.",
    }], nextCursor: null } });
  });

  await page.goto(fixture);
  await expect(page.getByText("Canal habilitado para consulta de custos e templates.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Custos e orçamentos" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("table", { name: "Custos informados pela Meta por categoria" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Número e perfil" })).toHaveCount(0);
  expect(requests).toHaveLength(3);
  expect(requests).toEqual(expect.arrayContaining([
    "/api/whatsapp/meta/channels", "/api/whatsapp/meta/channels/7/costs", "/api/whatsapp/meta/costs",
  ]));

  await page.getByRole("tab", { name: "Templates" }).click();
  const table = page.getByRole("table", { name: "Templates da Meta", includeHidden: true });
  await expect(table.getByRole("columnheader", { name: "Ações" })).toBeVisible();
  await expect(table.getByRole("row", { name: /pedido_confirmado/ })).toContainText("Aprovado");
  const detailsButton = table.getByRole("button", { name: "Ver detalhes de pedido_confirmado" });
  await expect(detailsButton).toHaveText("");
  await detailsButton.click();
  const detailsDialog = page.getByRole("dialog", { name: "Detalhes do template" });
  await expect(detailsDialog.getByText("pedido_confirmado", { exact: true })).toBeVisible();
  await expect(detailsDialog.locator("strong")).toHaveText("confirmado");
  await expect(detailsDialog.getByRole("listitem")).toHaveText("Acompanhe em https://example.com/pedido");
  await expect(detailsDialog.getByRole("link", { name: "https://example.com/pedido" })).toHaveAttribute("href", "https://example.com/pedido");
  await expect(table.getByText("Seu pedido foi confirmado.")).toHaveCount(0);
  const centerOffset = await detailsDialog.evaluate((dialog) => {
    const { x, y, width, height } = dialog.getBoundingClientRect();
    return {
      horizontal: Math.abs(x + width / 2 - window.innerWidth / 2),
      vertical: Math.abs(y + height / 2 - window.innerHeight / 2),
    };
  });
  expect(centerOffset.horizontal).toBeLessThanOrEqual(2);
  expect(centerOffset.vertical).toBeLessThanOrEqual(2);
  await page.keyboard.press("Escape");
  await expect(detailsDialog).toBeHidden();
  await expect(detailsButton).toBeFocused();

  await table.getByRole("button", { name: "Ver detalhes de pedido_recusado" }).click();
  await expect(detailsDialog.getByText("Motivo informado pela Meta: Conteúdo fora da categoria.")).toBeVisible();
  await detailsDialog.getByRole("button", { name: "Fechar" }).click();
  await expect(detailsDialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Novo template" })).toHaveCount(0);
  expect(requests).toHaveLength(4);
  expect(requests.at(-1)).toBe("/api/whatsapp/meta/channels/7/templates");
});

test("an isolated channel with template creation permission sends a new model to its own Meta account", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("@test/parameters", JSON.stringify({ feature_meta_management_enabled: "true" }));
  });
  await page.route(path + "/channels", (route) => route.fulfill({
    json: { channels: [
      { clientId: 7, name: "Consulta", phone: "+55 11 0000-8400", managementMode: "pricing-only" },
      { clientId: 8, name: "Teste", phone: "+1 555 000-9434", managementMode: "pricing-only", templateCreationEnabled: true },
    ] },
  }));
  await page.route((url) => url.pathname === "/api/whatsapp/meta/channels/8/costs", (route) => route.fulfill({
    json: { month: "2026-11", timeZone: "America/Sao_Paulo", report: null },
  }));
  await page.route((url) => url.pathname === "/api/whatsapp/meta/costs", (route) => route.fulfill({
    json: {
      month: "2026-11", timeZone: "America/Sao_Paulo", operators: [],
      estimate: {
        currency: "BRL", status: "available", reason: null, observedMessages: 0, pricedMessages: 0,
        channelCount: 1, totalCents: 0, unpricedMessages: 0, unclassifiedMessages: 0,
        withoutOperatorCents: 0, withoutOperatorMessages: 0, rows: [],
      },
    },
  }));
  const template = {
    id: "61", name: "lembrete_teste", body: "Olá {{1}}, seu horário é {{2}}. *Confira a agenda*.",
    status: "PENDING", category: "UTILITY", language: "pt_BR", rejectionReason: null,
    variableSources: ["contato_primeiro_nome", "manual"],
  };
  let posts = 0;
  await page.route(path + "/channels/8/templates", (route) => {
    if (route.request().method() === "POST") {
      posts += 1;
      expect(route.request().headers().authorization).toBe("Bearer fixture-token");
      expect(route.request().postDataJSON()).toEqual({
        name: template.name, body: template.body, language: template.language, category: template.category,
        examples: ["Maria", "15h"], variableSources: template.variableSources,
      });
      return route.fulfill({ status: 201, json: { template } });
    }
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: { templates: posts > 0 ? [template] : [], nextCursor: null } });
  });

  await page.goto(fixture);
  await page.getByRole("combobox", { name: "Canal oficial" }).click();
  await page.getByRole("option", { name: /Teste .*9434/ }).click();
  await page.getByRole("tab", { name: "Templates" }).click();
  await expect(page.getByText("Nenhum template encontrado.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Número e perfil" })).toHaveCount(0);
  await page.getByRole("button", { name: "Novo template" }).click();
  const dialog = page.getByRole("dialog", { name: "Novo template" });
  await expect(dialog.getByText(/conta WhatsApp Business do canal Teste.*9434/)).toContainText("disponível aos números vinculados à conta");
  await dialog.getByRole("textbox", { name: "Nome do template" }).fill(template.name);
  const body = dialog.getByRole("textbox", { name: "Texto da mensagem" });
  const addVariable = dialog.getByRole("button", { name: "Adicionar variável" });
  await body.fill("Olá , seu horário é . *Confira a agenda*.");
  await body.evaluate((input: HTMLTextAreaElement) => input.setSelectionRange(4, 4));
  await addVariable.click();
  await page.getByRole("menuitem", { name: "Primeiro nome do contato", exact: true }).click();
  await expect(body).toHaveValue("Olá {{1}}, seu horário é . *Confira a agenda*.");
  await expect(body).toBeFocused();
  await expect(body).toHaveJSProperty("selectionStart", 9);
  const firstExample = dialog.getByRole("textbox", { name: "Exemplo para {{1}}" });
  await expect(firstExample).toHaveValue("Mariana");
  await firstExample.fill("Maria");

  await body.evaluate((input: HTMLTextAreaElement) => {
    const cursor = input.value.indexOf(". *Confira");
    input.setSelectionRange(cursor, cursor);
  });
  await addVariable.click();
  await page.getByRole("menuitem", { name: "Digitar na hora", exact: true }).click();
  await expect(body).toHaveValue(template.body);
  await dialog.getByRole("textbox", { name: "Exemplo para {{2}}" }).fill("15h");
  await expect(dialog.getByText("Olá Maria, seu horário é 15h.")).toBeVisible();
  await expect(dialog.locator("strong")).toHaveText("Confira a agenda");
  await dialog.getByRole("button", { name: "Enviar para análise" }).click();
  const row = page.getByRole("table", { name: "Templates da Meta" }).getByRole("row", { name: /lembrete_teste/ });
  await expect(row).toContainText("Em análise");
  await row.getByRole("button", { name: "Ver detalhes de lembrete_teste" }).click();
  const detailsDialog = page.getByRole("dialog", { name: "Detalhes do template" });
  await expect(detailsDialog.getByText("Olá {{1}}, seu horário é {{2}}.")).toBeVisible();
  await expect(detailsDialog.locator("strong")).toHaveText("Confira a agenda");
  await expect(detailsDialog.getByText("{{1}} · Primeiro nome do contato")).toBeVisible();
  await expect(detailsDialog.getByText("{{2}} · Digitar na hora")).toBeVisible();
  expect(posts).toBe(1);
});
