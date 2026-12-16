"use client";

import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import type { SupervisorAiAction, SupervisorAiActionStatus, SupervisorAiActionType } from "@/lib/types/sdk-local.types";
import {
  startChatOutcome, supervisorActionConversation, supervisorCrmPortfolioReceipt,
  supervisorCrmProposalReceipt, type SupervisorActionConversation,
} from "@/lib/utils/supervisor-actions";
import { Alert, Button, DialogActions, DialogContent, DialogTitle, Stack, type AlertColor } from "@mui/material";
import { useId } from "react";

const actionVerbs: Record<SupervisorAiActionType, string> = {
  START_WHATSAPP_CHAT: "Confirmar e iniciar",
  TRANSFER_WHATSAPP_CHAT: "Confirmar transferência",
  FINISH_WHATSAPP_CHAT: "Confirmar resultado",
  CREATE_WHATSAPP_SCHEDULE: "Confirmar agendamento",
  UPDATE_WHATSAPP_SCHEDULE: "Confirmar alteração",
  CANCEL_WHATSAPP_SCHEDULE: "Confirmar cancelamento do agendamento",
  SEND_WHATSAPP_TEXT: "Confirmar envio da mensagem",
  SEND_INTERNAL_NOTICE: "Confirmar envio do aviso",
  UPDATE_CRM_PROPOSAL: "Confirmar alteração do valor da proposta",
  CANCEL_CRM_PROPOSAL: "Confirmar cancelamento da proposta",
  TRANSFER_CRM_PORTFOLIO: "Confirmar transferência de carteira",
};

const statuses: Record<SupervisorAiActionStatus, { severity: AlertColor; text: string }> = {
  PENDING: { severity: "warning", text: "Aguardando sua confirmação" },
  EXECUTING: { severity: "info", text: "Executando ação confirmada" },
  EXECUTED: { severity: "success", text: "Ação executada" },
  CANCELLED: { severity: "info", text: "Proposta cancelada" },
  FAILED: { severity: "error", text: "Falha ao executar a ação" },
  EXPIRED: { severity: "warning", text: "A proposta expirou. Peça uma nova proposta ao Assistente." },
  CONFLICT: { severity: "warning", text: "Os dados mudaram desde a proposta. Peça uma nova proposta ao Assistente." },
  UNKNOWN: { severity: "warning", text: "Resultado ainda sem confirmação. Consulte o andamento antes de seguir." },
};

const deliveryStatuses: Record<string, { severity: AlertColor; text: string }> = {
  QUEUED: { severity: "info", text: "Mensagem enfileirada para envio" },
  SENT: { severity: "info", text: "Mensagem enviada" },
  DELIVERED: { severity: "success", text: "Entrega confirmada" },
  READ: { severity: "success", text: "Leitura confirmada" },
  FAILED: { severity: "error", text: "Falha no envio da mensagem" },
  UNKNOWN: { severity: "warning", text: "Envio aguardando confirmação" },
};

const crmDecisionLabels: Partial<Record<SupervisorAiActionStatus, string>> = {
  CANCELLED: "Solicitação descartada",
  EXPIRED: "A solicitação expirou. Peça ao Assistente para preparar a ação novamente.",
  CONFLICT: "Os dados da solicitação mudaram. Peça ao Assistente para preparar a ação novamente.",
};

function legacyContact(action: SupervisorAiAction) {
  const name = typeof action.payload.contactName === "string" ? action.payload.contactName.trim() : "";
  const phone = typeof action.payload.phone === "string" ? action.payload.phone.trim() : "";
  return [name, phone].filter(Boolean).join(" · ");
}

