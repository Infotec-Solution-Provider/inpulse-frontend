import { expect, test, type Locator, type Page, type Response } from "@playwright/test";

async function openLongAttendance(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === "http://127.0.0.1:4210" && !url.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
  });
  await page.goto("/tests/attendance-ui/index.html?long-appearance");
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(page.locator(".ip-message-history .ip-message-row")).toHaveCount(30);
}

async function applyDensity(page: Page, density: "Compacta" | "Confortável") {
  await page.getByRole("button", { name: "Preferência de tema" }).click();
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  await dialog.getByRole("radio", { name: density, exact: true }).check();
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await expect(dialog).toBeHidden();
}

function readingAnchor(container: Locator, selector: string, label: string) {
  return container.evaluate((scroller, { selector, label }) => {
    const top = scroller.getBoundingClientRect().top;
    const row = Array.from(scroller.querySelectorAll(selector)).find(
      element => element.getBoundingClientRect().bottom > top,
    );
    if (!row) throw new Error("O histórico de demonstração deve ultrapassar a área visível.");
    return { text: row.querySelector(label)!.textContent!, offset: row.getBoundingClientRect().top - top };
  }, { selector, label });
}

function rowOffset(container: Locator, row: Locator) {
  return Promise.all([container.boundingBox(), row.boundingBox()]).then(([viewport, anchor]) =>
    viewport && anchor ? anchor.y - viewport.y : Infinity,
  );
}

async function expectWallpaperPhoto(surface: Locator, assetName: string) {
  await expect(surface).toHaveCSS("background-image", new RegExp(`url\\([^)]*${assetName}\\.webp`));
  const photoWidth = await surface.evaluate(async (element, assetName) => {
    const source = getComputedStyle(element).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!source) throw new Error(`O fundo deve usar a imagem ${assetName}.webp.`);
    const image = new Image();
    image.src = source;
    await image.decode();
    return image.naturalWidth;
  }, assetName);
  expect(photoWidth).toBeGreaterThan(0);
}

test("Aparência mostra a bandeira fixa mesmo com preferências antigas", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("inpulse.ui-monitor-priority-style", "rail");
    localStorage.setItem("inpulse.ui-attendance-priority-style", "arrows");
  });
  await openLongAttendance(page);
  await page.getByRole("button", { name: "Preferência de tema" }).click();
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  await expect(dialog.getByRole("button", { name: "Urgência", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("radiogroup", { name: /Urgência/ })).toHaveCount(0);
  await expect(dialog.getByRole("img", { name: /Prévia da Monitoria.*bandeira/ }).locator(".lucide-flag")).toBeVisible();
  await expect(dialog.getByRole("img", { name: /Prévia do atendimento.*bandeira/ }).locator(".lucide-flag")).toBeVisible();
});

