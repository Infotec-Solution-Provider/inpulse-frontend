import { expect, test } from "@playwright/test";
import type {} from "./mobile-harness";

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/whatsapp/parameter-settings/start-chat-cards", (route) =>
    route.fulfill({ json: { data: { model: "team", defaultModel: "team", preference: null, allowPersonal: false } } }),
  );
  await page.route("**/api/whatsapp/contacts/start-chat-cards?*", (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route("**/chat-fixture-files/*", async (route) => {
    if (route.request().url().endsWith("/1")) {
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960"><rect width="100%" height="100%" fill="blue"/></svg>',
      });
    } else {
      await route.fulfill({ status: 204 });
    }
  });
  await page.goto("/tests/chat-send/mobile.html");
  await expect(page.getByRole("region", { name: "Fila de conversas" })).toBeVisible();
});

test("volta à fila sem acumular entradas de histórico ao repetir a navegação", async ({ page }) => {
  const startLength = await page.evaluate(() => history.length);
  const open = page.getByRole("button", { name: "Abrir WhatsApp" });
  const back = page.getByRole("button", { name: "Voltar para conversas" });

  await open.tap();
  await back.tap();
  await expect(open).toBeVisible();
  await expect.poll(() => page.evaluate(() => history.state?.attendanceWorkspace ?? false)).toBe(false);
  await open.tap();
  await expect.poll(() => page.evaluate(() => history.length)).toBe(startLength + 1);
  await page.goBack();
  await expect(open).toBeVisible();
  await expect(page).toHaveURL(/mobile\.html$/);
});

test("mantém imagem, vídeo, áudio e PDF dentro das respectivas mensagens", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  const image = page.getByRole("img", { name: "foto.svg" });
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1280);

  for (const bubble of await page.getByTestId("media-bubble").all()) {
    const fits = await bubble.evaluate((element) => {
      const bubbleRect = element.getBoundingClientRect();
      const media = element.querySelector("img, video, audio, a")?.getBoundingClientRect();
      return !!media && media.left >= bubbleRect.left - 1 && media.right <= bubbleRect.right + 1;
    });
    expect(fits).toBe(true);
  }

  await page.getByRole("button", { name: "Abrir imagem: foto.svg" }).tap();
  await expect(page.getByRole("dialog").getByRole("img", { name: "foto.svg" })).toBeVisible();
});

test("Enter cria uma nova linha na mensagem e o botão envia a composição", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  const draft = page.getByRole("textbox", { name: "Mensagem", exact: true });
  await draft.fill("Linha 1");
  await draft.press("End");
  await draft.press("Enter");
  await draft.pressSequentially("Linha 2");
  await expect(draft).toHaveValue("Linha 1\nLinha 2");
  expect(await page.evaluate(() => window.mobileChatHarness.sentTexts)).toEqual([]);
  await page.getByRole("button", { name: "Enviar mensagem", exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.sentTexts)).toEqual(["Linha 1\nLinha 2"]);
});