export function SupervisorActionCard({
  action,
  busy,
  readOnly,
  disabled,
  unverified,
  onReview,
  onCancel,
  onRefresh,
  onOpenChat,
}: {
  action: SupervisorAiAction;
  busy: boolean;
  readOnly: boolean;
  disabled: boolean;
  unverified: boolean;
  onReview: () => void;
  onCancel: () => void;
  onRefresh: () => void;
  onOpenChat: (target: SupervisorActionConversation) => void;
}) {
  const outcome = action.type === "START_WHATSAPP_CHAT" ? startChatOutcome(action) : null;
  const conversation = supervisorActionConversation(action);
  const legacyTarget = !action.preview && action.type === "START_WHATSAPP_CHAT" ? legacyContact(action) : "";
  const decisionAt = action.executedAt ?? action.cancelledAt ?? action.confirmedAt;
  const pending = action.status === "PENDING";
  const ongoing = action.status === "EXECUTING" || action.status === "UNKNOWN";
  const unavailable = unverified && (pending || ongoing);
  const canRefresh = unavailable || ongoing;
  const executed = action.status === "EXECUTED";
  const survey = executed && action.type === "FINISH_WHATSAPP_CHAT" && action.result?.outcome === "survey_started";
  const acceptedText = executed && action.type === "SEND_WHATSAPP_TEXT";
  const sendStatus = action.result?.sendStatus;
  const delivery = acceptedText
    ? typeof sendStatus === "string" && Object.hasOwn(deliveryStatuses, sendStatus)
      ? deliveryStatuses[sendStatus]
      : deliveryStatuses.QUEUED
    : null;
  const status = delivery ?? statuses[unavailable ? "UNKNOWN" : action.status] ?? statuses.UNKNOWN;
  const busyText = canRefresh || acceptedText ? "Consultando andamento…" : "Registrando decisão…";
  const scheduleId = executed && typeof action.result?.scheduleId === "number" ? action.result.scheduleId : null;
  const crmAction = action.type === "UPDATE_CRM_PROPOSAL" || action.type === "CANCEL_CRM_PROPOSAL" || action.type === "TRANSFER_CRM_PORTFOLIO";
  const crmReceipt = supervisorCrmProposalReceipt(action);
  const portfolioReceipt = supervisorCrmPortfolioReceipt(action);
  const resultText = survey ? "Pesquisa de satisfação iniciada" : crmReceipt?.title ?? portfolioReceipt?.title ?? outcome?.title;
  const statusText = (crmAction && crmDecisionLabels[action.status]) || status.text;

  return (
    <Alert
      aria-busy={busy}
      role="status"
      severity={outcome?.status === "already_exists" ? "info" : status.severity}
      className="mt-3"
    >
      <p className="text-sm font-semibold">{action.preview?.title || action.label}</p>
      {legacyTarget && <p className="mt-0.5 break-words text-xs">{legacyTarget}</p>}
      <p className="mt-1 text-xs">
        {busy ? busyText : resultText ?? statusText}
      </p>
      {outcome?.detail && <p className="mt-0.5 text-xs">{outcome.detail}</p>}
      {acceptedText && <p className="mt-0.5 text-xs">Acompanhe os recibos de envio e entrega na conversa.</p>}
      {scheduleId !== null && <p className="mt-0.5 text-xs">Agendamento #{scheduleId}</p>}
      {crmReceipt?.proposalId != null && <p className="mt-0.5 text-xs">Proposta #{crmReceipt.proposalId}</p>}
      {crmReceipt?.value != null && <p className="mt-0.5 text-xs">Valor registrado R$ {crmReceipt.value}</p>}
      {crmReceipt?.status && <p className="mt-0.5 text-xs">Situação {crmReceipt.status}</p>}
      {portfolioReceipt?.transferId != null && <p className="mt-0.5 text-xs">Transferência #{portfolioReceipt.transferId}</p>}
      {portfolioReceipt?.source != null && <p className="mt-0.5 text-xs">Operador de origem #{portfolioReceipt.source}</p>}
      {portfolioReceipt?.destination != null && <p className="mt-0.5 text-xs">Operador de destino #{portfolioReceipt.destination}</p>}
      {portfolioReceipt?.customerCount != null && <p className="mt-0.5 text-xs">Clientes transferidos {portfolioReceipt.customerCount}</p>}
      {action.errorMessage && !pending && !unavailable && <p className="mt-0.5 text-xs">{action.errorMessage}</p>}
      {action.operationId && <p className="mt-1 break-all text-xs">Operação {action.operationId}</p>}
      {!pending && action.decidedByUserName && (
        <p className="mt-1 text-xs">
          Decisão registrada por {action.decidedByUserName}
          {decisionAt ? ` em ${new Date(decisionAt).toLocaleString("pt-BR")}` : ""}.
        </p>
      )}
      {canRefresh ? (
        <Button className="mt-2" size="small" variant="outlined" color="inherit" onClick={onRefresh} disabled={busy || disabled}>
          Consultar andamento
        </Button>
      ) : pending && readOnly ? (
        <p className="mt-1 text-xs">Restaure a sessão para decidir esta ação.</p>
      ) : pending ? (
        <Stack className="mt-2" direction="row" useFlexGap flexWrap="wrap" gap={1}>
          <Button size="small" color="inherit" onClick={onCancel} disabled={busy || disabled}>
            {crmAction ? "Descartar solicitação" : "Cancelar proposta"}
          </Button>
          <Button size="small" variant="contained" onClick={onReview} disabled={busy || disabled}>Revisar e confirmar</Button>
        </Stack>
      ) : acceptedText || conversation ? (
        <Stack className="mt-2" direction="row" useFlexGap flexWrap="wrap" gap={1}>
          {acceptedText && <Button size="small" variant="outlined" color="inherit" onClick={onRefresh} disabled={busy || disabled}>
            Atualizar entrega
          </Button>}
          {conversation && <Button size="small" variant="outlined" color="inherit" onClick={() => onOpenChat(conversation)}>
            Abrir conversa
          </Button>}
        </Stack>
      ) : null}
    </Alert>
  );
}

export function SupervisorActionReview({
  action, onClose, onConfirm,
}: {
  action: SupervisorAiAction | null;
  onClose: () => void;
  onConfirm: (action: SupervisorAiAction) => void;
}) {
  const titleId = useId();
  const expiry = action?.expiresAt ? new Date(action.expiresAt) : null;
  const legacy = action?.type === "START_WHATSAPP_CHAT" && !action.preview;

  return (
    <CrmDialog open={action !== null} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby={titleId}>
      {action && (
        <>
          <DialogTitle id={titleId}>{legacy ? "Confirmar abertura do chat?" : action.preview?.title || action.label}</DialogTitle>
          <DialogContent className="text-sm text-[var(--ip-text)]">
            {legacy ? (
              <>
                <p className="mb-3 font-semibold">{legacyContact(action) || action.label}</p>
                <p>O chat fica com você, no setor do contato. Nenhuma mensagem é enviada ao cliente.</p>
                <p className="mt-2">Se o contato já tiver um atendimento aberto, a conversa existente será mantida.</p>
              </>
            ) : action.preview && (
              <dl className="space-y-3">
                {action.preview.details.map(({ label, value }, index) => (
                  <div key={`${label}-${index}`}>
                    <dt className="font-semibold">{label}</dt>
                    <dd className="whitespace-pre-wrap break-words">
                      {action.type === "SEND_WHATSAPP_TEXT" && label === "Mensagem" ? (
                        <WhatsAppMessageText text={value} />
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {expiry && Number.isFinite(expiry.getTime()) && (
              <p className="mt-3 text-xs">Confirme até {expiry.toLocaleString("pt-BR")}.</p>
            )}
            <p className="mt-3 text-xs text-[var(--ip-muted)]">A solicitação e sua decisão ficam registradas na auditoria.</p>
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose} autoFocus>Voltar</Button>
            <Button variant="contained" onClick={() => onConfirm(action)}>
              {actionVerbs[action.type] ?? "Confirmar ação"}
            </Button>
          </DialogActions>
        </>
      )}
    </CrmDialog>
  );
}
