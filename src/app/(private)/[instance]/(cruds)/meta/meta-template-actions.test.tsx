import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { metaManagementService, type MetaFlowInput, type MetaReplyOptions, type MetaTemplate, type MetaTemplateImpact } from "@/lib/services/meta-management.service";
import { flowError, MetaFlowBuilder, moveEntry } from "./meta-flow-builder";
import { TemplateCarouselPreview } from "./meta-template-carousel";
import { TemplateActionDialog, TemplateStatus, templateActions } from "./meta-template-actions";
import { TemplateButtonPreview } from "./meta-template-buttons";
import { replyTargets, TemplateRepliesDialog, validTarget } from "./meta-template-replies";
import { MetaTemplates } from "./meta-templates";

const { get, post, put, query } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/sdk-local/api-client", () => ({ default: class { ax = { get, post, put }; } }));
vi.mock("@/lib/ui-system/crm-dialog", () => ({ CrmDialog: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("./meta-query", () => ({ useMetaQuery: query, useMetaMutation: () => ({ saving: false, error: "" }) }));

const template: MetaTemplate = {
  id: "17", name: "lembrete", language: "pt_BR", category: "UTILITY", status: "APPROVED",
  body: "Confira seu pedido.", rejectionReason: null,
};
const archivedAt = "2026-02-01T12:00:00Z";
const impact: MetaTemplateImpact = {
  accountId: "123",
  channels: [{ id: 1, name: "Vendas", phone: "1111" }, { id: 2, name: "Financeiro", phone: "2222" }],
  confirmation: "proof",
  confirmed: [],
  possible: [],
};

function dialog(overrides: Partial<MetaTemplateImpact>) {
  query.mockReturnValueOnce({ state: { phase: "ready", data: { ...impact, ...overrides } } });
  return renderToStaticMarkup(
    <TemplateActionDialog
      clientId={1} token="session" selection={{ template, action: "delete" }} onClose={vi.fn()} onDone={vi.fn()}
    />,
  );
}

describe("Gestão de templates da Meta", () => {
  it("preserva a criação, os detalhes e a paginação na visualização de ativos", () => {
    query.mockReturnValueOnce({ state: { phase: "ready", data: { templates: [template], nextCursor: "next" } } });
    const html = renderToStaticMarkup(
      <MetaTemplates clientId={1} channelLabel="Vendas" token="session" allowRemoteActions allowCreate />,
    );
    expect(html).toContain("Ativos");
    expect(html).toContain("Arquivados");
    expect(html).toContain("Novo template");
    expect(html).toContain("Novo formulário");
    expect(html).toContain("Ver detalhes de lembrete");
    expect(html).toContain("Ações de lembrete (pt_BR)");
    expect(html).toContain("Próxima");
    expect(html).toContain("Anterior");
  });

  it("separa os estados e restaurações e só calcula o prazo a partir de uma data da Meta", () => {
    const both = { ...template, status: "ARCHIVED", localArchivedAt: archivedAt };
    expect(templateActions(both, true)).toEqual(["restore-local", "restore-meta", "delete"]);
    const html = renderToStaticMarkup(<TemplateStatus template={both} />);
    expect(html).toContain("Arquivado no in.pulse");
    expect(html).toContain("Arquivado na Meta");
    expect(html).not.toContain("Restaurar antes de");
    const dated = renderToStaticMarkup(<TemplateStatus template={{ ...both, metaArchivedAt: archivedAt }} />);
    const date = new Date("2026-03-01T12:00:00Z").toLocaleDateString("pt-BR");
    expect(dated).toContain("Restaurar antes de " + date);
  });

  it("respeita o tipo do canal e o estado da Meta", () => {
    expect(templateActions(template, false)).toEqual(["archive-local"]);
    expect(templateActions(template, true)).toEqual(["archive-local", "archive-meta", "delete"]);
    expect(templateActions({ ...template, status: "REJECTED" }, true)).toContain("archive-meta");
    expect(templateActions({ ...template, status: "DISABLED" }, true)).toEqual(["archive-local"]);
    expect(templateActions({ ...template, status: "PENDING" }, true)).not.toContain("archive-meta");
    expect(templateActions({ ...template, status: "PENDING_DELETION" }, true)).toEqual([]);
    expect(templateActions({ ...template, status: "DELETED" }, true)).toEqual([]);
  });

  it("exibe o idioma, o alcance e a restrição de nome antes da exclusão", () => {
    const html = dialog({});
    expect(html).toContain("lembrete · pt_BR");
    expect(html).toContain("Vendas · 1111");
    expect(html).toContain("Financeiro · 2222");
    expect(html).toContain("30 dias");
    expect(html).toMatch(/<button[^>]*>Excluir esta versão/);
  });

  it("bloqueia vínculos confirmados mesmo que também existam vínculos possíveis", () => {
    const html = dialog({ confirmed: ["Bot de vendas"], possible: ["Agente"] });
    expect(html).toContain("Bot de vendas");
    expect(html).toContain("Agente");
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toMatch(/<button[^>]*>Excluir esta versão/);
  });

  it("exige confirmação adicional para um possível vínculo", () => {
    const html = dialog({ possible: ["Agente"] });
    expect(html).toContain('type="checkbox"');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Excluir esta versão/);
  });
});

describe("WhatsApp Flows e carrosséis", () => {
  const field = { key: "cliente", kind: "text" as const, required: true, label: "Seu nome" };
  const form: MetaFlowInput = { name: "Cotação", category: "LEAD_GENERATION", screens: [
    { title: "Identificação", fields: [field] },
    { title: "Pedido", fields: [{ ...field, key: "produto", label: "Produto" }] },
  ] };

  it("abre o editor e a prévia sem publicar nem mostrar o botão de confirmação final", () => {
    const html = renderToStaticMarkup(
      <MetaFlowBuilder clientId={1} token="session" channelLabel="Vendas" onClose={vi.fn()} onPublished={vi.fn()} />
    );
    expect(html).toContain("Adicionar campo");
    expect(html).toContain("Adicionar tela");
    expect(html).toContain("Prévia");
    expect(html).toContain("Revisar formulário");
    expect(html).not.toContain("Criar e publicar na Meta");
    expect(html).toContain("Chave");
  });

  it("valida identificadores em todas as telas e mantém a chave ao reordenar", () => {
    expect(flowError(form)).toBeNull();
    const [first] = form.screens;
    expect(flowError({ ...form, screens: [first, first] })).toMatch(/repete/);
    expect(flowError({ ...form, screens: Array(7).fill(first) })).toMatch(/seis/);
    expect(flowError({ ...form, screens: [{ ...first, fields: Array(9).fill(field) }] })).toMatch(/oito/);
    for (const key of ["", "flow_token", "constructor", "prototype", "NOME", "1telefone"]) {
      expect(flowError({ ...form, screens: [{ ...first, fields: [{ ...field, key }] }] })).toMatch(/chave/);
    }
    const reordered = moveEntry(form.screens, 1, 0);
    expect(reordered[0].fields[0].key).toBe("produto");
    expect(form.screens[0].fields[0].key).toBe("cliente");
  });

  it("lista só os publicados e não trata a criação de rascunho como publicação", async () => {
    const signal = new AbortController().signal;
    const published = { id: "42", name: "Cotação", status: "PUBLISHED" };
    get.mockResolvedValueOnce({ data: { flows: [published, { ...published, status: "DRAFT" }] } });
    expect(await metaManagementService.listPublishedFlows(1, "session", signal)).toEqual([published]);
    post.mockResolvedValueOnce({ data: { id: "42", status: "DRAFT" } });
    await expect(metaManagementService.publishFlow(1, form, "session", signal)).rejects.toThrow(/não confirmada/);
    expect(post).toHaveBeenLastCalledWith("/api/whatsapp/meta/channels/1/flows", form, expect.objectContaining({
      signal, headers: { Authorization: "Bearer session" },
    }));
  });

  it("não converte identificadores de aprovação em URLs de mídia", () => {
    const card = { format: "IMAGE" as const, handle: "4::private", body: "Produto A", buttons: [] };
    const html = renderToStaticMarkup(<TemplateCarouselPreview cards={[card, { ...card, body: "Produto B" }]} />);
    expect(html).toContain("Produto A");
    expect(html).toContain("Produto B");
    expect(html).not.toContain("4::private");
    expect(html).not.toContain("src=");
  });
});

describe("API de versões dos templates", () => {
  const signal = new AbortController().signal;
  it.each(["active", "archived"] as const)("envia a visualização %s junto com o cursor e os filtros", async (view) => {
    const params = { view, after: "cursor", language: "pt_BR", status: "APPROVED" };
    get.mockResolvedValueOnce({ data: { templates: [], nextCursor: "next" } });
    const page = await metaManagementService.listTemplates(2, params, signal);
    expect(get).toHaveBeenCalledWith("/api/whatsapp/meta/channels/2/templates", { params, signal });
    expect(page.nextCursor).toBe("next");
  });

  it("vincula a prévia e a exclusão à versão e à sessão original e não aceita sucesso incerto", async () => {
    const path = "/api/whatsapp/meta/channels/1/templates/17";
    const config = { signal, headers: { Authorization: "Bearer session" }, skipAuthInjection: true, skipAuthRefresh: true };
    const input = { name: "lembrete", language: "pt_BR", action: "delete" as const };
    post.mockResolvedValueOnce({ data: impact });
    const preview = await metaManagementService.previewTemplateAction(1, "17", input, "session", signal);
    expect(post).toHaveBeenLastCalledWith(path + "/preview", input, config);
    const change = { ...input, confirmation: preview.confirmation, acceptPossible: true };
    post.mockResolvedValueOnce({ data: { success: false } });
    await expect(metaManagementService.applyTemplateAction(1, "17", change, "session", signal)).rejects.toThrow(/confirmar/);
    expect(post).toHaveBeenLastCalledWith(path + "/apply", change, config);
  });
});

describe("Respostas por canal", () => {
  const interactive: MetaTemplate = {
    ...template, buttons: [
      { index: 0, type: "URL", text: "Abrir link", url: "https://loja.example/pedido/{{1}}", example: "João" },
      { index: 2, type: "QUICK_REPLY", text: "Quero cotação" },
      { index: 3, type: "QUICK_REPLY", text: "Agora não" },
    ],
  };
  const options: MetaReplyOptions = {
    rules: { fallback: { type: "normal" }, buttons: [{ index: 3, target: { type: "record" } }] },
    sectors: [{ id: 2, name: "Vendas" }],
    bots: [{ id: 7, name: "Cotação", sectorId: 2 }],
  };

  it("usa o índice da Meta e o destino normal para botões ainda não configurados", () => {
    expect(replyTargets(interactive, options.rules)).toEqual({
      fallback: { type: "normal" },
      buttons: [{ index: 2, target: { type: "normal" } }, { index: 3, target: { type: "record" } }],
    });
    query.mockReturnValueOnce({ state: { phase: "ready", data: options } });
    const html = renderToStaticMarkup(
      <TemplateRepliesDialog clientId={1} channelLabel="Vendas" template={interactive} token="session" onClose={vi.fn()} onSaved={vi.fn()} />,
    );
    expect(html).toContain("Botão 3 · Quero cotação");
    expect(html).toContain("Botão 4 · Agora não");
    expect(html).not.toContain("Abrir link");
    expect(html).toContain("Resposta sem botão");
    expect(html).toContain("últimas 24 horas");
  });

  it("separa destinos de botão e texto e valida se o bot pertence ao setor", () => {
    expect(validTarget({ type: "record" }, options, true)).toBe(false);
    expect(validTarget({ type: "origin" }, options, false)).toBe(false);
    expect(validTarget({ type: "sector", sectorId: 4 }, options, false)).toBe(false);
    expect(validTarget({ type: "bot", sectorId: 2, botId: 7 }, options, true)).toBe(true);
    expect(validTarget({ type: "bot", sectorId: 2, botId: 8 }, options, false)).toBe(false);
  });

  it("distingue botões iguais em ofertas diferentes no mesmo carrossel", () => {
    const card = {
      format: "IMAGE" as const,
      buttons: [{ index: 0, type: "QUICK_REPLY" as const, text: "Quero uma cotação" }],
    };
    const carousel = { ...template, cards: [{ ...card, body: "Produto A" }, { ...card, body: "Produto B" }] };
    const targets = replyTargets(carousel, {
      fallback: { type: "normal" },
      buttons: [{ index: 0, cardIndex: 1, target: { type: "sector", sectorId: 2 } }],
    });
    expect(targets.buttons).toEqual([
      { index: 0, cardIndex: 0, target: { type: "normal" } },
      { index: 0, cardIndex: 1, target: { type: "sector", sectorId: 2 } },
    ]);
  });

  it("só mantém mapeamentos de campos em templates do WhatsApp Flows", () => {
    const fields = [{ key: "email", label: "E-mail", operator: true, bot: false, ai: false, crm: "EMAIL" }];
    const rules = { ...options.rules, fields };
    expect(replyTargets(template, rules).fields).toBeUndefined();
    expect(replyTargets({ ...template, buttons: [
      { type: "FLOW", flow_id: "123", flow_action: "navigate", text: "Preencher" },
    ] }, rules).fields).toEqual(fields);
  });

  it("mostra o sufixo de exemplo somente na criação e não transforma a prévia em link externo", () => {
    const preview = renderToStaticMarkup(<TemplateButtonPreview buttons={interactive.buttons!} useExamples />);
    expect(preview).toContain("pedido/Jo%C3%A3o");
    expect(preview).not.toContain("href=");
    const details = renderToStaticMarkup(<TemplateButtonPreview buttons={interactive.buttons!} />);
    expect(details).toContain("pedido/{{1}}");
    expect(details).not.toContain("Jo%C3%A3o");
  });

  it("consulta e grava regras com canal, versão, idioma e sessão originais", async () => {
    const signal = new AbortController().signal;
    const url = "/api/whatsapp/meta/channels/2/templates/17/replies";
    const params = { name: template.name, language: template.language };
    const config = { signal, headers: { Authorization: "Bearer session" }, skipAuthInjection: true, skipAuthRefresh: true };
    get.mockResolvedValueOnce({ data: options });
    put.mockResolvedValueOnce({ data: { success: true } });
    const { rules } = await metaManagementService.getTemplateReplies(2, interactive, "session", signal);
    expect(get).toHaveBeenLastCalledWith(url, { ...config, params });
    await metaManagementService.saveTemplateReplies(2, interactive, rules, "session", signal);
    expect(put).toHaveBeenLastCalledWith(url, { ...params, rules }, config);
  });
});
