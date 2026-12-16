import type { SupervisorAiAction } from "@/lib/types/sdk-local.types";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SupervisorActionCard } from "./assistant-action";

function renderCard(action: Partial<SupervisorAiAction>, unverified = false, readOnly = false) {
  const ignore = () => undefined;
  return renderToStaticMarkup(
    <SupervisorActionCard
      action={{
        id: 7,
        sessionId: 4,
        assistantMessageId: 9,
        instance: "infotec",
        requestedByUserId: 12,
        decidedByUserId: null,
        decidedByUserName: null,
        type: "TRANSFER_WHATSAPP_CHAT",
        status: "PENDING",
        label: "Transferir atendimento",
        payload: {},
        result: null,
        errorMessage: null,
        confirmedAt: null,
        cancelledAt: null,
        executedAt: null,
        createdAt: "2026-12-02T13:00:00Z",
        updatedAt: "2026-12-02T13:00:00Z",
        ...action,
      }}
      busy={false}
      readOnly={readOnly}
      disabled={false}
      unverified={unverified}
      onReview={ignore}
      onCancel={ignore}
      onRefresh={ignore}
      onOpenChat={ignore}
    />,
  );
}

describe("cartões de ações do Assistente", () => {
  it("mostra o título da prévia e permite revisar uma proposta pendente", () => {
    const html = renderCard({ preview: { title: "Transferir para Ana", details: [] } });
    expect(html).toContain("Transferir para Ana");
    expect(html).toContain("Revisar e confirmar");
    expect(html).toContain("Cancelar proposta");
  });

  it("permite apenas consultar enquanto o resultado da confirmação não é conhecido", () => {
    for (const html of [renderCard({}, true), renderCard({ status: "UNKNOWN" }), renderCard({ status: "EXECUTING" })]) {
      expect(html).toContain("Consultar andamento");
      expect(html).not.toContain("Revisar e confirmar");
      expect(html).not.toContain("Cancelar proposta");
    }
  });

  it("pede uma nova proposta quando há expiração ou conflito", () => {
    for (const status of ["EXPIRED", "CONFLICT"] as const) {
      const html = renderCard({ status });
      expect(html).toContain("Peça uma nova proposta");
      expect(html).not.toContain("Revisar e confirmar");
    }
  });

  it("preserva a leitura de ações arquivadas e usa o resultado persistido após falha de consulta", () => {
    expect(renderCard({}, false, true)).toContain("Restaure a sessão");
    const html = renderCard({ status: "EXECUTED", operationId: "op-718", result: { chatId: 53 } }, true);
    expect(html).toContain("Operação op-718");
    expect(html).toContain("Abrir conversa");
    expect(html).not.toContain("Consultar andamento");
  });

  it("preserva a informação de que a abertura legada reaproveitou um chat", () => {
    const html = renderCard({
      type: "START_WHATSAPP_CHAT", status: "EXECUTED", result: { chatId: 77, status: "already_exists" },
      payload: { contactName: "Maria", phone: "47999999999" },
    });
    expect(html).toContain("Maria · 47999999999");
    expect(html).toContain("Nenhum chat novo foi criado");
    expect(html).toContain("Abrir conversa");
  });

  it("distingue o enfileiramento da entrega e abre a conversa para acompanhar os recibos", () => {
    const html = renderCard({
      type: "SEND_WHATSAPP_TEXT",
      status: "EXECUTED",
      result: { chatId: 77, sendStatus: "QUEUED" },
    });
    expect(html).toContain("Mensagem enfileirada para envio");
    expect(html).toContain("Acompanhe os recibos de envio e entrega");
    expect(html).toContain("Abrir conversa");
    expect(html).not.toContain("Mensagem entregue");
  });

  it.each([
    ["DELIVERED", "Entrega confirmada"],
    ["FAILED", "Falha no envio da mensagem"],
    ["UNKNOWN", "Envio aguardando confirmação"],
  ])("mostra o recibo %s e só oferece atualização por leitura", (sendStatus, expected) => {
    const html = renderCard({ type: "SEND_WHATSAPP_TEXT", status: "EXECUTED", result: { sendStatus } });
    expect(html).toContain(expected);
    expect(html).toContain("Atualizar entrega");
    expect(html).not.toContain("Revisar e confirmar");
  });

  it("registra a alteração do valor da proposta sem criar um link por identificador", () => {
    const html = renderCard({
      type: "UPDATE_CRM_PROPOSAL", status: "EXECUTED", label: "Alterar valor da proposta",
      result: { proposalId: 52, outcome: "applied", action: "UPDATE", value: "1250.30", status: "ATIVA" },
    });
    expect(html).toContain("Valor da proposta alterado no CRM");
    expect(html).toContain("Proposta #52");
    expect(html).toContain("Valor registrado R$ 1250,30");
    expect(html).toContain("Situação Ativa");
    expect(html).not.toContain("href=");
  });

  it("distingue descartar uma solicitação de cancelar a proposta no CRM", () => {
    const action = { type: "CANCEL_CRM_PROPOSAL", label: "Cancelar proposta no CRM" } as const;
    expect(renderCard(action)).toContain("Descartar solicitação");
    const discarded = renderCard({ ...action, status: "CANCELLED" });
    expect(discarded).toContain("Solicitação descartada");
    expect(discarded).not.toContain("Proposta cancelada no CRM");
    const executed = renderCard({ ...action, status: "EXECUTED", result: { proposalId: 52, outcome: "applied", action: "CANCEL", status: "CANCELADA" } });
    expect(executed).toContain("Proposta cancelada no CRM");
    expect(executed).toContain("Proposta #52");
    expect(executed).toContain("Situação Cancelada");
  });

  it("mantém a consulta de andamento da proposta quando falta o comprovante", () => {
    const html = renderCard({ type: "CANCEL_CRM_PROPOSAL", status: "UNKNOWN" });
    expect(html).toContain("Consultar andamento");
    expect(html).not.toContain("Proposta cancelada no CRM");
    expect(html).not.toContain("Descartar solicitação");
  });

  it.each([["unchanged", "Proposta mantida sem alterações"], [undefined, "Solicitação processada"]])(
    "descreve o resultado %s sem afirmar que houve alteração no CRM",
    (outcome, title) => {
      const html = renderCard({ type: "UPDATE_CRM_PROPOSAL", status: "EXECUTED", result: { proposalId: 52, outcome } });
      expect(html).toContain(title);
      expect(html).toContain("Proposta #52");
      expect(html).not.toContain("Valor da proposta alterado no CRM");
    },
  );

  it("mostra o comprovante de transferência de carteira após uma confirmação aplicada", () => {
    const html = renderCard({
      type: "TRANSFER_CRM_PORTFOLIO", status: "EXECUTED", label: "Transferir carteira no CRM",
      result: { transferId: 41, outcome: "applied", source: 11, destination: 22, customerCount: 3 },
    });
    expect(html).toContain("Carteira transferida no CRM");
    expect(html).toContain("Transferência #41");
    expect(html).toContain("Operador de origem #11");
    expect(html).toContain("Operador de destino #22");
    expect(html).toContain("Clientes transferidos 3");
    expect(html).not.toContain("href=");
  });

  it("distingue o descarte e a transferência de resultado incerto", () => {
    const action = { type: "TRANSFER_CRM_PORTFOLIO", label: "Transferir carteira no CRM" } as const;
    expect(renderCard(action)).toContain("Descartar solicitação");
    expect(renderCard({ ...action, status: "CANCELLED" })).toContain("Solicitação descartada");
    const unknown = renderCard({ ...action, status: "UNKNOWN" });
    expect(unknown).toContain("Consultar andamento");
    expect(unknown).not.toContain("Carteira transferida no CRM");
    expect(unknown).not.toContain("Revisar e confirmar");
  });
});
