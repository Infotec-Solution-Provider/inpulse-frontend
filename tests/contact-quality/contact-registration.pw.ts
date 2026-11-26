import { expect, test } from "@playwright/test";

const route = "/tests/contact-quality/index.html?register";

test("formata telefone fixo digitado e envia o DDI com DDD 55", async ({ page }) => {
  await page.goto(route);
  const dialog = page.getByRole("dialog", { name: "Cadastrar Contato" });
  const box = await dialog.boundingBox();
  expect(box?.width).toBeGreaterThan(700);
  await dialog.getByRole("textbox", { name: /Nome/ }).fill("Contato de teste");
  const phone = dialog.getByRole("textbox", { name: /WhatsApp/ });
  expect(await phone.getAttribute("type")).toBe("tel");
  await phone.pressSequentially("5532345678");
  await expect(phone).toHaveValue("(55) 3234-5678");
  await expect(dialog.getByText("Formato válido")).toBeVisible();
  await phone.press("Enter");
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations")))
    .toEqual([["Contato de teste", "555532345678", [], undefined]]);
});

test("adapta o modal ao celular, mostra erros e aceita colar um celular com DDI", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await page.goto(route);
  const dialog = page.getByRole("dialog", { name: "Cadastrar Contato" });
  const name = dialog.getByRole("textbox", { name: /Nome/ });
  const phone = dialog.getByRole("textbox", { name: /WhatsApp/ });
  const submit = dialog.getByRole("button", { name: "Cadastrar" });
  const box = await dialog.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(360);
  expect(box?.height).toBeLessThanOrEqual(520);
  await name.fill("Contato de teste");
  await phone.fill("519876");
  await phone.blur();
  await expect(dialog.getByText("Confira o DDD e complete o número.")).toBeVisible();
  await expect(submit).toBeDisabled();
  await phone.fill("+1 202 555 0100");
  await expect(dialog.getByText("Use um telefone do Brasil (+55).")).toBeVisible();
  await expect(submit).toBeDisabled();
  await phone.fill("5551987654321");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await phone.fill("+55 (51) 98765-4321");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await phone.press("Backspace");
  await expect(phone).toHaveValue("(51) 9876-5432");
  await phone.press("1");
  await expect(phone).toHaveValue("(51) 98765-4321");
  await submit.click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "contactRegistrations")))
    .toEqual([["Contato de teste", "5551987654321", [], undefined]]);
});
