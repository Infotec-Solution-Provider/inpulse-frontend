import { test, expect, type Page } from "@playwright/test";
import {
  CUSTOM_PALETTE_KEY,
  THEME_PREFERENCE_KEY,
} from "../../src/lib/ui-system/theme-preference";

async function open(page: Page, width = 1440, meta = false) {
  await page.setViewportSize({ width, height: 900 });
  await page.route("**/api/whatsapp/monitor/**", (route) =>
    route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } }),
  );
  await page.goto(`/tests/monitor/index.html?homolog-no-flags${meta ? "&meta-navigation" : ""}`);
  if (width >= 1024)
    await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeAttached();
  else await expect(page.getByRole("button", { name: "Abrir navegação" })).toBeVisible();
}
for (const { layout, width } of [
  { layout: "expanded sidebar", width: 1440 },
  { layout: "compact sidebar", width: 1100 },
  { layout: "mobile drawer", width: 390 },
]) {
  test(`Material Rounded navigation icons are colored in the ${layout}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, width);
    if (width < 1024) await page.getByRole("button", { name: "Abrir navegação" }).click();

    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    const attendance = nav.getByRole("link", { name: "Área de Atendimento", exact: true });
    const customers = nav.getByRole("button", { name: "Clientes", exact: true });
    const settings = nav.getByRole("button", { name: "Configurações", exact: true });
    const attendanceIcon = attendance.locator('svg[data-navigation-icon="headset"]');
    const customersIcon = customers.locator('svg[data-navigation-icon="customers"]');
    const gearIcon = settings.locator('svg[data-navigation-icon="settings"]');

    await expect(attendanceIcon).toHaveCSS("fill", "rgb(20, 115, 79)");
    await expect(customersIcon).toHaveCSS("fill", "rgb(117, 84, 152)");
    await expect(attendanceIcon).toHaveCSS("width", "20px");
    await expect(attendanceIcon).toHaveCSS("height", "20px");
    await expect(attendanceIcon).toHaveClass(/MuiSvgIcon-root/);
    await expect(attendanceIcon).toHaveAttribute("aria-hidden", "true");
    await expect(attendanceIcon).toHaveAttribute("focusable", "false");
    await expect(gearIcon).toHaveAttribute("data-testid", "SettingsRoundedIcon");
    await expect(gearIcon).toHaveCSS("fill", "rgb(99, 89, 108)");
  });

  test(`Meta opens from Comunicação in the ${layout}`, async ({ page }) => {
    await open(page, width, true);
    if (width < 1024) await page.getByRole("button", { name: "Abrir navegação" }).click();
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav.getByRole("link", { name: "Meta", exact: true })).toHaveCount(0);
    await nav.getByRole("button", { name: "Comunicação", exact: true }).click();
    const meta = layout === "compact sidebar"
      ? page.getByRole("menu").getByRole("menuitem", { name: "Meta", exact: true })
      : page.locator("#navigation-communication").getByRole("link", { name: "Meta", exact: true });
    await expect(meta).toHaveAttribute("href", "/tenant-a/meta");
    await meta.click();
    await expect(page.getByLabel("Conteúdo legado")).toHaveAttribute("data-pathname", "/tenant-a/meta");
  });
}

test("navigation icons follow the dark theme and respect forced colors", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);

  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  const attendanceIcon = nav.getByRole("link", { name: "Área de Atendimento", exact: true })
    .locator('svg[data-navigation-icon="headset"]');
  const customersIcon = nav.getByRole("button", { name: "Clientes", exact: true })
    .locator('svg[data-navigation-icon="customers"]');
  await expect(attendanceIcon).toHaveCSS("fill", "rgb(131, 204, 171)");
  await expect(customersIcon).toHaveCSS("fill", "rgb(200, 173, 231)");

  await page.emulateMedia({ colorScheme: "dark", forcedColors: "active" });
  await expect.poll(() => attendanceIcon.evaluate((node) =>
    getComputedStyle(node).fill === getComputedStyle(node.parentElement!).color,
  )).toBe(true);
  await expect(attendanceIcon).not.toHaveCSS("fill", "rgb(131, 204, 171)");
});

test("navigation icons adapt to the different surfaces of a custom palette", async ({ page }) => {
  await page.addInitScript(({ preferenceKey, paletteKey }) => {
    localStorage.setItem(preferenceKey, "custom");
    localStorage.setItem(paletteKey, JSON.stringify({
      mode: "light",
      colors: { surface: "#14734f", surfaceMuted: "#808080", pressed: "#14734f", accentSoft: "#ffffff" },
    }));
  }, { preferenceKey: THEME_PREFERENCE_KEY, paletteKey: CUSTOM_PALETTE_KEY });
  await open(page);

  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  const attendance = nav.getByRole("link", { name: "Área de Atendimento", exact: true });
  const icon = attendance.locator('svg[data-navigation-icon="headset"]');
  await expect(icon).toHaveCSS("fill", "rgb(131, 204, 171)");

  await attendance.hover();
  await expect(attendance).toHaveCSS("background-color", "rgb(128, 128, 128)");
  await expect(icon).toHaveCSS("fill", "rgb(0, 0, 0)");

  await page.mouse.down();
  try {
    await expect(attendance).toHaveCSS("background-color", "rgb(20, 115, 79)");
    await expect(icon).toHaveCSS("fill", "rgb(131, 204, 171)");
  } finally {
    await page.mouse.move(1100, 500);
    await page.mouse.up();
  }
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/"));
  await expect(attendance).toHaveAttribute("aria-current", "page");
  await expect(attendance).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(icon).toHaveCSS("fill", "rgb(20, 115, 79)");
});

test("the reorganized menu links to tools, channels and AI settings", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tests/monitor/index.html?homolog-no-flags&menu-sections");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });

  await nav.getByRole("button", { name: "Ferramentas", exact: true }).click();
  const tools = page.locator("#navigation-tools");
  await expect(tools.getByRole("link", { name: "Disparos", exact: true })).toHaveAttribute(
    "href",
    "/tenant-a/tools/mass-messages",
  );
  await tools.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(tools.getByRole("link", { name: "Mail List", exact: true })).toHaveAttribute(
    "href",
    "/tenant-a/crm-imports",
  );
  await nav.getByRole("button", { name: "Comunicação", exact: true }).click();
  await expect(
    page.locator("#navigation-communication").getByRole("link", { name: "Canais", exact: true }),
  ).toHaveAttribute("href", "/tenant-a/channels");

  await nav.getByRole("button", { name: "Configurações", exact: true }).click();
  await nav.getByRole("button", { name: "IA", exact: true }).click();
  await expect(page.locator("#navigation-ai").getByRole("link")).toHaveText(["Agentes"]);
  const aiSettings = page
    .locator("#navigation-settings")
    .getByRole("link", { name: "Configurações IA", exact: true });
  await aiSettings.click();
  await expect(page.getByLabel("Conteúdo legado")).toHaveAttribute(
    "data-pathname",
    "/tenant-a/ai-settings",
  );
});

test("expanded groups do not navigate, show Cadastro first and preserve navigation on legacy content", async ({
  page,
}) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await nav.getByRole("button", { name: "Clientes", exact: true }).click();
  await expect(nav.getByRole("button", { name: "Clientes", exact: true })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.locator("#navigation-customers").getByRole("link").first()).toHaveText(
    "Cadastro",
  );
  await page
    .locator("#navigation-customers")
    .getByRole("link", { name: "Segmentos", exact: true })
    .click();
  await expect(page.getByLabel("Conteúdo legado")).toBeVisible();
  await expect(nav.getByRole("button", { name: "Clientes", exact: true })).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Segmentos");
});
test("compact menu drills down and returns by keyboard without hover", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Recolher navegação" }).click();
  await page.getByRole("button", { name: "Usuários", exact: true }).click();
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitem", { name: "Vendas", exact: true }).click();
  await expect(
    page.getByRole("menuitem", { name: "Catálogo de vendas", exact: true }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "Voltar para Usuários", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Expedientes", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Usuários", exact: true })).toBeFocused();
});
test("query-specific exception links select a single leaf and its ancestors", async ({ page }) => {
  await open(page);
  await page.evaluate(() =>
    window.monitorHarness.navigate("/tenant-a/crm-exceptions?kind=segments"),
  );
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(nav.getByRole("button", { name: "Campanhas", exact: true })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(nav.getByRole("button", { name: "Exceções", exact: true })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Segmentos");
});
test("mobile navigation closes after selecting a destination and does not overflow", async ({
  page,
}) => {
  await open(page, 390);
  await page.getByRole("button", { name: "Abrir navegação" }).click();
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await nav.getByRole("button", { name: "Clientes", exact: true }).click();
  await nav.getByRole("link", { name: "Segmentos", exact: true }).click();
  await expect(page.getByRole("button", { name: "Abrir navegação" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
