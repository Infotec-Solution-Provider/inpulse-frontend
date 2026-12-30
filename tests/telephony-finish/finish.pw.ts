import { test, expect, type Page } from "@playwright/test";
const options = {
  enabled: true,
  saleEnabled: true,
  observationRequired: true,
  priorityAllowed: true,
  operators: [{ id: 8, name: "Ana" }],
  results: [
    {
      id: 1,
      name: "Rediscar",
      COD_ACAO: 1,
      PROPOSTA: "NAO",
      CANCELAPROPOSTA: "NAO",
      EVENDA: "NAO",
    },
    { id: 2, name: "Delegar", COD_ACAO: 8, PROPOSTA: "NAO", CANCELAPROPOSTA: "NAO", EVENDA: "NAO" },
    { id: 3, name: "Venda", COD_ACAO: 20, PROPOSTA: "SIM", CANCELAPROPOSTA: "NAO", EVENDA: "SIM" },
    { id: 4, name: "Cliente a bloquear", COD_ACAO: 6, PROPOSTA: "NAO", CANCELAPROPOSTA: "NAO", EVENDA: "NAO" },
    { id: 5, name: "Contato realizado", COD_ACAO: 3, PROPOSTA: "NAO", CANCELAPROPOSTA: "NAO", EVENDA: "NAO" },
    { id: 6, name: "Agendar manual", COD_ACAO: 7, PROPOSTA: "NAO", CANCELAPROPOSTA: "NAO", EVENDA: "NAO" },
  ],
};
async function setup(
  page: Page,
  failDiscovery = false,
  unknown = false,
  override: Record<string, unknown> = {},
  query = "",
) {
  const commands: any[] = [];
  page.on("pageerror", (error) => {
    throw error;
  });
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("Maximum update"))
      throw Error(message.text());
  });
  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    const blockReceipt = override.blockApprovalRequired ? { blockRequestId: 73 } : {};
    if (url.endsWith("/finish-options"))
      return route.fulfill({
        status: failDiscovery ? 503 : 200,
        json: failDiscovery ? { message: "Unavailable" } : { data: { ...options, ...override } },
      });
    if (url.includes("/for-schedule/")) return route.fulfill({ json: { data: [] } });
    if (url.endsWith("/crm-proposals/results")) return route.fulfill({ json: { data: options.results } });
    if (route.request().method() === "PATCH") {
      commands.push(route.request().postDataJSON());
      return route.fulfill({
        status: unknown ? 503 : 200,
        json: unknown
          ? { code: "TELEPHONY_FINISH_UNKNOWN", outcome: "UNKNOWN" }
          : { data: { historyId: 1, successorScheduleId: 42, ...blockReceipt } },
      });
    }
    if (url.includes("/finish-v2/"))
      return route.fulfill({ json: { data: { status: "applied", receipt: blockReceipt } } });
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto("/tests/telephony-finish/index.html" + query);
  return commands;
}
async function result(page: Page, name: string) {
  await page.getByRole("combobox", { name: /^Resultado/ }).click();
  await page.getByRole("option", { name, exact: true }).click();
}
test("delegates with selected operator/date/observation and commits once", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
  const commands = await setup(page);
  await result(page, "Delegar");
  await page.getByLabel("Observação do atendimento").fill("Cliente pediu retorno.");
  await page.getByLabel("Delegar para").click();
  await page.getByRole("option", { name: "Ana" }).click();
  const agenda = page.getByRole("region", { name: "Agenda do operador" });
  await agenda.getByRole("button", { name: "14 0 ag.", exact: true }).click();
  await agenda.getByRole("button", { name: "11:30", exact: true }).click();
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({
    resultId: 2,
    delegateOperatorId: 8,
    scheduleDate: "2026-11-14T11:30",
    observation: "Cliente pediu retorno.",
  });
  await expect
    .poll(() => page.evaluate(() => window.finishHarness))
    .toMatchObject({ before: 1, committed: 1, legacy: 0 });
});
test("reserved compatibility flow sends the requested redial number", async ({ page }) => {
  await setup(page, false, false, { enabled: false, reserved: true });
  await result(page, "Rediscar");
  await page.getByLabel("Telefone para rediscar").click();
  await page.getByRole("option", { name: "(51) 9 8888-8888", exact: true }).click();
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.finishHarness.legacyExtensions))
    .toEqual({ redialPhone: "51988888888" });
});

