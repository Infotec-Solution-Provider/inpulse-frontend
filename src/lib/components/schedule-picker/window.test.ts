import { expect, it } from "vitest";
import { callWindowReason, crmScheduleInstant, civilTimeLabel, windowReason } from "./window";

it("envia o instante que corresponde ao relógio do CRM mesmo na virada do dia", () => {
  expect(crmScheduleInstant("2026-12-15T22:15").toISOString()).toBe("2026-12-16T01:15:00.000Z");
  expect(civilTimeLabel("2026-12-15T22:15:00")).toBe("15/12/2026 às 22:15");
});

it("distingue a distância entre ligações da ocupação usada na geração de campanhas", () => {
  expect(callWindowReason("OCCUPIED")).toContain("15 minutos");
  expect(windowReason("OCCUPIED")).toContain("compromisso neste horário");
  expect(callWindowReason("DAILY_LIMIT")).toBe(windowReason("DAILY_LIMIT"));
});
