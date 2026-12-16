import { expect, test, type Page } from "@playwright/test";

function agenda(page: Page) {
  return page.getByRole("region", { name: "Agenda do operador" });
}

async function chooseSchedule(page: Page, day: number, time: string) {
  const date = String(day).padStart(2, "0");
  await agenda(page).getByRole("button", { name: new RegExp(`^${date}(?:/11/2026| )`) }).click();
  await agenda(page).getByRole("button", { name: `${time} livre`, exact: true }).click();
}

test("telephone: uncertain finalization is checked by receipt without another write", async ({
  page,
}) => {
  await page.goto("/tests/crm-users/index.html?finish=telephone");
  await page.getByRole("combobox", { name: /^Resultado/ }).click();
  await page.getByRole("option", { name: "Finalizado", exact: true }).click();
  await page.evaluate(() => {
    window.userTest.finishFailure = 503;
  });
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Não foi possível confirmar");
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Conferir finalização", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("ainda não foi confirmada");
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.evaluate(() => {
    window.userTest.finishStatus = "applied";
  });
  await page.getByRole("button", { name: "Conferir finalização", exact: true }).click();
  const state = await page.evaluate(() => window.userTest);
  expect(state.finishRequests).toHaveLength(1);
  expect(state.finishRequests[0].operationId).toMatch(/^[0-9a-f-]{36}$/);
  expect(Number.isNaN(Date.parse(state.finishRequests[0].finishedAt))).toBe(false);
  expect(state.finishChecks).toEqual([
    state.finishRequests[0].operationId,
    state.finishRequests[0].operationId,
  ]);
  expect(state.closed).toBe(1);
});

test("telephone: validation rejection preserves operation identity and finish instant", async ({
  page,
}) => {
  await page.goto("/tests/crm-users/index.html?finish=telephone");
  await page.getByRole("combobox", { name: /^Resultado/ }).click();
  await page.getByRole("option", { name: "Finalizado", exact: true }).click();
  await page.evaluate(() => {
    window.userTest.finishFailure = 400;
  });
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Confira o resultado");
  await page.evaluate(() => {
    window.userTest.finishFailure = 0;
  });
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  const requests = await page.evaluate(() => window.userTest.finishRequests);
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
});

test("telephone: tenant change closes the original action without writing", async ({ page }) => {
  await page.goto("/tests/crm-users/index.html?finish=telephone");
  await page.getByRole("combobox", { name: /^Resultado/ }).click();
  await page.getByRole("option", { name: "Finalizado", exact: true }).click();
  await page.getByRole("button", { name: "Trocar tenant", exact: true }).click();
  await expect(page.getByText("Finalizar atendimento", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.userTest.finishRequests)).toEqual([]);
});

for (const mode of ["telephone", "chat"]) {
  const url = `/tests/crm-users/index.html?finish=${mode}`;
  test(`${mode}: changing to a finish result does not send an old scheduling date`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
    await page.goto(url);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Reagendar", exact: true }).click();
    await chooseSchedule(page, 20, "14:30");
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Finalizado", exact: true }).click();
    await expect(agenda(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    expect(await page.evaluate(() => window.userTest.finishes)).toEqual([
      { resultId: 1, scheduleDate: null },
    ]);
  });
  test(`${mode}: each rescheduling result requires a new explicit date`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
    await page.goto(url);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Reagendar", exact: true }).click();
    await chooseSchedule(page, 20, "14:30");
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Outro reagendamento", exact: true }).click();
    await expect(agenda(page).getByLabel("Horário exato")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
    await chooseSchedule(page, 21, "15:30");
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    const finishes = await page.evaluate(() => window.userTest.finishes);
    expect(finishes).toHaveLength(1);
    expect(finishes[0].resultId).toBe(3);
    expect(finishes[0].scheduleDate).toBeTruthy();
  });

  test(`${mode}: highlights holidays and explains why their times are blocked`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-21T14:00:00.000Z"));
    await page.goto(`${url}&holidays=blocked`);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Reagendar", exact: true }).click();

    const calendar = agenda(page);
    const holiday = calendar.getByRole("button", { name: "25/12/2026, Feriado: Natal", exact: true });
    const weekendHoliday = calendar.getByRole("button", { name: "26/12/2026, Feriado: Recesso natalino", exact: true });
    await expect(holiday).toHaveCSS("background-color", "rgb(255, 228, 230)");
    await expect(weekendHoliday).toHaveCSS("background-color", "rgb(255, 228, 230)");
    await expect(calendar.getByRole("button", { name: "27 0 ag.", exact: true })).toHaveCSS("background-color", "rgb(254, 249, 195)");
    await holiday.click();

    await expect(calendar.getByRole("alert")).toContainText("Feriado: Natal");
    await expect(calendar.getByRole("alert")).toContainText("A empresa não permite agendamentos em feriados.");
    await expect(calendar.getByLabel("Horário exato")).toBeDisabled();
    await expect(calendar.getByRole("button", { name: "14:30 livre", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
    expect(await page.evaluate(() => window.userTest.finishes)).toEqual([]);
  });

  test(`${mode}: an allowed holiday requires confirmation before finalizing`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-21T14:00:00.000Z"));
    await page.goto(`${url}&holidays=allowed`);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Reagendar", exact: true }).click();
    const calendar = agenda(page);
    await calendar.getByRole("button", { name: "25/12/2026, Feriado: Natal", exact: true }).click();
    await expect(calendar.getByRole("alert")).toContainText("A empresa permite agendamentos nesta data.");
    await calendar.getByRole("button", { name: "14:30 livre", exact: true }).click();
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    await expect(page.getByText("Confirme a finalização com agendamento no feriado.", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.userTest.finishes)).toEqual([]);
    await page.getByRole("button", { name: "Finalizar em feriado", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.userTest.finishes.length)).toBe(1);
    const [finish] = await page.evaluate(() => window.userTest.finishes);
    expect(finish.resultId).toBe(2);
    expect(finish.scheduleDate).toMatch(/^2026-12-25T/);
  });

  test(`${mode}: a policy change before confirming shows the holiday refusal without writing`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-21T14:00:00.000Z"));
    await page.goto(`${url}&holidays=allowed`);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Reagendar", exact: true }).click();
    const calendar = agenda(page);
    await calendar.getByRole("button", { name: "25/12/2026, Feriado: Natal", exact: true }).click();
    await calendar.getByRole("button", { name: "14:30 livre", exact: true }).click();
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    const confirm = page.getByRole("button", { name: "Finalizar em feriado", exact: true });
    await expect(confirm).toBeVisible();
    await page.evaluate(() => {
      window.userTest.blockHolidays = true;
    });
    await confirm.click();
    await expect(calendar.getByRole("alert")).toContainText("A empresa não permite agendamentos em feriados. Selecione outra data.");
    await expect(calendar.getByText("A empresa permite agendamentos nesta data.", { exact: true })).toHaveCount(0);
    await expect(calendar.getByLabel("Horário exato")).toBeDisabled();
    await expect(calendar.getByLabel("Horário exato")).toHaveValue("");
    await expect(confirm).toHaveCount(0);
    expect(await page.evaluate(() => window.userTest.finishes)).toEqual([]);
  });
}
