import { test, expect, type Page } from "./fixture";

const first = {
  id: 4511,
  blocked: "N",
  createdAt: "2026-12-10 14:35:00",
  scheduleId: 13050,
  customerId: 23751,
  customerName: "Estação Comércio",
  operatorName: "Lara Alves",
  campaignId: 7014,
  campaignName: "Relacionamento",
  result: 6701,
  resultName: "Pedido de bloqueio",
  active: "SIM",
  city: "Porto Alegre",
  state: "RS",
};
const second = { ...first, id: 4512, createdAt: "2026-12-15 10:05:00", scheduleId: 13051 };
const other = {
  ...first,
  id: 4513,
  scheduleId: 13052,
  customerId: 23752,
  customerName: "Mercado Central",
  active: "NAO",
};
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function openQueue(page: Page) {
  const writes: { requestIds: number[]; version: string; path: string }[] = [];
  let release: () => void;
  const pauseReject = new Promise<void>((resolve) => {
    release = resolve;
  });
  const state = { stale: false, blocked: false };
  const scope: Record<string, unknown>[] = [];
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const body = request.postDataJSON();
    const send = (data: unknown) => route.fulfill({ json: { data } });
    if (pathname.endsWith("/schedule-transfers"))
      return send({
        sources: [],
        campaigns: [],
        operators: [],
        settings: { rule: "preserve", revision: 0 },
      });
    if (pathname.endsWith("/options/campaigns"))
      return send({ items: [{ id: first.campaignId, name: first.campaignName }], nextAfter: null });
    if (pathname.endsWith("/customer-picker")) {
      scope.push(body);
      return send({
        items: [{ id: other.customerId, name: other.customerName, historicalNames: [], count: 1 }],
        total: 1,
        pageSize: 25,
      });
    }
    if (pathname.endsWith("/blocks")) {
      if (
        searchParams.get("customerIds") === String(other.customerId) ||
        searchParams.get("after") === String(second.id)
      )
        return send({ items: [other], nextAfter: null, hasMore: false });
      return send({ items: [first, second], nextAfter: second.id, hasMore: true });
    }
    if (pathname.endsWith("/blocks/preview")) {
      if (body.decision === "reject") await pauseReject;
      const items = [first, second, other].filter((r) => body.requestIds.includes(r.id));
      const changes = Array.from(new Map(items.map((r) => [r.customerId, r])).values()).map(
        (r) => ({
          customerId: r.customerId,
          customerName: r.customerName,
          beforeActive: r.active,
          afterActive: body.decision === "approve" ? "NAO" : r.active,
        }),
      );
      return send({
        decision: body.decision,
        executionAvailable: !state.blocked,
        blockedReason: state.blocked ? "Atendimento de origem em andamento." : null,
        items: state.stale ? items.map((r) => ({ ...r, scheduleId: r.scheduleId + 1 })) : items,
        effects: { changes },
        version: (body.decision === "approve" ? "c" : "d").repeat(64),
      });
    }
    if (/\/blocks\/(approve|reject)$/.test(pathname)) {
      writes.push({ ...body, path: pathname });
      return send({
        operationId: body.operationId,
        status: "applied",
        affected: body.requestIds.length,
      });
    }
    throw Error("Rota inesperada " + pathname);
  });
  await page.goto("/tests/crm-administration/index.html?dark");
  await page.getByRole("tab", { name: "Clientes a bloquear" }).click();
  await button(page, "Consultar").click();
  await expect(page.getByRole("checkbox", { name: /Selecionar Estação/ })).toHaveCount(2);
  return { writes, scope, state, release: () => release() };
}