test("compactar a fila e as mensagens preserva a leitura e o rascunho", async ({ page }) => {
  await openLongAttendance(page);
  const queue = page.locator(".attendance-conversation-list");
  const history = page.locator(".ip-message-history");
  const draft = page.getByRole("textbox", { name: "Mensagem", exact: true });
  await draft.fill("Vou conferir a informação.");
  await expect.poll(() => history.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
  await queue.evaluate(el => { el.scrollTop = 1900; });
  await history.evaluate(el => { el.scrollTop = 850; });
  await expect(queue.getByRole("button", { name: "Abrir conversa com Contato 25", exact: true })).toBeAttached();
  const contact = await readingAnchor(queue, ".attendance-conversation-item", ".attendance-conversation-name");
  const message = await readingAnchor(history, ".ip-message-row", ".ip-message-text");
  const rowSize = await queue.locator(".attendance-conversation-open").first().evaluate(el => el.clientHeight);

  await applyDensity(page, "Compacta");

  await expect(draft).toHaveValue("Vou conferir a informação.");
  await expect(page.getByRole("region", { name: "Conversa com Ana Souza", exact: true })).toBeVisible();
  await expect.poll(() => queue.locator(".attendance-conversation-open").first().evaluate(el => el.clientHeight)).toBeLessThan(rowSize);
  const contactRow = queue.locator(".attendance-conversation-item").filter({
    has: page.getByText(contact.text, { exact: true }),
  });
  const messageRow = history.locator(".ip-message-row").filter({
    has: page.getByText(message.text, { exact: true }),
  });
  await expect.poll(() => rowOffset(queue, contactRow)).toBeCloseTo(contact.offset, 0);
  await expect.poll(() => rowOffset(history, messageRow)).toBeCloseTo(message.offset, 0);

  await history.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await applyDensity(page, "Confortável");
  await expect.poll(() => history.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
  await expect(draft).toHaveValue("Vou conferir a informação.");
});

test("o fundo da conversa é pré-visualizado e mantido ao trocar de paleta e recarregar", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openLongAttendance(page);
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  const backgrounds = dialog.getByRole("radiogroup", { name: "Fundo da conversa" });
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  const select = (name: string) => dialog.getByRole("radio", { name, exact: true }).check();
  const apply = () => dialog.getByRole("button", { name: "Aplicar", exact: true }).click();

  await expect(scope).toHaveAttribute("data-ui-palette", "current");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "none");
  await expect(history).toHaveCSS("background-image", "none");
  await opener.click();
  await expect(backgrounds).toBeVisible();
  await expect(backgrounds.getByRole("radio", { name: "Sem textura" })).toBeChecked();
  for (const name of ["Luzes de Natal", "Neve", "Xadrez", "Montanhas", "Papel", "Grade", "Ondas"]) {
    await expect(backgrounds.getByRole("radio", { name, exact: true })).toBeVisible();
  }
  await select("Montanhas");
  await expect(preview).toHaveAttribute("data-ui-palette", "current");
  await expect(preview).toHaveAttribute("data-ui-wallpaper", "mountains");
  await expect(preview.locator(".ip-sample-history")).toHaveCSS("background-image", /url\([^)]*conversation-mountains/);
  await expect(history).toHaveCSS("background-image", "none");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();

  await opener.click();
  await expect(backgrounds.getByRole("radio", { name: "Sem textura" })).toBeChecked();
  await select("Montanhas");
  await select("Escuro");
  await apply();
  await expect(scope).toHaveAttribute("data-ui-palette", "current");
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "mountains");
  await expectWallpaperPhoto(history, "conversation-mountains");

  await opener.click();
  await select("Natal");
  await expect(preview).toHaveAttribute("data-ui-palette", "christmas");
  await expect(preview).toHaveAttribute("data-ui-wallpaper", "mountains");
  await apply();
  await expect(scope).toHaveAttribute("data-ui-palette", "christmas");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "mountains");

  await opener.click();
  await select("in.pulse Atual");
  await expect(backgrounds.getByRole("radio", { name: "Montanhas" })).toBeChecked();
  await apply();
  await expect(scope).toHaveAttribute("data-ui-palette", "current");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "mountains");
  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(history).toBeVisible();
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "mountains");
  await expect(history).toHaveCSS("background-image", /url\([^)]*conversation-mountains/);

  await opener.click();
  await expect(backgrounds.getByRole("radio", { name: "Montanhas" })).toBeChecked();
  await select("Sem textura");
  await apply();
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "none");
  await expect(history).toHaveCSS("background-image", "none");
});

test("os oito fundos de paisagem e flores aparecem na prévia e podem ser aplicados na conversa", async ({ page }) => {
  await openLongAttendance(page);
  const history = page.locator(".ip-message-history");
  await page.getByRole("button", { name: "Preferência de tema" }).click();
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const backgrounds = dialog.getByRole("radiogroup", { name: "Fundo da conversa" });
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  for (const [name, value] of [
    ["Sakura", "sakura"],
    ["Monte Fuji", "fuji"],
    ["Jardim floral", "floral"],
    ["Lavanda", "lavender"],
    ["Paisagem nevada", "winter"],
    ["Rochedos", "rocks"],
    ["Campo verde", "meadow"],
    ["Outono", "autumn"],
  ]) {
    await backgrounds.getByRole("radio", { name, exact: true }).check();
    await expect(preview).toHaveAttribute("data-ui-wallpaper", value);
    await expectWallpaperPhoto(preview.locator(".ip-sample-history"), `conversation-${value}`);
  }

  await expect(history).toHaveCSS("background-image", "none");
  await dialog.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expectWallpaperPhoto(history, "conversation-autumn");
});

