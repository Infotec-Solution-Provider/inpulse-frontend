import { describe, expect, it } from "vitest";
import {
  legacyTemplateVariableSource,
  messageGreeting,
  templateVariableOptions,
} from "./message-variables";

describe("variáveis de mensagens", () => {
  it("mantém os identificadores legados e separa exemplos de fontes", () => {
    expect(legacyTemplateVariableSource("@atendente_nome_exibicao")).toBe("atendente_nome_exibição");
    expect(legacyTemplateVariableSource("saudação_tempo")).toBe("saudação_tempo");
    expect(legacyTemplateVariableSource("Mariana Santos")).toBeUndefined();
    expect(templateVariableOptions.find(option => option.label === "Digitar na hora")?.source).toBe("manual");
  });

  it("usa as faixas de saudação das mensagens prontas", () => {
    expect(messageGreeting(new Date(2026, 10, 27, 11))).toBe("Bom dia");
    expect(messageGreeting(new Date(2026, 10, 27, 12))).toBe("Boa tarde");
    expect(messageGreeting(new Date(2026, 10, 27, 18))).toBe("Boa noite");
  });
});
