import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { setupTelephony, telephonyItem } from "./telephony-fixtures";
import type { BatchConfirmation, BatchSelection } from "../../src/app/(private)/[instance]/monitor/telephony/schedule-batch";

const operationId = "92819037-2ce0-4e1e-b250-eaab30605c77";
const version = "a".repeat(64);
const applied = {
  status: "applied", operationId,
  items: [{ customerId: 1, scheduleId: 71 }, { customerId: 21, scheduleId: 72 }],
};
const dialog = (page: Page) => page.getByRole("dialog", { name: "Agendar em lote" });
const select = (page: Page, id: number) => page.getByRole("checkbox", { name: `Selecionar cliente Cliente telefonia ${id}`, exact: true });
const noSchedule = (page: Page) => page.getByRole("button", { name: "Sem agendamento", exact: true });

test("seleciona em duas páginas e recupera o comprovante de uma resposta perdida", async ({ page }) => {
  let written = false;
  const confirms: BatchConfirmation[] = [];
  await setupTelephony(page, {
    batchEnabled: instance => instance === "tenant-a",
    search: async (route, query) => {
      if (!written) return false;
      const schedules = query.filters.mode === "schedules";
      const items = (schedules ? [71, 72] : [2]).map(id => telephonyItem(id, query.filters.mode));
      await route.fulfill({ json: { data: { items, totalCount: items.length, page: 1, pageSize: 20,
        summary: { customerCount: items.length, overdueCount: schedules ? 0 : null } } } });
      return true;
    },
    schedules: async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
      if (path.endsWith("/preview")) {
        const selection = request.postDataJSON() as Extract<BatchSelection, { customerIds: number[] }>;
        expect(selection.customerIds).toEqual([1, 2, 21]);
        expect(selection.scheduledAt).toBe("2027-01-02T10:00:00");
        await route.fulfill({ json: { data: { operationId, version, items: selection.customerIds.map(customerId => ({
          customerId, name: `Cliente telefonia ${customerId}`, campaign: "Campanha",
          destination: "Ana", localAt: customerId === 1 ? "2027-01-02T10:00:00" : "2027-01-02T09:00:00",
          fallbackCount: customerId === 1 ? 1 : undefined, reason: customerId === 2 ? "PENDING" : null,
        })) } } });
      } else if (path.endsWith("/confirm")) {
        confirms.push(request.postDataJSON());
        written = true;
        await route.abort("connectionreset");
      } else {
        expect(path.endsWith(`/operations/${operationId}`)).toBeTruthy();
        await route.fulfill({ json: { data: written ? applied : { status: "not_confirmed", operationId } } });
      }
      return true;
    },
  });
  await noSchedule(page).click();
  await select(page, 1).check();
  await select(page, 2).check();
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await select(page, 21).check();
  await expect(page.getByText("3 de 50 selecionados")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar seleção CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("agenda-telefonica-selecao.csv");
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toContain("Cliente telefonia 1");
  expect(csv).toContain("Cliente telefonia 2");
  expect(csv).toContain("Cliente telefonia 21");
  expect(csv).not.toContain("Cliente telefonia 22");
  await page.getByRole("button", { name: "Agendar em lote" }).click();
  await dialog(page).getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await dialog(page).getByRole("button", { name: "Gerar prévia" }).click();
  await expect(dialog(page).getByText("2 aptos · 1 impedido")).toBeVisible();
  await expect(dialog(page).getByText("Já existe uma ligação pendente ou reservada.")).toBeVisible();
  await expect(dialog(page).getByText("02/01/2027 às 09:00").first()).toBeVisible();
  await expect(dialog(page).getByText("Horário de Brasília aplicado por falta de localização.")).toHaveCount(1);
  await expect(dialog(page).getByText("Horário de Brasília aplicado por falta de localização.")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Confirmar 2 agendamentos" }).click();
  await expect(dialog(page).getByText(/Não foi possível confirmar a gravação/)).toBeVisible();
  expect(confirms).toEqual([{ operationId, version, customerIds: [1, 21], scheduledAt: "2027-01-02T10:00:00", destination: { kind: "current" } }]);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Agenda telefônica/i })).toBeVisible();
  await noSchedule(page).click();
  await page.getByRole("button", { name: "Consultar comprovante do lote" }).click();
  await dialog(page).getByRole("button", { name: "Consultar comprovante", exact: true }).click();
  await expect(page.getByText(/2 ligações agendadas/)).toBeVisible();
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  const customer = page.getByRole("table").getByRole("link", { name: "Cliente telefonia 71 (abre em nova aba)", exact: true });
  await expect(customer).toBeVisible();
  await expect(customer).toHaveAttribute("href", "/tenant-a/customers/71");
  expect(confirms).toHaveLength(1);
});

