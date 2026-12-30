import { expect, test, type Page } from "./fixture";
import type { Locator, Request } from "@playwright/test";
import type {
  Options,
  Appointment,
  HistoryRow,
  TransferCommands,
} from "../../src/lib/sdk-local/schedule-transfers";

const url = "/tests/crm-administration/index.html";
const sources = [
  { id: 1, name: "Ana Martins" },
  { id: 2, name: "Bruno Lima" },
  { id: 3, name: "Carla Lopes" },
];
const schedules: Appointment[] = ["Loja Sol", "Casa Flora", "Ótica Horizonte", "Loja Sol"].map(
  (customerName, i) => ({
    id: i + 201,
    customerId: i === 3 ? 1 : i + 1,
    customerName,
    tradeName: i === 1 ? "Flora Presentes" : null,
    city: "Farroupilha",
    state: "RS",
    phone: "(54) 3••• 0095",
    ownerId: i === 1 ? 2 : 1,
    ownerName: i === 1 ? "Bruno Lima" : "Ana Martins",
    campaignId: i % 2 ? 2 : 1,
    campaignName: i % 2 ? "Pós-venda" : "Renovação",
    scheduledAt: [
      "2026-12-18 15:00:00",
      "2026-12-21 10:00:00",
      "2026-12-21 13:00:00",
      "2026-12-22 09:00:00",
    ][i],
    late: !i,
  }),
);
const options: Options = {
  sources,
  operators: sources,
  campaigns: [
    { id: 1, name: "Renovação" },
    { id: 2, name: "Pós-venda" },
  ],
  settings: { rule: "preserve", revision: 1 },
  now: "2026-12-21 09:30:00",
  automaticEnabled: true,
};
const transfers: HistoryRow[] = [1, 2].map((id) => ({
  id,
  at: "2026-12-1" + id + " 08:30:00",
  actorName: "Fernanda Reis",
  sourceId: 1,
  sourceName: "Ana Martins",
  destinations: ["Bruno Lima", "Agenda Pública"],
  total: 4,
  pending: 2,
  scheduledCount: id,
  scheduledIds: id === 1 ? [201] : [201, 202],
  matchingScheduledIds: id === 1 ? [201] : [201, 202],
  returnAt: "2026-12-22 13:00:00",
  includeRescheduled: id === 2,
  rule: id === 1 ? "preserve" : "company",
  revision: 3,
  changedBy: null,
  changedAt: null,
}));
type Command = TransferCommands[keyof TransferCommands];

