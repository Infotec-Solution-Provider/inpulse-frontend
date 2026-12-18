import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SearchHighlight } from "@/lib/components/search-highlight";
import { monitorHighlight } from "./(components)/monitor-highlight";

function render(node: React.ReactNode) {
  return renderToStaticMarkup(<>{node}</>).replace(/<mark [^>]+>/g, "<mark>");
}

describe("Monitoria · destaques", () => {
  it("preserva acentos, caracteres combinados e todas as ocorrências", () => {
    expect(render(<SearchHighlight text={"😊 João JOÃO Joa\u0303o"} query=" joao " />))
      .toBe("😊 <mark>João</mark> <mark>JOÃO</mark> <mark>Joa\u0303o</mark>");
  });

  it("respeita a máscara, o DDI brasileiro e o campo confirmado pelo serviço", () => {
    const highlight = monitorHighlight("1234", ["document", "customerCode"]);
    expect(render(highlight("document", "000.123.456-78"))).toBe("000.<mark>123.4</mark>56-78");
    expect(render(highlight("customerCode", "1234"))).toBe("<mark>1234</mark>");
    expect(render(highlight("phone", "9999-1234"))).toBe("9999-1234");
    expect(render(monitorHighlight("+55 54 99999-1234", ["phone"])("phone", "(54) 99999-1234")))
      .toBe("(<mark>54) 99999-1234</mark>");
  });

  it("não inventa correspondências nem interpreta HTML ou expressões regulares", () => {
    expect(render(monitorHighlight("123")("erpCode", "123"))).toBe("123");
    expect(render(<SearchHighlight text="123-4" query="1234" />)).toBe("123-4");
    expect(render(<SearchHighlight text="<a>.*" query=".*" />)).toBe("&lt;a&gt;<mark>.*</mark>");
    expect(render(<SearchHighlight text="João" query="  " />)).toBe("João");
  });
});
