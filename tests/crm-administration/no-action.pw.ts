import { expect, test } from "./fixture";

test("exibe Clientes sem ação ao administrador da Infotec em homologação", async ({ page }) => {
  await page.route("**/api/crm-administration/**", async (route) => {
    if (route.request().url().endsWith("/schedule-transfers"))
      return route.fulfill({ status: 403, json: { message: "Indisponível." } });
    if (new URL(route.request().url()).pathname.endsWith("/no-action/search")) {
      expect(route.request().headers()["x-crm-instance"]).toBe("infotec");
      await route.fulfill({ json: { data: { items: [], nextAfter: null } } });
      return;
    }
    await route.fulfill({ json: { data: { items: [], hasMore: false } } });
  });
  await page.goto("/tests/crm-administration/index.html?g24=infotec");
  const tab = page.getByRole("tab", { name: "Clientes sem ação" });
  await tab.click();
  const result = page.waitForResponse("**/api/crm-administration/no-action/search");
  await page.getByLabel("Código ERP").fill("007");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  expect((await result).ok()).toBe(true);
  await page.getByRole("button", { name: "Operador comum" }).click();
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  await expect(tab).toHaveCount(0);
});

test("revisa a seleção do G24 e recupera o comprovante após recarregar", async ({ page }) => {
  const customer = {
    id: 42,
    name: "Cliente Alfa",
    erp: "007",
    campaignId: 7,
    campaignName: "Relacionamento",
    scheduleId: 85,
    operatorId: 15,
    operatorName: "Ana",
    resultId: 2,
    resultName: "Sem ação automática",
    scheduledAt: "2026-11-19 18:45:00",
    resultAt: "2026-11-19",
  };
  let saved: { operationId: string; customerIds: number[]; reason: string } | undefined;
  let confirmCount = 0;
  let receiptCount = 0;
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request();
    if (request.url().endsWith("/schedule-transfers"))
      return route.fulfill({ status: 403, json: { message: "Indisponível." } });
    const path = new URL(request.url()).pathname;
    if (!path.includes("/no-action/")) {
      await route.fulfill({ json: { data: { items: [], hasMore: false } } });
      return;
    }
    expect(request.headers()["authorization"]).toBe("Bearer token-a");
    expect(request.headers()["x-crm-instance"]).toBe("suprimaxxi");
    const body = request.postDataJSON();
    if (path.endsWith("/search")) {
      expect(body.filters.to).toBe("2026-11-19");
      await route.fulfill({
        json: { data: { items: body.filters.erp === "007" ? [customer] : [], nextAfter: null } },
      });
    } else if (path.endsWith("/preview")) {
      expect(body.customerIds).toEqual([42]);
      expect(body.filters).toMatchObject({ erp: "007", to: "2026-11-19" });
      await route.fulfill({
        json: {
          data: {
            items: [{ ...customer, pendingCount: 1, inProgress: false }],
            version: "a".repeat(64),
            blocker: null,
          },
        },
      });
    } else if (path.endsWith("/confirm")) {
      confirmCount++;
      expect(body.version).toBe("a".repeat(64));
      expect(body.customerIds).toEqual([42]);
      expect(body.reason).toBe("Motivo do lote");
      saved = body;
      await route.fulfill({
        status: 503,
        json: { outcome: "UNKNOWN", message: "Sem confirmação" },
      });
    } else {
      expect(path.endsWith("/operations/" + saved?.operationId)).toBe(true);
      if (++receiptCount === 1) {
        return route.fulfill({
          json: { data: { operationId: saved?.operationId, status: "unconfirmed" } },
        });
      }
      await route.fulfill({
        json: { data: { ...saved, status: "applied", createdAt: "2026-11-19 21:00:00" } },
      });
    }
  });
  await page.goto("/tests/crm-administration/index.html?g24=suprimaxxi");
  await page.getByRole("tab", { name: "Clientes sem ação" }).click();
  await page.getByLabel("Código ERP").fill("007");
  await page.getByLabel("Agendamento até").fill("2026-11-19");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("button", { name: "Detalhes de Cliente Alfa" }).click();
  await expect(page.getByText("Relacionamento")).toBeVisible();
  await page.getByRole("checkbox", { name: "Selecionar clientes desta página" }).check();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  const preview = page.getByRole("table", { name: "Impacto da inativação" });
  await expect(preview).toContainText("Sem ação automática");
  await expect(preview).toContainText("Relacionamento");
  await expect(preview).not.toContainText(/#(7|42|85)/);
  await page.getByRole("button", { name: "Voltar à lista" }).click();
  await page.getByLabel("Código ERP").fill("00");
  await page.getByRole("button", { name: "Descartar e continuar" }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByText("Nenhum registro encontrado.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Revisar seleção" })).toBeDisabled();
  await page.getByLabel("Código ERP").fill("007");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa" }).check();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await page.getByLabel("Motivo da inativação").fill("Texto 🙂");
  await expect(page.getByText(/Remova os caracteres especiais/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Inativar selecionados" })).toBeDisabled();
  await page.getByLabel("Motivo da inativação").fill("Motivo do lote");
  await page.getByRole("button", { name: "Inativar selecionados" }).click();
  await expect(page.getByRole("dialog")).toContainText("Inativar 1 cliente?");
  await page.getByRole("button", { name: "Confirmar inativação" }).click();
  await expect(page.getByText("Sem confirmação", { exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Transferência" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Repetir mesma confirmação" })).toHaveCount(0);
  await page.reload();
  await page.getByRole("tab", { name: "Clientes sem ação" }).click();
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await page.getByRole("button", { name: "Repetir mesma confirmação" }).click();
  await expect(page.getByRole("dialog")).toContainText("Motivo do lote");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText(/1 cliente inativado/)).toBeVisible();
  expect(receiptCount).toBe(2);
  expect(confirmCount).toBe(1);
});