async function mock(
  page: Page,
  mode?: "uncertain" | "disabled" | "changed" | "visual" | "absent" | "names" | "empty" | "paged",
) {
  const calls: Command[] = [];
  const errors: string[] = [];
  // Cada pausa vale para uma requisição. As seguintes podem terminar antes dela.
  const pauses = new Map<Command["action"], (req: Request) => Promise<"ok" | "error">>();
  function pauseNext(action: Command["action"]) {
    const started = Promise.withResolvers<Request>();
    const response = Promise.withResolvers<"ok" | "error">();
    pauses.set(action, (request) => {
      started.resolve(request);
      return response.promise;
    });
    return {
      started: started.promise,
      async release(outcome: "ok" | "error" = "ok") {
        const request = await started.promise;
        response.resolve(outcome);
        await (await request.response())?.finished();
      },
    };
  }
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/instances/geo/states**", (route) => {
    const url = route.request().url();
    const data = url.endsWith("/cities")
      ? url.includes("/RS/")
        ? ["Caxias do Sul"]
        : ["Florianópolis"]
      : [
          { code: "RS", name: "Rio Grande do Sul" },
          { code: "SC", name: "Santa Catarina" },
        ];
    return route.fulfill({ json: { data } });
  });
  await page.route("**/api/crm-administration/**", async (route) => {
    const request = route.request();
    if (request.url().includes("/options/")) {
      const lookup = new URL(request.url());
      const kind = lookup.pathname.split("/").at(-1)!;
      const catalog: Record<string, string> = {
        positions: "Compras",
        operators: "Ana Martins",
        campaigns: "Inverno",
        units: "Matriz",
        segments: "Varejo",
        groups: "Norte",
        origins: "Indicação",
        medias: "Rádio",
      };
      expect(Object.keys(catalog)).toContain(kind);
      const hasMore = kind === "segments" && !lookup.searchParams.has("after");
      if (kind === "segments" && !hasMore) expect(lookup.searchParams.get("after")).toBe("3");
      const items = hasMore
        ? [{ id: 3, name: "Distribuição" }]
        : [{ id: 12, name: catalog[kind], active: "NAO" }];
      return route.fulfill({ json: { data: { items, hasMore, nextAfter: hasMore ? 3 : null } } });
    }
    expect(request.url()).toContain("/api/crm-administration/schedule-transfers");
    const cmd = request.postDataJSON() as Command;
    calls.push(cmd);
    const reply = (data: unknown) => route.fulfill({ json: { data } });
    const error = (status: number, message: string) =>
      route.fulfill({
        status,
        json: { message, outcome: status === 503 ? "UNKNOWN" : "NOT_COMMITTED" },
      });
    const pause = pauses.get(cmd.action);
    if (pause) {
      pauses.delete(cmd.action);
      if ((await pause(request)) === "error") return error(500, "Falha ao consultar");
    }
    if (cmd.action === "options")
      return mode === "disabled"
        ? error(403, "Transferência indisponível nesta empresa.")
        : reply(
            mode === "empty"
              ? { ...options, sources: [] }
              : { ...options, automaticEnabled: mode !== "names" },
          );
    if (cmd.action === "customers") {
      const items = schedules
        .slice(0, 3)
        .filter((row) => !cmd.filters.search || row.customerName.includes(cmd.filters.search))
        .map((row) => ({
          ...row,
          name: row.customerName,
          id: row.customerId,
          historicalNames: [],
          removed: false,
          count: row.customerId === 1 ? 2 : 1,
        }));
      const pageSize = mode === "paged" ? 2 : 25;
      return reply({
        items: items.slice((cmd.page - 1) * pageSize, cmd.page * pageSize),
        total: items.length,
        pageSize,
      });
    }
    if (cmd.action === "list") {
      const items =
        cmd.page === 1
          ? schedules.filter(
              (item) =>
                (!cmd.lateOnly || item.late) &&
                (!cmd.customerIds || cmd.customerIds.includes(item.customerId)),
            )
          : [{ ...schedules[0], id: 880, customerName: "Mercado Serra" }];
      return reply({
        items:
          mode === "names"
            ? items.map((row) => ({
                ...row,
                customerName: row.late ? "Mercado " + "A".repeat(130) : row.customerName,
                campaignName: row.late ? " " : row.campaignName,
              }))
            : items,
        total: mode === "visual" ? items.length : cmd.lateOnly ? 1 : 101,
        earlierLate: cmd.from ? 1 : 0,
      });
    }
    if (cmd.action === "preview") {
      const items = cmd.items.map((item, index) => {
        const dest =
          item.destinationId ??
          (cmd.strategy === "public" ? 0 : cmd.operatorIds[index % cmd.operatorIds.length]);
        const reason = item.id === 202 && dest !== 0 ? "Conflito de horário" : null;
        return {
          ...schedules.find((s) => s.id === item.id),
          destinationId: reason ? null : dest,
          destinationName: dest ? sources.find((s) => s.id === dest)?.name : "Agenda Pública",
          reason,
        };
      });
      return reply({
        operationId: "7fc9db23-e5de-41c6-a73c-" + String(calls.length).padStart(12, "0"),
        version: "a".repeat(64),
        settings: options.settings,
        items,
        loads: cmd.operatorIds.map((id) => ({
          operatorId: id,
          operatorName: sources[id - 1].name,
          before: id === 2 ? 3 : 6,
          added: items.filter((item) => item.destinationId === id).length,
          day: "2026-12-21",
        })),
      });
    }
    if (cmd.action === "confirm" || cmd.action === "receipt") {
      if (cmd.action === "confirm") {
        expect(request.headers().authorization).toBe("Bearer token-a");
        expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
        if (mode === "uncertain" || mode === "absent") return error(503, "Verifique o comprovante");
        if (mode === "changed") return error(409, "A regra mudou. Confira a prévia.");
      }
      if (mode === "absent") {
        if (calls.filter((c) => c.action === "receipt").length === 1)
          return error(404, "Serviço não encontrado");
        return route.fulfill({
          status: 404,
          json: { code: "CRM_SCHEDULE_TRANSFER_NOT_FOUND", message: "Sem comprovante" },
        });
      }
      return reply({
        operationId: cmd.operationId,
        items: [
          { id: 201, status: "transferred", reason: null },
          { id: 202, status: "conflict", reason: "Conflito de horário" },
        ],
      });
    }
    if (cmd.action === "history")
      return reply({
        items:
          mode === "visual"
            ? [
                ...transfers.map((t) => ({ ...t, scheduledCount: t.includeRescheduled ? 2 : 1 })),
                {
                  ...transfers[1],
                  id: 3,
                  at: "2026-12-10 14:30:00",
                  sourceName: "Carla Lopes",
                  destinations: ["Ana Martins"],
                  scheduledCount: 0,
                },
              ]
            : transfers.map((row) => ({
                ...row,
                matchingScheduledIds: row.scheduledIds.filter(
                  (id) =>
                    !cmd.customerIds || cmd.customerIds.includes(schedules[id - 201].customerId),
                ),
              })),
        total: mode === "visual" ? 3 : 2,
      });
    if (cmd.action === "detail")
      return reply({
        transfer: transfers[cmd.transferId - 1],
        items: schedules.map((s, i) => ({
          ...s,
          currentScheduledAt: s.scheduledAt,
          currentOperatorName: "Bruno Lima",
          destinationName: "Bruno Lima",
          destinationId: 2,
          currentCustomerName: s.customerName,
          removed: false,
          status: ["pending", "rescheduled", "completed", "moved"][i],
        })),
      });
    if (cmd.action === "adjust")
      return reply({
        operationId: cmd.operationId,
        items: cmd.transfers.map((t) => ({ id: t.id, status: "updated" })),
      });
    if (cmd.action === "return")
      return reply({
        operationId: cmd.operationId,
        items: cmd.scheduleIds.map((id) => ({ id, status: "returned" })),
      });
    if (cmd.action === "settings") return reply({ rule: cmd.rule, revision: 2 });
    throw new Error("unexpected command");
  });
  return { calls, errors, pauseNext };
}
async function choose(page: Page, field: string, option: string, discard?: boolean) {
  await page.getByRole("combobox", { name: field }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  if (discard !== undefined) {
    await page
      .getByRole("button", { name: discard ? "Descartar e continuar" : "Manter seleção" })
      .click();
    return;
  }
  await page.keyboard.press("Escape");
}
async function select(page: Page) {
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("checkbox", { name: /Selecionar Loja Sol em 18/ }).check();
  await page.getByRole("checkbox", { name: /Selecionar Casa Flora/ }).check();
}
async function preview(page: Page) {
  await select(page);
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await choose(page, "Operadores substitutos", "Bruno Lima");
  await expect(page.getByText("Conflito de horário", { exact: true })).toBeVisible();
}
async function confirm(page: Page) {
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Transferir 1 agendamento" }).click();
}

function geometry(picker: Locator) {
  return picker.evaluate((dialog) =>
    [
      dialog,
      ...dialog.querySelectorAll(
        "input[type=search], .cp-page, .cp-page button, .cp-footer button",
      ),
    ].map((el) => {
      const { x, y, height, width } = el.getBoundingClientRect();
      return [x, y, height, width].map(Math.round);
    }),
  );
}

async function pickFilters(page: Page, field: Locator, ...options: string[]) {
  await field.click();
  for (const name of options) {
    const option = page.getByRole("option", { name, exact: true });
    await option.click();
    await expect(option).toHaveAttribute("aria-selected", "true");
  }
  await field.press("Escape");
  await expect(field).toHaveAttribute("aria-expanded", "false");
}

test("combina critérios do cadastro e remove um filtro sem perder a seleção", async ({ page }) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  const filters = picker.getByRole("button", { name: /^Filtros avançados/ });
  const current = () => calls.filter((cmd) => cmd.action === "customers").at(-1);
  const results = picker.locator(".cp-results");
  await picker.getByRole("checkbox", { name: /Loja Sol/ }).check();
  const initial = await picker.boundingBox();
  await filters.click();
  await picker.getByRole("button", { name: "Localização" }).click();
  await picker.getByLabel("CEP completo ou início").fill("12x");
  await expect(picker.getByRole("alert")).toContainText("CEP");
  await expect(picker.getByRole("button", { name: "Selecionar (1)" })).toBeDisabled();
  await picker.getByLabel("CEP completo ou início").fill("01.234-567");
  await picker.getByLabel("Bairro").fill("Jardim");
  await picker.getByRole("button", { name: "Contato", exact: true }).click();
  await picker.getByRole("combobox", { name: "Cargo do contato" }).fill("comp");
  await page.getByRole("option", { name: "Compras", exact: true }).click();
  await page.keyboard.press("Escape");
  await pickFilters(
    page,
    picker.getByRole("combobox", { name: "E-mail no cadastro", exact: true }),
    "Sem e-mail",
  );
  await picker.getByRole("button", { name: "Comercial", exact: true }).click();
  await pickFilters(
    page,
    picker.getByRole("combobox", { name: "Tipo de responsável", exact: true }),
    "Operador",
  );
  await expect(results).toHaveAttribute("aria-busy", "false");
  const remaining = {
    zipCode: "01.234-567",
    contactRoleId: "12",
    hasEmail: "no",
    assignment: "operator",
  };
  expect(current()).toMatchObject({
    context: "list",
    sourceId: 1,
    page: 1,
    filters: { ...remaining, neighborhood: "Jardim" },
  });
  await filters.click();
  const summary = picker.getByRole("group", { name: "Filtros aplicados" });
  await expect(summary.getByRole("button")).toHaveCount(5);
  await summary.getByRole("button", { name: /Remover filtro Bairro/ }).click();
  await expect(results).toHaveAttribute("aria-busy", "false");
  expect(current()?.filters).toEqual(remaining);
  await expect(picker.getByRole("checkbox", { name: /Loja Sol/ })).toBeChecked();
  await picker.getByRole("button", { name: "Limpar pesquisa" }).click();
  await expect(summary).toHaveCount(0);
  await expect(results).toHaveAttribute("aria-busy", "false");
  expect(current()?.filters).toEqual({});
  await expect(picker.getByRole("checkbox", { name: /Loja Sol/ })).toBeChecked();
  expect(await picker.boundingBox()).toEqual(initial);
  expect(errors).toEqual([]);
});

