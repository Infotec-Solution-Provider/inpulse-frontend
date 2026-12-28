import { describe, expect, it } from "vitest";
import type { MessageTemplate } from "@/app/(private)/[instance]/whatsapp-context";
import { cardSendValues, completeCards, previewButtonDestination, templateButtons, templateCards } from "./template-buttons";

const actions = { type: "BUTTONS", buttons: [
  { type: "QUICK_REPLY", text: "Quero" },
  { type: "URL", text: "Ver pedido", url: "https://loja.com/pedido/{{1}}" },
  { type: "PHONE_NUMBER", text: "Ligar", phone_number: "555000000000" },
] };
const card = { components: [
  { type: "HEADER", format: "IMAGE", example: { header_handle: ["approval-handle"] } },
  { type: "BODY", text: "Olá, {{1}}!" }, actions,
] };
const template = { source: "waba", raw: { components: [actions, { type: "CAROUSEL", cards: [card, card] }] } } as MessageTemplate;

describe("Prévia de interações e envio por cartão", () => {
  it("mantém os índices de todos os botões e codifica somente o sufixo do link", () => {
    const buttons = templateButtons(template);
    expect(buttons.map(({ index }) => index)).toEqual([0, 1, 2]);
    expect(previewButtonDestination(buttons[1], "Café/A+B")).toBe("https://loja.com/pedido/Caf%C3%A9%2FA%2BB");
    expect(previewButtonDestination(buttons[1], "")).toBe("");
    expect(previewButtonDestination(buttons[2])).toBe("555000000000");
  });
  it("exige mídias de envio e parâmetros próprios para cartões de rótulos iguais", () => {
    const cards = templateCards(template);
    const fields = { "card:0:media": "71", "card:1:media": "72", "card:0:body:1": "Ana", "card:1:body:1": "Beto",
      "card:0:url:1": "xyz", "card:1:url:1": "abc" };
    expect(completeCards(cards, fields)).toBe(true);
    expect(completeCards(cards, { ...fields, "card:1:media": "4::example" })).toBe(false);
    expect(completeCards(cards, { ...fields, "card:1:url:1": "" })).toBe(false);
    expect(cardSendValues(cards, fields)).toEqual([
      { mediaId: "71", bodyValues: ["Ana"], urlValues: { "1": "xyz" } },
      { mediaId: "72", bodyValues: ["Beto"], urlValues: { "1": "abc" } },
    ]);
  });
});