test("abre o seletor de conversa interna em paisagem e permite buscar o usuário", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole("button", { name: "Iniciar conversa interna", exact: true }).tap();
  const search = page.getByRole("textbox", { name: "Buscar usuário por nome" });
  await expect(search).toBeInViewport({ ratio: 1 });
  await search.fill("Pessoa da equipe 25");
  await page.getByRole("button", { name: "Iniciar conversa", exact: true }).tap();
  expect(await page.evaluate(() => window.mobileChatHarness.selectedUsers)).toEqual([26]);
  await expect(page.getByRole("button", { name: "Enviar template", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Mensagem", exact: true })).toBeVisible();
});

test("mantém a legenda do anexo em edição até tocar no botão de envio", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  await page.getByLabel("Selecionar anexo").setInputFiles({
    name: "arquivo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("arquivo de teste"),
  });
  const preview = page.getByRole("region", { name: "Prévia do anexo" });
  const caption = preview.getByRole("textbox", { name: "Legenda do anexo" });
  await caption.fill("Linha 1");
  await caption.press("End");
  await caption.press("Enter");
  await caption.pressSequentially("Linha 2");
  await expect(caption).toHaveValue("Linha 1\nLinha 2");
  expect(await page.evaluate(() => window.mobileChatHarness.sentTexts)).toEqual([]);
  await preview.getByRole("button", { name: "Enviar anexo", exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.sentTexts)).toEqual(["Linha 1\nLinha 2"]);
});

test("mantém o resultado e a paginação de contatos acessíveis em paisagem", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const firstContact = dialog.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" });
  await firstContact.scrollIntoViewIfNeeded();
  await expect(firstContact).toBeInViewport({ ratio: 1 });
  await expect(firstContact).toHaveText("");
  await expect(firstContact).toHaveAttribute("data-action-tone", "success");
  const assignedContact = dialog.getByRole("listitem").filter({ hasText: "Contato em atendimento" });
  const assignment = assignedContact.getByTitle("Em atendimento com Ana Costa");
  await expect(assignment).toHaveText("Em atendimento com Ana C.");
  await expect(assignment).toHaveClass(/MuiChip-colorWarning/);
  const contactName = await assignedContact.getByText("Contato em atendimento").boundingBox();
  const status = await assignment.boundingBox();
  expect(status!.y).toBeGreaterThan(contactName!.y + contactName!.height);
  await expect(assignedContact.getByRole("button", { name: /Iniciar conversa com/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await expect(dialog.getByRole("button", { name: "Iniciar conversa com Contato de teste 2" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar início de conversa" }).tap();
  await expect(dialog).toHaveCount(0);
});

test("abertura direcionada consulta só o contato e mostra atendimento ativo sem iniciar outro", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?alvo=contato&em-andamento=1");
  await page.getByRole("button", { name: "Iniciar com alvo" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await expect(dialog.getByText("Em atendimento")).toBeVisible();
  await expect(dialog.getByText("Contato de teste 99")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Iniciar conversa com/ })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Transferir.*atendimento/ })).toHaveCount(0);
  await expect(dialog.getByRole("form", { name: "Busca de contatos" })).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.contactQueries)).toEqual([
    { id: 27, page: 1, perPage: 1, monitor: true },
  ]);
  expect(await page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([]);
});

test("abertura direcionada vincula o contato do cliente e aguarda clique para iniciar", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?alvo=cliente&perfil=admin&canal=livre");
  await page.getByRole("button", { name: "Iniciar com alvo" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await dialog.getByRole("button", { name: "Adicionar contato do WhatsApp" }).tap();
  await expect(dialog.getByRole("textbox", { name: "Número do WhatsApp" })).toHaveValue("(51) 99999-9999");
  await dialog.getByRole("button", { name: "Salvar", exact: true }).tap();
  const start = dialog.getByRole("button", { name: "Iniciar conversa com Cliente de teste" });
  await expect(start).toBeVisible();
  expect(await page.evaluate(() => window.mobileChatHarness.customerContactAdds)).toEqual([
    { customerId: 24, name: "Cliente de teste", phone: "51999999999", monitor: true },
  ]);
  expect(await page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([]);
  await start.tap();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([
    { contactId: 42, destination: { type: "self" }, openOnStart: false, monitor: true },
  ]);
  expect(await page.evaluate(() => window.mobileChatHarness.startedFromTarget)).toEqual([20]);
});

test("alinha os ícones de filtro e pesquisa em telas pequenas e grandes", async ({ page }) => {
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const form = dialog.getByRole("form", { name: "Busca de contatos" });
  const input = form.getByRole("textbox", { name: "Buscar contato" });
  const field = form.getByRole("combobox", { name: /^Filtrar por/ });
  const filters = form.getByRole("button", { name: "Filtros CRM", exact: true });
  const search = form.getByRole("button", { name: "Pesquisar", exact: true });
  const centerY = ({ y, height }: { y: number; height: number }) => y + height / 2;

  for (const viewport of [{ width: 320, height: 568 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    for (const button of [filters, search]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect(button).toHaveText("");
      await expect(button.locator("svg")).toHaveCount(1);
    }
    const [inputRect, fieldRect, filtersRect, searchRect] = await Promise.all(
      [input, field, filters, search].map((control) => control.boundingBox()),
    );
    expect(fieldRect!.x + fieldRect!.width).toBeLessThan(filtersRect!.x);
    expect(filtersRect!.x + filtersRect!.width).toBeLessThan(searchRect!.x);
    expect(Math.abs(centerY(fieldRect!) - centerY(filtersRect!))).toBeLessThan(2);
    expect(Math.abs(centerY(filtersRect!) - centerY(searchRect!))).toBeLessThan(2);
    if (viewport.width === 320) {
      expect(inputRect!.y + inputRect!.height).toBeLessThan(fieldRect!.y);
    } else {
      expect(Math.abs(centerY(inputRect!) - centerY(fieldRect!))).toBeLessThan(2);
    }
  }
});

test("abre os filtros sem pesquisar e aciona a busca pelo ícone ou com Enter", async ({ page }) => {
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const form = dialog.getByRole("form", { name: "Busca de contatos" });
  const input = form.getByRole("textbox", { name: "Buscar contato" });
  const filters = form.getByRole("button", { name: "Filtros CRM", exact: true });
  const search = form.getByRole("button", { name: "Pesquisar", exact: true });
  const readQueries = () => page.evaluate(() => window.mobileChatHarness.contactQueries);
  await expect.poll(async () => (await readQueries()).length).toBeGreaterThan(0);
  const initialQueries = await readQueries();

  await input.fill("ERP-TECLADO");
  await filters.focus();
  await filters.press("Enter");
  const filterDialog = page.getByRole("dialog", { name: "Filtros CRM", exact: true });
  await expect(filterDialog).toBeVisible();
  expect(await readQueries()).toEqual(initialQueries);
  await page.keyboard.press("Escape");
  await expect(filterDialog).toBeHidden();
  await expect(filters).toBeFocused();

  await input.press("Enter");
  await expect.poll(async () => (await readQueries()).at(-1)).toMatchObject({ customerErp: "ERP-TECLADO", page: 1 });
  await input.fill("ERP-ICONE");
  await search.tap();
  await expect.poll(async () => (await readQueries()).at(-1)).toMatchObject({ customerErp: "ERP-ICONE", page: 1 });
});

test("inicia por uma carteira compartilhada e mantém o destino ao enviar o template", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?destinos=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const destination = page.getByRole("combobox", { name: "Destino do atendimento" });
  await expect(destination).toHaveText("Para mim");
  await destination.tap();
  await expect(page.getByRole("option", { name: "Supervisão do setor" })).toHaveCount(0);
  await page.getByRole("option", { name: "Carteira · Comercial" }).tap();
  await page.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" }).tap();
  await expect(page.getByText(/Destino do atendimento · Carteira · Comercial/)).toBeVisible();
  await page.getByRole("combobox", { name: "Template" }).fill("Boas");
  await page.getByRole("option", { name: "Boas-vindas · pt_BR" }).tap();
  await page.getByRole("button", { name: "Enviar", exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([
    { contactId: 1, templateId: "welcome", destination: { type: "wallet", walletId: 11 } },
  ]);
});

test("permite ao supervisor iniciar na fila do setor", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&canal=livre");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  await page.getByRole("combobox", { name: "Destino do atendimento" }).tap();
  await page.getByRole("option", { name: "Supervisão do setor" }).tap();
  await page.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" }).tap();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([
    { contactId: 1, destination: { type: "supervision" } },
  ]);
});

test("indica um atendimento compartilhado já em andamento sem oferecer outro início", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?em-andamento=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const contact = page.getByRole("listitem").filter({ hasText: "Contato de teste 1" });
  await expect(contact.getByText("Em atendimento", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" })).toHaveCount(0);
});

test("exibe o cadastro vinculado e distingue dados indisponíveis de um contato avulso", async ({ page }) => {
  await page.route("**/api/whatsapp/contacts/start-chat-cards?*", (route) => {
    const empty = { customerId: null, owner: null, next: null, telephony: null, whatsapp: null };
    return route.fulfill({ json: { data: [
      { ...empty, contactId: 1, customerId: 24, status: "ok", agenda: "ok" },
      { ...empty, contactId: 2, status: "unavailable", agenda: "unavailable" },
      { ...empty, contactId: 3, status: "unlinked", agenda: "unlinked" },
    ] } });
  });
  await page.goto("/tests/chat-send/mobile.html?clientes-vinculados=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const card = (name: string) => dialog.getByRole("listitem").filter({
    has: page.getByRole("checkbox", { name: `Selecionar ${name}`, exact: true }),
  });

  const linked = card("Contato com cadastro");
  await expect(linked.getByText("Comércio de teste", { exact: false })).toBeVisible();
  await expect(linked.getByText("Sem agendamento", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Sem agendamento", { exact: true })).toHaveCount(1);
  await expect(linked.getByText("12.345.678/0001-90 · Código ERP ERP-24")).toBeVisible();
  const details = linked.getByRole("button", { name: "Detalhes do cliente de Contato com cadastro" });
  await expect(details).toBeVisible();
  await expect(details).toHaveAttribute("data-action-tone", "info");
  await expect(card("Contato com cadastro indisponível").getByText("Dados do cliente indisponíveis")).toBeVisible();
  await expect(card("Contato avulso").getByText("Sem cliente vinculado")).toBeVisible();
});

test("configura empresa e setor e restaura o card pessoal quando o setor volta a permitir", async ({ page }) => {
  const inherited = { model: null, allowPersonal: null };
  const company = { model: "compact", allowPersonal: true };
  const locked = { model: "agenda", allowPersonal: false };
  const management = (instance: typeof inherited | typeof company, sector: typeof inherited | typeof locked = inherited) => ({
    instance, sectors: [{ id: 1, name: "Comercial", ...sector }],
  });
  const personal = { model: "details", defaultModel: "compact", allowPersonal: true, preference: "details", management: management(company) };
  const snapshots = [
    { model: "team", defaultModel: "team", allowPersonal: false, preference: null, management: management(inherited) },
    { ...personal, model: "compact", preference: null },
    personal,
    { ...personal, model: "agenda", defaultModel: "agenda", allowPersonal: false, management: management(company, locked) },
    personal,
  ];
  const changes: unknown[] = [];
  const queries: Record<string, string>[] = [];
  await page.route("**/api/whatsapp/parameter-settings/start-chat-cards", (route) => {
    if (route.request().method() === "PATCH") changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { data: snapshots[changes.length] } });
  });
  await page.route("**/api/whatsapp/contacts/start-chat-cards?*", (route) => {
    const query = Object.fromEntries(new URL(route.request().url()).searchParams);
    queries.push(query);
    const next = { channel: "TELEFONIA", at: "2026-12-23T13:00:00Z", operator: "Ana Lima" };
    return route.fulfill({ json: { data: [{
      contactId: 1, customerId: 24, status: "ok", owner: "José Ramos", agenda: "ok", next, telephony: next, whatsapp: null,
      ...(query.model === "details" && { note: "Prefere contato pela manhã" }),
    }] } });
  });
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&clientes-vinculados=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const settings = page.getByRole("button", { name: "Configurar modelos de card" });
  const myModel = page.getByRole("button", { name: "Meu modelo", exact: true });
  const dialog = page.getByRole("dialog", { name: "Modelos de card" });
  const button = (name: string) => dialog.getByRole("button", { name, exact: true });
  const save = button("Salvar configuração dos cards");
  const allow = dialog.getByRole("checkbox", { name: "Permitir escolha individual" });
  const preview = dialog.getByRole("region", { name: "Prévia do card" });
  const choose = async (name: string, model: string) => {
    await button(name).tap();
    await expect(button(name)).toHaveAttribute("aria-pressed", "true");
    await expect(preview).toHaveAttribute("data-model", model);
  };
  const openSector = async () => {
    await settings.tap();
    await button("Escolher setor").tap();
    await page.getByRole("menuitem", { name: "Comercial", exact: true }).tap();
  };
  await expect(page.getByText("José Ramos")).toBeVisible();
  await settings.tap();
  await expect(preview).toHaveAttribute("data-model", "team");
  await expect(preview.getByText("José Ramos")).toHaveCount(0);
  await expect(save).toBeDisabled();
  await choose("Duas agendas", "channels");
  await choose("Resumo de compras", "purchases");
  await allow.tap();
  await button("Cancelar").tap();
  await expect(dialog).toBeHidden();
  expect(changes).toEqual([]);
  expect(queries).toEqual([{ ids: "1,2,3", model: "team" }]);

  await settings.tap();
  await expect(preview).toHaveAttribute("data-model", "team");
  await expect(allow).not.toBeChecked();
  await choose("Lista compacta", "compact");
  await allow.tap();
  await save.tap();
  await expect(myModel).toHaveText("Padrão · Lista compacta");
  await expect(page.getByText("José Ramos")).toBeVisible();
  await myModel.tap();
  await expect(preview).toHaveAttribute("data-model", "compact");
  await choose("Detalhes sob demanda", "details");
  expect(changes).toHaveLength(1);
  expect(queries).toHaveLength(2);
  await save.tap();
  await expect(myModel).toHaveText("Detalhes sob demanda");
  const details = page.getByRole("button", { name: "Ver detalhes", exact: true });
  await details.tap();
  await expect(page.getByText("Prefere contato pela manhã")).toBeVisible();
  await openSector();
  await expect(preview).toHaveAttribute("data-model", "compact");
  await expect(allow).toBeChecked();
  await choose("Agenda em destaque", "agenda");
  await allow.tap();
  await save.tap();
  await expect(page.getByText("Agendado para Ana Lima")).toBeVisible();
  await expect(myModel).toHaveCount(0);
  await openSector();
  await button("Herdar da empresa").tap();
  await button("Herdar permissão da empresa").tap();
  await expect(preview).toHaveAttribute("data-model", "compact");
  await expect(allow).toBeChecked();
  await save.tap();
  await expect(myModel).toHaveText("Detalhes sob demanda");
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await myModel.tap();
  await button("Usar padrão").tap();
  await expect(preview).toHaveAttribute("data-model", "compact");
  await button("Cancelar").tap();
  await expect(myModel).toHaveText("Detalhes sob demanda");
  expect(changes).toEqual([
    { scope: "INSTANCE", previous: inherited, value: company },
    { scope: "USER", previous: null, value: "details" },
    { scope: "SECTOR", sectorId: 1, previous: inherited, value: locked },
    { scope: "SECTOR", sectorId: 1, previous: locked, value: inherited },
  ]);
  expect(queries).toEqual(["team", "compact", "details", "agenda", "details"].map((model) => ({ ids: "1,2,3", model })));
});

test("edita um contato na busca e retorna à mesma página com a seleção preservada", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&editar-contato=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const search = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await search.getByRole("textbox", { name: "Buscar contato" }).fill("ERP-24");
  await search.getByRole("button", { name: "Pesquisar" }).tap();
  await search.getByRole("button", { name: "Próxima", exact: true }).tap();
  await search.getByRole("checkbox", { name: "Selecionar Contato de teste 2" }).check();
  await search.getByRole("button", { name: "Editar contato Contato de teste 2" }).tap();

  const editor = page.getByRole("dialog", { name: "Editar contato", exact: true });
  const name = editor.getByRole("textbox", { name: "Nome", exact: true });
  await expect(name).toHaveValue("Contato de teste 2");
  await expect(editor.getByRole("textbox", { name: "WhatsApp" })).toBeDisabled();
  await expect(editor.getByText("Cliente vinculado", { exact: true })).toBeVisible();
  await expect(editor.getByText("Comércio de teste", { exact: true })).toBeVisible();
  await expect(editor.getByRole("button", { name: "Novo cliente", exact: true })).toHaveCount(0);
  await name.fill("Alteração descartada");
  await editor.getByRole("button", { name: "Cancelar", exact: true }).tap();
  await expect(editor).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.contactUpdates)).toEqual([]);

  await search.getByRole("button", { name: "Editar contato Contato de teste 2" }).tap();
  await expect(name).toHaveValue("Contato de teste 2");
  const queriesBeforeSave = await page.evaluate(() => window.mobileChatHarness.contactQueries.length);
  await name.fill("  Contato atualizado  ");
  await editor.getByRole("button", { name: "Salvar", exact: true }).tap();
  await expect(editor).toHaveCount(0);
  await expect(search.getByRole("checkbox", { name: "Selecionar Contato atualizado" })).toBeChecked();
  await expect(search.getByText("Página 2 de 2")).toBeVisible();
  await expect(search.getByRole("textbox", { name: "Buscar contato" })).toHaveValue("ERP-24");
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.contactQueries.length)).toBeGreaterThan(queriesBeforeSave);
  const { contactDetails, contactUpdates, chatContactUpdates, contactQueries } = await page.evaluate(() => window.mobileChatHarness);
  expect(contactDetails).toEqual([2, 2]);
  expect(contactUpdates).toEqual([{ contactId: 2, name: "Contato atualizado" }]);
  expect(chatContactUpdates).toEqual([{ contactId: 2, name: "Contato atualizado" }]);
  expect(contactQueries.at(-1)).toMatchObject({ page: 2, customerErp: "ERP-24" });
});

