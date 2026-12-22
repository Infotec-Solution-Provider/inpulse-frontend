import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, kind: string, button = "Nova exceção") {
  await page.goto("/tests/crm-marketing/index.html?panel=exceptions&kind=" + kind);
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("dialog");
  return { dialog, save: dialog.getByRole("button", { name: "Salvar" }) };
}

async function lastWrite(page: Page) {
  await expect(page.getByText("Exceção salva.")).toBeVisible();
  return page.evaluate(() => (window as any).crmHarness.calls().at(-1));
}

test("city exception clears a previous selection on state change and preserves the original name", async ({
  page,
}) => {
  const { dialog, save } = await open(page, "cities", "Editar exceção São João");
  const state = dialog.getByRole("combobox", { name: /UF/ });
  const city = dialog.getByRole("combobox", { name: /Cidade/ });
  await expect(state).toHaveValue("");
  await expect(city).toHaveValue("São João");
  await expect(city).toBeDisabled();
  await expect(save).toBeDisabled();
  await state.fill("SC");
  await page.getByRole("option", { name: /Santa Catarina/ }).click();
  await expect(city).toHaveValue("");
  await city.fill("Blum");
  await expect(save).toBeDisabled();
  await page.getByRole("option", { name: "Blumenau" }).click();
  await state.fill("parana");
  await expect(save).toBeDisabled();
  await expect(city).toHaveValue("");
  await page.getByRole("option", { name: /Paraná/ }).click();
  await expect(city).toHaveValue("");
  await expect(save).toBeDisabled();
  await city.click();
  await expect(page.getByRole("option", { name: "Blumenau" })).toHaveCount(0);
  await page.getByRole("option", { name: "Curitiba" }).click();
  await save.click();
  expect((await lastWrite(page)).payload).toEqual({
    expected: { CIDADE: "São João" },
    changes: { CIDADE: "Curitiba" },
  });
});

test("state exception saves only the selected UF", async ({ page }) => {
  const { dialog, save } = await open(page, "states");
  await expect(dialog.getByRole("combobox")).toHaveCount(1);
  await dialog.getByRole("combobox").fill("Santa");
  await expect(save).toBeDisabled();
  await page.getByRole("option", { name: /Santa Catarina/ }).click();
  await save.click();
  expect((await lastWrite(page)).payload).toEqual({ ESTADO: "SC" });
});

test("customer exception keeps the historical ERP and rejects codes longer than 15 characters", async ({
  page,
}) => {
  const { dialog, save } = await open(page, "customers", "Editar exceção 0001");
  await expect(dialog.getByText("0001")).toBeVisible();
  await expect(save).toBeDisabled();
  await dialog.getByRole("button", { name: "Cliente", exact: true }).click();
  await page.getByRole("radio", { name: /Loja Norte/ }).check();
  await page.getByRole("button", { name: "Selecionar", exact: true }).click();
  await expect(dialog.getByText(/excede o limite de 15/)).toBeVisible();
  await expect(save).toBeDisabled();
  await dialog.getByRole("button", { name: "Cliente", exact: true }).click();
  await page.getByRole("radio", { name: /Loja Sul/ }).check();
  await page.getByRole("button", { name: "Selecionar", exact: true }).click();
  await save.click();
  expect((await lastWrite(page)).payload).toEqual({
    expected: { COD_ERP: "0001" },
    changes: { COD_ERP: "0009" },
  });
});

test("new segment exception starts empty and loads more options on scroll", async ({ page }) => {
  const { dialog, save } = await open(page, "segments");
  const field = dialog.getByRole("combobox", { name: "Segmento" });
  await expect(field).toHaveValue("");
  await expect(save).toBeDisabled();
  await field.click();
  await expect(page.getByRole("option")).toHaveCount(30);
  const listbox = page.getByRole("listbox");
  // A list may have a bounding box yet be clipped by the dialog before the user scrolls.
  await expect
    .poll(() =>
      listbox.evaluate((list) => {
        const { left, bottom, width } = list.getBoundingClientRect();
        return list.contains(document.elementFromPoint(left + width / 2, bottom - 6));
      }),
    )
    .toBe(true);
  await listbox.evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  await expect(page.getByRole("option", { name: "Atacado (88)" })).toBeVisible();
  await field.fill("88");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.getByRole("option", { name: "Atacado (88)" }).click();
  await expect(field).toHaveValue("Atacado (88)");
  await field.fill("inexistente");
  await expect(save).toBeDisabled();
  await field.press("Enter");
  await expect(dialog).toBeVisible();
  await field.fill("varejo");
  await page.getByRole("option", { name: "Varejo (1)" }).click();
  await save.click();
  expect((await lastWrite(page)).payload).toEqual({ SEGMENTO: 1 });
});

test("segment exception can retry a failed search without losing the query", async ({ page }) => {
  const { dialog, save } = await open(page, "segments");
  const field = dialog.getByRole("combobox", { name: "Segmento" });
  await page.evaluate(() => (window as any).crmHarness.fault("segment-search"));
  await field.fill("varejo");
  await expect(dialog.getByText(/Não foi possível carregar os segmentos/)).toBeVisible();
  await field.press("Escape");
  await dialog.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(field).toHaveValue("varejo");
  await expect(save).toBeDisabled();
  await field.click();
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.getByRole("option", { name: "Varejo (1)" }).click();
  await expect(save).toBeEnabled();
});

for (const original of [88, null]) {
  test(`segment exception preserves the original identity for ${original}`, async ({ page }) => {
    const { dialog, save } = await open(
      page,
      "segments",
      "Editar exceção " + (original ?? "sem valor"),
    );
    const field = dialog.getByRole("combobox", { name: "Segmento" });
    await expect(field).toHaveValue(original ? "Atacado (88)" : "");
    await expect(save).toBeDisabled();
    await field.fill("inexistente");
    await expect(page.getByText("Nenhum segmento encontrado")).toBeVisible();
    await field.fill("varejo");
    await page.getByRole("option", { name: "Varejo (1)" }).click();
    await save.click();
    expect((await lastWrite(page)).payload).toEqual({
      expected: { CODIGO: original ? 19 : 20, SEGMENTO: original },
      changes: { SEGMENTO: 1 },
    });
  });
}