test("as paletas japonesas podem ser combinadas com o fundo Sakura", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openLongAttendance(page);
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  await page.getByRole("button", { name: "Preferência de tema" }).click();
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const palettes = dialog.getByRole("radiogroup", { name: "Paleta", exact: true });
  const backgrounds = dialog.getByRole("radiogroup", { name: "Fundo da conversa" });
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  const previewAccent = () => preview.evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--ip-accent").trim(),
  );

  await expect(dialog.getByText("Inspiração asiática", { exact: true })).toHaveCount(0);
  const sakuraPalette = palettes.getByRole("radio", { name: "Sakura", exact: true });
  const sakuraWallpaper = backgrounds.getByRole("radio", { name: "Sakura", exact: true });
  await sakuraPalette.check();
  await expect(preview).toHaveAttribute("data-ui-palette", "sakura");
  await expect(backgrounds.getByRole("radio", { name: "Sem textura", exact: true })).toBeChecked();
  const sakuraAccent = await previewAccent();

  await sakuraWallpaper.check();
  await expect(sakuraPalette).toBeChecked();
  await expect(preview).toHaveAttribute("data-ui-wallpaper", "sakura");
  await expectWallpaperPhoto(preview.locator(".ip-sample-history"), "conversation-sakura");

  await palettes.getByRole("radio", { name: "Índigo Aizome", exact: true }).check();
  await expect(preview).toHaveAttribute("data-ui-palette", "aizome");
  await expect(sakuraWallpaper).toBeChecked();
  const aizomeAccent = await previewAccent();
  expect(aizomeAccent).not.toBe(sakuraAccent);
  await expect(scope).toHaveAttribute("data-ui-palette", "current");

  await dialog.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(scope).toHaveAttribute("data-ui-palette", "aizome");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "sakura");
  await expect(scope).toHaveCSS("--ip-accent", aizomeAccent);
  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(scope).toHaveAttribute("data-ui-palette", "aizome");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "sakura");
  await expectWallpaperPhoto(history, "conversation-sakura");
});

test("a preferência antiga de fundo do Natal reaparece no controle geral", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("inpulse.ui-theme-profile", "christmas");
    localStorage.setItem("inpulse.ui-christmas-wallpaper", "plaid");
  });
  await openLongAttendance(page);
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  await expect(scope).toHaveAttribute("data-ui-palette", "christmas");
  await expect(scope).toHaveAttribute("data-ui-wallpaper", "plaid");
  await expect(history).toHaveCSS("background-image", /repeating-linear-gradient/);

  await page.getByRole("button", { name: "Preferência de tema" }).click();
  const backgrounds = page.getByRole("radiogroup", { name: "Fundo da conversa" });
  await expect(backgrounds.getByRole("radio", { name: "Xadrez", exact: true })).toBeChecked();
});

test("Natal Vermelho tem arte própria e preserva o fundo escolhido para a conversa", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("inpulse.ui-conversation-wallpaper", "mountains");
  });
  await page.goto("/tests/attendance-ui/index.html");
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const palettes = dialog.getByRole("radiogroup", { name: "Paleta", exact: true });
  const apply = dialog.getByRole("button", { name: "Aplicar", exact: true });
  const welcome = page.locator(".ip-attendance-welcome");

  await opener.click();
  await palettes.getByRole("radio", { name: "Natal", exact: true }).check();
  await apply.click();
  await expect(dialog).toBeHidden();
  await expectWallpaperPhoto(welcome, "christmas-welcome");

  await opener.click();
  await palettes.getByRole("radio", { name: "Natal Vermelho", exact: true }).check();
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  await expect(preview).toHaveAttribute("data-ui-palette", "christmasRed");
  await expect(preview).toHaveAttribute("data-ui-wallpaper", "mountains");
  await apply.click();
  await expect(dialog).toBeHidden();
  await expectWallpaperPhoto(welcome, "christmas-red-welcome");

  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  await expect(scope).toHaveAttribute("data-ui-palette", "christmasRed");
  await expectWallpaperPhoto(history, "conversation-mountains");
});

