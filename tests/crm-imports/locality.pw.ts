import { test, expect, type Page } from "@playwright/test";
import type {
  ImportLocality,
  LocalityCorrection,
} from "../../src/lib/sdk-local/types/crm-imports.types";

async function setup(page: Page, update = false) {
  const edits: LocalityCorrection[] = [];
  const writes: number[] = [];
  const deletions: string[] = [];
  const issues: ImportLocality["issues"] = [
    {
      line: 3,
      city: "Farropilha",
      uf: "RS",
      message: "Cidade não encontrada.",
      suggestion: "Farroupilha",
    },
    { line: 4, city: "Farroupilha", uf: "SC", message: "Cidade não pertence à UF." },
    { line: 5, city: "Farroupilha", uf: "", message: "Falta UF." },
  ];
  await page.route("**/api/instances/geo/states**", (route) => {
    const path = route.request().url();
    return route.fulfill({
      json: {
        data: path.endsWith("/states")
          ? [
              { code: "RS", name: "Rio Grande do Sul" },
              { code: "SC", name: "Santa Catarina" },
            ]
          : path.endsWith("/RS/cities")
            ? ["Farroupilha", "Caxias do Sul"]
            : ["Blumenau"],
      },
    });
  });
  await page.route("**/api/crm-imports/**", async (route) => {
    const request = route.request(),
      path = request.url();
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    if (path.endsWith("/capabilities"))
      return route.fulfill({
        json: {
          data: {
            fields: ["RAZAO", "CIDADE", "ESTADO"].map((name) => ({
              name,
              label: name,
              type: "text",
            })),
            createEnabled: true,
            limits: { bytes: 1048576, batch: 25 },
          },
        },
      });
    if (path.endsWith("/errors.csv"))
      return route.fulfill({
        contentType: "text/csv",
        body: "Linha;Motivo\n3;Cidade não encontrada",
      });
    if (request.method() === "DELETE") {
      deletions.push(path);
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/locality")) edits.push(request.postDataJSON());
    if (path.endsWith("/execute")) writes.push(request.postDataJSON().revision);
    const invalid = issues.length - edits.length;
    return route.fulfill({
      json: {
        data: {
          id: "job-1",
          mode: update ? "update" : "create",
          expiresAt: Date.now() + 1800000,
          rows: [{ row: 2, state: "ready", changes: { RAZAO: "Cadastro válido" }, errors: [] }],
          counts: { ready: 1, invalid },
          locality: {
            invalid,
            revision: edits.length,
            issues: issues.slice(edits.length),
            corrections: edits.map((edit, i) => ({
              ...edit,
              originalCity: issues[i].city,
              originalUf: issues[i].uf,
            })),
          },
        },
      },
    });
  });
  await page.goto("/tests/crm-imports/index.html");
  if (update) {
    await page.getByRole("combobox", { name: /^Operação/ }).click();
    await page.getByRole("option", { name: "Atualizar clientes existentes" }).click();
  } else await page.getByLabel("Código da origem da lista").fill("1");
  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "lista.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "RAZAO;CIDADE;ESTADO\nTeste;Farroupilha;RS\nErro;Farropilha;RS\nOutra;Farroupilha;SC\nSem UF;Farroupilha;",
    ),
  });
  await page.getByRole("button", { name: "Validar e gerar prévia" }).click();
  await expect(page.getByText("Importação bloqueada")).toBeVisible();
  return { edits, writes, deletions };
}

test("bloqueia toda a lista até a última escolha explícita e envia somente a revisão confirmada", async ({
  page,
}) => {
  const { edits, writes } = await setup(page);
  const ready = page.getByRole("checkbox", { name: "Selecionar linha 2" });
  await expect(ready).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: /Selecionar todas/ })).toBeDisabled();
  const apply = page.getByRole("button", { name: /Confirmar correção da linha/ });
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "Usar sugestão" }).click();
  expect(edits).toHaveLength(0);
  await apply.click();
  const city = page.getByRole("combobox", { name: "Cidade correta" });
  const state = page.getByRole("combobox", { name: "UF correta" });
  for (const line of [4, 5]) {
    await expect(apply).toHaveText("Confirmar correção da linha " + line);
    await expect(ready).toBeDisabled();
    await expect(apply).toBeDisabled();
    await state.click();
    await page.getByRole("option", { name: /Rio Grande do Sul/ }).click();
    await city.fill("Farroupilha");
    await expect(apply).toBeDisabled();
    await page.getByRole("option", { name: "Farroupilha" }).click();
    await apply.click();
  }
  await expect(ready).toBeEnabled();
  expect(writes).toEqual([]);
  expect(edits.map(({ line, revision, uf, city }) => [line, revision, uf, city])).toEqual([
    [3, 0, "RS", "Farroupilha"],
    [4, 1, "RS", "Farroupilha"],
    [5, 2, "RS", "Farroupilha"],
  ]);
  await ready.check();
  await page.getByRole("checkbox", { name: /Conferi a prévia/ }).check();
  await page.getByRole("button", { name: "Processar seleção (1)" }).click();
  await expect.poll(() => writes).toEqual([3]);
});

test("atualização permite baixar erros, descartar a prévia e reenviar sem gravar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { deletions, writes } = await setup(page, true);
  await page.getByRole("button", { name: "Usar sugestão" }).click();
  await page.getByRole("combobox", { name: "UF correta" }).click();
  await page.getByRole("option", { name: /Santa Catarina/ }).click();
  await expect(page.getByRole("combobox", { name: "Cidade correta" })).toHaveValue("");
  await expect(page.getByRole("button", { name: /Confirmar correção da linha/ })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar erros" }).click();
  expect((await download).suggestedFilename()).toBe("crm-import-errors.csv");
  await page.getByRole("button", { name: "Substituir arquivo" }).click();
  await expect(page.getByText("Nenhum arquivo selecionado")).toBeVisible();
  expect(deletions).toHaveLength(1);
  expect(writes).toHaveLength(0);
});
