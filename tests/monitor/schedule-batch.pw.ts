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
      if (path.endsWith("/options")) {
        await route.fulfill({ json: { data: { enabled: true, publicAvailable: false } } });
      } else if (path.endsWith("/preview")) {
        const selection = request.postDataJSON() as BatchSelection;
        expect(selection.customerIds).toEqual([1, 2, 21]);
        expect(selection.scheduledAt).toBe("2027-01-02T10:00:00");
        await route.fulfill({ json: { data: { operationId, version, items: selection.customerIds.map(customerId => ({
          customerId, name: `Cliente telefonia ${customerId}`, campaign: "Campanha",
          destination: "Ana", localAt: "2027-01-02T09:00:00", reason: customerId === 2 ? "PENDING" : null,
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
  await page.getByRole("button", { name: "Agendar em lote" }).click();
  await dialog(page).getByLabel("Data e hora do CRM").fill("2027-01-02T10:00");
  await dialog(page).getByRole("button", { name: "Gerar prévia" }).click();
  await expect(dialog(page).getByText("2 aptos · 1 impedidos")).toBeVisible();
  await expect(dialog(page).getByText("Já existe uma ligação pendente ou reservada.")).toBeVisible();
  await expect(dialog(page).getByText("02/01/2027 às 09:00").first()).toBeVisible();
  await dialog(page).getByRole("button", { name: "Confirmar 2 agendamentos" }).click();
  await expect(dialog(page).getByText(/Não foi possível confirmar a gravação/)).toBeVisible();
  expect(confirms).toEqual([{ operationId, version, customerIds: [1, 21], scheduledAt: "2027-01-02T10:00:00", destination: { kind: "current" } }]);
  await page.reload();
  await page.getByRole("tab", { name: "Telefonia", exact: true }).click();
  await noSchedule(page).click();
  await page.getByRole("button", { name: "Consultar comprovante do lote" }).click();
  await dialog(page).getByRole("button", { name: "Consultar comprovante", exact: true }).click();
  await expect(page.getByText(/2 ligações agendadas/)).toBeVisible();
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  await expect(page.getByRole("table").getByText("Cliente telefonia 71", { exact: true })).toBeVisible();
  expect(confirms).toHaveLength(1);
});

test("limpa a seleção quando o filtro é aplicado ou a empresa muda", async ({ page }) => {
  await setupTelephony(page, {
    schedules: async route => {
      const instance = route.request().headers()["x-crm-instance"];
      await route.fulfill({ json: { data: { enabled: instance === "tenant-a", publicAvailable: false } } });
      return true;
    },
  });
  await noSchedule(page).click();
  await select(page, 1).check();
  await page.getByRole("button", { name: "Exibir cartões", exact: true }).click();
  await expect(select(page, 1)).toBeChecked();
  await page.getByLabel("Pesquisar cliente ou telefone", { exact: true }).fill("Novo cliente");
  await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
  await expect(page.getByText("0 de 50 selecionados")).toBeVisible();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Selecionar cliente Novo cliente", exact: true }).check();
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await page.getByRole("tab", { name: "Telefonia", exact: true }).click();
  await noSchedule(page).click();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toHaveCount(0);
});
