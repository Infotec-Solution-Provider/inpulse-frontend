import { describe, expect, it, vi } from "vitest";
import {
  countCustomerBusinessFilters,
  createEmptyCustomerBusinessFilters,
} from "../types/customer-business-filters";
import WhatsappClient from "./whatsapp.client";

describe("Filtros de Iniciar conversa", () => {
  it("envia vínculo negativo, operadores, resultados e intervalos inclusive quando começam em zero", async () => {
    const client = new WhatsappClient("http://fixture.invalid");
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: {} });
    await client.getContactsWithCustomer({
      hasCustomer: false,
      ddd: "51",
      chatStatus: "available",
      idleDays: "never",
      scheduleWindow: "today",
      scheduledFor: "mine",
    });
    const selected = {
      walletId: "none",
      agentId: "2",
      ownerIds: "-2",
      ATIVO: "SIM",
      PESSOA: "JUR",
      zipFrom: "00100100",
      zipTo: "99999999",
      neighborhood: "São José",
      noPurchaseDays: "90",
      spendMin: "0",
      spendMax: "1500.90",
      ticketMin: "0",
      ticketMax: "80",
      ordersMin: "0",
      ordersMax: "3",
    };
    await client.getContactsWithCustomer({ ...selected, lastResultIds: ["-1", "7"] });
    const sent = get.mock.calls.map(([url]) =>
      Object.fromEntries(new URL(url, "http://fixture.invalid").searchParams),
    );
    expect(sent).toEqual([
      {
        hasCustomer: "false",
        ddd: "51",
        chatStatus: "available",
        idleDays: "never",
        scheduleWindow: "today",
        scheduledFor: "mine",
      },
      { ...selected, lastResultIds: "-1,7" },
    ]);
  });

  it("combina UF e município com o restante da busca, separando os dois telefones", async () => {
    const client = new WhatsappClient("http://fixture.invalid");
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: {} });
    const cities = ["AL:Água Branca", "PI:Água Branca", "RS:Não-Me-Toque"];
    const states = ["AL", "PI", "RS"];
    const filters = { ...createEmptyCustomerBusinessFilters(), states, cityPairs: cities };
    expect(countCustomerBusinessFilters(filters)).toBe(2);
    const ids = {
      groupIds: [1, 2],
      mediaIds: [0],
      originIds: [-1],
      positionIds: [7],
      brandIds: [4],
      unitIds: [3],
    };
    await client.getContactsWithCustomer({
      ...ids,
      states,
      cityPairs: cities,
      customerPhone: "123",
      phone: "456",
      customerEmail: "@empresa.com",
      salesStage: "repurchase",
      page: 2,
    });
    const url = new URL(get.mock.calls[0][0], "http://fixture.invalid");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      groupIds: "1,2",
      mediaIds: "0",
      originIds: "-1",
      positionIds: "7",
      brandIds: "4",
      unitIds: "3",
      states: "AL,PI,RS",
      cityPairs: cities.join("|"),
      phone: "456",
      customerPhone: "123",
      customerEmail: "@empresa.com",
      salesStage: "repurchase",
      page: "2",
    });
  });

  it("omite campos vazios ao limpar", async () => {
    const client = new WhatsappClient("http://fixture.invalid");
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: {} });
    await client.getContactsWithCustomer({
      states: [],
      cityPairs: [],
      groupIds: [],
      customerPhone: "",
    });
    expect(get.mock.calls[0][0]).toBe("/api/whatsapp/contacts/customer");
  });
});
