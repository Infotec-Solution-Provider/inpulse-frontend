import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import type { MonitorFiltersState } from "../../src/app/(private)/[instance]/monitor/types";
import { getUiPalette, uiPalette, UI_THEME_PROFILES, type UiThemeProfile } from "../../src/lib/ui-system/tokens";

function cssRgb(hex: string) {
  return `rgb(${[1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16)).join(", ")})`;
}

function luminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

interface Query {
  page: number;
  pageSize: number;
  filters: MonitorFiltersState;
}
function item(id: number, title: string, waiting = true) {
  return {
    id,
    instance: "tenant-a",
    chatType: "wpp",
    contactId: id + 100,
    userId: 2,
    sectorId: 1,
    isFinished: false,
    startedAt: "2026-09-25T09:00:00.000Z",
    finishedAt: null,
    contact: { id: id + 100, name: title, phone: "5511900000000" },
    customer: { RAZAO: "Empresa demonstrativa", CPF_CNPJ: "00000000000" },
    operational: {
      status: waiting ? "waiting_agent" : "waiting_customer",
      lastMessageAt: new Date().toISOString(),
      lastMessagePreview: waiting
        ? "Preciso de ajuda com o atendimento."
        : "Aguardamos sua confirmação.",
      waitingSince: new Date(Date.now() - 42 * 60_000).toISOString(),
      unreadCount: waiting ? 2 : 0,
      channel: "WhatsApp · WABA",
      deliveryStatus: waiting ? null : "UNKNOWN",
      slaBreached: waiting,
    },
  };
}
async function setup(page: Page, handler?: (route: Route, query: Query) => Promise<boolean>, search = "") {
  const queries: Query[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/whatsapp/monitor/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/messages")) {
      await route.fulfill({
        json: {
          data: {
            messages: [
              {
                id: 1,
                from: "customer",
                body: "Mensagem do histórico",
                timestamp: String(Date.now()),
                type: "chat",
                status: "RECEIVED",
              },
            ],
            nextCursor: null,
          },
        },
      });
    } else if (url.endsWith("/people")) {
      const { page } = route.request().postDataJSON();
      await route.fulfill({ json: { data: { contacts: [], customers: [], page, hasNext: false } } });
    } else if (url.endsWith("/summary")) {
      await route.fulfill({
        json: {
          data: {
            inProgress: 35,
            waitingAgent: 20,
            waitingCustomer: 15,
            unread: 20,
            overdue: 5,
            scheduled: 3,
            slaMinutes: 30,
          },
        },
      });
    } else {
      const query = route.request().postDataJSON() as Query;
      queries.push(query);
      if (handler && (await handler(route, query))) return;
      const totalCount = query.filters.searchText ? 1 : 35;
      const start = (query.page - 1) * query.pageSize;
      const items = Array.from(
        { length: Math.max(0, Math.min(query.pageSize, totalCount - start)) },
        (_, index) =>
          item(
            start + index + 1,
            query.filters.searchText || `Contato ${start + index + 1}`,
            index % 2 === 0,
          ),
      );
      await route.fulfill({
        json: { data: { items, totalCount, page: query.page, pageSize: query.pageSize } },
      });
    }
  });
  await page.goto(`/tests/monitor/index.html${search}`);
  await expect(page.getByRole("heading", { name: "Monitoria de conversas" })).toBeVisible();
  return { queries, errors };
}

async function constrainConversationResults(page: Page, width?: number) {
  await page.locator(".ip-conversation-results").evaluate((results, maxWidth) => {
    (results as HTMLElement).style.maxWidth = maxWidth === undefined ? "" : `${maxWidth}px`;
  }, width);
}

