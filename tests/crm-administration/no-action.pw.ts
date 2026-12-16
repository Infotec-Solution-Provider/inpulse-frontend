import { expect, test } from "@playwright/test";

test("exibe Clientes sem ação ao administrador da Infotec em homologação", async ({ page }) => {
  await page.route("**/api/crm-administration/**", async (route) => {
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
    id: 42, name: "Cliente Alfa", erp: "007", campaignId: 7,
    scheduleId: 85, operatorId: 15, operatorName: "Ana", resultId: 2, resultName: "Sem ação automática",
    scheduledAt: "2026-11-19 18:45:00", resultAt: "2026-11-19",
  };
  let saved: { operationId: string; customerIds: number[]; reason: string } | undefined;
  let confirmCount = 0;
  await page.route("**/api/crm-administration/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (!path.includes("/no-action/")) {
      await route.fulfill({ json: { data: { items: [], hasMore: false } } });
      return;
    }
    expect(request.headers()["authorization"]).toBe("Bearer token-a");
    expect(request.headers()["x-crm-instance"]).toBe("suprimaxxi");
    const body = request.postDataJSON();
    if (path.endsWith("/search")) {
      expect(body.filters).toMatchObject({ erp: "007", to: "2026-11-19" });
      await route.fulfill({ json: { data: { items: [customer], nextAfter: null } } });
    } else if (path.endsWith("/preview")) {
      expect(body.customerIds).toEqual([42]);
      await route.fulfill({ json: { data: {
        items: [{ ...customer, pendingCount: 1, inProgress: false }],
        version: "a".repeat(64), blocker: null,
      } } });
    } else if (path.endsWith("/confirm")) {
      confirmCount++;
      expect(body.version).toBe("a".repeat(64));
      expect(body.customerIds).toEqual([42]);
      expect(body.reason).toBe("Motivo do lote");
      saved = body;
      await route.fulfill({ status: 503, json: { outcome: "UNKNOWN", message: "Sem confirmação" } });
    } else {
      expect(path.endsWith("/operations/" + saved?.operationId)).toBe(true);
      await route.fulfill({ json: { data: { ...saved, status: "applied", createdAt: "2026-11-19 21:00:00" } } });
    }
  });
  await page.goto("/tests/crm-administration/index.html?g24=suprimaxxi");
  await page.getByRole("tab", { name: "Clientes sem ação" }).click();
  await page.getByLabel("Código ERP").fill("007");
  await page.getByLabel("Agendamento até").fill("2026-11-19");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar clientes desta página" }).check();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  const preview = page.getByRole("table", { name: "Impacto da inativação" });
  await expect(preview).toContainText("Sem ação automática");
  await expect(preview).toContainText("#7");
  await page.getByLabel("Código ERP").fill("00");
  await expect(preview).toHaveCount(0);
  await page.getByLabel("Código ERP").fill("007");
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar Cliente Alfa #42" }).check();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await page.getByLabel("Motivo da inativação").fill("Motivo do lote");
  await page.getByRole("button", { name: "Inativar selecionados" }).click();
  await expect(page.getByRole("dialog")).toContainText("Inativar 1 cliente?");
  await page.getByRole("button", { name: "Confirmar inativação" }).click();
  await expect(page.getByText("Sem confirmação", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Clientes sem ação" }).click();
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText(/1 cliente inativado/)).toBeVisible();
  expect(confirmCount).toBe(1);
});