test("mostra máscaras e opções por nome e envia os vínculos exatos do cadastro", async ({
  page,
}) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  const current = () => calls.filter((cmd) => cmd.action === "customers").at(-1)?.filters;
  const wait = () => expect(picker.locator(".cp-results")).toHaveAttribute("aria-busy", "false");
  const combo = (name: string) => picker.getByRole("combobox", { name, exact: true });
  const select = async (label: string, option: string) => {
    await pickFilters(page, combo(label), option);
    await expect(combo(label)).toHaveAttribute("title", option);
  };
  const toggle = picker.getByRole("button", { name: /^Filtros avançados/ });
  await toggle.click();
  const doc = picker.getByLabel("CPF/CNPJ", { exact: true });
  await doc.fill("01234567890");
  await expect(doc).toHaveValue("012.345.678-90");
  await doc.pressSequentially("123");
  await expect(doc).toHaveValue("01.234.567/8901-23");
  const rg = picker.getByLabel("Inscrição estadual ou RG");
  await rg.fill("12345678x");
  await expect(rg).toHaveValue("12.345.678-X");
  await picker.getByRole("button", { name: "Localização", exact: true }).click();
  await expect(combo("Cidade")).toBeDisabled();
  await select("UF", "RS · Rio Grande do Sul");
  await select("Cidade", "Caxias do Sul");
  await wait();
  expect(current()).toEqual({
    document: "01234567890123",
    stateRegistration: "12345678X",
    state: "RS",
    cityExact: "Caxias do Sul",
  });
  await picker.getByRole("button", { name: "Limpar UF", exact: true }).click();
  await expect(combo("Cidade")).toBeDisabled();
  await select("UF", "SC · Santa Catarina");
  await expect(combo("Cidade")).not.toHaveAttribute("title", "Caxias do Sul");
  await select("Cidade", "Florianópolis");
  await picker.getByRole("button", { name: "Comercial", exact: true }).click();
  await select("Responsável pelo cadastro", "Ana Martins (inativo)");
  await select("Unidade", "Matriz");
  await select("Segmento", "Varejo");
  await select("Grupo", "Norte");
  await select("Origem", "Indicação");
  await select("Mídia", "Rádio");
  await select("Campanha do cadastro", "Inverno");
  await wait();
  expect(current()).toMatchObject({
    ownerId: "12",
    unitId: "12",
    segmentId: "12",
    groupId: "12",
    originId: "12",
    mediaId: "12",
    campaignId: "12",
    state: "SC",
    cityExact: "Florianópolis",
  });
  await select("Tipo de responsável", "Sem responsável");
  await expect(combo("Responsável pelo cadastro")).not.toHaveAttribute(
    "title",
    "Ana Martins (inativo)",
  );
  await select("Vínculo com campanha", "Sem campanha");
  await expect(combo("Campanha do cadastro")).not.toHaveAttribute("title", "Inverno");
  await toggle.click();
  const summary = picker.getByRole("group", { name: "Filtros aplicados" });
  await expect(summary).toContainText("Segmento · Varejo");
  await expect(summary).toContainText("12.345.678-X");
  await expect(summary).not.toContainText("Grupo · 12");
  await summary.getByRole("button", { name: /Remover filtro UF/ }).click();
  await wait();
  expect(current()).toEqual({
    document: "01234567890123",
    stateRegistration: "12345678X",
    assignment: "none",
    hasCampaign: "no",
    unitId: "12",
    segmentId: "12",
    groupId: "12",
    originId: "12",
    mediaId: "12",
  });
  expect(errors).toEqual([]);
});

