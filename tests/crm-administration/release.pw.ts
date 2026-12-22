import { test, expect, type Page } from "./fixture";

const url = "/tests/crm-administration/index.html";
const first = {
  id: 87235,
  name: "Solar do Vale",
  tradeName: "Solar",
  active: "SIM",
  operatorId: 14573,
  operatorName: "Clara Ramos",
  campaignId: 67182,
  campaignName: "Varejo",
  city: "Canoas",
  state: "RS",
  erp: "CX-77",
};
const second = { ...first, id: 87236, name: "Padaria do Bairro", tradeName: "Padaria" };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function setup(page: Page) {
  const previews: number[][] = [],
    writes: { customerIds: number[]; version: string }[] = [];
  const scopes: unknown[] = [];
  const state = { mismatch: false, ongoing: false, paused: false };
  const resumed = Promise.withResolvers<void>();
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request(),
      body = request.postDataJSON();
    const { pathname, searchParams } = new URL(request.url());
    const send = (data: unknown) => route.fulfill({ json: { data } });
    if (pathname.endsWith("/schedule-transfers"))
      return send({
        sources: [],
        operators: [],
        campaigns: [],
        settings: { rule: "preserve", revision: 1 },
      });
    if (pathname.endsWith("/options/operators"))
      return send({ items: [{ id: first.operatorId, name: first.operatorName }], hasMore: false });
    if (pathname.endsWith("/options/campaigns"))
      return send({ items: [{ id: first.campaignId, name: first.campaignName }], hasMore: false });
    if (pathname.endsWith("/customer-picker")) {
      scopes.push(body);
      return send({
        items: [{ ...second, historicalNames: [], count: 1 }],
        total: 1,
        pageSize: 25,
      });
    }
    if (pathname.endsWith("/customers")) {
      const next =
        searchParams.has("after") || searchParams.get("customerIds") === String(second.id);
      return send({
        items: [next ? second : first],
        nextAfter: next ? null : first.id,
        hasMore: !next,
      });
    }
    if (pathname.endsWith("/releases/preview")) {
      previews.push(body.customerIds);
      if (state.paused) await resumed.promise;
      const customers = [first, second].filter((row) => body.customerIds.includes(row.id));
      const loyalties = customers.map((row) => ({
        CODIGO: String(row.id + 80000),
        CLIENTE: String(row.id),
        OPERADOR_CRIACAO: "97237",
        QTDE_FIDELIZAR: "4",
      }));
      const schedules = customers.map((row) => ({
        CODIGO: String(row.id + 90000),
        CLIENTE: String(row.id),
        OPERADOR: "89333",
        CAMPANHA: "17791",
        DT_AGENDAMENTO: "2026-12-18 08:15:00",
      }));
      return send({
        mode: "release",
        customerIds: state.mismatch ? [second.id] : body.customerIds,
        executionAvailable: !state.ongoing,
        blockedReason: state.ongoing
          ? "Há um atendimento telefônico em andamento na seleção."
          : null,
        version: (customers.length === 1 ? "a" : "b").repeat(64),
        snapshot: {
          customers: customers.map((row) => ({ CODIGO: String(row.id), RAZAO: row.name })),
          operators: [
            { CODIGO: "97237", NOME: "Sérgio Nunes" },
            { CODIGO: "89333", NOME: "Paula Luz" },
          ],
          loyalties,
          schedules,
        },
        campaigns: [{ id: 17791, name: "Relacionamento" }],
        effects: { loyalties, schedules },
      });
    }
    if (pathname.endsWith("/releases")) {
      writes.push(body);
      return send({
        operationId: body.operationId,
        status: "applied",
        affected: body.customerIds.length,
      });
    }
    return route.abort();
  });
  return { previews, writes, scopes, state, resumed };
}

