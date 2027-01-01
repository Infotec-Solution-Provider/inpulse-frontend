import { expect, test } from "@playwright/test";

test("combina seleção manual e regra no cadastro de carteira", async ({ page }) => {
  let saved: unknown;
  await page.route("**/api/wallets/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/manage")) return route.fulfill({ json: { data: [], nextCursor: null } });
    if (path.endsWith("/choices")) return route.fulfill({ json: { data: {
      sectors: [{ id: 7, name: "Vendas" }], roles: ["ADMIN"], users: [{ id: 2, name: "Ana" }]
    } } });
    const { userIds, rules } = route.request().postDataJSON();
    return route.fulfill({ json: { data: userIds.length || rules.length ? [{
      id: 2, name: "Ana", manual: userIds.includes(2), matchedRules: rules.length ? [1] : []
    }] : [] } });
  });
  await page.route("**/api/wallets", async route => {
    saved = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { data: { ...route.request().postDataJSON(), id: 1, memberCount: 1 } } });
  });
  await page.goto("/odim?mode=wallets");
  await page.getByRole("button", { name: "Nova carteira" }).click();
  await expect(page.getByText(/Carteira sem participantes ativos/)).toBeVisible();
  await page.getByRole("textbox", { name: "Nome", exact: false }).last().fill("Comercial");
  await page.getByLabel("Usuários específicos").fill("Ana");
  await page.getByRole("option", { name: "Ana" }).click();
  await page.getByRole("button", { name: "Adicionar regra" }).click();
  await page.getByLabel("Setor da regra 1").click();
  await page.getByRole("option", { name: "Vendas" }).click();
  await page.getByLabel("Perfil da regra 1").click();
  await page.getByRole("option", { name: "Administrador", exact: true }).click();
  const participant = page.locator("p").filter({ has: page.getByRole("button", { name: "Ana", exact: true }) });
  await expect(participant).toContainText("· seleção manual, regra 1");
  await expect(participant.getByRole("button")).toHaveAttribute("aria-haspopup", "dialog");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("cell", { name: "Comercial" })).toBeVisible();
  expect(saved).toEqual({ name: "Comercial", userIds: [2], rules: [{ sectorId: 7, role: "ADMIN" }] });
});