test("combina várias opções e remove apenas a cidade da UF desmarcada", async ({ page }) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  const field = (name: string) => picker.getByRole("combobox", { name, exact: true });
  const toggle = picker.getByRole("button", { name: "Filtros avançados", exact: true });
  const last = async () => {
    await expect(picker.locator(".cp-results")).toHaveAttribute("aria-busy", "false");
    return calls.filter((cmd) => cmd.action === "customers").at(-1)?.filters;
  };
  const chosen = picker.getByRole("checkbox", { name: /Loja Sol/ });
  await chosen.check();
  const box = await picker.boundingBox();
  await expect(toggle).toHaveText("");
  await expect(toggle).toHaveCSS("border-top-width", "0px");
  await expect(toggle.locator("svg")).toBeVisible();
  await toggle.click();
  await picker.getByRole("button", { name: "Localização", exact: true }).click();
  await pickFilters(page, field("UF"), "RS · Rio Grande do Sul", "SC · Santa Catarina");
  await pickFilters(page, field("Cidade"), "Caxias do Sul · RS", "Florianópolis · SC");
  await picker.getByRole("button", { name: "Comercial", exact: true }).click();
  await pickFilters(page, field("Segmento"), "Varejo", "Distribuição");
  await pickFilters(page, field("Tipo de responsável"), "Operador", "Representante");
  await pickFilters(page, field("Vínculo com campanha"), "Com campanha", "Sem campanha");
  expect(await last()).toEqual({
    state: ["RS", "SC"],
    cityExact: [
      { state: "RS", city: "Caxias do Sul" },
      { state: "SC", city: "Florianópolis" },
    ],
    segmentId: ["12", "3"],
    assignment: ["operator", "representative"],
  });
  await toggle.click();
  const chips = picker.getByRole("group", { name: "Filtros aplicados" });
  await chips.getByRole("button", { name: /Remover filtro UF .*RS/ }).click();
  await chips.getByRole("button", { name: /Remover filtro Segmento .*Distribuição/ }).click();
  await chips.getByRole("button", { name: /Remover filtro Sem campanha/ }).click();
  expect(await last()).toEqual({
    state: "SC",
    cityExact: "Florianópolis",
    segmentId: "12",
    assignment: ["operator", "representative"],
    hasCampaign: "yes",
  });
  await expect(chips).not.toContainText("Caxias");
  await expect(chips).toContainText("Varejo");
  await picker.getByRole("button", { name: "Limpar pesquisa" }).click();
  expect(await last()).toEqual({});
  await expect(chosen).toBeChecked();
  expect(await picker.boundingBox()).toEqual(box);
  expect(errors).toEqual([]);
});

test("permite repetir a consulta do catálogo e só aplica uma opção selecionada", async ({
  page,
}) => {
  const { calls, errors } = await mock(page);
  await page.route(
    "**/api/crm-administration/options/segments**",
    (route) => route.fulfill({ status: 503, json: { message: "Falha ao carregar segmentos" } }),
    { times: 1 },
  );
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  await picker.getByRole("button", { name: /^Filtros avançados/ }).click();
  await picker.getByRole("button", { name: "Comercial", exact: true }).click();
  const field = picker.getByRole("combobox", { name: "Segmento", exact: true });
  await field.click();
  await expect(page.getByText("Lista indisponível. Reabra para tentar novamente.")).toBeVisible();
  await field.press("Escape");
  await expect(picker).toBeVisible();
  await field.fill("Vare");
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(1);
  await expect(picker.locator(".cp-results")).toHaveAttribute("aria-busy", "false");
  const last = () => calls.filter((cmd) => cmd.action === "customers").at(-1)?.filters;
  expect(last()).toEqual({});
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(field).toHaveAttribute("title", "Varejo");
  await field.press("Escape");
  await expect(picker.locator(".cp-results")).toHaveAttribute("aria-busy", "false");
  expect(last()).toEqual({ segmentId: "12" });
  await field.fill("Distribuição");
  await expect(page.getByRole("option", { name: "Distribuição" })).toBeVisible();
  await field.press("Escape");
  await expect(field).toHaveValue("");
  await expect(field).toHaveAttribute("title", "Varejo");
  await picker.getByRole("button", { name: "Limpar Segmento" }).click();
  await expect(field).toHaveValue("");
  await expect(picker.locator(".cp-results")).toHaveAttribute("aria-busy", "false");
  expect(last()).toEqual({});
  expect(errors).toEqual([]);
});

