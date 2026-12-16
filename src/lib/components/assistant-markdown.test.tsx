import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AssistantMarkdown from "./assistant-markdown";

describe("Markdown das respostas do Assistente", () => {
  it("mantém o texto sem carregar imagens, renderizar HTML avulso ou navegar para links do modelo", () => {
    const content = [
      "[Relatório](https://example.invalid/relatorio)",
      "[Cadastro](/infotec/customers?termo=inventado)",
      "![Imagem](https://example.invalid/imagem)",
      '<img src="https://example.invalid/html" />',
    ].join("\n\n");
    const html = renderToStaticMarkup(<AssistantMarkdown content={content} safeSources />);
    expect(html).toContain("Relatório");
    expect(html).toContain("Cadastro");
    expect(html).not.toMatch(/<(?:a|img|link)\b|example\.invalid|termo=inventado/);
  });

  it("preserva os comportamentos do Markdown fora do modo de fontes seguras", () => {
    const content = "[Relatório](https://example.invalid/relatorio)\n\n![Imagem](https://example.invalid/imagem)";
    const html = renderToStaticMarkup(<AssistantMarkdown content={content} />);
    expect(html).toContain('href="https://example.invalid/relatorio"');
    expect(html).toContain('<img src="https://example.invalid/imagem"');
  });
});
