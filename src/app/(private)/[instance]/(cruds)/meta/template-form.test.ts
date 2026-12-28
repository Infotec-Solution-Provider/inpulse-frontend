import { describe, expect, it } from "vitest";
import {
  buttonError,
  cardError,
  insertTemplateVariable,
  removeTemplateVariable,
  previewLink,
  showMobileNotice,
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
  const reply = { type: "QUICK_REPLY" as const, text: "Sim" };
  const link = { type: "URL" as const, text: "Consultar pedido", url: "https://loja.example/pedidos" };
  const phone = { type: "PHONE_NUMBER" as const, text: "Ligar", phone_number: "+55 (11) 99999-9999" };

  it("exige botão exclusivo de Flow e um carrossel de marketing com cartões consistentes", () => {
    const flow = { type: "FLOW" as const, text: "Abrir", flow_id: "123", flow_action: "navigate" as const };
    expect(buttonError([flow])).toBeNull();
    expect(buttonError([flow, reply])).toMatch(/apenas/);
    expect(buttonError([{ ...flow, flow_id: "" }])).toMatch(/publicado/);
    const card = { format: "IMAGE" as const, handle: "4::123", body: "Oferta", buttons: [reply] };
    expect(cardError([card])).toMatch(/10/);
    expect(cardError([card, { ...card, handle: "" }])).toMatch(/mídia/);
    expect(cardError([card, { ...card, buttons: [link] }])).toMatch(/sequência/);
    expect(cardError([card, { ...card, body: "" }])).toMatch(/texto/);
    const cards = [card, { ...card, body: "Oferta B", handle: "4::456" }];
    expect(templatePayload({ ...draft, cards })).toMatch(/marketing/);
    expect(templatePayload({ ...draft, category: "MARKETING", cards })).toMatchObject({ cards });
  });

  it("mantém as variáveis dos links separadas das do corpo e codifica o sufixo na prévia", () => {
    const url = link.url + "/{{1}}";
    const buttons = [reply, { ...link, url, example: "João & Cia" }, phone];
    expect(templatePayload({ ...draft, buttons })).toMatchObject({ buttons, examples: ["Ana", "123"] });
    expect(previewLink(url, "João & Cia")).toBe(link.url + "/Jo%C3%A3o%20%26%20Cia");
    expect(previewLink(url)).toBe(url);
    expect(showMobileNotice(buttons)).toBe(true);
    expect(showMobileNotice([phone, link])).toBe(false);
    expect(showMobileNotice(Array(4).fill(reply))).toBe(true);
  });

  it("recusa destinos inválidos e quantidades ou agrupamentos incompatíveis com a Meta", () => {
    expect(buttonError([reply, link, reply])).toMatch(/juntas/);
    expect(buttonError([phone, reply, link])).toMatch(/juntas/);
    expect(buttonError([phone, link, reply])).toBeNull();
    expect(buttonError([phone, phone])).toMatch(/ligação/);
    expect(buttonError([link, link, link])).toMatch(/dois/);
    expect(buttonError(Array(11).fill(reply))).toMatch(/10/);
    expect(buttonError([{ ...reply, text: "😃".repeat(25) }])).toBeNull();
    expect(buttonError([{ ...reply, text: "😃".repeat(26) }])).toMatch(/25/);
    expect(buttonError([{ ...phone, phone_number: "ramal" }])).toMatch(/telefone/);
    expect(buttonError([{ ...link, url: link.url + "/{{1}}" }])).toMatch(/exemplo/);
    for (const url of ["javascript:teste", "https://site.example{{1}}", "https://a:b@site.example", link.url + "/{{1}}/extra"]) {
      expect(templatePayload({ ...draft, buttons: [{ ...link, url, example: "42" }] })).toMatch(/HTTP/);
    }
  });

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
