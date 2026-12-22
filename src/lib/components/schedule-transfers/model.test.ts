import { describe, it, expect } from "vitest";
import {
  pageSelection,
  selectRows,
  eligibleForReturn,
  scheduledCount,
  toStamp,
  dateText,
  failure,
  assignmentName,
  customerBreakdown,
  customerFilter,
  deadlineImpact,
  itemMatches,
} from "./model";
import type {
  Assignment,
  Transfer,
  HistoryItem,
  HistoryRow,
} from "@/lib/sdk-local/schedule-transfers";
describe("Transferência de agendamentos", () => {
  it("separa os clientes confirmados dos agendamentos em outras páginas e no filtro", () => {
    const marked = [1, 1, 1, 2, 2].map((customerId, id) => ({ id, customerId }));
    expect(customerBreakdown(marked, [{ id: 2 }])).toEqual({ inside: 2, outside: 3 });
    expect(customerBreakdown(marked, [])).toEqual({ inside: 5, outside: 0 });
    expect(customerFilter([])).toEqual({});
    expect(
      customerFilter(Array.from({ length: 101 }, (_, i) => ({ id: i + 1 }))).customerIds,
    ).toHaveLength(101);
    expect(selectRows(marked, [marked[0]], false)).toHaveLength(4);
  });
  it("confere cliente, operador e programação no mesmo item", () => {
    const transfer = { sourceId: 1, scheduledIds: [1, 3] } as Transfer;
    const items = [1, 2, 3].map(
      (id) =>
        ({ id, customerId: id === 3 ? 2 : 1, destinationId: id === 1 ? 4 : 5 }) as HistoryItem,
    );
    const matches = (operatorId: number) =>
      itemMatches(transfer, { operatorId, scheduled: true }, [{ id: 1 }]);
    expect(items.filter(matches(5))).toEqual([]);
    expect(items.filter(matches(4))).toEqual([items[0]]);
    expect(items.filter(matches(1))).toEqual([items[0]]);
  });
  it("soma as pendências do lote e recusa um resumo incompleto", () => {
    const lot = (n: number, m: number) => {
      const scheduledIds = Array.from({ length: n }, (_, i) => i + 1);
      return {
        scheduledCount: n,
        scheduledIds,
        matchingScheduledIds: scheduledIds.slice(0, m),
        returnAt: "2027-01-01 10:00:00",
      } as HistoryRow;
    };
    const a = lot(10, 3),
      b = lot(4, 2);
    expect(deadlineImpact([a])).toEqual({ total: 10, inside: 3, outside: 7 });
    expect(deadlineImpact([a, b])).toEqual({ total: 14, inside: 5, outside: 9 });
    expect(deadlineImpact([{ ...a, matchingScheduledIds: [9, 10, 11] }])).toBeNull();
    expect(deadlineImpact([{ ...a, scheduledCount: 9 }])).toBeNull();
  });
  it("mantém a seleção de outras páginas sem ultrapassar o limite", () => {
    const page = (offset: number) => Array.from({ length: 50 }, (_, i) => ({ id: offset + i }));
    const one = page(1),
      two = page(51),
      three = page(101);
    const selected = selectRows(one, two, true);
    expect(pageSelection(selected, one)).toMatchObject({
      all: true,
      elsewhere: 50,
      overLimit: false,
    });
    expect(pageSelection(selected, three)).toMatchObject({ overLimit: true, elsewhere: 100 });
    expect(selectRows(selected, three, true)).toEqual(selected);
    expect(selectRows(selected, two, false)).toEqual(one);
    expect(pageSelection(selectRows(selected, [one[0]], false), one).some).toBe(true);
  });
  it("mantém a hora civil inclusive na virada do dia", () => {
    expect(toStamp("2026-12-31T23:59")).toBe("2026-12-31 23:59:00");
    expect(dateText("2027-01-01 00:01:00")).toBe("01/01/2027 às 00:01");
    expect(dateText(null)).toBe("—");
  });
  it("preserva regras diferentes na prorrogação em lote", () => {
    const items = [
      "pending",
      "pending",
      "rescheduled",
      "rescheduled",
      "moved",
      "returned",
      "completed",
      "busy",
    ].map((status) => ({ status }) as HistoryItem);
    expect(scheduledCount({ includeRescheduled: true } as Transfer, items)).toBe(5);
    expect(scheduledCount({ includeRescheduled: false } as Transfer, items)).toBe(3);
    expect(items.filter(eligibleForReturn)).toHaveLength(4);
  });
  it("distingue a fila pública de um destino ausente", () => {
    expect(assignmentName({ destinationId: 0 } as Assignment)).toBe("Agenda Pública");
    expect(assignmentName({ destinationId: null } as Assignment)).toBe("Sem destino");
  });
  it("evita repetir comandos incertos mesmo com conflito HTTP", () => {
    const conflict = (outcome?: string) =>
      new Error("regra", {
        cause: {
          isAxiosError: true,
          response: { status: 409, data: { message: "Revisar", outcome } },
        },
      });
    expect(failure(conflict())).toMatchObject({ message: "Revisar", notCommitted: true });
    expect(failure(conflict("UNKNOWN")).notCommitted).toBe(false);
    expect(failure(new Error()).notCommitted).toBe(false);
  });
  it("só reconhece a ausência definitiva do comprovante com o erro específico", () => {
    const code = "CRM_SCHEDULE_TRANSFER_NOT_FOUND";
    const receipt = (status: number, outcome?: string, errorCode = code) =>
      failure({
        isAxiosError: true,
        response: { status, data: { code: errorCode, outcome } },
      }).missingReceipt;
    expect(receipt(404)).toBe(true);
    expect(receipt(404, "NOT_COMMITTED")).toBe(true);
    expect(receipt(404, "UNKNOWN")).toBe(false);
    expect(receipt(404, undefined, "NOT_FOUND")).toBe(false);
    expect(receipt(503)).toBe(false);
  });
});
