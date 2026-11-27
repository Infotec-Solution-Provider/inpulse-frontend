import { expect, test, type Locator, type Page } from "@playwright/test";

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
