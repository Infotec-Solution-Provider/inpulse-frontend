import { expect, test, type Page } from "@playwright/test";
import { setupTelephony, telephonyItem } from "./telephony-fixtures";

const openFilters = (page: Page) => page.getByRole("button", { name: /^Filtros/ }).click();

test("agendamentos consultam por razão social, código CRM, código ERP e data civil", async ({ page }) => {
  const { queries } = await setupTelephony(page);
  await expect.poll(() => queries.at(-1)?.filters.scheduledAt).toEqual({ from: null, to: null });
  expect(queries.at(-1)?.filters).not.toHaveProperty("scheduledDays");

  await openFilters(page);
  const dialog = page.getByRole("dialog", { name: "Filtros da telefonia" });
  await dialog.getByRole("textbox", { name: "Razão social" }).fill("Comercial Soares");
  await dialog.getByRole("textbox", { name: "Código CRM" }).fill("231");
  await dialog.getByRole("textbox", { name: "Código ERP" }).fill("0007");
  await dialog.getByLabel("Data do agendamento: de", { exact: true }).fill("2026-12-10");
  await dialog.getByLabel("Data do agendamento: até", { exact: true }).fill("2026-12-10");
  await dialog.getByRole("button", { name: "Aplicar filtros" }).click();

  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({
    mode: "schedules",
    customerId: 231,
    customerName: "Comercial Soares",
    erpCode: "0007",
    scheduledDays: { from: "2026-12-10", to: "2026-12-10" },
  });
});

