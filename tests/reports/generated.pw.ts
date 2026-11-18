import { expect, test } from "@playwright/test";

test("personalized list requests subsequent pages and resets the page when searching", async ({
  page,
}) => {
  const requests: URLSearchParams[] = [];
  await page.route("http://fixture-reports/api/reports/generated?*", async (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ headers });
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const number = Number(params.get("page"));
    const title = params.get("q") ? "Relatório São Paulo" : "Relatório da página " + number;
    return route.fulfill({
      headers,
      json: {
        data: {
          items: [
            { id: "artifact-" + number, title, status: "SAVED", updatedAt: "2026-11-01T12:00:00Z" },
          ],
          hasNext: number === 1 && !params.get("q"),
          page: number,
        },
      },
    });
  });
  await page.goto("/tests/reports/index.html?expanded");
  await page.getByRole("button", { name: "Lista personalizada" }).click();
  await expect(page.getByRole("link", { name: /Relatório da página 1/ })).toBeVisible();
  await page.getByRole("button", { name: "Próxima" }).click();
  await expect(page.getByRole("link", { name: /Relatório da página 2/ })).toBeVisible();
  await page
    .getByRole("textbox", { name: "Pesquisar relatórios personalizados" })
    .fill("Sao Paulo");
  await expect(page.getByRole("link", { name: /Relatório São Paulo/ })).toBeVisible();
  expect(requests.map((params) => [params.get("page"), params.get("q")])).toEqual([
    ["1", null],
    ["2", null],
    ["1", "Sao Paulo"],
  ]);
});
