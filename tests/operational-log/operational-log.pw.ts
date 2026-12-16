import { expect, test, type Page } from "@playwright/test";

const event = {
  CODIGOLOG: 104,
  CODIGO_PK: 88,
  CLIENTE_CODIGO: 88,
  CLIENTE_NOME: "Oficina Azul",
  TABELA: "CLIENTES",
  OPERACAO: "UPDATE",
  DATA_HORA: "2026-11-25 23:41:08",
  OPERADOR: 7,
  OPERADOR_NOME: "Davi Torres",
  LOGIN: "davi",
};
const older = {
  ...event,
  CODIGOLOG: 103,
  CODIGO_PK: 35,
  CLIENTE_CODIGO: 35,
  CLIENTE_NOME: null,
  OPERACAO: "DELETE",
  DATA_HORA: "2026-11-25 08:15:00",
};
const note = "Instruções de entrega:\nEntrada lateral, interfone 12. ".repeat(13);
const harness = "/tests/operational-log/index.html";
const listPath = "/api/operational-log";
const detailButton = (page: Page) => page.getByRole("button", { name: /detalhes.*104/i });

async function mockDirectory(page: Page) {
  await page.route("**/api/customers/operators", (route) =>
    route.fulfill({ json: { data: [{ CODIGO: 7, NOME: "Davi Torres" }] } }),
  );
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => console.error(error.message));
  await page.clock.setFixedTime(new Date("2026-11-26T01:30:00Z"));
  await mockDirectory(page);
});

test("abre nos sete dias de São Paulo, compara valores e pagina sem perder o evento", async ({ page }) => {
  const reads: URLSearchParams[] = [];
  const detailReads: URLSearchParams[] = [];
  await page.route("**/api/operational-log**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/details")) {
      detailReads.push(searchParams);
      const after = searchParams.has("after");
      return route.fulfill({ json: after
        ? { data: [{ CODIGO: 3, CAMPO: "OBSERVACAO", OLD_VALOR: "Bairro antigo", NEW_VALOR: note }], next: null }
        : {
          data: [
            { CODIGO: 1, CAMPO: "RAZAO", OLD_VALOR: "Oficina da Vila", NEW_VALOR: "Oficina Azul" },
            { CODIGO: 2, CAMPO: "EMAIL", OLD_VALOR: null, NEW_VALOR: "" },
          ],
          next: 2,
        } });
    }
    reads.push(searchParams);
    const after = searchParams.has("afterId");
    return route.fulfill({ json: after
      ? { data: [older], next: null }
      : { data: [event], next: { at: event.DATA_HORA, id: event.CODIGOLOG } } });
  });
  await page.goto(harness);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/alterações/i);
  await expect(page.getByRole("tab", { name: "Clientes" })).toHaveAttribute("aria-selected", "true");
  const table = page.getByRole("table");
  await expect(table.getByText("Oficina Azul", { exact: true })).toBeVisible();
  await expect(table.getByText(/23:41/)).toBeVisible();
  expect(Object.fromEntries(reads[0])).toMatchObject({
    view: "timeline", mode: "customer", from: "2026-11-19", to: "2026-11-25",
  });
  expect(reads[0].has("customerId")).toBe(false);

  const opener = detailButton(page);
  await opener.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: /detalhes da alteração/i });
  await expect(panel.getByText("Oficina da Vila", { exact: true })).toBeVisible();
  await expect(panel.getByText("Sem valor", { exact: true })).toBeVisible();
  await expect(panel.getByText("Vazio", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: /carregar mais valores/i }).click();
  await expect(panel.getByText("Bairro antigo", { exact: true })).toBeVisible();
  expect(Object.fromEntries(detailReads[1])).toMatchObject({ view: "timeline", after: "2" });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(opener).toBeFocused();

  await page.getByRole("button", { name: /carregar mais registros/i }).click();
  await expect(table.getByText(/cliente #35/i)).toBeVisible();
  await expect(table.getByText("Oficina Azul", { exact: true })).toBeVisible();
  await expect(table.getByText("25/11/2026", { exact: true })).toHaveCount(1);
  expect(Object.fromEntries(reads[1])).toMatchObject({
    from: "2026-11-19", to: "2026-11-25", afterId: "104", afterAt: event.DATA_HORA,
  });
});

