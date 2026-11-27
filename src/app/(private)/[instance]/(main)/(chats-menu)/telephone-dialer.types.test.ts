import { describe, expect, it } from "vitest";
import type { CustomerTelephonySchedule } from "@/lib/sdk-local";
import { mapTelephonyScheduleToQueueItem } from "./telephone-dialer.types";
const schedule = (fields: Partial<CustomerTelephonySchedule>) =>
  ({
    CODIGO: 1,
    CLIENTE: 7,
    CLIENTE_RAZAO: "Cliente",
    DT_AGENDAMENTO: "2026-11-03 10:00:00",
    ...fields,
  }) as CustomerTelephonySchedule;
describe("campaign queue phone projection", () => {
  it("offers only the current numbers and descriptions from the customer", () => {
    const item = mapTelephonyScheduleToQueueItem(
      schedule({
        FONE1: "11911112222", DESC_FONE1: "Antigo",
        CLIENTE_FONE1: "1133334444", CLIENTE_FONE4: "11999998888",
        CLIENTE_DESC_FONE4: "Contato alternativo",
      }),
    );
    expect(item.phoneOptions).toEqual([
      { key: "FONE1", phone: "1133334444", description: null },
      { key: "FONE4", phone: "11999998888", description: "Contato alternativo" },
    ]);
  });
  it("does not repeat the same number in two customer slots", () => {
    const item = mapTelephonyScheduleToQueueItem(
      schedule({ CLIENTE_FONE1: "11999998888", CLIENTE_FONE4: "11999998888" }),
    );
    expect(item.phone).toBe("11999998888");
    expect(item.phoneOptions).toHaveLength(1);
  });
  it("uses a valid fourth phone when the first slot is not dialable", () => {
    const item = mapTelephonyScheduleToQueueItem(schedule({ CLIENTE_FONE1: "101", CLIENTE_FONE4: "11999998888" }));
    expect(item.phone).toBe("11999998888");
    expect(item.phoneOptions.map((option) => option.key)).toEqual(["FONE4"]);
  });
  it("only preselects the redial destination while it belongs to the customer", () => {
    const fields = { CLIENTE_FONE1: "11988887777", CLIENTE_FONE2: "11977776666" };
    expect(mapTelephonyScheduleToQueueItem(schedule({
      ...fields, CLIENTE_FONE_PREFERIDO: fields.CLIENTE_FONE2,
    })).phone).toBe(fields.CLIENTE_FONE2);
    expect(mapTelephonyScheduleToQueueItem(schedule({
      ...fields, CLIENTE_FONE_PREFERIDO: "11999999999",
    })).phone).toBe(fields.CLIENTE_FONE1);
  });
});
