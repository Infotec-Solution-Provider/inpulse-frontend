import { test as base } from "@playwright/test";
export { expect, type Page } from "@playwright/test";

// A aplicação simulada fica no navegador de teste. Nenhuma porta de prévia ou requisição ao CRM.
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const { assets } = await import("./bundle.mjs");
    await page.route("**/*", (route) => {
      const path = new URL(route.request().url()).pathname;
      const body = assets.get(path);
      if (!body) return route.abort();
      const contentType = path.endsWith(".html")
        ? "text/html; charset=utf-8"
        : path.endsWith(".css")
          ? "text/css"
          : "application/javascript";
      return route.fulfill({ body, contentType });
    });
    await runTest(page);
  },
});
