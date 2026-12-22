import { expect, test } from "@playwright/test";

for (const mode of ["BLOQUEAR", "CONFIRMAR", "SOLICITAR"]) {
  test(`finalização do WhatsApp com retorno no CRM • ${mode}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-13T16:00:00.000Z"));
    await page.goto(`/tests/telephony-finish/index.html?whatsapp&recompra=${mode}`);
    await page.getByRole("combobox", { name: /^Resultado/ }).click();
    await page.getByRole("option", { name: "Agendar retorno" }).click();
    await page.getByRole("button", { name: "14 0 ag.", exact: true }).click();
    await page.getByLabel("Horário exato").fill("10:30");
    await page.getByRole("button", { name: "Finalizar", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Agendamento fora do período de recompra" });
    await expect(dialog).toBeVisible();
    const body = page.locator("body");
    await expect(body).not.toHaveAttribute("data-closed", "true");
    if (mode === "BLOQUEAR") {
      await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
      await expect(page.getByLabel("Horário exato")).toHaveValue("10:30");
      await expect(body).not.toHaveAttribute("data-closed", "true");
      return;
    }
    const request = mode === "SOLICITAR";
    if (request) await dialog.getByLabel(/Motivo da solicitação/).fill("  Cliente pediu  ");
    await dialog.getByRole("button", { name: request ? "Solicitar aprovação" : "Confirmar agendamento" }).click();
    await expect(body).toHaveAttribute("data-closed", "true");
    await expect(body).toHaveAttribute("data-repurchase", JSON.stringify({
      confirmed: true, ...(request && { reason: "Cliente pediu" }),
    }));
    await expect(body).toHaveAttribute("data-instant", "2026-11-14T13:30:00.000Z");
  });
}