test("clientes sem ação preserva marcações fora do filtro e revisa somente os escolhidos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const rows = ["Cliente Alfa", "Cliente Beta"].map((name, id) => ({
    name,
    id: id + 1,
    erp: "007",
    campaignId: 37,
    campaignName: "Retenção",
    operatorName: "Lúcia",
    resultName: "Aguardar retorno",
    scheduledAt: "2026-12-01 15:15:00",
    resultAt: "2026-12-01 15:25:00",
  }));
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let writes = 0;
  const previews: number[][] = [];
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.postDataJSON();
    if (path.endsWith("/schedule-transfers"))
      return route.fulfill({ status: 403, json: { message: "Indisponível." } });
    if (path.endsWith("/customer-picker")) {
      expect(body).toEqual({
        mode: "no-action",
        erp: "007",
        from: "2026-12-01",
        filters: {},
        page: 1,
      });
      return route.fulfill({
        json: {
          data: {
            items: rows.map((row) => ({ ...row, historicalNames: [], count: 1 })),
            total: 2,
            pageSize: 25,
          },
        },
      });
    }
    if (path.endsWith("/search")) {
      if (body.filters.customerIds) {
        expect(body.filters.customerIds).toEqual([2]);
        await waiting;
      }
      return route.fulfill({
        json: { data: { items: body.filters.customerIds ? [rows[1]] : rows, nextAfter: null } },
      });
    }
    if (path.endsWith("/preview")) {
      expect(body.filters).toEqual({ erp: "007", from: "2026-12-01" });
      previews.push(body.customerIds);
      const items = rows
        .filter((item) => body.customerIds.includes(item.id))
        .map((item) => ({
          ...item,
          inProgress: item.id === 1,
          pendingCount: 2,
        }));
      const blocked = items.some((item) => item.inProgress);
      return route.fulfill({
        json: {
          data: {
            items,
            version: blocked ? null : "a".repeat(64),
            blocker: blocked ? "IN_PROGRESS" : null,
          },
        },
      });
    }
    writes++;
    return route.abort();
  });
  await page.goto("/tests/crm-administration/index.html?g24=suprimaxxi&dark");
  await page.getByRole("tab", { name: "Clientes sem ação" }).click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Código ERP").fill("007");
  await page.getByLabel("Agendamento de").fill("2026-12-01");
  await button("Consultar").click();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa" }).check();
  await button("Clientes").click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  await picker.getByRole("checkbox", { name: /Cliente Beta/ }).check();
  await button("Selecionar (1)").click();
  await expect(page.locator(".adm-results .ip-stable-content[inert]")).toContainText(
    "Cliente Alfa",
  );
  await expect(button("Revisar seleção")).toBeDisabled();
  resume();
  await expect(page.getByText("1 cliente fora do filtro de clientes")).toBeVisible();
  const beta = page.getByRole("checkbox", { name: "Selecionar Cliente Beta" });
  await expect(beta).not.toBeChecked();
  await beta.check();
  await button("Revisar seleção").click();
  await expect(page.getByText("Em atendimento", { exact: true })).toBeVisible();
  await expect(page.getByText("Fora do filtro de clientes", { exact: true })).toBeVisible();
  await expect(button("Inativar selecionados")).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button("Retirar Cliente Alfa").click();
  await expect(button("Inativar selecionados")).toBeEnabled();
  await button("Inativar selecionados").click();
  await expect(page.getByRole("dialog")).toContainText("Inativar 1 cliente?");
  await page.keyboard.press("Escape");
  await expect(button("Inativar selecionados")).toBeFocused();
  expect(previews).toEqual([[1, 2], [2]]);
  expect(writes).toBe(0);
});
