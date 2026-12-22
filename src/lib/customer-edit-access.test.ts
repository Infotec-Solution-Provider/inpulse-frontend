import { describe, expect, it } from "vitest";
import { canFillCustomerField, type CustomerRegistrationAccess } from "./customer-edit-access";

describe("Permissões individuais da ficha", () => {
  const restricted: CustomerRegistrationAccess = {
    mode: "NULOS", editContacts: true, deleteContacts: false, admin: true,
  };
  it.each([undefined, null, "", " \t "])("permite preencher %j", value => {
    expect(canFillCustomerField(restricted, value)).toBe(true);
  });
  it.each(["nome", "0", 0, -1, false])("protege %j mesmo para administrador", value => {
    expect(canFillCustomerField(restricted, value)).toBe(false);
    expect(canFillCustomerField({ ...restricted, mode: "TOTAL" }, value)).toBe(true);
  });
  it("não permite editar sem confirmação do serviço", () => {
    expect(canFillCustomerField(null, null)).toBe(false);
    expect(canFillCustomerField(undefined, "")).toBe(false);
  });
});