test("Aparência pré-visualiza, cancela e guarda cores, imagem e densidade personalizadas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openLongAttendance(page);
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  const previewHistory = preview.locator(".ip-sample-history");
  const palettes = dialog.getByRole("radiogroup", { name: "Paleta", exact: true });
  const backgrounds = dialog.getByRole("radiogroup", { name: "Fundo da conversa" });
  const density = dialog.getByRole("radiogroup", { name: "Densidade", exact: true });
  const accent = dialog.getByLabel("Cor de destaque", { exact: true });
  const surface = dialog.getByLabel("Superfície principal", { exact: true });
  const apply = dialog.getByRole("button", { name: "Aplicar", exact: true });
  const customImage = /url\(["']?(?:blob:|data:image\/)/;
  const paint = (element: Element) => {
    const css = getComputedStyle(element);
    return {
      accent: css.getPropertyValue("--ip-accent").trim(),
      surface: css.getPropertyValue("--ip-surface").trim(),
      padding: parseFloat(css.getPropertyValue("--ip-queue-padding-y")),
    };
  };
  const imageData = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 64;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#075a70";
    context.fillRect(0, 0, 96, 64);
    context.fillStyle = "#ffc574";
    context.fillRect(20, 18, 56, 28);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const setDraft = async (densityName: "Muito compacta" | "Espaçosa") => {
    await palettes.getByRole("radio", { name: "Personalizada", exact: true }).check();
    await expect(dialog.getByRole("radio", { name: "Personalizado", exact: true })).toBeChecked();
    await accent.fill("#075a70");
    await surface.fill("#d7c1ab");
    await density.getByRole("radio", { name: densityName, exact: true }).check();
    await dialog.getByLabel("Imagem de fundo", { exact: true }).setInputFiles({
      name: "fundo-sintetico.png",
      mimeType: "image/png",
      buffer: Buffer.from(imageData, "base64"),
    });
    await expect(backgrounds.getByRole("radio", { name: "Minha imagem", exact: true })).toBeChecked();
    await expect(preview).toHaveAttribute("data-ui-palette", "custom");
    await expect(preview).toHaveAttribute("data-ui-wallpaper", "custom");
    await expect(previewHistory).toHaveCSS("background-image", customImage);
  };

  const initialPaint = await scope.evaluate(paint);
  await opener.click();
  await setDraft("Muito compacta");
  await expect(preview).toHaveAttribute("data-ui-density", "dense");
  const densePreview = await preview.evaluate(paint);
  expect(densePreview.accent).not.toBe(initialPaint.accent);
  expect(densePreview.surface).not.toBe(initialPaint.surface);
  expect(densePreview.padding).toBeLessThan(initialPaint.padding);
  expect(await scope.evaluate(paint)).toEqual(initialPaint);
  await expect(history).toHaveCSS("background-image", "none");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toBeHidden();

  await opener.click();
  await expect(palettes.getByRole("radio", { name: "in.pulse Atual", exact: true })).toBeChecked();
  await expect(backgrounds.getByRole("radio", { name: "Sem textura", exact: true })).toBeChecked();
  await expect(density.getByRole("radio", { name: "Confortável", exact: true })).toBeChecked();
  await setDraft("Espaçosa");
  await expect(preview).toHaveAttribute("data-ui-density", "spacious");
  const appliedPaint = await preview.evaluate(paint);
  expect(appliedPaint.padding).toBeGreaterThan(initialPaint.padding);
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(history).toHaveCSS("background-image", customImage);
  expect(await scope.evaluate(paint)).toEqual(appliedPaint);

  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(scope).toHaveAttribute("data-ui-palette", "custom");
  await expect(scope).toHaveAttribute("data-ui-density", "spacious");
  await expect(history).toHaveCSS("background-image", customImage);
  const imageWidth = await history.evaluate(async (element) => {
    const source = getComputedStyle(element).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!source) throw new Error("A imagem personalizada deve aparecer após recarregar.");
    const image = new Image();
    image.src = source;
    await image.decode();
    return image.naturalWidth;
  });
  expect(imageWidth).toBeGreaterThan(0);
  expect(await scope.evaluate(paint)).toEqual(appliedPaint);

  await opener.click();
  await expect(accent).toHaveValue("#075a70");
  await expect(surface).toHaveValue("#d7c1ab");
  await dialog.getByRole("button", { name: "Remover imagem", exact: true }).click();
  await expect(backgrounds.getByRole("radio", { name: "Sem textura", exact: true })).toBeChecked();
  await expect(previewHistory).toHaveCSS("background-image", "none");
  await expect(history).toHaveCSS("background-image", customImage);
  await apply.click();
  await expect(history).toHaveCSS("background-image", "none");
  expect(await scope.evaluate(paint)).toEqual(appliedPaint);
});