test("trocar de aba permite manter as marcações ou descartá-las sem gravar", async ({ page }) => {
  const { writes } = await setup(page);
  await page.goto(url + "?desfidelizar=" + first.id);
  const blocks = page.getByRole("tab", { name: "Clientes a bloquear" });
  const selected = page.getByLabel("Selecionar Solar do Vale");
  await expect(selected).toBeChecked();
  await blocks.click();
  const dialog = page.getByRole("dialog", { name: "Descartar a seleção?" });
  await expect(dialog).toContainText("Clientes a bloquear");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(selected).toBeChecked();
  await blocks.click();
  await button(page, "Descartar e continuar").click();
  await expect(blocks).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Desfidelização" }).click();
  await expect(selected).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test("desfidelização mantém marcações entre páginas e filtros e recalcula o lote antes de confirmar", async ({
  page,
}) => {
  const { previews, writes, scopes, state, resumed } = await setup(page);
  await page.goto(url);
  await page.getByRole("tab", { name: "Desfidelização" }).click();
  for (const [label, value] of [
    ["Operador", first.operatorName],
    ["Campanha", first.campaignName],
  ]) {
    await page.getByRole("combobox", { name: new RegExp(label) }).click();
    await page.getByRole("option", { name: value }).click();
  }
  await button(page, "Consultar").click();
  const list = page.getByRole("region", { name: "Clientes para desfidelização" });
  await expect(list).toContainText("Clara Ramos");
  await expect(list).toContainText("Varejo");
  await button(page, "Detalhes de Solar do Vale").click();
  await expect(list).toContainText("CX-77");
  await expect(list).not.toContainText(/87235|67182|14573/);
  await page.getByLabel("Selecionar Solar do Vale").check();
  await button(page, "Próxima página").click();
  await page.getByLabel("Selecionar Padaria do Bairro").check();
  await button(page, "Clientes").click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  await picker.getByRole("checkbox", { name: /Padaria do Bairro/ }).check();
  await expect(picker).not.toContainText("agendamento");
  await button(page, "Selecionar (1)").click();
  await expect(page.getByText("1 cliente fora do filtro de clientes")).toBeVisible();
  expect(scopes[0]).toMatchObject({
    mode: "release",
    operatorId: first.operatorId,
    campaignId: first.campaignId,
  });
  await button(page, "Revisar 2 clientes").click();
  await expect(page.getByText("Fora do filtro de clientes", { exact: true })).toBeVisible();
  const impact = page.getByRole("table", { name: /Agendas pendentes/ });
  await expect(impact).toContainText("Paula Luz");
  await expect(impact).toContainText("Relacionamento");
  await expect(impact).toContainText("18/12/2026 às 08:15");
  await expect(page.getByRole("table", { name: /Contadores/ })).toContainText("Sérgio Nunes");
  await expect(page.locator(".release-impact")).not.toContainText(/97237|89333|17791|87235/);
  state.paused = true;
  await button(page, "Retirar Solar do Vale").click();
  await expect(page.locator(".release-preview .ip-stable-content[inert]")).toContainText(
    "Solar do Vale",
  );
  await expect(button(page, "Desfidelizar")).toBeDisabled();
  resumed.resolve();
  await expect(button(page, "Desfidelizar")).toBeEnabled();
  await expect(impact).not.toContainText("Solar do Vale");
  expect(previews).toEqual([[first.id, second.id], [second.id]]);
  await button(page, "Desfidelizar").click();
  await expect(page.getByRole("dialog")).toContainText("Desfidelizar 1 cliente?");
  expect(writes).toHaveLength(0);
  await button(page, "Confirmar desfidelização").click();
  await expect(page.getByText(/Desfidelização concluída/)).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ customerIds: [second.id], version: "a".repeat(64) });
});

test("desfidelização bloqueia prévia divergente e informa atendimento em curso", async ({
  page,
}) => {
  const { state, writes } = await setup(page);
  state.mismatch = true;
  await page.goto(url + "?desfidelizar=" + first.id);
  await button(page, "Revisar 1 cliente").click();
  await expect(page.getByText(/não corresponde à seleção/)).toBeVisible();
  await expect(button(page, "Desfidelizar")).toBeDisabled();
  state.mismatch = false;
  state.ongoing = true;
  await button(page, "Tentar novamente").click();
  await expect(page.getByText(/atendimento telefônico em andamento/)).toBeVisible();
  await expect(button(page, "Desfidelizar")).toBeDisabled();
  expect(writes).toHaveLength(0);
});

test("atalho de desfidelização não seleciona outro cliente se a consulta não retornar o solicitado", async ({
  page,
}) => {
  const { previews, writes } = await setup(page);
  await page.goto(url + "?desfidelizar=" + second.id);
  await expect(page.getByText(/O cliente solicitado não está disponível/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Clientes para desfidelização" }),
  ).not.toContainText(first.name);
  await expect(button(page, "Revisar 0 clientes")).toBeDisabled();
  expect(previews).toHaveLength(0);
  expect(writes).toHaveLength(0);
});
