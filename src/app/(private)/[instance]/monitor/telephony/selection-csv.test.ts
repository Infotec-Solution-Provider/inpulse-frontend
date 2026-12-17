import { describe, expect, it } from "vitest";
import { csvContent } from "@/lib/reports/filters";
import type { TelephonyMonitorItem } from "./types";
import { selectedTelephonyRows } from "./selection-csv";

function item(id: number, name: string): TelephonyMonitorItem {
  return {
    id: `schedule:${id}`, kind: "schedules",
    customer: { id, name, tradeName: null, document: null, phone: null, operatorId: null,
      operatorName: null, state: null, city: null, neighborhood: null },
    schedule: { id, at: "2026-12-17 09:00:00", campaignId: null, campaignName: null, operatorName: null },
    call: null,
    metrics: { lastPurchaseAt: null, lastContactAt: null, nextRepurchaseAt: null,
      monthCalls: 0, monthContacts: 0, neverWorked: false },
  };
}

describe("CSV da seleção da agenda", () => {
  it("exporta somente os IDs selecionados, inclusive os guardados de outra página", () => {
    const snapshots = new Map([[1, item(1, "Primeira página")], [2, item(2, "Outra página")], [3, item(3, "Não selecionado")]]);
    const rows = selectedTelephonyRows(new Set([1, 2]), snapshots, "schedules");
    expect(rows.map(row => row[1])).toEqual(["Primeira página", "Outra página"]);
  });

  it("recusa gerar arquivo incompleto ou com registro de outra seleção", () => {
    expect(() => selectedTelephonyRows(new Set([1, 2]), new Map([[1, item(1, "Um")]]), "schedules")).toThrow(/toda a seleção/);
    expect(() => selectedTelephonyRows(new Set([1]), new Map([[1, item(2, "Outro")]]), "schedules")).toThrow(/toda a seleção/);
  });

  it("usa a proteção CSV contra fórmulas do sistema de relatórios", () => {
    const rows = selectedTelephonyRows(new Set([1]), new Map([[1, item(1, '=HYPERLINK("x")')]]), "schedules");
    expect(csvContent(["cliente"], rows)).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
