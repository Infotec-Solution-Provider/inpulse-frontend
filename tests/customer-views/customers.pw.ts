import { expect, test, type Page } from "@playwright/test";
import { mockCustomerDetail } from "./customer-detail-fixture";

const optionalLabels = [
  "Grupo", "Segmento", "Origem", "Mídia", "Unidade", "Campanha vinculada", "Responsável pelo cliente",
];

async function mockCustomers(page: Page, includeSystem = false) {
  const requests: URLSearchParams[] = [];
  await page.route("**/api/customers?**", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    requests.push(query);
    const columns = (query.get("columns") ?? "").split(",");
    await route.fulfill({ json: {
      data: [{
        CODIGO: 57, RAZAO: "Loja Exemplo", ATIVO: "SIM", CIDADE: "Porto Alegre",
        COD_ERP: "ERP57", PESSOA: "JUR", FANTASIA: "Loja", CPF_CNPJ: null, IE_RG: null, ESTADO: "RS",
        ...(columns.includes("GRUPO_NOME") && { GRUPO_NOME: "Varejo" }),
        ...(columns.includes("SEGMENTO_NOME") && { SEGMENTO_NOME: null }),
      }, ...(includeSystem ? [{ CODIGO: -1, RAZAO: "Cliente padrão" }] : [])],
      page: { totalRows: 23, current: Number(query.get("page")) },
    } });
  });
  return requests;
}

test("an operator loads only applied columns and keeps the current page and session selection", async ({ page }) => {
  const requests = await mockCustomers(page);
  await mockCustomerDetail(page);
  await page.goto("/tests/customer-views/index.html?customers=operator");
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: /^Loja Exemplo/ })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Cliente", "Situação", "Cidade", "Código ERP", "Ações"]);
  expect(requests.at(-1)?.get("columns")?.split(",")).toEqual(["ATIVO", "CIDADE", "COD_ERP", "RAZAO"]);
  await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
  await expect(table.getByRole("button", { name: /^Ver registro de alterações/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Go to next page" }).click();
  await expect.poll(() => requests.at(-1)?.get("page")).toBe("2");
  const countBeforeApplying = requests.length;
  await page.getByRole("button", { name: "Colunas", exact: true }).click();
  const columns = page.getByRole("dialog", { name: "Colunas" });
  for (const name of optionalLabels) {
    await expect(columns.getByRole("checkbox", { name, exact: true })).not.toBeChecked();
  }
  await columns.getByRole("checkbox", { name: "Grupo", exact: true }).check();
  await columns.getByRole("checkbox", { name: "Segmento", exact: true }).check();
  expect(requests).toHaveLength(countBeforeApplying);
  await columns.getByRole("button", { name: "Aplicar" }).click();
  await expect(table.getByRole("cell", { name: "Varejo" })).toBeVisible();
  await expect(table.getByRole("cell", { name: "Nenhum" })).toBeVisible();
  expect(requests.at(-1)?.get("page")).toBe("2");
  expect(requests.at(-1)?.get("columns")).toBe("ATIVO,CIDADE,COD_ERP,GRUPO_NOME,RAZAO,SEGMENTO_NOME");
  await page.getByRole("button", { name: "Ver ficha de Loja Exemplo" }).click();
  await expect(page.getByRole("dialog", { name: "Loja Exemplo", exact: true })).toBeVisible();

  await page.reload();
  await expect(table.getByRole("cell", { name: "Varejo" })).toBeVisible();
  await page.getByRole("button", { name: "Colunas", exact: true }).click();
  await columns.getByRole("checkbox", { name: "Grupo", exact: true }).uncheck();
  await columns.getByRole("button", { name: "Aplicar" }).click();
  await expect.poll(() => requests.at(-1)?.get("columns")).toBe("ATIVO,CIDADE,COD_ERP,RAZAO,SEGMENTO_NOME");
  await expect(table.getByRole("columnheader", { name: "Grupo" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver contatos de Loja Exemplo" }).click();
  await expect(page.getByRole("heading", { name: 'Contatos de "Loja Exemplo"' })).toBeVisible();
});

test("an authorized layout restores the chosen order and loads the preset's optional columns", async ({ page }) => {
  const requests = await mockCustomers(page);
  await page.route("**/api/reports/customer-views/presets", (route) => route.fulfill({ json: { data: [{
    id: "segment", view: "customers", name: "Segmentação", filters: {},
    columns: ["SEGMENTO_NOME", "RAZAO", "GRUPO_NOME"],
    sort: { field: "RAZAO", direction: "desc" },
  }] } }));
  await page.goto("/tests/customer-views/index.html?customers=pilot");
  await expect(page.getByRole("columnheader")).toHaveText(["Cliente", "Código", "Situação", "Cidade", "Código ERP", "Ações"]);
  await page.getByRole("button", { name: "Filtro rápido", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Segmentação" }).click();
  await expect(page.getByRole("columnheader")).toHaveText(["Segmento", "Cliente", "Grupo", "Ações"]);
  await expect(page.getByRole("cell", { name: "Varejo" })).toBeVisible();
  expect(requests.at(-1)?.get("columns")).toBe("GRUPO_NOME,RAZAO,SEGMENTO_NOME");
  expect(requests.at(-1)?.get("sortBy")).toBe("RAZAO");
  expect(requests.at(-1)?.get("sortDirection")).toBe("desc");
  await expect(page.getByRole("button", { name: "Exportar", exact: true })).toBeEnabled();
});

test("consulta o registro nas ações da linha do cliente", async ({ page }) => {
  await mockCustomers(page);
  const reads: URLSearchParams[] = [];
  await page.route("**/api/operational-log?**", (route) => {
    reads.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { data: [], next: null } });
  });
  await page.goto("/tests/customer-views/index.html?customers=pilot");
  const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: /^Loja Exemplo/ }) });
  const historyAction = row.getByRole("button", { name: /^Ver registro de alterações/ });
  await expect(historyAction).toBeVisible();
  expect(reads).toHaveLength(0);
  await historyAction.click();
  const history = page.getByRole("dialog", { name: "Registro de alterações", exact: true });
  await expect(history.getByText("Nenhuma alteração encontrada")).toBeVisible();
  expect(Object.fromEntries(reads[0])).toMatchObject({ customerId: "57", source: "CLIENTES" });
  await history.getByRole("button", { name: "Fechar registro de alterações" }).click();
  await expect(historyAction).toBeFocused();
});

