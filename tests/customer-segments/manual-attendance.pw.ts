import { expect, test } from "@playwright/test";

test("registers an avulso for Infotec in homolog and recovers an uncertain confirmation", async ({ page }) => {
  let operationId = "";
  let writes = 0;
  await page.route("**/api/customers/40/manual-attendance**", async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "content-type": "application/json" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...headers, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type, x-crm-instance" } });
    expect(request.headers()["x-crm-instance"]).toBe("infotec");
    if (request.method() === "POST") {
      writes += 1;
      operationId = request.postDataJSON().operationId;
      return route.fulfill({ status: 503, headers, body: JSON.stringify({ outcome: "UNKNOWN", message: "Confira a confirmação." }) });
    }
    if (request.url().endsWith(`/manual-attendance/${operationId}`)) return route.fulfill({ headers, body: JSON.stringify({ data: { status: "applied" } }) });
    return route.fulfill({ headers, body: JSON.stringify({ data: { campaigns: [{ id: 2, name: "Campanha" }], results: [{ id: 9, name: "Contato" }] } }) });
  });
  await page.goto("/tests/customer-segments/index.html?modal&manual-attendance=infotec");
  await page.getByRole("tab", { name: /Histórico/ }).click();
  await page.getByRole("button", { name: "Registrar atendimento" }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar atendimento" });
  await dialog.getByRole("combobox", { name: "Campanha" }).click();
  await page.getByRole("option", { name: "Campanha" }).click();
  await dialog.getByRole("combobox", { name: "Resultado" }).click();
  await page.getByRole("option", { name: "Contato" }).click();
  await dialog.getByLabel("Telefone").fill("51999999999");
  await dialog.getByLabel("Observação").fill("Contato efetuado");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("Confira a confirmação.")).toBeVisible();
  await dialog.getByRole("button", { name: "Consultar confirmação" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toBe(1);
});

test("keeps the registration button available only to an administrator in a supported tenant", async ({ page }) => {
  for (const query of ["manual-attendance=suprimaxxi", "manual-attendance=homolog"]) {
    await page.goto("/tests/customer-segments/index.html?modal&" + query);
    await page.getByRole("tab", { name: /Histórico/ }).click();
    await expect(page.getByRole("button", { name: "Registrar atendimento" })).toBeVisible();
  }
  for (const query of ["manual-attendance=infotec&operator", "manual-attendance=odim"]) {
    await page.goto("/tests/customer-segments/index.html?modal&" + query);
    await page.getByRole("tab", { name: /Histórico/ }).click();
    await expect(page.getByRole("button", { name: "Registrar atendimento" })).toHaveCount(0);
  }
});