for (const layout of ["lista compacta", "cartões"]) {
  test(`ajusta as ações no modo ${layout} à largura disponível sem mudar o viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { errors } = await setup(page, undefined, "?assistant-navigation&assistant-actions");
    await page.getByRole("button", { name: `Exibir ${layout}`, exact: true }).click();
    const row = page.getByRole("article", { name: /^Contato 1,/ });
    const view = row.getByRole("button", { name: "Visualizar conversa de Contato 1", exact: true });
    const priority = row.getByRole("button", { name: "Alterar urgência de Contato 1", exact: true });
    const transfer = row.getByRole("button", { name: "Transferir atendimento de Contato 1", exact: true });
    const finish = row.getByRole("button", { name: "Finalizar atendimento de Contato 1", exact: true });
    const assistant = row.getByRole("link", { name: "Abrir no Assistente", exact: true });
    const overflow = row.getByRole("button", { name: "Mais ações de Contato 1", exact: true });

    await expect(view).toBeVisible();
    await expect(priority).toBeVisible();
    await expect(transfer).toBeVisible();
    await expect(finish).toBeVisible();
    await expect(assistant).toBeVisible();
    await expect(overflow).toHaveCount(0);

    await constrainConversationResults(page, 360);
    await expect(overflow).toBeVisible();
    await expect(view).toBeVisible();
    await expect(priority).toHaveCount(0);
    await expect(transfer).toHaveCount(0);
    await expect(finish).toHaveCount(0);
    await expect(assistant).toHaveCount(0);
    expect(await page.locator(".ip-conversation-results").evaluate((results) =>
      results.scrollWidth <= results.clientWidth + 1,
    )).toBe(true);

    await overflow.focus();
    await page.keyboard.press("Enter");
    const transferItem = page.getByRole("menuitem", { name: "Transferir atendimento de Contato 1", exact: true });
    await expect(page.getByRole("menuitem", { name: "Alterar urgência", exact: true })).toBeVisible();
    await expect(transferItem).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Finalizar atendimento de Contato 1", exact: true })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Abrir no Assistente", exact: true })).toBeVisible();

    await constrainConversationResults(page);
    await expect(transferItem).toHaveCount(0);
    await expect(overflow).toHaveCount(0);
    await expect(priority).toBeVisible();
    await expect(transfer).toBeVisible();
    await expect(finish).toBeVisible();
    await expect(assistant).toBeVisible();
    expect(page.viewportSize()?.width).toBe(1440);
    expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("distingue os tipos de conversa por faixa e texto em claro, escuro e celular", async ({ page }) => {
  const types = [
    { id: "external-chat", label: "Atendimento", light: "#1d4ed8", dark: "#93c5fd" },
    { id: "internal-chat", label: "Conversa interna", light: "#7e22ce", dark: "#d8b4fe" },
    { id: "internal-group", label: "Grupo interno", light: "#115e59", dark: "#5eead4" },
    { id: "schedule", label: "Agendamento", light: "#9d174d", dark: "#f9a8d4" },
    { id: "finished-chat", label: "Finalizado", light: "#475569", dark: "#cbd5e1" },
  ];
  const schedule = {
    id: 4,
    sectorId: 1,
    scheduledFor: 2,
    scheduledAt: "2026-11-30T13:00:00.000Z",
    scheduleDate: "2026-12-02T13:00:00.000Z",
    contact: { id: 104, name: "Contato agendado" },
    operational: { status: "scheduled" },
  };
  const internal = {
    id: 2,
    chatType: "internal",
    creatorId: 2,
    users: [{ CODIGO: 2, NOME: "Iara" }, { CODIGO: 3, NOME: "Nair" }],
    operational: { status: "in_progress" },
  };
  const finished = item(5, "Encerrado", false);
  await setup(page, async (route) => {
    const items = [
      { ...item(1, "Cliente com retorno"), schedule },
      internal,
      { ...internal, id: 3, isGroup: true, groupName: "Equipe de triagem" },
      schedule,
      { ...finished, isFinished: true, operational: { ...finished.operational, status: "finished" } },
    ];
    await route.fulfill({ json: { data: { items, totalCount: items.length, page: 1, pageSize: 20 } } });
    return true;
  });

  const assertTypeColors = async (mode: "light" | "dark") => {
    for (const type of types) {
      const card = page.locator(`[data-conversation-type="${type.id}"]`);
      const label = card.locator(".ip-conversation-type-label");
      await expect(label).toBeVisible();
      await expect(label).toHaveText(type.label);
      await expect(label).toHaveCSS("color", cssRgb(type[mode]));
      const stripe = await card.evaluate((node) => {
        const style = getComputedStyle(node, "::before");
        return { color: style.backgroundColor, width: style.width };
      });
      expect(stripe).toEqual({ color: cssRgb(type[mode]), width: "4px" });
      for (const profile of Object.keys(UI_THEME_PROFILES) as UiThemeProfile[]) {
        const { surface, surfaceMuted, surfaceRaised } = getUiPalette(mode, profile);
        for (const background of [surface, surfaceMuted, surfaceRaised]) {
          const [lighter, darker] = [luminance(type[mode]), luminance(background)].sort((a, b) => b - a);
          expect((lighter + 0.05) / (darker + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  };

  const active = page.locator('[data-conversation-type="external-chat"]');
  await expect(active.getByText(/Agendado para:/)).toBeVisible();
  await expect(active.getByText("Agendamento", { exact: true })).toHaveCount(0);
  await expect(active.locator("[title^='Telefone:']")).toBeVisible();
  await expect(active.getByText("CPF/CNPJ:", { exact: true })).toBeAttached();
  await expect(page.getByRole("list", { name: "Lista compacta de conversas" })).toBeVisible();
  await assertTypeColors("light");
  await page.screenshot({ path: "test-results/monitor-type-colors-compact.png" });

  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await expect(page.getByRole("list", { name: "Lista de conversas", exact: true })).toBeVisible();
  await page.evaluate(() => window.monitorHarness.dark());
  await assertTypeColors("dark");
  await page.screenshot({ path: "test-results/monitor-type-colors-dark.png" });

  await page.setViewportSize({ width: 320, height: 740 });
  await assertTypeColors("dark");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: "test-results/monitor-type-colors-mobile.png" });
});

test("urgência na Monitoria usa bandeira e acesso direto no cartão e na prévia", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("inpulse.ui-monitor-priority-style", "rail"));
  let priority = "NORMAL";
  const saved: string[] = [];
  await page.route("**/api/whatsapp/chats/11/priority", async route => {
    expect(route.request().method()).toBe("PATCH");
    priority = route.request().postDataJSON().priority;
    saved.push(priority);
    await route.fulfill({ json: { data: { id: 11, priority } } });
  });
  const { errors } = await setup(page, async route => {
    const items = [
      { ...item(11, "Atendimento ativo"), priority, customer: { RAZAO: "Empresa de teste" } },
      { ...item(12, "Encerrado"), priority: "LOW", isFinished: true },
      { id: 13, chatType: "internal", users: [{ CODIGO: 2, NOME: "Ana" }], operational: { status: "in_progress" } },
    ];
    await route.fulfill({ json: { data: { items, totalCount: items.length, page: 1, pageSize: 20 } } });
    return true;
  });
  const active = page.locator('[data-conversation-type="external-chat"]');
  const finished = page.locator('[data-conversation-type="finished-chat"]');
  const internal = page.locator('[data-conversation-type="internal-chat"]');
  const mark = active.locator(".ip-conversation-title .ip-chat-priority-badge");
  await expect(mark.locator(".lucide-flag")).toBeVisible();
  await expect(mark).toHaveText("Normal");
  await expect(active.getByRole("combobox")).toHaveCount(0);
  await expect(internal.locator(".ip-chat-priority-badge")).toHaveCount(0);
  await expect(finished.getByText("Normal", { exact: true })).toBeVisible();
  await expect(finished.getByRole("button", { name: /^Alterar urgência/ })).toHaveCount(0);
  await expect(finished.getByRole("button", { name: /^Mais ações/ })).toHaveCount(0);

  await active.getByRole("button", { name: "Alterar urgência de Atendimento ativo", exact: true }).click();
  await expect(page.getByRole("menuitemradio", { name: "Normal" })).toBeChecked();
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await page.getByRole("menuitemradio", { name: "Alta", exact: true }).click();
  await expect(mark).toHaveText("Alta");
  await expect(active.locator("h3")).toHaveCSS("color", await mark.evaluate(el => getComputedStyle(el).color));
  await active.getByRole("button", { name: /Visualizar/ }).click();
  const preview = page.getByRole("dialog", { name: "Atendimento ativo", exact: true });
  await expect(preview.getByText("Alta", { exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Alterar urgência de Atendimento ativo", exact: true }).click();
  await expect(page.getByRole("menuitemradio", { name: "Alta", exact: true })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "Urgente" }).click();
  await expect(preview.getByText("Urgente", { exact: true })).toBeVisible();
  await expect(preview.getByRole("heading", { name: "Atendimento ativo" })).toHaveCSS("color", await preview.getByText("Urgente", { exact: true }).evaluate(el => getComputedStyle(el).color));
  await preview.getByRole("button", { name: "Fechar conversa" }).click();
  await expect(mark).toHaveText("Urgente");
  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(mark).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(saved).toEqual(["HIGH", "URGENCY"]);
  expect(errors).toEqual([]);
});

test("Conversa filtra por código ERP e explica os campos encontrados", async ({ page }) => {
  const { queries } = await setup(page, async (route, query) => {
    if (query.filters.searchText !== "00123") return false;
    const chat = { ...item(1, "Contato por código"), customer: { RAZAO: "Empresa", CPF_CNPJ: "00123456789", COD_ERP: "00123" }, searchMatches: query.filters.searchColumn === "all" ? ["document", "erpCode"] : ["erpCode"] };
    await route.fulfill({ json: { data: { items: [chat], totalCount: 1, page: 1, pageSize: 20 } } });
    return true;
  });
  await page.getByRole("combobox", { name: "Buscar em" }).click();
  await page.getByRole("option", { name: "Código ERP", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Pesquisar" });
  await search.fill("00123");
  await search.press("Enter");
  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({
    searchText: "00123", searchColumn: "erpCode",
  });
  const card = page.getByRole("article", { name: /Contato por código/ });
  await expect(card.getByText("Encontrado por Código ERP", { exact: true })).toBeVisible();
  await expect(card.locator("mark")).toHaveText(["00123"]);
  await search.fill("rascunho");
  await expect(card.locator("mark")).toHaveText(["00123"]);
  await search.fill("00123");
  await page.getByRole("combobox", { name: "Buscar em" }).click();
  await page.getByRole("option", { name: "Todos os campos", exact: true }).click();
  await search.press("Enter");
  await expect(card.getByText(/Encontrado por CPF\/CNPJ · Código ERP/)).toBeVisible();
  await expect(card.locator("mark")).toHaveText(["001.23", "00123"]);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(card.getByText(/Encontrado por CPF\/CNPJ · Código ERP/)).toBeVisible();
  await expect(card.locator("mark")).toHaveText(["001.23", "00123"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("marca a espera do cliente sem exibir aviso quando aguarda retorno dele", async ({ page }) => {
  const now = Date.now();
  await setup(page, async (route) => {
    const items = [29, 30, 1440, 2000].map((minutes, index) => {
      const chat = item(index + 1, `Espera ${index + 1}`, index !== 3);
      chat.operational.waitingSince = new Date(now - minutes * 60_000).toISOString();
      return chat;
    });
    const withoutDelivery = item(5, "Sem pendência de resposta", false);
    withoutDelivery.operational.deliveryStatus = null;
    items.push(withoutDelivery);
    await route.fulfill({ json: { data: { items, totalCount: 5, page: 1, pageSize: 20 } } });
    return true;
  });
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  await expect(cards.nth(0).locator("[data-wait-severity='normal']")).toBeVisible();
  const warning = cards.nth(1).locator("[data-wait-severity='warning']");
  const critical = cards.nth(2).locator("[data-wait-severity='critical']");
  await expect(warning).toHaveCSS("color", cssRgb(uiPalette.light.warning));
  await expect(critical).toHaveCSS("color", cssRgb(uiPalette.light.danger));
  for (const index of [1, 2]) {
    await expect(cards.nth(index).locator(".ip-conversation-type-label")).toHaveCSS("color", cssRgb("#1d4ed8"));
  }
  await expect(warning).toHaveAttribute("title", /Atenção a partir de 30 min; crítica a partir de 1440 min/);
  await expect(critical.getByText("Espera crítica:", { exact: true })).toBeAttached();
  await expect(cards.nth(3).locator("[data-wait-severity]")).toHaveCount(0);
  await expect(cards.nth(3)).toHaveAttribute("aria-label", "Espera 4, Em atendimento");
  await expect(cards.nth(3).getByText(/Aguardando cliente/)).toHaveCount(0);
  await expect(cards.nth(3).locator(".ip-conversation-status")).toHaveCount(0);
  await expect(cards.nth(3).getByText("Envio sem confirmação", { exact: true })).toBeVisible();
  await expect(cards.nth(4).locator(".ip-conversation-operation")).toHaveCount(0);
  await page.screenshot({ path: "test-results/monitor-wait-colors-light.png" });
  await page.evaluate(() => window.monitorHarness.dark());
  await expect(warning).toHaveCSS("color", cssRgb(uiPalette.dark.warning));
  await expect(critical).toHaveCSS("color", cssRgb(uiPalette.dark.danger));
  await expect(page.locator(".ip-conversation-card").first()).toHaveCSS("background-color", cssRgb(uiPalette.dark.surface));
  await page.screenshot({ path: "test-results/monitor-wait-colors-dark.png" });
});

test("usa os parâmetros e atualiza a cor com o relógio mesmo com atualização automática desligada", async ({ page }) => {
  const now = new Date("2026-11-12T17:00:00Z");
  await page.clock.install({ time: now });
  await setup(page, async (route) => {
    const chat = item(1, "Espera configurada");
    chat.operational.waitingSince = new Date(now.getTime() - 60_000).toISOString();
    await route.fulfill({ json: { data: { items: [chat], totalCount: 1, page: 1, pageSize: 20 } } });
    return true;
  }, "?wait-warning=2&wait-critical=3");
  await page.getByRole("button", { name: "Pausar atualização automática" }).click();
  const card = page.getByRole("article").first();
  await expect(card.locator("[data-wait-severity='normal']")).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect(card.locator("[data-wait-severity='warning']")).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect(card.locator("[data-wait-severity='critical']")).toBeVisible();
  await expect(card.locator("[data-wait-severity='critical']")).toHaveAttribute("title", /Atenção a partir de 2 min; crítica a partir de 3 min/);
  await page.screenshot({ path: "test-results/monitor-wait-colors-custom.png" });
});

test("aplica filtros, persiste preferências sem texto e pagina os resultados", async ({ page }) => {
  const { queries, errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("list", { name: "Lista compacta de conversas" })).toBeVisible();
  const first = page.getByRole("article").first();
  await expect(first.getByText("2 mensagens não lidas", { exact: true })).toBeAttached();
  await expect(first.getByText(/^d+ não lidas?$/)).toHaveCount(0);
  const before = queries.length;
  await page.getByLabel("Pesquisar", { exact: true }).fill("nova busca");
  await expect(page.getByText("Há alterações de filtros para aplicar.")).toBeVisible();
  expect(queries).toHaveLength(before);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  expect(queries.at(-1)?.filters.searchText).toBe("nova busca");
  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await page.reload();
  await expect(page.getByRole("list", { name: "Lista de conversas", exact: true })).toBeVisible();
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("");
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(page.getByRole("article")).toHaveCount(15);
  expect(queries.at(-1)?.page).toBe(2);
  expect(errors).toEqual([]);
});

test("ignora resposta antiga e isola preferências/dados ao mudar instância", async ({ page }) => {
  let release: (() => void) | undefined;
  const { queries } = await setup(page, async (route, query) => {
    if (query.filters.searchText !== "lenta") return false;
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route
      .fulfill({
        json: {
          data: { items: [item(99, "Resposta antiga")], totalCount: 1, page: 1, pageSize: 20 },
        },
      })
      .catch(() => {});
    return true;
  });
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByLabel("Pesquisar", { exact: true }).fill("lenta");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect.poll(() => !!release).toBe(true);
  await page.getByLabel("Pesquisar", { exact: true }).fill("atual");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^atual\b/ })).toBeVisible();
  release?.();
  await page.getByRole("button", { name: "Exibir cartões" }).click();
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("");
  await expect(
    page.getByRole("list", { name: "Lista compacta de conversas", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Resposta antiga", { exact: true })).toHaveCount(0);
  expect(queries.at(-1)?.filters.searchText).toBe("");
});

test("erro mantém diagnóstico visível e retry recupera a lista", async ({ page }) => {
  let fails = true;
  const { errors } = await setup(page, async (route) => {
    if (!fails) return false;
    fails = false;
    await route.fulfill({ status: 503, json: { message: "Indisponível" } });
    return true;
  });
  await expect(page.getByRole("alert")).toContainText("Não foi possível carregar a monitoria");
  await expect(page.getByText("Nenhuma conversa encontrada")).toHaveCount(0);
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("pausa eventos, permite atualização manual e retoma sem duplicar listeners", async ({
  page,
}) => {
  await page.clock.install();
  const { queries } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  const listeners = await page.evaluate(() => window.monitorHarness.listeners());
  await page.getByRole("button", { name: "Pausar atualização automática" }).click();
  const initial = queries.length;
  await page.evaluate(() => window.monitorHarness.emit());
  await page.waitForTimeout(250);
  expect(queries).toHaveLength(initial);
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect.poll(() => queries.length).toBe(initial + 1);
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
  await page.evaluate(() => window.monitorHarness.refreshToken());
  await expect.poll(() => queries.length).toBe(initial + 2);
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(listeners);
  await page.getByRole("button", { name: "Retomar atualização automática" }).click();
  await page.clock.runFor(5_100);
  await expect.poll(() => queries.length).toBe(initial + 3);
});

test("respeita Retry-After mesmo após tentativa manual", async ({ page }) => {
  await page.clock.install();
  let fail = true;
  const { queries } = await setup(page, async (route) => {
    if (!fail) return false;
    fail = false;
    await route.fulfill({
      status: 429,
      headers: { "Retry-After": "10" },
      json: { code: "READ_REQUEST_LIMIT", retryAfterSeconds: 10 },
    });
    return true;
  });
  await expect(page.getByRole("alert")).toContainText("Aguarde 10 segundos");
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await page.clock.runFor(5_000);
  expect(queries).toHaveLength(1);
  await page.clock.runFor(5_200);
  await expect(page.getByRole("article")).toHaveCount(20);
  expect(queries).toHaveLength(2);
});

test("aba oculta não consulta por socket e recupera ao voltar", async ({ page }) => {
  await page.clock.install();
  const { queries } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  const initial = queries.length;
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    window.monitorHarness.emit();
  });
  await page.clock.runFor(65_000);
  expect(queries).toHaveLength(initial);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => queries.length).toBe(initial + 1);
});

test("filtro rápido não aplica rascunho e acesso direto exige administrador", async ({ page }) => {
  const { queries } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByLabel("Pesquisar", { exact: true }).fill("rascunho");
  await page.getByRole("button", { name: /^Aguardando atendente/ }).click();
  await expect.poll(() => queries.at(-1)?.filters.operationalStatus).toBe("waiting_agent");
  expect(queries.at(-1)?.filters.searchText).toBe("");
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("rascunho");
  await page.evaluate(() => window.monitorHarness.setRole("OPERADOR"));
  await expect(page.getByRole("alert")).toContainText("apenas para administradores");
  await expect(page.getByRole("article")).toHaveCount(0);
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(0);
});

test("chips resumem filtros e remover uma condição preserva os demais rascunhos", async ({
  page,
}) => {
  const { queries, errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: /^Filtros/ }).click();
  const panel = page.getByRole("dialog", { name: "Filtros da monitoria", exact: true });
  await panel.getByRole("combobox", { name: "Atendente / participante" }).click();
  await page.getByRole("option", { name: "Ana", exact: true }).click();
  await panel.getByRole("checkbox", { name: "Incluir bots" }).check();
  await panel.getByRole("checkbox", { name: "Apenas não lidas" }).check();
  await panel.getByLabel("Data de início: de", { exact: true }).fill("2026-10-01");
  await panel.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => queries.at(-1)?.filters.user).toBe(2);
  const chips = page.getByLabel("Filtros aplicados", { exact: true });
  await expect(chips.locator(".MuiChip-root")).toHaveCount(3);
  await expect(chips.getByRole("button", { name: "+1 filtros", exact: true })).toBeVisible();
  await chips.getByRole("button", { name: "+1 filtros", exact: true }).click();
  await expect(panel.getByRole("checkbox", { name: "Incluir bots" })).toBeChecked();
  await expect(panel.getByLabel("Data de início: de", { exact: true })).toHaveValue("2026-10-01");
  await panel.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByLabel("Pesquisar", { exact: true }).fill("rascunho não aplicado");
  const userChip = chips.getByRole("button", {
    name: "Filtro aplicado Atendente: Ana. Pressione Delete para remover.",
    exact: true,
  });
  await userChip.focus();
  await userChip.press("Delete");
  await expect.poll(() => queries.at(-1)?.filters.user).toBe("all");
  expect(queries.at(-1)?.filters).toMatchObject({
    searchText: "",
    showBots: true,
    showUnreadOnly: true,
  });
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("rascunho não aplicado");
  await expect(page.getByText("Há alterações de filtros para aplicar.")).toBeVisible();
  await expect(chips.getByText("Atendente: Ana", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("combina triagem de fila com busca ERP e mostra desde quando o cliente aguarda", async ({
  page,
}) => {
  const waitingSince = "2026-11-12T15:00:00.000Z";
  const lastMessageAt = "2026-11-12T15:12:00.000Z";
  const { queries, errors } = await setup(page, async (route, query) => {
    const waiting = item(1, "Contato sem responsável");
    const items = [
      {
        ...waiting,
        userId: null,
        operational: { ...waiting.operational, waitingSince, lastMessageAt, unreadCount: 1 },
      },
      { ...item(2, "Contato com responsável"), userId: 99 },
    ];
    const results = query.filters.unassignedOnly ? items.slice(0, 1) : items;
    await route.fulfill({
      json: { data: { items: results, totalCount: results.length, page: 1, pageSize: 20 } },
    });
    return true;
  });

  const unassigned = page.getByRole("article", { name: /^Contato sem responsável/ });
  const assigned = page.getByRole("article", { name: /^Contato com responsável/ });
  await expect(unassigned.getByText("Sem atendente", { exact: true })).toBeVisible();
  await expect(assigned.getByText("Atendente #99", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /^Filtros/ }).click();
  const panel = page.getByRole("dialog", { name: "Filtros da monitoria", exact: true });
  await panel.getByRole("combobox", { name: "Setor", exact: true }).click();
  await page.getByRole("option", { name: "Atendimento", exact: true }).click();
  await panel.getByRole("checkbox", { name: "Sem atendente", exact: true }).check();
  await panel.getByRole("checkbox", { name: "Espera crítica", exact: true }).check();
  await panel.getByRole("button", { name: "Aplicar filtros" }).click();

  await expect(assigned).toHaveCount(0);
  const chips = page.getByLabel("Filtros aplicados", { exact: true });
  await expect(chips.getByText("Setor: Atendimento", { exact: true })).toBeVisible();
  await expect(chips.getByText("Espera crítica", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: /^Buscar em/ }).click();
  await expect(page.getByRole("option", { name: "Mensagem ou descrição" })).toBeVisible();
  await page.getByRole("option", { name: "Código ERP" }).click();
  await page.getByLabel("Pesquisar", { exact: true }).fill("ERP-042");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({
    sectorId: 1,
    unassignedOnly: true,
    criticalWaitOnly: true,
    searchColumn: "erpCode",
    searchText: "ERP-042",
  });

  await unassigned.getByRole("button", { name: /Visualizar/ }).click();
  const preview = page.getByRole("dialog", { name: "Contato sem responsável", exact: true });
  const metadata = preview.getByRole("region", { name: "Contexto da conversa" });
  await expect(metadata.getByText("Aguardando resposta desde", { exact: true })).toBeVisible();
  await expect(metadata.locator('time[datetime="' + waitingSince + '"]')).toBeVisible();
  await expect(metadata.locator('time[datetime="' + lastMessageAt + '"]')).toBeVisible();

  await page.reload();
  await expect(chips.getByText("Setor: Atendimento", { exact: true })).toBeVisible();
  await expect(chips.getByText("Sem atendente", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("");
  expect(errors).toEqual([]);
});

test("busca e inicia conversa com contato sem histórico pela própria Monitoria", async ({ page }) => {
  const { queries, errors } = await setup(page, async (route, query) => {
    if (!query.filters.searchText) return false;
    await route.fulfill({ json: { data: { items: [], totalCount: 0, page: query.page, pageSize: 20 } } });
    return true;
  });
  const contact = { id: 42, name: "Contato novo", phone: "5547990000042", customerId: null, instance: "tenant-a" };
  const peopleQueries: unknown[] = [];
  const starts: unknown[] = [];
  await page.route("**/api/whatsapp/monitor/people", async (route) => {
    const input = route.request().postDataJSON();
    peopleQueries.push(input);
    const contacts = input.page === 2 ? [contact] : [{ ...contact, id: 41, name: "Outro contato" }];
    await route.fulfill({ json: { data: { contacts, customers: [], page: input.page, hasNext: input.page === 1 } } });
  });
  await page.route("**/api/whatsapp/contacts/customer?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("id")).toBe("42");
    expect(params.get("monitor")).toBe("true");
    await route.fulfill({ json: { data: [contact], pagination: { page: 1, perPage: 10, total: 1, totalPages: 1 }, canTransfer: true } });
  });
  await page.route("**/api/wallets", (route) => route.fulfill({ json: { data: [] } }));
  await page.route("**/api/whatsapp/chats", async (route) => {
    expect(route.request().method()).toBe("POST");
    starts.push(route.request().postDataJSON());
    await route.fulfill({ json: { data: { id: 580 } } });
  });

  await page.getByLabel("Pesquisar", { exact: true }).fill("contato");
  expect(peopleQueries).toHaveLength(0);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const people = page.getByRole("region", { name: "Clientes e contatos" });
  await expect(people.getByText("Outro contato", { exact: true })).toBeVisible();
  await people.getByRole("button", { name: "Próximos cadastros" }).click();
  await people.getByRole("button", { name: "Iniciar conversa com Contato novo" }).click();
  const dialog = page.getByRole("dialog", { name: /^Iniciar conversa$/i });
  await expect(dialog.getByRole("button", { name: "Iniciar conversa com Contato novo" })).toBeVisible();
  expect(starts).toEqual([]);
  const beforeStart = queries.length;
  await dialog.getByRole("button", { name: "Iniciar conversa com Contato novo" }).click();
  await expect(dialog).toHaveCount(0);
  expect(starts).toEqual([{ contactId: 42, destination: { type: "self" }, monitor: true }]);
  await expect.poll(() => queries.length).toBeGreaterThan(beforeStart);
  await expect(page.getByLabel("Pesquisar", { exact: true })).toHaveValue("contato");
  expect(peopleQueries).toEqual([
    { searchText: "contato", searchColumn: "all", page: 1 },
    { searchText: "contato", searchColumn: "all", page: 2 },
  ]);
  expect(errors).toEqual([]);
});

test("busca no CRM encontra cliente sem contato WhatsApp e permite vincular antes de iniciar", async ({ page }) => {
  const { errors } = await setup(page, async (route, query) => {
    if (!query.filters.searchText) return false;
    await route.fulfill({ json: { data: { items: [], totalCount: 0, page: query.page, pageSize: 20 } } });
    return true;
  });
  await page.evaluate(() => window.monitorHarness.switchTenant("nunes"));
  const phone = "+5547990000071";
  const customer = { id: 71, name: "Empresa sem contato", erp: "ERP-71", document: null, phone, searchMatches: ["erpCode"], exactSearchMatch: true };
  const foundContacts: { id: number; name: string; phone: string; customerId: number; instance: string }[] = [];
  const mutations: string[] = [];
  await page.route("**/api/whatsapp/monitor/people", (route) => route.fulfill({
    json: { data: { contacts: [], customers: [customer], page: 1, hasNext: false } },
  }));
  await page.route("**/api/whatsapp/contacts/customer?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("customerId")).toBe("71");
    expect(params.get("monitor")).toBe("true");
    await route.fulfill({ json: {
      data: foundContacts,
      pagination: { page: 1, perPage: 10, total: foundContacts.length, totalPages: foundContacts.length },
    } });
  });
  await page.route("**/api/whatsapp/customer/71/contacts*", async (route) => {
    if (route.request().method() === "GET") {
      const params = new URL(route.request().url()).searchParams;
      expect(params.get("profile")).toBe("true");
      expect(params.get("monitor")).toBe("true");
      await route.fulfill({ json: { data: [{ id: 88, name: "Contato de outro setor" }], canManage: true } });
      return;
    }
    expect(route.request().method()).toBe("POST");
    const { name, phone: selectedPhone, monitor } = route.request().postDataJSON();
    expect(selectedPhone).toBe(phone);
    expect(monitor).toBe(true);
    const contact = { id: 72, name, phone, customerId: 71, instance: "nunes" };
    mutations.push("vincular");
    foundContacts.push(contact);
    await route.fulfill({ json: { data: contact } });
  });
  await page.route("**/api/wallets", (route) => route.fulfill({ json: { data: [] } }));
  await page.route("**/api/whatsapp/chats", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ contactId: 72, monitor: true });
    mutations.push("iniciar");
    await route.fulfill({ json: { data: { id: 581 } } });
  });

  await page.getByLabel("Pesquisar", { exact: true }).fill("ERP-71");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const people = page.getByRole("region", { name: "Clientes e contatos" });
  await expect(people.getByText(/Cliente CRM · Código ERP ERP-71/)).toBeVisible();
  await expect(people.locator("mark")).toHaveText(["ERP-71"]);
  await expect(people.getByText("Encontrado por Código ERP", { exact: true })).toBeVisible();
  await people.getByRole("button", { name: "Iniciar conversa com Empresa sem contato" }).click();
  const startDialog = page.getByRole("dialog", { name: /^Iniciar conversa$/i });
  const addContact = startDialog.getByRole("button", { name: "Adicionar contato do WhatsApp" });
  await expect(addContact).toBeVisible();
  await expect(startDialog.getByText("Contato de outro setor")).toHaveCount(0);
  expect(mutations).toEqual([]);
  await addContact.click();
  const phoneField = startDialog.getByRole("textbox", { name: "Número do WhatsApp" });
  await expect(phoneField).toHaveValue(phone);
  await startDialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(phoneField).toHaveCount(0);
  expect(mutations).toEqual(["vincular"]);
  await startDialog.getByRole("button", { name: "Iniciar conversa com Empresa sem contato" }).click();
  await expect(startDialog).toHaveCount(0);
  expect(mutations).toEqual(["vincular", "iniciar"]);
  expect(errors).toEqual([]);
});

test("painel de filtros pausa socket e fallback, cancela o rascunho e restaura foco", async ({
  page,
}) => {
  await page.clock.install();
  const { queries, errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
  const listeners = await page.evaluate(() => window.monitorHarness.listeners());
  const initial = queries.length;
  const filterButton = page.getByRole("button", { name: /^Filtros/ });
  await filterButton.click();
  const panel = page.getByRole("dialog", { name: "Filtros da monitoria", exact: true });
  await panel.getByRole("checkbox", { name: "Incluir bots" }).check();
  await page.evaluate(() => window.monitorHarness.emit());
  await page.clock.runFor(65_000);
  expect(queries).toHaveLength(initial);
  await expect(panel.getByRole("button", { name: "Aplicar filtros" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(filterButton).toBeFocused();
  await expect.poll(() => queries.length).toBe(initial + 1);
  expect(queries.at(-1)?.filters.showBots).toBe(false);
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(listeners);
  await filterButton.click();
  await expect(panel.getByRole("checkbox", { name: "Incluir bots" })).not.toBeChecked();
  await panel.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(errors).toEqual([]);
});

test("menu de ações mantém a linha estável durante socket e fallback e retoma ao fechar", async ({
  page,
}) => {
  await page.clock.install();
  const { queries, errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
  await constrainConversationResults(page, 360);
  const listeners = await page.evaluate(() => window.monitorHarness.listeners());
  const initial = queries.length;
  const menuButton = page.getByRole("button", { name: "Mais ações de Contato 1", exact: true });
  await menuButton.click();
  const transfer = page.getByRole("menuitem", {
    name: "Transferir atendimento de Contato 1",
    exact: true,
  });
  await expect(transfer).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Abrir no Assistente" })).toHaveCount(0);
  await page.evaluate(() => window.monitorHarness.emit());
  await page.clock.runFor(65_000);
  expect(queries).toHaveLength(initial);
  await expect(transfer).toBeVisible();
  await expect(page.getByRole("article", { includeHidden: true })).toHaveCount(20);
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(transfer).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  await expect.poll(() => queries.length).toBe(initial + 1);
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(listeners);
  expect(errors).toEqual([]);
});

test("abre o Assistente da Monitoria com o atendimento selecionado e as ações habilitadas", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await setup(page, async (route, query) => {
    const chat = item(42, "Contato do teste");
    await route.fulfill({ json: { data: {
      items: [{ ...chat, customer: { ...chat.customer, CODIGO: 19 } }],
      totalCount: 1,
      page: query.page,
      pageSize: query.pageSize,
    } } });
    return true;
  }, "?assistant-navigation");

  const link = page.getByRole("link", { name: "Abrir no Assistente", exact: true });
  await expect(page.getByRole("button", { name: "Transferir atendimento de Contato do teste", exact: true })).toBeVisible();
  await expect(link).toHaveCount(0);

  await page.goto("/tests/monitor/index.html?assistant-navigation&assistant-actions");
  await expect(link).toHaveAttribute("href", "/tenant-a/ai-supervisor?chatId=42&customerId=19");
  await link.click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("monitor-test:path")))
    .toBe("/tenant-a/ai-supervisor?chatId=42&customerId=19");
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([]);
  expect(errors).toEqual([]);
});

test("finalização aguarda confirmação e atualiza só após sucesso", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { queries, errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("button", { name: /^Filtros/ })).toBeInViewport();
  const initial = queries.length;
  await expect(page.getByRole("menuitem", { name: /Finalizar.*Contato 1$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Finalizar atendimento de Contato 1", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Finalizar conversa" });
  await dialog.getByRole("combobox", { name: "Resultado" }).click();
  await page.getByRole("option", { name: "Concluído" }).click();
  await dialog.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Finalizando..." })).toBeDisabled();
  expect(queries).toHaveLength(initial);
  expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([
    { type: "finish", chatId: 1 },
  ]);
  await page.evaluate(() => window.monitorHarness.complete());
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => queries.length).toBeGreaterThan(initial);
  expect(errors).toEqual([]);
});

for (const mode of ["disabled", "optional", "required"] as const) {
  test(`transfere o chat para a fila do setor com motivo ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setup(page, undefined, `?bot-transfer&transfer-reason=${mode}`);
    await page.getByRole("button", { name: "Transferir atendimento de Contato 1", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Transferir conversa" });
    await dialog.getByRole("combobox", { name: "Tipo de destino" }).click();
    await page.getByRole("option", { name: "Fila do setor" }).click();
    await dialog.getByRole("combobox", { name: "Setor de destino" }).click();
    await page.getByRole("option", { name: "Suporte", exact: true }).click();
    const confirm = dialog.getByRole("button", { name: "Transferir", exact: true });
    const reason = dialog.getByRole("textbox", { name: "Motivo da transferência" });
    if (mode === "disabled") await expect(reason).toHaveCount(0);
    else await expect(reason).toBeVisible();
    if (mode === "required") {
      await expect(confirm).toBeDisabled();
      await reason.fill("  ");
      await expect(confirm).toBeDisabled();
      await reason.fill("Revisão do atendimento");
    }
    await expect(confirm).toBeEnabled();
    await confirm.click();
    expect(await page.evaluate(() => window.monitorHarness.actions())).toEqual([{
      type: "transfer-sector/8", chatId: 1,
      ...(mode === "required" ? { reason: "Revisão do atendimento" } : {}),
    }]);
    await page.evaluate(() => window.monitorHarness.complete());
    await expect(dialog).toHaveCount(0);
  });
}

test("supervisão altera a configuração do motivo da transferência", async ({ page }) => {
  await setup(page);
  const changes: unknown[] = [];
  await page.route("**/api/whatsapp/parameter-settings/transfer-reason", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { value: null } });
    } else {
      changes.push(route.request().postDataJSON());
      await route.fulfill({ json: { value: "required" } });
    }
  });
  await page.getByRole("button", { name: "Transferir atendimento de Contato 1", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Transferir conversa" });
  await dialog.getByText("Configurar motivo da transferência", { exact: true }).click();
  await dialog.getByRole("combobox", { name: "Motivo das transferências da empresa" }).click();
  await page.getByRole("option", { name: "Obrigatório", exact: true }).click();
  await dialog.getByRole("button", { name: "Salvar configuração" }).click();
  await expect.poll(() => changes).toEqual([{ value: "required", previousValue: null }]);
});

