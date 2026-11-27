import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";
import type {} from "./harness";

const artifacts = resolve(
  process.env.ATTENDANCE_UI_ARTIFACTS_DIR || "test-results/attendance-ui-artifacts",
);
const rows = (page: Page) => page.getByTestId("chat-menu-item");
const draft = (page: Page) => page.getByRole("textbox", { name: "Mensagem", exact: true });
async function open(page: Page, width = 1440, height = 900, fixture = "") {
  await page.setViewportSize({ width, height });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return (url.hostname === "127.0.0.1" &&
      url.port === "4210" &&
      !url.pathname.startsWith("/api/")) ||
      ["blob:", "data:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  await page.goto(`/tests/attendance-ui/index.html${fixture}`);
  await expect(page.getByRole("heading", { name: "Conversas", exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  return errors;
}
async function openConversation(page: Page, name: string) {
  await page.getByRole("button", { name: "Abrir conversa com " + name, exact: true })
    .click({ position: { x: 24, y: 24 } });
}
async function selectAna(page: Page) {
  await openConversation(page, "Ana Souza");
  await expect(draft(page)).toBeVisible();
}
async function selectIntegratedAttendance(page: Page) {
  await page.getByRole("button", { name: "Opções de visualização", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Integrado", exact: true }).click();
}
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("dialog").getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function noOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
}

for (const role of ["admin", "enabled", "disabled"] as const) {
  test(`conversation recording stays on the linked call in integrated view (${role})`, async ({ page }) => {
    const recording = "1d6fb52c-2853-8490-8d8b-c1f47a97743c";
    const requests: string[] = [];
    const fixture = role === "admin" ? "?integrated-fixture" : `?integrated-fixture&recording-role=${role}`;
    await open(page, role === "enabled" ? 390 : 1440, 900, fixture);
    await page.route("**/api/telephony/recordings/conversation/**", async route => {
      const url = new URL(route.request().url());
      const headers = { "access-control-allow-origin": "http://127.0.0.1:4210", "access-control-allow-headers": "authorization, x-crm-instance" };
      if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers }); return; }
      requests.push(url.pathname);
      expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
      if (url.pathname.endsWith(`/420/${recording}`)) {
        const wav = Buffer.alloc(128044);
        wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4);
        wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
        wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
        wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
        wav.write("data", 36); wav.writeUInt32LE(wav.length - 44, 40);
        await route.fulfill({ body: wav, contentType: "audio/wav", headers });
      } else {
        expect(url.pathname).toMatch(/\/conversation\/1$/);
        expect(url.searchParams.get("historyIds")).toBe("420");
        await route.fulfill({ json: [{ id: recording, historyId: 420, direction: "incoming", answeredAt: "2026-10-19T12:00:01Z" }], headers });
      }
    });
    await selectAna(page);
    const action = page.getByRole("button", { name: "Escutar ligação", exact: true });
    await expect(action).toHaveCount(0);
    expect(requests).toEqual([]);
    if (role === "enabled") await page.getByRole("button", { name: "Voltar para conversas" }).click();
    await selectIntegratedAttendance(page);
    if (role === "enabled") await selectAna(page);
    const label = page.locator(".attendance-history-call").filter({ hasText: "Contato realizado" });
    await expect(label).toBeVisible();
    if (role === "disabled") {
      await expect(action).toHaveCount(0);
      expect(requests).toEqual([]);
      return;
    }
    await expect(label.getByRole("button", { name: "Escutar ligação" })).toBeVisible();
    const audio = label.locator("audio");
    const seek = label.getByRole("slider", { name: "Progresso da ligação" });
    await expect(seek).toBeVisible();
    await expect(seek).toBeDisabled();
    await expect(audio).not.toHaveAttribute("src", /.+/);
    expect(requests.filter(path => path.endsWith(recording))).toHaveLength(0);
    await action.click();
    await expect(audio).toHaveAttribute("src", /^blob:/);
    await expect(seek).toBeEnabled();
    await expect(label.getByText(/\/ 0:08$/)).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Gravações da ligação" })).toHaveCount(0);
    await label.getByRole("button", { name: "Pausar ligação" }).click();
    await expect.poll(() => audio.evaluate(element => (element as HTMLAudioElement).paused)).toBe(true);
    await seek.press("End");
    await expect(seek).toHaveAttribute("aria-valuetext", "0:08");
    await seek.press("Home");
    await expect(seek).toHaveAttribute("aria-valuetext", "0:00");
    await action.click();
    await expect(label.getByRole("button", { name: "Pausar ligação" })).toBeVisible();
    expect(requests.filter(path => path.endsWith(recording))).toHaveLength(1);
    await noOverflow(page);
  });
}

test("attendance columns redistribute space and remember pointer and keyboard adjustments", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?integrated-fixture");
  const area = page.getByRole("region", { name: "Área de atendimento", exact: true });
  const navigation = page.locator("#attendance-navigation");
  const chat = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  const details = page.getByRole("complementary", { name: "Dados do atendimento", exact: true });
  const navigationDivider = page.getByRole("separator", { name: "Redimensionar navegação", exact: true });
  const detailsDivider = page.getByRole("separator", { name: "Redimensionar ligação e cliente", exact: true });

  await selectIntegratedAttendance(page);
  await selectAna(page);
  await expect(detailsDivider).toBeVisible();
  const defaults = await area.evaluate((element) => {
    const style = getComputedStyle(element);
    const workspace = element.querySelector(".attendance-workspace")!;
    const width = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const navigation = Math.min(312, Math.max(278, width * 0.23));
    const details = 258;
    const conversation = width - navigation - details -
      parseFloat(style.columnGap) - parseFloat(getComputedStyle(workspace).columnGap);
    return { navigation, conversation, details };
  });
  const leftBefore = (await navigation.boundingBox())!.width;
  const rightBefore = (await details.boundingBox())!.width;
  expect(leftBefore).toBeCloseTo(defaults.navigation + defaults.conversation * 0.15, 0);
  expect(rightBefore).toBeCloseTo(defaults.details + defaults.conversation * 0.15, 0);
  expect((await chat.boundingBox())!.width).toBeCloseTo(defaults.conversation * 0.7, 0);

  const handle = (await navigationDivider.boundingBox())!;
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 5 });
  await expect.poll(async () => (await navigation.boundingBox())!.width).toBeCloseTo(leftBefore + 30, 0);
  await page.mouse.up();
  await detailsDivider.press("ArrowLeft");
  await expect.poll(async () => (await details.boundingBox())!.width).toBeCloseTo(rightBefore + 16, 0);
  await noOverflow(page);

  await page.reload();
  await selectAna(page);
  await expect.poll(async () => (await navigation.boundingBox())!.width).toBeCloseTo(leftBefore + 30, 0);
  await expect.poll(async () => (await details.boundingBox())!.width).toBeCloseTo(rightBefore + 16, 0);
  await detailsDivider.press("End");
  await expect.poll(async () => (await chat.boundingBox())!.width).toBeCloseTo(300, 0);
  await noOverflow(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(navigationDivider).toBeHidden();
  await expect(detailsDivider).toBeHidden();
  await expect(draft(page)).toBeInViewport();
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("transfer and finish use accessible icons in the conversation header", async ({ page }) => {
  await open(page);
  await selectAna(page);

  const conversation = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  for (const label of ["Transferir conversa", "Finalizar conversa"]) {
    const button = conversation.getByRole("button", { name: `${label}: Ana Souza`, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveText("");
    await expect(button.locator("svg")).toBeVisible();
    await button.hover();
    await expect(page.getByRole("tooltip", { name: label, exact: true })).toBeVisible();
    await button.press("Enter");
    const dialog = page.getByRole("dialog", { name: label, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await conversation.getByRole("button", { name: "Ações da conversa com Ana Souza" }).click();
  const menu = page.getByRole("menu", { name: "Ações da conversa" });
  await expect(menu.getByRole("menuitem", { name: "Transferir conversa" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Finalizar conversa" })).toBeVisible();
});

test("view options keep the call and WhatsApp draft while switching layouts on desktop and mobile", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?integrated-fixture");
  const area = page.getByRole("region", { name: "Área de atendimento", exact: true });
  const controls = page.getByRole("region", { name: "Telefone web", exact: true });
  const queueOptions = page.getByRole("button", { name: "Opções de visualização", exact: true });
  const layoutMenu = page.getByRole("menu", { name: "Visualização do atendimento", exact: true });
  const chatOptions = page.getByRole("button", { name: "Ações da conversa com Ana Souza", exact: true });
  const chatMenu = page.getByRole("menu", { name: "Ações da conversa", exact: true });
  const draftText = "Mensagem durante a chamada";

  await expect(area).toHaveAttribute("data-attendance-view", "classic");
  await expect(page.getByRole("combobox", { name: "Visualização do atendimento" })).toHaveCount(0);
  await queueOptions.focus();
  await page.keyboard.press("Enter");
  await expect(layoutMenu.getByRole("menuitemradio", { name: "Clássico" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(layoutMenu).toBeHidden();
  await expect(queueOptions).toBeFocused();

  await selectAna(page);
  await draft(page).fill(draftText);

  await queueOptions.click();
  await layoutMenu.getByRole("menuitemradio", { name: "Integrado" }).click();
  await expect(area).toHaveAttribute("data-attendance-view", "integrated");
  await expect(page.getByRole("region", { name: "Ficha do cliente", exact: true })).toContainText("Ana Souza");
  await expect(page.getByText("Contato realizado · 1min 1s")).toBeVisible();
  const history = page.getByRole("group", { name: "Canal do histórico" });
  await history.getByRole("button", { name: "Ligações" }).click();
  await expect(page.getByText("Olá! Preciso acompanhar meu atendimento.")).toHaveCount(0);
  await history.getByRole("button", { name: "Tudo" }).click();
  await expect(page.getByText("Olá! Preciso acompanhar meu atendimento.")).toBeVisible();

  const queue = page.getByRole("group", { name: "Canal da fila" });
  const conversations = queue.getByRole("button", { name: "Conversas" });
  await conversations.click();
  await expect(conversations).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Abrir próxima ligação: Ana da fila" })).toBeHidden();
  const telephony = queue.getByRole("button", { name: "Telefonia" });
  await telephony.click();
  await expect(telephony).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page).first()).toBeHidden();
  await expect(queueOptions).toBeVisible();
  await page.getByRole("button", { name: "Abrir próxima ligação: Ana da fila" }).click();
  const appointment = page.getByRole("complementary", { name: "Dados do atendimento" });
  await expect(appointment).toContainText("Retorno de pós-venda");
  await expect(draft(page)).toHaveValue(draftText);

  const phoneQueue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await phoneQueue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(phoneQueue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  await appointment.getByRole("button", { name: /Iniciar liga/ }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
  await page.evaluate(() => window.phoneHarness.session?.emit("confirmed"));
  await expect(page.getByRole("region", { name: "Conversa com Ana Souza", exact: true })
    .getByRole("region", { name: "Telefone web", exact: true })).toBeVisible();
  await controls.getByRole("button", { name: "Opções da ligação", exact: true }).click();
  await page.getByText("Localizar conversa de WhatsApp", { exact: true }).click();
  const contacts = page.getByRole("group", { name: "Contatos encontrados" });
  await expect(contacts.getByRole("button")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(draft(page)).toHaveValue(draftText);
  await controls.getByRole("button", { name: "Colocar em espera" }).click();
  await expect(controls.getByRole("button", { name: "Retomar ligação" })).toBeVisible();
  await controls.getByRole("button", { name: "Retomar ligação" }).click();

  await appointment.getByRole("button", { name: "Fechar atendimento telefônico" }).click();
  await queueOptions.click();
  await expect(layoutMenu.getByRole("menuitemradio", { name: "Integrado" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await layoutMenu.getByRole("menuitemradio", { name: "Clássico" }).click();
  await expect(area).toHaveAttribute("data-attendance-view", "classic");
  await expect(controls.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
  await expect(draft(page)).toHaveValue(draftText);
  await queueOptions.click();
  await layoutMenu.getByRole("menuitemradio", { name: "Integrado" }).click();
  await expect(area).toHaveAttribute("data-attendance-view", "integrated");
  await expect(controls.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(queueOptions).toBeHidden();
  await expect(page.getByRole("region", { name: "Ficha do cliente", exact: true })).toHaveCount(0);
  await expect(draft(page)).toBeInViewport();
  await chatOptions.click();
  await expect(chatMenu.getByRole("menuitemradio", { name: "Integrado" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await chatMenu.getByRole("menuitemradio", { name: "Clássico" }).click();
  await expect(area).toHaveAttribute("data-attendance-view", "classic");
  await expect(controls.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
  await expect(draft(page)).toHaveValue(draftText);
  await chatOptions.click();
  await chatMenu.getByRole("menuitemradio", { name: "Integrado" }).click();
  await expect(area).toHaveAttribute("data-attendance-view", "integrated");
  await expect(controls.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
  await expect(draft(page)).toHaveValue(draftText);
  expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
  await noOverflow(page);

  await controls.getByRole("button", { name: "Desligar", exact: true }).click();
  await page.reload();
  await expect(area).toHaveAttribute("data-attendance-view", "integrated");
  await queueOptions.click();
  await expect(layoutMenu.getByRole("menuitemradio", { name: "Integrado" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  expect(errors).toEqual([]);
});

test("integrated attendance shows one customer with the linked WhatsApp and callback context", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?exclusive-attendance");
  const details = page.getByRole("complementary", { name: "Dados do atendimento", exact: true });
  const phone = details.getByRole("region", { name: "Atendimento telefônico", exact: true });
  const ana = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  const paula = page.getByRole("region", { name: "Conversa com Paula Ferreira", exact: true });
  const bruno = page.getByRole("region", { name: "Conversa com Bruno Lima", exact: true });

  await selectIntegratedAttendance(page);
  await selectAna(page);
  await expect(details.getByText("Ligação agendada", { exact: true })).toBeVisible();
  await expect(details).toContainText(/19\/10\/2099/);

  await page.getByRole("button", { name: "Abrir próxima ligação: Paula da fila", exact: true }).click();
  await expect(phone).toContainText("Retorno da central de pedidos");
  await expect(ana).toBeHidden();
  await expect(draft(page)).toBeHidden();
  await expect(page.getByText("Nenhuma conversa de WhatsApp iniciada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Selecionar contato", exact: true }).click();
  await page.getByRole("button", { name: /Paula Ferreira/ }).click();

  await expect(paula.getByText("Mensagem anterior do contato do atendimento telefônico.")).toBeVisible();
  await expect(draft(page)).toBeVisible();
  await expect(phone).toContainText("Retorno da central de pedidos");
  await expect(phone.getByRole("button", { name: "Iniciar ligação", exact: true })).toBeVisible();
  await expect(details).toHaveCount(1);

  await openConversation(page, "Bruno Lima");
  await expect(bruno).toBeVisible();
  await expect(paula).toBeHidden();
  await expect(phone).toBeHidden();
  await expect(details.getByRole("button", { name: "Iniciar ligação", exact: true })).toBeHidden();
  await expect(details.getByRole("button", { name: "Finalizar atendimento", exact: true })).toBeHidden();
  await expect(details.getByText("Sem agendamento", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Agendar retorno", exact: true }).click();
  const schedule = page.getByRole("dialog", { name: "Agendar retorno", exact: true });
  const callbackDate = "2099-10-20T14:30";
  await schedule.getByLabel(/^Data e hora/).fill(callbackDate);
  await schedule.getByRole("button", { name: "Agendar", exact: true }).click();
  await expect(schedule).toBeHidden();
  const expectedDate = await page.evaluate((date) => new Date(date).toISOString(), callbackDate);
  expect(await page.evaluate(() => window.attendanceFixture.state.scheduleRequests)).toEqual([
    { chatId: 2, contactId: 102, date: expectedDate },
  ]);
  expect(errors).toEqual([]);
});

test("an asynchronous WhatsApp creation cannot reopen a previous phone attendance", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?exclusive-attendance&defer-phone-chat");
  const details = page.getByRole("complementary", { name: "Dados do atendimento", exact: true });
  const phone = details.getByRole("region", { name: "Atendimento telefônico", exact: true });
  const bruno = page.getByRole("region", { name: "Conversa com Bruno Lima", exact: true });

  await selectIntegratedAttendance(page);
  await page.getByRole("button", { name: "Abrir próxima ligação: Paula da fila", exact: true }).click();
  await page.getByRole("button", { name: "Selecionar contato", exact: true }).click();
  const contact = page.getByRole("button", { name: /Paula Ferreira/ });
  await contact.click();
  await expect(contact).toBeDisabled();

  await openConversation(page, "Bruno Lima");
  await expect(bruno).toBeVisible();
  await expect(phone).toBeHidden();
  await page.evaluate(() => window.attendanceFixture.resolvePhoneChat());
  await expect(rows(page).filter({ hasText: "Paula Ferreira" })).toBeVisible();
  await expect(bruno).toBeVisible();
  await expect(phone).toBeHidden();
  expect(errors).toEqual([]);
});

test("the mobile phone workspace offers contact selection and returns to the queue", async ({ page }) => {
  const errors = await open(page, 320, 844, "?exclusive-attendance");
  await selectIntegratedAttendance(page);
  await page.getByRole("button", { name: "Abrir próxima ligação: Paula da fila", exact: true }).click();
  const whatsapp = page.getByRole("region", { name: "Conversa do WhatsApp", exact: true });
  await expect(whatsapp.getByRole("heading", { name: "Nenhuma conversa de WhatsApp iniciada" })).toBeInViewport();
  await whatsapp.getByRole("button", { name: "Selecionar contato", exact: true }).click();
  const contact = whatsapp.getByRole("button", { name: /Paula Ferreira/ });
  await expect(contact).toBeInViewport();
  await noOverflow(page);
  await contact.click();

  const conversation = page.getByRole("region", { name: "Conversa com Paula Ferreira", exact: true });
  await expect(conversation).toBeVisible();
  await expect(draft(page)).toBeInViewport();
  await conversation.getByRole("button", { name: "Voltar para conversas", exact: true }).click();
  await expect(rows(page).filter({ hasText: "Paula Ferreira" })).toBeVisible();
  await expect(conversation).toBeHidden();
  await expect(whatsapp).toBeHidden();
  await expect(page.getByRole("region", { name: "Atendimento telefônico", exact: true })).toBeHidden();
  expect(errors).toEqual([]);
});

test("dials the customer number selected in the appointment", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(queue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Abrir próxima ligação: Ana da fila" }).click();
  const panel = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
  await expect(panel.getByText(/0000-0097/)).toHaveCount(0);
  await panel.getByRole("button", { name: /Comercial/ }).click();
  await panel.getByRole("button", { name: "Iniciar ligação", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000008@pbx.example.test"]);
});

for (const { device, width, height } of [
  { device: "desktop", width: 1440, height: 900 },
  { device: "mobile", width: 320, height: 844 },
]) {
  test(`inline phone appointment fits long customer data and follows both themes on ${device}`, async ({ page }) => {
    const errors = await open(page, width, height, "?integrated-fixture&appointment-overflow");
    if (device === "desktop") await selectAna(page);

    await page.getByRole("button", { name: "Opções de visualização", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Integrado", exact: true }).click();
    const details = page.getByRole("complementary", { name: "Dados do atendimento", exact: true });
    let customerPanelWidth: number | null = null;
    if (device === "desktop") {
      await expect(details.getByRole("region", { name: "Ficha do cliente", exact: true })).toBeVisible();
      customerPanelWidth = (await details.boundingBox())!.width;
    }
    await page.getByRole("button", { name: /Abrir próxima ligação/ }).click();

    const panel = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
    await expect(panel.getByRole("heading", { name: "Resumo do cliente", exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Iniciar ligação", exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Finalizar atendimento", exact: true })).toBeVisible();

    const legalName = "DISTRIBUIDORA DEMONSTRATIVA DE ALIMENTOS E PRODUTOS PARA SUPERMERCADOS LTDA";
    const tradeName = "SUPERMERCADOEXEMPLOCOMNOMECOMERCIALMUITOLONGO";
    const fiscalNumber = "00841236000145";
    await expect.poll(async () => (await panel.locator("dd").allTextContents()).map((value) => value.trim()))
      .toEqual(expect.arrayContaining([legalName, tradeName]));

    await expect(panel.getByText("Telefones do cliente", { exact: true })).toBeVisible();
    const phones = panel.locator("button[aria-pressed]");
    await expect(phones).toHaveCount(2);
    await expect(phones.first()).toHaveAttribute("aria-pressed", "true");
    await expect(phones.last()).toContainText("Comercial");
    await phones.last().click();
    await expect(phones.last()).toHaveAttribute("aria-pressed", "true");
    await panel.getByText("Contatos do WhatsApp", { exact: true }).click();
    await expect(panel.getByRole("button", { name: /Ana Souza.*Conversar/ })).toBeVisible();
    await panel.getByText("Últimas compras", { exact: true }).click();
    await expect(panel.getByText(/Pedido demonstrativo/)).toBeVisible();
    await panel.getByText("Histórico recente", { exact: true }).click();
    await expect(panel.getByText("Contato realizado", { exact: true })).toBeVisible();

    const colors: string[] = [];
    for (const mode of ["light", "dark"] as const) {
      await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
      await expect(page.locator("[data-ui-theme]").first()).toHaveAttribute("data-ui-theme", mode);
      await noOverflow(page);
      const geometry = await panel.evaluate((element, values) => {
        const panelBounds = element.getBoundingClientRect();
        const fields = [...element.querySelectorAll("dd")].filter((field) => {
          const value = field.textContent?.trim() ?? "";
          return value === values.legalName || value === values.tradeName ||
            value.replace(/\D/g, "") === values.fiscalNumber;
        });
        const textFits = fields.every((field) => {
          const fieldBounds = field.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(field);
          const rectangles = [...range.getClientRects()];
          return rectangles.length > 0 && rectangles.every((rect) =>
            rect.left >= Math.max(fieldBounds.left, panelBounds.left) - 1 &&
            rect.right <= Math.min(fieldBounds.right, panelBounds.right) + 1,
          );
        });
        const nestedScrollers = [...element.querySelectorAll("*")].filter(
          (child) => ["auto", "scroll"].includes(getComputedStyle(child).overflowY) &&
            child.scrollHeight > child.clientHeight + 1,
        ).length;
        const surface = document.createElement("span");
        surface.style.cssText = "position:absolute;background-color:var(--ip-surface)";
        element.append(surface);
        const expectedColor = getComputedStyle(surface).backgroundColor;
        surface.remove();
        return {
          width: panelBounds.width,
          overflow: element.scrollWidth - element.clientWidth,
          visibleFields: fields.length,
          textFits,
          nestedScrollers,
          color: getComputedStyle(element).backgroundColor,
          expectedColor,
        };
      }, { legalName, tradeName, fiscalNumber });
      if (customerPanelWidth !== null) {
        expect(geometry.width).toBeGreaterThan(customerPanelWidth);
        expect(geometry.width).toBeGreaterThanOrEqual(300);
        expect((await details.boundingBox())!.width).toBeGreaterThan(360);
      } else {
        expect(geometry.width).toBeLessThanOrEqual(width);
      }
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      expect(geometry.visibleFields).toBe(3);
      expect(geometry.textFits).toBe(true);
      expect(geometry.nestedScrollers).toBe(0);
      expect(geometry.color).toBe(geometry.expectedColor);
      colors.push(geometry.color);
    }
    expect(new Set(colors).size).toBe(2);

    if (customerPanelWidth !== null) {
      const chat = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
      for (const viewportWidth of [1140, 1139]) {
        await page.setViewportSize({ width: viewportWidth, height });
        await noOverflow(page);
        await expect(draft(page)).toBeInViewport();
        const chatBox = (await chat.boundingBox())!;
        const detailsBox = (await details.boundingBox())!;
        if (viewportWidth === 1140) {
          expect(chatBox.width).toBeGreaterThanOrEqual(300);
          expect(detailsBox.x).toBeGreaterThanOrEqual(chatBox.x + chatBox.width - 1);
        } else {
          expect(detailsBox.y).toBeGreaterThanOrEqual(chatBox.y + chatBox.height - 1);
          expect(detailsBox.width).toBeCloseTo(chatBox.width, 0);
        }
        expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth))
          .toBeLessThanOrEqual(1);
      }
      await page.setViewportSize({ width, height });
    }

    await panel.getByRole("button", { name: "Fechar atendimento telefônico", exact: true }).click();
    await expect(panel).toBeHidden();
    if (customerPanelWidth !== null) {
      await expect(details.getByRole("region", { name: "Ficha do cliente", exact: true })).toBeVisible();
      expect((await details.boundingBox())!.width).toBeCloseTo(customerPanelWidth, 0);
      await expect(draft(page)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

test("conversation type carousel navigates without applying filters and keeps keyboard focus visible", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await open(page, 320, 844);
  const carousel = page.getByRole("group", { name: "Tipos de conversa", exact: true });
  const viewport = carousel.locator(".attendance-type-carousel-viewport");
  const previous = carousel.getByRole("button", {
    name: "Tipos de conversa anteriores",
    exact: true,
  });
  const next = carousel.getByRole("button", { name: "Próximos tipos de conversa", exact: true });
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await expect(next).toHaveAttribute("aria-disabled", "false");
  expect(await viewport.evaluate((element) => getComputedStyle(element).scrollbarWidth)).toBe(
    "none",
  );
  await next.click();
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expect(carousel.getByRole("button", { name: "Todas", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(rows(page)).toHaveCount(4);

  const all = carousel.getByRole("button", { name: "Todas", exact: true });
  await all.focus();
  await page.keyboard.press("End");
  const scheduled = carousel.getByRole("button", { name: "Agendadas", exact: true });
  await expect(scheduled).toBeFocused();
  const inset = await scheduled.evaluate((button) => {
    const option = button.getBoundingClientRect();
    const bounds = button.closest(".attendance-type-carousel-viewport")!.getBoundingClientRect();
    return { left: option.left - bounds.left, right: bounds.right - option.right };
  });
  expect(inset.left).toBeGreaterThanOrEqual(5);
  expect(inset.right).toBeGreaterThanOrEqual(5);
  await expect(carousel.getByRole("button", { name: "Todas", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(scheduled).toBeFocused();
    await expect
      .poll(() =>
        scheduled.evaluate((button) => {
          const option = button.getBoundingClientRect();
          const bounds = button.closest(".attendance-type-carousel-viewport")!.getBoundingClientRect();
          return option.left >= bounds.left + 5 && option.right <= bounds.right - 5;
        }),
      )
      .toBe(true);
    await expect(all).toHaveAttribute("aria-pressed", "true");
  }
  await page.keyboard.press("Enter");
  await expect(scheduled).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Home");
  await expect(all).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(4);
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("applying a type in the filter panel reveals it and resizing hides unnecessary carousel arrows", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await open(page);
  await page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true }).click();
  await choose(page, "Tipo de conversa", "Agendadas");
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  const carousel = page.getByRole("group", { name: "Tipos de conversa", exact: true });
  const scheduled = carousel.getByRole("button", { name: "Agendadas", exact: true });
  await expect(scheduled).toHaveAttribute("aria-pressed", "true");
  const fullyVisible = () =>
    scheduled.evaluate((button) => {
      const option = button.getBoundingClientRect();
      const bounds = button.closest(".attendance-type-carousel-viewport")!.getBoundingClientRect();
      return option.left >= bounds.left + 5 && option.right <= bounds.right - 5;
    });
  await expect.poll(fullyVisible).toBe(true);
  await carousel.evaluate((element) => {
    element.style.width = "600px";
  });
  await expect(
    carousel.getByRole("button", { name: "Próximos tipos de conversa", exact: true }),
  ).toHaveCount(0);
  await carousel.evaluate((element) => {
    element.style.removeProperty("width");
  });
  await expect(
    carousel.getByRole("button", { name: "Próximos tipos de conversa", exact: true }),
  ).toBeVisible();
  await expect.poll(fullyVisible).toBe(true);
  expect(errors).toEqual([]);
});

test("compact telephony can hide without unmounting and reopens when the call becomes active", async ({
  page,
}) => {
  const errors = await open(page, 1280, 540);
  const section = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  const phone = page.locator('section[aria-label="Telefone web"]');
  const dialpad = page.getByRole("dialog", { name: "Discador", exact: true });
  const openDialpad = section.getByRole("button", { name: "Abrir discador", exact: true });
  const expanded = (await section.boundingBox())!.height;
  await section.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await openDialpad.click();
  await dialpad.getByLabel("Telefone ou ramal", { exact: true }).fill("102");
  await dialpad.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(dialpad).toBeHidden();
  await page
    .getByRole("button", { name: "Ocultar telefonia e próxima ligação", exact: true })
    .click();
  await expect(phone).toHaveCount(1);
  await expect(phone).toBeHidden();
  expect((await section.boundingBox())!.height).toBeLessThan(expanded);
  expect((await section.boundingBox())!.height).toBeLessThanOrEqual(48);
  await expect(page.getByRole("heading", { name: "Conversas", exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Mostrar telefonia e próxima ligação", exact: true })
    .click();
  await expect(section.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  await openDialpad.click();
  await expect(dialpad.getByLabel("Telefone ou ramal", { exact: true })).toHaveValue("102");
  await dialpad.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.session !== null)).toBe(true);
  await page.evaluate(() => {
    (window as any).originalCollapseSession = window.phoneHarness.session;
  });
  await page
    .getByRole("button", { name: "Ocultar telefonia e próxima ligação", exact: true })
    .click();
  await expect(phone).toBeHidden();
  await page.evaluate(() => window.phoneHarness.session?.emit("confirmed"));
  await expect(phone.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => window.phoneHarness.session === (window as any).originalCollapseSession,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
  await phone.getByRole("button", { name: "Desligar", exact: true }).click();
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("search, immediate unread filter and an empty result preserve the selected chat", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Rascunho em andamento");
  await page.getByRole("button", { name: "Não lidas", exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Bruno Lima");
  await expect(draft(page)).toHaveValue("Rascunho em andamento");
  await page.getByRole("button", { name: "Todas", exact: true }).click();
  await page.getByLabel("Buscar conversa", { exact: true }).fill("sem-correspondencia");
  await expect(page.getByText("Nenhuma conversa encontrada", { exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(draft(page)).toHaveValue("Rascunho em andamento");
  await page.getByLabel("Buscar conversa", { exact: true }).fill("Carla");
  await page.getByLabel("Buscar conversa", { exact: true }).press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Carla Santos");
  await expect(draft(page)).toHaveValue("Rascunho em andamento");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(0);
  expect(errors).toEqual([]);
});

test("filter drafts apply explicitly, cancellation discards them, and sort affects real rows", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Rascunho enquanto ajusto os filtros");
  const trigger = page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true });
  const filters = page.getByRole("dialog", { name: "Filtros de conversas" });
  await trigger.click();
  await expect.poll(async () => {
    const box = await filters.boundingBox();
    return box && box.width <= 360 && box.height < 400 && Math.abs(box.x + box.width - 1440) <= 1;
  }).toBe(true);
  await choose(page, "Tipo de conversa", "Não lidas");
  await expect(rows(page)).toHaveCount(4);
  await page.getByRole("button", { name: "Cancelar", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(4);
  await expect(draft(page)).toHaveValue("Rascunho enquanto ajusto os filtros");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(0);
  await trigger.click();
  await expect(filters.getByLabel("Tipo de conversa", { exact: true })).toHaveText("Todas");
  await choose(page, "Ordenar por", "Data de início");
  await choose(page, "Ordem", "Crescente");
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(rows(page).first()).toContainText("Diego Alves");
  await expect(rows(page).last()).toContainText("Ana Souza");
  expect(errors).toEqual([]);
});

test("the compact filters fit a phone and dismiss without applying changes", async ({ page }) => {
  const errors = await open(page, 390, 640);
  const trigger = page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true });
  const filters = page.getByRole("dialog", { name: "Filtros de conversas" });
  await trigger.click();
  await expect(filters).toBeInViewport({ ratio: 1 });
  await expect(filters.getByRole("button", { name: "Aplicar filtros" })).toBeInViewport({ ratio: 1 });
  await choose(page, "Tipo de conversa", "Não lidas");
  await expect(page.getByRole("listbox", { includeHidden: true })).toHaveCount(0);
  await page.mouse.click(12, 600);
  await expect(filters).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(filters.getByLabel("Tipo de conversa", { exact: true })).toHaveText("Todas");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(rows(page)).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("conversation actions do not open the chat and pinning moves the row first", async ({
  page,
}) => {
  const errors = await open(page);
  await page
    .getByRole("button", { name: "Mais ações da conversa de Carla Santos", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Fixar conversa", exact: true }).click();
  await expect(rows(page).first()).toContainText("Carla Santos");
  await expect(draft(page)).toHaveCount(0);
  await rows(page).first().getByRole("button", { name: "Abrir conversa com Carla Santos", exact: true }).press("Enter");
  await expect(draft(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("real composer accepts consecutive sends and retains a newer draft after confirmation", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Primeira mensagem simulada");
  await draft(page).press("Enter");
  await expect(draft(page)).toHaveValue("");
  await expect.poll(() => page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(1);
  await draft(page).fill("Segunda mensagem simulada");
  await draft(page).press("Enter");
  await expect(draft(page)).toHaveValue("");
  await draft(page).fill("Novo rascunho preservado");
  await page.evaluate(() => window.attendanceFixture.resolveSend(0));
  await expect.poll(() => page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(2);
  await page.evaluate(() => window.attendanceFixture.resolveSend(1));
  await expect(draft(page)).toHaveValue("Novo rascunho preservado");
  await expect(page.locator('[id="800"]')).toContainText("Primeira mensagem simulada");
  await expect(page.locator('[id="801"]')).toContainText("Segunda mensagem simulada");
  await expect(page.locator("[data-pending-send-id]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("message quotation and attachment cancellation retain the current text", async ({ page }) => {
  const errors = await open(page);
  await selectAna(page);
  const message = page.locator('[id="77"]');
  await message.hover();
  await message.getByRole("button", { name: /^Mais opções da mensagem/ }).click();
  await page.getByRole("menuitem", { name: "Responder", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remover citação", exact: true })).toBeVisible();
  await draft(page).fill("Resposta com contexto");
  await page.getByRole("button", { name: "Remover citação", exact: true }).click();
  await expect(draft(page)).toHaveValue("Resposta com contexto");
  await page.locator('input[type="file"]').setInputFiles({
    name: "documento-ficticio.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Apenas dados de teste"),
  });
  await expect(page.getByRole("button", { name: "Enviar anexo", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Legenda do anexo", exact: true })).toHaveValue(
    "Resposta com contexto",
  );
  await page.getByRole("button", { name: "Remover anexo", exact: true }).first().click();
  await expect(draft(page)).toHaveValue("Resposta com contexto");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(0);
  expect(errors).toEqual([]);
});

test("Enter in the channel menu does not send the draft and Shift Enter creates a line break", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Rascunho aberto durante seleção de canal");
  await page
    .getByRole("button", { name: "Canal de envio: Canal de demonstração", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Canal de demonstração", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(draft(page)).toHaveValue("Rascunho aberto durante seleção de canal");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(0);
  await draft(page).press("End");
  await draft(page).press("Shift+Enter");
  await expect(draft(page)).toHaveValue("Rascunho aberto durante seleção de canal\n");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(0);
  expect(errors).toEqual([]);
});

test("the attachment preview accepts the quote and caption exactly once", async ({ page }) => {
  const errors = await open(page);
  await selectAna(page);
  const message = page.locator('[id="77"]');
  await message.hover();
  await message.getByRole("button", { name: /^Mais opções da mensagem/ }).click();
  await page.getByRole("menuitem", { name: "Responder", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "documento-ficticio.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Apenas dados de teste"),
  });
  await page
    .getByRole("textbox", { name: "Legenda do anexo", exact: true })
    .fill("Segue o documento solicitado");
  await page.getByRole("textbox", { name: "Legenda do anexo", exact: true }).press("Enter");
  await expect.poll(() => page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(1);
  const submitted = await page.evaluate(() => {
    const { data } = window.attendanceFixture.state.sends[0];
    return {
      text: data.text,
      quotedId: data.quotedId,
      fileName: data.file?.name,
      chatId: data.chatId,
      clientId: data.clientId,
    };
  });
  expect(submitted).toEqual({
    text: "Segue o documento solicitado",
    quotedId: 77,
    fileName: "documento-ficticio.txt",
    chatId: 1,
    clientId: 23,
  });
  await expect(draft(page)).toBeVisible();
  await draft(page).fill("Novo rascunho após o anexo");
  await page.evaluate(() => window.attendanceFixture.resolveSend());
  await expect(draft(page)).toHaveValue("Novo rascunho após o anexo");
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(1);
  expect(errors).toEqual([]);
});

test("UNKNOWN stays uncertain and the new draft is never restored or resent automatically", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Mensagem com resposta incerta");
  await draft(page).press("Enter");
  await expect.poll(() => page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(1);
  await page.evaluate(() => window.attendanceFixture.rejectUnknown());
  await expect(page.getByRole("button", { name: "Verificar envio", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Recuperar mensagem", exact: true })).toHaveCount(
    0,
  );
  await draft(page).fill("Novo texto após conferir a conversa");
  await page.getByRole("button", { name: "Verificar envio", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.attendanceFixture.state.lookups.length))
    .toBe(1);
  expect(await page.evaluate(() => window.attendanceFixture.state.sends.length)).toBe(1);
  await expect(draft(page)).toHaveValue("Novo texto após conferir a conversa");
  expect(errors).toEqual([]);
});

test("mobile selection and browser back restore the conversation list", async ({ page }) => {
  const errors = await open(page, 390, 844);
  await page.screenshot({
    path: resolve(artifacts, "attendance-sidebar-390x844.png"),
    animations: "disabled",
  });
  await selectAna(page);
  await expect(page.getByLabel("Painel de atendimento", { exact: true })).toBeHidden();
  await expect(page.locator('section[aria-label="Telefone web"]:visible')).toHaveCount(1);
  await page.goBack();
  await expect(page.getByLabel("Painel de atendimento", { exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("an active phone leaves the real composer reachable on desktop and mobile", async ({
  page,
}) => {
  const errors = await open(page, 1280, 540);
  await selectAna(page);
  const phone = page.locator('section[aria-label="Telefone web"]:visible');
  const section = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  const dialpad = page.getByRole("dialog", { name: "Discador", exact: true });
  await section.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await section.getByRole("button", { name: "Abrir discador", exact: true }).click();
  await dialpad.getByLabel("Telefone ou ramal", { exact: true }).fill("102");
  await dialpad.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.session !== null)).toBe(true);
  await page.evaluate(() => window.phoneHarness.session?.emit("confirmed"));
  for (const [width, height] of [
    [1280, 540],
    [390, 740],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(phone).toHaveCount(1);
    await expect(phone.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
    await draft(page).fill("Atendimento durante ligação");
    await page.getByRole("button", { name: "Enviar mensagem", exact: true }).click({ trial: true });
    await noOverflow(page);
    const box = await draft(page).boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
    await page.screenshot({
      path: resolve(artifacts, `attendance-active-phone-${width}x${height}.png`),
      animations: "disabled",
    });
  }
  await phone.getByRole("button", { name: "Desligar", exact: true }).click();
  expect(errors).toEqual([]);
});

test("real attendance fits seven dimensions and both themes with a reachable composer", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = await open(page);
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate((mode) => window.attendanceFixture.theme(mode), mode);
    await expect(page.locator("[data-ui-theme]").first()).toHaveAttribute("data-ui-theme", mode);
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [768, 600],
      [390, 844],
      [320, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await noOverflow(page);
      if (!(await draft(page).isVisible())) await selectAna(page);
      await draft(page).fill("Conferindo o atendimento");
      const send = page.getByRole("button", { name: "Enviar mensagem", exact: true });
      await expect(send).toBeVisible();
      await send.click({ trial: true });
      const box = await draft(page).boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
      await noOverflow(page);
      await page.screenshot({
        path: resolve(artifacts, `attendance-${mode}-${width}x${height}.png`),
        animations: "disabled",
      });
    }
  }
  expect(errors).toEqual([]);
});
