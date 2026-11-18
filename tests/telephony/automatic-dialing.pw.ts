import { expect, test } from "@playwright/test";
import type {} from "./doubles";

const path = "/tests/telephony/index.html";
const confirmed = "Confirmar finalização de teste";

test("automatic registration respects OFF, impersonation, tab ownership and manual disconnect", async ({ page, context }) => {
  await page.goto(path + "?auto-connect&impersonating");
  await expect(page.getByRole("button", { name: "Abrir telefone" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.uaStarts)).toBe(0);

  await page.goto(path + "?auto-connect");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  const second = await context.newPage();
  await second.goto(path + "?auto-connect");
  await expect.poll(() => second.evaluate(() => window.phoneHarness.webrtcConfigReads)).toBe(0);
  await second.getByRole("button", { name: "Abrir telefone" }).click();
  await expect(second.getByText(/outra aba/)).toBeVisible();
  await second.close();
  await page.getByRole("button", { name: "Desconectar", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Abrir telefone" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.uaStarts)).toBe(0);
});

test("zero interval makes one call using the exact destination returned by the CRM", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime&next-now");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls)).toEqual(["sip:033334455@pbx.example.test"]);
  await expect(page.getByText(/Número discado: 033334455/)).toBeVisible();
  await page.getByRole("button", { name: confirmed }).click();
  expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
});

test("countdown can be cancelled and a changed candidate does not dial", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByText(/Próxima discagem: 033334455 em 5 s/)).toBeVisible();
  await page.getByRole("button", { name: "Cancelar próxima discagem" }).click();
  await expect(page.getByText(/Próxima discagem:/)).toHaveCount(0);
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);

  await page.goto(path + "?auto-connect&runtime&next-now&next-changed");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByRole("status").filter({ hasText: "A próxima ligação mudou." })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
});


test("an incoming call cancels the countdown without resuming it after hangup", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByText(/Próxima discagem:/)).toBeVisible();
  await page.evaluate(() => window.phoneLayoutHarness.incoming());
  await expect(page.getByText(/Próxima discagem:/)).toHaveCount(0);
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
});
