"use client";
import { monitorHighlight } from "./monitor-highlight";
import RecordLink from "@/lib/components/record-link";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import { Fragment } from "react";

import { Users } from "lucide-react";
import { Avatar, Checkbox } from "@mui/material";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import type { SearchMatch } from "../search-fields";
import { MonitorSearchMatches } from "./search-field-controls";
import type { MonitorOperational } from "../types";
import { lastMessageChannelLabel } from "../channel-label";
import { monitorWaitSeverity, type WaitThresholds } from "../wait-thresholds";
import { ChatPriorityMark, chatPriorityHighlight } from "@/lib/components/chat-priority";
import ConversationActionsMenu from "./conversation-actions-menu";
import type { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";

export interface MonitorCardProps {
  type: "external-chat" | "internal-chat" | "internal-group" | "schedule" | "finished-chat";
  startDate?: string | null | false;
  endDate?: string | null | false;
  userName: string;
  sectorName?: string | null;
  imageUrl?: string | null;
  chatTitle: string;
  customerName?: string | null;
  contactId?: number | null;
  contactAdminOnly?: boolean;
  customerId?: number;
  operatorId?: number;
  participantRecords?: Array<{ id: number; name: string }>;
  contactNumber?: string | null;
  customerTradeName?: string | null;
  customerErp?: string | number | null;
  customerDocument?: string | null;
  scheduledAt?: string | null;
  scheduledFor?: string | null;
  participants?: string[];
  groupName?: string | null;
  groupDescription?: string | null;
  isScheduled?: boolean;
  isFinished?: boolean;
  operational?: MonitorOperational;
  whatsappMessagePreview?: boolean;
  priority?: WppChatPriority;
  onPriorityChange?: (priority: WppChatPriority) => Promise<void>;
  searchText?: string;
  searchMatches?: SearchMatch[];
  compact?: boolean;
  waitThresholds: WaitThresholds;
  now: number;
  handleTransfer?: (() => void) | null;
  handleView?: (() => void) | null;
  handleFinish?: (() => void) | null;
  assistantHref?: string;
  onMenuOpenChange?: (open: boolean) => void;
  actionSlots: number;
  selection?: {
    checked: boolean;
    disabled: boolean;
    onChange: (checked: boolean) => void;
  };
}

const typeLabels = {
  "external-chat": "Atendimento",
  "finished-chat": "Finalizado",
  "internal-chat": "Conversa interna",
  "internal-group": "Grupo interno",
  schedule: "Agendamento",
};
const statusLabels = {
  in_progress: "Em atendimento",
  waiting_agent: "Aguardando atendente",
  waiting_customer: "Em atendimento",
  finished: "Finalizado",
  scheduled: "Agendado",
};
const deliveryLabels: Record<string, string> = {
  PENDING: "Envio pendente",
  QUEUED: "Na fila de envio",
  SENDING: "Enviando",
  PROCESSING: "Envio em processamento",
  UNKNOWN: "Envio sem confirmação",
  FAILED: "Falha no envio",
  ERROR: "Falha no envio",
  SENT: "Enviada",
  DELIVERED: "Entregue",
  RECEIVED: "Entregue",
  DOWNLOADED: "Mídia baixada",
  REVOKED: "Mensagem removida",
};

function elapsedTime(value: string, now: number) {
  const milliseconds = now - new Date(value).getTime();
  if (!Number.isFinite(milliseconds)) return null;
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  if (minutes < 1) return "menos de 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "dia" : "dias"}${hours % 24 ? ` ${hours % 24} h` : ""}`;
}
function messageDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
}

