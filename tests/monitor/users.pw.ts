import { expect, test } from "@playwright/test";

test("shows compact operator metrics, authorized history and permission changes", async ({ page }) => {
  let revoked = false;
  let sectorRestricted = false;
  const asOf = new Date().toISOString();
  await page.route("**/api/monitor/users/scope", (route) => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-operators");
    return revoked
      ? route.fulfill({ status: 403, json: { message: "Acesso revogado" } })
      : route.fulfill({ json: { data: { scope: sectorRestricted ? "sector" : "tenant", sectorId: sectorRestricted ? 3 : null,
        users: [{ id: 71, name: "Ana Ribeiro", sectorId: 3, sectorName: "Suporte" }] } } });
  });
  await page.route("**/api/monitor/users/presence", (route) => route.fulfill({ json: {
    data: { observedAt: asOf, coverage: "available", users: [{ id: 71, status: "closed", loginAt: asOf, lastSeenAt: asOf, logoutAt: asOf }] },
  } }));
  await page.route("**/api/whatsapp/monitor/users/overview*", (route) => route.fulfill({ json: {
    data: { asOf, coverage: { load: "complete" }, operators: [{ userId: 71, openChats: 8, waitingChats: 3, longestWaitSeconds: 1920, sentMessages: 3 }] },
  } }));
  await page.route("**/api/customers/monitor/users/overview*", (route) => route.fulfill({ json: {
    data: { asOf, coverage: { telephony: "partial" }, operators: [{ userId: 71, telephony: { status: "in_call", since: asOf, outbound: 4, outboundUnanswered: 1, inbound: 2 }, crm: { actions: 1, overdueReturns: 2, lastActivityAt: asOf, lastActivityKind: "crm_proposal_created" } }] },
  } }));
  await page.route(/\/api\/whatsapp\/monitor\/users\/(?:\d+\/)?activity(?:\?|$)/, (route) => route.fulfill({ json: {
    data: { asOf, coverage: { sentMessages: "partial" }, items: [{ id: "message_sent:1", userId: 71, occurredAt: asOf, kind: "message_sent", chatId: 42 }], nextCursor: null },
  } }));
  await page.route("**/api/whatsapp/monitor/users/chats/42/messages*", (route) => route.fulfill({ json: {
    data: { messages: [{ id: 1, body: "Mensagem de teste", timestamp: String(Date.now()) }], nextCursor: null },
  } }));
  await page.route(/\/api\/customers\/monitor\/users\/(?:\d+\/)?activity(?:\?|$)/, (route) => {
    const source = new URL(route.request().url()).searchParams.get("source");
    if (sectorRestricted) return route.fulfill({ json: {
      data: { asOf, coverage: { telephony: "unavailable", crm: "unavailable" }, items: [], nextCursor: null },
    } });
    return route.fulfill({ json: {
      data: { asOf, coverage: {}, items: [{ id: String(source), userId: 71, occurredAt: asOf, source, kind: source === "phone" ? "phone_call" : "crm_proposal_created", direction: "outbound" }], nextCursor: null },
    } });
  });
  await page.goto("/tests/monitor/users.html");
  const row = page.getByRole("row").filter({ hasText: "Ana Ribeiro" });
  const search = page.getByLabel("Buscar funcionário");
  await search.fill("RÍB");
  await expect(row.locator("mark")).toHaveText("Rib");
  await search.clear();
  await expect(row.locator("mark")).toHaveCount(0);
  await expect(row).toContainText("Encerrada");
  await expect(row).toContainText("Em ligação");
  await expect(row.locator("td[data-label='Feitas hoje']")).toHaveText("4");
  for (const width of [1440, 768, 350]) {
    await page.setViewportSize({ width, height: 900 });
    const positions = await row.locator("td.um-num").evaluateAll((cells) =>
      cells.slice(0, 3).map((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return range.getBoundingClientRect().top;
      }));
    expect(new Set(positions).size).toBe(1);
  }
  await page.getByRole("combobox", { name: "Situação atual" }).selectOption("connected");
  await expect(row).toHaveCount(0);
  await page.getByRole("combobox", { name: "Situação atual" }).selectOption("closed-waiting");
  await row.getByRole("button", { name: /Ana Ribeiro/ }).click();
  await page.getByRole("button", { name: "Mensagem enviada" }).click();
  await page.getByRole("button", { name: "Consultar mensagens do atendimento" }).click();
  await expect(page.getByText("Mensagem de teste")).toBeVisible();
  await page.getByRole("button", { name: "Atividade no período" }).click();
  await page.getByRole("combobox", { name: "Período" }).selectOption("7");
  await page.getByRole("combobox", { name: "Origem da atividade" }).selectOption("phone");
  await expect(page.getByRole("button", { name: "Ligação de saída" }).first()).toBeVisible();
  sectorRestricted = true;
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(page.getByText("Histórico indisponível em Telefonia.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ligação de saída" })).toHaveCount(0);
  revoked = true;
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Seu acesso" })).toBeVisible();
  await expect(page.getByText("Ana Ribeiro")).toHaveCount(0);
});