test("o modo personalizado mantém os HEX da base escura e das cores editadas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openLongAttendance(page);
  const history = page.locator(".ip-message-history");
  const scope = page.locator(".ip-ui").filter({ has: history });
  const outgoing = history.locator(".ip-message-bubble--sent").filter({
    hasText: "Bom dia! Vou conferir a sua solicitação e já retorno.",
  });
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  const previewOutgoing = preview.locator(".ip-sample-bubble--out");
  const previewSystem = preview.locator(".ip-sample-bubble--system");
  const modes = dialog.getByRole("radiogroup", { name: "Modo", exact: true });
  const palettes = dialog.getByRole("radiogroup", { name: "Paleta", exact: true });
  const base = dialog.getByRole("combobox", { name: "Usar paleta como base", exact: true });
  const accent = dialog.getByLabel("Cor de destaque", { exact: true });
  const tertiary = dialog.getByLabel("Cor terciária", { exact: true });
  const surface = dialog.getByLabel("Superfície principal", { exact: true });
  const sent = dialog.getByLabel("Mensagens enviadas", { exact: true });
  const accentHex = dialog.getByRole("textbox", { name: "HEX · Cor de destaque", exact: true });
  const tertiaryHex = dialog.getByRole("textbox", { name: "HEX · Cor terciária", exact: true });
  const surfaceHex = dialog.getByRole("textbox", { name: "HEX · Superfície principal", exact: true });
  const sentHex = dialog.getByRole("textbox", { name: "HEX · Mensagens enviadas", exact: true });
  const textHex = dialog.getByRole("textbox", { name: "HEX do texto", exact: true });
  const values = () => Promise.all([accent, surface, sent, tertiary].map((field) => field.inputValue()));
  const apply = dialog.getByRole("button", { name: "Aplicar", exact: true });
  const initialSentColor = await outgoing.evaluate((element) => getComputedStyle(element).backgroundColor);
  const customSentColor = "rgb(125, 196, 177)";

  await opener.click();
  const defaultSwatch = palettes.locator("label").filter({ hasText: /^in\.pulse Atual$/ })
    .locator(".ip-appearance-swatch > span");
  await expect(defaultSwatch).toHaveCount(3);
  await expect(previewSystem).toHaveText("Atendimento transferido");
  await modes.getByRole("radio", { name: "Personalizado", exact: true }).check();
  await expect(palettes.getByRole("radio", { name: "Personalizada", exact: true })).toBeChecked();
  await base.selectOption("dark:current");
  const defaults = await values();
  await base.selectOption("dark:aizome");
  await expect(preview).toHaveAttribute("data-ui-theme", "dark");
  expect(await accent.inputValue()).not.toBe(defaults[0]);

  await accentHex.fill("123456");
  await expect(accent).toHaveValue("#123456");
  await expect(preview).toHaveCSS("--ip-accent", "#123456");
  await accentHex.fill("xyz123");
  await accentHex.press("Tab");
  await expect(accentHex).toHaveAttribute("aria-invalid", "true");
  await expect(apply).toBeDisabled();
  await expect(preview).toHaveCSS("--ip-accent", "#123456");
  await accentHex.fill("123456");
  await expect(apply).toBeEnabled();

  await surfaceHex.fill("#392E44");
  await expect(surface).toHaveValue("#392e44");
  await expect(preview).toHaveCSS("--ip-surface", "#392e44");
  await sentHex.fill("#7DC4B1");
  await expect(sent).toHaveValue("#7dc4b1");
  await expect(previewOutgoing).toHaveCSS("background-color", customSentColor);
  await expect(outgoing).toHaveCSS("background-color", initialSentColor);
  const initialNoticeBackground = await previewSystem.evaluate((element) => getComputedStyle(element).backgroundColor);
  await tertiaryHex.fill("#F28AC4");
  await expect(tertiary).toHaveValue("#f28ac4");
  await expect(preview).toHaveCSS("--ip-tertiary", "#f28ac4");
  await expect(previewSystem).not.toHaveCSS("background-color", initialNoticeBackground);
  await expect(scope).not.toHaveCSS("--ip-tertiary", "#f28ac4");
  await expect(previewOutgoing).toHaveCSS("background-color", customSentColor);
  await textHex.fill("#F0E1DF");
  await expect(preview).toHaveCSS("--ip-text", "#f0e1df");

  const editedValues = await values();
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveAttribute("data-ui-palette", "custom");
  await expect(scope).toHaveCSS("--ip-text", "#f0e1df");
  await expect(scope).toHaveCSS("--ip-tertiary", "#f28ac4");
  await expect(outgoing).toHaveCSS("background-color", customSentColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.emulateMedia({ colorScheme: "light" });
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveCSS("--ip-surface", "#392e44");
  await expect(outgoing).toHaveCSS("background-color", customSentColor);

  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveCSS("--ip-tertiary", "#f28ac4");
  await expect(outgoing).toHaveCSS("background-color", customSentColor);
  await opener.click();
  expect(await values()).toEqual(editedValues);
  await expect(textHex).toHaveValue("#F0E1DF");
  await dialog.getByRole("button", { name: "Restaurar cores padrão", exact: true }).click();
  expect(await values()).toEqual(defaults);
  await expect(previewOutgoing).not.toHaveCSS("background-color", customSentColor);
  await expect(outgoing).toHaveCSS("background-color", customSentColor);
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await opener.click();
  expect(await values()).toEqual(editedValues);
});