test("oculta a edição quando o cadastro de contatos está indisponível para a sessão", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&editar-contato=1&bloquear-cadastro-contatos=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await expect(dialog.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Editar contato/ })).toHaveCount(0);
});

test("mantém o formulário de contato aberto quando o salvamento falha e permite repetir", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&editar-contato=1&falhar-edicao-contato=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const search = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await search.getByRole("button", { name: "Editar contato Contato de teste 1" }).tap();

  const editor = page.getByRole("dialog", { name: "Editar contato", exact: true });
  const name = editor.getByRole("textbox", { name: "Nome", exact: true });
  const save = editor.getByRole("button", { name: "Salvar", exact: true });
  await name.fill("Contato atualizado");
  await save.tap();
  await expect(editor.getByRole("alert")).toBeVisible();
  await expect(name).toHaveValue("Contato atualizado");
  expect(await page.evaluate(() => window.mobileChatHarness.chatContactUpdates)).toEqual([]);
  await save.tap();
  await expect(editor).toHaveCount(0);
  await expect(search.getByRole("button", { name: "Editar contato Contato atualizado" })).toBeVisible();
});

test("continua editando o contato da conversa aberta", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&editar-contato-conversa=1");
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  await page.getByRole("button", { name: "Editar contato da conversa" }).tap();
  const editor = page.getByRole("dialog", { name: "Editar contato", exact: true });
  await editor.getByRole("textbox", { name: "Nome", exact: true }).fill("Contato da conversa atualizado");
  await editor.getByRole("button", { name: "Salvar", exact: true }).tap();
  await expect(editor).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.contactDetails)).toEqual([]);
  expect(await page.evaluate(() => window.mobileChatHarness.chatContactUpdates)).toEqual([
    { contactId: 101, name: "Contato da conversa atualizado" },
  ]);
});

