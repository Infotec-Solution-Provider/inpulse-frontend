import { test, expect, type Page } from "@playwright/test";
import type { AgentCatalog, Definition, Detail } from "../../src/lib/services/triage.service";

const greeting = "*Olá!*\n- Acompanhe seu pedido em https://example.com/pedido";
const flow: Definition = {
  entry: "start",
  nodes: [
    { id: "start", title: "Boas-vindas", type: "message", text: greeting, next: "sales" },
    { id: "sales", title: "Equipe de Vendas", type: "handoff", sectorId: 1 },
  ],
  fallbackSectorId: 1,
  timeoutMinutes: 30,
  maxInvalid: 2,
  schedule: { timezone: "America/Sao_Paulo", days: [] },
};
const agentCatalog: AgentCatalog = {
  enabled: true,
  agents: [
    { id: 31, name: "Assistente de Vendas" },
    { id: 32, name: "Assistente de Vendas" },
    { id: 83, name: "Assistente de Suporte" },
  ],
};
async function fixture(
  page: Page,
  {
    conflict = false,
    empty = false,
    isAdmin = true,
    catalog = agentCatalog,
    failCatalogOnce = false,
    definition = flow,
  } = {},
) {
  const channel = {
    id: 7,
    name: "Número de testes",
    activeVersionNumber: null,
    paused: true,
    hasDraft: false,
  };
  const sectors = [{ id: 1, name: "Vendas" }];
  const detail: Detail = {
    botId: 71,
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
    definition,
    versions: [],
    history: [],
  };
  const sent: string[] = [];
  const bots = new Map<number, Detail>(empty ? [] : [[detail.botId, detail]]);
  await page.route("**/api/whatsapp/triage/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    expect(req.headers().authorization).toBe("Bearer test-token");
    sent.push(req.method() + " " + path);
    const routeBot = /\/channels\/7\/bots\/(\d+)(?:\/|$)/.exec(path);
    const target = routeBot ? bots.get(Number(routeBot[1])) : undefined;
    let data: unknown = target;
    if (path.endsWith("/context")) data = { isAdmin, channels: [channel], sectors };
    if (path.endsWith("/agents")) {
      expect(path).toBe("/api/whatsapp/triage/channels/7/agents");
      if (failCatalogOnce) {
        failCatalogOnce = false;
        await route.fulfill({ status: 503, json: { message: "Catálogo indisponível." } });
        return;
      }
      data = catalog;
    }
    if (path.endsWith("/bots")) {
      if (req.method() === "GET")
        data = {
          defaultBotId: bots.keys().next().value ?? null,
          bots: [...bots.values()].map((b) => ({
            id: b.botId,
            name: b.name,
            paused: b.paused,
            activeVersionId: b.activeVersionId,
            revision: b.revision,
          })),
        };
      else {
        const next = {
          ...structuredClone(detail),
          botId: 72,
          name: req.postDataJSON().name,
          revision: 1,
          activeVersionId: null,
          activeDefinition: null,
          paused: true,
          versions: [],
          history: [],
        };
        bots.set(next.botId, next);
        data = next;
      }
    }
    if (path.endsWith("/draft")) {
      if (conflict) {
        await route.fulfill({
          status: 409,
          json: { message: "Revisão alterada por outro supervisor." },
        });
        return;
      }
      const input = req.postDataJSON();
      expect(input.revision).toBe(target!.revision);
      Object.assign(target!, input, { revision: target!.revision + 1 });
    }
    if (path.endsWith("/validate")) data = { issues: [] };
    if (path.endsWith("/simulate")) {
      const candidate: Definition = req.postDataJSON().definition;
      const agentId = candidate.nodes.find((node) => node.type === "ai_agent")?.agentId;
      const agent = catalog.agents.find((item) => item.id === agentId);
      data = {
        issues: [],
        turns: [
          {
            state: { answers: {} },
            visited: ["start", "sales"],
            messages: [greeting],
            handoff: agent ? null : { sectorId: 1, reason: "configured" },
            ...(agent && { aiHandoff: { agentId: agent.id, agentName: agent.name } }),
          },
        ],
      };
    }
    if (path.endsWith("/publish")) {
      const version = {
        id: target!.botId * 100 + target!.versions.length + 1,
        number: target!.versions.length + 1,
        name: target!.name,
        createdAt: new Date().toISOString(),
        createdBy: 9,
      };
      target!.versions.unshift(version);
      target!.activeVersionId = version.id;
      target!.activeName = target!.name;
      target!.activeDefinition = target!.definition;
      target!.paused = false;
      target!.revision++;
    }
    if (path.endsWith("/pause")) {
      target!.paused = true;
      target!.revision++;
    }
    if (path.endsWith("/rollback")) {
      expect(target!.versions.some((v) => v.id === req.postDataJSON().versionId)).toBeTruthy();
      target!.activeVersionId = req.postDataJSON().versionId;
      target!.paused = false;
      target!.revision++;
    }
    if (data === undefined) throw Error("Rota inesperada " + path);
    await route.fulfill({ json: { data } });
  });
  await page.goto("/tests/triage/index.html");
  return { detail, sent, bots };
}
test("supervisor edita, simula, publica e pausa pelo mesmo editor", async ({ page }) => {
  const { detail } = await fixture(page);
  await expect(page.getByRole("textbox", { name: "Mensagem ao cliente", exact: true })).toHaveValue(
    greeting,
  );
  await page.getByLabel("Nome do bot", { exact: true }).fill("Recepção");
  await expect(page.getByRole("status").first()).toHaveText("Rascunho salvo");
  expect(detail.name).toBe("Recepção");
  await page.getByRole("button", { name: "Testar conversa", exact: true }).click();
  await page.getByRole("button", { name: "Iniciar teste" }).click();
  const transcript = page.getByRole("log");
  await expect(transcript.locator("strong")).toHaveText("Olá!");
  await expect(transcript.getByRole("listitem")).toContainText("Acompanhe seu pedido");
  await expect(transcript.getByRole("link", { name: "https://example.com/pedido" })).toHaveAttribute("href", "https://example.com/pedido");
  await expect(page.getByText("Destino · Vendas")).toBeVisible();
  await page.getByRole("button", { name: "Revisar publicação" }).click();
  await expect(
    page.getByRole("heading", { name: "Publicar bot · Recepção · Número de testes" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar publicação" }).click();
  await page.getByRole("button", { name: "Pausar bot" }).click();
  await page.getByRole("button", { name: "Confirmar pausa" }).click();
  await expect(page.getByText(/Versão 1 · pausada/)).toBeVisible();
});
test("cria dois bots no mesmo número, salva o rascunho ao trocar e publica, pausa e reverte independentemente", async ({
  page,
}) => {
  const { bots, detail, sent } = await fixture(page);
  const choose = page.getByRole("combobox", { name: "Bot do canal", exact: true });
  const nome = page.getByLabel("Nome do bot", { exact: true });
  async function publish() {
    await page.getByRole("button", { name: "Revisar publicação" }).click();
    await page.getByRole("button", { name: "Confirmar publicação" }).click();
    await expect(page.getByRole("button", { name: "Pausar bot" })).toBeVisible();
  }
  await expect(choose).toHaveValue("71");
  await publish();
  const firstVersion = detail.activeVersionId;
  await page.getByRole("button", { name: "Criar bot", exact: true }).click();
  await page.getByLabel("Nome do novo bot").fill("Pós-venda");
  await page.getByRole("button", { name: "Criar rascunho" }).click();
  await expect(choose).toHaveValue("72");
  await expect(nome).toHaveValue("Pós-venda");
  await publish();
  await expect(choose.locator("option").filter({ hasText: "Publicado" })).toHaveCount(2);
  await page.getByRole("button", { name: "Fluxo", exact: true }).click();
  await nome.fill("Pesquisa após entrega");
  await choose.selectOption("71");
  await expect(nome).toHaveValue("Triagem");
  expect(bots.get(72)?.name).toBe("Pesquisa após entrega");
  await choose.selectOption("72");
  await expect(nome).toHaveValue("Pesquisa após entrega");
  await publish();
  await page.getByRole("button", { name: "Pausar bot" }).click();
  await page.getByRole("button", { name: "Confirmar pausa" }).click();
  await expect(choose.locator("option").filter({ hasText: "Pausado" })).toHaveCount(1);
  expect(detail.paused).toBe(false);
  await page.getByRole("button", { name: "Ativar versão 1", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar reversão" }).click();
  await expect(page.getByText("Versão 1 · em atendimento", { exact: false })).toBeVisible();
  expect(detail.activeVersionId).toBe(firstVersion);
  expect(bots.get(72)?.activeVersionId).toBe(7201);
  expect(sent).toContain("POST /api/whatsapp/triage/channels/7/bots/72/rollback");
});
test("supervisor delegado cria o primeiro bot do canal vazio e não gerencia delegações", async ({
  page,
}) => {
  const { sent } = await fixture(page, { empty: true, isAdmin: false });
  await expect(page.getByText("Crie o primeiro bot deste canal.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Acessos do canal" })).toHaveCount(0);
  await page.getByRole("button", { name: "Criar bot" }).click();
  await page.getByLabel("Nome do novo bot").fill("Recepção");
  await page.getByRole("button", { name: "Criar rascunho" }).click();
  await expect(page.getByRole("textbox", { name: "Nome do bot", exact: true })).toHaveValue(
    "Recepção",
  );
  expect(sent.filter((s) => s.endsWith("/publish"))).toHaveLength(0);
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
test("explica as etapas no seletor e só insere a opção escolhida", async ({ page }) => {
  const { detail, sent } = await fixture(page);
  const map = page.getByRole("navigation", { name: "Mapa da conversa" });
  await page.getByRole("button", { name: "Adicionar etapa", exact: true }).click();
  const picker = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Adicionar etapa", exact: true }),
  });
  const names = [
    "Enviar mensagem",
    "Oferecer opções",
    "Fazer pergunta",
    "Verificar resposta",
    "Verificar horário",
    "Encaminhar para equipe",
    "Acionar agente de IA",
  ];
  const descriptions = new Set<string>();
  for (const name of names) {
    const help = picker.getByRole("button", { name: "Sobre a etapa: " + name, exact: true });
    const choice = picker.getByRole("button", { name, exact: true });
    await expect(choice).toBeVisible();
    await help.hover();
    const tip = page.getByRole("tooltip");
    await expect(tip).toBeVisible();
    const description = (await tip.innerText()).trim();
    expect(description).not.toBe("");
    expect(description).not.toBe(name);
    descriptions.add(description);
    await expect(help).toHaveAccessibleDescription(description);
    await help.click();
    await expect(choice).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tip).toBeHidden();
  }
  expect(descriptions.size).toBe(names.length);
  await expect(map.getByRole("button", { name: /^Sobre a etapa:/ })).toHaveCount(2);
  expect(sent.some((call) => call.endsWith("/draft"))).toBe(false);

  await picker.getByRole("button", { name: "Oferecer opções", exact: true }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Título no resumo do atendente" })).toHaveValue(
    "Oferecer opções",
  );
  await expect(page.getByRole("status").first()).toHaveText("Rascunho salvo");
  expect(detail.definition.nodes.map((node) => node.type)).toEqual(["message", "handoff", "menu"]);
});

test("supervisor delegado configura e simula a entrega terminal a um agente de IA", async ({ page }) => {
  const { detail, sent } = await fixture(page, { isAdmin: false });
  const addAi = page.getByRole("button", { name: "Acionar agente de IA", exact: true });
  await page.getByRole("button", {
    name: "Inserir etapa em Boas-vindas, saída Em seguida",
  }).click();
  await expect(addAi).toBeDisabled();
  await expect(page.getByText(/adicione a etapa separadamente/)).toBeVisible();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();

  await page.getByRole("button", { name: "Começar em branco" }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar primeira etapa" }).click();
  await addAi.click();
  const select = page.getByRole("combobox", { name: "Agente de IA", exact: true });
  await expect(select.getByRole("option", { name: "Assistente de Vendas (#31)" })).toHaveCount(1);
  await expect(select.getByRole("option", { name: "Assistente de Vendas (#32)" })).toHaveCount(1);
  await select.selectOption({ label: "Assistente de Suporte" });
  await expect(page.getByText(/equipe de contingência do bot/)).toBeVisible();
  await expect(page.getByLabel("Em seguida", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("status").first()).toHaveText("Rascunho salvo");
  expect(detail.definition.nodes).toEqual([{
    id: detail.definition.entry,
    type: "ai_agent",
    title: "Acionar agente de IA",
    agentId: 83,
  }]);
  expect(detail.definition.fallbackSectorId).toBe(1);

  await page.getByRole("button", { name: "Testar conversa", exact: true }).click();
  await page.getByRole("button", { name: "Iniciar teste" }).click();
  await expect(page.getByText("Destino · Agente de IA · Assistente de Suporte")).toBeVisible();
  await expect(page.getByLabel("Responder como cliente")).toHaveCount(0);
  await page.getByRole("button", { name: "Revisar publicação" }).click();
  await page.getByRole("button", { name: "Confirmar publicação" }).click();
  await expect(page.getByRole("button", { name: "Pausar bot" })).toBeVisible();
  expect(sent).toContain("POST /api/whatsapp/triage/channels/7/bots/71/publish");
});

test("repete a consulta do catálogo de IA e indica quando está vazio", async ({ page }) => {
  await fixture(page, { catalog: { enabled: true, agents: [] }, failCatalogOnce: true });
  await page.getByRole("button", { name: "Adicionar etapa", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Não foi possível carregar os agentes de IA.");
  await expect(page.getByRole("button", { name: "Fazer pergunta", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await expect(page.getByText("Nenhum agente de IA ativo disponível para este canal.")).toBeVisible();
  await page.getByRole("button", { name: "Acionar agente de IA", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Agente de IA", exact: true })).toBeDisabled();
});

test("mantém a etapa existente ao desabilitar o catálogo de IA do canal", async ({ page }) => {
  const definition: Definition = {
    ...flow,
    entry: "ai",
    nodes: [{ id: "ai", type: "ai_agent", title: "Suporte por IA", agentId: 83 }],
  };
  const { detail } = await fixture(page, { catalog: { enabled: false, agents: [] }, definition });
  const select = page.getByRole("combobox", { name: "Agente de IA", exact: true });
  await expect(select).toBeDisabled();
  await expect(select).toHaveValue("83");
  await expect(select.locator("option:checked")).toHaveText("Agente #83 indisponível");
  await expect(page.getByText("Os agentes de IA estão indisponíveis para este canal.")).toBeVisible();
  await page.getByRole("button", { name: "Adicionar etapa", exact: true }).click();
  await expect(page.getByRole("button", { name: "Acionar agente de IA", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Encaminhar para equipe", exact: true })).toBeEnabled();
  expect(detail.definition.nodes[0].agentId).toBe(83);
});

test("a ajuda no mapa e no formulário funciona por teclado sem trocar a seleção", async ({
  page,
}) => {
  const { sent } = await fixture(page);
  const map = page.getByRole("navigation", { name: "Mapa da conversa" });
  const name = page.getByRole("textbox", { name: "Nome da etapa", exact: true });
  const form = page.locator("section").filter({ has: name });
  const label = "Sobre a etapa: Encaminhar para equipe";
  const handoff = map.getByRole("button", {
    name: "Encaminhar para equipe Equipe de Vendas",
    exact: true,
  });
  const mapHelp = map.getByRole("button", { name: label, exact: true });
  const tip = page.getByRole("tooltip");

  await expect(name).toHaveValue("Boas-vindas");
  await handoff.press("Tab");
  await expect(mapHelp).toBeFocused();
  await expect(tip).toBeVisible();
  const description = (await tip.innerText()).trim();
  await expect(mapHelp).toHaveAccessibleDescription(description);
  await mapHelp.press("Enter");
  await expect(name).toHaveValue("Boas-vindas");
  await mapHelp.press("Escape");
  await expect(tip).toBeHidden();

  await handoff.press("Enter");
  await expect(name).toHaveValue("Equipe de Vendas");
  const formHelp = form.getByRole("button", { name: label, exact: true });
  await formHelp.focus();
  await expect(tip).toHaveText(description);
  await expect(formHelp).toHaveAccessibleDescription(description);
  await formHelp.press("Escape");
  await expect(tip).toBeHidden();
  await expect(name).toHaveValue("Equipe de Vendas");
  expect(sent.some((call) => call.endsWith("/draft"))).toBe(false);
});
test("mantém edição local diante de revisão conflitante", async ({ page }) => {
  const { sent } = await fixture(page, { conflict: true });
  await page.getByLabel("Nome do bot", { exact: true }).fill("Alteração local");
  await expect(page.getByRole("alert")).toContainText("Revisão alterada");
  await expect(page.getByLabel("Nome do bot", { exact: true })).toHaveValue("Alteração local");
  await expect(page.getByRole("button", { name: "Revisar publicação" })).toBeDisabled();
  expect(sent.filter((p) => p.endsWith("/draft"))).toHaveLength(1);
});
