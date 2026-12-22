import { expect, test, type Locator, type Page } from "@playwright/test";
import type {
  CustomerCrmBrandLink,
  CustomerCrmField,
  CustomerCrmPatch,
  CustomerCrmSnapshot,
} from "../../src/lib/sdk-local/types/customer-crm.types";

const fixturePath = "/tests/customer-segments/index.html";
const apiPath = "/api/crm-customers";
const registrationVersion = "a".repeat(64);
const customerFields: CustomerCrmField[] = [
  { name: "GRUPO", label: "Grupo de clientes", group: "origin", type: "integer", nullable: true, lookup: "customer-groups" },
  { name: "PERIODO_RECOMPRA", label: "Período de recompra", group: "origin", type: "integer", nullable: true },
  {
    name: "RAZAO",
    label: "Razão social ou nome",
    group: "identification",
    type: "text",
    nullable: false,
    required: true,
  },
  {
    name: "FANTASIA",
    label: "Nome fantasia",
    group: "identification",
    type: "text",
    nullable: true,
  },
  {
    name: "OBS_ADMIN",
    label: "Observações administrativas",
    group: "administration",
    type: "text",
    nullable: true,
  },
];
const contactFields: CustomerCrmField[] = [
  { name: "NOME", label: "Nome", group: "identification", type: "text", nullable: false, required: true },
];

async function mockRegistration(page: Page) {
  let registration: CustomerCrmSnapshot = {
    record: { CODIGO: 40, RAZAO: "Cliente 40", FANTASIA: "Fantasia 40", OBS_ADMIN: "Condição comercial", PERIODO_RECOMPRA: 30, GRUPO: null },
    version: registrationVersion,
    writable: true,
    manualCode: false,
    fields: customerFields,
  };
  const contact: CustomerCrmSnapshot = {
    record: { CODIGO: 51, CLIENTE: 40, NOME: "Contato comercial" },
    version: "c".repeat(64),
    writable: true,
    manualCode: false,
    fields: contactFields,
  };
  const brand: CustomerCrmBrandLink = {
    record: { CODIGO: 61, CLIENTE: 40, MARCA: 71 },
    version: "d".repeat(64),
    removable: true,
    brandName: "Marca comercial",
  };
  const reads: string[] = [];
  const writes: CustomerCrmPatch[] = [];

  await page.route("**/api/customers/search-options/groups?*", (route) => route.fulfill({ json: { data: [{ id: "12", label: "Grupo exemplo" }], page: { hasNext: false } } }));
  await page.route(`**${apiPath}/**`, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    expect(request.headers()).toMatchObject({
      authorization: "Bearer local-test-only",
      "x-crm-instance": "local-fixture",
    });
    if (request.method() === "PATCH" && pathname === `${apiPath}/40`) {
      const payload = request.postDataJSON() as CustomerCrmPatch;
      writes.push(payload);
      expect(payload.version).toBe(registration.version);
      registration = {
        ...registration,
        record: { ...registration.record, ...payload.changes },
        version: "b".repeat(64),
      };
      await page.evaluate((name) => {
        window.segmentTest.details[40].customer.RAZAO = name;
      }, String(registration.record.RAZAO));
      return route.fulfill({ json: { data: registration } });
    }
    expect(request.method()).toBe("GET");
    reads.push(pathname);
    const responses: Record<string, unknown> = {
      [`${apiPath}/options`]: {
        registrationAccess: { mode: "TOTAL", editContacts: true, deleteContacts: true, admin: true },
        customer: { fields: customerFields, manualCode: false },
        contact: { fields: contactFields, manualCode: false },
      },
      [`${apiPath}/40`]: registration,
      [`${apiPath}/40/contacts`]: [contact],
      [`${apiPath}/40/brands`]: [brand],
    };
    expect(responses[pathname]).toBeDefined();
    return route.fulfill({ json: { data: responses[pathname] } });
  });
  await page.route("**/api/whatsapp/customer/40/contacts?profile=true", (route) =>
    route.fulfill({ json: { data: [], canManage: false } }),
  );
  return { reads, writes };
}

async function openFicha(page: Page, query = "") {
  await page.goto(`${fixturePath}?modal&nested${query}`);
  await page.getByRole("button", { name: "Abrir ficha do cliente", exact: true }).click();
  const ficha = page.getByRole("dialog");
  await expect(ficha.getByRole("heading", { name: "Cliente 40", exact: true })).toBeVisible();
  return ficha;
}