test("busca e cadastra cliente na edição da conversa sem perder o contato", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&editar-contato-conversa=1&contato-avulso=1");
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  await page.getByRole("button", { name: "Editar contato da conversa" }).tap();
  const editor = page.getByRole("dialog", { name: "Editar contato", exact: true });
  const contactName = editor.getByRole("textbox", { name: "Nome", exact: true });
  await contactName.fill("Rascunho de atendimento");
  await editor.getByRole("combobox", { name: "Buscar por" }).tap();
  await page.getByRole("option", { name: "Fantasia", exact: true }).tap();
  const search = editor.getByRole("searchbox", { name: "Buscar cliente por Fantasia" });
  await search.fill("Loja da conversa");
  await editor.getByRole("button", { name: /Comércio de teste/ }).tap();
  await expect(editor.getByText("Comércio de teste", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Alterar", exact: true }).tap();
  await expect(search).toHaveValue("Loja da conversa");

  await editor.getByRole("button", { name: "Novo cliente", exact: true }).tap();
  const registration = page.getByRole("dialog", { name: "Novo cliente", exact: true });
  await expect(registration.getByRole("textbox", { name: /Telefone com DDD/ })).toHaveValue("(47) 3331-4300");
  await registration.getByRole("button", { name: "Voltar", exact: true }).tap();
  await expect(contactName).toHaveValue("Rascunho de atendimento");
  await expect(search).toHaveValue("Loja da conversa");
  await editor.getByRole("button", { name: "Novo cliente", exact: true }).tap();
  await expect(registration.getByRole("textbox", { name: /Telefone com DDD/ })).toHaveValue("(47) 3331-4300");
  await registration.getByRole("textbox", { name: "Razão social ou nome" }).fill("Horizonte Atendimento Ltda.");
  await registration.getByRole("button", { name: "Cadastrar e selecionar" }).tap();
  await expect(editor.getByText("Horizonte Atendimento Ltda.", { exact: true })).toBeVisible();
  await expect(contactName).toHaveValue("Rascunho de atendimento");
  await expect(editor.getByRole("textbox", { name: "WhatsApp" })).toHaveValue("554733314300");
  expect(await page.evaluate(() => window.mobileChatHarness.contactUpdates)).toEqual([]);
  await editor.getByRole("button", { name: "Salvar", exact: true }).tap();
  await expect(editor).toHaveCount(0);

  const { customerQueries, customerCreations, contactUpdates, chatContactUpdates } =
    await page.evaluate(() => window.mobileChatHarness);
  expect(customerQueries).toContainEqual({ term: "Loja da conversa", field: "FANTASIA" });
  expect(customerCreations).toEqual([{
    RAZAO: "Horizonte Atendimento Ltda.", ATIVO: "SIM", AREA1: 47, FONE1: "33314300",
  }]);
  expect(contactUpdates).toEqual([{ contactId: 101, name: "Rascunho de atendimento", customerId: 25 }]);
  expect(chatContactUpdates).toEqual(contactUpdates);
});

test("transfere diretamente para o destino escolhido quando o motivo está desativado", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?destinos=1&transferir=1&perfil=admin&motivo=disabled");
  const open = page.getByRole("button", { name: "Nova conversa com cliente" });
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const destination = dialog.getByRole("combobox", { name: "Destino do atendimento" });
  const transfer = (name: string) => dialog.getByRole("button", { name: `Transferir para ${name} o atendimento de Contato em atendimento` });

  await open.tap();
  await expect(transfer("mim")).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: /Motivo da transferência/ })).toHaveCount(0);
  await expect(transfer("mim")).toHaveText("");
  await destination.tap();
  await page.getByRole("option", { name: "Carteira · Comercial" }).tap();
  await transfer("a carteira Comercial").tap();
  await expect(dialog).toHaveCount(0);

  await open.tap();
  await destination.tap();
  await page.getByRole("option", { name: "Supervisão do setor" }).tap();
  await transfer("a supervisão do setor").tap();
  await expect(dialog).toHaveCount(0);

  await open.tap();
  await transfer("mim").tap();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([
    { chatId: 30, target: { walletId: 11 } },
    { chatId: 30, target: -1 },
    { chatId: 30, target: 1 },
  ]);
});

