import { describe, expect, it } from "vitest";
import { canSaveReview, customerFields, suggestionTab } from "./flow-customer-fields";

describe("Revisão de formulários na ficha CRM", () => {
  const fields = [{ crm: "EMAIL", label: "E-mail", value: "novo@example.org" }];
  const changes = { EMAIL: fields[0]!.value };
  const original = { EMAIL: "antigo@example.org", WEBSITE: null };
  const review = { customerId: 10, review: fields };

  it("encaminha somente campos autorizados à seção correspondente", () => {
    expect(suggestionTab("EMAIL")).toBe("origin");
    expect(suggestionTab("CEP")).toBe("address");
    expect(suggestionTab("FONE1")).toBe("phones");
    expect(suggestionTab("FANTASIA")).toBe("main");
    for (const key of ["__proto__", "CODIGO", "ATIVO", "OBS_ADMIN"]) expect(suggestionTab(key)).toBeNull();
    for (const key of Object.keys(customerFields)) expect(suggestionTab(key)).not.toBeNull();
  });
  it("impede salvar após mudança de valor, de vínculo ou de permissão", () => {
    expect(canSaveReview(10, original, original, fields, changes, review)).toBe(true);
    expect(canSaveReview(10, original, { ...original, WEBSITE: "site" }, fields, changes, review)).toBe(true);
    expect(canSaveReview(10, original, changes, fields, changes, review)).toBe(false);
    expect(canSaveReview(20, original, original, fields, changes, review)).toBe(false);
    expect(canSaveReview(10, original, original, fields, changes, null)).toBe(false);
    expect(canSaveReview(10, original, original, fields, changes, { ...review, review: [] })).toBe(false);
  });
});
