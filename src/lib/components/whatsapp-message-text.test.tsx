import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MessageMentionText from "./message-mention-text";
import WhatsAppMessageText from "./whatsapp-message-text";

function renderWhatsApp(text: string) {
  return renderToStaticMarkup(<MessageMentionText text={text} format="whatsapp" />);
}

describe("WhatsApp message text", () => {
  it("renders emphasis and combines WhatsApp markers without changing ordinary text", () => {
    const html = renderWhatsApp("*Olá, _Ana_!* ~Indisponível~. pedido_aberto e *sem fim");

    expect(html).toContain("<strong>Olá, <em>Ana</em>!</strong>");
    expect(html).toMatch(/<(del|s)>Indisponível<\/\1>/);
    expect(html).toContain("pedido_aberto e *sem fim");
  });

  it("renders contiguous list items and quotes with their own formatting", () => {
    const html = renderWhatsApp(
      "Confira:\n- *Primeiro*\n* Segundo\n\n1. Um\n2. Dois\n\n> _A resposta_",
    );

    expect(html).toMatch(
      /<ul\b[^>]*>\s*<li\b[^>]*><strong>Primeiro<\/strong><\/li>\s*<li\b[^>]*>Segundo<\/li>\s*<\/ul>/,
    );
    expect(html).toMatch(/<ol\b[^>]*>\s*<li\b[^>]*>Um<\/li>\s*<li\b[^>]*>Dois<\/li>\s*<\/ol>/);
    expect(html).toMatch(/<blockquote\b[^>]*>[\s\S]*<em>A resposta<\/em>[\s\S]*<\/blockquote>/);
  });

  it("preserves line breaks and treats inline and multiline code as literal text", () => {
    const html = renderWhatsApp(
      "Antes\n\nDepois `*x*`\n```primeira\n- *segunda*\nhttps://example.com/trecho```",
    );

    expect(html).toMatch(/Antes(?:\n|<br\s*\/?\s*>){2}Depois/);
    expect(html).toMatch(/<code\b[^>]*>\*x\*<\/code>/);
    expect(html).toMatch(
      /<code\b[^>]*>primeira\n- \*segunda\*\nhttps:\/\/example\.com\/trecho<\/code>/,
    );
    expect(html).not.toMatch(/<(a|strong|ul)\b/);
  });

  it("keeps link targets intact with punctuation, query strings, and styling", () => {
    const html = renderWhatsApp(
      "Use *https://example.com/a_b?x=1&y=2*, http://example.org e example.net. *https://example.com/path**",
    );

    expect(html).toMatch(
      /<strong><a\b[^>]*href="https:\/\/example\.com\/a_b\?x=1&amp;y=2"[^>]*>https:\/\/example\.com\/a_b\?x=1&amp;y=2<\/a><\/strong>,/,
    );
    expect(html).toContain('href="http://example.org"');
    expect(html).toContain('href="https://example.net"');
    expect(html).toMatch(/\*<a\b[^>]*href="https:\/\/example\.com\/path\*\*"/);
    const links = html.match(/<a\b[^>]*>/g) ?? [];
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(link).toContain('target="_blank"');
      expect(link).toMatch(/rel="(?:noopener noreferrer|noreferrer noopener)"/);
    }
  });

  it("escapes message HTML and leaves chat text literal without WhatsApp mode", () => {
    const html = renderWhatsApp("<b>Mensagem</b> javascript:exemplo");
    expect(html).toContain("&lt;b&gt;Mensagem&lt;/b&gt;");
    expect(html).not.toMatch(/href="javascript:/);

    const internal = renderToStaticMarkup(<MessageMentionText text="*Equipe* example.com" />);
    expect(internal).toContain("*Equipe* example.com");
    expect(internal).not.toMatch(/<(strong|a)\b/);
  });

  it("keeps the formatting of a clipped message preview without introducing focusable links", () => {
    const html = renderToStaticMarkup(
      <MessageMentionText
        text={"*Resposta*\nhttps://example.com"}
        format="whatsapp"
        clickableLinks={false}
      />,
    );
    expect(html).toContain("<strong>Resposta</strong>");
    expect(html).toContain("https://example.com");
    expect(html).not.toMatch(/<a\b/);
  });

  it("renders a compact preview inside a button while retaining useful list and quote cues", () => {
    const html = renderToStaticMarkup(
      <button type="button">
        <WhatsAppMessageText
          text={"*Resumo*\n- _item_\n7. ~feito~\n> `código`\nhttps://example.com/a_b\n*incompleto"}
          compact
        />
      </button>,
    );
    expect(html).toContain("<strong>Resumo</strong>");
    expect(html).toContain("• <em>item</em>");
    expect(html).toContain("7. <s>feito</s>");
    expect(html).toMatch(/› <code\b[^>]*>código<\/code>/);
    expect(html).toContain("https://example.com/a_b");
    expect(html).toContain("*incompleto");
    expect(html).not.toMatch(/<(?:a|div|p|ul|ol|li|blockquote)\b|tabindex=/i);
  });
});