test("exibe o motivo opcional só após o clique e permite confirmar em branco", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?transferir=1&motivo=optional");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const transfer = page.getByRole("button", { name: "Transferir para mim o atendimento de Contato em atendimento" });
  const reason = page.getByRole("textbox", { name: /Motivo da transferência/ });
  await expect(transfer).toBeVisible();
  await expect(reason).toHaveCount(0);
  await transfer.tap();
  const review = page.getByRole("dialog", { name: "Transferir atendimento", exact: true });
  await expect(review.getByText("Transferir de Ana Costa")).toBeVisible();
  await expect(review.getByText("Opcional")).toBeVisible();
  await expect(reason).toBeFocused();
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([]);
  const confirm = review.getByRole("button", { name: "Confirmar transferência" });
  await expect(confirm).toHaveText("");
  await confirm.tap();
  await expect(review).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([{ chatId: 30, target: 1 }]);
});

test("cancela e reabre sem reaproveitar o motivo, exige texto e mantém destino e seleção", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?destinos=1&transferir=1&motivo=required");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  const selection = dialog.getByRole("checkbox", { name: "Selecionar Contato de teste 1" });
  await selection.check();
  const destination = dialog.getByRole("combobox", { name: "Destino do atendimento" });
  await destination.tap();
  await page.getByRole("option", { name: "Carteira · Comercial" }).tap();
  const transfer = dialog.getByRole("button", { name: /Transferir para a carteira Comercial o atendimento/ });
  const review = page.getByRole("dialog", { name: "Transferir atendimento", exact: true });
  const reason = review.getByRole("textbox", { name: /Motivo da transferência/ });
  const confirm = review.getByRole("button", { name: "Confirmar transferência" });
  await transfer.tap();
  await expect(review.getByText("Destino · Carteira · Comercial")).toBeVisible();
  await expect(reason).toHaveAttribute("maxlength", "255");
  await expect(confirm).toBeDisabled();
  await reason.fill("   ");
  await expect(confirm).toBeDisabled();
  await reason.fill("Descartar esta anotação");
  await expect(confirm).toBeEnabled();
  await review.getByRole("button", { name: "Voltar à busca" }).tap();
  await expect(selection).toBeChecked();
  await expect(destination).toHaveText("Carteira · Comercial");
  await transfer.tap();
  await expect(reason).toHaveValue("");
  await reason.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([]);
  await transfer.tap();
  await reason.fill("  Cliente solicitou o comercial.  ");
  await confirm.tap();
  await expect(review).toHaveCount(0);
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([
    { chatId: 30, target: { walletId: 11 }, reason: "Cliente solicitou o comercial." },
  ]);
});