test("a fonte e a cor do texto podem ser pré-visualizadas, aplicadas e restauradas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const fontResponses: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".woff2")) fontResponses.push(response);
  });
  await openLongAttendance(page);
  const message = page.locator(".ip-message-history .ip-message-text").first();
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const previewText = dialog.locator(".ip-sample-bubble").first();
  const font = dialog.getByRole("combobox", { name: "Fonte do texto", exact: true });
  const textHex = dialog.getByRole("textbox", { name: "HEX do texto", exact: true });
  const apply = dialog.getByRole("button", { name: "Aplicar", exact: true });
  const initial = await message.evaluate((element) => {
    const css = getComputedStyle(element);
    return { color: css.color, font: css.fontFamily };
  });
  const selectedColor = "rgb(53, 74, 98)";
  const localFonts = [
    { key: "plus-jakarta-sans", family: "Plus Jakarta Sans" },
    { key: "dm-sans", family: "DM Sans" },
    { key: "geist", family: "Geist" },
    { key: "source-sans-3", family: "Source Sans 3" },
    { key: "atkinson-hyperlegible-next", family: "Atkinson Hyperlegible Next" },
  ];
  const chosenFont = /^"?Plus Jakarta Sans"?(?:,|$)/;

  await opener.click();
  const options = font.getByRole("option");
  await expect(options).toHaveCount(localFonts.length + 1);
  await expect(options.first()).toHaveAttribute("value", "default");
  await expect(previewText).toHaveText("Qual o horário?");

  for (const { key, family } of localFonts) {
    await expect(options.filter({ hasText: family })).toHaveAttribute("value", key);
    await font.selectOption(key);
    await expect(previewText).toHaveCSS("font-family", new RegExp(`^"?${family}"?(?:,|$)`));
    for (const style of ["normal", "italic"]) {
      const loaded = await previewText.evaluate(async (element, { family, style }) => {
        const faces = await document.fonts.load(`${style} 400 14px "${family}"`, element.textContent ?? "");
        return faces.some((face) => face.status === "loaded" && face.family.replaceAll('"', "") === family);
      }, { family, style });
      expect(loaded, `A fonte ${family} (${style}) deve carregar para a amostra em português`).toBe(true);

      const matchingResponse = () => fontResponses.find((response) => {
        const url = new URL(response.url());
        return url.origin === "http://127.0.0.1:4210" && url.pathname.endsWith(`/fonts/${key}/${style}.woff2`);
      });
      await expect.poll(() => matchingResponse()?.status(), { message: `Arquivo WOFF2 local de ${family} (${style})` }).toBe(200);
      expect((await matchingResponse()!.body()).subarray(0, 4).toString("ascii")).toBe("wOF2");
    }
  }

  await font.selectOption("plus-jakarta-sans");
  await expect(previewText).toHaveCSS("font-family", chosenFont);
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: ".ip-sample-bubble" });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(fonts).toEqual([
      expect.objectContaining({ familyName: "Plus Jakarta Sans", isCustomFont: true }),
    ]);
    expect(fonts[0].glyphCount).toBeGreaterThan(0);
  } finally {
    await session.detach();
  }
  await expect(message).toHaveCSS("font-family", initial.font);
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(message).toHaveCSS("font-family", chosenFont);
  await expect(message).toHaveCSS("color", initial.color);

  await opener.click();
  await textHex.fill("#354a62");
  await expect(previewText).toHaveCSS("color", selectedColor);
  await expect(message).toHaveCSS("color", initial.color);
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(message).toHaveCSS("font-family", chosenFont);
  await expect(message).toHaveCSS("color", selectedColor);

  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(message).toHaveCSS("font-family", chosenFont);
  await expect(message).toHaveCSS("color", selectedColor);

  await opener.click();
  await expect(font).toHaveValue("plus-jakarta-sans");
  await expect(textHex).toHaveValue("#354A62");
  await font.selectOption("default");
  await dialog.getByRole("button", { name: "Restaurar cor do texto", exact: true }).click();
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(message).toHaveCSS("font-family", initial.font);
  await expect(message).toHaveCSS("color", initial.color);
});

