import { expect, test, type Locator, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { uiCssVariables, uiPalette } from "../../src/lib/ui-system/tokens";
import type {} from "./harness";

const artifacts = resolve(
  process.env.ATTENDANCE_UI_ARTIFACTS_DIR || "test-results/attendance-ui-artifacts",
);
const rows = (page: Page) => page.getByTestId("chat-menu-item");
const draft = (page: Page) => page.getByRole("textbox", { name: "Mensagem", exact: true });
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)).join(", ")})`;

const actionInk = {
  blue: { light: "#2656a0", dark: "#9bbdf4" },
  green: { light: "#0a7754", dark: "#a0deb5" },
  red: { light: "#ad3337", dark: "#ffa6ab" },
};

async function expectClearStroke(
  control: Locator,
  name: string,
  options: { ink?: string; lucide?: string; checkContrast?: boolean } = {},
) {
  const { ink, lucide, checkContrast = true } = options;
  const glyph = control.locator(`svg[data-action-glyph="${name}"]${lucide ? `.lucide-${lucide}` : ""}`);
  await expect(glyph).toBeVisible();
  await expect(glyph).toHaveAttribute("aria-hidden", "true");
  await expect(glyph).toHaveAttribute("focusable", "false");
  await expect(glyph).toHaveCSS("stroke-width", "2px");
  await expect(glyph).toHaveCSS("fill", "none");
  if (ink) await expect(glyph).toHaveCSS("stroke", rgb(ink));

  const paint = await glyph.evaluate((element, contrastEnabled) => {
    const parts = Array.from(
      element.querySelectorAll("path, rect, circle, ellipse, line, polyline, polygon"),
      (part) => getComputedStyle(part),
    );
    const css = getComputedStyle(element);
    const geometry = {
      count: parts.length,
      colors: [...new Set(parts.map((part) => part.stroke))],
      fills: [...new Set(parts.map((part) => part.fill))],
      widths: [...new Set(parts.map((part) => part.strokeWidth))],
      color: css.color,
      stroke: css.stroke,
    };
    if (!contrastEnabled) return { ...geometry, contrast: null };
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    const luminance = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(context.getImageData(0, 0, 1, 1).data).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const outline = luminance(css.stroke);
    const contrasts = ["--ip-surface", "--ip-surface-muted"].map((property) => {
      const surface = luminance(css.getPropertyValue(property).trim());
      return (Math.max(outline, surface) + 0.05) / (Math.min(outline, surface) + 0.05);
    });
    return { ...geometry, contrast: Math.min(...contrasts) };
  }, checkContrast);
  expect(paint.count).toBeGreaterThan(0);
  expect(paint.stroke).not.toBe("none");
  expect(paint.stroke).toBe(paint.color);
  expect(paint.colors).toEqual([paint.stroke]);
  expect(paint.fills).toEqual(["none"]);
  expect(paint.widths).toEqual(["2px"]);
  if (paint.contrast !== null) expect(paint.contrast).toBeGreaterThanOrEqual(3);
  return paint.stroke;
}

async function expectDisabledGlyph(control: Locator, name: string, activeInk: string) {
  await expect(control).toBeDisabled();
  const ink = await expectClearStroke(control, name, { checkContrast: false });
  expect(ink).toBe(await control.evaluate((element) => getComputedStyle(element).color));
  expect(ink).not.toBe(rgb(activeInk));
}

async function open(page: Page, width = 1440, height = 900, fixture = "", expectedRows = 4) {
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
  await expect(rows(page)).toHaveCount(expectedRows);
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

test("shows the urgency flag beside the conversation time", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("inpulse.ui-attendance-priority-style", "arrows"));
  await open(page);
  await selectAna(page);
  const header = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true }).locator("header");
  const priority = header.getByRole("button", { name: /Alterar urgência/ });
  await expect(priority.locator(".lucide-flag")).toBeVisible();
  const meta = header.locator(".ip-attendance-contact-meta");
  await expect(meta.locator("span").first()).toHaveText("+55 (11) 9 0000-0001");
  await expect(meta.getByRole("button", { name: /Alterar urgência/ })).toHaveCount(0);
  await priority.press("Enter");
  const menu = page.getByRole("menu", { name: "Alterar urgência" });
  await expect(menu.getByRole("menuitemradio")).toHaveCount(3);
  await expect(menu.getByRole("menuitemradio", { name: "Normal" })).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemradio", { name: "Urgente", exact: true }).click();
  await expect(priority).toHaveAccessibleName(/Urgente/);
  const row = rows(page).filter({ hasText: "Ana Souza" });
  const rowMeta = row.locator(".attendance-conversation-meta");
  await expect(rowMeta.getByRole("img", { name: "Urgência: Urgente" }).locator(".lucide-flag")).toBeVisible();
  const color = await rowMeta.getByRole("img", { name: "Urgência: Urgente" }).evaluate(el => getComputedStyle(el).color);
  await expect(row.locator(".attendance-conversation-name")).toHaveCSS("color", color);
  await expect(header.getByRole("heading", { name: "Ana Souza" })).toHaveCSS("color", color);
  await expect(rowMeta.locator("time")).toBeVisible();
  await expect(row.locator(".attendance-conversation-tags").getByRole("img", { name: /Urgência/ })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(priority).toBeVisible();
  await noOverflow(page);
});

test("transfer and finish use accessible icons in the conversation header", async ({ page }) => {
  await open(page);
  await selectAna(page);

  const conversation = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  const header = conversation.locator("header");
  await expect(header.getByText("Em atendimento", { exact: true })).toHaveCount(0);
  await expect(header.getByText(/CPF\/CNPJ|00000000000000|\bCliente 1\b/)).toHaveCount(0);
  await expect(header.getByText("ERP DEMO-1", { exact: true })).toBeVisible();
  const actions = [
    { label: "Transferir conversa", glyph: "arrows-left-right", lucide: "arrow-left-right", color: actionInk.blue },
    { label: "Finalizar conversa", glyph: "check-circle", lucide: "check-check", color: actionInk.green },
    { label: "Agendar retorno", glyph: "calendar-plus", lucide: "calendar-clock", color: actionInk.blue },
    { label: "Editar contato", glyph: "note-pencil", lucide: "pencil-line", color: actionInk.blue },
  ];
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
    for (const action of actions) {
      const button = conversation.getByRole("button", { name: `${action.label}: Ana Souza`, exact: true });
      await expectClearStroke(button, action.glyph, { ink: action.color[mode], lucide: action.lucide });
      await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
  }
  for (const { label } of actions.slice(0, 2)) {
    const button = conversation.getByRole("button", { name: `${label}: Ana Souza`, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveText("");
    await expect(button.locator("svg")).toBeVisible();
    await button.hover();
    await expect(page.getByRole("tooltip", { name: label, exact: true })).toBeVisible();
    await button.press("Enter");
    const dialog = page.getByRole("dialog", { name: label, exact: true });
    await expect(dialog).toBeVisible();
    const confirm = dialog.getByRole("button", { name: /^(Transferir|Finalizar)$/ });
    await expect(confirm).toHaveAttribute("data-action-tone", label.startsWith("Transferir") ? "transfer" : "success");
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  }

  const overflow = conversation.getByRole("button", { name: "Ações da conversa com Ana Souza" });
  await expect(overflow).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(header.getByText("Em atendimento", { exact: true })).toHaveCount(0);
  await overflow.click();
  const menu = page.getByRole("menu", { name: "Ações da conversa" });
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
    for (const { label, glyph, lucide, color } of actions) {
      const item = menu.getByRole("menuitem", { name: label, exact: true });
      await expectClearStroke(item, glyph, { ink: color[mode], lucide });
    }
  }
  await page.screenshot({ path: resolve(artifacts, "attendance-action-icons-mobile-dark.png"), animations: "disabled" });
  await page.emulateMedia({ forcedColors: "active" });
  const transfer = menu.getByRole("menuitem", { name: "Transferir conversa", exact: true });
  const ink = await expectClearStroke(transfer, "arrows-left-right", { checkContrast: false });
  expect(ink).toBe(await transfer.evaluate((element) => getComputedStyle(element).color));
  expect(ink).not.toBe(rgb(actionInk.blue.dark));
});

test("menu só reúne ações fora da barra e distingue WhatsApp de telefonia", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const errors = await open(page, 1440, 900, "?conversation-actions");
  await selectAna(page);

  const conversation = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  const overflow = conversation.getByRole("button", { name: "Ações da conversa com Ana Souza", exact: true });
  const menu = page.getByRole("menu", { name: "Ações da conversa", exact: true });
  const call = conversation.getByRole("button", { name: "Chamadas pelo WhatsApp: Ana Souza", exact: true });
  const callButtons = page.getByRole("button", { name: /^Chamadas pelo WhatsApp:/ });
  const mainActions = ["Consultar cliente", "Editar contato", "Agendar retorno", "Transferir conversa", "Finalizar conversa"];
  const actionButton = (name: string) => conversation.getByRole("button", { name: `${name}: Ana Souza`, exact: true });

  await expect(callButtons).toHaveCount(1);
  await expect(call.getByTestId("WhatsAppIcon")).toBeVisible();
  await expect(call.getByTestId("WhatsAppIcon")).toHaveCSS("color", rgb("#087f5b"));
  await expect(call).toHaveAttribute("data-action-tone", "success");
  for (const name of mainActions) await expect(actionButton(name)).toBeVisible();
  await overflow.click();
  await expect(menu.getByRole("menuitem")).toHaveText(["Exportar conversa"]);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu).toBeHidden();
  for (const name of mainActions) await expect(actionButton(name)).toBeHidden();
  await overflow.click();
  await expect(menu.getByRole("menuitem")).toHaveText([...mainActions, "Exportar conversa"]);
  await menu.getByRole("menuitemradio", { name: "Integrado", exact: true }).click();
  await expect(page.getByRole("region", { name: "Área de atendimento", exact: true }))
    .toHaveAttribute("data-attendance-view", "integrated");

  await overflow.click();
  const phone = menu.getByRole("menuitem", { name: "Discador telefônico", exact: true });
  await expect(phone).toHaveAttribute("data-action-tone", "info");
  await expectClearStroke(phone, "phone-keypad", { ink: actionInk.blue.light, lucide: "grid-3x3" });
  await expect(menu.getByRole("menuitem", { name: /Chamadas pelo WhatsApp/ })).toHaveCount(0);
  await phone.click();
  const dialer = page.getByRole("dialog", { name: "Discador", exact: true });
  await expect(dialer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialer).toBeHidden();

  await expect(callButtons).toHaveCount(1);
  await call.click();
  const whatsappDialer = page.getByRole("dialog", { name: "Chamadas pelo WhatsApp", exact: true });
  await expect(whatsappDialer).toBeVisible();
  await expectClearStroke(whatsappDialer.getByRole("button", { name: "Ligar por voz", exact: true }), "phone-outgoing", {
    ink: actionInk.green.light,
    lucide: "phone-outgoing",
  });
  await page.keyboard.press("Escape");
  await expect(whatsappDialer).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 900 });
  await openConversation(page, "Bruno Lima");
  await expect(page.getByRole("region", { name: "Conversa com Bruno Lima", exact: true })).toBeVisible();
  await expect(callButtons).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Chamadas pelo WhatsApp: Bruno Lima", exact: true })).toBeVisible();
  await expect(call).toHaveCount(0);
  await selectAna(page);
  await expect(call).toBeVisible();
  await expect(callButtons).toHaveCount(1);
  expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(0);
  expect(errors).toEqual([]);
});

test("botão de chamadas fica visível na Supervisão, em grupos e sem disponibilidade do canal", async ({ page }) => {
  await open(page, 1440, 900, "?conversation-actions&call-availability");
  const dialog = page.getByRole("dialog", { name: "Chamadas pelo WhatsApp", exact: true });
  const voice = dialog.getByRole("button", { name: "Ligar por voz", exact: true });
  const callButton = (contact: string) =>
    page.getByRole("button", { name: `Chamadas pelo WhatsApp: ${contact}`, exact: true });

  await openConversation(page, "Diego Alves");
  await callButton("Diego Alves").click();
  await expect(voice).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await openConversation(page, "Carla Santos");
  await callButton("Carla Santos").click();
  await expect(dialog.getByText("As chamadas estão disponíveis para conversas individuais.")).toBeVisible();
  await expect(voice).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await openConversation(page, "Bruno Lima");
  const brunoCall = callButton("Bruno Lima");
  await brunoCall.click();
  await expect(dialog.getByText("Este canal não oferece chamadas pelo WhatsApp.")).toBeVisible();
  await expect(voice).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.evaluate(() => sessionStorage.setItem("fixture-whatsapp-call-available", "true"));
  await brunoCall.click();
  await expect(voice).toBeEnabled();
});

test("ações da lista, menu de novas conversas e envio usam as cores da ação", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  const schedule = page.getByRole("button", { name: "Consultar agendamentos", exact: true });
  const filter = page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true });
  const start = page.getByRole("button", { name: "Iniciar conversa", exact: true });
  await expectClearStroke(schedule, "calendar-dots", { ink: actionInk.blue.light });
  await expectClearStroke(filter, "funnel-simple", { ink: actionInk.blue.light });
  await expectClearStroke(start, "plus-circle", { ink: actionInk.green.light });

  await start.click();
  const menu = page.getByRole("menu");
  const newChat = menu.getByRole("menuitem", { name: "Nova conversa com cliente" });
  await expectClearStroke(newChat, "chat-circle-dots", { ink: actionInk.green.light });
  await newChat.press("Escape");
  await expect(menu).toBeHidden();

  await selectAna(page);
  const send = page.getByRole("button", { name: "Enviar mensagem", exact: true });
  await expectDisabledGlyph(send, "paper-plane-tilt", actionInk.green.light);
  await draft(page).fill("Mensagem de demonstração");
  await expectClearStroke(send, "paper-plane-tilt", { ink: actionInk.green.light });
  await expect(send).toHaveCSS("background-color", rgb(uiPalette.light.surfaceMuted));
});

test("ícones de traço nítido mantêm contraste com a paleta personalizada", async ({ page }) => {
  await open(page, 1440, 900, "?conversation-actions");
  await selectAna(page);
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const appearance = page.getByRole("dialog", { name: "Aparência" });
  const conversation = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  const scope = page.locator('.ip-ui[data-ui-palette="custom"]').filter({ has: conversation });
  for (const [mode, surface] of [["light", "#d7c1ab"], ["dark", "#342c48"]] as const) {
    await opener.click();
    if (mode === "light") {
      await appearance.getByRole("radio", { name: "Personalizada", exact: true }).check();
    }
    await appearance.getByRole("combobox", { name: "Usar paleta como base", exact: true })
      .selectOption(`${mode}:current`);
    await appearance.getByLabel("Cor de destaque", { exact: true }).fill("#7e22ce");
    await appearance.getByLabel("Superfície principal", { exact: true }).fill(surface);
    await appearance.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(scope).toHaveAttribute("data-ui-theme", mode);
    await expectClearStroke(conversation.getByRole("button", { name: "Agendar retorno: Ana Souza" }), "calendar-plus", { ink: actionInk.blue[mode] });
    await expectClearStroke(conversation.getByRole("button", { name: "Editar contato: Ana Souza" }), "note-pencil", { ink: actionInk.blue[mode] });
  }
  await page.screenshot({ path: resolve(artifacts, "attendance-action-icons-custom-dark.png"), animations: "disabled" });
});

test("histórico de ações carrega em ordem cronológica e destaca origem e destino no Tudo e WhatsApp", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/actions")) requests.push(url.pathname + url.search);
  });
  await open(page, 1440, 900, "?integrated-fixture&action-history");
  await page.route("**/api/whatsapp/chats/*/actions?*", async (route) => {
    const url = new URL(route.request().url());
    const occurredAt = "2026-10-19T12:00:00Z";
    const transfer = {
      id: "transfer-41", type: "TRANSFERRED", occurredAt, actorName: "Paula",
      fromUserName: "Ana", toSectorName: "Financeiro", reason: "Revisão do pagamento",
    };
    const older = {
      id: "transfer-12", type: "TRANSFERRED", occurredAt: "2026-10-18T10:00:00Z", actorName: null,
      legacyText: "Destino no registro antigo",
    };
    const opening = { id: "opening-1", type: "OPENED", occurredAt: "2026-10-19T09:00:00Z", actorName: "Ana" };
    const filtered = url.searchParams.get("type") === "TRANSFERRED";
    const secondPage = url.searchParams.get("cursor") === "next-page";
    const events = url.pathname.includes("/chats/1/")
      ? secondPage ? [older, transfer] : filtered ? [older] : [opening, transfer]
      : [];
    await route.fulfill({ json: { data: { events, nextCursor: filtered && !secondPage ? "next-page" : null } } });
  });

  await selectAna(page);
  const history = page.getByRole("group", { name: "Visões do histórico" });
  await expect(history.getByRole("button", { name: "Ações", exact: true })).toBeVisible();
  await selectIntegratedAttendance(page);
  const notice = page.getByText("Atendimento iniciado por Ana.", { exact: true });
  await expect(notice).toHaveCount(1);
  await expect(page.locator(".attendance-history-milestone").filter({ has: notice })).toBeVisible();
  const routeLabel = "Ana (Comercial) → Bruno (Financeiro)";
  const transferNotice = page.locator(".attendance-history-milestone").filter({ hasText: routeLabel });
  await expect(transferNotice.locator("p")).toHaveText([routeLabel, "Transferido por Paula"]);
  await expect(page.getByText("Atendimento transferido por Operador anterior.", { exact: true })).toBeVisible();
  const whatsappNotice = page.locator(".ip-message-bubble--system").filter({ hasText: routeLabel });
  const call = page.locator(".attendance-history-call").filter({ hasText: "Contato realizado" });
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
    const colors = uiCssVariables(mode);
    const background = rgb(colors["--ip-tertiary-soft"]);
    const foreground = rgb(colors["--ip-on-tertiary-soft"]);
    await expect(transferNotice).toHaveCSS("background-color", background);
    await expect(transferNotice.locator("strong")).toHaveCSS("color", foreground);
    await expect(transferNotice.getByText("Transferido por Paula")).toHaveCSS("color", foreground);
    await expect(transferNotice.locator("time")).toHaveCSS("color", foreground);
    await expect(call).toHaveCSS("background-color", rgb(colors["--ip-surface-muted"]));

    await history.getByRole("button", { name: "WhatsApp", exact: true }).click();
    await expect(whatsappNotice.locator(".ip-message-text p")).toHaveText([routeLabel, "Transferido por Paula"]);
    await expect(whatsappNotice).toHaveCSS("background-color", background);
    await expect(whatsappNotice.locator(".ip-message-text strong")).toHaveCSS("color", foreground);
    await expect(whatsappNotice.getByText("Transferido por Paula")).toHaveCSS("color", foreground);
    await expect(whatsappNotice.locator(".ip-message-metadata")).toHaveCSS("color", foreground);
    await expect(page.locator(".ip-message-bubble--received").first()).toHaveCSS("background-color", rgb(colors["--ip-surface"]));
    await expect(page.locator(".ip-message-bubble--sent").first()).toHaveCSS("background-color", rgb(colors["--ip-accent-soft"]));
    await expect(page.getByText("Atendimento transferido por Operador anterior.", { exact: true })).toBeVisible();
    await history.getByRole("button", { name: "Tudo", exact: true }).click();
  }
  expect(requests).toEqual([]);

  await draft(page).fill("Rascunho em edição");
  await history.getByRole("button", { name: "Ações", exact: true }).click();
  const actions = page.getByRole("region", { name: "Histórico de ações" });
  const entries = actions.getByRole("list", { name: "Linha do tempo de ações" });
  await expect(entries.getByRole("listitem").first()).toContainText("Atendimento iniciado");
  await expect(entries.getByRole("heading", { name: /19 de outubro/i })).toHaveCount(1);
  const transferAction = entries.getByRole("listitem").filter({ hasText: "Paula" });
  await expect(transferAction.getByText("Origem", { exact: true })).toBeVisible();
  await expect(transferAction.getByText("Ana", { exact: true })).toBeVisible();
  await expect(transferAction.getByText("Destino", { exact: true })).toBeVisible();
  await expect(transferAction.getByText("Financeiro", { exact: true })).toBeVisible();
  const transferRoute = transferAction.locator(".ip-attendance-action-route");
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
    const colors = uiCssVariables(mode);
    await expect(transferRoute).toHaveCSS("background-color", rgb(colors["--ip-tertiary-soft"]));
    await expect(transferRoute).toHaveCSS("color", rgb(colors["--ip-on-tertiary-soft"]));
  }
  await expect(transferAction.getByText("Revisão do pagamento", { exact: true })).toBeHidden();
  await transferAction.getByText("Ver motivo", { exact: true }).press("Enter");
  await expect(transferAction.getByText("Revisão do pagamento", { exact: true })).toBeVisible();
  await expect(draft(page)).toHaveValue("Rascunho em edição");
  await actions.getByLabel("Tipo de ação").selectOption("TRANSFERRED");
  await expect(entries.getByText("Atendimento iniciado", { exact: true })).toHaveCount(0);
  await actions.getByRole("button", { name: "Carregar ações mais recentes" }).click();
  const legacyTransfer = entries.getByRole("listitem").first();
  await expect(legacyTransfer).toContainText("Destino no registro antigo");
  await expect(legacyTransfer.getByText("Destino", { exact: true })).toHaveCount(0);
  await expect(legacyTransfer.getByText("Ver motivo", { exact: true })).toHaveCount(0);
  await expect(entries.getByRole("listitem").last()).toContainText("Paula");
  await expect(entries.getByText("Atendimento transferido", { exact: true })).toHaveCount(2);
  await expect(entries.getByRole("heading", { name: /1[89] de outubro/i })).toHaveText([
    /18 de outubro/i,
    /19 de outubro/i,
  ]);
  expect(requests).toEqual([
    "/api/whatsapp/chats/1/actions?limit=30",
    "/api/whatsapp/chats/1/actions?limit=30&type=TRANSFERRED",
    "/api/whatsapp/chats/1/actions?limit=30&type=TRANSFERRED&cursor=next-page",
  ]);

  await openConversation(page, "Bruno Lima");
  await expect(actions).toHaveCount(0);
  await history.getByRole("button", { name: "Ações", exact: true }).click();
  await expect(actions).toContainText("Nenhuma ação registrada neste atendimento.");
  await expect(actions.getByText("Financeiro")).toHaveCount(0);
  expect(requests.at(-1)).toBe("/api/whatsapp/chats/2/actions?limit=30");
});

test("view options keep the call and WhatsApp draft while switching layouts on desktop and mobile", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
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
  const history = page.getByRole("group", { name: "Visões do histórico" });
  await history.getByRole("button", { name: "Ligações" }).click();
  await expect(page.getByText("Olá! Preciso acompanhar meu atendimento.")).toHaveCount(0);
  await history.getByRole("button", { name: "Tudo" }).click();
  await expect(page.getByText("Olá! Preciso acompanhar meu atendimento.")).toBeVisible();

  const queue = page.getByRole("group", { name: "Canal da fila" });
  const conversations = queue.getByRole("button", { name: "Conversas" });
  await conversations.click();
  await expect(conversations).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Reservar próxima ligação", exact: true })).toBeHidden();
  const telephony = queue.getByRole("button", { name: "Telefonia" });
  await telephony.click();
  await expect(telephony).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page).first()).toBeHidden();
  await expect(queueOptions).toBeVisible();
  await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();
  const appointment = page.getByRole("complementary", { name: "Dados do atendimento" });
  await expect(appointment).toContainText("Retorno de pós-venda");
  await expect(draft(page)).toHaveValue(draftText);

  const phoneQueue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await phoneQueue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(phoneQueue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  const startCall = appointment.getByRole("button", { name: /Iniciar liga/ });
  await expectClearStroke(startCall, "phone-outgoing", { ink: actionInk.green.light, lucide: "phone-outgoing" });
  await startCall.click();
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
  const hold = controls.getByRole("button", { name: "Colocar em espera" });
  await expectClearStroke(hold, "pause", { ink: actionInk.blue.light });
  await hold.click();
  const resume = controls.getByRole("button", { name: "Retomar ligação" });
  await expect(resume).toHaveAttribute("aria-pressed", "true");
  await expectClearStroke(resume, "play", { ink: actionInk.blue.light });
  await resume.click();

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

  await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();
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
  await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();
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
  await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();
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
  await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(queue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  const panel = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
  await expect(panel.getByText(/0000-0097/)).toHaveCount(0);
  await panel.getByRole("button", { name: /Comercial/ }).click();
  await panel.getByRole("button", { name: "Iniciar ligação", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000008@pbx.example.test"]);
});

test("claims from an empty preview only on request and dials the reserved schedule", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&empty-queue-preview");
  await selectIntegratedAttendance(page);
  await expect(page.getByText("Sem prévia da fila")).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([]);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  const reserveAndDial = queue.getByRole("button", { name: /Reservar e ligar/ });
  await expect(reserveAndDial).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([]);
  await reserveAndDial.click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000001@pbx.example.test"]);
  const { reservationRequests, legacyStartRequests } = await page.evaluate(() => ({
    reservationRequests: window.phoneHarness.reservationRequests,
    legacyStartRequests: window.phoneHarness.legacyStartRequests,
  }));
  expect(reservationRequests).toEqual([{ operationId: expect.any(String), mode: "manual" }]);
  expect(legacyStartRequests).toEqual([{
    reservationId: "reservation-1042", dialedPhone: "11900000001", callId: expect.any(String),
  }]);
});

test("manual activation reserves first and waits the configured interval before SIP", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&manual-delay");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
  await expect(queue.getByText(/Próxima discagem em/)).toBeVisible();
  await expect(queue.getByRole("checkbox", { name: "Pausar após esta ligação" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.queueReservation?.reservationId)).toBe("reservation-1042");
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000001@pbx.example.test"]);
});

test("discagem pela agenda reserva a linha selecionada e ignora a próxima da fila", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&agenda-dial");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(queue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Consultar agendamentos", exact: true }).click();
  const agenda = page.getByRole("dialog", { name: "Meus Agendamentos", exact: true });
  await agenda.getByRole("button", { name: "Selecionar agendamento #1043 de Paula da fila", exact: true }).click();
  await agenda.getByRole("region", { name: "Detalhes do agendamento #1043", exact: true })
    .getByRole("button", { name: "Ligar agora para Paula da fila", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000005@pbx.example.test"]);
  await expect(agenda).toBeHidden();
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([
    { operationId: expect.any(String), mode: "schedule", scheduleId: 1043 },
  ]);
});

test("ligar de um retorno WhatsApp disca o contato pelo ramal", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&agenda-dial&agenda-whatsapp-dial");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await expect(queue.getByRole("status", { name: "Ramal conectado", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Consultar agendamentos", exact: true }).click();
  const agenda = page.getByRole("dialog", { name: "Meus Agendamentos", exact: true });
  await agenda.getByRole("button", {
    name: "Selecionar agendamento #1043 de Cliente de retorno WhatsApp", exact: true,
  }).click();
  await agenda.getByRole("region", { name: "Detalhes do agendamento #1043", exact: true })
    .getByRole("button", { name: "Ligar agora para Cliente de retorno WhatsApp", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:+5511900000007@pbx.example.test"]);
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([]);
});

test("the classic appointment exposes the countdown actions and hangup inside its drawer", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&manual-delay");
  await page.getByRole("button", { name: "Opções de visualização", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Clássico", exact: true }).click();
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
  const drawer = page.getByRole("dialog", { name: "Ana da fila", exact: true });
  await expect(drawer.getByRole("checkbox", { name: "Pausar após esta ligação" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Cancelar próxima discagem", exact: true })).toBeVisible();
  await drawer.getByRole("button", { name: "Ligar agora", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
  await drawer.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(drawer.getByRole("button", { name: "Finalizar atendimento", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests.length)).toBe(1);
});

test("the classic appointment can end an interrupted attempt from its drawer", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&interrupted-attempt");
  await page.getByRole("button", { name: "Opções de visualização", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Clássico", exact: true }).click();
  await page.getByRole("button", { name: /Abrir atendimento reservado/ }).click();
  const drawer = page.getByRole("dialog", { name: "Ana da fila", exact: true });
  await drawer.getByRole("button", { name: "Encerrar tentativa interrompida", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Encerrar tentativa interrompida", exact: true });
  await confirmation.getByRole("button", { name: "Confirmar encerramento", exact: true }).click();
  await expect(drawer.getByRole("button", { name: "Finalizar atendimento", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
});

test("reservation without a valid snapshot number prompts for the result without dialing", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&no-snapshot-phones");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
  await expect(page.getByRole("heading", { name: "Finalizar atendimento", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
});

test("an undialable reservation shows the reason and lets the operator choose another phone", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&invalid-dialing-target");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
  const appointment = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
  await expect(appointment.getByText("Confira o DDD do telefone reservado.", { exact: true })).toBeVisible();
  const start = appointment.getByRole("button", { name: "Iniciar ligação", exact: true });
  await expect(start).toBeDisabled();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  await expect(appointment.getByRole("button", { name: "Finalizar atendimento", exact: true })).toBeEnabled();
  await appointment.getByRole("button", { name: /Comercial/ }).click();
  await start.click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls))
    .toEqual(["sip:11900000008@pbx.example.test"]);
});

test("minimum conversation guards manual hangup while remote end opens the result after the release interval", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&release-timers");
  await selectIntegratedAttendance(page);
  const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
  await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
  await page.evaluate(() => window.phoneHarness.session?.emit("confirmed"));
  const blocked = page.getByRole("button", { name: /Desligar em \d+ s/ });
  await expect(blocked.first()).toBeDisabled();
  await page.evaluate(() => window.phoneHarness.session?.terminate());
  await expect(blocked).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Finalizar atendimento", exact: true })).toBeVisible();
});

for (const pause of [false, true]) {
  test(`legacy active cycle ${pause ? "pauses" : "reserves the next appointment"} after the result`, async ({ page }) => {
    await open(page, 1440, 900, "?integrated-fixture");
    await page.route("**/api/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const headers = {
        "access-control-allow-origin": "http://127.0.0.1:4210",
        "access-control-allow-credentials": "true",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": request.headers()["access-control-request-headers"] ?? "",
      };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (path.endsWith("/finish-options"))
        return route.fulfill({ headers, json: { data: { enabled: false, reserved: true } } });
      if (path.endsWith("/crm-proposals/results"))
        return route.fulfill({ headers, json: { data: [{ id: 5, name: "Contato realizado", COD_ACAO: 3,
          PROPOSTA: "NAO", EVENDA: "NAO", PESQUISA_SATISFACAO: "NAO" }] } });
      return route.fulfill({ headers, json: { data: [] } });
    });
    await selectIntegratedAttendance(page);
    const queue = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
    await queue.getByRole("button", { name: "Conectar telefonia", exact: true }).click();
    await queue.getByRole("button", { name: /Reservar e ligar/ }).click();
    if (pause) await queue.getByRole("checkbox", { name: "Pausar após esta ligação" }).check();
    await expect.poll(() => page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
    await page.evaluate(() => window.attendanceFixture.renewToken());
    await page.evaluate(() => window.phoneHarness.session?.terminate());
    const appointment = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
    await appointment.getByRole("button", { name: "Finalizar atendimento", exact: true }).click();
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Contato realizado", exact: true }).click();
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Finalizar atendimento", exact: true })).toHaveCount(0);
    if (pause) {
      await expect(queue.getByText("Paula da fila", { exact: true })).toBeVisible();
      expect(await page.evaluate(() => window.phoneHarness.reservationRequests.length)).toBe(1);
      expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
    } else {
      await expect(queue.getByText(/Próxima discagem em/)).toBeVisible();
      expect(await page.evaluate(() => window.phoneHarness.reservationRequests[1]))
        .toMatchObject({ mode: "automatic", finishedId: 1042 });
      expect(await page.evaluate(() => window.phoneHarness.queueReservation?.reservationId)).toBe("reservation-1043");
      expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
      await queue.getByRole("button", { name: "Ligar agora", exact: true }).click();
      await expect.poll(() => page.evaluate(() => window.phoneHarness.calls.length)).toBe(2);
    }
  });
}

test("shows missing queue ordering instead of an empty preview", async ({ page }) => {
  await open(page, 1440, 900, "?integrated-fixture&queue-ordering-unavailable");
  await selectIntegratedAttendance(page);
  await expect(page.getByRole("alert").filter({ hasText: "Confira a ordenação da fila antes de ligar." })).toBeVisible();
  await expect(page.getByText("Sem prévia da fila")).toHaveCount(0);
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([]);
});

for (const runtime of [false, true]) {
  test(`recovers an interrupted ${runtime ? "runtime" : "legacy"} attempt after reload and explicitly ends it before the result`, async ({ page }) => {
    await open(page, 1440, 900, `?integrated-fixture&interrupted-attempt${runtime ? "&runtime" : ""}`);
    await selectIntegratedAttendance(page);
    await page.reload();
    await page.getByRole("button", { name: "Abrir atendimento reservado: Ana da fila", exact: true }).click();
    const panel = page.getByRole("region", { name: "Atendimento telefônico", exact: true });
    const finalization = panel.getByRole("button", { name: "Finalizar atendimento", exact: true });
    await expect(finalization).toBeDisabled();
    expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
    expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([]);
    await page.getByRole("button", { name: "Encerrar tentativa interrompida", exact: true }).click();
    const recoveryDialog = page.getByRole("dialog", { name: "Encerrar tentativa interrompida", exact: true });
    await recoveryDialog.getByRole("button", { name: "Confirmar encerramento", exact: true }).click();
    await expect(finalization).toBeEnabled();
    expect(await page.evaluate((enabled) => enabled ? window.phoneHarness.runtimeCalls[0]?.state :
      window.phoneHarness.legacyCall?.state, runtime)).toBe("failed");
    expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  });
}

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
    await page.getByRole("button", { name: "Reservar próxima ligação", exact: true }).click();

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
  for (const name of ["Todas", "Minhas", "Carteiras"]) {
    const option = carousel.getByRole("button", { name, exact: true });
    await expect.poll(() => option.evaluate((button) => {
      const bounds = button.closest(".attendance-type-carousel-viewport")!.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      return rect.left >= bounds.left && rect.right <= bounds.right;
    })).toBe(true);
  }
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

test("filtra minhas conversas e carteiras no carrossel e no painel de filtros", async ({ page }) => {
  const errors = await open(page, 390, 900, "?conversation-feedback&wallet-filter", 7);
  const carousel = page.getByRole("group", { name: "Tipos de conversa", exact: true });
  const pickType = (name: string) => carousel.getByRole("button", { name, exact: true }).click();
  const wallet = page.getByRole("combobox", { name: "Carteira", exact: true });
  const openFilters = () => page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true }).click();

  await pickType("Minhas");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Ana Souza");
  await expect(wallet).toHaveCount(0);
  await pickType("Carteiras");
  await expect(wallet).toHaveText("Todas as carteiras");
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).filter({ hasText: "Conversa em supervisão" })).toBeVisible();

  await wallet.click();
  await page.getByRole("option", { name: "Retenção", exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Bruno Lima");
  await openFilters();
  await choose(page, "Carteira", "Pós-venda");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(wallet).toHaveText("Retenção");

  await openFilters();
  await choose(page, "Carteira", "Pós-venda");
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(wallet).toHaveText("Pós-venda");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Diego Alves");

  const search = page.getByLabel("Buscar conversa", { exact: true });
  await search.fill("Ana Souza");
  await expect(rows(page)).toHaveCount(0);
  await search.clear();
  await expect(rows(page)).toHaveCount(1);
  await wallet.click();
  await page.getByRole("option", { name: "Todas as carteiras", exact: true }).click();
  await expect(rows(page)).toHaveCount(4);
  await wallet.click();
  await page.getByRole("option", { name: "Supervisão", exact: true }).click();
  await expect(wallet).toHaveText("Supervisão");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Conversa em supervisão");
  await pickType("Todas");
  await expect(rows(page)).toHaveCount(7);
  await pickType("Carteiras");
  await expect(wallet).toHaveText("Supervisão");
  await expect(rows(page)).toHaveCount(1);
  await openFilters();
  await choose(page, "Carteira", "Supervisão");
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(wallet).toHaveText("Supervisão");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Conversa em supervisão");
  expect(await page.evaluate(() => window.attendanceFixture.state.walletReads)).toBe(1);
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("operador comum só recebe carteiras compartilhadas no seletor", async ({ page }) => {
  await open(page, 390, 900, "?conversation-feedback&wallet-filter&recording-role=disabled", 7);
  await page.getByRole("button", { name: "Carteiras", exact: true }).press("Enter");
  await expect(rows(page)).toHaveCount(3);
  await page.getByRole("combobox", { name: "Carteira", exact: true }).click();
  await expect(page.getByRole("option", { name: "Retenção", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Supervisão", exact: true })).toHaveCount(0);
});

test("restaura a última carteira na recarga e separa a preferência por operador", async ({ page }) => {
  const fixture = "?conversation-feedback&wallet-filter";
  await open(page, 390, 900, fixture, 7);
  const wallet = page.getByRole("combobox", { name: "Carteira", exact: true });
  await page.getByRole("button", { name: "Carteiras", exact: true }).click();
  await wallet.click();
  await page.getByRole("option", { name: "Retenção", exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await page.reload();
  await expect(wallet).toHaveText("Retenção");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Bruno Lima");

  await page.goto(`/tests/attendance-ui/index.html${fixture}&other-operator`);
  await expect(page.getByRole("button", { name: "Todas", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(7);
  await page.getByRole("button", { name: "Carteiras", exact: true }).click();
  await expect(wallet).toHaveText("Todas as carteiras");
  await expect(rows(page)).toHaveCount(4);

  await page.goto(`/tests/attendance-ui/index.html${fixture}`);
  await expect(wallet).toHaveText("Retenção");
  await expect(rows(page)).toHaveCount(1);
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

for (const mode of ["light", "dark"] as const) {
  test(`lista distingue tipo, agendamento e não lidas no tema ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    const errors = await open(page, 320, 900, "?conversation-feedback", 6);
    const types = [
      { kind: "whatsapp", label: "WhatsApp", light: "#15744d", dark: "#75dcaa" },
      { kind: "internal", label: "Chat interno", light: "#285cb6", dark: "#94b8ff" },
      { kind: "group", label: "Grupo interno", light: "#6d429e", dark: "#d0adff" },
    ];
    for (const { kind, label, ...colors } of types) {
      const card = page.locator(`[data-conversation-kind="${kind}"]`).first();
      const icon = card.locator(".attendance-conversation-avatar .attendance-conversation-kind");
      await expect(icon.locator("svg")).toBeVisible();
      await expect(icon).toHaveAttribute("title", label);
      await expect(icon).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(icon.locator("svg")).toHaveCSS("fill", rgb(colors[mode]));
      await expect(card).toHaveCSS("border-inline-start-color", rgb(colors[mode]));
      await expect(card.locator(".attendance-conversation-snippet .attendance-conversation-tag")).toHaveCount(0);
    }
    await expect(rows(page).getByText("Agendado", { exact: true })).toBeVisible();
    await noOverflow(page);

    const bruno = page.getByRole("button", { name: "Abrir conversa com Bruno Lima", exact: true });
    await expect(bruno).toHaveAccessibleDescription("WhatsApp Retenção Não lida");
    const brunoRow = page.getByRole("listitem").filter({ has: bruno });
    const wallet = bruno.locator(".attendance-conversation-identity .attendance-conversation-owner");
    await expect(wallet.locator("svg.lucide-briefcase-business")).toBeVisible();
    await wallet.hover();
    await expect(page.getByRole("tooltip", { name: "Retenção", exact: true })).toBeVisible();
    await expect(bruno.locator(".attendance-conversation-customer")).toHaveText("Empresa demonstrativa 2");
    await expect(brunoRow.locator(".attendance-unread-dot")).toHaveCSS("background-color", rgb(mode === "light" ? "#1d4ed8" : "#93c5fd"));
    await expect(page.getByRole("button", { name: "Abrir conversa com Carla Santos", exact: true }))
      .toHaveAccessibleDescription("WhatsApp Carteira compartilhada");
    const supervision = page.getByRole("button", { name: "Abrir conversa com Diego Alves", exact: true });
    await expect(supervision).toHaveAccessibleDescription("WhatsApp Supervisão");
    await supervision.locator(".attendance-conversation-identity .lucide-shield-check").hover();
    await expect(page.getByRole("tooltip", { name: "Supervisão", exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.attendanceFixture.state.walletReads)).toBe(1);

    await page.setViewportSize({ width: 1440, height: 900 });
    await selectAna(page);
    const ana = page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true });
    const anaRow = page.getByRole("listitem").filter({ has: ana });
    await expect(ana).toHaveAttribute("aria-current", "true");
    const personal = ana.locator(".attendance-conversation-identity .attendance-conversation-owner");
    await expect(personal.locator("svg.lucide-user-round")).toBeVisible();
    await personal.hover();
    await expect(page.getByRole("tooltip", { name: "Minha", exact: true })).toBeVisible();
    await expect(ana.locator(".attendance-conversation-customer")).toHaveText("Loja Aurora");
    const menu = anaRow.getByRole("button", { name: "Mais ações da conversa de Ana Souza" });
    await menu.click();
    await page.getByRole("menuitem", { name: "Marcar como não lida" }).click();
    await expect(ana).toHaveAccessibleDescription("WhatsApp Minha Não lida");
    await expect(ana).toHaveAttribute("aria-current", "true");
    await expect(anaRow).toHaveCSS("border-inline-start-color", rgb(types[0][mode]));
    await expect(anaRow.locator(".attendance-unread-dot")).toBeVisible();
    await page.getByLabel("Buscar conversa", { exact: true }).fill("Loja Aurora");
    await expect(rows(page)).toHaveCount(1);
    await expect(ana).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("a fila carrega fotos sob demanda e mantém a inicial quando a imagem falha", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?contact-avatar");
  const ana = page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true });
  const bruno = page.getByRole("button", { name: "Abrir conversa com Bruno Lima", exact: true });

  const photo = ana.locator("img");
  await expect(photo).toHaveAttribute("loading", "lazy");
  await expect(photo).toHaveCSS("opacity", "1");
  await expect(bruno.locator("img")).toHaveCSS("opacity", "0");
  await expect(bruno.locator(".MuiAvatar-root")).toHaveText("B");

  await openConversation(page, "Bruno Lima");
  const header = page.getByRole("region", { name: "Conversa com Bruno Lima", exact: true });
  await expect(header.locator(".ip-attendance-avatar")).toHaveText("B");
  expect(errors).toEqual([]);
});