test("limpa a seleção quando o filtro é aplicado ou a empresa muda", async ({ page }) => {
  await setupTelephony(page, {
    batchEnabled: instance => instance === "tenant-a",
  });
  await noSchedule(page).click();
  await select(page, 1).check();
  await page.getByRole("button", { name: "Exibir cartões", exact: true }).click();
  await expect(select(page, 1)).toBeChecked();
  await page.getByRole("textbox", { name: "Pesquisar cadastro", exact: true }).fill("Novo cliente");
  await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
  await expect(page.getByText("0 de 50 selecionados")).toBeVisible();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Selecionar cliente Novo cliente", exact: true }).check();
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-b/monitor/telephony"));
  await noSchedule(page).click();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toHaveCount(0);
});

test("limita a criação em lote a 50 clientes mesmo com reagendamento habilitado", async ({ page }) => {
  await setupTelephony(page, {
    batchEnabled: () => true,
    batchReschedule: true,
    search: async (route, query) => {
      const totalCount = 60;
      const start = (query.page - 1) * query.pageSize;
      const count = Math.max(0, Math.min(query.pageSize, totalCount - start));
      const items = Array.from({ length: count }, (_, index) => telephonyItem(start + index + 1, query.filters.mode));
      await route.fulfill({ json: { data: { items, totalCount, page: query.page, pageSize: query.pageSize,
        summary: { customerCount: totalCount, overdueCount: 0 } } } });
      return true;
    },
  });
  await noSchedule(page).click();
  const selectPage = page.getByRole("checkbox", { name: "Selecionar todos da página" });
  await page.getByRole("combobox", { name: "Por página" }).click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await expect(selectPage).toBeDisabled();
  await expect(page.getByText("Limite de 50 registros. Reduza a seleção para incluir esta página.")).toBeVisible();

  await page.getByRole("combobox", { name: "Por página" }).click();
  await page.getByRole("option", { name: "20", exact: true }).click();
  await selectPage.check();
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await selectPage.check();
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await expect(selectPage).toBeDisabled();
  await expect(page.getByText("40 de 50 selecionados")).toBeVisible();
  for (let id = 41; id <= 50; id++) await select(page, id).check();
  await expect(page.getByText("50 de 50 selecionados")).toBeVisible();
  await expect(select(page, 51)).toBeDisabled();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toBeEnabled();
});