test("a fonte antiga salva continua disponível até ser substituída", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("inpulse.ui-font") === null) localStorage.setItem("inpulse.ui-font", "georgia");
  });
  await openLongAttendance(page);
  const message = page.locator(".ip-message-history .ip-message-text").first();
  await expect(message).toHaveCSS("font-family", /^Georgia/);

  const opener = page.getByRole("button", { name: "Preferência de tema" });
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const font = dialog.getByRole("combobox", { name: "Fonte do texto", exact: true });
  await opener.click();
  await expect(font).toHaveValue("georgia");
  await expect(font.locator('optgroup[label="Preferência anterior"] option')).toHaveText("Georgia");
  await font.selectOption("dm-sans");
  await dialog.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(dialog).toBeHidden();

  await opener.click();
  await expect(font).toHaveValue("dm-sans");
  await expect(font.getByRole("option", { name: "Georgia", exact: true })).toHaveCount(0);
});

test("uma paleta personalizada antiga mantém a variante em uso ao reabrir o CRM", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("themePreference") === null) {
      localStorage.setItem("themePreference", "system");
      localStorage.setItem("inpulse.ui-theme-profile", "custom");
      localStorage.setItem("inpulse.ui-custom-palette", '{"accent":"#68488d","surface":"#786892"}');
    }
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await openLongAttendance(page);
  const scope = page.locator(".ip-ui").filter({ has: page.locator(".ip-message-history") });
  await expect(scope).toHaveAttribute("data-ui-palette", "custom");
  await expect(scope).toHaveCSS("--ip-surface", "#2d2c36");
  await expect(scope).toHaveCSS("--ip-tertiary", /^#[0-9a-f]{6}$/i);

  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await page.getByRole("button", { name: "Abrir conversa com Ana Souza", exact: true }).press("Enter");
  await expect(scope).toHaveAttribute("data-ui-theme", "dark");
  await expect(scope).toHaveCSS("--ip-surface", "#2d2c36");
  await page.getByRole("button", { name: "Preferência de tema" }).click();
  await expect(page.getByRole("radio", { name: "Personalizado", exact: true })).toBeChecked();
});

test("as opções de fundo aceitam teclado em uma tela estreita", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/tests/attendance-ui/index.html");
  const opener = page.getByRole("button", { name: "Preferência de tema" });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Aparência" });
  const shortcuts = dialog.getByRole("navigation", { name: "Seções de Aparência" });
  expect(await shortcuts.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
    await shortcuts.evaluate((element) => element.clientWidth),
  );
  const preview = dialog.getByRole("img", { name: /Prévia do atendimento/ });
  const customPalette = dialog.getByRole("radiogroup", { name: "Paleta", exact: true })
    .getByRole("radio", { name: "Personalizada", exact: true });
  await customPalette.check();
  expect(await customPalette.evaluate((input) => {
    const choice = input.closest("label")?.querySelector(".ip-appearance-choice");
    const check = choice?.querySelector(".ip-appearance-check");
    return Boolean(choice && check && check.getBoundingClientRect().right <= choice.getBoundingClientRect().right);
  })).toBe(true);
  const backgrounds = dialog.getByRole("radiogroup", { name: "Fundo da conversa" });
  await backgrounds.getByRole("radio", { name: "Neve", exact: true }).press("Space");
  await expect(backgrounds.getByRole("radio", { name: "Neve", exact: true })).toBeChecked();
  await expect(preview).toHaveAttribute("data-ui-wallpaper", "snow");
  const apply = dialog.getByRole("button", { name: "Aplicar", exact: true });
  await expect(apply).toBeInViewport();
  await apply.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
