import { expect, test, type Page } from "@playwright/test";

const optionalLabels = [
  "Grupo", "Segmento", "Origem", "Mídia", "Unidade", "Campanha vinculada", "Responsável pelo cliente",
];

async function mockCustomers(page: Page) {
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
      }],
      page: { totalRows: 23, current: Number(query.get("page")) },
    } });
  });
  return requests;
}

test("an operator loads only applied columns and keeps the current page and session selection", async ({ page }) => {
  const requests = await mockCustomers(page);
  await page.goto("/tests/customer-views/index.html?customers=operator");
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: /^Loja Exemplo/ })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Cliente", "Situação", "Cidade", "Código ERP", "Ações"]);
  expect(requests.at(-1)?.get("columns")?.split(",")).toEqual(["ATIVO", "CIDADE", "COD_ERP", "RAZAO"]);
  await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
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
  await expect(page.getByRole("heading", { name: "Ficha do cliente 57" })).toBeVisible();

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
