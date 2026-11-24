import { expect, test } from "@playwright/test";

const waba = {
  id: "pedido", name: "pedido", source: "waba", status: "APPROVED", category: "UTILITY",
};
const header = { type: "HEADER", text: "De {{1}}", example: { header_text: ["atendente_nome"] } };
const portuguese = {
  ...waba, language: "pt_BR", text: "Pedido {{2}} de {{1}}. Obrigado, {{1}}!",
  raw: { components: [
    header,
    {
      type: "BODY", text: "Pedido {{2}} de {{1}}. Obrigado, {{1}}!",
      example: { body_text: [["contato_primeiro_nome", "Pedido 42"]] },
    },
  ] },
};
const english = {
  ...waba, language: "en_US", text: "Your order arrived.",
  raw: { components: [{ type: "BODY", text: "Your order arrived." }] },
};
const gupshup = {
  id: "gupshup-1", name: "legado", language: "pt_BR", source: "gupshup", status: "APPROVED",
  category: "UTILITY", text: "Código {{1}}", raw: {},
};

test("WABA sends entered body values per language and preserves legacy payloads", async ({ page }) => {
  await page.goto("/odim?mode=send-template");
  await page.evaluate((templates) => (window as any).flagTest.update({ templates }), [portuguese, english, gupshup]);
  const selector = page.getByRole("combobox", { name: "Template" });
  await selector.click();
  await page.getByRole("option", { name: "pedido · pt_BR" }).click();
  const first = page.getByRole("textbox", { name: "Variável 1" });
  const second = page.getByRole("textbox", { name: "Variável 2" });
  const send = page.getByRole("button", { name: "Enviar", exact: true });
  await expect(first).toHaveValue("Usuário");
  await expect(second).toHaveValue("");
  await expect(second).toHaveAttribute("placeholder", "Pedido 42");
  await expect(page.getByText("Pedido {{2}} de Usuário. Obrigado, Usuário!")).toBeVisible();
  await second.fill("   ");
  await expect(send).toBeDisabled();
  await first.fill("Ana");
  await second.fill("  #71");
  await expect(page.getByText(/Pedido\s+#71 de Ana\. Obrigado, Ana!/)).toBeVisible();
  await send.click();
  const sent = page.getByTestId("sent-template");
  expect(JSON.parse(await sent.innerText())).toMatchObject({
    template: { language: "pt_BR" },
    templateVariables: { atendente_nome: "atendente", bodyValues: ["Ana", "  #71"] },
  });

  await selector.fill("pedido");
  await page.getByRole("option", { name: "pedido · en_US" }).click();
  await expect(first).toHaveCount(0);
  await send.click();
  const wabaWithoutParameters = JSON.parse(await sent.innerText());
  expect(wabaWithoutParameters.template.language).toBe("en_US");
  expect(wabaWithoutParameters.templateVariables).not.toHaveProperty("bodyValues");

  await selector.fill("legado");
  await page.getByRole("option", { name: "legado", exact: true }).click();
  await first.fill("ABCD");
  await send.click();
  const gupshupPayload = JSON.parse(await sent.innerText());
  expect(gupshupPayload.components).toEqual(["ABCD"]);
  expect(gupshupPayload.templateVariables).not.toHaveProperty("bodyValues");
});
