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
  await page.goto("/odim?mode=send-template&contact=Usu%C3%A1rio%20da%20Silva");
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


test("WABA reapplies saved variable sources and allows explicit manual values without using examples as data", async ({ page }) => {
  const template = {
    ...waba, language: "pt_BR",
    text: "Olá {{1}}, sua entrega {{2}} é para {{3}}.",
    variableSources: ["contato_primeiro_nome", "manual", "cliente_razao"],
    raw: { components: [{
      type: "BODY", text: "Olá {{1}}, sua entrega {{2}} é para {{3}}.",
      example: { body_text: [["Mariana", "Pedido 42", "Empresa Exemplo"]] },
    }] },
  };
  await page.goto("/odim?mode=send-template&contact=Maria%20Ferreira");
  await page.evaluate((templates) => (window as any).flagTest.update({ templates }), [template]);
  await page.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: "pedido · pt_BR" }).click();
  const first = page.getByRole("textbox", { name: "Variável 1" });
  const second = page.getByRole("textbox", { name: "Variável 2" });
  const third = page.getByRole("textbox", { name: "Variável 3" });
  const send = page.getByRole("button", { name: "Enviar", exact: true });
  await expect(first).toHaveValue("Maria");
  await expect(second).toHaveValue("");
  await expect(second).toHaveAttribute("placeholder", "Pedido 42");
  await expect(third).toHaveValue("");
  await expect(send).toBeDisabled();
  await expect(page.getByText("Sem valor no cadastro. Você pode digitar na hora.")).toBeVisible();

  await page.getByRole("combobox", { name: "Origem da variável 3" }).click();
  await page.getByRole("option", { name: "Nome completo do contato" }).click();
  await expect(third).toHaveValue("Maria Ferreira");
  await page.getByRole("combobox", { name: "Origem da variável 1" }).click();
  await page.getByRole("option", { name: "Digitar na hora" }).click();
  await expect(first).toHaveValue("");
  await first.fill("Bia");
  await second.fill("{{1}} e $&");
  await expect(page.getByText("Olá Bia, sua entrega {{1}} e $& é para Maria Ferreira.")).toBeVisible();
  await send.click();
  expect(JSON.parse(await page.getByTestId("sent-template").innerText())).toMatchObject({
    templateVariables: { bodyValues: ["Bia", "{{1}} e $&", "Maria Ferreira"] },
    components: [],
  });
});
