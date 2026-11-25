import { expect, test } from "@playwright/test";

test("administrators can browse recent and historical updates and filter by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tests/crm-ui/index.html");
  const navigation = page.getByRole("navigation", { name: "Navegação principal" });
  const news = navigation.getByRole("link", { name: "Novidades", exact: true });
  await news.click();
  await expect(news).toHaveAttribute("aria-current", "page");

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Central de Novidades", level: 1 })).toBeVisible();
  const dates = main.locator("time[datetime]");
  const published = await dates.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("datetime") ?? ""),
  );
  expect(published.some((date) => date > "2026-08-06")).toBe(true);
  await expect(dates.filter({ hasText: "Implementação em " }).first()).toBeVisible();
  expect(published).toContain("2026-08-06");
  expect(published).toContain("2026-07-24");
  expect(published).toEqual([...published].sort().reverse());

  const categories = main.getByRole("group", { name: "Filtrar por categoria" });
  const corrections = categories.getByRole("button", { name: "Correções" });
  await corrections.focus();
  await page.keyboard.press("Enter");
  await expect(corrections).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("article").first()).toBeVisible();
  await expect(main.getByRole("article").getByText("Correção", { exact: true })).toHaveCount(
    await main.getByRole("article").count(),
  );
  await categories.getByRole("button", { name: "Todas" }).click();
  await expect(dates).toHaveCount(published.length);
});

test("direct access keeps news entries hidden from other roles", async ({ page }) => {
  await page.goto("/tests/crm-ui/index.html");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.crmUiTest.setRole("ACTIVE");
    window.crmUiTest.navigate("/tenant-a/changelog");
  });
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Novidades", exact: true })).toHaveCount(0);
});

test("the feed fits a narrow viewport and uses the CRM dark theme", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/tests/crm-ui/index.html");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await page.evaluate(() => window.crmUiTest.navigate("/tenant-a/changelog"));
  const main = page.getByRole("main");
  const firstEntry = main.getByRole("article").first();
  await expect(firstEntry).toBeVisible();
  expect(await main.evaluate((element) => element.scrollWidth)).toBe(
    await main.evaluate((element) => element.clientWidth),
  );
  await page.screenshot({ path: testInfo.outputPath("novidades-mobile.png") });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Preferência de tema", exact: true }).click();
  await page.getByRole("menuitem", { name: "Escuro", exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(firstEntry).toHaveCSS("background-color", "rgb(25, 26, 31)");
  const currentFilter = main.getByRole("button", { name: "Todas", exact: true });
  await expect(currentFilter).toHaveCSS("background-color", "rgb(196, 181, 253)");
  await expect(currentFilter).toHaveCSS("color", "rgb(36, 16, 61)");
  await page.screenshot({ path: testInfo.outputPath("novidades-desktop-escuro.png") });
});
