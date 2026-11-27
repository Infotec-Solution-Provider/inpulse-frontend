import { describe, expect, it } from "vitest";
import { recordId, recordPath, recordReturnPath } from "./record-links";

describe("endereços de cadastro", () => {
  it("separa códigos iguais de tipos, clientes e empresas diferentes", () => {
    expect(recordPath("odim", { kind: "user", id: 17 })).toBe("/odim/users/17");
    expect(recordPath("odim", { kind: "whatsapp-contact", id: 17 })).toBe("/odim/contacts/17");
    expect(recordPath("odim", { kind: "customer-contact", id: "17", customerId: 8 })).toBe("/odim/customers/8/contacts/17");
    expect(recordPath("suprimaxxi", { kind: "customer", id: 17 }, true)).toBe("/suprimaxxi/crm-customers/17");
    expect(recordPath("odim", { kind: "customer-contact", id: 17 })).toBeNull();
  });

  it("aceita identificadores canônicos e descarta referências do sistema ou malformadas", () => {
    expect(recordId("123")).toBe(123);
    for (const id of [null, 0, -1, 2.5, "001", "1e3", " 1", "1/2", 2147483648]) expect(recordId(id)).toBeNull();
  });

  it("retorna do login apenas para um cadastro da mesma empresa", () => {
    expect(recordReturnPath("/odim/customers/8/contacts/17", "odim")).toBe("/odim/customers/8/contacts/17");
    for (const path of ["/nova/odim/users/17", "//other/odim/users/17", "/suprimaxxi/users/17", "/odim/users/17?x=1", "/odim/users/17/extra", "/odim/reports/17", "/odim/contacts/../users/17"]) {
      expect(recordReturnPath(path, "odim")).toBeNull();
    }
  });
});