test("busca preserva a janela e as escolhas e ignora respostas fora de ordem", async ({ page }) => {
  const { pauseNext, errors } = await mock(page);
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  const opening = pauseNext("customers");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  const results = picker.locator(".cp-results");
  const search = picker.getByRole("searchbox");
  await opening.started;
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.locator(".ip-stable-skeleton")).toBeVisible();
  const initial = await geometry(picker);
  expect(initial).toHaveLength(7);
  await opening.release();
  const sol = picker.getByRole("checkbox", { name: /Loja Sol/ });
  await expect(sol).toBeVisible();
  expect(await geometry(picker)).toEqual(initial);
  await sol.check();
  const selected = await geometry(picker);
  const old = pauseNext("customers");
  await search.fill("Flora");
  // A lista continua montada mesmo antes de a busca sair do debounce.
  await expect(results.locator(".ip-stable-content[inert] .cp-record")).toHaveCount(3);
  await old.started;
  await expect(picker.locator(".ip-stable-status")).toContainText("Atualizando clientes");
  await expect(results.locator(".ip-stable-content")).toHaveAttribute("data-dimmed", "true");
  await expect(results).toContainText("Loja Sol");
  await expect(picker.getByRole("button", { name: "Selecionar (1)" })).toBeDisabled();
  await results.locator(".cp-details button").first().focus();
  await expect(search).toBeFocused();
  expect(await geometry(picker)).toEqual(selected);
  await search.fill("Ótica");
  const latest = picker.getByRole("checkbox", { name: /Ótica Horizonte/ });
  await expect(latest).toBeVisible();
  await old.release();
  await expect(results).toHaveAttribute("aria-busy", "false");
  await expect(picker.locator(".ip-stable-status")).toBeEmpty();
  await expect(latest).toBeVisible();
  await expect(results.locator(".cp-record")).toHaveCount(1);
  await expect(search).toBeFocused();
  await expect(picker.getByRole("button", { name: /Remover Loja Sol/ })).toBeEnabled();
  expect(await geometry(picker)).toEqual(selected);
  expect(errors).toEqual([]);
});

test("paginação, falha e nova tentativa mantêm os controles em tela estreita", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { pauseNext, errors } = await mock(page, "paged");
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByRole("button", { name: "Clientes", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  const results = picker.locator(".cp-results");
  const next = picker.getByRole("button", { name: "Próxima página de clientes" });
  await expect(next).toBeEnabled();
  const initial = await geometry(picker);
  const pagination = pauseNext("customers");
  await next.click();
  await pagination.started;
  await expect(results.locator(".ip-stable-content[inert]")).toContainText("Casa Flora");
  const progress = results.locator(".ip-stable-track[data-active=true]");
  await expect(progress).toBeVisible();
  expect(await progress.evaluate((el) => getComputedStyle(el, "::before").animationName)).toBe(
    "none",
  );
  await expect(next).toBeDisabled();
  expect(await geometry(picker)).toEqual(initial);
  await pagination.release();
  await expect(picker.getByRole("checkbox", { name: /Ótica Horizonte/ })).toBeVisible();
  expect(await geometry(picker)).toEqual(initial);
  const failure = pauseNext("customers");
  await picker.getByRole("searchbox").fill("Inexistente");
  await failure.release("error");
  const retry = picker.getByRole("button", { name: "Tentar novamente" });
  await expect(retry).toBeVisible();
  await expect(results.locator(".cp-record")).toHaveCount(0);
  expect(await geometry(picker)).toEqual(initial);
  await retry.click();
  await expect(results).toContainText("Nenhum cliente encontrado");
  expect(await geometry(picker)).toEqual(initial);
  expect(errors).toEqual([]);
});

test("filtra vários clientes sem marcar nem perder agendamentos e revisa os demais", async ({
  page,
}) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  const filter = page.getByRole("button", { name: "Clientes", exact: true });
  await filter.click();
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  await picker.getByRole("checkbox", { name: /Loja Sol/ }).check();
  await picker.getByRole("searchbox").fill("Flora");
  await picker.getByRole("checkbox", { name: /Casa Flora/ }).check();
  await picker.getByRole("button", { name: "Selecionar (2)" }).click();
  await expect(page.locator(".st-line .st-grid")).toHaveCount(3);
  await expect(page.getByText("0 de 100 selecionados")).toBeVisible();
  await page.getByLabel("Selecionar agendamentos da página").check();
  await filter.click();
  await picker.getByRole("button", { name: /Remover Loja Sol/ }).click();
  await picker.getByRole("button", { name: "Selecionar (1)" }).click();
  await expect(page.getByText("1 de Casa Flora · 2 de outros clientes")).toBeVisible();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await expect(page.getByText("Fora do filtro de clientes")).toHaveCount(2);
  await page
    .getByRole("button", { name: /Retirar Loja Sol/ })
    .first()
    .click();
  await expect(page.getByText(/2 na seleção/)).toBeVisible();
  await page.getByRole("button", { name: "Voltar à lista" }).click();
  await page.getByRole("button", { name: "Limpar filtro de clientes" }).click();
  await expect(page.getByText("2 de 100 selecionados")).toBeVisible();
  await choose(page, "Operador afastado", "Bruno Lima", false);
  await expect(page.getByRole("combobox", { name: "Operador afastado" })).toHaveValue(
    "Ana Martins",
  );
  await expect(page.getByText("2 de 100 selecionados")).toBeVisible();
  await choose(page, "Operador afastado", "Bruno Lima", true);
  await expect(page.getByText("0 de 100 selecionados")).toBeVisible();
  expect(calls.find((c) => c.action === "list" && c.customerIds)).toMatchObject({
    customerIds: [1, 2],
    sourceId: 1,
    page: 1,
  });
  expect(errors).toEqual([]);
});

