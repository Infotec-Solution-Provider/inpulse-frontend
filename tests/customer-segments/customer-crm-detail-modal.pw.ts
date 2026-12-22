import { expect, test, type Page } from "@playwright/test";

test("protege os campos preenchidos sem bloquear a digitação em dados vazios", async ({ page }) => {
  await page.goto("/tests/customer-segments/index.html?modal&empty-only");
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).not.toBeEditable();
  await expect(page.getByRole("textbox", { name: "RG / Inscrição estadual", exact: true })).toBeEditable();
  await page.getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  const email = page.getByRole("textbox", { name: "Email", exact: true });
  await email.fill("contato@exemplo.test");
  await expect(email).toBeEditable();
  await expect(page.getByLabel("Funcionários")).not.toBeEditable();
});

async function openOrigin(page: Page) {
  await page.getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toBeVisible();
}

async function chooseSegment(page: Page, label: string) {
  await page.getByRole("combobox", { name: "Segmento", exact: true }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

async function unknownAssignment(page: Page) {
  await page.evaluate(() => {
    window.segmentTest.assignmentError = "CUSTOMER_SEGMENT_WRITE_UNKNOWN";
  });
  await chooseSegment(page, "Varejo");
  await page.getByRole("button", { name: "Salvar segmento", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recarregar cliente", exact: true })).toBeVisible();
}

test("real customer modal preserves the reload gate across tab unmounts", async ({ page }) => {
  await page.goto("/tests/customer-segments/index.html?modal");
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue(
    "Cliente 40",
  );
  await openOrigin(page);
  await unknownAssignment(page);
  await page.getByRole("tab", { name: "Cliente", exact: true }).click();
  await openOrigin(page);
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Salvar segmento", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Recarregar cliente", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.segmentTest.assignments.length)).toBe(1);
  expect(await page.evaluate(() => window.segmentTest.detailReads.length)).toBe(1);
  await page.evaluate(() => {
    window.segmentTest.assignmentError = null;
    window.segmentTest.details[40].customer.SEGMENTO = 3;
    window.segmentTest.details[40].segment = { code: 3, name: "Varejo" };
  });
  await page.getByRole("button", { name: "Recarregar cliente", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toHaveValue(
    "Varejo",
  );
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => window.segmentTest.detailReads.length)).toBe(2);
});

test("real customer modal ignores a delayed response for a previous customer", async ({ page }) => {
  await page.goto("/tests/customer-segments/index.html?modal&late-40");
  await expect
    .poll(() => page.evaluate(() => window.segmentTest.detailReads.map((read) => read.id)))
    .toContain(40);
  await page.getByRole("button", { name: "Abrir cliente 41", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue(
    "Cliente 41",
  );
  await expect
    .poll(() => page.evaluate(() => window.segmentTest.detailReadsCompleted.map((read) => read.id)))
    .toContain(40);
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue(
    "Cliente 41",
  );
  await openOrigin(page);
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toHaveValue(
    "Varejo",
  );
  await chooseSegment(page, "Atacado");
  await page.getByRole("button", { name: "Salvar segmento", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.segmentTest.assignments))
    .toEqual([{ id: 41, data: { SEGMENTO: 1, expected: { SEGMENTO: 3 } } }]);
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toHaveValue(
    "Atacado",
  );
});

test("real customer modal reloads only the segment without erasing other drafts", async ({
  page,
}) => {
  await page.goto("/tests/customer-segments/index.html?modal");
  await page.getByRole("textbox", { name: "Razão Social", exact: true }).fill("Razão em rascunho");
  await openOrigin(page);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("rascunho@example.test");
  await unknownAssignment(page);
  await page.evaluate(() => {
    window.segmentTest.details[40].customer.RAZAO = "Razão nova no servidor";
    window.segmentTest.details[40].customer.EMAIL = "servidor@example.test";
    window.segmentTest.details[40].customer.SEGMENTO = 3;
    window.segmentTest.details[40].segment = { code: 3, name: "Varejo" };
  });
  await page.getByRole("button", { name: "Recarregar cliente", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toHaveValue(
    "Varejo",
  );
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toHaveValue(
    "rascunho@example.test",
  );
  await page.getByRole("tab", { name: "Cliente", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue(
    "Razão em rascunho",
  );
});

test("real customer modal requires a completed authoritative read after token refresh", async ({
  page,
}) => {
  await page.goto("/tests/customer-segments/index.html?modal");
  await openOrigin(page);
  await unknownAssignment(page);
  await page.evaluate(() => {
    window.segmentTest.detailDelays[40] = 1000;
  });
  await page.getByRole("button", { name: "Atualizar token", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.segmentTest.detailReads.at(-1)?.token))
    .toBe("local-test-refreshed-1");
  await expect(page.getByRole("button", { name: "Salvar segmento", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.segmentTest.assignments.length)).toBe(1);
  await expect
    .poll(() => page.evaluate(() => window.segmentTest.detailReadsCompleted.at(-1)?.token))
    .toBe("local-test-refreshed-1");
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toHaveValue(
    "Atacado",
  );
  await expect(page.getByRole("combobox", { name: "Segmento", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => window.segmentTest.assignments.length)).toBe(1);
});


for (const [name, width, height, mode] of [["desktop", 1280, 900, ""], ["mobile-dark", 390, 844, "&dark"]] as const) {
  test(`renders the customer ficha layout on ${name}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/tests/customer-segments/index.html?modal&registration-disabled${mode}`);
    const ficha = page.getByRole("dialog", { name: "Cliente 40", exact: true });
    await expect(ficha.getByRole("heading", { name: "Cliente 40", exact: true })).toBeVisible();
    await expect(ficha.getByRole("button", { name: "Fechar ficha do cliente" })).toBeVisible();
    await ficha.getByRole("tab", { name: "Origem e classificação" }).click();
    await expect(ficha.getByRole("textbox", { name: "Origem", exact: true })).toHaveValue("Nenhum");
    await ficha.getByRole("tab", { name: "Telefones", exact: true }).click();
    const bounds = await ficha.boundingBox();
    expect(bounds?.width).toBeLessThanOrEqual(width);
    await ficha.getByRole("button", { name: "Adicionar telefone" }).click();
    await expect(ficha.getByRole("textbox", { name: "DDD do telefone 1" })).toBeFocused();
    await expect(ficha.getByRole("textbox", { name: "Telefone 1", exact: true })).toBeVisible();
    await ficha.screenshot({
      path: testInfo.outputPath(`ficha-${name}.png`),
      animations: "disabled",
      style: 'div:has(> [data-testid="modal-context"]) { visibility: hidden; }',
    });
  });
}

for (const [name, viewport, mode] of [
  ["desktop legado", { width: 1280, height: 900 }, "&legacy"],
  ["mobile escuro", { width: 390, height: 844 }, "&dark"],
] as const) {
  test(`consulta alterações pelas ações da ficha sem sair do cadastro no ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.setFixedTime(new Date("2026-12-04T15:00:00Z"));

    const reads: URLSearchParams[] = [];
    const scopedHeaders: Record<string, string>[] = [];
    const event = {
      CODIGOLOG: 74, TABELA: "CLIENTES", OPERACAO: "UPDATE", DATA_HORA: "2026-12-02 09:21:00",
      LOGIN: "ana", CODIGO_PK: 40, CLIENTE_CODIGO: 40, CLIENTE_NOME: "Cliente 40", OPERADOR: 13, OPERADOR_NOME: "Ana",
    };
    await page.route("**/api/customers/operators", (route) => route.fulfill({ json: { data: [] } }));
    await page.route("**/api/operational-log**", (route) => {
      const { pathname, searchParams } = new URL(route.request().url());
      scopedHeaders.push(route.request().headers());
      if (pathname === "/api/operational-log/74/details") {
        return route.fulfill({ json: { data: [{ CODIGO: 1, CAMPO: "RAZAO", OLD_VALOR: "Nome antigo", NEW_VALOR: "Nome gravado" }], next: null } });
      }
      reads.push(searchParams);
      const after = searchParams.has("afterId");
      return route.fulfill({ json: after
        ? { data: [{ ...event, CODIGOLOG: 73 }], next: null }
        : { data: [event], next: { at: event.DATA_HORA, id: event.CODIGOLOG } } });
    });

    await page.goto(`/tests/customer-segments/index.html?modal&nested${mode}`);
    await page.getByRole("button", { name: "Abrir ficha do cliente" }).click();
    const ficha = page.getByRole("dialog", { name: "Cliente 40", exact: true });
    const actions = ficha.getByRole("group", { name: "Ações da ficha do cliente" });
    const trigger = actions.getByRole("button", { name: "Ver registro de alterações", exact: true });
    await expect(ficha.locator("header").getByRole("button", { name: "Ver registro de alterações" })).toHaveCount(0);
    await expect(trigger).toBeVisible();
    const draft = ficha.getByRole("textbox", { name: "Razão Social", exact: true });
    await draft.fill("Nome em rascunho");
    expect(reads).toHaveLength(0);
    await trigger.click();

    const history = page.getByRole("dialog", { name: "Registro de alterações", exact: true });
    await expect(history.getByText("Cliente 40 · Cliente #40")).toBeVisible();
    const details = history.getByRole("button", { name: "Ver detalhes do evento #74" });
    await expect(details).toBeVisible();
    expect(Object.fromEntries(reads[0])).toMatchObject({
      view: "timeline", mode: "customer", customerId: "40", source: "CLIENTES", from: "2026-11-05", to: "2026-12-04",
    });
    expect(scopedHeaders[0]).toMatchObject({ authorization: "Bearer local-test-only", "x-crm-instance": "local-fixture" });

    await details.click();
    const values = page.getByRole("dialog", { name: "Detalhes da alteração" });
    await expect(values.getByText("Nome antigo")).toBeVisible();
    await expect(values.getByText("Nome gravado")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(values).toHaveCount(0);
    await expect(details).toBeFocused();

    await history.getByRole("button", { name: "Carregar mais registros" }).click();
    await expect(history.getByRole("button", { name: "Ver detalhes do evento #73" })).toBeVisible();
    expect(Object.fromEntries(reads[1])).toMatchObject({ customerId: "40", source: "CLIENTES", afterId: "74" });

    await history.getByRole("button", { name: "Período" }).click();
    const filters = page.getByRole("dialog", { name: "Filtros do histórico" });
    await expect(filters.getByLabel("Código do cliente")).toHaveCount(0);
    await expect(filters.getByLabel("Origem", { exact: true })).toHaveCount(0);
    await filters.getByLabel("De", { exact: true }).fill("2026-10-01");
    await filters.getByLabel("Até", { exact: true }).fill("2026-10-31");
    await filters.getByRole("button", { name: "Aplicar filtros" }).click();
    await expect.poll(() => Object.fromEntries(reads.at(-1) ?? [])).toMatchObject({
      customerId: "40", source: "CLIENTES", from: "2026-10-01", to: "2026-10-31",
    });
    await expect(filters).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(history).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(draft).toHaveValue("Nome em rascunho");
    await page.keyboard.press("Escape");
    await expect(ficha).toHaveCount(0);
  });
}

test("a ficha de operador mantém o registro de alterações restrito à administração", async ({ page }) => {
  await page.goto("/tests/customer-segments/index.html?modal&operator&administration");
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue("Cliente 40");
  await expect(page.getByRole("group", { name: "Ações da ficha do cliente" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ver registro de alterações" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Revisar desfidelização" })).toHaveCount(0);
});

test("a ficha administrativa abre a revisão para o cliente exibido quando o módulo está habilitado", async ({ page }) => {
  await page.goto("/tests/customer-segments/index.html?modal");
  await expect(page.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue("Cliente 40");
  await expect(page.getByRole("link", { name: "Revisar desfidelização" })).toHaveCount(0);

  await page.goto("/tests/customer-segments/index.html?modal&administration");
  await expect(page.getByRole("link", { name: "Revisar desfidelização" })).toHaveAttribute(
    "href",
    "/local-fixture/crm-administration?desfidelizar=40",
  );
});
