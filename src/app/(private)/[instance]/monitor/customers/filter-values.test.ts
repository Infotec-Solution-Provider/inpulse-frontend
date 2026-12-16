import { describe, expect, it } from "vitest";
import { emptyCrmDraft, emptyRepurchaseDraft, formatCrmDate, toCrmFilters, toRepurchaseFilters } from "./filter-values";

describe("Monitoria de clientes", () => {
  it("envia códigos ERP e localidades na forma original e ignora seleções desativadas por ausência", () => {
    const draft = emptyCrmDraft();
    draft.lookups.erpCodes = [{ id: "00013", label: "00013" }];
    draft.lookups.cities = [{ id: "Farroupilha", label: "Farroupilha" }];
    draft.lookups.states = [{ id: "RS", label: "RS" }];
    draft.lookups.segments = [{ id: "15", label: "Indústria" }];
    draft.lookups.operators = [{ id: "25", label: "Operador 25" }];
    draft.missing = ["operator"];
    draft.statuses.registrationStatus = "all";
    draft.statuses.commercialStatus = "prospect";
    draft.exceptions.erp = "exclude";
    draft.exceptions.state = "all";
    expect(toCrmFilters(draft)).toEqual({
      erpCodes: ["00013"],
      cities: ["Farroupilha"],
      states: ["RS"],
      segmentIds: [15],
      missing: ["operator"],
      commercialStatus: "prospect",
      exceptions: { erp: "exclude" },
    });
  });

  it("separa data de agenda, compra e resultado e serializa valores decimais", () => {
    const draft = emptyCrmDraft();
    draft.dates.scheduled = { from: "2026-12-15", to: null };
    draft.dates.lastPurchase = { from: null, to: "2026-12-16" };
    draft.dates.lastResult = { from: "2026-11-01", to: null };
    draft.money.potential = { min: "125,5", max: "" };
    draft.money.balance = { min: "", max: "0" };
    expect(toCrmFilters(draft)).toEqual({
      scheduledFrom: "2026-12-15", lastPurchaseTo: "2026-12-16", lastResultFrom: "2026-11-01",
      potentialMin: 125.5, balanceMax: 0,
    });
    draft.money.potential = { min: "125,500", max: "" };
    expect(() => toCrmFilters(draft)).toThrow("até duas casas decimais");
    draft.money.potential = { min: "125,5", max: "100" };
    expect(() => toCrmFilters(draft)).toThrow("menor ou igual");
  });

  it("envia a antecedência só na consulta a vencer e conserva a data civil do CRM", () => {
    const draft = emptyRepurchaseDraft();
    draft.erpCode = " 00023 ";
    draft.customer = { id: "23", label: "Cliente 23" };
    draft.scheduled = { from: "2026-12-01", to: "2026-12-16" };
    const expected = { customerId: 23, erpCode: "00023", scheduledFrom: "2026-12-01", scheduledTo: "2026-12-16" };
    expect(toRepurchaseFilters(draft, "overdue", 7)).toEqual({ ...expected, view: "overdue" });
    expect(toRepurchaseFilters(draft, "upcoming", 15)).toEqual({ ...expected, view: "upcoming", windowDays: 15 });
    expect(formatCrmDate("2026-12-16T01:02:03")).toBe("16/12/2026 às 01:02");
    draft.scheduled = { from: "2026-12-17", to: "2026-12-16" };
    expect(() => toRepurchaseFilters(draft, "upcoming", 15)).toThrow("Agenda");
  });
});
