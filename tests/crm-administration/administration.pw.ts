import { test, expect, type Page } from "@playwright/test";
const url = "/tests/crm-administration/index.html";
const snapshot = {
  customers: [{ CODIGO: "1", RAZAO: "Cliente Alfa", OPERADOR: "10", COD_CAMPANHA: "3" }],
  schedules: [
    {
      CODIGO: "7",
      CLIENTE: "1",
      CAMPANHA: "3",
      OPERADOR: "10",
      FIDELIZA: "S",
      DT_AGENDAMENTO: "2026-12-01 10:00:00",
    },
  ],
  loyalties: [
    { CODIGO: "5", CLIENTE: "1", CC_CODIGO: "3", OPERADOR_CRIACAO: "10", QTDE_FIDELIZAR: "8" },
  ],
  operators: [],
};
async function fixture(page: Page, unknown?: "transfer" | "release") {
  const calls: { path: string; headers: Record<string, string>; body: any }[] = [],
    state = { confirmed: false, active: "SIM", blockPending: true };
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname,
      body = request.postDataJSON();
    calls.push({ path, headers: request.headers(), body });
    let data: any = {};
    if (path.includes("/options/operators"))
      data = {
        items:
          new URL(request.url()).searchParams.get("activeOnly") === "true"
            ? [{ id: 20, name: "Destino", active: "SIM" }]
            : [
                { id: 10, name: "Origem", active: "SIM" },
                { id: 20, name: "Destino", active: "SIM" },
              ],
        hasMore: false,
        nextAfter: null,
      };
    else if (path.includes("/options/campaigns"))
      data = { items: [{ id: 3, name: "Campanha A" }], hasMore: false, nextAfter: null };
    else if (path.endsWith("/customers"))
      data = {
        items: [
          { id: 1, name: "Cliente Alfa", operatorId: 10, campaignId: 3 },
          { id: 2, name: "Cliente Beta", operatorId: 11, campaignId: 3 },
        ],
        hasMore: false,
        nextAfter: null,
      };
    else if (path.endsWith("/blocks"))
      data = {
        items: state.blockPending ? [
          {
            id: 4,
            blocked: "N",
            createdAt: "2026-11-03 10:00:00",
            scheduleId: 7,
            customerId: 1,
            customerName: "Cliente Alfa",
            campaignId: 3,
            campaignName: "Campanha A",
            result: 12,
          },
        ] : [],
        hasMore: false,
        nextAfter: null,
      };
    else if (path.endsWith("/transfers/preview"))
      data = {
        mode: "transfer",
        customerIds: body.customerIds,
        source: 10,
        destination: 20,
        version: "a".repeat(64),
        snapshot,
        executionAvailable: true,
        blockedReason: null,
        effects: {
          customers: snapshot.customers,
          schedules: snapshot.schedules,
          loyalties: snapshot.loyalties,
        },
        preserved: ["Histórico de atendimentos", "Contadores de fidelização"],
        scope: "Todos os vínculos da origem nos clientes selecionados, inclusive outras campanhas.",
      };
    else if (path.endsWith("/releases/preview"))
      data = {
        mode: "release",
        customerIds: [1],
        snapshot,
        version: "b".repeat(64),
        executionAvailable: true,
        blockedReason: null,
        effects: { loyalties: snapshot.loyalties, schedules: snapshot.schedules },
      };
    else if (path.endsWith("/blocks/preview"))
      data = {
        items: [{ id: 4 }],
        decision: body.decision,
        version: (body.decision === "approve" ? "c" : "d").repeat(64),
        executionAvailable: state.blockPending,
        blockedReason: state.blockPending ? null : "Solicitação já concluída.",
        effects: { changes: [
          {
            customerId: 1,
            customerName: "Cliente Alfa",
            beforeActive: state.active,
            afterActive: body.decision === "approve" ? "NAO" : state.active,
          },
        ] },
      };
    else if (path.includes("/operations/"))
      data = {
        operationId: path.split("/").at(-1),
        status: state.confirmed ? "applied" : "unconfirmed",
        ...(state.confirmed
          ? (path.includes("/transfers/") ? { transferId: 41 } : { affected: 1 })
          : { message: "Comprovante ainda não encontrado. Aguarde." }),
      };
    else if (path.endsWith("/items"))
      data = {
        items: [{ id: 1, name: "Cliente Alfa", campaignId: 3 }],
        hasMore: false,
        nextAfter: null,
      };
    else if (path.endsWith("/transfers") && request.method() === "GET")
      data = {
        items: [
          {
            id: 41,
            occurredAt: "2026-11-03 10:00:00",
            actorId: 99,
            sourceId: 10,
            sourceName: "Origem",
            destinationId: 20,
            destinationName: "Destino",
          },
        ],
        hasMore: false,
        nextAfter: null,
      };
    else if (path.endsWith("/transfers")) {
      if (unknown === "transfer") {
        await route.fulfill({
          status: 503,
          json: { outcome: "UNKNOWN", message: "Sem confirmação" },
        });
        return;
      }
      data = { operationId: body.operationId, status: "applied", transferId: 41 };
    } else if (path.endsWith("/releases") || /\/blocks\/(approve|reject)$/.test(path)) {
      if (unknown === "release") {
        await route.fulfill({
          status: 503,
          json: { outcome: "UNKNOWN", message: "Sem confirmação" },
        });
        return;
      }
      if (path.includes("/blocks/")) {
        state.blockPending = false;
        if (path.endsWith("/approve")) state.active = "NAO";
      }
      data = { operationId: body.operationId, status: "applied", affected: (body.customerIds ?? body.requestIds).length };
    } else throw new Error(`Unexpected API ${path}`);
    await route.fulfill({ json: { data } });
  });
  return { calls, state };
}
async function prepare(page: Page) {
  await page.getByRole("combobox", { name: "Operador de origem" }).click();
  await page.getByRole("option", { name: "Origem (#10)" }).click();
  await page.getByRole("combobox", { name: "Operador de destino" }).click();
  await page.getByRole("option", { name: "Destino (#20)" }).click();
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa", exact: true }).check();
  await page.getByRole("button", { name: "Revisar 1 selecionados" }).click();
  await expect(page.getByRole("heading", { name: "Prévia · Transferência" })).toBeVisible();
}
test("desktop transfer reviews exact links and sends one command with captured credentials", async ({
  page,
}) => {
  const { calls } = await fixture(page);
  await page.goto(url);
  await prepare(page);
  await expect(page.getByText("Contadores de fidelização", { exact: false })).toBeVisible();
  await page.screenshot({
    path: "test-results-crm-administration/desktop-preview.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Transferir clientes" }).dblclick();
  await expect(page.getByText(/Transferência #41 concluída/)).toBeVisible();
  const writes = calls.filter((call) => call.path.endsWith("/transfers"));
  expect(writes).toHaveLength(1);
  expect(writes[0].headers["authorization"]).toBe("Bearer token-a");
  expect(writes[0].headers["x-crm-instance"]).toBe("tenant-a");
  expect(writes[0].body).toMatchObject({
    customerIds: [1],
    source: 10,
    destination: 20,
    version: "a".repeat(64),
  });
  expect(writes[0].body.actorId).toBeUndefined();
});
test("mobile release reviews and executes a batch after one explicit confirmation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { calls } = await fixture(page);
  await page.goto(url);
  await page.getByRole("tab", { name: "Desfidelização", exact: true }).click();
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa", exact: true }).check();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Beta", exact: true }).check();
  await page.getByRole("button", { name: "Revisar 2 clientes" }).click();
  await expect(page.getByRole("table", { name: "Contadores de fidelização a zerar" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Agendas pendentes a mover para a agenda pública" })).toBeVisible();
  await page.screenshot({
    path: "test-results-crm-administration/mobile-release.png",
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const writes = () => calls.filter((call) => call.path.endsWith("/releases"));
  await page.getByRole("button", { name: "Desfidelizar", exact: true }).click();
  await expect(page.getByRole("dialog").getByText(/As agendas pendentes listadas vão para a agenda pública/)).toBeVisible();
  expect(writes()).toHaveLength(0);
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar desfidelização" }).dblclick({ force: true });
  await expect(page.getByText(/Desfidelização concluída\. 2 registros processados/)).toBeVisible();
  expect(writes()).toHaveLength(1);
  expect(writes()[0].body).toMatchObject({ customerIds: [1, 2], version: "b".repeat(64) });
});

for (const decision of [
  { path: "approve", noun: "aprovação", action: "Aprovar", afterActive: "NAO", afterLabel: "Inativo", version: "c" },
  { path: "reject", noun: "reprovação", action: "Reprovar", afterActive: "SIM", afterLabel: "Ativo", version: "d" },
]) {
  test(`a ${decision.noun} conclui o pedido e mostra a situação do cliente antes e depois`, async ({ page }) => {
    const { calls, state } = await fixture(page);
    await page.goto(url);
    await page.getByRole("tab", { name: "Clientes a bloquear", exact: true }).click();
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa", exact: true }).check();
    await page.getByRole("button", { name: `Prévia de ${decision.noun}`, exact: true }).click();
    await page.getByRole("button", { name: "Revisar 1 solicitação" }).click();
    const changes = page.getByRole("table", { name: "Situação dos clientes" }).getByRole("cell");
    await expect(changes.nth(1)).toHaveText("Ativo");
    await expect(changes.nth(2)).toHaveText(decision.afterLabel);
    await page.getByRole("button", { name: decision.action, exact: true }).click();
    const writes = () => calls.filter((call) => /\/blocks\/(approve|reject)$/.test(call.path));
    expect(writes()).toHaveLength(0);
    await page.getByRole("dialog").getByRole("button", { name: `Confirmar ${decision.noun}` }).click();
    await expect(page.getByText(new RegExp(`${decision.noun} concluída\\. 1 registro processado`, "i"))).toBeVisible();
    expect(writes()).toHaveLength(1);
    expect(writes()[0].path).toBe(`/api/crm-administration/blocks/${decision.path}`);
    expect(writes()[0].body).toMatchObject({ requestIds: [4], version: decision.version.repeat(64) });
    expect(state.active).toBe(decision.afterActive);
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await expect(page.getByText("Nenhum registro encontrado.")).toBeVisible();
  });
}

test("the individual release deep link only includes its customer and recovers a receipt after reload", async ({ page }) => {
  const { calls, state } = await fixture(page, "release");
  await page.goto(`${url}?desfidelizar=1`);
  await expect(page.getByRole("tab", { name: "Desfidelização" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Cliente #1 selecionado para desfidelização.")).toBeVisible();
  await page.getByRole("button", { name: "Revisar 1 cliente", exact: true }).click();
  await page.getByRole("button", { name: "Desfidelizar", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar desfidelização" }).click();
  await expect(page.getByText(/operação ficou sem confirmação/)).toBeVisible();
  const writes = calls.filter((call) => call.path.endsWith("/releases"));
  expect(writes).toHaveLength(1);
  expect(writes[0].body).toMatchObject({ customerIds: [1] });
  await page.reload();
  await expect(page.getByRole("button", { name: "Revisar 1 cliente", exact: true })).toBeDisabled();
  state.confirmed = true;
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText(/Desfidelização concluída\. 1 registro processado/)).toBeVisible();
  expect(calls.at(-1)?.path).toBe(`/api/crm-administration/releases/operations/${writes[0].body.operationId}`);
});
test("an unknown result survives reload and absent receipt never permits a new transfer", async ({
  page,
}) => {
  const { calls, state } = await fixture(page, "transfer");
  await page.goto(url);
  await prepare(page);
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Transferir clientes" }).click();
  await expect(page.getByRole("button", { name: "Consultar comprovante" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Consultar", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText("Comprovante ainda não encontrado. Aguarde.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Consultar", exact: true })).toBeDisabled();
  state.confirmed = true;
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText(/Transferência #41 confirmada/)).toBeVisible();
  expect(calls.filter((call) => call.path.endsWith("/transfers"))).toHaveLength(1);
});
test("changing tenant discards the old selection and common operators cannot access administration", async ({
  page,
}) => {
  const { calls } = await fixture(page);
  await page.goto(url);
  await prepare(page);
  await page.getByRole("button", { name: "Trocar tenant", exact: true }).click();
  await expect(page.getByRole("button", { name: "Confirmar transferência" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Operador de origem" })).toHaveValue("");
  await page.getByRole("button", { name: "Operador comum" }).click();
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  expect(calls.filter((call) => call.path.endsWith("/transfers"))).toHaveLength(0);
});
test("legacy documents can be consulted with client items and a clear current-catalog label", async ({
  page,
}) => {
  await fixture(page);
  await page.goto(url);
  await page.getByText("Consultar transferências registradas", { exact: true }).click();
  await page.getByRole("button", { name: "Consultar histórico", exact: true }).click();
  await expect(page.getByRole("table", { name: "Histórico de transferências" })).toContainText(
    "Origem (#10)",
  );
  await page.getByRole("button", { name: "Itens da transferência #41", exact: true }).click();
  await expect(
    page.getByRole("table", { name: "Itens da transferência", exact: true }),
  ).toContainText("Cliente Alfa (#1)");
  await expect(page.getByText(/Nomes e campanhas refletem o cadastro atual/)).toBeVisible();
});
