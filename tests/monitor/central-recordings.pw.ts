import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { read } from "xlsx";

const originalRecording = Buffer.alloc(32_044);
originalRecording.write("RIFF");
originalRecording.writeUInt32LE(originalRecording.length - 8, 4);
originalRecording.write("WAVEfmt ", 8);
originalRecording.writeUInt32LE(16, 16);
originalRecording.writeUInt16LE(1, 20);
originalRecording.writeUInt16LE(1, 22);
originalRecording.writeUInt32LE(8_000, 24);
originalRecording.writeUInt32LE(16_000, 28);
originalRecording.writeUInt16LE(2, 32);
originalRecording.writeUInt16LE(16, 34);
originalRecording.write("data", 36);
originalRecording.writeUInt32LE(originalRecording.length - 44, 40);

const first = {
  id: "recording-one", source: "delphi", recordedAt: "2026-11-25T13:30:00Z", dateSource: "file-mtime", direction: "outgoing",
  operatorId: 10, operatorName: "Operadora demonstração", customerId: 14, customerName: "Cliente demonstração",
  resultId: 4, resultName: "Contato", contact: true, success: false, sale: false, historyId: 20, number: "00410", format: "wav",
};
const second = { ...first, id: "recording-two", source: "web", dateSource: undefined, customerName: "Outro cliente", historyId: null };

test("plays and downloads the original and exports both pages for a delegated user", async ({ page }) => {
  const search: URLSearchParams[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/telephony/recordings/central/access", (route) => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/telephony/recordings/central?*", (route) => {
    const input = new URL(route.request().url()).searchParams;
    search.push(input);
    return route.fulfill({ json: {
      items: [input.has("cursor") ? second : first],
      nextCursor: input.has("cursor") ? null : "page-2",
      archiveUnavailable: false,
    } });
  });
  await page.route("**/api/telephony/recordings/central/export?*", (route) => {
    const input = new URL(route.request().url()).searchParams;
    expect(input.has("cursor")).toBe(false);
    expect(input.get("customer")).toBe("demonstração");
    expect(input.get("operator")).toBe("Operadora");
    expect(input.get("result")).toBe("4");
    return route.fulfill({ json: { items: [first, second], archiveUnavailable: false } });
  });
  await page.route("**/api/telephony/recordings/central/delphi/recording-one*", (route) => {
    expect(route.request().headers()["x-crm-instance"]).toBe("tenant-a");
    expect(route.request().headers()["authorization"]).toBe("Bearer test-token");
    return route.fulfill({ contentType: "audio/wav", body: originalRecording });
  });
  await page.goto("/tests/monitor/index.html?recording-central");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/telephony-recordings"));
  await expect(page.getByRole("heading", { name: "Gravações telefônicas" })).toBeVisible();
  const results = page.getByRole("list", { name: "Gravações encontradas" });
  await expect(results.getByText("Histórico #20")).toBeVisible();
  await expect(results.getByText(/Data do arquivo/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByLabel("Cliente", { exact: true }).fill("demonstração");
  await page.getByLabel("Operador", { exact: true }).fill("Operadora");
  await page.getByLabel("Resultado", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Consultar" }).click();
  await expect.poll(() => search.at(-1)?.get("customer")).toBe("demonstração");
  const playback = results.getByRole("button", { name: /^Escutar gravação/ });
  await playback.click();
  await expect.poll(() => results.locator("audio").evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);

  const downloadAudio = page.waitForEvent("download");
  await results.getByRole("button", { name: "Baixar áudio" }).click();
  const audio = await downloadAudio;
  expect(audio.suggestedFilename()).toBe("gravacao-delphi-recording-one.wav");
  expect(await readFile((await audio.path())!)).toEqual(originalRecording);

  await page.getByRole("button", { name: "Próxima" }).click();
  await expect(results.getByText("Outro cliente")).toBeVisible();
  const downloadWorkbook = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar para Excel" }).click();
  const workbook = await downloadWorkbook;
  expect(workbook.suggestedFilename()).toMatch(/\.xlsx$/);
  const sheet = read(await readFile((await workbook.path())!)).Sheets["Gravações"];
  expect(sheet.B2.v).toBe("Data do arquivo");
  expect(sheet.B3.v).toBe("Horário da ligação");
  expect(sheet.H2.v).toBe("Cliente demonstração");
  expect(sheet.H3.v).toBe("Outro cliente");
});

test("shows a warning when Delphi is unavailable and rejects access after revocation", async ({ page }) => {
  let delegated = true;
  await page.route("**/api/telephony/recordings/central/access", (route) => route.fulfill({ json: { enabled: delegated } }));
  await page.route("**/api/telephony/recordings/central?*", (route) => route.fulfill({ json: {
    items: [second], nextCursor: null, archiveUnavailable: true,
  } }));
  await page.goto("/tests/monitor/index.html?recording-central");
  await page.evaluate(() => window.monitorHarness.navigate("/tenant-a/telephony-recordings"));
  await expect(page.getByText(/O acervo Delphi está indisponível/)).toBeVisible();
  await expect(page.getByText("Outro cliente")).toBeVisible();
  delegated = false;
  await page.evaluate(() => window.monitorHarness.refreshToken());
  await expect(page.getByText("A Central de gravações está indisponível para esta sessão.")).toBeVisible();
  await expect(page.getByText("Outro cliente")).toHaveCount(0);
});
