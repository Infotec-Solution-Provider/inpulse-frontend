import type { Customer } from "@/lib/sdk-local";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  START_CHAT_MODELS,
  type StartChatCardModel,
  type StartChatCardSummary,
} from "./start-chat-card.types";
import StartChatModalItem from "./start-chat-modal-item";

const session = vi.hoisted(() => ({ instance: "teste", user: { NIVEL: "ATIVO", SETOR: 4 } }));
vi.mock("@/app/auth-context", () => ({ useAuthContext: () => session }));
vi.mock("../../../app-context", () => ({ useAppContext: () => ({}) }));
vi.mock("../../../whatsapp-context", async () => ({
  WhatsappContext: (await import("react")).createContext({ parameters: {} }),
}));
vi.mock("./customer-crm-detail-modal", () => ({ default: () => null }));
vi.mock("@/lib/components/record-link", () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));

const phone = { channel: "TELEFONIA", at: "2026-12-23T13:00:00Z", operator: "João Lopes" } as const;
const whatsapp = {
  channel: "WHATSAPP",
  at: "2026-12-23T17:30:00Z",
  operator: "Helena Alves",
} as const;
const summary: StartChatCardSummary = {
  contactId: 8,
  customerId: 3,
  status: "ok",
  owner: "Luísa Ramos",
  agenda: "ok",
  next: phone,
  whatsapp,
  telephony: phone,
  role: "Compradora",
  wallet: "Varejo",
  sector: "Vendas",
  city: "Farroupilha",
  lastEvent: { label: "Orçamento", operator: null, at: "2026-12-22T15:30:00Z" },
  commercial: "ok",
  purchases: { lastAt: null, lastAmount: null, count: 5, average: 215.33 },
  messageAccess: "ok",
  message: { at: "2026-12-22T15:30:00Z", text: "Pode ligar amanhã?" },
};

function render(
  cardModel: StartChatCardModel,
  props: Partial<React.ComponentProps<typeof StartChatModalItem>> = {},
) {
  return renderToStaticMarkup(
    <StartChatModalItem
      contact={{
        id: 8,
        customerId: 3,
        name: "Camila",
        phone: "5455551234",
        instance: "teste",
        isOnlyAdmin: false,
        isBlocked: false,
      }}
      customer={
        { CODIGO: 3, RAZAO: "Serra Sul", CPF_CNPJ: "12345678000190", COD_ERP: "ERP-24" } as Customer
      }
      cardModel={cardModel}
      summary={summary}
      hasActiveChat={false}
      transferringChatId={null}
      startingContactId={null}
      transferAction="Transferir para mim"
      batchBusy={false}
      selected={false}
      selectable
      onStart={vi.fn()}
      onToggleSelected={vi.fn()}
      onEdit={vi.fn()}
      onTransfer={vi.fn()}
      onSelect={vi.fn()}
      {...props}
    />,
  );
}

const highlights: Record<StartChatCardModel, string> = {
  team: "Próximo · Telefonia",
  compact: "Disponível",
  agenda: "Agendado para João Lopes",
  profile: "Compradora",
  timeline: "Orçamento",
  channels: "Helena Alves",
  purchases: "215,33",
  message: "Pode ligar amanhã?",
  portfolio: "Varejo",
  details: 'aria-expanded="false"',
};

const contactOnly = {
  id: 8,
  name: "Camila",
  phone: "5455551234",
  instance: "teste",
  isOnlyAdmin: false,
  isBlocked: false,
  createdAt: new Date("2026-11-11T15:00:00Z"),
};
const unlinked: StartChatCardSummary = {
  contactId: contactOnly.id,
  status: "unlinked",
  customerId: null,
  owner: null,
  agenda: "ok",
  whatsapp,
  next: whatsapp,
  telephony: null,
};

