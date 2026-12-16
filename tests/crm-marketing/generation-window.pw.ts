import { expect, test, type Page } from "@playwright/test";
import type { CrmGenerationPreview } from "../../src/lib/sdk-local/crm-campaign-generation.client";

type BatchWindow = NonNullable<CrmGenerationPreview["scheduleWindow"]>;
const valid: BatchWindow = {
  enabled: true,
  allowed: true,
  reason: null,
  nextAt: null,
  offsets: [-2, 0, 1],
};

async function setSchedule(page: Page, value: BatchWindow) {
  await page.evaluate((schedule) => (window as any).crmHarness.setScheduleWindow(schedule), value);
}

async function openBatch(page: Page, schedule: BatchWindow) {
  await page.goto("/tests/crm-marketing/index.html?panel=configuration");
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  await page.getByLabel("Responsável pelos novos agendamentos", { exact: true }).fill("Ana");
  await page.getByRole("option", { name: "Ana (7)", exact: true }).click();
  const date = page.getByLabel("Data e hora no CRM", { exact: true });
  await date.fill("2026-10-20T00:30");
  await setSchedule(page, schedule);
  const inspect = page.getByRole("button", { name: "Prévia dos agendamentos", exact: true });
  await inspect.click();
  const generate = page.getByRole("button", { name: "Gerar próximos 3 de 3", exact: true });
  const empty = page.getByRole("button", { name: "Gerar agendamentos", exact: true });
  const accept = page.getByRole("button", { name: "Usar horário sugerido" });
  const confirm = page.getByRole("dialog").getByRole("button", { name: "Confirmar lote" });
  return { date, inspect, generate, empty, accept, confirm };
}

async function generationCalls(page: Page) {
  const calls: { name: string; payload: { scheduledAt: string } }[] = await page.evaluate(() =>
    (window as any).crmHarness.calls(),
  );
  return calls.filter(({ name }) => name === "generationPreview" || name === "generate");
}

test.use({ timezoneId: "Asia/Tokyo" });

test("explica os fusos e aguarda o aceite, outra prévia e a confirmação do lote", async ({
  page,
}) => {
  const { date, inspect, generate, empty, accept, confirm } = await openBatch(page, {
    ...valid,
    allowed: false,
    reason: "CUSTOMER_HOURS",
    nextAt: "2026-10-20T10:30:00",
  });
  await expect(generate).toBeDisabled();
  await expect(page.getByText("Fora do horário local de atendimento ao cliente.")).toBeVisible();
  await expect(page.getByText("CRM · 20/10/2026 às 00:30", { exact: true })).toBeVisible();
  await expect(page.getByText("Clientes (CRM −2 h) · 19/10/2026 às 22:30")).toBeVisible();
  await expect(page.getByText("Clientes (mesmo fuso do CRM) · 20/10/2026 às 00:30")).toBeVisible();
  await expect(page.getByText("Clientes (CRM +1 h) · 20/10/2026 às 01:30")).toBeVisible();
  await expect(page.getByText("CRM · 20/10/2026 às 10:30", { exact: true })).toBeVisible();
  await expect(page.getByText("Clientes (CRM −2 h) · 20/10/2026 às 08:30")).toBeVisible();
  await expect(date).toHaveValue(/^2026-10-20T00:30/);
  await accept.click();
  await expect(date).toHaveValue(/^2026-10-20T10:30/);
  await expect(empty).toBeDisabled();
  expect((await generationCalls(page)).map(({ name }) => name)).toEqual(["generationPreview"]);
  await setSchedule(page, valid);
  await inspect.click();
  await expect(page.getByText("Horário disponível para todo o lote.")).toBeVisible();
  await expect(page.getByText(/Horário preenchido/)).toHaveCount(0);
  await generate.click();
  expect((await generationCalls(page)).map(({ name }) => name)).toEqual([
    "generationPreview",
    "generationPreview",
  ]);
  await confirm.click();
  await expect(page.getByText("3 agendamentos gerados.", { exact: true })).toBeVisible();
  expect(
    (await generationCalls(page)).map(({ name, payload }) => [name, payload.scheduledAt]),
  ).toEqual([
    ["generationPreview", "2026-10-20 00:30:00"],
    ["generationPreview", "2026-10-20 10:30:00"],
    ["generate", "2026-10-20 10:30:00"],
  ]);
});

test("avisa quantos clientes usam Brasília sem bloquear um lote disponível", async ({ page }) => {
  const { generate } = await openBatch(page, { ...valid, fallbackCount: 2 });
  await expect(page.getByText("Usamos o horário de Brasília para 2 clientes sem localização identificada.")).toBeVisible();
  await expect(generate).toBeEnabled();
});

test("impede o lote sem fuso e não inventa um próximo horário", async ({ page }) => {
  const { generate, accept } = await openBatch(page, {
    ...valid,
    allowed: false,
    reason: "MISSING_TIME_ZONE",
    offsets: [],
  });
  await expect(page.getByText("Não foi possível calcular a hora local. Confira a cidade e a UF do cliente.")).toBeVisible();
  await expect(generate).toBeDisabled();
  await expect(accept).toHaveCount(0);
});

test("recusa na gravação invalida a prévia sem repetir o lote", async ({ page }) => {
  const { inspect, generate, empty, confirm } = await openBatch(page, valid);
  await page.evaluate(() => (window as any).crmHarness.fault("scheduleBlocked"));
  await generate.click();
  await confirm.click();
  await expect(page.getByText("O horário não está disponível para o lote.")).toBeVisible();
  await expect(empty).toBeDisabled();
  await expect(inspect).toBeEnabled();
  await setSchedule(page, { ...valid, allowed: false, reason: "OCCUPIED" });
  await inspect.click();
  await expect(page.getByText("O operador já tem um compromisso neste horário.")).toBeVisible();
  await expect(generate).toBeDisabled();
  expect((await generationCalls(page)).map(({ name }) => name)).toEqual([
    "generationPreview",
    "generate",
    "generationPreview",
  ]);
});