test("não pede motivo ao iniciar uma seleção sem transferências", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?transferir=1&motivo=required&canal=livre");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  await page.getByRole("checkbox", { name: "Selecionar Contato de teste 1" }).check();
  await page.getByRole("button", { name: "Iniciar selecionados" }).tap();
  await expect(page.getByText("1 iniciado · 0 transferidos")).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Motivo da transferência/ })).toHaveCount(0);
  const { chatStarts, transfers } = await page.evaluate(() => window.mobileChatHarness);
  expect(chatStarts).toEqual([{ contactId: 1, destination: { type: "self" }, openOnStart: false }]);
  expect(transfers).toEqual([]);
});

test("aplica o motivo único somente às transferências do lote misto de duas páginas", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?transferir=1&motivo=required&canal=livre&duas-transferencias=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await dialog.getByRole("checkbox", { name: "Selecionar todos os contatos disponíveis nesta página" }).check();
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await dialog.getByRole("checkbox", { name: "Selecionar Outro atendimento" }).check();
  await expect(dialog.getByText("3 selecionados · 1 para iniciar · 2 para transferir")).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: /Motivo da transferência/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Iniciar e transferir selecionados" }).tap();
  const review = page.getByRole("dialog", { name: "Iniciar e transferir selecionados" });
  await expect(review.getByRole("listitem")).toHaveCount(3);
  await expect(review.getByText(/O mesmo motivo vale para as 2 transferências/)).toBeVisible();
  const reason = review.getByRole("textbox", { name: /Motivo da transferência/ });
  await expect(reason).toHaveCount(1);
  const confirm = review.getByRole("button", { name: "Confirmar ações selecionadas" });
  await expect(confirm).toBeDisabled();
  await reason.fill("Encerramento do turno");
  expect(await page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([]);
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([]);
  await confirm.tap();
  await expect(dialog.getByText("1 iniciado · 2 transferidos")).toBeVisible();
  const { chatStarts, transfers } = await page.evaluate(() => window.mobileChatHarness);
  expect(chatStarts).toEqual([{ contactId: 1, destination: { type: "self" }, openOnStart: false }]);
  expect(transfers).toEqual([
    { chatId: 30, target: 1, reason: "Encerramento do turno" },
    { chatId: 40, target: 1, reason: "Encerramento do turno" },
  ]);
});