test("Esc dentro do histórico mantém o lote marcado e a confirmação mostra o impacto global", async ({
  page,
}) => {
  const { calls, errors, pauseNext } = await mock(page);
  await page.goto(url);
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  const filter = page.getByRole("button", { name: "Clientes", exact: true });
  const mark = page.getByLabel("Marcar programadas desta página");
  await mark.check();
  await filter.press("Enter");
  const picker = page.getByRole("dialog", { name: "Selecionar clientes" });
  await picker.getByRole("checkbox", { name: /Loja Sol/ }).check();
  const canceled = pauseNext("customers");
  await picker.getByRole("searchbox").fill("Flora");
  await canceled.started;
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await expect(mark).toBeChecked();
  const reopened = pauseNext("customers");
  await filter.press("Enter");
  await reopened.started;
  await canceled.release();
  await expect(picker.getByRole("searchbox")).toHaveValue("");
  await expect(picker.locator(".cp-record")).toHaveCount(0);
  await reopened.release();
  await picker.getByRole("checkbox", { name: /Loja Sol/ }).check();
  const refresh = pauseNext("history");
  await picker.getByRole("button", { name: "Selecionar (1)" }).click();
  await refresh.started;
  const stale = page.locator(".st-history-results .ip-stable-content[inert]");
  await expect(stale.locator(".st-line")).toHaveCount(2);
  await expect(stale.getByText("Ver agendamentos").first()).toBeDisabled();
  await refresh.release();
  await expect(mark).not.toBeChecked();
  await mark.check();
  await page.getByRole("button", { name: "Alterar programação (2)" }).click();
  const total = page.locator(".st-impact").first();
  await expect(total).toContainText("3 pendências afetadas");
  await expect(total).toContainText("2 dentro do filtro");
  await expect(total).toContainText("1 fora do filtro");
  await page.getByRole("button", { name: "Voltar ao histórico" }).click();
  expect(calls.some((c) => c.action === "adjust")).toBe(false);
  await page.getByRole("button", { name: "Ver agendamentos" }).first().click();
  await page.getByLabel("Selecionar pendências do filtro").check();
  await page.getByRole("button", { name: "Devolver agora (1)" }).click();
  await page.getByRole("button", { name: "Confirmar devolução" }).click();
  await expect(page.getByText(/1 agendamento devolvido/)).toBeVisible();
  expect(calls.find((c) => c.action === "return")).toMatchObject({ scheduleIds: [201] });
  expect(errors).toEqual([]);
});