function sections(ficha: Locator) {
  return ficha.getByRole("tablist", { name: "Seções da ficha do cliente" });
}

test("edita a classificação na própria ficha e preserva o rascunho entre abas", async ({ page }) => {
  const { writes } = await mockRegistration(page);
  const ficha = await openFicha(page);
  await expect(sections(ficha).getByRole("tab", { name: "Cadastro", exact: true })).toHaveCount(0);
  await sections(ficha).getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  const period = ficha.getByRole("spinbutton", { name: "Período de recompra" });
  await expect(period).toHaveValue("30");
  await expect(ficha.getByRole("cell", { name: /Marca comercial/ })).toBeVisible();
  await ficha.getByRole("combobox", { name: "Grupo de clientes" }).click();
  await page.getByRole("option", { name: "Grupo exemplo" }).click();
  await period.fill("45");
  await sections(ficha).getByRole("tab", { name: "Cliente", exact: true }).click();
  await sections(ficha).getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  await expect(period).toHaveValue("45");
  await ficha.getByRole("button", { name: "Salvar classificação", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toEqual({ changes: { GRUPO: 12, PERIODO_RECOMPRA: 45 }, version: registrationVersion });
});

test("consulta campos administrativos e marcas sem permissão de edição", async ({ page }) => {
  const { writes } = await mockRegistration(page);
  const ficha = await openFicha(page, "&readonly");
  await sections(ficha).getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  await expect(ficha.getByRole("spinbutton", { name: "Período de recompra" })).toBeDisabled();
  await expect(ficha.getByRole("cell", { name: /Marca comercial/ })).toBeVisible();
  await expect(ficha.getByRole("button", { name: /Vincular marca|Remover/ }).and(ficha.locator(":enabled"))).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("pede confirmação antes de descartar a classificação", async ({ page }) => {
  const { writes } = await mockRegistration(page);
  const ficha = await openFicha(page);
  await sections(ficha).getByRole("tab", { name: "Origem e classificação", exact: true }).click();
  await ficha.getByRole("spinbutton", { name: "Período de recompra" }).fill("45");
  await sections(ficha).getByRole("tab", { name: "Cliente", exact: true }).click();
  await ficha.getByRole("button", { name: "Fechar ficha do cliente", exact: true }).click();
  const discard = page.getByRole("dialog", { name: "Descartar o rascunho?" });
  await expect(discard).toBeVisible();
  await discard.getByRole("button", { name: "Descartar e continuar", exact: true }).click();
  expect(writes).toEqual([]);
});

test("operador mantém a ficha e não consulta o cadastro administrativo", async ({ page }) => {
  const { reads, writes } = await mockRegistration(page);
  const ficha = await openFicha(page, "&operator");
  await expect(ficha.getByRole("textbox", { name: "Razão Social", exact: true })).toBeEditable();
  await expect(sections(ficha).getByRole("tab", { name: "Cadastro", exact: true })).toHaveCount(0);
  await sections(ficha).getByRole("tab", { name: "Endereço", exact: true }).click();
  await expect(ficha.getByRole("textbox", { name: /Rua/ })).toHaveValue("Rua local");
  await ficha.getByRole("button", { name: "Expandir ficha do cliente", exact: true }).click();
  await expect(ficha.getByRole("button", { name: "Restaurar tamanho da ficha do cliente", exact: true })).toBeVisible();
  expect(reads).toEqual([]);
  expect(writes).toEqual([]);
});

test("administrador mantém a ficha quando o cadastro administrativo está desativado", async ({ page }) => {
  const { reads, writes } = await mockRegistration(page);
  const ficha = await openFicha(page, "&registration-disabled");
  await expect(ficha.getByRole("textbox", { name: "Razão Social", exact: true })).toHaveValue("Cliente 40");
  await expect(sections(ficha).getByRole("tab", { name: "Cadastro", exact: true })).toHaveCount(0);
  await sections(ficha).getByRole("tab", { name: "Endereço", exact: true }).click();
  await expect(ficha.getByRole("textbox", { name: "Rua", exact: true })).toHaveValue("Rua local");
  expect(reads).toEqual([]);
  expect(writes).toEqual([]);
});
