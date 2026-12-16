import { expect, test } from "@playwright/test";
import { hexToRgb } from "@mui/material/styles";
import { uiPalette } from "../../src/lib/ui-system/tokens";
import { CHANGELOG_ENTRIES } from "../../src/app/(private)/[instance]/changelog/changelog-data";

for (const homolog of [true, false]) {
  test(`as notas de homologação respeitam o ambiente na lista e na busca (homolog=${homolog})`, async ({
    page,
    baseURL,
  }) => {
    const hostname = homolog
      ? "homolog.infotecrs.inf.br"
      : "homolog.infotecrs.inf.br.example.invalid";
    const origin = `https://${hostname}`;
    // Keep real browser hostname detection while serving only the local test application.
    await page.route(`${origin}/**`, async (route) => {
      const { pathname, search } = new URL(route.request().url());
      const response = await route.fetch({ url: `${baseURL}${pathname}${search}` });
      await route.fulfill({ response });
    });
    await page.goto(`${origin}/tests/crm-ui/index.html?changelog-preview&changelog-corrections=true`);
    await page.getByRole("link", { name: "Novidades", exact: true }).click();
    const main = page.getByRole("main");
    const visibleEntries = CHANGELOG_ENTRIES.filter((entry) =>
      (homolog || !entry.homologOnly) && (!entry.instances || entry.instances.includes("tenant-a")),
    );
    const count = visibleEntries.length + (homolog ? 1 : 0);
    await expect(main.getByRole("article")).toHaveCount(count);
    await expect(main.getByRole("status")).toHaveText(`${count} atualizações encontradas`);
    await expect(main.getByRole("heading", { name: "Fundos de conversa no Atendimento" }))
      .toHaveCount(homolog ? 1 : 0);
    await main.getByRole("button", { name: "Melhorias", exact: true }).click();
    await main
      .getByRole("searchbox", { name: "Buscar nas novidades" })
      .fill("Entrega demonstrativa de homologação");
    const article = main.getByRole("article");
    await expect(article).toHaveCount(homolog ? 1 : 0);
    await expect(main.getByRole("status")).toHaveText(
      homolog ? "1 atualização encontrada" : "Nenhuma atualização encontrada.",
    );
    if (homolog) {
      await expect(article.getByText("Em homologação", { exact: true })).toBeVisible();
      await expect(
        article.getByText("Se ainda não estiver habilitado, solicite a ativação."),
      ).toBeVisible();
    }
  });
}

test("administrators can browse recent and historical updates and filter by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tests/crm-ui/index.html?changelog-corrections=true");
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

test("search finds terms across the title and description and combines them with the category", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tests/crm-ui/index.html?changelog-corrections=true");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await page.evaluate(() => window.crmUiTest.navigate("/tenant-a/changelog"));

  const main = page.getByRole("main");
  const search = main.getByRole("searchbox", { name: "Buscar nas novidades" });
  await expect(search).toBeVisible();
  const articles = main.getByRole("article");
  const initialCount = await articles.count();
  await search.fill("  WHATSAPP   REACOES  ");
  await expect.poll(() => articles.count()).toBeLessThan(initialCount);
  const matchedCount = await articles.count();
  expect(matchedCount).toBeGreaterThan(1);
  await expect(main.getByRole("status")).toHaveText(`${matchedCount} atualizações encontradas`);
  const newReaction = main.getByRole("heading", { name: "Reações em conversas individuais" });
  const reactionFix = main.getByRole("heading", {
    name: "Atualização das reações do WhatsApp oficial",
  });
  await expect(newReaction).toBeVisible();
  await expect(reactionFix).toBeVisible();

  const categories = main.getByRole("group", { name: "Filtrar por categoria" });
  await categories.getByRole("button", { name: "Novidades" }).click();
  await expect(reactionFix).toHaveCount(0);
  await expect(newReaction).toBeVisible();
  await expect(articles.getByText("Novidade", { exact: true })).toHaveCount(await articles.count());

  await search.fill("item sem correspondencia");
  await expect(main.getByRole("status")).toHaveText("Nenhuma atualização encontrada.");
  await expect(articles).toHaveCount(0);
  await main.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(categories.getByRole("button", { name: "Todas" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(articles).toHaveCount(initialCount);
});

for (const parameter of ["", "?changelog-corrections=false"]) {
  test(`oculta correções na categoria Todas e na busca com parâmetro ${parameter ? "desativado" : "ausente"}`, async ({
    page,
  }) => {
    await page.goto(`/tests/crm-ui/index.html${parameter}`);
    await page.getByRole("link", { name: "Novidades", exact: true }).click();

    const main = page.getByRole("main");
    const articles = main.getByRole("article");
    const count = CHANGELOG_ENTRIES.filter((entry) => !entry.homologOnly && entry.category !== "correcao").length;
    await expect(main.getByRole("button", { name: "Correções", exact: true })).toHaveCount(0);
    await expect(articles).toHaveCount(count);
    await expect(articles.getByText("Correção", { exact: true })).toHaveCount(0);
    await expect(main.getByRole("status")).toHaveText(`${count} atualizações encontradas`);

    await main.getByRole("searchbox", { name: "Buscar nas novidades" })
      .fill("Atualização das reações do WhatsApp oficial");
    await expect(articles).toHaveCount(0);
    await expect(main.getByRole("status")).toHaveText("Nenhuma atualização encontrada.");
  });
}

test("direct access keeps news entries hidden from other roles", async ({ page }) => {
  await page.goto("/tests/crm-ui/index.html");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.crmUiTest.setRole("ACTIVE");
    window.crmUiTest.navigate("/tenant-a/changelog");
  });
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Buscar nas novidades" })).toHaveCount(0);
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
  await page.getByRole("radio", { name: "Escuro", exact: true }).check();
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Aparência" })).toHaveCount(0);
  await expect(firstEntry).toHaveCSS("background-color", hexToRgb(uiPalette.dark.surface));
  const currentFilter = main.getByRole("button", { name: "Todas", exact: true });
  await expect(currentFilter).toHaveCSS("background-color", hexToRgb(uiPalette.dark.accent));
  await expect(currentFilter).toHaveCSS("color", hexToRgb(uiPalette.dark.onAccent));
  await page.screenshot({ path: testInfo.outputPath("novidades-desktop-escuro.png") });
});

test("the changelog announces product updates without identifying customers", async ({ page }) => {
  await page.goto("/tests/crm-ui/index.html");
  await expect(page.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await page.evaluate(() => window.crmUiTest.navigate("/tenant-a/changelog"));

  const entries = page.getByRole("main").getByRole("article");
  const activationNotice = "Se ainda não estiver habilitado, solicite a ativação.";
  const sip = entries.filter({
    has: page.getByRole("heading", { name: "Configuração de ramais SIP no CRM" }),
  });
  await expect(sip.getByText(activationNotice)).toBeVisible();

  const navigation = entries.filter({
    has: page.getByRole("heading", { name: "Navegação personalizável" }),
  });
  await expect(navigation.getByText(activationNotice)).toHaveCount(0);

  await expect(entries.filter({ hasText: /\b(Infotec|Odim|Exatron|Suprimaxxi)\b/i })).toHaveCount(
    0,
  );
});
