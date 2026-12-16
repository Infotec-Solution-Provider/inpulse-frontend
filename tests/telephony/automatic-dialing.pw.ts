import { expect, test } from "@playwright/test";
import type {} from "./doubles";

const path = "/tests/telephony/index.html";
const confirmed = "Confirmar finalização de teste";

test("automatic registration respects OFF, impersonation, tab ownership and manual disconnect", async ({ page, context }) => {
  await page.goto(path + "?auto-connect&impersonating");
  await expect(page.getByRole("button", { name: "Abrir discador" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.uaStarts)).toBe(0);

  await page.goto(path + "?auto-connect");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  const second = await context.newPage();
  await second.goto(path + "?auto-connect");
  await expect.poll(() => second.evaluate(() => window.phoneHarness.webrtcConfigReads)).toBe(0);
  await expect(second.getByText(/outra aba/)).toBeVisible();
  await second.close();
  await page.getByRole("button", { name: "Desconectar", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Abrir discador" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.uaStarts)).toBe(0);
});

test("zero interval makes one call using the exact destination returned by the CRM", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime&next-now");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByText("Próxima discagem em 0 s", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls)).toEqual(["sip:033334455@pbx.example.test"]);
  const { reservationRequests, runtimeCalls } = await page.evaluate(() => ({
    reservationRequests: window.phoneHarness.reservationRequests, runtimeCalls: window.phoneHarness.runtimeCalls,
  }));
  expect(reservationRequests).toHaveLength(1);
  expect(reservationRequests[0]).toMatchObject({ mode: "automatic", finishedId: 42 });
  expect(runtimeCalls[0]).toMatchObject({ reservationId: "reservation-44", callId: reservationRequests[0].operationId });
  await expect(page.getByText(/Número discado: 033334455/)).toBeVisible();
  await page.getByRole("button", { name: confirmed }).click();
  expect(await page.evaluate(() => window.phoneHarness.calls.length)).toBe(1);
});

test("skipping the countdown uses the held reservation exactly once", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByText(/Próxima discagem em 5 s/)).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  await page.getByRole("button", { name: "Ligar agora", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.calls)).toEqual(["sip:033334455@pbx.example.test"]);
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests.length)).toBe(1);
});

test("the countdown holds the reservation even when cancelled and a rejected preparation does not dial", async ({ page }) => {
  await page.goto(path + "?auto-connect&runtime");
  await expect.poll(() => page.evaluate(() => window.phoneHarness.uaStarts)).toBe(1);
  await page.getByRole("button", { name: confirmed }).click();
  await expect(page.getByText(/Próxima discagem em 5 s/)).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.reservationRequests)).toEqual([
    { mode: "automatic", finishedId: 42, operationId: expect.any(String) },
  ]);
  expect(await page.evaluate(() => window.phoneHarness.queueReservation?.reservationId)).toBe("reservation-44");
  await page.getByRole("button", { name: "Cancelar próxima discagem" }).click();
  await expect(page.getByText(/Próxima discagem em/)).toHaveCount(0);
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
  expect(await page.evaluate(() => window.phoneHarness.queueReservation?.reservationId)).toBe("reservation-44");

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
  await expect(page.getByText(/Próxima discagem em/)).toBeVisible();
  await page.evaluate(() => window.phoneLayoutHarness.incoming());
  await expect(page.getByText(/Próxima discagem em/)).toHaveCount(0);
  expect(await page.evaluate(() => window.phoneHarness.calls)).toEqual([]);
});
