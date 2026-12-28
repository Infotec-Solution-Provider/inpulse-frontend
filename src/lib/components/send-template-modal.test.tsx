import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import SendTemplateModal from "./send-template-modal";
import TemplateInteractions from "./template-interactions";
import type { MessageTemplate } from "@/app/(private)/[instance]/whatsapp-context";

const { catalog } = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock("@/app/auth-context", () => ({ useAuthContext: () => ({ user: null }) }));
vi.mock("@/lib/hooks/use-sendable-templates", () => ({ useSendableTemplates: catalog }));

describe("Seleção de templates para envio", () => {
  it("permite carregar mídia do cartão pelo operador e oculta o identificador de aprovação", () => {
    const template = { source: "waba", raw: { components: [{ type: "CAROUSEL", cards: ["IMAGE", "VIDEO"].map((format) => ({
      components: [{ type: "HEADER", format, example: { header_handle: ["4::aprovacao"] } }],
    })) }] } } as MessageTemplate;
    const props = { template, values: {}, onChange: vi.fn(), upload: vi.fn() };
    const html = renderToStaticMarkup(<TemplateInteractions {...props} />);
    expect(html).toContain("Enviar imagem à Meta");
    expect(html).toContain("Enviar vídeo à Meta");
    expect(html).toContain('accept="image/jpeg,image/png"');
    expect(html).toContain('accept="video/mp4"');
    expect(html).not.toContain("4::aprovacao");
    expect(renderToStaticMarkup(<TemplateInteractions {...props} agent />)).not.toContain('type="file"');
  });

  it("consulta o canal selecionado no chat e permite tentar novamente após uma falha", () => {
    catalog.mockReturnValueOnce({ templates: [], loading: false, error: "Catálogo indisponível", reload: vi.fn() });
    const html = renderToStaticMarkup(<SendTemplateModal channelId={72} />);
    expect(catalog).toHaveBeenLastCalledWith(72);
    expect(html).toContain("Catálogo indisponível");
    expect(html).toContain("Tentar novamente");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar/);
  });

  it("usa o canal padrão na abertura individual e em lote e exige uma seleção explícita", () => {
    catalog.mockReturnValue({ templates: [{ id: "modelo", name: "modelo", language: "pt_BR" }], loading: false, error: "" });
    for (const props of [{}, { recipients: [{}, {}] }]) {
      const html = renderToStaticMarkup(<SendTemplateModal {...props} />);
      expect(catalog).toHaveBeenLastCalledWith(undefined);
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar/);
      expect(html).not.toContain("Tentar novamente");
    }
  });
});