test("consulta o registro do cliente ao editar na ficha", async ({ page }) => {
  await mockCustomers(page);
  await mockCustomerDetail(page);
  const reads: URLSearchParams[] = [];
  await page.route("**/api/operational-log?**", (route) => {
    reads.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { data: [], next: null } });
  });
  await page.goto("/tests/customer-views/index.html?customers=pilot");
  await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
  const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
  await ficha.getByRole("button", { name: "Ver registro de alterações", exact: true }).click();
  const history = page.getByRole("dialog", { name: "Registro de alterações", exact: true });
  await expect(history.getByText("Nenhuma alteração encontrada")).toBeVisible();
  expect(Object.fromEntries(reads[0])).toMatchObject({ customerId: "57", source: "CLIENTES" });
  await history.getByRole("button", { name: "Fechar registro de alterações" }).click();
  await expect(ficha).toBeVisible();
});

for (const { label, viewport } of [
  { label: "desktop", viewport: { width: 1280, height: 800 } },
  { label: "celular", viewport: { width: 390, height: 844 } },
]) {
  test(`adiciona e edita telefones na ficha aberta pela lista de clientes em ${label}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const listReads = await mockCustomers(page);
    const { writes } = await mockCustomerDetail(page);
    await page.goto("/tests/customer-views/index.html?customers=operator");
    await page.getByRole("button", { name: "Ver ficha de Loja Exemplo" }).click();
    const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
    const phones = ficha.getByRole("tab", { name: "Telefones", exact: true });
    const main = ficha.getByRole("tab", { name: "Cliente", exact: true });
    const company = ficha.getByRole("textbox", { name: "Razão Social", exact: true });
    const add = ficha.getByRole("button", { name: "Adicionar telefone", exact: true });
    const save = ficha.getByRole("button", { name: "Salvar", exact: true });
    await phones.click();
    await expect(add).toHaveCount(0);
    await ficha.getByRole("button", { name: "Editar cliente", exact: true }).click();
    await expect(phones).toHaveAttribute("aria-selected", "true");
    await main.click();
    await company.fill("Razão em rascunho");
    await phones.click();
    await add.click();
    await ficha.getByRole("textbox", { name: "DDD do telefone 1", exact: true }).fill("54");
    await ficha.getByRole("textbox", { name: "Telefone 1", exact: true }).fill("33334444");
    await add.click();
    await ficha.getByRole("textbox", { name: "DDD do telefone 2", exact: true }).fill("51");
    await ficha.getByRole("textbox", { name: "Telefone 2", exact: true }).fill("999991234");
    await save.click();
    await expect.poll(() => writes).toEqual([
      { AREA1: 54, FONE1: "33334444", AREA2: 51, FONE2: "999991234" },
    ]);
    await expect(save).toBeDisabled();
    await expect.poll(() => listReads.length).toBeGreaterThan(1);
    await main.click();
    await expect(company).toHaveValue("Razão em rascunho");
    await ficha.getByRole("button", { name: "Descartar alterações", exact: true }).click();

    const close = ficha.getByRole("button", { name: "Fechar ficha do cliente", exact: true });
    await close.click();
    await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
    await phones.click();
    await expect(ficha.getByRole("textbox", { name: "Telefone 1", exact: true })).toHaveValue("33334444");
    const second = ficha.getByRole("textbox", { name: "Telefone 2", exact: true });
    await expect(second).toHaveValue("999991234");
    await second.fill("999995678");
    await save.click();
    await expect.poll(() => writes.at(-1)).toEqual({ FONE2: "999995678" });
    await expect(save).toBeDisabled();
    await close.click();
    await page.getByRole("button", { name: "Ver ficha de Loja Exemplo" }).click();
    await phones.click();
    await expect(second).toHaveValue("999995678");
  });
}

test("mantém o telefone digitado quando o cadastro recusa a gravação", async ({ page }) => {
  await mockCustomers(page);
  const result = await mockCustomerDetail(page);
  result.rejectSave = true;
  await page.goto("/tests/customer-views/index.html?customers=operator");
  await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
  const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
  await ficha.getByRole("tab", { name: "Telefones", exact: true }).click();
  await ficha.getByRole("button", { name: "Adicionar telefone", exact: true }).click();
  const area = ficha.getByRole("textbox", { name: "DDD do telefone 1", exact: true });
  const phone = ficha.getByRole("textbox", { name: "Telefone 1", exact: true });
  const save = ficha.getByRole("button", { name: "Salvar", exact: true });
  await area.fill("54");
  await save.click();
  await expect(page.getByText("Informe o DDD e o telefone 1 completos e válidos.")).toBeVisible();
  expect(result.writes).toHaveLength(0);
  await phone.fill("33334444");
  await save.click();
  await expect(page.getByText("Telefone recusado no cadastro de teste.")).toBeVisible();
  await expect(area).toHaveValue("54");
  await expect(phone).toHaveValue("33334444");
  await expect(save).toBeEnabled();
  expect(result.writes).toHaveLength(1);
});

test("cadastra e edita um contato do CRM pela ficha", async ({ page }) => {
  await mockCustomers(page);
  const { contactWrites } = await mockCustomerDetail(page);
  await page.route("**/api/customers/search-options/positions?*", route => route.fulfill({ json: { data: [{ id: "7", label: "Comprador" }], page: { hasNext: false } } }));
  await page.goto("/tests/customer-views/index.html?customers=operator");
  await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
  const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
  const contacts = ficha.getByRole("tab", { name: "Contatos", exact: true });
  await contacts.click();
  await ficha.getByRole("button", { name: "Adicionar pessoa", exact: true }).click();
  const name = ficha.getByRole("textbox", { name: "Nome", exact: false });
  await name.fill("Contato Comercial");
  await ficha.getByLabel("Aniversário").fill("1990-03-21");
  await ficha.getByLabel("Time de futebol").fill("Grêmio");
  await ficha.getByRole("combobox", { name: "Cargo" }).click();
  await page.getByRole("option", { name: "Comprador" }).click();
  const save = ficha.getByRole("button", { name: "Salvar contato", exact: true });
  await save.click();
  await expect(ficha.getByRole("button", { name: /^Contato Comercial/ })).toBeVisible();
  await ficha.getByRole("button", { name: "Editar contato Contato Comercial", exact: true }).click();
  await name.fill("Contato Financeiro");
  await save.click();
  await expect(ficha.getByRole("button", { name: /^Contato Financeiro/ })).toBeVisible();
  expect(contactWrites).toMatchObject([
    { method: "POST", data: { NOME: "Contato Comercial", ANIVERSARIO: "1990-03-21", TIME_FUTEBOL: "Grêmio", CARGO: 7 } },
    { method: "PATCH", data: { NOME: "Contato Financeiro" } },
  ]);
  await ficha.getByRole("button", { name: "Fechar ficha do cliente", exact: true }).click();
  await page.getByRole("button", { name: "Ver ficha de Loja Exemplo" }).click();
  await contacts.click();
  await expect(ficha.getByRole("button", { name: /^Contato Financeiro/ })).toBeVisible();
  await expect(ficha.getByRole("button", { name: "Adicionar pessoa", exact: true })).toHaveCount(0);
});

test("preenche o endereço pelo CEP e impede cidade inválida", async ({ page }) => {
  await mockCustomers(page);
  const { writes } = await mockCustomerDetail(page);
  await page.route("**/api/instances/geo/states", route => route.fulfill({ json: { data: [{ code: "RS", name: "Rio Grande do Sul" }] } }));
  await page.route("**/api/instances/geo/states/RS/cities", route => route.fulfill({ json: { data: ["Farroupilha"] } }));
  await page.route("https://viacep.com.br/ws/95180000/json/", route => route.fulfill({ json: { logradouro: "Rua Exemplo", bairro: "Centro", localidade: "Farroupilha", uf: "RS" }, headers: { "access-control-allow-origin": "*" } }));
  await page.goto("/tests/customer-views/index.html?customers=operator");
  await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
  const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
  await ficha.getByRole("tab", { name: "Endereço", exact: true }).click();
  await ficha.getByRole("textbox", { name: "CEP" }).fill("95180-000");
  await ficha.getByRole("textbox", { name: "CEP" }).blur();
  await expect(ficha.getByRole("textbox", { name: "Rua" })).toHaveValue("Rua Exemplo");
  await expect(ficha.getByRole("combobox", { name: "Cidade" })).toHaveValue("Farroupilha");
  await ficha.getByRole("combobox", { name: "Cidade" }).fill("Cidade inválida");
  await ficha.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Selecione uma cidade válida para o estado.")).toBeVisible();
  expect(writes).toHaveLength(0);
  await ficha.getByRole("combobox", { name: "Cidade" }).fill("Farroupilha");
  await page.getByRole("option", { name: "Farroupilha", exact: true }).click();
  await ficha.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ CEP: "95180-000", CIDADE: "Farroupilha", ESTADO: "RS" });
});

test("o cliente padrão abre somente para consulta", async ({ page }) => {
  await mockCustomers(page, true);
  await mockCustomerDetail(page);
  await page.goto("/tests/customer-views/index.html?customers=operator");
  await expect(page.getByRole("button", { name: "Editar Cliente padrão", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Ver ficha de Cliente padrão", exact: true }).click();
  const ficha = page.getByRole("dialog", { name: "Cliente padrão", exact: true });
  await expect(ficha.getByRole("button", { name: "Editar cliente", exact: true })).toHaveCount(0);
  await ficha.getByRole("tab", { name: "Telefones", exact: true }).click();
  await expect(ficha.getByRole("button", { name: "Adicionar telefone", exact: true })).toHaveCount(0);
});

test("abre os dados do cliente editáveis para o administrador com o módulo habilitado", async ({ page }) => {
  await mockCustomers(page);
  await mockCustomerDetail(page);
  const fields = [{
    name: "RAZAO", label: "Razão social ou nome", group: "identification",
    type: "text", nullable: false, required: true,
  }];
  await page.route("**/api/crm-customers/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const responses: Record<string, unknown> = {
      "/api/crm-customers/options": {
        registrationAccess: { mode: "TOTAL", editContacts: true, deleteContacts: false, admin: true },
        customer: { fields, manualCode: false },
        contact: { fields: [], manualCode: false },
      },
      "/api/crm-customers/57": {
        record: { CODIGO: 57, RAZAO: "Loja Exemplo" },
        version: "a".repeat(64), writable: true, manualCode: false, fields,
      },
      "/api/crm-customers/57/contacts": [],
      "/api/crm-customers/57/brands": [],
    };
    expect(responses[path]).toBeDefined();
    return route.fulfill({ json: { data: responses[path] } });
  });
  await page.goto("/tests/customer-views/index.html?customers=pilot&registration");
  await page.getByRole("button", { name: "Editar Loja Exemplo" }).click();
  const ficha = page.getByRole("dialog", { name: "Loja Exemplo", exact: true });
  await expect(ficha.getByRole("tab", { name: "Cliente", exact: true })).toHaveAttribute("aria-selected", "true");
  const name = ficha.getByRole("textbox", { name: "Razão Social" });
  await expect(name).toHaveValue("Loja Exemplo");
  await name.fill("Loja Exemplo Atualizada");
  await expect(name).toHaveValue("Loja Exemplo Atualizada");
});

for (const admin of [true, false]) {
  test(`novo cliente abre em modal e valida localidade (${admin ? "administrador" : "operador"})`, async ({ page }) => {
    await mockCustomers(page);
    await mockCustomerDetail(page);
    await page.route("**/api/instances/geo/states", route => route.fulfill({ json: { data: [{ code: "RS", name: "Rio Grande do Sul" }] } }));
    await page.route("**/api/instances/geo/states/RS/cities", route => route.fulfill({ json: { data: ["Farroupilha"] } }));
    await page.route("https://viacep.com.br/ws/95180000/json/", route => route.fulfill({ json: { logradouro: "Rua Exemplo", bairro: "Centro", localidade: "Farroupilha", uf: "RS" }, headers: { "access-control-allow-origin": "*" } }));
    const writes: unknown[] = [];
    await page.route("**/api/crm-customers/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/crm-customers/options") return route.fulfill({ json: { data: { customer: { manualCode: false, fields: [
        { name: "RAZAO", label: "Razão social ou nome", group: "identification", type: "text", nullable: false, required: true },
        { name: "ESTADO", label: "Estado", group: "address", type: "text", nullable: true },
        { name: "CIDADE", label: "Cidade", group: "address", type: "text", nullable: true },
        { name: "CEP", label: "CEP", group: "address", type: "text", nullable: true },
        { name: "END_RUA", label: "Rua", group: "address", type: "text", nullable: true },
      ] }, contact: { fields: [], manualCode: false } } } });
      return route.fulfill({ status: 404, json: {} });
    });
    await page.route("**/api/crm-customers", async route => {
      writes.push(route.request().postDataJSON());
      return route.fulfill({ json: { data: { record: { CODIGO: 70, RAZAO: "Cliente teste" }, version: "a".repeat(64), writable: true, fields: [] } } });
    });
    await page.route("**/api/customers", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      writes.push(route.request().postDataJSON());
      return route.fulfill({ json: { data: { CODIGO: 70, RAZAO: "Cliente teste" } } });
    });
    await page.goto(`/tests/customer-views/index.html?customers=${admin ? "pilot&registration" : "operator"}&createPage`);
    await page.getByRole("button", { name: "Novo cliente" }).click();
    const modal = page.getByRole("dialog", { name: "Novo cliente" });
    await expect(modal).toBeVisible();
    await modal.getByRole("textbox", { name: /Razão social ou nome/ }).fill("Cliente teste");
    if (!admin) {
      await modal.getByRole("tab", { name: "Telefones" }).click();
      await modal.getByRole("button", { name: "Adicionar telefone" }).click();
      await modal.getByRole("textbox", { name: "DDD do telefone 1" }).fill("54");
      await modal.getByRole("textbox", { name: "Telefone 1", exact: true }).fill("33334444");
    }
    await modal.getByRole("tab", { name: "Endereço", exact: true }).click();
    await modal.getByLabel("Estado", { exact: true }).click();
    await page.getByRole("option", { name: "Rio Grande do Sul" }).click();
    await modal.getByRole("combobox", { name: "Cidade" }).fill("Inexistente");
    await modal.getByRole("combobox", { name: "Cidade" }).press("Tab");
    await modal.getByRole("button", { name: admin ? "Salvar cadastro" : "Cadastrar", exact: true }).click();
    await expect(page.getByText("Selecione uma cidade válida para o estado.").first()).toBeVisible();
    expect(writes).toHaveLength(0);
    if (admin) {
      await modal.getByRole("textbox", { name: "CEP" }).fill("95180-000");
      await modal.getByRole("textbox", { name: "CEP" }).blur();
      await expect(modal.getByRole("textbox", { name: "Rua" })).toHaveValue("Rua Exemplo");
      await expect(modal.getByRole("combobox", { name: "Cidade" })).toHaveValue("Farroupilha");
    } else {
      await modal.getByRole("combobox", { name: "Cidade" }).fill("Farroupilha");
      await page.getByRole("option", { name: "Farroupilha", exact: true }).click();
    }
    await modal.getByRole("button", { name: admin ? "Salvar cadastro" : "Cadastrar", exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ RAZAO: "Cliente teste", ESTADO: "RS", CIDADE: "Farroupilha" });
    await expect(modal).toHaveCount(0);
  });
}