test("a foto da conversa abre ampliada e devolve o foco ao cabeçalho", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?contact-avatar");
  await openConversation(page, "Ana Souza");

  const avatar = page.getByRole("button", { name: "Ampliar foto de Ana Souza" });
  await avatar.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Foto de Ana Souza", exact: true });
  const photo = dialog.getByRole("img", { name: "Foto de Ana Souza", exact: true });
  const close = dialog.getByRole("button", { name: "Fechar foto" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(close).toBeFocused();
  await expect(photo).toHaveCSS("width", "480px");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(avatar).toBeFocused();

  await page.setViewportSize({ width: 320, height: 480 });
  await avatar.click();
  await expect(photo).toBeInViewport({ ratio: 1 });
  await close.click();
  await expect(dialog).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 900 });
  await openConversation(page, "Bruno Lima");
  await page.getByRole("button", { name: "Ampliar foto de Bruno Lima" }).click();
  await expect(page.getByRole("alert")).toHaveText("Não foi possível abrir a foto.");
  await page.getByRole("button", { name: "Fechar foto" }).click();

  await openConversation(page, "Carla Santos");
  const carlaHeader = page.getByRole("region", { name: "Conversa com Carla Santos", exact: true });
  await expect(carlaHeader.locator(".ip-attendance-avatar")).toHaveText("C");
  await expect(carlaHeader.getByRole("button", { name: "Ampliar foto de Carla Santos" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a foto original só é solicitada no modal e usa a miniatura quando indisponível", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?contact-avatar");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 768;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(canvas.width, canvas.height);
    for (let offset = 0; offset < image.data.length; offset += 65536) {
      crypto.getRandomValues(image.data.subarray(offset, offset + 65536));
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const original = Buffer.from(png, "base64");
  expect(original.length).toBeGreaterThan(1024 * 1024);
  const firstResponse = Promise.withResolvers<void>();
  let requests = 0;
  await page.route("**/api/whatsapp/chats/1/avatar/original", async (route) => {
    requests += 1;
    expect(route.request().headers()["authorization"]).toBe("Bearer fixture-only");
    if (requests === 1) {
      await firstResponse.promise;
      await route.fulfill({ contentType: "image/png", body: original });
    } else {
      await route.fulfill({ status: 404 });
    }
  });
  await openConversation(page, "Ana Souza");
  expect(requests).toBe(0);
  const avatar = page.getByRole("button", { name: "Ampliar foto de Ana Souza" });
  const avatarPhoto = avatar.locator("img");
  const thumbnail = (await avatarPhoto.getAttribute("src")) ?? "";
  expect(thumbnail).toMatch(/^data:image/);

  await avatar.click();
  const dialog = page.getByRole("dialog", { name: "Foto de Ana Souza", exact: true });
  const photo = dialog.getByRole("img", { name: "Foto de Ana Souza", exact: true });
  const close = dialog.getByRole("button", { name: "Fechar foto" });
  try {
    await expect(photo).toHaveAttribute("src", thumbnail);
    await expect.poll(() => requests).toBe(1);
  } finally {
    firstResponse.resolve();
  }
  await expect(photo).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(768);
  const originalUrl = (await photo.getAttribute("src")) ?? "";
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(avatarPhoto).toHaveAttribute("src", thumbnail);
  expect(await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    return image.decode().then(() => true, () => false);
  }, originalUrl)).toBe(false);

  const unavailable = page.waitForResponse("**/api/whatsapp/chats/1/avatar/original");
  await avatar.click();
  expect((await unavailable).status()).toBe(404);
  await expect(photo).toHaveAttribute("src", thumbnail);
  expect(errors).toEqual([]);
});