export default function MonitorCard({
  type,
  startDate,
  endDate,
  userName,
  sectorName,
  imageUrl,
  chatTitle,
  customerName,
  contactId,
  contactAdminOnly,
  customerId,
  operatorId,
  participantRecords,
  contactNumber,
  customerTradeName,
  customerErp,
  customerDocument,
  scheduledAt,
  scheduledFor,
  isScheduled = false,
  participants,
  groupName,
  groupDescription,
  operational,
  whatsappMessagePreview,
  priority,
  onPriorityChange,
  searchText = "",
  searchMatches,
  compact = false,
  waitThresholds,
  now,
  handleTransfer,
  handleView,
  handleFinish,
  assistantHref,
  onMenuOpenChange,
  actionSlots,
  selection,
}: MonitorCardProps) {
  const isWhatsapp = type === "external-chat" || type === "finished-chat";
  const priorityColor = isWhatsapp ? chatPriorityHighlight(priority) : undefined;
  const canChangePriority = type === "external-chat" ? onPriorityChange : undefined;
  const secondaryActionCount = [canChangePriority, handleTransfer, handleFinish, assistantHref].filter(Boolean).length;
  const highlight = monitorHighlight(searchText, searchMatches);
  const preview = (text: string) => highlight(type === "schedule" ? "scheduleDescription" : "message", text);
  const title = groupName || chatTitle || "Conversa sem título";
  const status = operational?.status;
  const waiting = status === "waiting_agent";
  const lastMessagePreview = operational?.lastMessagePreview;
  const waitTime =
    waiting && operational?.waitingSince ? elapsedTime(operational.waitingSince, now) : null;
  const waitSeverity = monitorWaitSeverity(operational, waitThresholds, now);
  const waitLabel = waitSeverity === "critical" ? "Espera crítica"
    : waitSeverity === "warning" ? "Espera em atenção" : "Espera normal";
  const lastMessageAt = operational?.lastMessageAt ? messageDate(operational.lastMessageAt) : null;
  const unread = operational?.unreadCount ?? 0;
  const unreadLabel = `${unread} ${unread === 1 ? "mensagem não lida" : "mensagens não lidas"}`;
  const deliveryStatus = operational?.deliveryStatus?.toUpperCase();
  const deliveryLabel = deliveryStatus ? deliveryLabels[deliveryStatus] : null;
  const deliveryFailed = deliveryStatus === "FAILED" || deliveryStatus === "ERROR";
  const deliveryPending =
    deliveryStatus &&
    ["PENDING", "QUEUED", "SENDING", "PROCESSING", "UNKNOWN"].includes(deliveryStatus);
  const companyName =
    customerName &&
    (customerId || customerName.trim().toLocaleLowerCase("pt-BR") !== title.trim().toLocaleLowerCase("pt-BR"))
      ? customerName
      : null;
  const documentValue =
    customerDocument && customerDocument !== "Documento não informado"
      ? formatCpfCnpj(customerDocument.trim())
      : null;
  const scheduleLabel =
    isScheduled || type === "schedule"
      ? `Agendado para: ${scheduledFor || "Data não informada"}`
      : null;
  const operationalDescription =
    status === "waiting_agent"
      ? waitTime
        ? `Cliente aguarda há ${waitTime}`
        : "Cliente aguarda resposta"
      : status === "waiting_customer"
        ? null
        : status === "scheduled" || type === "schedule"
          ? scheduleLabel || "Agendado"
          : status && !(status === "finished" && type === "finished-chat")
            ? statusLabels[status]
            : null;

  return (
    <li
      className={`ip-result-card ip-conversation-card ${compact ? "ip-conversation-card--compact" : "ip-conversation-card--expanded"}`}
      data-conversation-type={type}
      data-selected={selection?.checked || undefined}
    >
      <article aria-label={`${title}, ${status ? statusLabels[status] : typeLabels[type]}`}>
        <div className="ip-conversation-grid">
          <div className="ip-conversation-identity">
            {selection && (
              <Checkbox
                checked={selection.checked}
                disabled={selection.disabled}
                onChange={(_, checked) => selection.onChange(checked)}
                slotProps={{ input: { "aria-label": `Selecionar conversa de ${title}` } }}
                sx={{ color: "var(--ip-muted)", flexShrink: 0, "&.Mui-checked": { color: "var(--ip-accent)" } }}
              />
            )}
            <Avatar
              alt=""
              src={imageUrl || undefined}
              sx={{
                width: 32,
                height: 32,
                flexShrink: 0,
                bgcolor: "var(--ip-surface-muted)",
                color: "var(--ip-muted)",
                fontSize: 14,
              }}
            >
              {type === "internal-group" ? (
                <UiIcon icon={Users} scale="row" />
              ) : (
                title.charAt(0).toUpperCase()
              )}
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="ip-conversation-title">
                <h3 title={title} style={{ color: priorityColor }}>{type === "internal-chat" && participantRecords?.length
                  ? participantRecords.map(({ id, name }, index) => (
                    <Fragment key={id}>{index > 0 && " e "}<RecordLink reference={{ kind: "user", id }}>{name}</RecordLink></Fragment>
                  ))
                  : <RecordLink readOnly reference={{ kind: "whatsapp-contact", id: contactId }} adminOnly={contactAdminOnly}>{highlight(groupName ? "groupName" : "contactName", title)}</RecordLink>}</h3>
                {isWhatsapp && (
                  <ChatPriorityMark value={priority} variant="badge" />
                )}
                {unread > 0 && (
                  <span className="ip-conversation-unread" title={unreadLabel}>
                    <span className="sr-only">{unreadLabel}</span>
                  </span>
                )}
              </div>
              <div className="ip-conversation-identity-meta">
                <span className="ip-conversation-type-label">{typeLabels[type]}</span>
                {companyName && (
                  <p className="ip-conversation-company" title={companyName} style={{ color: priorityColor }}>
                    <span className="sr-only">Cliente: </span>
                    <RecordLink readOnly reference={{ kind: "customer", id: customerId }}>{highlight("legalName", companyName)}</RecordLink>
                  </p>
                )}
              </div>
              {(contactNumber || documentValue) && (
                <div className="ip-conversation-contact">
                  {contactNumber && <span title={`Telefone: ${contactNumber}`}>{highlight("phone", contactNumber)}</span>}
                  {documentValue && (
                    <span title={`CPF/CNPJ: ${documentValue}`}>
                      <span className="sr-only">CPF/CNPJ: </span>
                      {highlight("document", documentValue)}
                    </span>
                  )}
                </div>
              )}
              {customerTradeName && searchMatches?.includes("tradeName") && (
                <p className="ip-muted break-words text-xs">Nome fantasia {highlight("tradeName", customerTradeName)}</p>
              )}
              {customerErp != null && searchMatches?.includes("erpCode") && (
                <p className="ip-muted break-words text-xs">Código ERP {highlight("erpCode", String(customerErp))}</p>
              )}
              {customerId && searchMatches?.includes("customerCode") && (
                <p className="ip-muted text-xs">Código do cliente {highlight("customerCode", String(customerId))}</p>
              )}
              <MonitorSearchMatches matches={searchMatches} />
            </div>
          </div>
          <div className="ip-conversation-owner">
            <p className="truncate text-sm font-medium" title={userName || undefined}>
              <RecordLink reference={{ kind: "user", id: operatorId }}>{userName || "Sem atendente"}</RecordLink>
            </p>
            <p className="ip-muted ip-conversation-sector mt-0.5 truncate">
              {sectorName || "Setor não informado"}
            </p>
          </div>
          <div className="ip-conversation-activity">
            <p
              className="ip-muted ip-conversation-message"
              title={
                [
                  lastMessagePreview,
                  lastMessageAt ? `Última mensagem: ${lastMessageAt}` : null,
                  operational?.channel,
                ]
                  .filter(Boolean)
                  .join("\n") || undefined
              }
            >
              {whatsappMessagePreview && lastMessagePreview?.trim() ? (
                <WhatsAppMessageText text={lastMessagePreview} renderText={preview} compact />
              ) : (
                lastMessagePreview ? preview(lastMessagePreview) :
                (type === "schedule" ? "Conversa agendada" : "Prévia da mensagem indisponível")
              )}
            </p>
            <div className="ip-conversation-activity-meta">
              {(operationalDescription || deliveryLabel) && (
                <p className="ip-conversation-operation">
                  {operationalDescription && (
                    <span
                      className={`ip-conversation-status${waitSeverity ? ` ip-conversation-wait ip-conversation-wait--${waitSeverity}` : ""}`}
                      data-wait-severity={waitSeverity || undefined}
                      title={waitSeverity ? `${waitLabel}. Atenção a partir de ${waitThresholds.warningMinutes} min; crítica a partir de ${waitThresholds.criticalMinutes} min. A espera começa na primeira mensagem sem resposta do atendente.` : undefined}
                    >
                      {waitSeverity && <span className="ip-conversation-wait-marker" aria-hidden="true" />}
                      {waitSeverity && <span className="sr-only">{waitLabel}: </span>}
                      {waitTime && <UiIcon name="clock" scale="metadata" />}
                      {operationalDescription}
                    </span>
                  )}
                  {deliveryLabel && (
                    <span
                      className={
                        deliveryFailed
                          ? "ip-conversation-alert"
                          : deliveryPending
                            ? "ip-conversation-delivery-pending"
                            : "ip-muted"
                      }
                    >
                      {deliveryLabel}
                    </span>
                  )}
                </p>
              )}
              {(type === "external-chat" || type === "finished-chat") && (
                <p
                  className="ip-muted ip-conversation-channel"
                  title={lastMessageChannelLabel(operational) || undefined}
                >
                  Canal:{" "}
                  {lastMessageChannelLabel(operational) ||
                    (lastMessageAt ? "Não identificado" : "Sem mensagem")}
                </p>
              )}
              {lastMessageAt && (
                <p
                  className={`ip-muted ip-conversation-metadata ${compact ? "ip-conversation-metadata--compact" : ""}`}
                >
                  <time dateTime={operational?.lastMessageAt || undefined}>
                    Última mensagem: {lastMessageAt}
                  </time>
                </p>
              )}
              {!compact && (startDate || endDate) && (
                <p className="ip-muted ip-conversation-lifecycle">
                  {startDate && <span>Início: {startDate}</span>}
                  {endDate && <span>Fim: {endDate}</span>}
                </p>
              )}
            </div>
          </div>
          <div className="ip-conversation-actions">
            {handleView && (
              <OperationalIconButton
                label={`Visualizar conversa de ${title}`}
                tooltip="Visualizar conversa"
                onClick={handleView}
              >
                <UiIcon name="view" scale="row" />
              </OperationalIconButton>
            )}
            {secondaryActionCount > 0 && (
              <ConversationActionsMenu
                title={title}
                inline={secondaryActionCount + Number(Boolean(handleView)) <= actionSlots}
                priority={priority}
                onPriorityChange={canChangePriority}
                handleTransfer={handleTransfer}
                handleFinish={handleFinish}
                assistantHref={assistantHref}
                onMenuOpenChange={onMenuOpenChange}
              />
            )}
          </div>
        </div>
        {!compact && type === "internal-group" && (
          <div
            className="ip-muted ip-conversation-details mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t pt-3"
            style={{ borderColor: "var(--ip-border)" }}
          >
            <span>
              {participants?.length || 0} participantes
              {groupDescription ? ` · ${groupDescription}` : ""}
            </span>
          </div>
        )}
        {scheduleLabel &&
          (operationalDescription !== scheduleLabel || (!compact && scheduledAt)) && (
            <div className="ip-muted mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
              {operationalDescription !== scheduleLabel && <span>{scheduleLabel}</span>}
              {!compact && scheduledAt && <span>Criado em: {scheduledAt}</span>}
            </div>
          )}
      </article>
    </li>
  );
}
