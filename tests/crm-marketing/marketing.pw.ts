import { expect, test } from "@playwright/test";
const base = "/tests/crm-marketing/index.html";
test("creates a campaign with an automatic code, preserved nullable defaults and no writable SQL", async ({
  page,
}) => {
  await page.goto(base);
  await expect(page.getByText("Campanha A", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nova campanha", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Código", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Campanha nova");
  await expect(dialog.getByLabel("Seleção da campanha")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls.at(-1)).toMatchObject({
    name: "create",
    instance: "tenant-a",
    token: "token-a",
    payload: { NOME: "Campanha nova", DATA_INI: null },
  });
  expect(calls.at(-1).payload).not.toHaveProperty("CODIGO");
  expect(calls.at(-1).payload.SQL_CAMPANHA).toBeUndefined();
  await page.screenshot({
    path: "test-results-crm-marketing/crm-marketing-desktop.png",
    fullPage: true,
  });
});
test("conflict keeps the draft and requires explicit authoritative reload", async ({ page }) => {
  await page.goto(base);
  await page.getByRole("button", { name: "Editar Campanha A", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Rascunho");
  await page.evaluate(() => (window as any).crmHarness.fault("conflict"));
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(dialog.getByLabel("Nome", { exact: false }).first()).toHaveValue("Rascunho");
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Conferir dados", exact: true }).click();
  await expect(dialog.getByLabel("Nome", { exact: false }).first()).toHaveValue("Campanha A");
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeEnabled();
});
test("ambiguous applied write survives closing and reopening until read confirmation", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("button", { name: "Editar Campanha A", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Aplicada");
  await page.evaluate(() => (window as any).crmHarness.fault("unknown"));
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Nova campanha", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Conferir dados", exact: true }).click();
  await expect(page.getByRole("dialog").getByLabel("Nome", { exact: false }).first()).toHaveValue(
    "Aplicada",
  );
});
test("a token change during a pending write keeps the original token and blocks another write", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("button", { name: "Editar Campanha A", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Atualizada");
  await page.evaluate(() => (window as any).crmHarness.fault("delay"));
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "refreshed-token"));
  await page.evaluate(() => (window as any).crmHarness.release());
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).find(
      (call: any) => call.name === "patch",
    ).token,
  ).toBe("token-a");
});
test("changing tenant discards the old editor and cannot apply a late old write", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("button", { name: "Editar Campanha A", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Antiga");
  await page.evaluate(() => (window as any).crmHarness.fault("delay"));
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-b", "token-b"));
  await page.evaluate(() => (window as any).crmHarness.release());
  await expect(page.getByText("Campanha B", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Antiga", { exact: true })).toHaveCount(0);
});
test("creates a result and displays its generated code without requesting input", async ({ page }) => {
  await page.goto(`${base}?panel=results`);
  await page.getByRole("button", { name: "Novo resultado", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Código", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Resultado novo");
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Resultado novo" });
  await expect(row.getByRole("cell", { name: /^\d+$/ })).toBeVisible();
  const calls = await page.evaluate(() => (window as any).crmHarness.calls());
  expect(calls.at(-1).payload).not.toHaveProperty("CODIGO");
});
test("result editor searches supported CRM actions and keeps explicit outcome flags", async ({ page }) => {
  await page.goto(`${base}?panel=results`);
  await page.getByRole("button", { name: "Editar Contato", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Nome da ação")).toHaveCount(0);
  const action = dialog.getByRole("combobox", { name: "Ação do CRM", exact: true });
  await action.fill("20");
  await expect(page.getByRole("option").first()).toHaveAccessibleName("Reagendar em 4 ou 40 dias (20)");
  await action.press("Enter");
  await expect(action).toHaveValue("Reagendar em 4 ou 40 dias (20)");
  await action.fill("10");
  await page.getByRole("option", { name: "Concluir sem reagendar (10)", exact: true }).click();
  await expect(dialog.getByText("Finaliza a ligação sem gerar um novo agendamento telefônico.")).toBeVisible();
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Concluir sem reagendar (10)" })).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).at(-1).payload,
  ).toMatchObject({
    changes: { COD_ACAO: 10 },
    expected: { ECONTATO: "SIM", EVENDA: null, COD_ACAO: null },
  });
});
test("editing a name preserves historical CRM and WhatsApp actions", async ({ page }) => {
  await page.goto(`${base}?panel=results`);
  await page.getByRole("button", { name: "Editar Histórico", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Ação do CRM", { exact: true })).toHaveValue("Ação anterior (97)");
  await dialog.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await expect(dialog.getByLabel("Ação no WhatsApp", { exact: true })).toHaveValue("Ação anterior (old-action)");
  await dialog.getByLabel("Nome", { exact: false }).first().fill("Novo nome");
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  const payload = (await page.evaluate(() => (window as any).crmHarness.calls())).at(-1).payload;
  expect(payload.changes).toEqual({ NOME: "Novo nome" });
  expect(payload.expected).toMatchObject({ COD_ACAO: 97, NOME_ACAO: "Código antigo", WHATS_ACAO: "old-action" });
});
test("canceling proposals clears conflicting flags and preserves unrelated selections", async ({ page }) => {
  await page.goto(`${base}?panel=results`);
  await page.getByRole("button", { name: "Editar Contato", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const sale = dialog.getByRole("group", { name: "Venda", exact: true });
  await sale.getByRole("button", { name: "Sim", exact: true }).click();
  await dialog.getByRole("button", { name: "Propostas e pedidos" }).click();
  await dialog.getByLabel("Cancelar proposta", { exact: true }).click();
  await page.getByRole("option", { name: "Sim", exact: true }).click();
  const no = sale.getByRole("button", { name: "Não", exact: true });
  await expect(no).toHaveAttribute("aria-pressed", "true");
  await expect(no).toBeDisabled();
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
  const payload = (await page.evaluate(() => (window as any).crmHarness.calls())).at(-1).payload;
  expect(payload.changes).toEqual({ CANCELAPROPOSTA: "SIM", EPEDIDO: "NAO", EVENDA: "NAO" });
});
test("customer exceptions preserve ERP zeroes and support delete", async ({ page }) => {
  await page.goto(`${base}?panel=exceptions`);
  await page.getByRole("tab", { name: "Clientes", exact: true }).click();
  await page.getByRole("button", { name: "Nova exceção", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cliente", exact: true }).click();
  await page.getByRole("button", { name: "Filtros avançados" }).click();
  await expect(page.getByLabel("Código ERP no cadastro")).toHaveCount(0);
  await page.getByLabel("Código ERP", { exact: true }).fill("0009");
  await page.getByRole("radio", { name: /Loja Sul/ }).check();
  await page.getByRole("button", { name: "Selecionar", exact: true }).click();
  await expect(dialog.getByText("0009", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).crmHarness.calls())).toContainEqual({
    name: "customerPicker",
    instance: "tenant-a",
    token: "token-a",
    payload: { mode: "release", filters: { erpCode: "0009", hasErpCode: "yes" }, page: 1 },
  });
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Exceção salva.")).toBeVisible();
  await page.getByRole("button", { name: "Excluir exceção 0009", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Exceção excluída.")).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).filter(
      (call: any) => call.name === "createException",
    )[0].payload,
  ).toEqual({ COD_ERP: "0009" });
});
test("exception ambiguity gate survives switching tabs", async ({ page }) => {
  await page.goto(`${base}?panel=exceptions`);
  await page.getByRole("button", { name: "Nova exceção", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: /UF/ }).click();
  await page.getByRole("option", { name: /Santa Catarina/ }).click();
  await dialog.getByRole("combobox", { name: /Cidade/ }).fill("Join");
  await page.getByRole("option", { name: "Joinville" }).click();
  await page.evaluate(() => (window as any).crmHarness.fault("unknown"));
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await page.getByRole("tab", { name: "Estados", exact: true }).click();
  await page.getByRole("tab", { name: "Cidades", exact: true }).click();
  await expect(page.getByRole("button", { name: "Nova exceção", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Conferir dados", exact: true }).click();
  await expect(dialog.getByRole("combobox", { name: /Cidade/ })).toHaveValue("Joinville");
  await expect(dialog.getByRole("combobox", { name: /UF/ })).toHaveValue("");
  expect((await page.evaluate(() => (window as any).crmHarness.calls())).at(-1).payload).toEqual({
    CIDADE: "Joinville",
  });
});
test("configuration requires a preview before persisting structured criteria", async ({ page }) => {
  await page.goto(`${base}?panel=configuration`);
  await expect(page.getByRole("button", { name: "Salvar critérios", exact: true })).toBeDisabled();
  await page.getByLabel("Situação dos clientes", { exact: true }).click();
  await page.getByRole("option", { name: "Inativos", exact: true }).click();
  await page.getByRole("combobox", { name: "Estado", exact: true }).fill("sc");
  await page.getByRole("option", { name: "Santa Catarina", exact: true }).click();
  await page.getByRole("button", { name: "Prévia do público", exact: true }).click();
  await expect(page.getByText("3 clientes na prévia", { exact: true })).toBeVisible();
  await page
    .getByRole("heading", { name: "Configurar campanha 10", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results-crm-marketing/crm-marketing-configuration.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Salvar critérios", exact: true }).click();
  await expect(
    page.getByText("Critérios salvos. A lista está marcada para geração."),
  ).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).find(
      (call: any) => call.name === "configure",
    ).payload.criteria,
  ).toMatchObject({ active: "NAO", state: "SC" });
});
test("unsaved configuration criteria survive a token refresh", async ({ page }) => {
  await page.goto(`${base}?panel=configuration`);
  await page.getByLabel("Situação dos clientes", { exact: true }).click();
  await page.getByRole("option", { name: "Inativos", exact: true }).click();
  await page.evaluate(() => (window as any).crmHarness.switchAuth("tenant-a", "refreshed-token"));
  await expect(page.getByRole("combobox", { name: /Situação dos clientes/ })).toHaveText(
    "Inativos",
  );
});
test("generation previews a responsible user and sends only the guarded eligible batch", async ({
  page,
}) => {
  await page.goto(`${base}?panel=configuration`);
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  await page.getByLabel("Responsável pelos novos agendamentos", { exact: true }).fill("Ana");
  await page.getByRole("option", { name: "Ana (7)", exact: true }).click();
  await page.getByLabel("Data e hora no CRM", { exact: true }).fill("2026-10-20T09:00");
  await page.getByRole("button", { name: "Prévia dos agendamentos", exact: true }).click();
  await expect(page.getByText("Novos elegíveis: 3", { exact: true })).toBeVisible();
  await expect(page.getByText("Este lote: 3 agendamentos", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Gerar próximos 3 de 3", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar lote", exact: true })
    .click();
  await expect(page.getByText("3 agendamentos gerados.", { exact: true })).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).find(
      (call: any) => call.name === "generate",
    ).payload,
  ).toMatchObject({
    operatorId: 7,
    expectedCount: 3,
    scheduledAt: "2026-10-20 09:00:00",
    expected: { GERADO_LISTA: "NAO" },
  });
});
test("campaign generation accepts a corrected date after the calendar blocks the reviewed batch", async ({ page }) => {
  await page.goto(`${base}?panel=configuration`);
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  await page.getByLabel("Responsável pelos novos agendamentos", { exact: true }).fill("Ana");
  await page.getByRole("option", { name: "Ana (7)", exact: true }).click();
  const date = page.getByLabel("Data e hora no CRM", { exact: true });
  await date.fill("2026-10-20T09:00");
  const preview = page.getByRole("button", { name: "Prévia dos agendamentos", exact: true });
  await preview.click();
  await page.evaluate(() => (window as any).crmHarness.fault("holiday"));
  await page.getByRole("button", { name: "Gerar próximos 3 de 3", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar lote", exact: true }).click();
  await expect(page.getByText("A empresa não permite agendamentos em feriados.")).toBeVisible();
  await expect(page.getByText("Revisão do próximo lote")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Conferir geração", exact: true })).toHaveCount(0);
  await date.fill("2026-10-21T09:00");
  await preview.click();
  await page.getByRole("button", { name: "Gerar próximos 3 de 3", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar lote", exact: true }).click();
  await expect(page.getByText("3 agendamentos gerados.", { exact: true })).toBeVisible();
});

test("ordering moves controlled criteria and preserves the full original snapshot", async ({
  page,
}) => {
  await page.goto(`${base}?panel=ordering`);
  await page
    .getByRole("button", { name: "Subir Ordem de cadastro na campanha", exact: true })
    .click();
  await page.getByRole("button", { name: "Salvar ordem", exact: true }).click();
  await expect(page.getByText("Ordem dos critérios salva.")).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).at(-1).payload,
  ).toMatchObject({
    criteria: ["CADASTRO", "POTENCIAL"],
    expected: { CODIGO: 5, ORDENACAO_APENAS_CIDADE: "N" },
  });
});
test("generation handles larger audiences as explicit batches and never replays an unknown batch", async ({
  page,
}) => {
  await page.goto(`${base}?panel=configuration`);
  await page.evaluate(() => (window as any).crmHarness.setGenerationRemaining(4001));
  await page.getByRole("tab", { name: "Operação", exact: true }).click();
  await page.getByLabel("Responsável pelos novos agendamentos", { exact: true }).fill("Ana");
  await page.getByRole("option", { name: "Ana (7)", exact: true }).click();
  await page.getByLabel("Data e hora no CRM", { exact: true }).fill("2026-10-20T09:00");
  await page.getByRole("button", { name: "Prévia dos agendamentos", exact: true }).click();
  await page.getByRole("button", { name: "Gerar próximos 2.000 de 4.001", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar lote", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Gerar próximos 2.000 de 2.001", exact: true }),
  ).toBeEnabled();
  const first = (await page.evaluate(() => (window as any).crmHarness.calls())).filter(
    (call: any) => call.name === "generate",
  );
  expect(first).toHaveLength(1);
  expect(first[0].payload).toMatchObject({
    expectedCount: 2000,
    expected: { alreadyLinkedCount: 2, eligibleCount: 4001 },
  });
  await page.getByRole("button", { name: "Gerar próximos 2.000 de 2.001", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar lote", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Gerar próximos 1 de 1", exact: true }),
  ).toBeEnabled();
  await page.evaluate(() => (window as any).crmHarness.fault("unknown"));
  await page.getByRole("button", { name: "Gerar próximos 1 de 1", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar lote", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Conferir geração", exact: true })).toBeVisible();
  expect(
    (await page.evaluate(() => (window as any).crmHarness.calls())).filter(
      (call: any) => call.name === "generate",
    ),
  ).toHaveLength(3);
  await page.getByRole("button", { name: "Conferir geração", exact: true }).click();
  await expect(page.getByText(/Uma geração já foi concluída/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Prévia dos agendamentos", exact: true }),
  ).toBeEnabled();
});
test("mobile and dark editors keep controls inside the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}?panel=results&dark=1`);
  await page.getByRole("button", { name: "Editar Contato", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
  await expect(page.locator(".MuiDialog-container")).toHaveCSS("opacity", "1");
  const bounds = await page.getByRole("dialog").boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "test-results-crm-marketing/crm-marketing-mobile-dark.png",
    fullPage: true,
  });
});
test("landscape keeps the result form footer reachable without covering the editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(`${base}?panel=results`);
  await page.getByRole("button", { name: "Editar Contato", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
  await page
    .getByRole("dialog")
    .getByLabel("Nome", { exact: false })
    .first()
    .fill("Contato paisagem");
  await page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cadastro salvo.")).toBeVisible();
});
