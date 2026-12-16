import { expect, test, type Page } from "@playwright/test";

async function preview(page: Page, scenario?: string) {
  await page.goto(`/tests/contact-quality/index.html?merge${scenario ? `&scenario=${scenario}` : ""}`);
  await page.getByLabel("Código do duplicado").fill("34");
  await page.getByLabel("Código do cadastro a manter").fill("35");
  await page.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(page.getByRole("region", { name: "Prévia da mescla" })).toContainText("70 mensagens");
}

test("prévia e confirmação mantêm o destino e mostram a sincronização pendente", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await preview(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const confirm = page.getByRole("button", { name: "Confirmar mescla" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel("Como você confirmou a identidade?").fill("Identidade confirmada no canal.");
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox").check();
  await confirm.click();
  await expect(page.getByRole("alert")).toContainText("A atualização do histórico na Monitoria está pendente.");
  expect(await page.evaluate(() => (window as any).contactFixture)).toMatchObject({
    refreshed: 1,
    posts: [
      { url: "/api/whatsapp/contacts/merge/preview", body: { sourceId: 34, targetId: 35 } },
      { url: "/api/whatsapp/contacts/merge", body: {
        sourceId: 34, targetId: 35, fingerprint: "fixture-preview", reason: "Identidade confirmada no canal.", confirmed: true,
      } },
    ],
  });
});

test("impedimentos e alterações de destino invalidam a confirmação", async ({ page }) => {
  await preview(page, "merge-blocked");
  await expect(page.getByText("Atendimentos em conflito")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar mescla" })).toBeDisabled();
  await page.getByLabel("Código do cadastro a manter").fill("36");
  await expect(page.getByRole("region", { name: "Prévia da mescla" })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).contactFixture.posts.length)).toBe(1);
});

test("conflito no servidor exige uma nova prévia", async ({ page }) => {
  await preview(page, "merge-stale");
  await page.getByLabel("Como você confirmou a identidade?").fill("Identidade confirmada no canal.");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirmar mescla" }).click();
  await expect(page.getByRole("alert")).toContainText("Os dados mudaram.");
  await expect(page.getByRole("button", { name: "Confirmar mescla" })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).contactFixture.refreshed)).toBe(0);
});

test("sem permissão ou capacidade efetiva o diálogo fica indisponível", async ({ page }) => {
  await page.goto("/tests/contact-quality/index.html?merge&no-admin");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).contactFixture.availabilityReads)).toBe(0);
  await page.goto("/tests/contact-quality/index.html?merge&scenario=merge-unavailable");
  await expect.poll(() => page.evaluate(() => (window as any).contactFixture.availabilityReads)).toBe(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