test("aplica filtros juntos, abre campanhas e descarta a consulta do tenant anterior", async ({ page }) => {
  const reads: { tenant: string; params: URLSearchParams }[] = [];
  let releaseOldRequest = () => {};
  const oldRequest = new Promise<void>((resolve) => { releaseOldRequest = resolve; });
  await page.route("**/api/operational-log**", async (route) => {
    const tenant = route.request().headers()["x-crm-instance"];
    const params = new URL(route.request().url()).searchParams;
    reads.push({ tenant, params });
    if (tenant === "tenant-a" && params.get("mode") === "campaign") await oldRequest;
    return route.fulfill({ json: tenant === "tenant-b"
      ? { data: [{ ...event, CLIENTE_NOME: "Mercado Novo" }], next: null }
      : { data: [{ ...event, CLIENTE_NOME: "Oficina Azul" }], next: null } }).catch(() => {});
  });

  try {
    await page.goto(harness + "?switch");
    await expect(page.getByRole("table").getByText("Oficina Azul")).toBeVisible();
    await page.getByRole("button", { name: /^filtros/i }).click();
    const filters = page.getByRole("dialog");
    await filters.getByLabel("Código do cliente").fill("35");
    await filters.getByLabel("Operador", { exact: true }).fill("Davi");
    await page.getByRole("option", { name: /Davi Torres/ }).click();
    await filters.getByLabel("Operação", { exact: true }).click();
    await page.getByRole("option", { name: /alteração/i }).click();
    await filters.getByLabel("Origem", { exact: true }).click();
    await page.getByRole("option", { name: /cadastro de cliente/i }).click();
    await filters.getByRole("button", { name: /aplicar filtros/i }).click();
    await expect.poll(() => reads.length).toBe(2);
    expect(Object.fromEntries(reads[1].params)).toMatchObject({
      customerId: "35", operatorId: "7", operation: "UPDATE", source: "CLIENTES",
    });
    await page.getByRole("tab", { name: "Campanhas" }).click();
    await expect.poll(() => reads.length).toBe(3);
    expect(reads[2].params.get("mode")).toBe("campaign");
    expect(reads[2].params.has("customerId")).toBe(false);

    await page.getByRole("button", { name: "Trocar empresa de teste" }).click();
    const table = page.getByRole("table");
    await expect(table.getByText("Mercado Novo")).toBeVisible();
    releaseOldRequest();
    await expect(table.getByText("Oficina Azul")).toHaveCount(0);
    expect(reads.at(-1)?.tenant).toBe("tenant-b");
  } finally {
    releaseOldRequest();
  }
});

test("no celular usa tema escuro, compara em tela cheia e não estoura a largura", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.route("**/api/operational-log**", async (route) => {
    const details = new URL(route.request().url()).pathname.endsWith("/details");
    return route.fulfill({ json: {
      data: details ? [{ CODIGO: 1, CAMPO: "OBSERVACAO", OLD_VALOR: note, NEW_VALOR: "x".repeat(400) }] : [event],
      next: null,
    } });
  });
  await page.goto(harness + "?dark");
  await expect(page.locator("[data-ui-theme]")).toHaveAttribute("data-ui-theme", "dark");
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(detailButton(page)).toHaveCount(1);
  await detailButton(page).click();
  const panel = page.getByRole("dialog", { name: /detalhes da alteração/i });
  await expect(panel.getByText("x".repeat(400), { exact: true })).toBeVisible();
  const sizing = await panel.evaluate((element) => ({
    width: Math.round(element.getBoundingClientRect().width),
    scrollWidth: document.documentElement.scrollWidth,
    bodyWidth: element.clientWidth,
    bodyScrollWidth: element.scrollWidth,
  }));
  expect(sizing).toMatchObject({ width: 390, scrollWidth: 390 });
  expect(sizing.bodyScrollWidth).toBeLessThanOrEqual(sizing.bodyWidth + 1);
});

