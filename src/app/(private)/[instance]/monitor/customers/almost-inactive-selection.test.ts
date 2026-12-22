import { describe, expect, it } from "vitest";
import type { BatchItem } from "../telephony/schedule-batch";
import type { AlmostInactiveSchedule } from "./almost-inactive-data";
import { canCreate, checkSelectedCustomers, outsideDeadline, removeProcessed, toggleTarget, type Selection } from "./almost-inactive-selection";

const customer = { customerId: 42, inactivityDate: "2026-12-25" };
const result = (scheduleId: number, reason: string | null = null): BatchItem => ({
  customerId: 42, name: "Loja", scheduleId, reason, campaign: "Vendas", destination: "Ana", localAt: null,
});

describe("Clientes quase inativos · ações da Agenda", () => {
  it("só cria para cadastro ativo sem pendência, inclusive quando a data da ficha é inválida", () => {
    const undated: AlmostInactiveSchedule = {
      scheduleId: 10, scheduledAt: null, campaignId: null, campaignName: null, operatorId: null, operatorName: null, status: "undated",
    };
    expect(canCreate({ registration: "active", schedules: [] })).toBe(true);
    expect(canCreate({ registration: "active", schedules: [undated] })).toBe(false);
    expect(canCreate({ registration: "inactive", schedules: [] })).toBe(false);
  });

  it("mantém as fichas de um mesmo cliente independentes e retira apenas as processadas", () => {
    let selection: Selection = { mode: "schedules", targets: new Map() };
    for (const id of [1, 2, 21, 37, 42]) selection = toggleTarget(selection, id, customer);
    const preview = {
      items: [result(1), result(2, "SCHEDULE_BUSY"), result(21), result(37), result(42)],
      operationId: "op", version: "rev",
    };
    expect(() => checkSelectedCustomers(selection, preview)).not.toThrow();
    expect(removeProcessed(selection, "customers", [42])).toBe(selection);
    const partial = removeProcessed(selection, "schedules", [1, 21, 37, 42]);
    expect([...partial!.targets.keys()]).toEqual([2]);
    expect(removeProcessed(partial, "schedules", [2])).toBeNull();
    expect([...selection.targets.keys()]).toEqual([1, 2, 21, 37, 42]);
  });

  it("exige nova seleção se a ficha apta vier vinculada a outro cliente", () => {
    const selection: Selection = { mode: "schedules", targets: new Map([[1, customer]]) };
    const items = [{ ...result(1), customerId: 77 }];
    expect(() => checkSelectedCustomers(selection, { items, operationId: "op", version: "rev" })).toThrow("cliente da ficha mudou");
  });

  it.each([["customers", 50], ["schedules", 100]] as const)("limita o modo %s e permite desmarcar ao chegar ao limite", (mode, limit) => {
    let selection: Selection = { mode, targets: new Map() };
    for (let id = 1; id <= limit + 1; id++)
      selection = toggleTarget(selection, id, { ...customer, customerId: id });
    expect(selection.targets.size).toBe(limit);
    expect(selection.targets.has(limit + 1)).toBe(false);
    selection = toggleTarget(selection, 1, { ...customer, customerId: 1 });
    expect(selection.targets.size).toBe(limit - 1);
  });

  it("avisa a partir da meia-noite do dia da inatividade pelo horário civil do CRM", () => {
    expect(outsideDeadline("", customer.inactivityDate)).toBe(false);
    expect(outsideDeadline("2026-12-24T23:59:59", customer.inactivityDate)).toBe(false);
    expect(outsideDeadline("2026-12-25T00:00", customer.inactivityDate)).toBe(true);
    expect(outsideDeadline("2026-12-26T00:00:00", customer.inactivityDate)).toBe(true);
  });
});
