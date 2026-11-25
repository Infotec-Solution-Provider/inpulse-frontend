import { expect, test } from "@playwright/test";
import type {} from "./doubles";

test("admin saves dialing parameters with leading zeros and an immediate next call", async ({ page }) => {
  await page.goto("/tests/telephony/settings.html");
  const ddd = page.getByLabel("DDD local");
  const carrier = page.getByLabel("Código da operadora");
  const interval = page.getByLabel("Intervalo entre chamadas (segundos)");
  const save = page.getByRole("button", { name: "Salvar parâmetros" });

  await expect(ddd).toHaveValue("51");
  await expect(carrier).toHaveValue("");
  await expect(interval).toHaveValue("5");
  await ddd.fill("01");
  await expect(save).toBeDisabled();
  await ddd.fill("11");
  await carrier.fill("00");
  await interval.fill("");
  await expect(save).toBeDisabled();
  await interval.fill("0");
  await save.click();
  await expect(page.getByText("Parâmetros de discagem salvos.")).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.dialingParameters))
    .toEqual({ localDdd: "11", carrier: "00", intervalSeconds: 0 });
  await expect(carrier).toHaveValue("00");
  await expect(save).toBeDisabled();
});

test("admin edits WebRTC and TURN settings and reloads saved values", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/tests/telephony/settings.html");
  await expect(page.getByLabel("Habilitar telefonia web")).not.toBeChecked();
  await page.getByLabel("Habilitar telefonia web").check();
  await page.getByLabel("Endereço WSS", { exact: true }).fill("wss://pbx.example.test/ws");
  await page.getByLabel("Domínio SIP", { exact: true }).fill("pbx.example.test");
  await page.getByText("Rede e servidores STUN/TURN (opcional)", { exact: true }).click();
  await page.getByRole("button", { name: "Adicionar servidor STUN/TURN" }).click();
  await page
    .getByLabel("Endereços STUN/TURN 1")
    .fill("turn:relay.example.test:3478\n turns:relay.example.test:5349 ");
  await page.getByLabel("Usuário TURN 1").fill("test-user");
  await page.getByLabel("Senha TURN 1").fill("test-only");
  await expect(page.getByLabel("Senha TURN 1")).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Salvar telefonia web" }).click();
  await expect(page.getByRole("alert")).toContainText("Telefonia web salva");
  expect(await page.evaluate(() => window.phoneHarness.settings)).toEqual({
    enabled: true,
    allowAutoAnswer: false,
    mode: "direct",
    websocketUrl: "wss://pbx.example.test/ws",
    domain: "pbx.example.test",
    pbxAddress: "",
    iceServers: [
      {
        urls: ["turn:relay.example.test:3478", "turns:relay.example.test:5349"],
        username: "test-user",
        credential: "test-only",
      },
    ],
  });
  await page.getByLabel("Domínio SIP", { exact: true }).fill("unsaved.test");
  await page.getByRole("button", { name: "Atualizar telefonia web" }).click();
  await expect(page.getByLabel("Domínio SIP", { exact: true })).toHaveValue("pbx.example.test");
  await page.screenshot({ path: "test-results/telephony-settings.png", fullPage: true });
  await page.getByLabel("Habilitar telefonia web").uncheck();
  await page.getByRole("button", { name: "Remover servidor 1" }).click();
  await page.getByRole("button", { name: "Salvar telefonia web" }).click();
  await expect.poll(() => page.evaluate(() => window.phoneHarness.settings.enabled)).toBe(false);
  expect(await page.evaluate(() => window.phoneHarness.settings.iceServers)).toEqual([]);
});

test("read failures block writes and ambiguous saves require reload", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/tests/telephony/settings.html?settings-load-error");
  await expect(page.getByRole("alert")).toContainText("Não foi possível carregar");
  await expect(page.getByRole("button", { name: "Salvar telefonia web" })).toBeDisabled();
  expect(await page.evaluate(() => window.phoneHarness.settingsSaveCount)).toBe(0);
  await page.evaluate(() => {
    window.phoneHarness.settingsLoadError = false;
  });
  await page.getByRole("button", { name: "Atualizar telefonia web" }).click();
  await page.getByLabel("Domínio SIP", { exact: true }).fill("changed.test");
  await expect(page.getByRole("button", { name: "Salvar telefonia web" })).toBeEnabled();
  await page.evaluate(() => {
    window.phoneHarness.settingsSaveError = true;
  });
  await page.getByRole("button", { name: "Salvar telefonia web" }).click();
  await expect(page.getByRole("alert")).toContainText("Não foi possível confirmar");
  await expect(page.getByRole("button", { name: "Salvar telefonia web" })).toBeDisabled();
  expect(await page.evaluate(() => window.phoneHarness.settingsSaveCount)).toBe(1);
  await page.getByRole("button", { name: "Atualizar telefonia web" }).click();
  await expect(page.getByLabel("Domínio SIP", { exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Salvar telefonia web" })).toBeDisabled();
});

test("gateway mode is offered only when the server has it and saves the PBX address", async ({
  page,
}) => {
  const gatewayOption = /Via gateway in\.pulse/;
  await page.goto("/tests/telephony/settings.html");
  await expect(page.getByLabel(gatewayOption)).toBeDisabled();
  await page.goto("/tests/telephony/settings.html?gateway");
  await page.getByLabel("Habilitar telefonia web").check();
  await page.getByLabel(gatewayOption).check();
  await expect(page.getByLabel("Endereço WSS", { exact: true })).toBeHidden();
  await page.getByLabel("Endereço SIP da central", { exact: true }).fill("172.22.75.124");
  await expect(page.getByText("mesmo ramal não pode ficar")).toBeVisible();
  await page.getByRole("button", { name: "Salvar telefonia web" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Telefonia web salva" })).toBeVisible();
  expect(await page.evaluate(() => window.phoneHarness.settings)).toEqual({
    enabled: true,
    allowAutoAnswer: false,
    mode: "gateway",
    websocketUrl: "",
    domain: "",
    pbxAddress: "172.22.75.124",
    iceServers: [],
  });
  await page.screenshot({ path: "test-results/telephony-settings-gateway.png", fullPage: true });
  await page.getByLabel(/Direta com a central/).check();
  await expect(page.getByLabel("Endereço WSS", { exact: true })).toBeVisible();
});