test("busca em um campo e aplica tanto cadastros encontrados quanto códigos históricos", async ({ page }) => {
  const searches: URLSearchParams[] = [];
  const timeline: URLSearchParams[] = [];
  await page.setViewportSize({ width: 390, height: 780 });

  await page.route((url) => url.pathname === "/api/customers", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    searches.push(query);
    const match = query.get("FANTASIA") === "Azul"
      || query.get("CPF_CNPJ") === "12345678901";
    return route.fulfill({ json: { data: match
      ? [{ CODIGO: 88, RAZAO: "Oficina Azul", FANTASIA: "Azul", COD_ERP: "OF88" }]
      : [] } });
  });

  await page.route("**/api/operational-log**", (route) => {
    timeline.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { data: [event], next: null } });
  });

  await page.goto(harness);
  const search = page.getByRole("combobox", { name: "Buscar cliente", exact: true });
  await expect(search).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(1);
  expect(searches).toHaveLength(0);

  await search.fill("Azul");
  await expect(page.getByRole("option", { name: /Oficina Azul.*Código 88/ })).toBeVisible();
  expect(searches.map((query) => Object.fromEntries(query))).toEqual(expect.arrayContaining([
    expect.objectContaining({ RAZAO: "Azul" }),
    expect.objectContaining({ FANTASIA: "Azul" }),
    expect.objectContaining({ COD_ERP: "Azul" }),
  ]));
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(search).toHaveValue("Oficina Azul");
  await expect.poll(() => timeline.at(-1)?.get("customerId")).toBe("88");

  await page.getByRole("button", { name: "Limpar cliente" }).click();
  await expect.poll(() => timeline.at(-1)?.has("customerId")).toBe(false);
  await search.fill("123.456.789-01");
  await expect(page.getByRole("option", { name: /Oficina Azul/ })).toBeVisible();
  expect(searches.at(-1)?.get("CPF_CNPJ")).toBe("12345678901");

  await search.fill("#35");
  await page.getByRole("option", { name: /cliente #35.*consultar histórico/i }).click();
  await expect(search).toHaveValue("Cliente #35");
  await expect.poll(() => timeline.at(-1)?.get("customerId")).toBe("35");
});

test("perfil sem acesso não carrega o histórico", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/operational-log**", (route) => {
    reads++;
    return route.fulfill({ status: 403 });
  });
  await page.goto(harness + "?operator");
  await expect(page.getByText(/acesso não autorizado/i)).toBeVisible();
  expect(reads).toBe(0);
});


test("exporta todas as páginas e valores filtrados em CSV", async ({ page }) => {
  await page.route("**/api/operational-log**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/details")) {
      const second = searchParams.has("after");
      return route.fulfill({ json: second
        ? { data: [{ CODIGO: 2, CAMPO: "EMAIL", OLD_VALOR: null, NEW_VALOR: "+formula" }], next: null }
        : { data: [{ CODIGO: 1, CAMPO: "RAZAO", OLD_VALOR: "Anterior", NEW_VALOR: "Novo; nome" }], next: 1 } });
    }
    return route.fulfill({ json: searchParams.has("afterId")
      ? { data: [older], next: null }
      : { data: [event], next: { at: event.DATA_HORA, id: event.CODIGOLOG } } });
  });
  await page.goto(harness);
  await expect(page.getByRole("table").getByText("Oficina Azul", { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain('"Novo; nome"');
  expect(csv).toContain('"Sem valor"');
  expect(csv).toContain("'+formula");
  expect(csv).toContain('"103"');
});