test("transferência com falha mantém modal e troca de tenant fecha ação antiga", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { queries } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  const initial = queries.length;
  await page.getByRole("button", { name: "Transferir atendimento de Contato 1", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Transferir conversa" });
  await dialog.getByRole("combobox", { name: "Usuário" }).click();
  await expect(page.getByRole("option", { name: "Usuário desativado", exact: true })).toHaveCount(
    0,
  );
  for (const name of ["Oculto booleano", "Oculto número", "Oculto texto", "Oculto true texto", "Oculto não zero"]) {
    await expect(page.getByRole("option", { name, exact: true })).toHaveCount(0);
  }
  for (const name of ["Visível false", "Visível zero", "Visível zero texto", "Visível null", "Visível false texto"]) {
    await expect(page.getByRole("option", { name, exact: true })).toBeAttached();
  }
  await expect(page.getByRole("option", { name: "Supervisor", exact: true })).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Todos os supervisores", exact: true }),
  ).toBeVisible();
  await page.getByRole("option", { name: "Ana", exact: true }).click();
  await dialog.getByRole("button", { name: "Transferir", exact: true }).click();
  await page.evaluate(() => window.monitorHarness.fail());
  await expect(dialog.getByRole("alert")).toContainText(
    "Não foi possível confirmar a transferência",
  );
  expect(queries).toHaveLength(initial);
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await expect(dialog).toHaveCount(0);
});