describe("Cards de iniciar conversa", () => {
  it.each([
    ["team", "Próximo · WhatsApp"],
    ["compact", "WhatsApp · "],
    ["agenda", "Agendado para Helena Alves"],
    ["profile", "Código do contato"],
    ["timeline", "Agora"],
    ["channels", "Requer cliente vinculado"],
    ["purchases", "O histórico de compras depende de um cliente vinculado"],
    ["message", "Última mensagem do contato"],
    ["portfolio", "Carteira · Varejo"],
    ["details", 'aria-expanded="false"'],
  ] as const)("mantém o modelo %s sem vínculo com o CRM", (model, highlight) => {
    const html = render(model, {
      contact: contactOnly,
      customer: null,
      summary: {
        ...unlinked,
        wallet: "Varejo",
        sector: "Comercial",
        messageAccess: "ok",
        message: summary.message,
      },
    });
    expect(html).toContain("Sem cliente vinculado");
    expect(html).toContain(highlight);
    expect(html).toContain("11/11/2026");
    expect(html).toContain("Helena Alves");
    expect(html).toContain('aria-label="Iniciar conversa com Camila"');
    expect(html).not.toMatch(/Detalhes do cliente|Responsável|CPF\/CNPJ|Código ERP|0 pedidos/);
    if (model === "message") expect(html).toContain("Pode ligar amanhã?");
    if (["profile", "details", "portfolio"].includes(model)) expect(html).toContain("Comercial");
  });

  it("diferencia as duas agendas mesmo sem nenhum agendamento do contato", () => {
    const props = {
      contact: { ...contactOnly, createdAt: new Date(NaN) },
      customer: null,
      summary: { ...unlinked, whatsapp: null, next: null },
    };
    const html = render("channels", props);
    expect(html).toContain("Código do contato");
    expect(html).toContain("WhatsApp");
    expect(html).toContain("Sem agendamento");
    expect(html).toContain("Telefonia");
    expect(html).toContain("Requer cliente vinculado");
    expect(render("agenda", props)).toContain("Próximo agendamento · WhatsApp");
  });

  it("não reutiliza a mensagem de um contato após alteração de vínculo ou acesso", () => {
    const data = { ...unlinked, messageAccess: "ok", message: summary.message } as const;
    const props = { contact: contactOnly, customer: null, summary: data };
    for (const override of [
      { summaryLoading: true },
      { summary: { ...data, status: "restricted" } },
      { summary: { ...data, contactId: 7 } },
      { summary: { ...data, customerId: 3 } },
      { summary: { ...data, messageAccess: "restricted" } },
      { contact: { ...contactOnly, customerId: 0 } },
      { contact: { ...contactOnly, customerId: -1 } },
    ] as const) {
      expect(render("message", { ...props, ...override })).not.toContain("Pode ligar amanhã?");
    }
  });

  it.each(Object.keys(START_CHAT_MODELS) as StartChatCardModel[])(
    "exibe os dados e o próximo agendamento em %s",
    (model) => {
      const html = render(model);
      expect(html).toContain(highlights[model]);
      expect(html).toContain("Luísa Ramos");
      expect(html).toContain("João Lopes");
      expect(html).toContain("Telefonia");
      expect(html).toContain("10:00");
      if (model === "channels")
        expect(html.indexOf("João Lopes")).toBeLessThan(html.indexOf("Helena Alves"));
      else expect(html).not.toContain("Helena Alves");
    },
  );

  it("mostra o canal mais próximo informado pelo servidor, mesmo quando é WhatsApp", () => {
    const html = render("team", { summary: { ...summary, next: whatsapp, telephony: null } });
    expect(html).toContain("WhatsApp");
    expect(html).toContain("Helena Alves");
    expect(html).toContain("14:30");
    expect(html).not.toContain("João Lopes");
  });

  it("distingue agenda vazia, indisponibilidade parcial e restrição", () => {
    const empty = render("agenda", {
      summary: { ...summary, next: null, whatsapp: null, telephony: null },
    });
    expect(empty).toContain("Sem agendamento");
    const partial = { ...summary, agenda: "unavailable", telephony: null, next: null } as const;
    expect(render("team", { summary: partial })).toContain("Agenda indisponível");
    const channels = render("channels", { summary: partial });
    expect(channels).toContain("Agenda indisponível");
    expect(channels).toContain("Helena Alves");
    expect(channels).not.toContain("Próximo");
    const restricted = render("channels", { summary: { ...summary, agenda: "restricted" } });
    expect(restricted).toContain("Agenda restrita");
    expect(restricted).not.toContain("João Lopes");
  });

  it("respeita o acesso independente a compras e mensagens", () => {
    const purchases = render("purchases", { summary: { ...summary, commercial: "restricted" } });
    expect(purchases).toContain("Compras restritas");
    expect(purchases).not.toContain("215,33");
    const message = render("message", { summary: { ...summary, messageAccess: "restricted" } });
    expect(message).toContain("Mensagem restrita");
    expect(message).not.toContain("Pode ligar amanhã?");
  });

  it("suprime dados desatualizados após perda de acesso ou mudança de vínculo", () => {
    const restricted = { ...summary, status: "restricted", customerId: null } as const;
    for (const data of [restricted, { ...summary, customerId: 20 }]) {
      const html = render("profile", { summary: data });
      expect(html).toContain("Dados do cliente indisponíveis");
      expect(html).not.toContain("Luísa Ramos");
      expect(html).not.toContain("Serra Sul");
      expect(html).not.toContain("Detalhes do cliente");
      expect(html).not.toContain("ERP-24");
    }
  });

  it("não antecipa a ficha nem usa a busca como alternativa em setores restritos", () => {
    const loading = render("team", { summary: undefined, summaryLoading: true });
    expect(loading).not.toContain("Serra Sul");
    expect(loading).toContain("Carregando dados do cliente");
    session.instance = "nunes";
    try {
      const failed = render("team", { summary: undefined });
      expect(failed).not.toContain("ERP-24");
      expect(failed).not.toContain("Detalhes do cliente");
      expect(render("team")).toContain("Serra Sul");
    } finally {
      session.instance = "teste";
    }
  });

  it("mantém as ações por ícone e a seleção mesmo quando o resumo falha", () => {
    const html = render("team", { summary: undefined, selected: true });
    expect(html).toContain("12.345.678/0001-90 · Código ERP ERP-24");
    expect(html).toContain('aria-label="Selecionar Camila"');
    expect(html).toContain('aria-label="Iniciar conversa com Camila"');
    expect(html).toContain('aria-label="Detalhes do cliente de Camila"');
    expect(html).toContain('aria-label="Editar contato Camila"');
    expect(html).not.toContain(">Iniciar conversa<");
    expect(html).not.toContain("Transferir para mim");
  });

  it("mostra apenas transferência para contato em atendimento sem vínculo", () => {
    const html = render("team", {
      summary: undefined,
      contact: {
        id: 8,
        name: "Camila",
        phone: "5455551234",
        instance: "teste",
        isOnlyAdmin: false,
        isBlocked: false,
      },
      customer: null,
      transferChatId: 4,
      chatingWith: "André Costa",
      hasActiveChat: true,
    });
    expect(html).toContain("Sem cliente vinculado");
    expect(html).toContain("Em atendimento com André C.");
    expect(html).toContain('aria-label="Transferir para mim o atendimento de Camila"');
    expect(html).not.toContain("Iniciar conversa");
    expect(html).not.toContain("Detalhes do cliente");
  });
});