test("fechar o modal cancela o download pendente da foto original", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?contact-avatar");
  await openConversation(page, "Ana Souza");

  const path = "**/api/whatsapp/chats/1/avatar/original";
  const responseGate = Promise.withResolvers<void>();
  await page.route(path, async (route) => {
    await responseGate.promise;
    await route.fulfill({ status: 404 }).catch(() => undefined);
  });
  try {
    const pending = page.waitForRequest(path);
    await page.getByRole("button", { name: "Ampliar foto de Ana Souza" }).click();
    const request = await pending;
    const cancelled = page.waitForEvent("requestfailed", (failed) => failed === request);
    await page.getByRole("button", { name: "Fechar foto" }).click();
    expect((await cancelled).failure()?.errorText).toBe("net::ERR_ABORTED");
  } finally {
    responseGate.resolve();
  }
  expect(errors).toEqual([]);
});

test("a foto original pode ser aberta pela inicial quando a miniatura não está disponível", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?original-only-avatar");
  await openConversation(page, "Carla Santos");
  const avatar = page.getByRole("button", { name: "Ampliar foto de Carla Santos" });
  await expect(avatar).toHaveText("C");
  const path = "**/api/whatsapp/chats/3/avatar/original";
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const responseGate = Promise.withResolvers<void>();
  await page.route(path, async (route) => {
    await responseGate.promise;
    await route.fulfill({ contentType: "image/png", body: Buffer.from(png, "base64") });
  }, { times: 1 });

  const pending = page.waitForRequest(path);
  await avatar.click();
  const dialog = page.getByRole("dialog", { name: "Foto de Carla Santos", exact: true });
  try {
    await pending;
    await expect(dialog.getByRole("status")).toHaveText("Carregando foto…");
  } finally {
    responseGate.resolve();
  }
  await expect.poll(() => dialog.getByRole("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(16);
  const close = dialog.getByRole("button", { name: "Fechar foto" });
  await close.click();
  await expect(avatar).toBeFocused();

  await page.route(path, (route) => route.fulfill({ status: 404 }), { times: 1 });
  await avatar.click();
  await expect(dialog.getByRole("alert")).toHaveText("Não foi possível abrir a foto.");
  expect(errors).toEqual([]);
});

test("clicar nos nomes da lista troca de conversa sem abrir um cadastro", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?conversation-feedback", 6);
  await expect(rows(page).getByRole("link")).toHaveCount(0);
  await expect(rows(page).locator('button[aria-haspopup="dialog"]')).toHaveCount(0);

  const ana = page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true });
  await ana.getByText("Ana Souza", { exact: true }).click();
  const activeChat = page.getByRole("region", { name: "Conversa com Ana Souza", exact: true });
  await expect(activeChat.getByRole("button", { name: /Ana Souza/ })).toBeVisible();
  await expect(ana).toHaveAttribute("aria-current", "true");

  const bruno = page.getByRole("button", { name: "Abrir conversa com Bruno Lima", exact: true });
  await bruno.getByText("Empresa demonstrativa 2", { exact: true }).click();
  await expect(bruno).toHaveAttribute("aria-current", "true");
  await ana.press("Enter");
  await expect(ana).toHaveAttribute("aria-current", "true");
  expect(page.context().pages()).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("a prévia da lista formata WhatsApp sem adicionar interações ao botão da conversa", async ({ page }) => {
  const errors = await open(page, 1440, 900, "?formatted-preview", 6);
  const preview = (name: string) => page.getByRole("button", { name: `Abrir conversa com ${name}`, exact: true })
    .locator(".attendance-conversation-preview");
  const whatsapp = preview("Bruno Lima");
  await expect(whatsapp.locator("strong")).toHaveText("Pedido");
  await expect(whatsapp.locator("em")).toHaveText("novo");
  await expect(whatsapp.locator("s")).toHaveText("pendente");
  await expect(whatsapp).toContainText("https://example.com/arquivo");
  await expect(whatsapp.locator("a, [tabindex]")).toHaveCount(0);
  await expect(page.getByText("Você foi mencionado", { exact: true })).toBeVisible();
  await expect(preview("Carla Santos")).toHaveText("Foto");
  await expect(preview("Operadora demonstrativa e Colega de demonstração")).toHaveText("*Texto interno*");
  await expect(preview("Equipe de demonstração").locator("strong")).toHaveText("Grupo vinculado");
  await whatsapp.click();
  await expect(draft(page)).toBeVisible();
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

async function expectFiltersBelowTrigger(page: Page) {
  const trigger = page.locator("#filter-chats-button");
  const filters = page.getByRole("dialog", { name: "Filtros de conversas" });
  await expect.poll(async () => {
    const button = await trigger.boundingBox();
    const panel = await filters.boundingBox();
    if (!button || !panel) return false;
    const gap = panel.y - (button.y + button.height);
    const expectedX = Math.max(8, button.x + button.width - panel.width);
    return gap >= 4 && gap <= 8 && panel.width <= 344.5 && Math.abs(panel.x - expectedX) <= 1;
  }).toBe(true);
}

test("filter drafts apply explicitly, cancellation discards them, and sort affects real rows", async ({
  page,
}) => {
  const errors = await open(page);
  await selectAna(page);
  await draft(page).fill("Rascunho enquanto ajusto os filtros");
  const trigger = page.getByRole("button", { name: "Filtrar e ordenar conversas", exact: true });
  const filters = page.getByRole("dialog", { name: "Filtros de conversas" });
  await trigger.click();
  await expectFiltersBelowTrigger(page);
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
  await expectFiltersBelowTrigger(page);
  await expect(filters).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 568, height: 320 });
  await expectFiltersBelowTrigger(page);
  await expect(filters).toBeInViewport({ ratio: 1 });
  const apply = filters.getByRole("button", { name: "Aplicar filtros" });
  await apply.scrollIntoViewIfNeeded();
  await expect(apply).toBeInViewport({ ratio: 1 });
  await choose(page, "Tipo de conversa", "Não lidas");
  await expect(page.getByRole("listbox", { includeHidden: true })).toHaveCount(0);
  await page.mouse.click(20, 315);
  await expect(filters).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(filters.getByLabel("Tipo de conversa", { exact: true })).toHaveText("Todas");
  await page.keyboard.press("Escape");
  await expect(filters).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.setViewportSize({ width: 390, height: 640 });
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
  const firstConversation = rows(page).first();
  await expect(firstConversation).toHaveAccessibleName("Abrir conversa com Carla Santos");
  await expect(draft(page)).toHaveCount(0);
  await firstConversation.press("Enter");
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
  const verify = page.getByRole("button", { name: "Verificar envio", exact: true });
  await expect(verify).toBeVisible();
  const status = page.locator(".ip-delivery-feedback").filter({ has: verify });
  await expect(status).toHaveCSS("color", rgb(uiPalette.light.warning));
  await expect(status).toHaveCSS("background-color", rgb(uiPalette.light.warningSoft));
  await expect(page.getByRole("button", { name: "Recuperar mensagem", exact: true })).toHaveCount(
    0,
  );
  await draft(page).fill("Novo texto após conferir a conversa");
  await verify.click();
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
  await page.emulateMedia({ colorScheme: "light" });
  const errors = await open(page, 1280, 540);
  await selectAna(page);
  const phone = page.locator('section[aria-label="Telefone web"]:visible');
  const section = page.getByRole("region", { name: "Telefonia e próximas ligações", exact: true });
  const dialpad = page.getByRole("dialog", { name: "Discador", exact: true });
  const connect = section.getByRole("button", { name: "Conectar telefonia", exact: true });
  const disconnect = section.getByRole("button", { name: "Desconectar", exact: true });
  const opener = section.getByRole("button", { name: "Abrir discador", exact: true });
  const settings = section.getByRole("button", { name: "Configurações da telefonia", exact: true });
  await expectClearStroke(connect, "plugs", { ink: actionInk.green.light });
  await connect.click();
  await expectClearStroke(disconnect, "plugs-connected", { ink: actionInk.red.light });
  await expectClearStroke(opener, "phone-keypad", { ink: actionInk.blue.light, lucide: "grid-3x3" });
  await expectClearStroke(settings, "gear", { ink: actionInk.blue.light });
  await opener.click();
  const dial = dialpad.getByRole("button", { name: "Ligar", exact: true });
  await expectDisabledGlyph(dial, "phone-outgoing", actionInk.green.light);
  await dialpad.getByLabel("Telefone ou ramal", { exact: true }).fill("102");
  const clear = dialpad.getByRole("button", { name: "Limpar número", exact: true });
  const backspace = dialpad.getByRole("button", { name: "Apagar último dígito", exact: true });
  for (const mode of ["dark", "light"] as const) {
    await page.evaluate((selected) => window.attendanceFixture.theme(selected), mode);
    await expectClearStroke(dial, "phone-outgoing", { ink: actionInk.green[mode], lucide: "phone-outgoing" });
    await expect(dial).toHaveCSS("background-color", rgb(uiPalette[mode].surfaceMuted));
    await expectClearStroke(clear, "x-circle", { ink: actionInk.red[mode] });
    await expectClearStroke(backspace, "backspace", { ink: actionInk.blue[mode] });
  }
  await dial.click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.session !== null)).toBe(true);
  await page.evaluate(() => window.phoneHarness.session?.emit("confirmed"));
  for (const [width, height] of [
    [1280, 540],
    [390, 740],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(phone).toHaveCount(1);
    const hangup = phone.getByRole("button", { name: "Desligar", exact: true });
    await expectClearStroke(hangup, "phone-disconnect", { ink: actionInk.red.light, lucide: "phone-off" });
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
