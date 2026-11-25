import { test, expect, type Page } from "@playwright/test";
import type { Definition, Detail } from "../../src/lib/services/triage.service";

const flow: Definition = {
  entry: "start",
  nodes: [
    { id: "start", title: "Boas-vindas", type: "message", text: "Olá!", next: "sales" },
    { id: "sales", title: "Equipe de Vendas", type: "handoff", sectorId: 1 },
  ],
  fallbackSectorId: 1,
  timeoutMinutes: 30,
  maxInvalid: 2,
  schedule: { timezone: "America/Sao_Paulo", days: [] },
};
async function fixture(page: Page, conflict = false) {
  const channel = {
    id: 7,
    name: "Número de testes",
    activeVersionNumber: null,
    paused: true,
    hasDraft: false,
  };
  const sectors = [{ id: 1, name: "Vendas" }];
  const detail: Detail = {
    channelId: 7,
    channelName: channel.name,
    name: "Triagem",
    revision: 0,
    activeVersionId: null,
    activeName: null,
    activeDefinition: null,
    sectors,
    paused: true,
    template: flow,
    definition: flow,
    versions: [],
    history: [],
  };
  const sent: string[] = [];
  await page.route("**/api/whatsapp/triage/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    expect(req.headers().authorization).toBe("Bearer test-token");
    sent.push(req.method() + " " + path);
    let data: unknown = detail;
    if (path.endsWith("/context")) data = { isAdmin: true, channels: [channel], sectors };
    if (path.endsWith("/draft")) {
      if (conflict) {
        await route.fulfill({
          status: 409,
          json: { message: "Revisão alterada por outro supervisor." },
        });
        return;
      }
      const input = req.postDataJSON();
      expect(input.revision).toBe(detail.revision);
      Object.assign(detail, input, { revision: detail.revision + 1 });
    }
    if (path.endsWith("/validate")) data = { issues: [] };
    if (path.endsWith("/simulate"))
      data = {
        issues: [],
        turns: [
          {
            state: { answers: {} },
            visited: ["start", "sales"],
            messages: ["Olá!"],
            handoff: { sectorId: 1, reason: "configured" },
          },
        ],
      };
    if (path.endsWith("/publish")) {
      const version = {
        id: 1,
        number: 1,
        name: detail.name,
        createdAt: new Date().toISOString(),
        createdBy: 9,
      };
      detail.versions = [version];
      detail.activeVersionId = 1;
      detail.activeName = detail.name;
      detail.activeDefinition = detail.definition;
      detail.paused = false;
      detail.revision++;
    }
    if (path.endsWith("/pause")) {
      detail.paused = true;
      detail.revision++;
    }
    await route.fulfill({ json: { data } });
  });
  await page.goto("/tests/triage/index.html");
  return { detail, sent };
}
test("supervisor edita, simula, publica e pausa pelo mesmo editor", async ({ page }) => {
  const { detail } = await fixture(page);
  await expect(page.getByRole("textbox", { name: "Mensagem ao cliente", exact: true })).toHaveValue(
    "Olá!",
  );
  await page.getByLabel("Nome do bot", { exact: true }).fill("Recepção");
  await expect(page.getByRole("status").first()).toHaveText("Rascunho salvo");
  expect(detail.name).toBe("Recepção");
  await page.getByRole("button", { name: "Testar conversa", exact: true }).click();
  await page.getByRole("button", { name: "Iniciar teste" }).click();
  await expect(page.getByRole("log")).toContainText("Olá!");
  await expect(page.getByText("Destino · Vendas")).toBeVisible();
  await page.getByRole("button", { name: "Revisar publicação" }).click();
  await expect(
    page.getByRole("heading", { name: "Publicar bot · Número de testes" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar publicação" }).click();
  await page.getByRole("button", { name: "Pausar bot" }).click();
  await page.getByRole("button", { name: "Confirmar pausa" }).click();
  await expect(page.getByText(/Versão 1 · pausada/)).toBeVisible();
});
test("insere pergunta pelo teclado e preserva a saída existente", async ({ page }) => {
  const { detail } = await fixture(page);
  const insert = page.getByRole("button", {
    name: "Inserir etapa em Boas-vindas, saída Em seguida",
  });
  await insert.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Fazer pergunta", exact: true }).press("Enter");
  await page.getByLabel("Título no resumo do atendente").fill("Produto de interesse");
  await page.getByLabel("Mensagem ao cliente", { exact: true }).fill("Qual produto deseja?");
  await expect(page.getByRole("status").first()).toHaveText("Rascunho salvo");
  const question = detail.definition.nodes.find((n) => n.type === "question");
  expect(question?.next).toBe("sales");
  expect(detail.definition.nodes[0].next).toBe(question?.id);
});
test("mantém edição local diante de revisão conflitante", async ({ page }) => {
  const { sent } = await fixture(page, true);
  await page.getByLabel("Nome do bot", { exact: true }).fill("Alteração local");
  await expect(page.getByRole("alert")).toContainText("Revisão alterada");
  await expect(page.getByLabel("Nome do bot", { exact: true })).toHaveValue("Alteração local");
  await expect(page.getByRole("button", { name: "Revisar publicação" })).toBeDisabled();
  expect(sent.filter((p) => p.endsWith("/draft"))).toHaveLength(1);
});
