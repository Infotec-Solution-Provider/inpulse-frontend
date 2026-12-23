import { describe, expect, it } from "vitest";
import {
  createEmptyCustomerBusinessFilters,
  type StartChatBusinessFilters,
} from "@/lib/types/customer-business-filters";
import {
  filterCounts,
  filtersWithPresets,
  toContactFilters,
  validateFilters,
  withoutPurchaseMetrics,
} from "./start-chat-filter-values";

const build = (fields: Partial<StartChatBusinessFilters> = {}) => ({
  ...createEmptyCustomerBusinessFilters(),
  ...fields,
});

describe("Critérios de Iniciar conversa", () => {
  it("conta cada faixa uma vez e separa as abas", () => {
    const f = build({
      hasCustomer: false,
      chatStatus: "available",
      ddd: "51",
      idleDays: "never",
      scheduleWindow: "today",
      scheduledFor: "mine",
      ATIVO: "SIM",
      ownerIds: "none",
      lastResults: [
        { id: "-1", label: null },
        { id: "2", label: null },
      ],
      PESSOA: "FIS",
      loyaltyOperatorIds: [1],
      cityPairs: ["RS:Porto Alegre"],
      states: ["RS"],
      zipFrom: "90000000",
      zipTo: "99999999",
      neighborhood: "Centro",
      purchaseFrom: "2025-01-01",
      purchaseTo: "2025-12-31",
      spendMin: "0",
      spendMax: "50",
      ordersMin: "1",
      ticketMin: "0",
      noPurchaseDays: "7",
    });
    expect(filterCounts(f)).toEqual({
      attendance: 4,
      schedule: 2,
      customer: 5,
      location: 4,
      purchases: 5,
    });
  });
  it("mantém os filtros manuais ao desativar os atalhos", () => {
    const f = build({
      phone: " 555 ",
      purchaseStatus: "with_purchases",
      purchaseFrom: "2023-01-01",
      spendMin: "10",
      ticketMax: "15",
      ordersMin: "0",
      noPurchaseDays: "10",
      loyaltyOperatorIds: [10],
    });
    expect(filtersWithPresets(f, true, true)).toEqual(build({ phone: " 555 " }));
    expect(filtersWithPresets(f, false, false)).toEqual(f);
    expect(withoutPurchaseMetrics(f)).toEqual(
      build({
        phone: " 555 ",
        purchaseStatus: "with_purchases",
        purchaseFrom: "2023-01-01",
        loyaltyOperatorIds: [10],
      }),
    );
    expect(f.ordersMin).toBe("0");
  });
  it("aceita moeda brasileira, CEP com separador e pedido zero, separando telefone do cliente e contato", () => {
    const f = build({
      spendMin: "1.020,15",
      spendMax: "2.000",
      ticketMax: "123.45",
      zipFrom: "01234-567",
      ordersMax: "0",
      phone: " 555 ",
    });
    expect(validateFilters(f)).toBeNull();
    const dto = toContactFilters(f);
    expect(dto).toMatchObject({
      spendMin: "1020.15",
      spendMax: "2000",
      ticketMax: "123.45",
      zipFrom: "01234567",
      ordersMax: "0",
      customerPhone: "555",
    });
    expect(dto).not.toHaveProperty("phone");
  });
  it.each<Partial<StartChatBusinessFilters>>([
    { hasCustomer: false, ownerIds: "none" },
    { hasCustomer: false, states: ["RS"] },
    { hasCustomer: false, spendMin: "0" },
    { chatStatus: "mine", agentId: "3" },
    { chatStatus: "others", agentId: "2" },
    { walletId: "none", idleDays: "never" },
    { chatStatus: "available", agentId: "1" },
    { scheduleWindow: "none", scheduledFor: "mine" },
    { idleDays: "36501" },
    { noPurchaseDays: "0" },
    { ddd: "00" },
    { zipFrom: "123" },
    { zipFrom: "91230000", zipTo: "01230000" },
    { ordersMax: "-1" },
    { ordersMin: "1.2" },
    { ticketMin: "1,245" },
    { spendMin: "1.000,00", spendMax: "999,99" },
  ])("impede critérios incompatíveis ou inválidos %o", (f) => {
    expect(validateFilters(build(f), 2)).toBeTruthy();
  });
  it("não exige cliente para retorno de WhatsApp, DDD ou histórico", () => {
    expect(
      validateFilters(
        build({
          hasCustomer: false,
          scheduleWindow: "next7",
          scheduledFor: "mine",
          ddd: "55",
          idleDays: "1",
        }),
      ),
    ).toBeNull();
  });
});