test("reagenda uma ligação temporariamente e confirma pelo código da agenda", async ({ page }) => {
  const scheduleId = 401;
  await setupTelephony(page, {
    temporaryEnabled: true,
    search: async (route, query) => {
      if (query.filters.mode !== "schedules") return false;
      const item = telephonyItem(1, "schedules");
      await route.fulfill({ json: { data: { items: [{ ...item, schedule: { ...item.schedule, id: scheduleId, concluded: false } }],
        totalCount: 1, page: 1, pageSize: 20, summary: { customerCount: 1, overdueCount: 0 } } } });
      return true;
    },
    schedules: async route => {
      const path = new URL(route.request().url()).pathname;
      const body = route.request().postDataJSON();
      expect(body.scheduleIds).toEqual([scheduleId]);
      expect(body.temporary).toEqual({ expiresOn: "2027-01-03", priority: "normal" });
      expect(body.destination).toEqual({ kind: "public" });
      if (path.endsWith("/preview")) {
        await route.fulfill({ json: { data: { operationId, version, items: [{ scheduleId, customerId: 1,
          name: "Cliente telefonia 1", campaign: "Campanha", destination: "Agenda pública",
          localAt: "2027-01-02T10:00:00", reason: null,
          original: { operator: "Operador anterior", scheduledAt: "2027-01-01 09:00:00", agenda: 1, order: 5 } }] } } });
      } else {
        expect(path.endsWith("/confirm")).toBeTruthy();
        await route.fulfill({ status: 201, json: { data: { ...applied, items: [{ scheduleId, customerId: 1 }] } } });
      }
      return true;
    },
  });
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar ligação 401 de Cliente telefonia 1", exact: true }).check();
  await expect(page.getByRole("button", { name: /^Reagendar ligação / })).toHaveCount(0);
  await page.getByRole("button", { name: "Reagendar temporariamente", exact: true }).click();
  const temporary = page.getByRole("dialog", { name: "Reagendar temporariamente" });
  await temporary.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await temporary.getByLabel("Válido até").fill("2027-01-01");
  await expect(temporary.getByRole("button", { name: "Gerar prévia" })).toBeDisabled();
  await temporary.getByLabel("Válido até").fill("2027-01-03");
  await temporary.getByRole("combobox", { name: "Destino" }).click();
  await page.getByRole("option", { name: "Agenda pública" }).click();
  await temporary.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(temporary.getByText(/Operador anterior.*01\/01\/2027/)).toBeVisible();
  await temporary.getByRole("button", { name: "Confirmar 1 reagendamento" }).click();
  await expect(page.getByText(/1 ligação agendada/)).toBeVisible();
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`seleciona outro operador no reagendamento temporário em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let lookups = 0;
    await setupTelephony(page, {
      temporaryEnabled: true,
      schedules: async route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/create-options")) {
          lookups++;
          await route.fulfill({ json: { data: { items: [{ id: "2", label: "Bruno" }], totalCount: 1, page: 1, pageSize: 20 } } });
        } else if (path.endsWith("/preview")) {
          expect(route.request().postDataJSON()).toMatchObject({ scheduleIds: [1], destination: { kind: "operator", operatorId: 2 } });
          await route.fulfill({ json: { data: { operationId, version, items: [{ scheduleId: 1, customerId: 1,
            name: "Cliente telefonia 1", campaign: "Campanha", destination: "Bruno", localAt: "2027-01-02T10:00:00", reason: null,
            original: { operator: "Ana", scheduledAt: "2027-01-01 09:00:00", agenda: 1, order: 5 } }] } } });
        } else throw new Error(`Endpoint inesperado: ${path}`);
        return true;
      },
    });
    await page.getByRole("checkbox", { name: "Selecionar ligação 1 de Cliente telefonia 1", exact: true }).check();
    await page.getByRole("button", { name: "Reagendar temporariamente", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Reagendar temporariamente" });
    await dialog.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
    await dialog.getByLabel("Válido até").fill("2027-01-03");
    await dialog.getByRole("combobox", { name: "Destino" }).click();
    await page.getByRole("option", { name: "Outro operador" }).click();
    await dialog.getByRole("button", { name: "Selecionar operador" }).click();
    const picker = page.getByRole("dialog", { name: "Selecionar operador" });
    await expect(picker.getByRole("radio", { name: "Bruno" })).toBeVisible();
    await page.waitForTimeout(2200); // O relógio da monitoria atualiza a cada segundo.
    expect(lookups).toBe(1);
    const bounds = await picker.boundingBox();
    const searchBounds = await picker.getByRole("textbox", { name: "Pesquisar operador" }).boundingBox();
    const confirmBounds = await picker.getByRole("button", { name: "Confirmar seleção" }).boundingBox();
    expect(bounds && searchBounds && confirmBounds).toBeTruthy();
    expect(searchBounds!.x - bounds!.x).toBeGreaterThanOrEqual(12);
    expect(confirmBounds!.x + confirmBounds!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width - 12);
    expect(confirmBounds!.y + confirmBounds!.height).toBeLessThanOrEqual(bounds!.y + bounds!.height);
    await picker.getByRole("radio", { name: "Bruno" }).check();
    await expect(picker.getByRole("button", { name: "Confirmar seleção" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Confirmar seleção" })).toBeEnabled();
    await picker.getByRole("button", { name: "Confirmar seleção" }).click();
    const operatorButton = dialog.getByRole("button", { name: "Operador: Bruno" });
    await expect(operatorButton).toBeFocused();
    await operatorButton.click();
    await expect(picker.getByRole("radio", { name: "Bruno" })).toBeChecked();
    await picker.getByRole("button", { name: "Cancelar" }).click();
    await expect(operatorButton).toBeFocused();
    await dialog.getByRole("button", { name: "Gerar prévia" }).click();
    await expect(dialog.getByText("Bruno", { exact: true })).toBeVisible();
  });
}

test("abre Revisão de validades e define um destino definitivo", async ({ page }) => {
  const scheduleId = 402;
  await setupTelephony(page, {
    temporaryEnabled: true,
    schedules: async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/review")) {
        await route.fulfill({ json: { data: { next: null,
          items: [{ scheduleId, customerName: "Cliente em revisão", reason: "ORIGINAL_OPERATOR" }] } } });
      } else if (path.endsWith("/preview")) {
        expect(route.request().postDataJSON()).toMatchObject({ scheduleIds: [scheduleId], resolveReview: true });
        await route.fulfill({ json: { data: { operationId, version, items: [{ scheduleId, customerId: 2,
          name: "Cliente em revisão", campaign: "Campanha", destination: "Operador atual",
          localAt: "2027-01-02T10:00:00", reason: null }] } } });
      } else {
        expect(path.endsWith("/confirm")).toBeTruthy();
        expect(route.request().postDataJSON()).toMatchObject({ scheduleIds: [scheduleId], resolveReview: true });
        await route.fulfill({ status: 201, json: { data: { ...applied, items: [{ scheduleId, customerId: 2 }] } } });
      }
      return true;
    },
  });
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  await page.getByRole("button", { name: "Revisão de validades", exact: true }).click();
  const review = page.getByRole("dialog", { name: "Revisão de validades" });
  await expect(review.getByText("Operador original indisponível")).toBeVisible();
  await review.getByRole("button", { name: "Definir destino" }).click();
  const resolution = page.getByRole("dialog", { name: "Definir agendamento definitivo" });
  await resolution.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await resolution.getByRole("button", { name: "Gerar prévia" }).click();
  await resolution.getByRole("button", { name: "Confirmar 1 reagendamento" }).click();
  await expect(page.getByText(/1 ligação agendada/)).toBeVisible();
});

test("seleciona e envia mais de 50 ligações para a prévia temporária", async ({ page }) => {
  const count = 53;
  await setupTelephony(page, {
    temporaryEnabled: true,
    search: async (route, query) => {
      if (query.filters.mode !== "schedules") return false;
      const start = (query.page - 1) * query.pageSize;
      const ids = Array.from({ length: Math.min(query.pageSize, count - start) }, (_, i) => start + i + 1);
      await route.fulfill({ json: { data: { items: ids.map(id => telephonyItem(id, "schedules")),
        totalCount: count, page: query.page, pageSize: query.pageSize, summary: { customerCount: count, overdueCount: 0 } } } });
      return true;
    },
    schedules: async route => {
      const input = route.request().postDataJSON() as Extract<BatchSelection, { temporary: object }>;
      expect(input.scheduleIds).toEqual(Array.from({ length: count }, (_, i) => i + 1));
      await route.fulfill({ json: { data: { operationId, version, items: input.scheduleIds.map(scheduleId => ({
        scheduleId, customerId: scheduleId, name: `Cliente ${scheduleId}`, campaign: "Campanha",
        destination: "Operador atual", localAt: "2027-01-02T10:00:00", reason: null,
      })) } } });
      return true;
    },
  });
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  for (let id = 1; id <= count; id++) {
    if (id === 21 || id === 41) await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
    await page.getByRole("checkbox", { name: `Selecionar ligação ${id} de Cliente telefonia ${id}`, exact: true }).check();
  }
  await expect(page.getByText("53 selecionados")).toBeVisible();
  await page.getByRole("button", { name: "Reagendar temporariamente", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Reagendar temporariamente" });
  await dialog.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await dialog.getByLabel("Válido até").fill("2027-01-03");
  await dialog.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(dialog.getByRole("button", { name: "Confirmar 53 reagendamentos" })).toBeVisible();
});

test("reagenda só a linha acionada e preserva outras marcações do mesmo cliente", async ({ page }) => {
  const requests: unknown[] = [];
  const customer = "Loja Central";
  await setupTelephony(page, {
    batchEnabled: () => true, batchReschedule: true,
    search: async (route, query) => {
      const items = [701, 702].map(id => {
        const item = telephonyItem(id, "schedules", customer);
        return { ...item, customer: { ...item.customer, id: 50 },
          schedule: { ...item.schedule, at: "2027-01-05T13:00:00.000Z" } };
      });
      await route.fulfill({ json: { data: { items, totalCount: items.length, page: query.page, pageSize: query.pageSize,
        summary: { customerCount: 1, overdueCount: 0 } } } });
      return true;
    },
    schedules: async route => {
      requests.push(route.request().postDataJSON());
      const item = { scheduleId: 702, customerId: 50 };
      if (route.request().url().endsWith("/preview")) {
        await route.fulfill({ json: { data: { operationId, version, items: [{ ...item, name: customer,
          destination: "Bruno", campaign: "Campanha", localAt: "2027-01-05T10:00:00", reason: null }] } } });
      } else {
        expect(route.request().url().endsWith("/confirm")).toBeTruthy();
        await route.fulfill({ status: 201, json: { data: { ...applied, items: [item] } } });
      }
      return true;
    },
  });
  const first = page.getByRole("checkbox", { name: "Selecionar ligação 701 de Loja Central" });
  const second = page.getByRole("checkbox", { name: "Selecionar ligação 702 de Loja Central" });
  const action = page.getByRole("button", { name: "Reagendar ligação 702 de Loja Central" });
  const form = page.getByRole("dialog", { name: "Reagendar ligação" });
  await expect(action).toBeEnabled();
  await expect(page.getByRole("button", { name: "Reagendar em lote" })).toBeDisabled();
  await first.check();
  await action.click();
  await expect(form.getByText(/Ligação #702.*Bruno/)).toBeVisible();
  await expect(form.getByLabel("Data e hora do CRM")).toHaveValue("2027-01-05T10:00");
  await form.getByRole("button", { name: "Cancelar" }).click();
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  expect(requests).toEqual([]);
  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await second.check();
  await action.click();
  await form.getByRole("combobox", { name: "Prioridade" }).click();
  await page.getByRole("option", { name: "Supervisor" }).click();
  await form.getByRole("button", { name: "Gerar prévia" }).click();
  await form.getByRole("button", { name: "Confirmar 1 reagendamento" }).click();
  await expect(page.getByText(/1 ligação reagendada/)).toBeVisible();
  const input = { scheduleIds: [702], scheduledAt: "2027-01-05T10:00:00", priority: "supervisor" };
  expect(requests).toEqual([input, { ...input, operationId, version }]);
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  await page.getByRole("button", { name: "Reagendar em lote" }).click();
  await expect(page.getByRole("dialog", { name: "Reagendar em lote" }).getByText("1 ligação selecionada")).toBeVisible();
});

test("prévia mostra a recompra histórica e mantém a confirmação só para os aptos", async ({ page }) => {
  await setupTelephony(page, {
    batchEnabled: () => true, batchReschedule: true,
    schedules: async route => {
      expect(route.request().url().endsWith("/preview")).toBeTruthy();
      const blocked = route.request().postDataJSON().scheduledAt.startsWith("2027-01-04");
      const item = { scheduleId: 1, customerId: 1, name: "Cliente telefonia 1", campaign: "Campanha",
        destination: "Bruno", localAt: null, reason: blocked ? "REPURCHASE_BLOCKED" : null,
        repurchase: { dueDate: "2027-01-01", basis: blocked ? "registration" : "history", daysOverdue: blocked ? 3 : 1 } };
      await route.fulfill({ json: { data: { operationId, version: blocked ? null : version, items: [item] } } });
      return true;
    },
  });
  await page.getByRole("button", { name: "Reagendar ligação 1 de Cliente telefonia 1", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Reagendar ligação" });
  const preview = form.getByRole("button", { name: "Gerar prévia" });
  const confirm = form.getByRole("button", { name: "Confirmar 1 reagendamento" });
  const date = form.getByLabel("Data e hora do CRM");
  await date.fill("2027-01-02T10:00");
  await preview.click();
  await expect(form.getByRole("alert")).toContainText("1 agendamento ultrapassa o prazo de recompra");
  await expect(form.getByText("Recompra em 01/01/2027 pela média histórica.")).toBeVisible();
  await expect(form.getByText("1 dia além do prazo.")).toBeVisible();
  await expect(confirm).toBeEnabled();
  await date.fill("2027-01-04T10:00");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await preview.click();
  await expect(form.getByText("Bloqueado", { exact: true })).toBeVisible();
  await expect(form.getByText("Recompra em 01/01/2027 pela regra do cadastro.")).toBeVisible();
  await expect(form.getByText("3 dias além do prazo.")).toBeVisible();
  await expect(confirm).toHaveCount(0);
});

test("reagenda com outro operador e exige nova prévia após trocar a prioridade", async ({ page }) => {
  const selection = { scheduleIds: [1], scheduledAt: "2027-01-02T10:00:00", destination: { kind: "operator", operatorId: 2 } };
  const previews: BatchSelection[] = [];
  await setupTelephony(page, {
    batchEnabled: () => true, batchReschedule: true,
    schedules: async route => {
      const path = new URL(route.request().url()).pathname;
      const payload = route.request().postDataJSON();
      if (path.endsWith("/create-options")) {
        expect(payload).toMatchObject({ kind: "operators", reschedule: true });
        await route.fulfill({ json: { data: { items: [{ id: "2", label: "Bruno" }], totalCount: 1, page: 1, pageSize: 20 } } });
      } else if (path.endsWith("/preview")) {
        previews.push(payload);
        await route.fulfill({ json: { data: { operationId, version, items: [{ scheduleId: 1, customerId: 1,
          name: "Cliente telefonia 1", campaign: "Campanha", destination: "Bruno", localAt: selection.scheduledAt, reason: null }] } } });
      } else {
        expect(path.endsWith("/confirm")).toBeTruthy();
        expect(payload).toEqual({ ...selection, priority: "supervisor", operationId, version });
        await route.fulfill({ status: 201, json: { data: { ...applied, items: [{ scheduleId: 1, customerId: 1 }] } } });
      }
      return true;
    },
  });
  await page.getByRole("checkbox", { name: "Selecionar ligação 1 de Cliente telefonia 1", exact: true }).check();
  await page.getByRole("button", { name: "Reagendar em lote" }).click();
  const form = page.getByRole("dialog", { name: "Reagendar em lote" });
  const preview = form.getByRole("button", { name: "Gerar prévia" });
  const confirm = form.getByRole("button", { name: "Confirmar 1 reagendamento" });
  await form.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await form.getByRole("combobox", { name: "Destino" }).click();
  await expect(page.getByRole("option", { name: "Agenda pública" })).toHaveCount(0);
  await page.getByRole("option", { name: "Outro operador" }).click();
  await expect(preview).toBeDisabled();
  await form.getByRole("button", { name: "Selecionar operador" }).click();
  await page.getByRole("radio", { name: "Bruno" }).check();
  await page.getByRole("button", { name: "Confirmar seleção" }).click();
  for (const name of ["Normal", "Supervisor"]) {
    await form.getByRole("combobox", { name: "Prioridade" }).click();
    await page.getByRole("option", { name, exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await preview.click();
    await expect(form.getByRole("cell", { name, exact: true })).toBeVisible();
    await expect(confirm).toBeEnabled();
  }
  expect(previews).toEqual([{ ...selection, priority: "normal" }, { ...selection, priority: "supervisor" }]);
  await page.setViewportSize({ width: 390, height: 844 });
  const lastCell = form.getByRole("cell", { name: "Apto", exact: true });
  await expect(lastCell).toBeInViewport();
  await expect(form.getByRole("cell", { name: "Supervisor", exact: true })).toBeInViewport();
  await confirm.click();
  await expect(page.getByText(/1 ligação reagendada/)).toBeVisible();
});

test("seleciona a página inteira e confirma somente os IDs de agenda aptos", async ({ page }) => {
  const confirms: BatchConfirmation[] = [];
  await setupTelephony(page, {
    batchEnabled: () => true,
    batchReschedule: true,
    search: async (route, query) => {
      const start = (query.page - 1) * query.pageSize;
      const items = Array.from({ length: Math.min(101 - start, query.pageSize) }, (_, index) => {
        const item = telephonyItem(start + index + 1, query.filters.mode);
        return query.filters.mode === "schedules"
          ? { ...item, customer: { ...item.customer, id: 42, name: "Mesmo cliente" } }
          : item;
      });
      await route.fulfill({ json: { data: { items, totalCount: 101, page: query.page, pageSize: query.pageSize,
        summary: { customerCount: 1, overdueCount: 0 } } } });
      return true;
    },
    schedules: async route => {
      const payload = route.request().postDataJSON();
      if (route.request().url().endsWith("/preview")) {
        expect(payload).toEqual({ scheduleIds: [1, 2, 21], scheduledAt: "2027-01-02T10:00:00" });
        const items = [1, 2, 21].map(scheduleId => ({
          customerId: 42, scheduleId, name: "Mesmo cliente", campaign: "Campanha", destination: "Bruno",
          localAt: "2027-01-02T10:00:00", reason: scheduleId === 2 ? "SCHEDULE_BUSY" : null,
        }));
        await route.fulfill({ json: { data: { items, operationId, version } } });
      } else {
        confirms.push(payload);
        await route.fulfill({ json: { data: { ...applied,
          items: [1, 21].map(scheduleId => ({ customerId: 42, scheduleId })) } } });
      }
      return true;
    },
  });
  const selectPage = page.getByRole("checkbox", { name: "Selecionar todos da página" });
  const selectSchedule = (id: number) => page.getByRole("checkbox", { name: `Selecionar ligação ${id} de Mesmo cliente`, exact: true });
  const table = page.getByRole("table", { name: /Agendamentos pendentes/ });
  const selectionColumn = await table.getByRole("columnheader", { name: "Selecionar" }).boundingBox();
  const customerColumn = await table.getByRole("columnheader", { name: "Cliente", exact: true }).boundingBox();
  expect(selectionColumn).not.toBeNull();
  expect(customerColumn).not.toBeNull();
  expect(selectionColumn!.width).toBeLessThan(customerColumn!.width / 2);
  await page.getByRole("combobox", { name: "Por página" }).click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await expect(selectSchedule(100)).toBeEnabled();
  await selectPage.check();
  await expect(page.getByText("100 de 100 selecionados")).toBeVisible();
  await expect(selectSchedule(100)).toBeChecked();
  await selectPage.uncheck();
  await expect(selectSchedule(100)).not.toBeChecked();
  await page.getByRole("combobox", { name: "Por página" }).click();
  await page.getByRole("option", { name: "20", exact: true }).click();
  await selectSchedule(1).check();
  await selectSchedule(2).check();
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await selectSchedule(21).check();
  await page.getByRole("button", { name: "Reagendar em lote" }).click();
  const reschedule = page.getByRole("dialog", { name: "Reagendar em lote" });
  await reschedule.getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await reschedule.getByRole("button", { name: "Gerar prévia" }).click();
  await expect(reschedule.getByText("2 aptos · 1 impedido")).toBeVisible();
  await reschedule.getByRole("button", { name: "Confirmar 2 reagendamentos" }).click();
  await expect(page.getByText(/2 ligações reagendadas/)).toBeVisible();
  expect(confirms).toEqual([{ scheduleIds: [1, 21], scheduledAt: "2027-01-02T10:00:00", operationId, version }]);
  await noSchedule(page).click();
  await page.getByRole("button", { name: "Exibir cartões", exact: true }).click();
  await selectPage.check();
  await expect(page.getByText("20 de 50 selecionados")).toBeVisible();
});