test("nova página preserva a lista anterior, mas outro operador descarta os dados", async ({
  page,
}) => {
  const { pauseNext, errors } = await mock(page);
  await page.goto(url);
  await select(page);
  const paging = pauseNext("list");
  await page.getByRole("button", { name: "Próxima página" }).click();
  await paging.started;
  await expect(page.locator(".ip-stable-content[inert] .st-line")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Revisar seleção" })).toBeDisabled();
  const changed = pauseNext("list");
  await choose(page, "Operador afastado", "Bruno Lima", true);
  await changed.started;
  await paging.release();
  await expect(page.locator(".st-line")).toHaveCount(0);
  await changed.release();
  await expect(page.getByText("0 de 100 selecionados")).toBeVisible();
  await expect(page.locator(".st-line")).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("prévia em atualização mantém o resumo e bloqueia a confirmação anterior", async ({
  page,
}) => {
  const { calls, pauseNext, errors } = await mock(page);
  await page.goto(url);
  await preview(page);
  const confirmTransfer = page.getByRole("button", { name: "Confirmar transferência" });
  await expect(confirmTransfer).toBeEnabled();
  const pending = pauseNext("preview");
  await choose(page, "Destino de Casa Flora", "Agenda Pública");
  await pending.started;
  await expect(
    page.locator(".ip-stable-content[inert]").filter({ hasText: "1 disponível" }),
  ).toBeVisible();
  await expect(confirmTransfer).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Destino de Casa Flora" })).toBeEnabled();
  await pending.release();
  await expect(page.getByText(/2 disponíveis · 1 para a Agenda Pública/)).toBeVisible();
  await expect(confirmTransfer).toBeEnabled();
  expect(calls.some((c) => c.action === "confirm")).toBe(false);
  expect(errors).toEqual([]);
});

test("lista por agendamento preserva seleção entre detalhes, operadores do cadastro e páginas", async ({
  page,
}) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await select(page);
  await expect(page.getByText("Carteira de Bruno Lima")).toBeVisible();
  await expect(page.getByText("Loja Sol", { exact: true }).filter({ visible: true })).toHaveCount(
    2,
  );
  const detail = page.getByRole("button", { name: /Detalhes de Casa Flora/ });
  await detail.press("Enter");
  await expect(page.getByText("Responsável pelo cadastro").filter({ visible: true })).toHaveCount(
    1,
  );

  await page.getByRole("button", { name: "Exibir detalhes", exact: true }).click();
  await expect(page.getByText("Telefone do cadastro")).toHaveCount(4);
  await page.getByRole("button", { name: "Recolher detalhes" }).click();
  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(page.getByText("2 fora da página atual")).toBeVisible();
  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(page.getByRole("checkbox", { name: /Selecionar Loja Sol em 18/ })).toBeChecked();
  await page.getByRole("button", { name: "Trocar tenant" }).click();
  await expect(page.getByRole("combobox", { name: "Operador afastado" })).toHaveValue("");
  await page.getByRole("button", { name: "Operador comum" }).click();
  await expect(page.getByText("Acesso restrito a administradores.")).toBeVisible();
  expect(calls.some((c) => c.action === "confirm")).toBe(false);
  expect(errors).toEqual([]);
});
test("transfere só os aptos e conserva os demais para corrigir o destino", async ({ page }) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await preview(page);
  await choose(page, "Operadores substitutos", "Carla Lopes");
  await choose(page, "Distribuição", "Dividir o lote");
  await page.getByLabel("Devolver automaticamente").check();
  await page.getByLabel(/Devolver a partir de/).fill("2026-12-28T09:15");
  await page.getByRole("combobox", { name: /Quais pendências/ }).click();
  await page.getByRole("option", { name: "Incluir também os remarcados" }).click();
  await expect(page.getByRole("button", { name: "Confirmar transferência" })).toBeEnabled();
  await expect(page.getByRole("listbox")).toHaveCount(0);

  await confirm(page);
  await expect(page.getByText(/1 agendamento transferido/)).toBeVisible();
  const writes = calls.filter((c) => c.action === "confirm");
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    items: [
      { id: 201, expectedCustomerId: 1 },
      { id: 202, expectedCustomerId: 2 },
    ],
    sourceId: 1,
    strategy: "equal",
    operatorIds: [2, 3],
    returnAt: "2026-12-28 09:15:00",
    includeRescheduled: true,
  });
  expect(writes[0]).not.toHaveProperty("actorId");
  await expect(page.getByText(/1 na seleção/)).toBeVisible();
  await choose(page, "Destino de Casa Flora", "Agenda Pública");
  await expect(page.getByText(/1 para a Agenda Pública/)).toBeVisible();
  expect(calls.at(-1)).toMatchObject({ action: "preview", items: [{ id: 202, destinationId: 0 }] });
  expect(errors).toEqual([]);
});
test("recupera o comprovante após recarregar, sem reenviar a transferência", async ({ page }) => {
  const { calls } = await mock(page, "uncertain");
  await page.goto(url);
  await preview(page);
  await confirm(page);
  await expect(page.getByText(/Aguardando confirmação/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Operador afastado" })).toBeDisabled();
  await page.getByRole("button", { name: "Consultar comprovante" }).click();
  await expect(page.getByText(/1 agendamento transferido/)).toBeVisible();
  expect(calls.filter((c) => c.action === "confirm")).toHaveLength(1);
});
test("mantém o bloqueio em 404 genérico e só libera quando o comprovante está ausente", async ({
  page,
}) => {
  const { calls } = await mock(page, "absent");
  await page.goto(url);
  await preview(page);
  await confirm(page);
  const recover = page.getByRole("button", { name: "Consultar comprovante" });
  await recover.click();
  await expect(page.getByText(/Serviço não encontrado/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Voltar à lista" })).toBeDisabled();
  await recover.click();
  await expect(page.getByText(/A alteração não foi registrada/)).toBeVisible();
  await expect(recover).toHaveCount(0);
  await expect(page.getByText(/2 na seleção/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar transferência" })).toBeEnabled();
  expect(calls.filter((c) => c.action === "confirm")).toHaveLength(1);
  expect(calls.at(-1)).toMatchObject({
    action: "preview",
    items: [
      { id: 201, expectedCustomerId: 1 },
      { id: 202, expectedCustomerId: 2 },
    ],
    operatorIds: [2],
  });
});
test("avisa sobre o uso temporário na seleção, na prévia e na confirmação", async ({ page }) => {
  const { calls } = await mock(page);
  const notice = page.getByRole("note").filter({
    hasText: /somente em caso de férias, recesso ou afastamento por atestado médico/,
  });
  await page.goto(url);
  await expect(notice).toBeVisible();
  await preview(page);
  await expect(notice).toBeVisible();
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  const dialog = page.getByRole("dialog", { name: /Conferir transferência/ });
  await expect(dialog.locator(notice)).toBeVisible();
  await dialog.getByRole("button", { name: "Voltar à prévia" }).click();
  expect(calls.some((cmd) => cmd.action === "confirm")).toBe(false);
});

test("agenda pública inicial, confirmação alterada e configurações da empresa", async ({
  page,
}) => {
  const { calls, pauseNext } = await mock(page, "changed");
  await page.goto(url);
  await select(page);
  const options = pauseNext("options");
  await page.getByRole("button", { name: "Configurações da transferência" }).click();
  await options.started;
  const settings = page.getByRole("dialog", { name: "Configurações da transferência" });
  const shell = await settings.elementHandle();
  const before = await settings.boundingBox();
  await expect(settings.getByRole("button", { name: "Salvar configuração" })).toBeDisabled();
  await options.release();
  await page.getByLabel(/Seguir a fidelização/).check();
  expect(await shell?.evaluate((node) => node.isConnected)).toBe(true);
  expect(await settings.boundingBox()).toEqual(before);
  await page.getByRole("button", { name: "Salvar configuração" }).click();
  await expect(page.getByText(/Configuração salva/)).toBeVisible();
  expect(calls.find((c) => c.action === "settings")).toMatchObject({
    rule: "company",
    revision: 1,
  });
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await choose(page, "Distribuição", "Agenda Pública");
  await expect(page.getByText(/2 para a Agenda Pública/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmar transferência" }).click();
  await page.getByRole("button", { name: "Transferir 2 agendamentos" }).click();
  await expect(page.getByText(/A regra mudou/)).toBeVisible();
  await expect(page.getByText(/2 na seleção/)).toBeVisible();
});
test("o histórico permite prorrogar lotes diferentes e devolver apenas pendências", async ({
  page,
}) => {
  const { calls, errors } = await mock(page);
  await page.goto(url);
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  await page.getByLabel("Marcar programadas desta página").check();
  await page.getByRole("button", { name: "Alterar programação (2)" }).click();
  await expect(page.getByText("3 pendências afetadas")).toBeVisible();
  await page.getByLabel(/Devolver a partir de/).fill("2026-12-29T13:00");
  await page.getByRole("button", { name: "Confirmar novo prazo" }).click();
  await expect(page.getByText(/2 programações atualizadas/)).toBeVisible();
  expect(calls.find((c) => c.action === "adjust")).toMatchObject({
    returnAt: "2026-12-29 13:00:00",
    transfers: [
      { id: 1, revision: 3 },
      { id: 2, revision: 3 },
    ],
  });

  await page.getByRole("button", { name: "Ver agendamentos" }).first().click();
  await expect(page.getByRole("checkbox", { name: /Devolver Ótica Horizonte/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Devolver Casa Flora/ }).check();
  await page.getByRole("button", { name: "Devolver agora (1)" }).click();
  await page.getByRole("button", { name: "Confirmar devolução" }).click();
  await expect(page.getByText(/1 agendamento devolvido/)).toBeVisible();
  expect(calls.find((c) => c.action === "return")).toMatchObject({
    transferId: 1,
    scheduleIds: [202],
  });
  expect(errors).toEqual([]);
});
test("tema escuro e tela estreita mantêm a leitura e os controles", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 850 });
  await mock(page);
  await page.goto(url + "?dark");
  await select(page);
  await page.getByRole("button", { name: /Detalhes de Casa Flora/ }).click();
  await page.locator(".ip-crud-page").screenshot({
    path: "test-results-crm-administration/schedule-mobile.png",
    animations: "disabled",
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await choose(page, "Distribuição", "Agenda Pública");
  await expect(page.getByText(/2 para a Agenda Pública/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("empresa sem ativação oferece apenas histórico antigo e nova tentativa", async ({ page }) => {
  const { calls } = await mock(page, "disabled");
  await page.goto(url);
  await expect(page.getByText("Transferência indisponível nesta empresa.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Configurações da transferência" })).toBeDisabled();
  await expect(page.getByText("Transferências antigas de clientes")).toBeVisible();
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText("Transferência indisponível nesta empresa.")).toBeVisible();
  expect(calls.map((c) => c.action)).toEqual(["options", "options"]);
});
test("orienta o administrador sem operadores disponíveis", async ({ page }) => {
  const { calls } = await mock(page, "empty");
  await page.goto(url);
  await expect(page.getByText(/Nenhum operador disponível para consulta/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Operador afastado" })).toBeDisabled();
  expect(calls.map((c) => c.action)).toEqual(["options"]);
});
test("filtro de atraso preserva nomes extensos e ausentes sem vazar códigos", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { calls } = await mock(page, "names");
  await page.goto(url);
  await choose(page, "Operador afastado", "Ana Martins");
  await page.getByLabel("De", { exact: true }).fill("2026-12-21");
  const late = page.getByRole("button", { name: "Ver atrasados" });
  await late.press("Enter");
  await expect(page.getByText("1 agendamento", { exact: true })).toBeVisible();
  expect(calls.at(-1)).toEqual({ action: "list", sourceId: 1, lateOnly: true, page: 1 });
  await expect(page.getByText("Nome indisponível", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Mercado " + "A".repeat(130), { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("checkbox", { name: /Selecionar Mercado/ }).check();
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await expect(page.getByLabel("Devolver automaticamente")).toBeDisabled();
  await expect(page.getByText(/Devolução automática indisponível/)).toBeVisible();
});
test("prévia com destinos distintos, ajuste individual e histórico sem prazo ativo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 1100 });
  const { calls } = await mock(page, "visual");
  await page.goto(url);
  await select(page);
  await page.getByRole("checkbox", { name: /Selecionar Ótica Horizonte/ }).check();
  await page.getByRole("checkbox", { name: /Selecionar Loja Sol em 22/ }).check();
  await page.getByRole("button", { name: /Detalhes de Casa Flora/ }).click();
  await page.locator(".ip-crud-page").screenshot({
    path: "test-results-crm-administration/schedule-list.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Revisar seleção" }).click();
  await choose(page, "Operadores substitutos", "Bruno Lima");
  await choose(page, "Operadores substitutos", "Carla Lopes");
  await choose(page, "Destino de Ótica Horizonte", "Carla Lopes");
  await page
    .getByRole("combobox", { name: /Destino de Loja Sol/ })
    .last()
    .click();
  await page.getByRole("option", { name: "Agenda Pública" }).click();
  await page.getByLabel("Devolver automaticamente").check();
  await page.getByLabel(/Devolver a partir de/).fill("2026-12-28T09:15");
  await page.getByRole("combobox", { name: /Quais pendências/ }).click();
  await page.getByRole("option", { name: "Incluir também os remarcados" }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Confirmar transferência" })).toBeEnabled();
  await page.locator(".ip-crud-page").screenshot({
    path: "test-results-crm-administration/schedule-preview.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  await expect(page.getByText("Revisão manual")).toBeVisible();
  await expect(page.getByLabel(/Alterar programação de Carla/)).toBeDisabled();
  await page
    .getByLabel(/Alterar programação de Ana/)
    .first()
    .check();
  await page.getByRole("dialog").screenshot({
    path: "test-results-crm-administration/schedule-history.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Alterar programação (1)" }).click();
  await page.getByRole("combobox", { name: /^Ação/ }).click();
  await page.getByRole("option", { name: "Cancelar devolução automática" }).click();
  await page.getByRole("button", { name: "Confirmar cancelamento" }).click();
  await expect(page.getByText(/1 programação atualizada/)).toBeVisible();
  expect(calls.some((c) => c.action === "detail")).toBe(false);
  expect(calls.find((c) => c.action === "adjust")).toMatchObject({
    returnAt: null,
    transfers: [{ id: 1, revision: 3 }],
  });
});
