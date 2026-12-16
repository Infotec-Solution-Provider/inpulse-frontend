import { expect, test } from "@playwright/test";
import type { ErpImportJob } from "../../src/lib/sdk-local/crm-erp-imports.client";

test("restaura o bloqueio de clientes ERP e só executa a prévia corrigida e confirmada", async ({
  page,
}) => {
  const writes: unknown[] = [];
  let revision = 0;
  await page.route("**/api/instances/geo/states**", (route) =>
    route.fulfill({
      json: {
        data: route.request().url().endsWith("/states")
          ? [{ code: "RS", name: "Rio Grande do Sul" }]
          : ["Farroupilha"],
      },
    }),
  );
  await page.route("**/api/crm-erp-imports/customers/**", (route) => {
    const request = route.request();
    const url = request.url();
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    if (url.endsWith("/locality")) {
      expect(request.postDataJSON()).toEqual({
        line: 60,
        city: "Farroupilha",
        uf: "RS",
        revision: 0,
      });
      revision++;
    }
    if (url.endsWith("/execute")) writes.push(request.postDataJSON());
    const job = {
      id: "job-erp",
      kind: "customers",
      status: writes.length ? "complete" : "preview",
      expiresAt: new Date(Date.now() + 1800000).toISOString(),
      warnings: [],
      issues: [],
      counts: {
        lines: 100,
        customers: 100,
        ready: 99 + revision,
        invalid: 1 - revision,
        inserted: 0,
        updated: 0,
        unchanged: 0,
        failed: 0,
        unknown: 0,
      },
      locality: {
        invalid: 1 - revision,
        revision,
        issues: revision
          ? []
          : [{ line: 60, uf: "RS", city: "Farropilha", message: "Cidade inválida" }],
        corrections: revision
          ? [
              {
                line: 60,
                uf: "RS",
                city: "Farroupilha",
                originalCity: "Farropilha",
                originalUf: "RS",
              },
            ]
          : [],
      },
    };
    return route.fulfill({ json: { data: url.endsWith("/active") ? { job, upload: null } : job } });
  });
  await page.goto("/tests/crm-imports/index.html?erp");
  const execute = page.getByRole("button", { name: "Processar importação" });
  const confirm = page.getByRole("checkbox", { name: /Conferi a prévia/ });
  await expect(confirm).toBeDisabled();
  await expect(execute).toBeDisabled();
  await page.getByRole("combobox", { name: "Cidade correta" }).fill("Farr");
  await page.getByRole("option", { name: "Farroupilha" }).click();
  await page.getByRole("button", { name: /Confirmar correção/ }).click();
  await expect(page.getByText("Prontos · 100")).toBeVisible();
  await expect(execute).toBeDisabled();
  await confirm.check();
  await execute.click();
  await expect(page.getByText("Processamento concluído.")).toBeVisible();
  expect(writes).toEqual([{ revision: 1 }]);
});

test("uploads original ERP bytes, confirms processing and restores the result after reload", async ({
  page,
}) => {
  const file = Buffer.alloc(512 * 1024 + 13, 0xc7);
  const received: Buffer[] = [];
  const writes: string[] = [];
  let job: ErpImportJob | null = null;
  await page.route("**/api/crm-erp-imports/purchases/**", async (route) => {
    const request = route.request();
    const url = request.url();
    expect(request.headers()["x-crm-instance"]).toBe("tenant-a");
    if (url.endsWith("/active")) return route.fulfill({ json: { data: { job, upload: null } } });
    if (url.endsWith("/uploads")) return route.fulfill({ json: { data: { id: "upload" } } });
    if (request.method() === "PUT") {
      expect(request.headers()["content-type"]).toBe("application/octet-stream");
      expect(Number(request.headers()["x-upload-offset"])).toBe(Buffer.concat(received).length);
      received.push(request.postDataBuffer()!);
      return route.fulfill({ json: { data: { offset: Buffer.concat(received).length } } });
    }
    if (url.endsWith("/preview")) {
      job = {
        id: "import",
        kind: "purchases",
        status: "preview",
        expiresAt: new Date(Date.now() + 1800000).toISOString(),
        counts: {
          lines: 3,
          customers: 0,
          purchases: 1,
          items: 1,
          ready: 1,
          invalid: 1,
          inserted: 0,
          updated: 0,
          unchanged: 0,
          failed: 0,
          unknown: 0,
        },
        issues: [{ line: 3, message: "Linha inválida." }],
        warnings: [],
      };
    } else if (url.endsWith("/execute")) {
      writes.push(url);
      job!.status = "running";
    } else if (url.endsWith("/errors.csv")) {
      return route.fulfill({
        contentType: "text/csv",
        body: "Linha;Ocorrência\n3;Linha inválida.",
      });
    } else {
      job!.status = "complete";
      job!.counts.ready = 0;
      job!.counts.inserted = 1;
    }
    return route.fulfill({ json: { data: job } });
  });
  await page.goto("/tests/crm-imports/index.html?erp&purchases");
  await page
    .getByLabel("Arquivo TXT do ERP")
    .setInputFiles({ name: "compras.txt", mimeType: "text/plain", buffer: file });
  await page.getByRole("button", { name: "Validar e gerar prévia" }).click();
  await expect(page.getByText("Registros de itens · 1")).toBeVisible();
  expect(received.map((chunk) => chunk.length)).toEqual([512 * 1024, 13]);
  expect(Buffer.concat(received)).toEqual(file);
  await expect(page.getByRole("button", { name: "Processar importação" })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Conferi a prévia/ }).check();
  await page.getByRole("button", { name: "Processar importação" }).click();
  await expect(page.getByText("Incluídos · 1")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Incluídos · 1")).toBeVisible();
  expect(writes).toHaveLength(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar ocorrências CSV" }).click();
  expect((await download).suggestedFilename()).toBe("ocorrencias-importacao-erp.csv");
});
