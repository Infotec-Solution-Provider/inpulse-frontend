import { expect, type Page } from "@playwright/test";
import type { CustomerContactDetail } from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal.types";

export async function mockCustomerDetail(page: Page) {
  const customer = {
    CODIGO: 57, RAZAO: "Loja Exemplo", ATIVO: "SIM", PESSOA: "JUR",
    FANTASIA: "Loja", AREA1: null as number | null, FONE1: null as string | null,
    AREA2: null as number | null, FONE2: null as string | null,
  };
  const contacts: Partial<CustomerContactDetail>[] = [];
  const writes: Record<string, string | number | null>[] = [];
  const contactWrites: { method: string; data: Partial<CustomerContactDetail> }[] = [];
  const result = { writes, contactWrites, rejectSave: false };
  const detail = {
    registrationAccess: { mode: "TOTAL", editContacts: true, deleteContacts: false, admin: false },
    campaign: { code: null, name: null, firstName: null },
    campaigns: [],
    group: { code: null, description: null },
    origin: { code: null, description: null },
    media: { code: null, name: null },
    segment: { code: null, name: null },
    operator: { code: null, name: null },
    contacts,
    callHistory: [],
    purchases: [],
    schedules: [],
    metadata: {
      purchaseItems: { mapped: false, tableName: null },
      customNameFieldMapped: false,
    },
  };

  await page.route(/\/api\/customers\/(57|-1)\/full$/, (route) => {
    const record = route.request().url().endsWith("/-1/full")
      ? { CODIGO: -1, RAZAO: "Cliente padrão" }
      : customer;
    return route.fulfill({ json: { data: { ...detail, customer: record } } });
  });
  await page.route("**/api/customers/57", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("PATCH");
    const data = request.postDataJSON();
    writes.push(data);
    if (result.rejectSave) {
      return route.fulfill({ status: 400, json: { message: "Telefone recusado no cadastro de teste." } });
    }
    Object.assign(customer, data);
    return route.fulfill({ status: 201, json: { data: customer } });
  });
  await page.route(/\/api\/customers\/57\/contacts(?:\/91)?$/, (route) => {
    const request = route.request();
    const method = request.method();
    const data = request.postDataJSON();
    contactWrites.push({ method, data });
    if (method === "POST") {
      contacts.push({ CODIGO: "91", CLIENTE: 57, ...data });
      return route.fulfill({ status: 201, json: { data: contacts[0] } });
    }
    expect(method).toBe("PATCH");
    Object.assign(contacts[0], data);
    return route.fulfill({ json: { data: contacts[0] } });
  });
  await page.route("**/api/telephony/recordings/status", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  return result;
}
