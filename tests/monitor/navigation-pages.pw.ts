import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`acesso direto e navegação isolam consultas em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let conversations = 0;
    let telephony = 0;
    await page.addInitScript(() => sessionStorage.setItem("monitor-test:path", "/tenant-a/monitor/telephony"));
    await page.route("**/api/whatsapp/monitor/**", async route => {
      conversations++;
      await route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } });
    });
    await page.route("**/api/customers/monitor/telephony/**", async route => {
      telephony++;
      await route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20, summary: { customerCount: 0, overdueCount: 0 } } } });
    });
    await page.goto("/tests/monitor/index.html");
    await expect(page.getByRole("heading", { name: /Monitoria.*telefonia/i })).toBeVisible();
    await expect.poll(() => telephony).toBeGreaterThan(0);
    expect(conversations).toBe(0);
    if (viewport.width < 768) await page.getByRole("button", { name: "Abrir navegação" }).click();
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    const group = nav.getByRole("button", { name: "Monitoria", exact: true });
    if (await group.getAttribute("aria-expanded") !== "true") await group.click();
    await nav.getByRole("link", { name: "Conversas", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Monitoria de conversas" })).toBeVisible();
    await expect.poll(() => conversations).toBeGreaterThan(0);
    const before = telephony;
    await page.evaluate(() => window.monitorHarness.emit());
    await page.waitForTimeout(6000);
    expect(telephony).toBe(before);
    await page.goBack();
    await expect(page.getByRole("heading", { name: /Monitoria.*telefonia/i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /Monitoria.*telefonia/i })).toBeVisible();
  });
}

test("endereço antigo restaura telefonia sem consultar conversas", async ({ page }) => {
  let conversations = 0;
  await page.addInitScript(() => localStorage.setItem("monitor_tab:v1:tenant-a:1", "telephony"));
  await page.route("**/api/whatsapp/monitor/**", async route => { conversations++; await route.abort(); });
  await page.route("**/api/customers/monitor/telephony/**", async route => {
    await route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20, summary: { customerCount: 0, overdueCount: 0 } } } });
  });
  await page.goto("/tests/monitor/index.html");
  await expect(page.getByRole("heading", { name: /Monitoria.*telefonia/i })).toBeVisible();
  expect(conversations).toBe(0);
});

test("acesso direto a conversas não consulta telefonia", async ({ page }) => {
  let telephony = 0;
  await page.addInitScript(() => sessionStorage.setItem("monitor-test:path", "/tenant-a/monitor/conversations"));
  await page.route("**/api/customers/monitor/telephony/**", async route => { telephony++; await route.abort(); });
  await page.route("**/api/whatsapp/monitor/**", async route => {
    await route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } });
  });
  await page.goto("/tests/monitor/index.html");
  await expect(page.getByRole("heading", { name: "Monitoria de conversas" })).toBeVisible();
  expect(telephony).toBe(0);
});