test("mantém seleção entre páginas e informa sucesso parcial ao iniciar e transferir em lote", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?destinos=1&transferir=1&canal=livre&falhar-lote=1");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await dialog.getByRole("checkbox", { name: "Selecionar Contato de teste 1" }).check();
  await dialog.getByRole("checkbox", { name: "Selecionar Contato em atendimento" }).check();
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await dialog.getByRole("checkbox", { name: "Selecionar Contato de teste 2" }).check();
  await expect(dialog.getByText("3 selecionados · 2 para iniciar · 1 para transferir")).toBeVisible();
  await dialog.getByRole("combobox", { name: "Destino do atendimento" }).tap();
  await page.getByRole("option", { name: "Carteira · Comercial" }).tap();
  await dialog.getByRole("button", { name: "Iniciar e transferir selecionados" }).tap();

  await expect(dialog.getByText("1 iniciado · 1 transferido")).toBeVisible();
  await expect(dialog.getByText("Contato de teste 2 — Falha simulada ao iniciar.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Iniciar e transferir selecionados" })).toHaveCount(0);
  const { chatStarts, transfers } = await page.evaluate(() => window.mobileChatHarness);
  expect(chatStarts).toEqual([
    { contactId: 1, destination: { type: "wallet", walletId: 11 }, openOnStart: false },
    { contactId: 2, destination: { type: "wallet", walletId: 11 }, openOnStart: false },
  ]);
  expect(transfers).toEqual([{ chatId: 30, target: { walletId: 11 } }]);
});