test("visualiza histórico sem leitura automática e só abre envio por ação explícita", async ({
  page,
}) => {
  const { errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: /Visualizar.*Contato 1$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Contato 1", exact: true });
  await expect(dialog.getByText("Mensagem do histórico")).toBeVisible();
  await expect(dialog).toHaveCSS("width", "720px");
  expect(await page.evaluate(() => window.monitorHarness.opened())).toEqual([]);
  await dialog.getByRole("button", { name: "Responder nesta conversa" }).click();
  await expect(dialog.getByRole("textbox", { name: "Mensagem" })).toBeVisible();
  expect(await page.evaluate(() => window.monitorHarness.opened())).toEqual([false]);
  expect(errors).toEqual([]);
});

test("consulta ações de um atendimento finalizado em ordem cronológica no escopo da Monitoria", async ({ page }) => {
  const finished = item(5, "WhatsApp encerrado", false);
  const destinationSector = "Equipe de suporte a integrações e operações corporativas internacionais";
  const { errors } = await setup(page, async (route) => {
    const items = [
      { ...finished, isFinished: true, operational: { ...finished.operational, status: "finished" } },
      { id: 5, chatType: "internal", creatorId: 1, users: [{ CODIGO: 1, NOME: "Equipe interna" }] },
    ];
    await route.fulfill({ json: { data: { items, totalCount: items.length, page: 1, pageSize: 20 } } });
    return true;
  });
  const requests: string[] = [];
  let rejectOldCursor = true;
  await page.route("**/api/whatsapp/monitor/chats/*/*/actions**", async (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get("cursor");
    requests.push(url.pathname + (cursor ? `?cursor=${cursor}` : ""));
    if (cursor === "cursor-antigo") {
      rejectOldCursor = false;
      await route.fulfill({ status: 400, json: { message: "Cursor inválido." } });
      return;
    }
    await route.fulfill({
      json: {
        data: {
          events: cursor ? [{
            id: "transfer:5",
            type: "TRANSFERRED",
            occurredAt: "2026-12-08T11:00:00.000Z",
            actorName: "Paula",
            fromUserName: "Bruno",
            fromSectorName: "Comercial",
            toSectorName: destinationSector,
          }, {
            id: "finished:5",
            type: "FINISHED",
            occurredAt: "2026-12-08T12:15:00.000Z",
            actorName: "Operadora de teste",
            result: "Resolvido",
          }] : [{
            id: "opened:5",
            type: "OPENED",
            occurredAt: "2026-12-08T10:00:00.000Z",
            actorName: "Operadora de teste",
          }],
          nextCursor: cursor ? null : rejectOldCursor ? "cursor-antigo" : "cursor-cronologico",
        },
      },
    });
  });
  await page.route("**/api/whatsapp/monitor/chats/wpp/5/messages**", async (route) => {
    await route.fulfill({ json: { data: { messages: [{
      id: 1, from: "customer", body: "Mensagem do histórico", timestamp: String(Date.now() - 60_000), type: "chat", status: "RECEIVED",
    }, {
      id: 2, from: "system", to: "system", timestamp: String(Date.now()), type: "chat", status: "RECEIVED",
      body: "Transferido para a fila do setor Financeiro.\nBruno (Comercial) → Fila do setor Financeiro\nTransferido por Paula.",
    }], nextCursor: null } } });
  });

  await page.getByRole("button", { name: "Visualizar conversa de WhatsApp encerrado" }).click();
  const dialog = page.getByRole("dialog", { name: "WhatsApp encerrado", exact: true });
  await expect(dialog.getByText("Mensagem do histórico")).toBeVisible();
  await expect(dialog.getByTestId("transfer-notice").locator("p")).toHaveText([
    "Bruno (Comercial) → Fila do setor Financeiro",
    "Transferido por Paula",
  ]);
  expect(requests).toEqual([]);
  await dialog.getByRole("button", { name: "Ações", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Ações", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText("Operadora de teste", { exact: false }).first()).toBeVisible();
  await expect(dialog.getByText("Mensagem do histórico")).toBeHidden();
  expect(requests).toEqual(["/api/whatsapp/monitor/chats/wpp/5/actions"]);
  const entries = dialog.getByRole("list", { name: "Linha do tempo de ações" }).getByRole("listitem");
  await expect(entries.first()).toContainText("Atendimento iniciado");
  await dialog.getByRole("button", { name: "Carregar ações mais recentes" }).click();
  await expect.poll(() => requests).toEqual([
    "/api/whatsapp/monitor/chats/wpp/5/actions",
    "/api/whatsapp/monitor/chats/wpp/5/actions?cursor=cursor-antigo",
    "/api/whatsapp/monitor/chats/wpp/5/actions",
  ]);
  await dialog.getByRole("button", { name: "Carregar ações mais recentes" }).click();
  await expect(entries.first()).toContainText("Atendimento iniciado");
  await expect(entries.last()).toContainText("Atendimento finalizado");
  await expect(entries).toHaveCount(3);
  const transferAction = entries.filter({ hasText: "Atendimento transferido" });
  await expect(transferAction.getByText("Origem", { exact: true })).toBeVisible();
  await expect(transferAction.getByText("Destino", { exact: true })).toBeVisible();
  await expect(transferAction.getByText(destinationSector, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(transferAction.getByText(destinationSector, { exact: true })).toBeVisible();
  await expect.poll(() => transferAction.evaluate((entry) => entry.scrollWidth <= entry.clientWidth + 1)).toBe(true);
  await expect.poll(() => transferAction.locator(".ip-attendance-action-route").evaluate((route) => {
    const [origin, destination] = route.querySelectorAll("dt");
    return destination.getBoundingClientRect().top > origin.getBoundingClientRect().top;
  })).toBe(true);
  expect(await page.evaluate(() => window.monitorHarness.opened())).toEqual([]);
  await dialog.getByRole("button", { name: "Mensagens", exact: true }).click();
  await expect(dialog.getByText("Mensagem do histórico")).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar conversa" }).click();

  await page.getByRole("button", { name: "Visualizar conversa de Equipe interna" }).click();
  const internal = page.getByRole("dialog", { name: "Equipe interna", exact: true });
  await expect(internal.getByText("Mensagem do histórico")).toBeVisible();
  await expect(internal.getByRole("button", { name: "Ações", exact: true })).toHaveCount(0);
  expect(requests).toHaveLength(4);
  expect(errors).toEqual([]);
});

test("histórico preserva cronologia e cursor entre páginas com IDs fora de ordem", async ({
  page,
}) => {
  const { errors } = await setup(page);
  const cursors: (string | null)[] = [];
  await page.route("**/api/whatsapp/monitor/chats/wpp/1/messages**", async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get("beforeId");
    cursors.push(cursor);
    const message = (id: number, body: string, timestamp: string) => ({
      id,
      body,
      timestamp,
      sentAt: "2026-11-12T14:00:00.000Z",
      from: "customer",
      type: "chat",
      status: "RECEIVED",
    });
    await route.fulfill({
      json: {
        data: cursor
          ? {
              messages: [
                message(12, "Mais antiga", "1794495540"),
                message(9, "Anterior", "1794495600000"),
              ],
              nextCursor: null,
            }
          : {
              messages: [
                message(1, "Mais recente", "1794495720000"),
                message(9, "Anterior", "1794495600"),
              ],
              nextCursor: 9,
            },
      },
    });
  });
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: /Visualizar.*Contato 1$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Contato 1", exact: true });
  await expect(dialog.getByRole("listitem")).toHaveText(["Anterior", "Mais recente"]);
  await dialog.getByRole("button", { name: "Carregar mensagens anteriores" }).click();
  await expect(dialog.getByRole("listitem")).toHaveText([
    "Mais antiga",
    "Anterior",
    "Mais recente",
  ]);
  expect(cursors).toEqual([null, "9"]);
  expect(await page.evaluate(() => window.monitorHarness.opened())).toEqual([]);
  expect(errors).toEqual([]);
});

test("datas incluem todo o dia escolhido no fuso do navegador", async ({ page }) => {
  const { queries } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: /^Filtros/ }).click();
  const panel = page.getByRole("dialog", { name: "Filtros da monitoria", exact: true });
  await panel.getByLabel("Data de início: de", { exact: true }).fill("2026-09-25");
  await panel.getByLabel("Data de início: até", { exact: true }).fill("2026-09-25");
  await panel.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect
    .poll(() => queries.at(-1)?.filters.startedAt)
    .toEqual({ from: "2026-09-25T03:00:00.000Z", to: "2026-09-26T02:59:59.999Z" });
});

async function expectCenteredFilters(dialog: Locator) {
  await expect.poll(() => dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      centered: Math.abs(box.left - (innerWidth - box.right)) <= 2 &&
        Math.abs(box.top - (innerHeight - box.bottom)) <= 2,
      margins: box.left >= 8 && innerWidth - box.right >= 8 &&
        box.top >= 8 && innerHeight - box.bottom >= 8,
      bounded: box.width <= 680 && element.scrollWidth <= element.clientWidth + 1,
    };
  })).toEqual({ centered: true, margins: true, bounded: true });
}