test("dois pedidos do mesmo cliente têm decisões por solicitação e impacto por cadastro", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { writes, release } = await openQueue(page);
  await expect(page.getByText("Lara Alves").first()).toBeVisible();
  await expect(page.getByText("Pedido de bloqueio").first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/23751|6701|7014|13050|4511/);
  await page.getByRole("checkbox", { name: "Selecionar solicitações desta página" }).check();
  await button(page, "Revisar 2 solicitações").click();
  const table = page.getByRole("table", { name: "Situação dos clientes" });
  await expect(table.getByText(first.customerName)).toHaveCount(1);
  await expect(table.getByText(first.campaignName)).toHaveCount(2);
  await expect(page.getByText("1 cliente será inativado.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Revisar solicitações de bloqueio" }),
  ).toBeFocused();
  const position = () => page.locator(".ab-preview").boundingBox();
  const before = await position();
  await button(page, "Prévia de reprovação").click();
  await expect(page.locator(".ab-preview .ip-stable-content[inert]")).toContainText(
    first.customerName,
  );
  await expect(button(page, "Reprovar")).toBeDisabled();
  expect(await position()).toEqual(before);
  release();
  await expect(table.getByText("Ativo", { exact: true })).toHaveCount(2);
  expect(await position()).toEqual(before);
  await table.getByRole("button", { name: /Retirar solicitação.*10\/12/ }).click();
  await expect(table.getByText(first.campaignName)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, "Reprovar").click();
  await expect(page.getByRole("dialog")).toContainText("Reprovar 1 solicitação?");
  await page.keyboard.press("Escape");
  expect(writes).toHaveLength(0);
  await button(page, "Reprovar").click();
  await button(page, "Confirmar reprovação").click();
  await expect(page.getByText(/Reprovação concluída/)).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    path: "/api/crm-administration/blocks/reject",
    requestIds: [second.id],
    version: "d".repeat(64),
  });
});

test("paginar e trocar o filtro preservam marcações e destacam pedidos fora do filtro", async ({
  page,
}) => {
  const { scope, writes } = await openQueue(page);
  await page.getByRole("combobox", { name: "Campanha" }).click();
  await page.getByRole("option", { name: first.campaignName }).click();
  await page.getByRole("checkbox", { name: /Selecionar Estação.*10\/12/ }).check();
  await button(page, "Próxima página").click();
  await page.getByRole("checkbox", { name: /Selecionar Mercado/ }).check();
  await button(page, "Clientes").click();
  await page
    .getByRole("dialog")
    .getByRole("checkbox", { name: /Mercado Central/ })
    .check();
  await button(page, "Selecionar (1)").click();
  expect(scope[0]).toMatchObject({ mode: "blocks", campaignId: first.campaignId, page: 1 });
  await expect(page.getByText("1 solicitação fora do filtro")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Selecionar Mercado/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Selecionar Estação/ })).toHaveCount(0);
  await button(page, "Revisar 2 solicitações").click();
  const table = page.getByRole("table", { name: "Situação dos clientes" });
  await expect(table.getByText("Fora do filtro")).toHaveCount(1);
  await expect(table.getByText("Inativo", { exact: true })).toHaveCount(3);
  await button(page, "Aprovar").click();
  await expect(page.getByRole("dialog")).toContainText("fora do filtro atual");
  expect(writes).toHaveLength(0);
});

test("solicitação alterada ou impedimento da API não liberam confirmação", async ({ page }) => {
  const { state, writes } = await openQueue(page);
  await page.getByRole("checkbox", { name: /Selecionar Estação.*10\/12/ }).check();
  state.stale = true;
  await button(page, "Revisar 1 solicitação").click();
  await expect(page.getByText(/As solicitações mudaram/)).toBeVisible();
  await expect(button(page, "Aprovar")).toBeDisabled();
  await button(page, "Voltar à lista").click();
  await expect(button(page, "Revisar 1 solicitação")).toBeFocused();
  state.stale = false;
  state.blocked = true;
  await button(page, "Revisar 1 solicitação").click();
  await expect(page.getByText("Atendimento de origem em andamento.")).toBeVisible();
  await expect(button(page, "Aprovar")).toBeDisabled();
  expect(writes).toHaveLength(0);
});
