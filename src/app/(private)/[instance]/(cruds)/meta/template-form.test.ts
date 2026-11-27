import { describe, expect, it } from "vitest";
import {
  insertTemplateVariable,
  removeTemplateVariable,
  templatePayload,
  templatePreview,
  updateTemplateBody,
  updateTemplateVariableSource,
  type TemplateDraft,
} from "./template-form";

const draft: TemplateDraft = {
  name: "entrega",
  language: "pt_BR",
  category: "UTILITY",
  body: "Pedido {{2}} de {{1}}. Confira sua entrega, {{1}}.",
  variables: { "1": { example: "Ana" }, "2": { example: "123" } },
};

describe("Meta template form", () => {
  it("uses numeric order for examples and replaces repeated parameters in the preview", () => {
    expect(templatePayload(draft)).toMatchObject({ examples: ["Ana", "123"], variableSources: ["manual", "manual"] });
    expect(templatePreview(draft)).toBe("Pedido 123 de Ana. Confira sua entrega, Ana.");
  });

  it("blocks skipped positions and missing examples", () => {
    expect(templatePayload({ ...draft, body: "Olá {{2}}!" })).toMatch(/sequência/);
    expect(templatePayload({ ...draft, variables: { "1": { example: "Ana" } } })).toMatch(/exemplo/);
    expect(templatePayload({ ...draft, body: "Olá {{nome}}!" })).toMatch(/numeradas/);
  });

  it("counts Unicode code points consistently with the backend", () => {
    expect(templatePayload({ ...draft, body: "😊".repeat(1024) })).toMatchObject({ examples: [] });
    expect(templatePayload({ ...draft, body: "😊".repeat(1025) })).toMatch(/1.024/);
  });

  it("inserts in the selected text and keeps sources and examples attached to repeated variables", () => {
    const body = "Olá nome! Pedido {{1}} para {{2}}. Confira o pedido {{1}}.";
    const typed = updateTemplateBody(draft, body);
    const configured = updateTemplateVariableSource(typed, "2", "contato_primeiro_nome");
    const { draft: inserted, caret } = insertTemplateVariable(configured, "saudação_tempo", { start: 4, end: 8 });
    expect(inserted.body).toBe("Olá {{1}}! Pedido {{2}} para {{3}}. Confira o pedido {{2}}.");
    expect(caret).toBe("Olá {{1}}".length);
    expect(templatePayload(inserted)).toMatchObject({
      examples: ["Bom dia", "Ana", "123"], variableSources: ["saudação_tempo", "manual", "contato_primeiro_nome"],
    });

    const removed = removeTemplateVariable(inserted, "2");
    expect(removed.body).toBe("Olá {{1}}! Pedido  para {{2}}. Confira o pedido .");
    expect(templatePayload(removed)).toMatchObject({
      examples: ["Bom dia", "123"], variableSources: ["saudação_tempo", "contato_primeiro_nome"],
    });
  });

  it("keeps manually typed placeholders and discards metadata once a variable disappears", () => {
    const configured = updateTemplateVariableSource(draft, "2", "atendente_nome");
    const edited = updateTemplateBody(configured, "Olá {{1}}!");
    const retyped = updateTemplateBody(edited, "Olá {{1}}, seu pedido é {{2}}!");
    expect(retyped.variables).toEqual({ "1": { example: "Ana" } });

    const { draft: inserted } = insertTemplateVariable(retyped, "manual", { start: 7, end: 7 });
    expect(inserted.body).toBe("Olá {{1}}{{2}}, seu pedido é {{3}}!");
    expect(inserted.variables["2"]).toEqual({ source: "manual", example: "" });
  });
});
