import { expect, it } from "vitest";
import { crmScheduleInstant, civilTimeLabel } from "./window";

it("envia o instante que corresponde ao relógio do CRM mesmo na virada do dia", () => {
  expect(crmScheduleInstant("2026-12-15T22:15").toISOString()).toBe("2026-12-16T01:15:00.000Z");
  expect(civilTimeLabel("2026-12-15T22:15:00")).toBe("15/12/2026 às 22:15");
});
