import { expect, test } from "@playwright/test";
import type {} from "./mobile-harness";

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

test.beforeEach(async ({ page }) => {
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
  await dialog.getByRole("button", { name: "Próxima", exact: true }).tap();
  await expect(dialog.getByRole("button", { name: "Iniciar conversa com Contato de teste 2" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar início de conversa" }).tap();
  await expect(dialog).toHaveCount(0);
});

test("abre o seletor de reações sem deslocar a interface horizontalmente", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir WhatsApp" }).tap();
  await page.getByRole("button", { name: "Reagir à mensagem" }).tap();
  const dialog = page.getByRole("dialog", { name: "Escolher reação" });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});
