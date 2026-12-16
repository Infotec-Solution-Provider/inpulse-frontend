import { expect, test } from "@playwright/test";
import type { ImportJob, ImportRow } from "../../src/lib/sdk-local/types/crm-imports.types";

test("sends a CSV above the old size and row limits, then selects ready rows across result pages", async ({
  page,
}) => {
  const rows: ImportRow[] = Array.from({ length: 525 }, (_, index) => ({
    row: index + 2,
    state: "ready",
    errors: [],
    values: [],
    changes: { RAZAO: `Nome ${index + 1}` },
    before: null,
    customerId: index + 1,
  }));
  const csv = [
    "CODIGO;RAZAO;AUX",
    ...rows.map((row) => `${row.customerId};${row.changes.RAZAO};${"a".repeat(2100)}`),
  ].join("\n");
  const chunks: string[] = [];
  const executeRequests: number[] = [];
  let pending = true;
  function result(pageNumber: number): ImportJob {
    return {
      id: "file-a",
      mode: "update",
      expiresAt: Date.now() + 1_800_000,
      running: pending,
      preparing: pending,
      headers: ["CODIGO", "RAZAO", "AUX"],
      page: pageNumber,
      totalRows: pending ? 0 : rows.length,
      rows: pending ? [] : rows.slice(pageNumber * 25, (pageNumber + 1) * 25),
      counts: {
        ready: pending ? 0 : rows.filter((row) => row.state === "ready").length,
        succeeded: rows.filter((row) => row.state === "succeeded").length,
        invalid: 0,
        duplicate: 0,
        blocked: 0,
        failed: 0,
        unknown: 0,
      },
    };
  }
  await page.route("**/api/crm-imports/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    let data;
    if (url.pathname.endsWith("/capabilities")) {
      data = {
        limits: { bytes: 32 * 1024 * 1024, columns: 64, cell: 4096, batch: 25, ttlMs: 1800000 },
        fields: [{ name: "RAZAO", label: "Razão social ou nome", type: "text" }],
        createEnabled: true,
      };
    } else if (url.pathname.endsWith("/uploads")) data = { id: "upload-a" };
    else if (url.pathname.endsWith("/chunks")) {
      const chunk = request.postDataJSON();
      expect(chunk.offset).toBe(chunks.join("").length);
      chunks.push(chunk.text);
      data = { offset: chunks.join("").length };
    } else if (url.pathname.endsWith("/uploads/upload-a/preview")) {
      expect(chunks.join("")).toBe(csv);
      expect(request.postDataJSON()).toMatchObject({ mode: "update", background: true, page: 0 });
      data = result(0);
    } else if (url.pathname.endsWith("/ready-rows")) data = rows.map((row) => row.row);
    else if (url.pathname.endsWith("/execute")) {
      const selection = request.postDataJSON();
      executeRequests.push(...selection.rows);
      for (const row of selection.rows) rows[row - 2].state = "succeeded";
      data = { ...result(selection.page), processedRows: selection.rows };
    } else {
      expect(url.pathname.endsWith("/file-a")).toBe(true);
      pending = false;
      data = result(Number(url.searchParams.get("page")));
    }
    return route.fulfill({ json: { data } });
  });
  expect(Buffer.byteLength(csv)).toBeGreaterThan(1024 * 1024);
  await page.goto("/tests/crm-imports/index.html");
  await page.getByRole("combobox", { name: /^Operação/ }).click();
  await page.getByRole("option", { name: "Atualizar clientes existentes" }).click();
  await page
    .getByLabel("Arquivo CSV")
    .setInputFiles({ name: "clientes.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Validar e gerar prévia" }).click();
  await expect(page.getByText("1 / 21")).toBeVisible();
  await page.getByRole("button", { name: "Próxima" }).click();
  await expect(page.getByText("2 / 21")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Selecionar linha 27", exact: true }),
  ).toBeVisible();
  const selectAll = page.getByRole("checkbox", { name: "Selecionar todas as 525 linhas prontas" });
  await selectAll.click();
  await expect(selectAll).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Selecionar linha 27", exact: true }),
  ).toBeChecked();
  await page.getByRole("checkbox", { name: /Conferi a prévia/ }).check();
  await page.getByRole("button", { name: "Processar seleção (525)" }).click();
  await expect(page.getByText("Concluída: 525", { exact: true })).toBeVisible();
  expect(executeRequests).toEqual(rows.map((row) => row.row));
});