for (const delegated of [false, true]) {
  test(`reserved compatibility flow requires a civil date for ${delegated ? "delegation" : "manual scheduling"}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
    await setup(page, false, false, { enabled: false, reserved: true });
    await result(page, delegated ? "Delegar" : "Agendar manual");
    const finish = page.getByRole("button", { name: "Finalizar", exact: true });
    await expect(finish).toBeDisabled();
    if (delegated) {
      await page.getByLabel("Delegar para").click();
      await page.getByRole("option", { name: "Ana", exact: true }).click();
    }
    const agenda = page.getByRole("region", { name: "Agenda do operador" });
    await agenda.getByRole("button", { name: "14 0 ag.", exact: true }).click();
    await agenda.getByRole("button", { name: "11:30", exact: true }).click();
    await finish.click();
    await expect.poll(() => page.evaluate(() => window.finishHarness.legacyResult))
      .toEqual({ resultId: delegated ? 2 : 6, scheduleDate: "2026-11-14T11:30" });
    expect(await page.evaluate(() => window.finishHarness.legacyExtensions))
      .toEqual(delegated ? { delegateOperatorId: 8 } : {});
  });
}

test("reserved compatibility flow accepts a result without a valid phone", async ({ page }) => {
  await setup(page, false, false, { enabled: false, reserved: true }, "?no-number");
  const finish = page.getByRole("button", { name: "Finalizar", exact: true });
  await result(page, "Rediscar");
  await expect(finish).toBeDisabled();
  await result(page, "Contato realizado");
  await finish.click();
  await expect.poll(() => page.evaluate(() => window.finishHarness.legacyResult?.resultId)).toBe(5);
  expect(await page.evaluate(() => window.finishHarness.legacyExtensions)).toEqual({});
});
test("failed discovery cannot fall back to legacy finalization", async ({ page }) => {
  const commands = await setup(page, true);
  await expect(
    page.getByText("Não foi possível conferir o fluxo de finalização. Reabra o atendimento."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  expect(commands).toHaveLength(0);
  expect(await page.evaluate(() => window.finishHarness.legacy)).toBe(0);
});
test("ambiguous response blocks repeat and confirms original receipt", async ({ page }) => {
  const commands = await setup(page, false, true);
  await result(page, "Rediscar");
  await page.getByLabel("Telefone para rediscar").click();
  await page.getByRole("option", { name: "(51) 9 8888-8888", exact: true }).click();
  await page.getByLabel("Observação do atendimento").fill("Retorno solicitado.");
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Conferir finalização" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Conferir finalização" }).click();
  await expect.poll(() => page.evaluate(() => window.finishHarness.committed)).toBe(1);
  expect(commands).toHaveLength(1);
  expect(commands[0]).toMatchObject({ resultId: 1, redialPhone: "51988888888" });
});
test("sale and proposal fields are required only by enabled tenant result", async ({ page }) => {
  const commands = await setup(page);
  await result(page, "Venda");
  await page.getByLabel("Observação do atendimento").fill("Venda confirmada.");
  await page.getByLabel("Valor da proposta (R$)").fill("150,25");
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByLabel("Descrição da venda").fill("Pedido fixture");
  await page.getByLabel("Valor da venda (R$)").fill("150,25");
  await page.getByLabel("Forma de pagamento").fill("PIX");
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({
    proposalValue: "150.25",
    sale: { description: "Pedido fixture", value: "150.25", paymentMethod: "PIX", proposalIds: [] },
  });
});
test("contact phase can require observation and remains usable on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const commands = await setup(page, false, false, {
    observationRequired: false,
    phaseRequired: true,
    phases: [{ id: 1, name: "Negociacao", observationRequired: "S" }],
  });
  await result(page, "Rediscar");
  await page.getByLabel("Fase do contato").click();
  await page.getByRole("option", { name: "Negociacao" }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await page.getByLabel("Observação do atendimento").fill("Retorno solicitado.");
  await expect(page.getByRole("button", { name: "Finalizar", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Finalizar", exact: true }).focus();
  await page.screenshot({ path: "test-results/telephony-finish-v2-mobile.png", fullPage: true,animations:"disabled" });
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0].phaseContactId).toBe(1);
});

for (const advanced of [false, true]) {
  for (const requireApproval of [false, true]) {
    test(`finalização ${advanced ? "v2" : "v1"} com fila de bloqueio ${requireApproval ? "ativa" : "desligada"}`, async ({ page }) => {
      const commands = await setup(page, false, false, {
        enabled: advanced,
        blockApprovalRequired: requireApproval,
        observationRequired: false,
      });
      await result(page, "Cliente a bloquear");
      const finish = page.getByRole("button", { name: "Finalizar", exact: true });
      const request = page.getByRole("checkbox", { name: "Solicitar bloqueio deste cliente" });
      const inactivate = page.getByRole("checkbox", { name: "Confirmo a inativação deste cliente" });
      if (requireApproval) {
        await expect(finish).toBeDisabled();
        await expect(inactivate).toHaveCount(0);
        await expect(page.getByText(/se um administrador aprovar/)).toBeVisible();
        await request.check();
      } else {
        await expect(request).toHaveCount(0);
        if (advanced) {
          await expect(finish).toBeDisabled();
          await inactivate.check();
        } else {
          await expect(inactivate).toHaveCount(0);
        }
      }
      await finish.click();
      if (advanced) {
        await expect.poll(() => commands.length).toBe(1);
        expect(commands[0]).toMatchObject({ resultId: 4, confirmInactivation: true, blockApprovalRequired: requireApproval });
        await expect.poll(() => page.evaluate(() => window.finishHarness.blockRequestId ?? null)).toBe(requireApproval ? 73 : null);
      } else {
        await expect.poll(() => page.evaluate(() => window.finishHarness.legacyExtensions)).toMatchObject({
          blockApprovalRequired: requireApproval,
        });
        expect(commands).toHaveLength(0);
      }
    });
  }
}

test("recupera a identificação da solicitação pelo comprovante da finalização v2", async ({ page }) => {
  const commands = await setup(page, false, true, { blockApprovalRequired: true, observationRequired: false });
  await result(page, "Cliente a bloquear");
  await page.getByRole("checkbox", { name: "Solicitar bloqueio deste cliente" }).check();
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await page.getByRole("button", { name: "Conferir finalização" }).click();
  await expect.poll(() => page.evaluate(() => window.finishHarness.blockRequestId)).toBe(73);
  expect(commands).toHaveLength(1);
});

test("bloqueia fora do horário do cliente e aguarda aceite da próxima janela", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
  const commands = await setup(page);
  await result(page, "Delegar");
  await page.getByLabel("Observação do atendimento").fill("Ligar no horário local.");
  await page.getByLabel("Delegar para").click();
  await page.getByRole("option", { name: "Ana" }).click();
  const agenda = page.getByRole("region", { name: "Agenda do operador" });
  await agenda.getByRole("button", { name: "14 0 ag.", exact: true }).click();
  await agenda.getByRole("button", { name: "09:00", exact: true }).click();
  const save = page.getByRole("button", { name: "Finalizar", exact: true });
  await expect(page.getByText("Fora do horário local de atendimento ao cliente.")).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(page.getByText(/Próxima opção no CRM/)).toContainText("16/11/2026 às 09:30");
  await page.getByRole("button", { name: "Usar este horário" }).click();
  await expect(agenda.getByRole("button", { name: "16 1 ag.", exact: true })).toBeVisible();
  await expect(agenda.getByRole("button", { name: "10:30", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(agenda.getByText(/ocupado/i)).toHaveCount(0);
  await expect(save).toBeEnabled();
  expect(commands).toHaveLength(0);
  await save.click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ delegateOperatorId: 8, scheduleDate: "2026-11-16T10:30" });
});

test.describe("WhatsApp com navegador em outro fuso", () => {
  test.use({ timezoneId: "America/Rio_Branco" });
  test("confere o operador do chat e envia o instante correspondente à hora sugerida no CRM", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
    await page.goto("/tests/telephony-finish/index.html?whatsapp");
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Agendar retorno" }).click();
    await page.getByRole("button", { name: "14 0 ag.", exact: true }).click();
    await page.getByLabel("Horário exato").fill("09:00");
    const save = page.getByRole("button", { name: "Finalizar", exact: true });
    await expect(page.getByText("Fora do horário local de atendimento ao cliente.")).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByRole("button", { name: "Usar este horário" }).click();
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.locator("body")).toHaveAttribute("data-instant", "2026-11-16T13:30:00.000Z");
  });
});

test("retorno incerto de conversa já fechada encerra a ação sem repetir o comando", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
  await page.goto("/tests/telephony-finish/index.html?whatsapp&lost");
  await page.getByRole("combobox", { name: /^Resultado/ }).click();
  await page.getByRole("option", { name: "Agendar retorno" }).click();
  await page.getByRole("button", { name: "14 0 ag.", exact: true }).click();
  await page.getByLabel("Horário exato").fill("10:30");
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-closed", "true");
  await expect(page.locator("body")).toHaveAttribute("data-instant", "2026-11-14T13:30:00.000Z");
});
