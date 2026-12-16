import { expect, test, type Page } from "@playwright/test";

const form = (page: Page) => page.getByRole("dialog").first();
const save = (page: Page) => form(page).getByRole("button", { name: /^(Salvar cadastro|Cadastrar)$/ });
const city = (page: Page) => form(page).getByRole("combobox", { name: /Cidade/ });
const writes = (page: Page) => page.evaluate(() => window.registrationTest.writes);
const name = "Cliente de teste";
async function start(page: Page, options = "", catalog = { available: true }) {
  await page.route("**/*", route => new URL(route.request().url()).origin === "http://127.0.0.1:4194"
    ? route.continue() : route.abort());
  await page.route("**/api/instances/geo/states", route => catalog.available
    ? route.fulfill({ json: { data: [{ code: "SP", name: "São Paulo" }, { code: "RS", name: "Rio Grande do Sul" }] } })
    : route.fulfill({ status: 503, json: { message: "Catálogo indisponível." } }));
  await page.route("**/api/instances/geo/states/*/cities", route => route.fulfill({
    json: { data: route.request().url().includes("/SP/") ? ["São Paulo", "Campinas"] : ["Porto Alegre"] },
  }));
  await page.goto("/tests/crm-registration/index.html?modal&" + options);
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await expect(form(page)).toBeVisible();
  await form(page).getByLabel("Razão social ou nome").fill(name);
  const basic = options.includes("operator") || options.includes("basic");
  if (basic || options.includes("phones")) {
    await form(page).getByRole("tab", { name: /Telefones/ }).click();
    await form(page).getByRole("button", { name: "Adicionar telefone" }).click();
    await form(page).getByLabel("DDD do telefone 1").fill("51");
    await form(page).getByLabel("Telefone 1", { exact: true }).fill("33334444");
  }
  if (basic) await form(page).getByRole("tab", { name: /Endereço/ }).click();
}
async function state(page: Page, label: string) {
  await form(page).getByRole("combobox", { name: /Estado/ }).click();
  await page.getByRole("option", { name: label }).click();
}
async function address(page: Page) {
  await form(page).getByRole("tab", { name: /Endereço/ }).click();
  await state(page, "Rio Grande do Sul");
  await chooseCity(page, "Porto Alegre");
}
async function chooseCity(page: Page, label: string) {
  await city(page).fill(label);
  await page.getByRole("option", { name: label, exact: true }).click();
}
for (const [profile, kind] of [["phones", "create"], ["operator", "basic"], ["basic", "basic"]]) {
  test(`novo cliente valida estado e cidade sem sair da lista - ${profile}`, async ({ page }) => {
    await start(page, profile);
    if (profile === "phones") await form(page).getByRole("tab", { name: /Endereço/ }).click();
    await expect(city(page)).toBeDisabled();
    await state(page, "Rio Grande do Sul");
    await expect(city(page)).toHaveValue("");
    await chooseCity(page, "Porto Alegre");
    await state(page, "São Paulo");
    await expect(city(page)).toHaveValue("");
    await city(page).fill("Porto Alegre");
    await city(page).press("Tab");
    await expect(city(page)).toHaveValue("");
    await save(page).click();
    await expect(form(page).getByText("Selecione uma cidade válida para o estado.").first()).toBeVisible();
    expect(await writes(page)).toHaveLength(0);
    await chooseCity(page, "São Paulo");
    await save(page).click();
    await expect(form(page)).toHaveCount(0);
    const sent = await writes(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind, tenant: "tenant-a",
      data: { RAZAO: name, AREA1: 51, FONE1: "33334444", ESTADO: "SP", CIDADE: "São Paulo" },
    });
    expect(sent[0].data).not.toHaveProperty("COD_MUNICIPIO_IBGE");
    expect(await page.evaluate(() => window.registrationTest.reloads)).toBe(1);
    expect(await page.evaluate(() => window.registrationTest.navigation)).toEqual([]);
  });
}
test("sem catálogo o cadastro preserva os dados até a nova tentativa", async ({ page }) => {
  const catalog = { available: true };
  await start(page, "", catalog);
  await address(page);
  catalog.available = false;
  await save(page).click();
  await expect(form(page).getByRole("alert").getByText(/Não foi possível validar/)).toBeVisible();
  expect(await writes(page)).toHaveLength(0);
  await expect(city(page)).toHaveValue("Porto Alegre");
  catalog.available = true;
  await save(page).click();
  await expect(form(page)).toHaveCount(0);
  expect(await writes(page)).toHaveLength(1);
});
test("confirma descarte do rascunho e preserva dados ao voltar", async ({ page }) => {
  await start(page);
  await form(page).getByRole("button", { name: "Fechar cadastro" }).click();
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await expect(form(page).getByLabel("Razão social ou nome")).toHaveValue(name);
  await expect(page.getByText("Descartar o rascunho?")).toHaveCount(0);
  await form(page).getByLabel("Razão social ou nome").press("Escape");
  await page.getByRole("button", { name: "Descartar e continuar" }).click();
  await expect(form(page)).toHaveCount(0);
  expect(await writes(page)).toHaveLength(0);
});
test("não envia novamente após resposta inconclusiva", async ({ page }) => {
  await start(page);
  await address(page);
  await page.evaluate(() => {
    window.registrationTest.failure = "unknown";
    window.registrationTest.delay = 180;
  });
  await save(page).evaluate(button => { (button as HTMLElement).click(); (button as HTMLElement).click(); });
  await expect(form(page).getByText(/Confira a lista de clientes/)).toBeVisible();
  await expect(save(page)).toBeDisabled();
  expect(await writes(page)).toHaveLength(1);
});
test("falha no cadastro básico preserva a janela e os campos", async ({ page }) => {
  await start(page, "operator");
  await state(page, "Rio Grande do Sul");
  await chooseCity(page, "Porto Alegre");
  await page.evaluate(() => { window.registrationTest.failure = "conflict"; });
  await save(page).click();
  await expect(city(page)).toHaveValue("Porto Alegre");
  await expect(save(page)).toBeEnabled();
  expect(await writes(page)).toHaveLength(1);
  expect(await page.evaluate(() => window.registrationTest.reloads)).toBe(0);
});
for (const profile of ["complete", "operator", "missing"]) {
  test(`não inventa dados de endereço quando omitidos - ${profile}`, async ({ page }) => {
    await start(page, profile);
    await save(page).click();
    await expect(form(page)).toHaveCount(0);
    const sent = await writes(page);
    expect(sent).toHaveLength(1);
    expect(sent[0].data).not.toHaveProperty("ESTADO");
    expect(sent[0].data).not.toHaveProperty("CIDADE");
    expect(sent[0].data).not.toHaveProperty("COD_MUNICIPIO_IBGE");
  });
}
for (const profile of ["complete", "operator"]) {
  test(`bloqueia estado sem município - ${profile}`, async ({ page }) => {
    await start(page, profile);
    if (profile === "complete") await form(page).getByRole("tab", { name: /Endereço/ }).click();
    await state(page, "Rio Grande do Sul");
    await save(page).click();
    await expect(form(page).getByText("Selecione uma cidade válida para o estado.").first()).toBeVisible();
    expect(await writes(page)).toHaveLength(0);
  });
}
test("cadastro completo mantém campos obrigatórios recebidos da API", async ({ page }) => {
  await start(page, "required");
  await save(page).click();
  await expect(form(page).getByText("Informe cidade.")).toBeVisible();
  expect(await writes(page)).toHaveLength(0);
});