test("histórico da fila reúne consultas pela origem e usa paginação do servidor", async ({ page }) => {
  const cursors: (string | null)[] = [];
  await page.route("**/api/telephony/recordings/status", route => route.fulfill({ json: { enabled: true } }));
  await setupTelephony(page, {
    queueConsultations: async (route) => {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
      const before = new URL(route.request().url()).searchParams.get("before");
      cursors.push(before);
      const items = before
        ? [{ id: "90", at: "2026-12-10T12:00:00Z", actorId: 7, resultCount: 1,
          source: "next-dial", filterKinds: ["finishedId"] }]
        : [{ id: "91", at: "2026-12-10T12:15:00Z", actorId: 6, resultCount: 9,
          source: "monitor", filterKinds: ["erpCode"] }];
      await route.fulfill({ json: { data: { items, next: before ? null : "cursor-91" } } });
    },
  });
  const open = page.getByRole("button", { name: "Histórico de consultas", exact: true });
  const recordings = page.getByRole("button", { name: "Gravações sem ficha vinculada", exact: true });
  await expect(open).toBeVisible();
  await expect(recordings).toBeVisible();
  await expect(open).toHaveText("");
  await expect(recordings).toHaveText("");
  const openBox = await open.boundingBox();
  const recordingsBox = await recordings.boundingBox();
  expect(openBox && recordingsBox && recordingsBox.x - (openBox.x + openBox.width)).toBeLessThanOrEqual(8);
  const tabsBox = await page.getByRole("group", { name: "Visualizar telefonia" }).boundingBox();
  const summaryBox = await page.getByLabel("Indicadores de telefonia").boundingBox();
  expect(tabsBox && summaryBox && summaryBox.y).toBeGreaterThanOrEqual(tabsBox!.y + tabsBox!.height);
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Histórico de consultas da fila" });
  await expect(dialog.getByText("Consultas realizadas nos últimos 7 dias.")).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "Código ERP", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Próxima", exact: true }).click();
  await expect(dialog.getByRole("cell", { name: "Próxima ligação automática", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Anterior", exact: true }).click();
  await expect(dialog.getByRole("cell", { name: "Monitoria", exact: true })).toBeVisible();
  expect(cursors).toEqual([null, "cursor-91", null]);
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(open).toBeFocused();
  await page.evaluate(() => window.monitorHarness.setRole("ATIVO"));
  await expect(open).toHaveCount(0);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 320, height: 720 },
  { width: 844, height: 390 },
]) {
  test.describe(`discagens em ${viewport.width}px`, () => {
    const mobile = viewport.width < 1024;
    test.use({ viewport, isMobile: mobile, hasTouch: mobile });

    test("exibe tentativas e reproduz gravações", async ({ page }) => {
      const id = "e39162ef-c47d-8815-8927-711f6ad45255";
      const calls: URLSearchParams[] = [];
      const wav = Buffer.alloc(64_044);
      wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4);
      wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
      wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8_000, 24); wav.writeUInt32LE(16_000, 28);
      wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
      wav.write("data", 36); wav.writeUInt32LE(wav.length - 44, 40);
      await page.route(`**/api/telephony/recordings/${id}`, route => {
        expect(route.request().headers()["authorization"]).toMatch(/^Bearer /);
        return route.fulfill({ body: wav, contentType: "audio/wav" });
      });
      await page.route("**/api/telephony/recordings/dialer?*", route => {
        const { searchParams } = new URL(route.request().url());
        calls.push(searchParams);
        const sample = {
          id, number: "51987654321", dialedNumber: "0987654321", extension: "2000", operatorId: 7, operatorName: "Ana",
          scheduleId: null, sentAt: "2026-11-26T12:00:00Z", endedAt: "2026-11-26T12:01:00Z",
          answeredAt: "2026-11-26T12:00:30Z", durationSeconds: 30, state: "ended",
        };
        return route.fulfill({ json: { available: true, totalCount: 2, items: [
          { ...sample, recordings: [{ id, direction: "outgoing", answeredAt: sample.answeredAt }] },
          { ...sample, id: "other-call", number: "2010", dialedNumber: null, scheduleId: 8, answeredAt: null, durationSeconds: null, recordings: [] },
        ] } });
      });
      await setupTelephony(page);
      const mode = page.getByRole("button", { name: "Discagens", exact: true });
      await expect(mode).toBeInViewport({ ratio: 0.95 });
      await mode.click();
      const results = page.getByRole(mobile ? "list" : "table", { name: "Discagens do CRM" });
      await expect(results.getByText("Ramal 2000", { exact: true })).toHaveCount(2);
      await expect(results.getByText("Discado como 0987654321")).toBeVisible();
      await expect(results.getByText("Sem atendimento")).toBeVisible();
      await expect(results.getByText("Sem áudio")).toBeVisible();
      const listen = results.getByRole("button", { name: "Escutar discagem para 51987654321" });
      await listen.scrollIntoViewIfNeeded();
      await expect(listen).toBeInViewport({ ratio: 0.95 });
      if (mobile) {
        expect((await listen.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        expect(await results.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await listen.tap();
      } else {
        await listen.click();
      }
      const dialog = page.getByRole("dialog", { name: "Gravação da discagem" });
      await expect(dialog.getByRole("slider", { name: "Progresso da ligação" })).toBeVisible();
      await dialog.getByRole("button", { name: "Escutar ligação" }).click();
      await expect.poll(() => dialog.locator("audio").evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
      await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
      await page.getByLabel("Data inicial").fill("2026-11-26");
      await page.getByLabel("Data final").fill("2026-11-26");
      await page.getByRole("button", { name: "Aplicar período" }).click();
      await expect.poll(() => calls.at(-1)?.get("from")).toBe("2026-11-26T03:00:00.000Z");
      expect(calls.at(-1)?.get("to")).toBe("2026-11-27T03:00:00.000Z");
    });
  });
}

test("agenda o cliente da linha e atualiza Sem agendamento após a confirmação", async ({ page }) => {
  let saved = false;
  let writes = 0;
  await setupTelephony(page, {
    batchEnabled: instance => instance === "tenant-a",
    batchReschedule: true,
    search: async (route, query) => {
      if (query.filters.mode !== "unscheduled") return false;
      const items = saved ? [] : [telephonyItem(25, "unscheduled")];
      await route.fulfill({ json: { data: {
        items, totalCount: items.length, page: 1, pageSize: 20,
        summary: { customerCount: items.length, overdueCount: null },
      } } });
      return true;
    },
    schedules: async (route) => {
      const url = route.request().url();
      if (url.endsWith("/create-options")) {
        const campaign = route.request().postDataJSON().kind === "campaigns";
        await route.fulfill({ json: { data: {
          items: [campaign ? { id: "4", label: "Retenção" } : { id: "8", label: "Operadora Ana" }],
          totalCount: 1, page: 1, pageSize: 20,
        } } });
        return true;
      }
      expect(url).toMatch(/\/schedules\/customers\/25$/);
      expect(route.request().headers()["x-crm-instance"]).toBeTruthy();
      expect(route.request().postDataJSON()).toEqual({
        scheduledAt: "2026-12-02T09:30:00", campaignId: 4, operatorId: 8,
      });
      writes++;
      if (writes === 1) {
        await route.fulfill({ status: 409, json: { message: "O operador selecionado está indisponível." } });
      } else {
        saved = true;
        await route.fulfill({ status: 201, json: { data: { scheduleId: 100 } } });
      }
      return true;
    },
  });
  await expect(page.getByRole("button", { name: /^Agendar ligação para/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Sem agendamento", exact: true }).click();
  await page.getByRole("checkbox", { name: "Selecionar cliente Cliente telefonia 25", exact: true }).check();
  await expect(page.getByText("1 de 50 selecionados")).toBeVisible();
  const scheduleAction = page.getByRole("button", { name: "Agendar ligação para Cliente telefonia 25" });
  await expect(scheduleAction).toHaveText("");
  await expect(scheduleAction.locator("svg")).toBeVisible();
  await scheduleAction.hover();
  await expect(page.getByRole("tooltip", { name: "Agendar", exact: true })).toBeVisible();
  await scheduleAction.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Cliente telefonia 25", { exact: true })).toBeVisible();
  await dialog.getByLabel("Data e hora").fill("2026-12-02T09:30");
  await dialog.getByRole("button", { name: "Selecionar campanha" }).click();
  await dialog.getByRole("radio", { name: "Retenção" }).check();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await dialog.getByRole("button", { name: "Selecionar operador" }).click();
  await dialog.getByRole("radio", { name: "Operadora Ana" }).check();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  const submit = dialog.getByRole("button", { name: "Agendar", exact: true });
  await submit.click();
  await expect(dialog.getByText("O operador selecionado está indisponível.")).toBeVisible();
  await expect(dialog.getByLabel("Data e hora")).toHaveValue("2026-12-02T09:30");
  await submit.click();
  await expect(page.getByText("Agendamento criado.")).toBeVisible();
  await expect(page.getByText("Nenhum resultado em sem agendamento")).toBeVisible();
  await expect(page.getByText("0 de 50 selecionados")).toBeVisible();
  await expect(page.getByRole("button", { name: "Agendar em lote" })).toBeDisabled();
  expect(writes).toBe(2);
});

test("telefonia oferece escuta na linha com gravação e mantém o player durante atualizações", async ({ page }) => {
  const id = "127967ec-126c-88d7-8731-65abd6337390";
  let empty = false;
  await page.route("**/api/telephony/recordings/status", route => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/telephony/recordings/history?*", route => {
    expect(new URL(route.request().url()).searchParams.get("historyIds")?.split(",")).toContain("1");
    return route.fulfill({ json: [{ id, historyId: 1, direction: "outgoing", answeredAt: "2026-09-25T09:01:00Z" }] });
  });
  await setupTelephony(page, { search: async (route, query) => {
    if (!empty || query.filters.mode !== "calls") return false;
    await route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: query.pageSize,
      summary: { customerCount: 0, overdueCount: null } } } });
    return true;
  } });
  await page.getByRole("button", { name: "Ligações", exact: true }).click();
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }) });
  const other = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Ver cliente Cliente telefonia 2", exact: true }) });
  await expect(other.getByRole("button", { name: "Escutar ligação" })).toHaveCount(0);
  await row.getByRole("button", { name: "Escutar ligação", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Gravação da ligação" });
  await expect(dialog.getByRole("slider", { name: "Progresso da ligação" })).toBeVisible();
  empty = true;
  await page.locator('button[aria-label="Atualizar"]').evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.getByText("Nenhum resultado em ligações")).toBeAttached();
  await expect(dialog.getByRole("slider", { name: "Progresso da ligação" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("Telefonia filtra por código na lista e no seletor de clientes", async ({ page }) => {
  const { queries, optionQueries } = await setupTelephony(page, {
    search: async (route, query) => {
      if (query.filters.searchText !== "00123") return false;
      const item = { ...telephonyItem(3, query.filters.mode), searchMatches: ["erpCode"] };
      await route.fulfill({
        json: { data: { items: [item], totalCount: 1, page: 1, pageSize: 20, summary: { customerCount: 1, overdueCount: 0 } } },
      });
      return true;
    },
    options: async (route, query) => {
      if (query.kind !== "customers" || query.search !== "3") return false;
      const option = { id: "3", label: "Cliente 3", searchMatches: ["customerCode"] };
      await route.fulfill({ json: { data: { items: [option], totalCount: 1, page: 1, pageSize: 20 } } });
      return true;
    },
  });
  await page.getByRole("combobox", { name: "Buscar em" }).click();
  await page.getByRole("option", { name: "Código ERP", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Pesquisar cadastro" });
  await search.fill("00123");
  await search.press("Enter");
  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({ searchText: "00123", searchColumn: "erpCode" });
  await expect(page.getByText("Encontrado por Código ERP", { exact: true }).filter({ visible: true })).toBeVisible();

  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar cliente", exact: true }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("combobox", { name: "Buscar em" }).click();
  await page.getByRole("option", { name: "Código do cliente", exact: true }).click();
  const pickerSearch = picker.getByRole("textbox", { name: "Pesquisar cliente" });
  await pickerSearch.fill("3");
  await pickerSearch.press("Enter");
  await expect.poll(() => optionQueries.at(-1)).toMatchObject({ search: "3", searchColumn: "customerCode", page: 1 });
  await expect(picker.getByText("Encontrado por Código do cliente", { exact: true })).toBeVisible();
  await expect(picker.locator("mark")).toHaveText(["3"]);
});

test("telefonia aplica seleções múltiplas paginadas apenas após confirmar e aplicar", async ({
  page,
}) => {
  const { queries, optionQueries, errors } = await setupTelephony(page);
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar campanhas", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await dialog.getByRole("checkbox", { name: "Campanha 1", exact: true }).check();
  await dialog.getByRole("button", { name: "Go to page 2", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Campanha 21", exact: true }).check();
  await expect(dialog.getByText("2 de 100 selecionados", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await expect(dialog).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Selecionar campanhas", exact: true }),
  ).toBeFocused();
  expect(queries.at(-1)?.filters.campaignIds).toEqual([]);
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.campaignIds).toEqual([1, 21]);
  expect(optionQueries.some((query) => query.kind === "campaigns" && query.page === 2)).toBe(true);

  for (const [label, name, key] of [
    ["grupos de clientes", "Grupo", "groupIds"],
    ["segmentos", "Segmento", "segmentIds"],
    ["origens", "Origem", "originIds"],
    ["produtos", "Produto", "productIds"],
  ]) {
    await openFilters(page);
    await page.getByRole("button", { name: `Selecionar ${label}`, exact: true }).click();
    await dialog.getByRole("checkbox", { name: `${name} 1`, exact: true }).check();
    await dialog.getByRole("checkbox", { name: `${name} 2`, exact: true }).check();
    await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
    await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
    await expect
      .poll(() => queries.at(-1)?.filters[key])
      .toEqual(key === "productIds" ? ["1", "2"] : [1, 2]);
  }
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar campanhas", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Campanha 2", exact: true }).check();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Selecionar campanhas", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  expect(queries.at(-1)?.filters.campaignIds).toEqual([1, 21]);
  expect(errors).toEqual([]);
});

test("telefonia encadeia geografia multisseleção sem confundir cidades homônimas", async ({
  page,
}) => {
  const { queries, optionQueries } = await setupTelephony(page);
  await openFilters(page);
  await expect(
    page.getByRole("button", { name: "Selecionar cidades", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Selecionar estados", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "SP", exact: true }).check();
  await dialog.getByRole("checkbox", { name: "RJ", exact: true }).check();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Selecionar cidades", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Centro urbano / SP", exact: true }).check();
  await dialog.getByRole("checkbox", { name: "Centro urbano / RJ", exact: true }).check();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Selecionar bairros", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Centro / Centro urbano / SP", exact: true }).check();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect
    .poll(() => queries.at(-1)?.filters.cities)
    .toEqual(['["SP","Centro urbano"]', '["RJ","Centro urbano"]']);
  expect(optionQueries.find((query) => query.kind === "cities")?.states).toEqual(["SP", "RJ"]);
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar estados", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "SP", exact: true }).uncheck();
  await dialog.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.cities).toEqual(['["RJ","Centro urbano"]']);
  expect(queries.at(-1)?.filters.neighborhoods).toEqual([]);
});

test("telefonia envia dias completos, mês de referência e filtros de cliente", async ({ page }) => {
  const { queries } = await setupTelephony(page);
  await openFilters(page);
  await page.getByLabel("Data do agendamento: de", { exact: true }).fill("2026-09-25");
  await page.getByLabel("Data do agendamento: até", { exact: true }).fill("2026-09-25");
  await page.getByLabel("Previsão de recompra: de", { exact: true }).fill("2026-10-01");
  await page.getByLabel("Previsão de recompra: até", { exact: true }).fill("2026-10-31");
  await page.getByLabel(/Mês de referência/).fill("2026-09");
  await page.getByRole("checkbox", { name: "Nunca trabalhados", exact: true }).check();
  await page.getByRole("combobox", { name: /^Atividade no mês/ }).click();
  await page.getByRole("option", { name: "Menos de 2 ligações no mês", exact: true }).click();
  await page.getByRole("button", { name: "Selecionar operador do cliente", exact: true }).click();
  await page.getByRole("radio", { name: "Operador 2", exact: true }).check();
  await page.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByLabel("Última compra: de", { exact: true }).fill("2026-09-01");
  await page.getByLabel("Último contato (qualquer canal): até", { exact: true }).fill("2026-09-24");
  await page.getByRole("button", { name: "Selecionar cliente", exact: true }).click();
  await page.getByRole("radio", { name: "Cliente 1", exact: true }).check();
  await page.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.customerId).toBe(1);
  expect(queries.at(-1)?.filters).toMatchObject({
    customerOperatorId: 2,
    neverWorked: true,
    monthlyActivity: "calls_lt2",
    scheduledAt: { from: "2026-09-25T03:00:00.000Z", to: "2026-09-26T02:59:59.999Z" },
    referencePeriod: { from: "2026-09-01T03:00:00.000Z", to: "2026-10-01T02:59:59.999Z" },
    repurchaseAt: { from: "2026-10-01T03:00:00.000Z", to: "2026-11-01T02:59:59.999Z" },
    lastPurchaseAt: { from: "2026-09-01T03:00:00.000Z", to: null },
    lastContactAt: { from: null, to: "2026-09-25T02:59:59.999Z" },
  });
});

test("telefonia descarta resposta lenta e fecha detalhes ao trocar instância", async ({ page }) => {
  let release: (() => void) | undefined;
  const { queries, errors } = await setupTelephony(page, {
    search: async (route, query) => {
      if (query.filters.searchText !== "lenta") return false;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      await route
        .fulfill({
          json: {
            data: {
              items: [telephonyItem(99, "schedules", "Resposta telefonia antiga")],
              totalCount: 1,
              page: 1,
              pageSize: 20,
              summary: { customerCount: 1, overdueCount: 0 },
            },
          },
        })
        .catch(() => {});
      return true;
    },
  });
  await page.getByLabel("Pesquisar cadastro", { exact: true }).fill("lenta");
  await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.getByLabel("Pesquisar cadastro", { exact: true }).fill("recente");
  await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Ver cliente recente", exact: true }),
  ).toBeVisible();
  release?.();
  await expect(page.getByText("Resposta telefonia antiga", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver cliente recente", exact: true }).click();
  await expect(page.getByText("Cliente 1 · Somente leitura", { exact: true })).toBeVisible();
  await page.evaluate(() => window.monitorHarness.switchTenant("tenant-b"));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-b/monitor/telephony"));
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue("");
  await expect.poll(() => queries.at(-1)?.filters.searchText).toBe("");
  expect(errors).toEqual([]);
});

test("abre o Assistente apenas para a ficha de telefonia selecionada e no piloto autorizado", async ({ page }) => {
  await setupTelephony(page, {}, "?assistant-navigation");
  await page.getByRole("button", { name: "Ver cliente Cliente telefonia 2", exact: true }).click();
  let panel = page.getByRole("dialog", { name: "Detalhes do cliente" });
  await expect(panel.getByRole("link", { name: "Abrir no Assistente" })).toHaveCount(0);

  await page.goto("/tests/monitor/index.html?assistant-navigation&assistant-actions");
  await page.getByRole("button", { name: "Ver cliente Cliente telefonia 2", exact: true }).click();
  panel = page.getByRole("dialog", { name: "Detalhes do cliente" });
  const link = panel.getByRole("link", { name: "Abrir no Assistente" });
  await expect(link).toHaveAttribute("href", "/tenant-a/ai-supervisor?customerId=2");
  await link.click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("monitor-test:path")))
    .toBe("/tenant-a/ai-supervisor?customerId=2");
});

test("telefonia conserva erro, respeita Retry-After e recupera consulta", async ({ page }) => {
  let failed = false;
  const { queries } = await setupTelephony(page, {
    search: async (route) => {
      if (failed) return false;
      failed = true;
      await route.fulfill({
        status: 429,
        headers: { "Retry-After": "2" },
        json: { message: "Limite de consultas" },
      });
      return true;
    },
  });
  await expect(page.getByRole("alert")).toBeVisible();
  const count = queries.length;
  await page.evaluate(() => window.monitorHarness.emit());
  expect(queries).toHaveLength(count);
  await expect(page.getByRole("button", { name: /Tentar novamente/i })).toBeEnabled({
    timeout: 5000,
  });
  await page.getByRole("button", { name: /Tentar novamente/i }).click();
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
});

test("telefonia tem layout desktop e móvel sem overflow de página", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { errors } = await setupTelephony(page);
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/monitor-telephony-desktop.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.setViewportSize({ width: 1440, height: 800 });
  const pagination = await page
    .getByRole("navigation", { name: "Paginação da telefonia" })
    .boundingBox();
  expect(pagination!.y + pagination!.height).toBeLessThanOrEqual(800);
  const resultArea = await page
    .getByLabel("Resultados da telefonia", { exact: true })
    .boundingBox();
  // The shared navigation and compact summary leave a useful independently scrolling list.
  expect(resultArea!.height).toBeGreaterThan(300);
  await openFilters(page);
  const filterDialog = await page.getByRole("dialog").boundingBox();
  expect(filterDialog!.y + filterDialog!.height).toBeLessThanOrEqual(800);
  expect(filterDialog!.width).toBe(480);
  expect(filterDialog!.x + filterDialog!.width).toBe(1440);
  await expect(page.getByRole("button", { name: "Aplicar filtros", exact: true })).toBeInViewport();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.monitorHarness.dark());
  await expect(page.getByRole("table").locator("..")).toHaveCSS(
    "background-color",
    "rgb(35, 36, 41)",
  );
  await expect(page.locator("label").filter({ hasText: /^Pesquisar$/ })).toHaveCSS(
    "color",
    "rgb(178, 175, 189)",
  );
  await page.screenshot({ path: "test-results/monitor-telephony-dark.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar campanhas", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Campanha 1", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator(".MuiDrawer-paper")).toHaveCSS("transform", "none");
  await expect(
    page.getByRole("button", { name: "Confirmar seleção", exact: true }),
  ).toBeInViewport();
  await page.screenshot({ path: "test-results/monitor-telephony-mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(errors).toEqual([]);
});

test("telefonia separa modos e preserva rascunhos em memória sem gravar texto privado", async ({
  page,
}) => {
  const { queries } = await setupTelephony(page);
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await expect.poll(() => queries.at(-1)?.page).toBe(2);
  await page.getByLabel("Pesquisar cadastro", { exact: true }).fill("rascunho privado");
  await page.getByRole("button", { name: "Ligações", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.mode).toBe("calls");
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: "Sem agendamento", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.mode).toBe("unscheduled");
  await openFilters(page);
  await expect(page.getByLabel("Data do agendamento: de", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Data da ligação: de", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByRole("button", { name: "Agendamentos", exact: true }).click();
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue(
    "rascunho privado",
  );
  await expect.poll(() => queries.at(-1)?.page).toBe(2);
  expect(queries.at(-1)?.filters.searchText).toBe("");
  await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.searchText).toBe("rascunho privado");
  expect(queries.at(-1)?.page).toBe(1);
  const stored = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("monitor_telephony:"))
      .map((key) => localStorage.getItem(key))
      .join("\n"),
  );
  expect(stored).not.toContain("rascunho privado");
  await page.reload();
  await expect(page.getByRole("heading", { name: /Agenda telefônica/i })).toBeVisible();
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue("");
});

test("telefonia pausa eventos, atualiza manualmente e limpa listeners da aba inativa", async ({
  page,
}) => {
  const { queries, conversationQueries } = await setupTelephony(page);
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
  await page.clock.install();
  const listenerCount = await page.evaluate(() => window.monitorHarness.listeners());
  const initialConversations = conversationQueries();
  await page.getByRole("button", { name: "Pausar atualização automática", exact: true }).click();
  const pausedCount = queries.length;
  await page.evaluate(() => window.monitorHarness.emit());
  await page.clock.runFor(61_000);
  expect(queries).toHaveLength(pausedCount);
  expect(conversationQueries()).toBe(initialConversations);
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await page.clock.runFor(50);
  await expect.poll(() => queries.length).toBe(pausedCount + 1);
  await page.evaluate(() => window.monitorHarness.refreshToken());
  await page.clock.runFor(50);
  await expect.poll(() => queries.length).toBe(pausedCount + 2);
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(listenerCount);
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/conversations"));
  const inactiveCount = queries.length;
  await page.evaluate(() => window.monitorHarness.emit());
  await page.clock.runFor(61_000);
  expect(queries).toHaveLength(inactiveCount);
  await page.evaluate(() => window.monitorHarness.setRole("USER"));
  await expect(page.getByRole("alert")).toContainText("apenas para administradores");
  expect(await page.evaluate(() => window.monitorHarness.listeners())).toBe(0);
});

test("remover filtro aplicado não submete rascunho de outro campo", async ({ page }) => {
  const { queries } = await setupTelephony(page);
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar campanhas", exact: true }).click();
  await page.getByRole("checkbox", { name: "Campanha 1", exact: true }).check();
  await page.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.campaignIds).toEqual([1]);
  await page.getByLabel("Pesquisar cadastro", { exact: true }).fill("não aplicar ainda");
  await page.getByRole("button", { name: /Filtro aplicado Campanhas: 1/ }).press("Delete");
  await expect.poll(() => queries.at(-1)?.filters.campaignIds).toEqual([]);
  expect(queries.at(-1)?.filters.searchText).toBe("");
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue(
    "não aplicar ainda",
  );
});

test("Vencidos filtra agendas na API e preserva campanha e rascunho", async ({ page }) => {
  const { queries } = await setupTelephony(page, {
    search: async (route, query) => {
      if (query.filters.mode !== "schedules") return false;
      const overdue = query.filters.overdueOnly === true;
      const totalCount = overdue ? 2 : 35;
      const start = (query.page - 1) * query.pageSize;
      const items = Array.from(
        { length: Math.min(query.pageSize, totalCount - start) },
        (_, index) => telephonyItem(start + index + 1, "schedules"),
      );
      await route.fulfill({
        json: {
          data: {
            items,
            totalCount,
            page: query.page,
            pageSize: query.pageSize,
            summary: { customerCount: totalCount, overdueCount: 2 },
          },
        },
      });
      return true;
    },
  });
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar campanhas", exact: true }).click();
  await page.getByRole("checkbox", { name: "Campanha 1", exact: true }).check();
  await page.getByRole("button", { name: "Confirmar seleção" }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.campaignIds).toEqual([1]);
  await page.getByRole("button", { name: "Próxima página da telefonia" }).click();
  await expect.poll(() => queries.at(-1)?.page).toBe(2);

  const search = page.getByLabel("Pesquisar cadastro", { exact: true });
  await search.fill("rascunho");
  const overdue = page.getByRole("button", { name: "2 Vencidos", exact: true });
  const chip = page.getByRole("button", { name: /Filtro aplicado Vencidos/ });
  await expect(overdue).toHaveAttribute("aria-pressed", "false");
  await overdue.click();
  await expect.poll(() => queries.at(-1)).toMatchObject({
    page: 1,
    filters: { overdueOnly: true, campaignIds: [1], searchText: "" },
  });
  await expect(overdue).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toBeVisible();
  const results = page.getByRole("table", { name: /^Agendamentos pendentes/ });
  await expect(results.getByRole("row")).toHaveCount(3);
  await expect(search).toHaveValue("rascunho");

  await chip.press("Delete");
  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({
    overdueOnly: false, campaignIds: [1], searchText: "",
  });
  await expect(overdue).toHaveAttribute("aria-pressed", "false");
  await expect(chip).toHaveCount(0);
  await expect(search).toHaveValue("rascunho");

  await overdue.click();
  await expect.poll(() => queries.at(-1)?.filters.overdueOnly).toBe(true);
  await overdue.click();
  await expect.poll(() => queries.at(-1)?.filters.overdueOnly).toBe(false);
  await page.getByRole("button", { name: "Ligações", exact: true }).click();
  await expect(page.getByRole("button", { name: /Vencidos/ })).toHaveCount(0);
  await expect.poll(() => queries.at(-1)?.filters).toMatchObject({
    mode: "calls", overdueOnly: false,
  });
});

test("opções avançadas recuperam erro e preservam seleção durante nova pesquisa", async ({
  page,
}) => {
  let failed = false;
  const { queries } = await setupTelephony(page, {
    options: async (route) => {
      if (failed) return false;
      failed = true;
      await route.fulfill({ status: 503, json: { message: "Catálogo indisponível" } });
      return true;
    },
  });
  await openFilters(page);
  await page.getByRole("button", { name: "Selecionar produtos", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("Não foi possível carregar");
  await dialog.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Produto 1", exact: true }).check();
  await dialog.getByLabel("Pesquisar produtos", { exact: true }).fill("nenhum produto");
  await dialog.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(
    dialog.getByText("Nenhuma opção encontrada para esta pesquisa.", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("1 de 100 selecionado", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirmar seleção", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.productIds).toEqual(["1"]);
});

test("telefonia oculta suspende consultas e preserva pedido manual para o retorno", async ({
  page,
}) => {
  const { queries } = await setupTelephony(page);
  await expect(
    page.getByRole("button", { name: "Ver cliente Cliente telefonia 1", exact: true }),
  ).toBeVisible();
  await page.clock.install();
  await page.getByRole("button", { name: "Pausar atualização automática", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    window.monitorHarness.emit();
  });
  const count = queries.length;
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await page.clock.runFor(61_000);
  expect(queries).toHaveLength(count);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(50);
  await expect.poll(() => queries.length).toBe(count + 1);
});

test("ligação sem início conhecido mostra finalização sem inventar duração", async ({ page }) => {
  await setupTelephony(page, {
    search: async (route, query) => {
      if (query.filters.mode !== "calls") return false;
      const item = telephonyItem(77, "calls");
      await route.fulfill({
        json: {
          data: {
            items: [{ ...item, call: { ...item.call, startedAt: null, durationSeconds: null } }],
            totalCount: 1,
            page: 1,
            pageSize: 20,
            summary: { customerCount: 1, overdueCount: null },
          },
        },
      });
      return true;
    },
  });
  await page.getByRole("button", { name: "Ligações", exact: true }).click();
  const table = page.getByRole("table");
  await expect(
    table.getByText("Data de finalização; início não informado.", { exact: true }),
  ).toBeVisible();
  await expect(table.getByText(/Duração não informada/)).toBeVisible();
  await expect(table.getByText("0 min 0 s", { exact: true })).toHaveCount(0);
});

test("telefonia alterna entre cartões e lista compacta e lembra a escolha", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupTelephony(page);
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "Exibir cartões", exact: true }).click();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "Agendamentos", exact: true }).getByRole("listitem"),
  ).toHaveCount(20);
  await page.getByRole("button", { name: "Ligações", exact: true }).click();
  await expect(page.getByRole("list", { name: "Ligações", exact: true })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Exibir cartões", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByRole("button", { name: "Exibir lista compacta", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("chips limitados a três abrem todos os filtros e mantêm o rascunho ao cancelar", async ({
  page,
}) => {
  const { queries, errors } = await setupTelephony(page);
  await openFilters(page);
  for (const [label, option] of [
    ["campanhas", "Campanha 1"],
    ["grupos de clientes", "Grupo 1"],
    ["origens", "Origem 1"],
  ]) {
    await page.getByRole("button", { name: `Selecionar ${label}`, exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.getByRole("checkbox", { name: option, exact: true }).check();
    await page.getByRole("button", { name: "Confirmar seleção", exact: true }).click();
  }
  await page.getByRole("checkbox", { name: "Nunca trabalhados", exact: true }).check();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.filters.neverWorked).toBe(true);
  const chips = page.getByLabel("Filtros aplicados", { exact: true });
  await expect(chips.getByRole("button", { name: /^Filtro aplicado/ })).toHaveCount(3);
  await expect(chips.getByRole("button", { name: "+1 filtros", exact: true })).toBeVisible();
  await page
    .getByLabel("Pesquisar cadastro", { exact: true })
    .fill("rascunho preservado");
  await chips.getByRole("button", { name: "+1 filtros", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("checkbox", { name: "Nunca trabalhados", exact: true }),
  ).toBeChecked();
  await page.getByRole("checkbox", { name: "Nunca trabalhados", exact: true }).uncheck();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByLabel("Pesquisar cadastro", { exact: true })).toHaveValue(
    "rascunho preservado",
  );
  expect(queries.at(-1)?.filters.neverWorked).toBe(true);
  expect(queries.at(-1)?.filters.searchText).toBe("");
  await chips.getByRole("button", { name: /^Filtro aplicado Campanhas: 1/ }).press("Delete");
  await expect.poll(() => queries.at(-1)?.filters.campaignIds).toEqual([]);
  expect(queries.at(-1)?.filters.searchText).toBe("");
  await expect(
    chips.getByRole("button", { name: /^Filtro aplicado Nunca trabalhados/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});


test("disabled telephony monitoring ignores a restored tab and performs no telephony reads", async ({ page }) => {
  let reads = 0;
  await page.addInitScript(() => localStorage.setItem("monitor_tab:v1:tenant-a:1", "telephony"));
  await page.route("**/api/customers/monitor/telephony/**", route => { reads++; return route.fulfill({ json: { data: {} } }); });
  await page.route("**/api/whatsapp/monitor/**", route => route.fulfill({ json: { data: { items: [], totalCount: 0, page: 1, pageSize: 20 } } }));
  await page.goto("/tests/monitor/index.html?telephony-off=1");
  await expect(page.getByRole("heading", { name: "Monitoria de conversas" })).toBeVisible();
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/telephony"));
  await expect(page.getByRole("alert")).toContainText("indisponível");
  expect(reads).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("monitor_tab:v1:tenant-a:1"))).toBe("conversations");
});


test("homolog without rollout flags retains telephony monitoring", async ({ page }) => {
  await page.goto("/tests/monitor/index.html?homolog-no-flags=1");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/monitor/telephony"));
  await expect(page.getByRole("heading", { name: /Agenda telefônica/i })).toBeVisible();
});
