import { describe, expect, it } from "vitest";
import { templatePayload, templatePreview, type TemplateDraft } from "./template-form";

const draft: TemplateDraft = {
  name: "entrega",
  language: "pt_BR",
  category: "UTILITY",
  body: "Pedido {{2}} de {{1}}. Confira sua entrega, {{1}}.",
  examples: { "1": "Ana", "2": "123" },
};

describe("Meta template form", () => {
  it("uses numeric order for examples and replaces repeated parameters in the preview", () => {
    expect(templatePayload(draft)).toMatchObject({ examples: ["Ana", "123"] });
    expect(templatePreview(draft)).toBe("Pedido 123 de Ana. Confira sua entrega, Ana.");
  });

  it("blocks skipped positions and missing examples", () => {
    expect(templatePayload({ ...draft, body: "Olá {{2}}!" })).toMatch(/sequência/);
    expect(templatePayload({ ...draft, examples: { "1": "Ana" } })).toMatch(/exemplo/);
    expect(templatePayload({ ...draft, body: "Olá {{nome}}!" })).toMatch(/numeradas/);
  });

  it("counts Unicode code points consistently with the backend", () => {
    expect(templatePayload({ ...draft, body: "😊".repeat(1024) })).toMatchObject({ examples: [] });
    expect(templatePayload({ ...draft, body: "😊".repeat(1025) })).toMatch(/1.024/);
  });
});