for (const profile of ["complete", "operator"]) {
  test(`clique duplo e Escape durante a validação geram uma única gravação - ${profile}`, async ({ page }) => {
    await start(page, profile);
    await address(page);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let checks = 0;
    await page.route("**/api/instances/geo/states", async route => {
      checks++;
      await pending;
      await route.fallback();
    });
    await save(page).evaluate(button => {
      (button as HTMLElement).click();
      (button as HTMLElement).click();
    });
    await expect.poll(() => checks).toBe(1);
    await expect(save(page)).toBeDisabled();
    await city(page).press("Escape");
    await expect(form(page)).toBeVisible();
    expect(await writes(page)).toEqual([]);
    release();
    await expect(form(page)).toHaveCount(0);
    expect(checks).toBe(1);
    expect(await writes(page)).toHaveLength(1);
    expect(await page.evaluate(() => window.registrationTest.reloads)).toBe(1);
  });

  test(`trocar de empresa cancela o cadastro em validação - ${profile}`, async ({ page }) => {
    await start(page, profile);
    await address(page);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const cities = "**/api/instances/geo/states/RS/cities";
    await page.route(cities, async route => {
      await pending;
      await route.fallback();
    });
    const validating = page.waitForRequest(cities);
    await save(page).click();
    await validating;
    await page.getByText("Trocar tenant", { exact: true }).evaluate(button => (button as HTMLElement).click());
    await expect(form(page)).toHaveCount(0);
    const response = page.waitForResponse(cities);
    release();
    await (await response).finished();
    await page.getByRole("button", { name: "Novo cliente" }).click();
    await expect(form(page).getByLabel("Razão social ou nome")).toHaveValue("");
    expect(await writes(page)).toEqual([]);
    expect(await page.evaluate(() => window.registrationTest.reloads)).toBe(0);
  });
}