test("pede o motivo antes do template e conserva as variáveis de cada novo contato", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?transferir=1&motivo=optional");
  await page.getByRole("button", { name: "Nova conversa com cliente" }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await dialog.getByRole("checkbox", { name: "Selecionar Contato de teste 1" }).check();
  await dialog.getByRole("checkbox", { name: "Selecionar Contato em atendimento" }).check();
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await dialog.getByRole("checkbox", { name: "Selecionar Contato de teste 2" }).check();
  const batch = dialog.getByRole("button", { name: "Iniciar e transferir selecionados" });
  const reason = page.getByRole("textbox", { name: /Motivo da transferência/ });
  const next = page.getByRole("button", { name: "Continuar para o template" });
  await batch.tap();
  await reason.fill("Descartar");
  await next.tap();
  await page.getByRole("button", { name: "Cancelar", exact: true }).tap();
  await expect(dialog.getByText("3 selecionados · 2 para iniciar · 1 para transferir")).toBeVisible();
  await batch.tap();
  await expect(reason).toHaveValue("");
  await reason.fill("Passagem do turno");
  await next.tap();
  await expect(page.getByText(/O template será enviado para 2 contatos/)).toBeVisible();
  await expect(page.getByText("1 atendimento em andamento também será transferido.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.mobileChatHarness.chatStarts)).toEqual([]);
  expect(await page.evaluate(() => window.mobileChatHarness.transfers)).toEqual([]);
  await page.getByRole("combobox", { name: "Template" }).fill("Saudação");
  await page.getByRole("option", { name: "Saudação individual · pt_BR" }).tap();
  await expect(page.getByText("Prévia para Contato de teste 1")).toBeVisible();
  await page.getByRole("button", { name: "Enviar", exact: true }).tap();

  await expect(dialog.getByText("2 iniciados · 1 transferido")).toBeVisible();
  const { chatStarts, transfers } = await page.evaluate(() => window.mobileChatHarness);
  expect(chatStarts).toEqual([
    { contactId: 1, destination: { type: "self" }, templateId: "personal", bodyValues: ["Contato de teste 1"], openOnStart: false },
    { contactId: 2, destination: { type: "self" }, templateId: "personal", bodyValues: ["Contato de teste 2"], openOnStart: false },
  ]);
  expect(transfers).toEqual([{ chatId: 30, target: 1, reason: "Passagem do turno" }]);
});

test("abre o seletor de reações sem deslocar a interface horizontalmente", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  await page.getByRole("button", { name: "Reagir à mensagem" }).tap();
  const dialog = page.getByRole("dialog", { name: "Escolher reação" });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test("combina Meus fidelizados com uma etapa de venda, mantém a busca e volta à primeira página", async ({ page }) => {
  await page.goto("/tests/chat-send/mobile.html?perfil=admin");
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Iniciar Conversa" });
  await dialog.getByRole("textbox", { name: "Buscar contato" }).fill("ERP-24");
  await dialog.getByRole("button", { name: "Pesquisar" }).tap();
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await dialog.getByRole("button", { name: "Meus fidelizados" }).tap();
  await dialog.getByRole("button", { name: "Na recompra" }).tap();
  const lastRequest = () => page.evaluate(() => window.mobileChatHarness.contactQueries.at(-1));
  await expect.poll(lastRequest).toMatchObject({ mineOnly: true, salesStage: "repurchase", customerErp: "ERP-24", page: 1 });
  await dialog.getByRole("button", { name: "Primeira venda" }).tap();
  await expect(dialog.getByRole("button", { name: "Na recompra" })).toHaveAttribute("aria-pressed", "false");
  await expect.poll(lastRequest).toMatchObject({ mineOnly: true, salesStage: "first_purchase", customerErp: "ERP-24" });
  await dialog.getByRole("button", { name: "Limpar filtros rápidos" }).tap();
  await expect.poll(lastRequest).toEqual({ page: 1, perPage: 10, customerErp: "ERP-24" });
});

test("esconde etapas de compra sem permissão e permite repetir uma busca indisponível", async ({ page }) => {
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Meus fidelizados" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Na recompra" })).toHaveCount(0);
  await page.goto("/tests/chat-send/mobile.html?perfil=admin&falhar-recompra=1");
  await page.getByRole("button", { name: "Nova conversa com cliente", exact: true }).tap();
  await page.getByRole("button", { name: "Na recompra" }).tap();
  await expect(page.getByText("Não foi possível buscar os contatos.")).toBeVisible();
  await page.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(page.getByRole("button", { name: "Iniciar conversa com Contato de teste 1" })).toBeVisible();
});
