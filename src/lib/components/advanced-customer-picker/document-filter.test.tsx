import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  customerDocumentDigits,
  documentInputProps,
  formatCustomerDocument,
} from "@/lib/customer-document";
import { DocumentFilter, formatFilterDocument } from "./document-filter";

describe("Documentos na pesquisa de clientes", () => {
  it("muda de CPF para CNPJ conforme a digitação, inclusive com zeros no início", () => {
    const format = (document: string) => formatFilterDocument("document", { document });
    expect(format("0123")).toBe("012.3");
    expect(format("01234567890")).toBe("012.345.678-90");
    expect(format("012345678901")).toBe("01.234.567/8901");
    expect(format("CNPJ 01.234.567/8901-23")).toBe("01.234.567/8901-23");
  });

  it("acompanha o tipo de pessoa e a UF sem converter inscrições alfanuméricas em números", () => {
    const format = (stateRegistration: string, personType?: "F" | "J", state?: string) =>
      formatFilterDocument("stateRegistration", { stateRegistration, personType, state });
    expect(format("123456789")).toBe("12.345.678-9");
    expect(format("12345", "F")).toBe("12.345");
    expect(format("12.345.678-x", "F")).toBe("12.345.678-X");
    expect(format("1234567890", "J", "RS")).toBe("123/4567890");
    expect(format("1234567890", "J", "SC")).toBe("123.456.789.0");
    expect(format("isento", "J", "RS")).toBe("ISENTO");
    expect(format("P-0123")).toBe("P0123");
  });

  it("mostra a mesma máscara do resumo no campo e permite digitar letras no RG", () => {
    const values = { document: "00012345678", stateRegistration: "12345678X" };
    for (const name of ["document", "stateRegistration"] as const) {
      const html = renderToStaticMarkup(
        <DocumentFilter name={name} label={name} values={values} onChange={vi.fn()} />,
      );
      expect(html).toContain(`value="${formatFilterDocument(name, values)}"`);
      expect(html).toContain(`inputMode="${name === "document" ? "numeric" : "text"}"`);
    }
  });

  it("envia o valor sem máscara e reposiciona o cursor ao apagar junto a um separador", () => {
    const change = vi.fn();
    const field = documentInputProps(
      "12345678901",
      (text) => customerDocumentDigits(text, 14),
      (value) => formatCustomerDocument(value, "CPF_CNPJ"),
      change,
    );
    const target = { value: "123456.789-01", selectionStart: 3, setSelectionRange: vi.fn() };
    const frame = vi.fn();
    vi.stubGlobal("document", { activeElement: target });
    vi.stubGlobal("requestAnimationFrame", frame);
    try {
      field.onChange({
        target,
        nativeEvent: { inputType: "deleteContentBackward" },
      } as unknown as Parameters<typeof field.onChange>[0]);
      expect(change).toHaveBeenCalledWith("1245678901");
      target.value = "124.567.890-1";
      frame.mock.calls[0][0]();
      expect(target.setSelectionRange).toHaveBeenCalledWith(2, 2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
