import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StartChatCardSettings, type useStartChatCardSettings } from "./start-chat-card-settings";

vi.mock("@/app/auth-context", () => ({ useAuthContext: vi.fn() }));

function render(manage: boolean, allowPersonal: boolean, readOnly = false) {
  const settings: ReturnType<typeof useStartChatCardSettings> = {
    model: "team",
    loading: false,
    saving: false,
    readOnly,
    reload: vi.fn(),
    save: vi.fn(),
    snapshot: {
      model: "team",
      defaultModel: "team",
      preference: allowPersonal ? "team" : null,
      allowPersonal,
      management: manage ? { instance: { model: "team", allowPersonal }, sectors: [] } : undefined,
    },
  };
  return renderToStaticMarkup(<StartChatCardSettings settings={settings} />);
}

describe("Acesso aos modelos na lista de contatos", () => {
  it.each([
    [true, true],
    [true, false],
    [false, true],
  ])("exibe apenas a engrenagem com gestão %s e escolha pessoal %s", (manage, personal) => {
    const html = render(manage, personal);
    expect(html.match(/<button\b/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Configurar modelos de card"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toMatch(/Meu modelo|Padrão ·|Equipe e agenda/);
  });

  it("oculta o controle sem permissão ou em modo de leitura", () => {
    expect(render(false, false)).toBe("");
    expect(render(true, true, true)).toBe("");
  });
});