test("layout desktop/mobile sem overflow horizontal e com filtros centralizados", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { errors } = await setup(page);
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
  const pagination = await page
    .getByRole("navigation", { name: "Paginação da monitoria" })
    .boundingBox();
  expect(pagination!.y + pagination!.height).toBeLessThanOrEqual(1000);
  await page.screenshot({ path: "test-results/monitor-desktop.png" });
  await page.getByRole("button", { name: "Exibir lista compacta" }).click();
  await page.evaluate(() => window.monitorHarness.dark());
  await expect(
    page.getByRole("region", { name: "Indicadores da monitoria" }).getByRole("button").first(),
  ).toHaveCSS("color", cssRgb(uiPalette.dark.muted));
  await page.screenshot({ path: "test-results/monitor-compact-dark.png" });
  const trigger = page.getByRole("button", { name: "Filtros", exact: true });
  const filterToggle = page.locator(".ip-conversation-filter-trigger");
  const panel = page.getByRole("dialog", { name: "Filtros da monitoria", exact: true });
  await expect(trigger.locator("svg.lucide-funnel")).toHaveCount(1);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.focus();
  await trigger.press("Enter");
  await expect(filterToggle).toHaveAttribute("aria-expanded", "true");
  await expectCenteredFilters(panel);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  await expectCenteredFilters(panel);
  const apply = panel.getByRole("button", { name: "Aplicar filtros" });
  await expect(apply).toBeInViewport();
  await panel.getByLabel("Agendado para o dia: até", { exact: true }).scrollIntoViewIfNeeded();
  await expect(apply).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await panel.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.screenshot({ path: "test-results/monitor-mobile.png" });
  expect(errors).toEqual([]);
});
